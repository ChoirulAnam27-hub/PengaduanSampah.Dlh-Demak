import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
import { initDatabase, pool, type PoolConnection, type ResultSetHeader, type RowDataPacket } from './db.js';
import type { Pool } from 'mysql2/promise';
import {
  activeTripSchema,
  adminResetPasswordSchema,
  changePasswordSchema,
  createDriverSchema,
  createWithdrawalSchema,
  depositSchema,
  facilitySchema,
  forgotPasswordSchema,
  googleAuthSchema,
  loginSchema,
  patchDepositStatusSchema,
  patchDriverStatusSchema,
  patchFacilitySchema,
  patchUserStatusSchema,
  patchWithdrawalStatusSchema,
  registerSchema,
  resolveResetRequestSchema,
  transportSchema,
  updateDriverSchema,
  wastePriceSchema,
  wasteTypeSchema,
} from './schemas.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = Number(process.env.PORT) || 3001;
const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET || JWT_SECRET.length < 16) {
  throw new Error('JWT_SECRET wajib diset di file .env (minimal 16 karakter).');
}

const allowedOrigins = (process.env.CORS_ORIGINS || 'http://localhost:5173,http://localhost:5174')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

app.disable('x-powered-by');
app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
  })
);
app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        callback(new Error('Origin tidak diizinkan oleh kebijakan CORS.'));
      }
    },
    credentials: true,
  })
);
app.use(express.json({ limit: '3mb' }));

// Rate limiters
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Terlalu banyak percobaan login. Silakan coba lagi dalam 15 menit.' },
});

const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 200,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Terlalu banyak permintaan ke server. Mohon tunggu sebentar.' },
});

app.use('/api', apiLimiter);

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function withTransaction<T>(fn: (conn: PoolConnection) => Promise<T>): Promise<T> {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

async function logAudit(
  actor: AuthUserPayload | undefined,
  action: string,
  target: string,
  detail: string,
  db: Pool | PoolConnection = pool
): Promise<void> {
  try {
    await db.execute(
      `INSERT INTO audit_logs (actor_id, actor_name, actor_role, action, target, detail)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        actor?.id ?? null,
        actor?.name || 'System',
        actor?.role || 'SYSTEM',
        action,
        target,
        detail,
      ]
    );
  } catch (err) {
    console.error('[AUDIT LOG ERROR]', err);
  }
}

const TRIP_STEP_LABELS: Record<number, string> = {
  1: 'Menuju Lokasi',
  2: 'Memuat Sampah',
  3: 'Menuju TPA',
  4: 'Selesai',
};

// Safe async wrapper so errors always flow to Express error middleware
type AsyncHandler = (req: AuthenticatedRequest, res: Response, next: NextFunction) => Promise<void>;
const wrapAsync = (fn: AsyncHandler) => (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  fn(req, res, next).catch(next);
};

interface AuthUserPayload {
  id: number;
  name: string;
  email: string;
  role: 'ADMIN' | 'DRIVER' | 'CITIZEN';
  avatar: string;
  auth_provider: 'LOCAL' | 'GOOGLE';
  driver_id: number | null;
  token_version: number;
}

interface AuthenticatedRequest extends Request {
  user?: AuthUserPayload;
}

function signToken(user: AuthUserPayload): string {
  return jwt.sign(user, JWT_SECRET!, { expiresIn: '7d' });
}

function makeAvatar(name: string): string {
  return (
    name
      .split(' ')
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() || '')
      .join('') || 'US'
  );
}

function parsePositiveId(raw: string | string[] | undefined): number | null {
  const val = Array.isArray(raw) ? raw[0] : raw;
  const num = Number(val);
  if (!Number.isInteger(num) || num <= 0) return null;
  return num;
}

async function buildAuthPayload(userRow: RowDataPacket): Promise<AuthUserPayload> {
  let driverId: number | null = null;
  if (userRow.role === 'DRIVER') {
    const [dRows] = await pool.execute<RowDataPacket[]>(
      'SELECT id FROM drivers WHERE user_id = ? LIMIT 1',
      [userRow.id]
    );
    if (dRows.length > 0) {
      driverId = Number(dRows[0].id);
    }
  }

  return {
    id: Number(userRow.id),
    name: String(userRow.name),
    email: String(userRow.email),
    role: userRow.role,
    avatar: String(userRow.avatar),
    auth_provider: userRow.auth_provider || 'LOCAL',
    driver_id: driverId,
    token_version: Number(userRow.token_version ?? 1),
  };
}

async function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Akses ditolak. Silakan login terlebih dahulu.' });
    return;
  }

  const token = authHeader.slice(7).trim();
  try {
    const decoded = jwt.verify(token, JWT_SECRET!) as AuthUserPayload;
    const [rows] = await pool.execute<RowDataPacket[]>(
      'SELECT id, status, token_version FROM users WHERE id = ? LIMIT 1',
      [decoded.id]
    );
    if (rows.length === 0) {
      res.status(401).json({ error: 'Akun tidak ditemukan atau sudah dihapus.' });
      return;
    }
    if (rows[0].status === 'NONAKTIF') {
      res.status(403).json({ error: 'Akun Anda sedang dinonaktifkan oleh Admin DLH.' });
      return;
    }
    if (Number(rows[0].token_version ?? 1) !== Number(decoded.token_version ?? 1)) {
      res.status(401).json({ error: 'Sesi Anda telah berakhir. Silakan login kembali.' });
      return;
    }
    req.user = decoded;
    next();
  } catch {
    res.status(401).json({ error: 'Sesi login tidak valid atau sudah kedaluwarsa.' });
  }
}

function requireRole(...roles: Array<'ADMIN' | 'DRIVER' | 'CITIZEN'>) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Belum terautentikasi.' });
      return;
    }
    if (!roles.includes(req.user.role)) {
      res.status(403).json({
        error: `Akses ditolak. Fitur ini hanya untuk peran: ${roles.join(', ')}.`,
      });
      return;
    }
    next();
  };
}

function getWibDateKey(): string {
  // WIB = UTC+7
  return new Date(Date.now() + 7 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function getWibYear(): string {
  return getWibDateKey().slice(0, 4);
}

async function listDriversForUser(user: AuthUserPayload) {
  if (user.role === 'ADMIN') {
    const [rows] = await pool.execute<RowDataPacket[]>(`
      SELECT d.*, u.email as email
      FROM drivers d
      LEFT JOIN users u ON d.user_id = u.id
      ORDER BY d.id ASC
    `);
    return rows;
  }
  if (user.role === 'DRIVER' && user.driver_id) {
    const [rows] = await pool.execute<RowDataPacket[]>(
      `SELECT d.*, u.email as email
       FROM drivers d
       LEFT JOIN users u ON d.user_id = u.id
       WHERE d.id = ?
       LIMIT 1`,
      [user.driver_id]
    );
    return rows;
  }
  return [];
}

async function listTransportationsForUser(user: AuthUserPayload) {
  if (user.role === 'ADMIN') {
    const [rows] = await pool.execute<RowDataPacket[]>(`
      SELECT
        t.*,
        d.name as driver_name,
        d.vehicle_number as vehicle_number,
        w.label as waste_type_name,
        w.code as waste_type_code,
        w.color_hex as waste_color_hex
      FROM transportations t
      JOIN drivers d ON t.driver_id = d.id
      JOIN waste_types w ON t.waste_type_id = w.id
      ORDER BY t.transport_date DESC, t.id DESC
    `);
    return rows;
  }
  if (user.role === 'DRIVER' && user.driver_id) {
    const [rows] = await pool.execute<RowDataPacket[]>(
      `SELECT
        t.*,
        d.name as driver_name,
        d.vehicle_number as vehicle_number,
        w.label as waste_type_name,
        w.code as waste_type_code,
        w.color_hex as waste_color_hex
       FROM transportations t
       JOIN drivers d ON t.driver_id = d.id
       JOIN waste_types w ON t.waste_type_id = w.id
       WHERE t.driver_id = ?
       ORDER BY t.transport_date DESC, t.id DESC`,
      [user.driver_id]
    );
    return rows;
  }
  return [];
}

async function listDepositsForUser(user: AuthUserPayload) {
  if (user.role === 'ADMIN') {
    const [rows] = await pool.execute<RowDataPacket[]>(`
      SELECT dep.*, f.name as facility_name
      FROM deposits dep
      JOIN facilities f ON dep.facility_id = f.id
      ORDER BY dep.deposit_date DESC, dep.id DESC
    `);
    return rows;
  }
  if (user.role === 'CITIZEN') {
    const [rows] = await pool.execute<RowDataPacket[]>(
      `SELECT dep.*, f.name as facility_name
       FROM deposits dep
       JOIN facilities f ON dep.facility_id = f.id
       WHERE dep.user_id = ? OR (dep.user_id IS NULL AND dep.citizen_name = ?)
       ORDER BY dep.deposit_date DESC, dep.id DESC`,
      [user.id, user.name]
    );
    return rows;
  }
  return [];
}

async function isDriverActive(driverId: number): Promise<{ exists: boolean; active: boolean }> {
  const [rows] = await pool.execute<RowDataPacket[]>(
    'SELECT status FROM drivers WHERE id = ? LIMIT 1',
    [driverId]
  );
  if (rows.length === 0) return { exists: false, active: false };
  return { exists: true, active: rows[0].status === 'AKTIF' };
}

function getLast7AmWibEpochSeconds(): number {
  const now = new Date();
  // 07:00:00 WIB (UTC+7) equals 00:00:00 UTC of the current UTC date
  const cutoffMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0);
  return Math.floor(cutoffMs / 1000);
}

async function adjustFacilityLoad(
  target: { id?: number | null; name?: string | null },
  deltaTons: number,
  db: Pool | PoolConnection = pool
): Promise<void> {
  if (!Number.isFinite(deltaTons) || deltaTons === 0) return;
  const whereClause = target.id ? 'id = ?' : 'LOWER(name) = LOWER(?)';
  const whereVal = target.id ?? target.name;
  if (!whereVal) return;

  // Allow overload (> capacity_ton) while clamping floor at 0
  await db.execute(
    `UPDATE facilities
     SET current_load_ton = ROUND(GREATEST(0, current_load_ton + ?), 2)
     WHERE ${whereClause}`,
    [deltaTons, whereVal]
  );
}

function isVerifiedDepositStatus(status: unknown): boolean {
  return status === 'Terverifikasi' || status === 'Selesai';
}

function isActiveTransportLoadStatus(status: unknown): boolean {
  return status !== 'Menunggu Validasi';
}

async function listActiveTripsForUser(user: AuthUserPayload) {
  // Auto-clean completed (step 4) trips every day at 07:00 WIB so DB stays small
  await pool.execute(
    'DELETE FROM active_trips WHERE current_step = 4 AND UNIX_TIMESTAMP(updated_at) < ?',
    [getLast7AmWibEpochSeconds()]
  );

  if (user.role === 'ADMIN') {
    const [rows] = await pool.execute<RowDataPacket[]>(`
      SELECT
        at.driver_id,
        d.name as driver_name,
        d.vehicle_number as vehicle_number,
        d.assigned_route as assigned_route,
        at.current_step,
        at.status_label,
        at.origin_location,
        at.destination,
        at.updated_at
      FROM active_trips at
      JOIN drivers d ON at.driver_id = d.id
      ORDER BY at.updated_at DESC
    `);
    return rows;
  }
  if (user.role === 'DRIVER' && user.driver_id) {
    const [rows] = await pool.execute<RowDataPacket[]>(
      `SELECT
        at.driver_id,
        d.name as driver_name,
        d.vehicle_number as vehicle_number,
        d.assigned_route as assigned_route,
        at.current_step,
        at.status_label,
        at.origin_location,
        at.destination,
        at.updated_at
       FROM active_trips at
       JOIN drivers d ON at.driver_id = d.id
       WHERE at.driver_id = ?
       LIMIT 1`,
      [user.driver_id]
    );
    return rows;
  }
  if (user.role === 'CITIZEN') {
    // Public fleet route & step only (no driver personal identity)
    const [rows] = await pool.execute<RowDataPacket[]>(`
      SELECT
        at.driver_id,
        d.vehicle_number as vehicle_number,
        at.current_step,
        at.status_label,
        at.origin_location,
        at.destination,
        at.updated_at
      FROM active_trips at
      JOIN drivers d ON at.driver_id = d.id
      ORDER BY at.updated_at DESC
    `);
    return rows;
  }
  return [];
}

interface DynamicNotification {
  id: string;
  title: string;
  time: string;
  level: 'info' | 'warning' | 'danger' | 'success';
  targetMenu?: string;
}

async function listNotificationsForUser(user: AuthUserPayload): Promise<DynamicNotification[]> {
  const items: DynamicNotification[] = [];

  if (user.role === 'ADMIN') {
    const [facRows] = await pool.execute<RowDataPacket[]>('SELECT * FROM facilities ORDER BY id ASC');
    for (const f of facRows) {
      const cap = Number(f.capacity_ton) || 1;
      const load = Number(f.current_load_ton) || 0;
      const pct = Math.round((load / cap) * 100);
      if (load > cap) {
        const excess = Number((load - cap).toFixed(2));
        items.push({
          id: `fac-overload-${f.id}-${load}`,
          title: `OVERLOAD: ${f.name} melebihi kapasitas (+${excess} Ton / ${pct}%).`,
          time: 'Kapasitas Fasilitas',
          level: 'danger',
          targetMenu: 'facilities',
        });
      } else if (pct >= 90) {
        items.push({
          id: `fac-kritis-${f.id}-${load}`,
          title: `KRITIS: ${f.name} mencapai ${pct}% (${load}/${cap} Ton).`,
          time: 'Kapasitas Fasilitas',
          level: 'danger',
          targetMenu: 'facilities',
        });
      } else if (pct >= 75) {
        items.push({
          id: `fac-waspada-${f.id}-${load}`,
          title: `Waspada: ${f.name} mencapai ${pct}% (${load}/${cap} Ton).`,
          time: 'Kapasitas Fasilitas',
          level: 'warning',
          targetMenu: 'facilities',
        });
      }
    }

    const [wdRows] = await pool.execute<RowDataPacket[]>(
      `SELECT id, withdrawal_code, citizen_name, amount_idr
       FROM withdrawals
       WHERE status = 'Menunggu'
       ORDER BY id DESC
       LIMIT 5`
    );
    for (const w of wdRows) {
      items.push({
        id: `wd-wait-${w.id}`,
        title: `Penarikan ${w.withdrawal_code} oleh ${w.citizen_name} (Rp ${Number(w.amount_idr).toLocaleString('id-ID')}) menunggu persetujuan.`,
        time: 'Penarikan Saldo',
        level: 'warning',
        targetMenu: 'citizen-withdrawals',
      });
    }

    const [depRows] = await pool.execute<RowDataPacket[]>(
      `SELECT id, deposit_code, citizen_name, weight_kg, deposit_date
       FROM deposits
       WHERE status = 'Tercatat'
       ORDER BY id DESC
       LIMIT 5`
    );
    for (const d of depRows) {
      items.push({
        id: `dep-wait-${d.id}`,
        title: `Setoran baru ${d.deposit_code} dari ${d.citizen_name} (${d.weight_kg} kg) menunggu verifikasi.`,
        time: String(d.deposit_date),
        level: 'info',
        targetMenu: 'citizen-deposits',
      });
    }

    const [txRows] = await pool.execute<RowDataPacket[]>(
      `SELECT id, ticket_code, origin_location, transport_date, transport_time
       FROM transportations
       WHERE status = 'Menunggu Validasi'
       ORDER BY id DESC
       LIMIT 5`
    );
    for (const t of txRows) {
      items.push({
        id: `tx-wait-${t.id}`,
        title: `Tiket ritase ${t.ticket_code} (${t.origin_location}) menunggu validasi.`,
        time: `${t.transport_date} • ${t.transport_time}`,
        level: 'warning',
        targetMenu: 'transports',
      });
    }

    const [resetRows] = await pool.execute<RowDataPacket[]>(
      `SELECT id, user_name, user_email, user_role
       FROM password_reset_requests
       WHERE status = 'Menunggu'
       ORDER BY id DESC
       LIMIT 5`
    );
    for (const r of resetRows) {
      const roleText = r.user_role === 'DRIVER' ? 'Sopir' : 'Warga';
      items.push({
        id: `pwreset-wait-${r.id}`,
        title: `Permintaan reset password ${roleText}: ${r.user_name} (${r.user_email}).`,
        time: 'Reset Password',
        level: 'warning',
        targetMenu: r.user_role === 'DRIVER' ? 'transports' : 'citizen-resets',
      });
    }

    const liveTrips = await listActiveTripsForUser(user);
    for (const a of liveTrips.slice(0, 5)) {
      if (Number(a.current_step) < 4) {
        items.push({
          id: `trip-live-${a.driver_id}-${a.current_step}`,
          title: `Armada Live: ${a.driver_name} (${a.vehicle_number}) — Tahap ${a.current_step}/4 (${a.status_label}).`,
          time: 'Operasional Live',
          level: 'info',
          targetMenu: 'dashboard',
        });
      }
    }
    return items.slice(0, 15);
  }

  if (user.role === 'DRIVER' && user.driver_id) {
    const [drvRows] = await pool.execute<RowDataPacket[]>(
      'SELECT id, vehicle_number, status FROM drivers WHERE id = ? LIMIT 1',
      [user.driver_id]
    );
    if (drvRows.length > 0 && drvRows[0].status === 'NONAKTIF') {
      items.push({
        id: `drv-off-${drvRows[0].id}`,
        title: `Armada Anda (${drvRows[0].vehicle_number}) berstatus NONAKTIF oleh Admin DLH.`,
        time: 'Status Armada',
        level: 'danger',
        targetMenu: 'driver-ops',
      });
    }

    const liveTrips = await listActiveTripsForUser(user);
    for (const a of liveTrips) {
      if (Number(a.current_step) < 4) {
        items.push({
          id: `drv-trip-${a.driver_id}-${a.current_step}`,
          title: `Perjalanan aktif tahap ${a.current_step}/4: ${a.status_label} (${a.origin_location} → ${a.destination}).`,
          time: 'Sedang Berlangsung',
          level: 'info',
          targetMenu: 'driver-ops',
        });
      } else {
        items.push({
          id: `drv-trip-done-${a.driver_id}`,
          title: 'Ritase tahap 4 (Selesai) tercatat. Status akan ter-reset otomatis pukul 07:00 WIB.',
          time: 'Selesai',
          level: 'success',
          targetMenu: 'driver-ops',
        });
      }
    }

    const [txRows] = await pool.execute<RowDataPacket[]>(
      `SELECT id, ticket_code, weight_kg, destination, transport_date, transport_time, status
       FROM transportations
       WHERE driver_id = ?
       ORDER BY id DESC
       LIMIT 3`,
      [user.driver_id]
    );
    for (const t of txRows) {
      items.push({
        id: `drv-tx-${t.id}-${t.status}`,
        title: `Tiket ${t.ticket_code} (${Number(t.weight_kg).toLocaleString('id-ID')} kg ke ${t.destination}) — ${t.status}.`,
        time: `${t.transport_date} • ${t.transport_time}`,
        level: t.status === 'Menunggu Validasi' ? 'warning' : 'success',
        targetMenu: 'driver-history',
      });
    }
    return items.slice(0, 12);
  }

  if (user.role === 'CITIZEN') {
    const [wdRows] = await pool.execute<RowDataPacket[]>(
      `SELECT id, withdrawal_code, amount_idr, status
       FROM withdrawals
       WHERE user_id = ?
       ORDER BY id DESC
       LIMIT 5`,
      [user.id]
    );
    for (const w of wdRows) {
      items.push({
        id: `cit-wd-${w.id}-${w.status}`,
        title: `Penarikan ${w.withdrawal_code} (Rp ${Number(w.amount_idr).toLocaleString('id-ID')}) berstatus: ${w.status}.`,
        time: 'Penarikan Saldo',
        level: w.status === 'Disetujui' ? 'success' : w.status === 'Ditolak' ? 'danger' : 'warning',
        targetMenu: 'public-withdraw',
      });
    }

    const [depRows] = await pool.execute<RowDataPacket[]>(
      `SELECT id, deposit_code, waste_category, weight_kg, deposit_date, status, rejection_reason
       FROM deposits
       WHERE user_id = ? OR (user_id IS NULL AND citizen_name = ?)
       ORDER BY id DESC
       LIMIT 5`,
      [user.id, user.name]
    );
    for (const d of depRows) {
      const reasonSuffix =
        d.status === 'Ditolak' && d.rejection_reason
          ? ` Alasan: ${String(d.rejection_reason)}`
          : '';
      items.push({
        id: `cit-dep-${d.id}-${d.status}`,
        title: `Setoran ${d.deposit_code} (${d.waste_category}, ${d.weight_kg} kg) — ${d.status}.${reasonSuffix}`,
        time: String(d.deposit_date),
        level: d.status === 'Ditolak' ? 'danger' : d.status === 'Tercatat' ? 'info' : 'success',
        targetMenu: 'public-deposit',
      });
    }

    const liveTrips = await listActiveTripsForUser(user);
    for (const a of liveTrips.slice(0, 3)) {
      items.push({
        id: `cit-trip-${a.driver_id}-${a.current_step}`,
        title: `Armada ${a.vehicle_number} (${a.origin_location} → ${a.destination}): ${a.status_label}.`,
        time: 'Armada Live',
        level: a.current_step === 4 ? 'success' : 'info',
        targetMenu: 'public-map',
      });
    }
    return items.slice(0, 12);
  }

  return items;
}

// --- HEALTH ---
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'SIMPAH DLH Demak API (Laragon MySQL + Hardened Auth)' });
});

// --- AUTH ENDPOINTS (RATE LIMITED + ZOD + PREPARED STATEMENTS) ---
app.post(
  '/api/auth/login',
  authLimiter,
  wrapAsync(async (req, res) => {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Format login tidak valid.' });
      return;
    }

    const { email, password } = parsed.data;
    const [rows] = await pool.execute<RowDataPacket[]>(
      'SELECT id, name, email, password_hash, auth_provider, role, status, token_version, avatar, must_change_password, temp_token_expires_at FROM users WHERE email = ? LIMIT 1',
      [email]
    );

    if (rows.length === 0) {
      res.status(401).json({ error: 'Email atau password salah.' });
      return;
    }

    const userRow = rows[0];
    if (userRow.status === 'NONAKTIF') {
      res.status(403).json({ error: 'Akun Anda sedang dinonaktifkan oleh Admin DLH.' });
      return;
    }
    if (!userRow.password_hash) {
      res.status(401).json({ error: 'Akun ini terdaftar via Google. Silakan masuk menggunakan Google.' });
      return;
    }

    if (
      Boolean(userRow.must_change_password) &&
      userRow.temp_token_expires_at &&
      new Date(userRow.temp_token_expires_at).getTime() < Date.now()
    ) {
      res.status(401).json({
        error: 'Token sementara sudah kedaluwarsa (lebih dari 30 menit). Silakan minta reset password ulang ke Admin DLH.',
      });
      return;
    }

    const valid = await bcrypt.compare(password, String(userRow.password_hash));
    if (!valid) {
      res.status(401).json({ error: 'Email atau password salah.' });
      return;
    }

    const userPayload = {
      ...(await buildAuthPayload(userRow)),
      must_change_password: Boolean(userRow.must_change_password),
    };
    const token = signToken(userPayload);
    res.json({ token, user: userPayload });
  })
);

app.post(
  '/api/auth/register',
  authLimiter,
  wrapAsync(async (req, res) => {
    const parsed = registerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data pendaftaran tidak valid.' });
      return;
    }

    const { name, email, password } = parsed.data;

    const [existing] = await pool.execute<RowDataPacket[]>(
      'SELECT id FROM users WHERE email = ? LIMIT 1',
      [email]
    );
    if (existing.length > 0) {
      res.status(409).json({ error: 'Email sudah terdaftar. Silakan login.' });
      return;
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const avatar = makeAvatar(name);

    const [result] = await pool.execute<ResultSetHeader>(
      `INSERT INTO users (name, email, password_hash, auth_provider, role, avatar)
       VALUES (?, ?, ?, 'LOCAL', 'CITIZEN', ?)`,
      [name, email, passwordHash, avatar]
    );

    const [rows] = await pool.execute<RowDataPacket[]>(
      'SELECT id, name, email, auth_provider, role, status, token_version, avatar FROM users WHERE id = ? LIMIT 1',
      [result.insertId]
    );
    const userPayload = await buildAuthPayload(rows[0]);
    const token = signToken(userPayload);

    void broadcastSync(['users']);
    res.status(201).json({ token, user: userPayload });
  })
);

app.post(
  '/api/auth/google',
  authLimiter,
  wrapAsync(async (req, res) => {
    const parsed = googleAuthSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Token Google tidak valid.' });
      return;
    }

    const googleRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${parsed.data.access_token}` },
    });

    if (!googleRes.ok) {
      res.status(401).json({ error: 'Token Google tidak valid atau kedaluwarsa.' });
      return;
    }

    const googleUser = (await googleRes.json()) as {
      email?: string;
      name?: string;
      email_verified?: boolean;
    };

    if (!googleUser.email || !googleUser.name) {
      res.status(400).json({ error: 'Gagal mengambil profil email dari akun Google.' });
      return;
    }

    if (googleUser.email_verified === false) {
      res.status(403).json({ error: 'Email Google Anda belum terverifikasi.' });
      return;
    }

    const cleanEmail = String(googleUser.email).trim().toLowerCase();
    const cleanName = String(googleUser.name).trim();

    const [existing] = await pool.execute<RowDataPacket[]>(
      'SELECT id, name, email, auth_provider, role, status, token_version, avatar FROM users WHERE email = ? LIMIT 1',
      [cleanEmail]
    );

    let userRow: RowDataPacket;
    let isNewCitizen = false;
    if (existing.length > 0) {
      userRow = existing[0];
      if (userRow.role !== 'CITIZEN') {
        res.status(403).json({
          error: 'Email ini terdaftar sebagai Admin/Driver DLH. Gunakan login email & password.',
        });
        return;
      }
      if (userRow.status === 'NONAKTIF') {
        res.status(403).json({
          error: 'Akun warga ini sedang dinonaktifkan oleh Admin DLH.',
        });
        return;
      }
    } else {
      isNewCitizen = true;
      const avatar = makeAvatar(cleanName);
      const [result] = await pool.execute<ResultSetHeader>(
        `INSERT INTO users (name, email, password_hash, auth_provider, role, avatar)
         VALUES (?, ?, '', 'GOOGLE', 'CITIZEN', ?)`,
        [cleanName, cleanEmail, avatar]
      );
      const [rows] = await pool.execute<RowDataPacket[]>(
        'SELECT id, name, email, auth_provider, role, status, token_version, avatar FROM users WHERE id = ? LIMIT 1',
        [result.insertId]
      );
      userRow = rows[0];
    }

    const userPayload = await buildAuthPayload(userRow);
    const token = signToken(userPayload);
    if (isNewCitizen) void broadcastSync(['users']);
    res.json({ token, user: userPayload });
  })
);

app.get(
  '/api/auth/me',
  requireAuth,
  wrapAsync(async (req, res) => {
    const [rows] = await pool.execute<RowDataPacket[]>(
      'SELECT id, name, email, auth_provider, role, status, token_version, avatar FROM users WHERE id = ? LIMIT 1',
      [req.user!.id]
    );
    if (rows.length === 0) {
      res.status(401).json({ error: 'Akun tidak ditemukan.' });
      return;
    }
    const userPayload = await buildAuthPayload(rows[0]);
    res.json({ user: userPayload });
  })
);

app.post(
  '/api/auth/change-password',
  requireAuth,
  wrapAsync(async (req, res) => {
    if (req.user?.role === 'ADMIN') {
      res.status(403).json({ error: 'Fitur ganti password dinonaktifkan untuk akun Admin.' });
      return;
    }
    const parsed = changePasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data password tidak valid.' });
      return;
    }

    const [rows] = await pool.execute<RowDataPacket[]>(
      'SELECT id, password_hash, auth_provider FROM users WHERE id = ? LIMIT 1',
      [req.user!.id]
    );
    if (rows.length === 0) {
      res.status(404).json({ error: 'Akun tidak ditemukan.' });
      return;
    }

    if (rows[0].auth_provider === 'GOOGLE' || !rows[0].password_hash) {
      res.status(400).json({ error: 'Akun Google tidak memiliki password lokal untuk diubah.' });
      return;
    }

    const match = await bcrypt.compare(parsed.data.current_password, String(rows[0].password_hash));
    if (!match) {
      res.status(401).json({ error: 'Password saat ini salah.' });
      return;
    }

    const newHash = await bcrypt.hash(parsed.data.new_password, 10);
    await pool.execute(
      'UPDATE users SET password_hash = ?, must_change_password = 0, temp_token_expires_at = NULL, token_version = token_version + 1 WHERE id = ?',
      [newHash, req.user!.id]
    );
    const [updatedUserRows] = await pool.execute<RowDataPacket[]>(
      'SELECT id, name, email, role, status, token_version, avatar, auth_provider FROM users WHERE id = ? LIMIT 1',
      [req.user!.id]
    );
    const updatedPayload = {
      ...(await buildAuthPayload(updatedUserRows[0])),
      must_change_password: false,
    };
    const nextToken = signToken(updatedPayload);
    await logAudit(req.user, 'UBAH_PASSWORD', req.user!.email, 'Pengguna memperbarui password akun.');
    void broadcastSync(['audit_logs']);
    res.json({ ok: true, token: nextToken, user: updatedPayload });
  })
);

app.post(
  '/api/auth/forgot-password',
  authLimiter,
  wrapAsync(async (req, res) => {
    const parsed = forgotPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Format email tidak valid.' });
      return;
    }

    const { email, notes } = parsed.data;
    const [rows] = await pool.execute<RowDataPacket[]>(
      'SELECT id, name, email, role, auth_provider FROM users WHERE email = ? LIMIT 1',
      [email]
    );
    if (rows.length === 0) {
      res.status(404).json({ error: 'Email tidak ditemukan di sistem SIMPAH.' });
      return;
    }

    const target = rows[0];
    if (target.role === 'ADMIN') {
      res.status(403).json({
        error: 'Reset password tidak tersedia untuk akun Admin DLH.',
      });
      return;
    }
    if (target.auth_provider === 'GOOGLE') {
      res.status(400).json({
        error: 'Akun ini terdaftar menggunakan Google. Silakan langsung masuk lewat tombol Akun Google.',
      });
      return;
    }

    const [existingPending] = await pool.execute<RowDataPacket[]>(
      `SELECT id FROM password_reset_requests WHERE user_id = ? AND status = 'Menunggu' LIMIT 1`,
      [target.id]
    );
    if (existingPending.length > 0) {
      res.status(409).json({
        error:
          'Permintaan reset password untuk email ini sudah dikirim dan sedang menunggu persetujuan Admin DLH.',
      });
      return;
    }

    await pool.execute<ResultSetHeader>(
      `INSERT INTO password_reset_requests (user_id, user_name, user_email, user_role, notes, status)
       VALUES (?, ?, ?, ?, ?, 'Menunggu')`,
      [target.id, target.name, target.email, target.role, notes || '']
    );

    await logAudit(
      {
        id: Number(target.id),
        name: String(target.name),
        email: String(target.email),
        role: target.role,
        avatar: '',
        auth_provider: 'LOCAL',
        driver_id: null,
        token_version: 1,
      },
      'AJUKAN_RESET_PASSWORD',
      String(target.email),
      notes ? `Catatan: ${notes}` : 'Permintaan reset password dari halaman login.'
    );

    void broadcastSync(['password_reset_requests', 'notifications', 'audit_logs']);
    res.status(201).json({
      ok: true,
      message:
        'Permintaan reset password terkirim ke Admin DLH. Silakan hubungi Admin/petugas untuk mendapatkan password baru Anda.',
    });
  })
);

app.post(
  '/api/admin/users/:id/reset-password',
  requireAuth,
  requireRole('ADMIN'),
  wrapAsync(async (req, res) => {
    const id = parsePositiveId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'ID pengguna tidak valid.' });
      return;
    }

    const parsed = adminResetPasswordSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Password baru tidak valid.' });
      return;
    }

    const [rows] = await pool.execute<RowDataPacket[]>(
      'SELECT id, name, email, role, auth_provider FROM users WHERE id = ? LIMIT 1',
      [id]
    );
    if (rows.length === 0) {
      res.status(404).json({ error: 'Akun pengguna tidak ditemukan.' });
      return;
    }

    const target = rows[0];
    if (target.role === 'ADMIN') {
      res.status(403).json({ error: 'Password Admin tidak dapat direset melalui fitur ini.' });
      return;
    }
    if (target.auth_provider === 'GOOGLE') {
      res.status(400).json({ error: 'Akun Google tidak memiliki password lokal untuk direset.' });
      return;
    }

    const tempToken = String(Math.floor(100000 + Math.random() * 900000));
    const newHash = await bcrypt.hash(tempToken, 10);
    await pool.execute(
      'UPDATE users SET password_hash = ?, must_change_password = 1, temp_token_expires_at = DATE_ADD(NOW(), INTERVAL 30 MINUTE), token_version = token_version + 1 WHERE id = ?',
      [newHash, id]
    );
    await pool.execute(
      `UPDATE password_reset_requests
       SET status = 'Disetujui', resolved_at = CURRENT_TIMESTAMP
       WHERE user_id = ? AND status = 'Menunggu'`,
      [id]
    );

    await logAudit(
      req.user,
      'RESET_PASSWORD_USER',
      String(target.email),
      `Admin menerbitkan token sementara (berlaku 30 menit) untuk akun ${target.role} (${target.name}).`
    );

    void broadcastSync(['password_reset_requests', 'notifications', 'audit_logs']);
    res.json({ ok: true, user_id: id, temp_token: tempToken, expires_in_minutes: 30 });
  })
);

app.patch(
  '/api/admin/password-resets/:id',
  requireAuth,
  requireRole('ADMIN'),
  wrapAsync(async (req, res) => {
    const id = parsePositiveId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'ID permintaan tidak valid.' });
      return;
    }

    const parsed = resolveResetRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data persetujuan tidak valid.' });
      return;
    }

    const [reqRows] = await pool.execute<RowDataPacket[]>(
      'SELECT * FROM password_reset_requests WHERE id = ? LIMIT 1',
      [id]
    );
    if (reqRows.length === 0) {
      res.status(404).json({ error: 'Permintaan reset password tidak ditemukan.' });
      return;
    }

    const resetReq = reqRows[0];
    if (resetReq.status !== 'Menunggu') {
      res.status(400).json({ error: 'Permintaan reset password ini sudah diproses sebelumnya.' });
      return;
    }

    let generatedTempToken: string | undefined;
    if (parsed.data.status === 'Disetujui') {
      const [uRows] = await pool.execute<RowDataPacket[]>(
        'SELECT id, role, auth_provider FROM users WHERE id = ? LIMIT 1',
        [resetReq.user_id]
      );
      if (uRows.length === 0) {
        res.status(404).json({ error: 'Akun pengguna tidak ditemukan.' });
        return;
      }
      if (uRows[0].role === 'ADMIN') {
        res.status(403).json({ error: 'Password Admin tidak dapat direset melalui fitur ini.' });
        return;
      }
      if (uRows[0].auth_provider === 'GOOGLE') {
        res.status(400).json({ error: 'Akun Google tidak menggunakan password lokal.' });
        return;
      }

      generatedTempToken = String(Math.floor(100000 + Math.random() * 900000));
      const newHash = await bcrypt.hash(generatedTempToken, 10);
      await pool.execute(
        'UPDATE users SET password_hash = ?, must_change_password = 1, temp_token_expires_at = DATE_ADD(NOW(), INTERVAL 30 MINUTE), token_version = token_version + 1 WHERE id = ?',
        [newHash, resetReq.user_id]
      );
    }

    await pool.execute(
      `UPDATE password_reset_requests SET status = ?, resolved_at = CURRENT_TIMESTAMP WHERE id = ?`,
      [parsed.data.status, id]
    );

    await logAudit(
      req.user,
      parsed.data.status === 'Disetujui' ? 'SETUJUI_RESET_PASSWORD' : 'TOLAK_RESET_PASSWORD',
      String(resetReq.user_email),
      `Permintaan reset password #${id} (${resetReq.user_role}) ${parsed.data.status.toLowerCase()}.`
    );

    const [updatedRows] = await pool.execute<RowDataPacket[]>(
      'SELECT * FROM password_reset_requests WHERE id = ? LIMIT 1',
      [id]
    );

    void broadcastSync(['password_reset_requests', 'notifications', 'audit_logs']);
    res.json({
      ...updatedRows[0],
      ...(generatedTempToken ? { temp_token: generatedTempToken, expires_in_minutes: 30 } : {}),
    });
  })
);

app.patch(
  '/api/admin/users/:id/status',
  requireAuth,
  requireRole('ADMIN'),
  wrapAsync(async (req, res) => {
    const id = parsePositiveId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'ID akun tidak valid.' });
      return;
    }

    const parsed = patchUserStatusSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Status akun tidak valid.' });
      return;
    }

    const nextStatus = parsed.data.status;
    const updatedUser = await withTransaction(async (conn) => {
      const [rows] = await conn.execute<RowDataPacket[]>(
        'SELECT id, name, email, role FROM users WHERE id = ? LIMIT 1 FOR UPDATE',
        [id]
      );
      if (rows.length === 0) {
        throw new HttpError(404, 'Akun pengguna tidak ditemukan.');
      }
      const target = rows[0];
      if (target.role !== 'CITIZEN') {
        throw new HttpError(403, 'Hanya akun Warga yang dapat dinonaktifkan dari menu Manajemen Akun.');
      }

      await conn.execute(
        `UPDATE users
         SET status = ?,
             token_version = token_version + ${nextStatus === 'NONAKTIF' ? 1 : 0}
         WHERE id = ?`,
        [nextStatus, id]
      );

      await logAudit(
        req.user,
        'UBAH_STATUS_USER',
        String(target.email),
        `Status akun warga (${target.name}) diubah menjadi ${nextStatus}.`,
        conn
      );

      const [updatedRows] = await conn.execute<RowDataPacket[]>(
        'SELECT id, name, email, role, auth_provider, status, avatar FROM users WHERE id = ? LIMIT 1',
        [id]
      );
      return updatedRows[0];
    });

    void broadcastSync(['users', 'notifications', 'audit_logs']);
    res.json(updatedUser);
  })
);

app.get(
  '/api/audit-logs',
  requireAuth,
  requireRole('ADMIN'),
  wrapAsync(async (_req, res) => {
    const [rows] = await pool.execute<RowDataPacket[]>(
      'SELECT * FROM audit_logs ORDER BY created_at DESC, id DESC LIMIT 100'
    );
    res.json(rows);
  })
);

// --- BOOTSTRAP (FILTERED BY ROLE FOR DATA PRIVACY) ---
app.get(
  '/api/bootstrap',
  requireAuth,
  wrapAsync(async (req, res) => {
    const user = req.user!;
    const users =
      user.role === 'ADMIN'
        ? (
            await pool.execute<RowDataPacket[]>(
              'SELECT id, name, email, role, auth_provider, status, avatar FROM users ORDER BY id ASC'
            )
          )[0]
        : [];

    const drivers = await listDriversForUser(user);
    const [waste_types] = await pool.execute<RowDataPacket[]>('SELECT * FROM waste_types ORDER BY id ASC');
    const [facilities] = await pool.execute<RowDataPacket[]>('SELECT * FROM facilities ORDER BY id ASC');
    const transportations = await listTransportationsForUser(user);
    const deposits = await listDepositsForUser(user);
    const withdrawals = await listWithdrawalsForUser(user);
    const active_trips = await listActiveTripsForUser(user);
    const notifications = await listNotificationsForUser(user);
    const password_reset_requests =
      user.role === 'ADMIN'
        ? (
            await pool.execute<RowDataPacket[]>(
              `SELECT * FROM password_reset_requests
               ORDER BY FIELD(status, 'Menunggu', 'Disetujui', 'Ditolak'), id DESC
               LIMIT 50`
            )
          )[0]
        : [];

    res.json({
      users,
      drivers,
      waste_types,
      facilities,
      transportations,
      deposits,
      withdrawals,
      active_trips,
      notifications,
      password_reset_requests,
    });
  })
);

// --- DRIVERS CRUD (ADMIN ONLY FOR WRITE) ---
app.get(
  '/api/drivers',
  requireAuth,
  wrapAsync(async (req, res) => {
    res.json(await listDriversForUser(req.user!));
  })
);

app.post(
  '/api/drivers',
  requireAuth,
  requireRole('ADMIN'),
  wrapAsync(async (req, res) => {
    const parsed = createDriverSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data driver tidak valid.' });
      return;
    }

    const { name, email, password, phone, license_number, vehicle_number, assigned_route, status } = parsed.data;
    const passwordHash = await bcrypt.hash(password, 10);

    const createdRow = await withTransaction(async (conn) => {
      const [existingUser] = await conn.execute<RowDataPacket[]>(
        'SELECT id FROM users WHERE email = ? LIMIT 1 FOR UPDATE',
        [email]
      );
      if (existingUser.length > 0) {
        throw new HttpError(409, 'Email login tersebut sudah digunakan akun lain.');
      }

      const [userRes] = await conn.execute<ResultSetHeader>(
        `INSERT INTO users (name, email, password_hash, auth_provider, role, avatar)
         VALUES (?, ?, ?, 'LOCAL', 'DRIVER', ?)`,
        [name, email, passwordHash, makeAvatar(name)]
      );

      const [result] = await conn.execute<ResultSetHeader>(
        'INSERT INTO drivers (user_id, name, phone, license_number, vehicle_number, assigned_route, status) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [
          userRes.insertId,
          name,
          phone,
          license_number,
          vehicle_number,
          assigned_route || 'Demak Kota → TPA Candisari',
          status || 'AKTIF',
        ]
      );

      await logAudit(
        req.user,
        'TAMBAH_DRIVER',
        `${name} (${vehicle_number})`,
        `Driver baru didaftarkan dengan email ${email} (${status || 'AKTIF'}).`,
        conn
      );

      const [rows] = await conn.execute<RowDataPacket[]>(
        `SELECT d.*, u.email as email FROM drivers d LEFT JOIN users u ON d.user_id = u.id WHERE d.id = ?`,
        [result.insertId]
      );
      return rows[0];
    });

    void broadcastSync(['drivers', 'notifications', 'audit_logs']);
    res.status(201).json(createdRow);
  })
);

app.put(
  '/api/drivers/:id',
  requireAuth,
  requireRole('ADMIN'),
  wrapAsync(async (req, res) => {
    const id = parsePositiveId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'ID driver tidak valid.' });
      return;
    }

    const parsed = updateDriverSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data driver tidak valid.' });
      return;
    }

    const { name, email, password, phone, license_number, vehicle_number, assigned_route, status } = parsed.data;
    const passwordHash = password ? await bcrypt.hash(password, 10) : null;

    const updatedDriver = await withTransaction(async (conn) => {
      const [existing] = await conn.execute<RowDataPacket[]>(
        'SELECT * FROM drivers WHERE id = ? FOR UPDATE',
        [id]
      );
      if (existing.length === 0) {
        throw new HttpError(404, 'Driver tidak ditemukan.');
      }

      const driverRow = existing[0];
      await conn.execute(
        `UPDATE drivers
         SET name = ?, phone = ?, license_number = ?, vehicle_number = ?, assigned_route = ?, status = ?
         WHERE id = ?`,
        [name, phone, license_number, vehicle_number, assigned_route || 'Demak Kota → TPA Candisari', status || 'AKTIF', id]
      );

      if (status === 'NONAKTIF') {
        await conn.execute('DELETE FROM active_trips WHERE driver_id = ?', [id]);
      }

      if (driverRow.user_id) {
        if (email) {
          await conn.execute('UPDATE users SET name = ?, email = ? WHERE id = ?', [
            name,
            email,
            driverRow.user_id,
          ]);
        }
        await conn.execute(
          `UPDATE users
           SET status = ?,
               token_version = token_version + ${status === 'NONAKTIF' ? 1 : 0}
           WHERE id = ?`,
          [status || 'AKTIF', driverRow.user_id]
        );
        if (passwordHash) {
          await conn.execute('UPDATE users SET password_hash = ?, token_version = token_version + 1 WHERE id = ?', [
            passwordHash,
            driverRow.user_id,
          ]);
          await conn.execute(
            `UPDATE password_reset_requests
             SET status = 'Disetujui', resolved_at = CURRENT_TIMESTAMP
             WHERE user_id = ? AND status = 'Menunggu'`,
            [driverRow.user_id]
          );
          await logAudit(
            req.user,
            'RESET_PASSWORD_USER',
            email || String(name),
            `Admin mereset password akun DRIVER (${name}) melalui Master Driver.`,
            conn
          );
        }
      }

      await logAudit(
        req.user,
        'EDIT_DRIVER',
        `${name} (${vehicle_number})`,
        `Data driver #${id} diperbarui (${status || 'AKTIF'}).`,
        conn
      );

      const [rows] = await conn.execute<RowDataPacket[]>(
        `SELECT d.*, u.email as email FROM drivers d LEFT JOIN users u ON d.user_id = u.id WHERE d.id = ?`,
        [id]
      );
      return rows[0];
    });

    const syncTopics: SyncTopic[] =
      status === 'NONAKTIF'
        ? ['drivers', 'active_trips', 'notifications', 'audit_logs']
        : ['drivers', 'notifications', 'audit_logs'];
    if (password) syncTopics.push('password_reset_requests');
    void broadcastSync(syncTopics);
    res.json(updatedDriver);
  })
);

app.patch(
  '/api/drivers/:id/status',
  requireAuth,
  requireRole('ADMIN'),
  wrapAsync(async (req, res) => {
    const id = parsePositiveId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'ID driver tidak valid.' });
      return;
    }

    const parsed = patchDriverStatusSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Status driver tidak valid.' });
      return;
    }

    const nextStatus = parsed.data.status;
    const updatedDriver = await withTransaction(async (conn) => {
      const [existing] = await conn.execute<RowDataPacket[]>(
        'SELECT id, user_id, name, vehicle_number FROM drivers WHERE id = ? FOR UPDATE',
        [id]
      );
      if (existing.length === 0) {
        throw new HttpError(404, 'Driver tidak ditemukan.');
      }

      await conn.execute('UPDATE drivers SET status = ? WHERE id = ?', [nextStatus, id]);
      if (existing[0].user_id) {
        await conn.execute(
          `UPDATE users
           SET status = ?,
               token_version = token_version + ${nextStatus === 'NONAKTIF' ? 1 : 0}
           WHERE id = ?`,
          [nextStatus, existing[0].user_id]
        );
      }
      if (nextStatus === 'NONAKTIF') {
        await conn.execute('DELETE FROM active_trips WHERE driver_id = ?', [id]);
      }

      await logAudit(
        req.user,
        'UBAH_STATUS_DRIVER',
        `${existing[0].name} (${existing[0].vehicle_number})`,
        `Status armada diubah menjadi ${nextStatus}.`,
        conn
      );

      const [rows] = await conn.execute<RowDataPacket[]>(
        `SELECT d.*, u.email as email FROM drivers d LEFT JOIN users u ON d.user_id = u.id WHERE d.id = ?`,
        [id]
      );
      return rows[0];
    });

    void broadcastSync(['drivers', 'active_trips', 'notifications', 'audit_logs']);
    res.json(updatedDriver);
  })
);

app.post(
  '/api/waste-types',
  requireAuth,
  requireRole('ADMIN'),
  wrapAsync(async (req, res) => {
    const parsed = wasteTypeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data jenis sampah tidak valid.' });
      return;
    }

    const { code, name, label, color_hex, price_per_kg } = parsed.data;
    const [existing] = await pool.execute<RowDataPacket[]>(
      'SELECT id FROM waste_types WHERE code = ? LIMIT 1',
      [code]
    );
    if (existing.length > 0) {
      res.status(409).json({ error: `Kode kategori "${code}" sudah digunakan.` });
      return;
    }

    const [result] = await pool.execute<ResultSetHeader>(
      'INSERT INTO waste_types (code, name, label, color_hex, price_per_kg) VALUES (?, ?, ?, ?, ?)',
      [code, name, label, color_hex, price_per_kg]
    );

    const [rows] = await pool.execute<RowDataPacket[]>('SELECT * FROM waste_types WHERE id = ?', [
      result.insertId,
    ]);
    await logAudit(req.user, 'TAMBAH_JENIS_SAMPAH', `${name} (${code})`, `Harga Rp ${price_per_kg.toLocaleString('id-ID')}/kg`);
    void broadcastSync(['waste_types', 'audit_logs']);
    res.status(201).json(rows[0]);
  })
);

app.put(
  '/api/waste-types/:id',
  requireAuth,
  requireRole('ADMIN'),
  wrapAsync(async (req, res) => {
    const id = parsePositiveId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'ID jenis sampah tidak valid.' });
      return;
    }

    const parsed = wasteTypeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data jenis sampah tidak valid.' });
      return;
    }

    const { code, name, label, color_hex, price_per_kg } = parsed.data;
    let renamed = false;
    const updatedWasteType = await withTransaction(async (conn) => {
      const [existing] = await conn.execute<RowDataPacket[]>(
        'SELECT id, name FROM waste_types WHERE id = ? FOR UPDATE',
        [id]
      );
      if (existing.length === 0) {
        throw new HttpError(404, 'Jenis sampah tidak ditemukan.');
      }

      const [dup] = await conn.execute<RowDataPacket[]>(
        'SELECT id FROM waste_types WHERE code = ? AND id <> ? LIMIT 1',
        [code, id]
      );
      if (dup.length > 0) {
        throw new HttpError(409, `Kode kategori "${code}" sudah digunakan kategori lain.`);
      }

      const prevName = String(existing[0].name);
      renamed = prevName !== name;

      await conn.execute(
        'UPDATE waste_types SET code = ?, name = ?, label = ?, color_hex = ?, price_per_kg = ? WHERE id = ?',
        [code, name, label, color_hex, price_per_kg, id]
      );

      if (renamed) {
        await conn.execute(
          `UPDATE deposits
           SET waste_category = ?, waste_type_id = ?
           WHERE waste_type_id = ? OR LOWER(TRIM(waste_category)) = LOWER(TRIM(?))`,
          [name, id, id, prevName]
        );
      }

      await logAudit(
        req.user,
        'EDIT_JENIS_SAMPAH',
        `${name} (${code})`,
        `Harga Rp ${price_per_kg.toLocaleString('id-ID')}/kg`,
        conn
      );

      const [rows] = await conn.execute<RowDataPacket[]>('SELECT * FROM waste_types WHERE id = ?', [id]);
      return rows[0];
    });

    void broadcastSync(renamed ? ['waste_types', 'deposits', 'audit_logs'] : ['waste_types', 'audit_logs']);
    res.json(updatedWasteType);
  })
);

app.delete(
  '/api/waste-types/:id',
  requireAuth,
  requireRole('ADMIN'),
  wrapAsync(async (req, res) => {
    const id = parsePositiveId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'ID jenis sampah tidak valid.' });
      return;
    }

    const [existing] = await pool.execute<RowDataPacket[]>('SELECT id FROM waste_types WHERE id = ?', [id]);
    if (existing.length === 0) {
      res.status(404).json({ error: 'Jenis sampah tidak ditemukan.' });
      return;
    }

    const [usedTransportRows] = await pool.execute<RowDataPacket[]>(
      'SELECT COUNT(*) as count FROM transportations WHERE waste_type_id = ?',
      [id]
    );
    const [usedDepositRows] = await pool.execute<RowDataPacket[]>(
      'SELECT COUNT(*) as count FROM deposits WHERE waste_type_id = ?',
      [id]
    );
    if (Number(usedTransportRows[0]?.count || 0) > 0 || Number(usedDepositRows[0]?.count || 0) > 0) {
      res.status(409).json({
        error: 'Jenis sampah tidak dapat dihapus karena masih digunakan pada riwayat pengangkutan atau setoran warga.',
      });
      return;
    }

    await pool.execute('DELETE FROM waste_types WHERE id = ?', [id]);
    await logAudit(req.user, 'HAPUS_JENIS_SAMPAH', `Jenis #${id}`, 'Kategori sampah dihapus oleh Admin.');
    void broadcastSync(['waste_types', 'audit_logs']);
    res.json({ deleted: true, id });
  })
);

app.patch(
  '/api/waste-types/:id/price',
  requireAuth,
  requireRole('ADMIN'),
  wrapAsync(async (req, res) => {
    const id = parsePositiveId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'ID jenis sampah tidak valid.' });
      return;
    }

    const parsed = wastePriceSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data harga tidak valid.' });
      return;
    }

    const [existing] = await pool.execute<RowDataPacket[]>('SELECT id FROM waste_types WHERE id = ?', [id]);
    if (existing.length === 0) {
      res.status(404).json({ error: 'Jenis sampah tidak ditemukan.' });
      return;
    }

    await pool.execute('UPDATE waste_types SET price_per_kg = ? WHERE id = ?', [
      parsed.data.price_per_kg,
      id,
    ]);
    const [rows] = await pool.execute<RowDataPacket[]>('SELECT * FROM waste_types WHERE id = ?', [id]);
    await logAudit(
      req.user,
      'UBAH_HARGA_SAMPAH',
      String(rows[0]?.name || `#${id}`),
      `Tarif diubah ke Rp ${parsed.data.price_per_kg.toLocaleString('id-ID')}/kg`
    );
    void broadcastSync(['waste_types', 'audit_logs']);
    res.json(rows[0]);
  })
);

app.delete(
  '/api/drivers/:id',
  requireAuth,
  requireRole('ADMIN'),
  wrapAsync(async (req, res) => {
    const id = parsePositiveId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'ID driver tidak valid.' });
      return;
    }

    await withTransaction(async (conn) => {
      const [existing] = await conn.execute<RowDataPacket[]>(
        'SELECT user_id, name, vehicle_number FROM drivers WHERE id = ? FOR UPDATE',
        [id]
      );
      if (existing.length === 0) {
        throw new HttpError(404, 'Driver tidak ditemukan.');
      }

      const [tripCount] = await conn.execute<RowDataPacket[]>(
        'SELECT COUNT(*) as count FROM transportations WHERE driver_id = ? FOR UPDATE',
        [id]
      );
      if (Number(tripCount[0]?.count || 0) > 0) {
        throw new HttpError(
          409,
          'Driver tidak dapat dihapus karena masih memiliki riwayat pengangkutan. Gunakan tombol Nonaktifkan Armada untuk menghentikan operasionalnya.'
        );
      }

      const { user_id: userId, name, vehicle_number } = existing[0];
      await conn.execute<ResultSetHeader>('DELETE FROM drivers WHERE id = ?', [id]);
      if (userId) {
        await conn.execute('DELETE FROM users WHERE id = ? AND role = ?', [userId, 'DRIVER']);
      }

      await logAudit(
        req.user,
        'HAPUS_DRIVER',
        `${name} (${vehicle_number})`,
        `Driver #${id} dan akun login terkait dihapus oleh Admin.`,
        conn
      );
    });

    void broadcastSync(['drivers', 'active_trips', 'notifications', 'audit_logs']);
    res.json({ deleted: true, id });
  })
);

// --- TRANSPORTATIONS CRUD ---
app.get(
  '/api/transportations',
  requireAuth,
  wrapAsync(async (req, res) => {
    res.json(await listTransportationsForUser(req.user!));
  })
);

app.post(
  '/api/transportations',
  requireAuth,
  requireRole('ADMIN', 'DRIVER'),
  wrapAsync(async (req, res) => {
    const parsed = transportSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data pengangkutan tidak valid.' });
      return;
    }

    const {
      driver_id,
      waste_type_id,
      weight_kg,
      origin_location,
      destination,
      transport_date,
      transport_time,
      status,
      notes,
    } = parsed.data;

    const effectiveDriverId =
      req.user?.role === 'DRIVER' && req.user.driver_id ? req.user.driver_id : driver_id;

    if (!effectiveDriverId) {
      res.status(400).json({ error: 'Driver wajib dipilih.' });
      return;
    }

    const driverCheck = await isDriverActive(effectiveDriverId);
    if (!driverCheck.exists) {
      res.status(404).json({ error: 'Driver tidak ditemukan.' });
      return;
    }
    if (!driverCheck.active) {
      res.status(403).json({
        error: 'Armada/driver sedang berstatus NONAKTIF oleh Admin DLH.',
      });
      return;
    }

    const dateStr = transport_date || getWibDateKey();
    const timeStr =
      transport_time ||
      `${new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' })} WIB`;

    const createdTransport = await withTransaction(async (conn) => {
      const [facRows] = await conn.execute<RowDataPacket[]>(
        'SELECT id, name FROM facilities WHERE LOWER(name) = LOWER(?) LIMIT 1 FOR UPDATE',
        [destination]
      );
      const targetFacilityId = facRows.length > 0 ? Number(facRows[0].id) : null;
      const canonicalDest = facRows.length > 0 ? String(facRows[0].name) : destination;

      const [lastRows] = await conn.execute<RowDataPacket[]>(
        'SELECT id FROM transportations ORDER BY id DESC LIMIT 1 FOR UPDATE'
      );
      const nextId = Number(lastRows[0]?.id || 0) + 1;
      const ticket_code = `RIT-${getWibYear()}-${String(nextId).padStart(3, '0')}`;

      const effectiveStatus = status || 'Terverifikasi';
      const [result] = await conn.execute<ResultSetHeader>(
        `INSERT INTO transportations
          (ticket_code, driver_id, waste_type_id, facility_id, weight_kg, origin_location, destination, transport_date, transport_time, status, notes, proof_image)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          ticket_code,
          effectiveDriverId,
          waste_type_id,
          targetFacilityId,
          weight_kg,
          origin_location,
          canonicalDest,
          dateStr,
          timeStr,
          effectiveStatus,
          notes || '',
          parsed.data.proof_image || null,
        ]
      );

      if (isActiveTransportLoadStatus(effectiveStatus)) {
        await adjustFacilityLoad({ id: targetFacilityId, name: canonicalDest }, weight_kg / 1000, conn);
      }

      // Keep step 4 ('Selesai') visible in active_trips until next 07:00 WIB reset
      await conn.execute(
        `INSERT INTO active_trips (driver_id, current_step, status_label, origin_location, destination, updated_at)
         VALUES (?, 4, 'Selesai', ?, ?, CURRENT_TIMESTAMP)
         ON DUPLICATE KEY UPDATE
           current_step = 4,
           status_label = 'Selesai',
           origin_location = VALUES(origin_location),
           destination = VALUES(destination),
           updated_at = CURRENT_TIMESTAMP`,
        [effectiveDriverId, origin_location, canonicalDest]
      );

      await logAudit(
        req.user,
        'TAMBAH_PENGANGKUTAN',
        ticket_code,
        `${origin_location} → ${canonicalDest} (${weight_kg} kg, status: ${status || 'Terverifikasi'})`,
        conn
      );

      const [rows] = await conn.execute<RowDataPacket[]>(
        `SELECT
          t.*,
          d.name as driver_name,
          d.vehicle_number as vehicle_number,
          w.label as waste_type_name,
          w.code as waste_type_code,
          w.color_hex as waste_color_hex
         FROM transportations t
         JOIN drivers d ON t.driver_id = d.id
         JOIN waste_types w ON t.waste_type_id = w.id
         WHERE t.id = ?`,
        [result.insertId]
      );
      return rows[0];
    });

    void broadcastSync(['transportations', 'facilities', 'active_trips', 'notifications', 'audit_logs']);
    res.status(201).json(createdTransport);
  })
);

app.put(
  '/api/transportations/:id',
  requireAuth,
  requireRole('ADMIN'),
  wrapAsync(async (req, res) => {
    const id = parsePositiveId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'ID ritase tidak valid.' });
      return;
    }

    const parsed = transportSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data ritase tidak valid.' });
      return;
    }

    const { driver_id, waste_type_id, weight_kg, origin_location, destination, transport_date, status, notes } =
      parsed.data;

    if (!driver_id) {
      res.status(400).json({ error: 'Driver wajib dipilih.' });
      return;
    }

    const updatedTransport = await withTransaction(async (conn) => {
      const [existing] = await conn.execute<RowDataPacket[]>(
        'SELECT id, ticket_code, weight_kg, destination, facility_id, status FROM transportations WHERE id = ? FOR UPDATE',
        [id]
      );
      if (existing.length === 0) {
        throw new HttpError(404, 'Data ritase tidak ditemukan.');
      }

      const prevWeightKg = Number(existing[0].weight_kg);
      const prevDestination = String(existing[0].destination);
      const prevFacilityId = existing[0].facility_id ? Number(existing[0].facility_id) : null;
      const prevStatus = existing[0].status;
      const nextStatus = status || 'Terverifikasi';

      const [facRows] = await conn.execute<RowDataPacket[]>(
        'SELECT id, name FROM facilities WHERE LOWER(name) = LOWER(?) LIMIT 1 FOR UPDATE',
        [destination]
      );
      const nextFacilityId = facRows.length > 0 ? Number(facRows[0].id) : null;
      const canonicalDest = facRows.length > 0 ? String(facRows[0].name) : destination;

      await conn.execute(
        `UPDATE transportations
         SET driver_id = ?, waste_type_id = ?, facility_id = ?, weight_kg = ?, origin_location = ?, destination = ?, transport_date = ?, status = ?, notes = ?
         WHERE id = ?`,
        [
          driver_id,
          waste_type_id,
          nextFacilityId,
          weight_kg,
          origin_location,
          canonicalDest,
          transport_date || getWibDateKey(),
          nextStatus,
          notes || '',
          id,
        ]
      );

      const prevDelta = isActiveTransportLoadStatus(prevStatus) ? prevWeightKg / 1000 : 0;
      const nextDelta = isActiveTransportLoadStatus(nextStatus) ? weight_kg / 1000 : 0;
      const sameFacility =
        (prevFacilityId !== null && nextFacilityId !== null && prevFacilityId === nextFacilityId) ||
        prevDestination.toLowerCase() === canonicalDest.toLowerCase();

      if (sameFacility) {
        await adjustFacilityLoad({ id: nextFacilityId, name: canonicalDest }, nextDelta - prevDelta, conn);
      } else {
        await adjustFacilityLoad({ id: prevFacilityId, name: prevDestination }, -prevDelta, conn);
        await adjustFacilityLoad({ id: nextFacilityId, name: canonicalDest }, nextDelta, conn);
      }

      await logAudit(
        req.user,
        'EDIT_PENGANGKUTAN',
        String(existing[0].ticket_code || `Ritase #${id}`),
        `${origin_location} → ${canonicalDest} (${prevWeightKg} kg → ${weight_kg} kg, status: ${status || 'Terverifikasi'})`,
        conn
      );

      const [rows] = await conn.execute<RowDataPacket[]>(
        `SELECT
          t.*,
          d.name as driver_name,
          d.vehicle_number as vehicle_number,
          w.label as waste_type_name,
          w.code as waste_type_code,
          w.color_hex as waste_color_hex
         FROM transportations t
         JOIN drivers d ON t.driver_id = d.id
         JOIN waste_types w ON t.waste_type_id = w.id
         WHERE t.id = ?`,
        [id]
      );
      return rows[0];
    });

    void broadcastSync(['transportations', 'facilities', 'notifications', 'audit_logs']);
    res.json(updatedTransport);
  })
);

app.delete(
  '/api/transportations/:id',
  requireAuth,
  requireRole('ADMIN'),
  wrapAsync(async (req, res) => {
    const id = parsePositiveId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'ID ritase tidak valid.' });
      return;
    }
    await withTransaction(async (conn) => {
      const [existing] = await conn.execute<RowDataPacket[]>(
        'SELECT id, ticket_code, weight_kg, destination, facility_id, status FROM transportations WHERE id = ? FOR UPDATE',
        [id]
      );
      if (existing.length === 0) {
        throw new HttpError(404, 'Data ritase tidak ditemukan.');
      }

      const [result] = await conn.execute<ResultSetHeader>('DELETE FROM transportations WHERE id = ?', [id]);
      if (result.affectedRows === 0) {
        throw new HttpError(404, 'Data ritase tidak ditemukan.');
      }

      if (isActiveTransportLoadStatus(existing[0].status)) {
        await adjustFacilityLoad(
          {
            id: existing[0].facility_id ? Number(existing[0].facility_id) : null,
            name: String(existing[0].destination),
          },
          -(Number(existing[0].weight_kg) / 1000),
          conn
        );
      }

      await logAudit(
        req.user,
        'HAPUS_PENGANGKUTAN',
        String(existing[0].ticket_code || `Ritase #${id}`),
        `Log ritase ${existing[0].destination} (${existing[0].weight_kg} kg) dihapus oleh Admin.`,
        conn
      );
    });

    void broadcastSync(['transportations', 'facilities', 'notifications', 'audit_logs']);
    res.json({ deleted: true, id });
  })
);

// --- FACILITIES CRUD (ADMIN ONLY FOR WRITE) ---
app.get(
  '/api/facilities',
  requireAuth,
  wrapAsync(async (_req, res) => {
    const [rows] = await pool.execute<RowDataPacket[]>('SELECT * FROM facilities ORDER BY id ASC');
    res.json(rows);
  })
);

app.post(
  '/api/facilities',
  requireAuth,
  requireRole('ADMIN'),
  wrapAsync(async (req, res) => {
    const parsed = facilitySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data fasilitas tidak valid.' });
      return;
    }

    const {
      name,
      type,
      district,
      address,
      capacity_ton,
      current_load_ton,
      recycled_percentage,
      operating_hours,
      accepted_wastes,
      coords,
    } = parsed.data;

    const [result] = await pool.execute<ResultSetHeader>(
      `INSERT INTO facilities
        (name, type, district, address, capacity_ton, current_load_ton, recycled_percentage, operating_hours, accepted_wastes, coords)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        name,
        type || 'TPS_3R',
        district,
        address,
        capacity_ton,
        Math.max(0, current_load_ton || 0),
        recycled_percentage || 0,
        operating_hours || '08:00 - 16:00 WIB',
        accepted_wastes || 'Organik, Anorganik',
        coords || '-6.8945, 110.6382',
      ]
    );

    const [rows] = await pool.execute<RowDataPacket[]>('SELECT * FROM facilities WHERE id = ?', [result.insertId]);
    await logAudit(
      req.user,
      'TAMBAH_FASILITAS',
      name,
      `${type || 'TPS_3R'} di Kec. ${district} (kapasitas ${capacity_ton} Ton)`
    );
    void broadcastSync(['facilities', 'notifications', 'audit_logs']);
    res.status(201).json(rows[0]);
  })
);

app.put(
  '/api/facilities/:id',
  requireAuth,
  requireRole('ADMIN'),
  wrapAsync(async (req, res) => {
    const id = parsePositiveId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'ID fasilitas tidak valid.' });
      return;
    }

    const parsed = facilitySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data fasilitas tidak valid.' });
      return;
    }

    const {
      name,
      type,
      district,
      address,
      capacity_ton,
      current_load_ton,
      recycled_percentage,
      operating_hours,
      accepted_wastes,
      coords,
    } = parsed.data;

    let renamed = false;
    const updatedFacility = await withTransaction(async (conn) => {
      const [existing] = await conn.execute<RowDataPacket[]>(
        'SELECT id, name FROM facilities WHERE id = ? FOR UPDATE',
        [id]
      );
      if (existing.length === 0) {
        throw new HttpError(404, 'Fasilitas tidak ditemukan.');
      }

      const prevName = String(existing[0].name);
      renamed = prevName !== name;

      await conn.execute(
        `UPDATE facilities
         SET name = ?, type = ?, district = ?, address = ?, capacity_ton = ?, current_load_ton = ?, recycled_percentage = ?, operating_hours = ?, accepted_wastes = ?, coords = ?
         WHERE id = ?`,
        [
          name,
          type || 'TPS_3R',
          district,
          address,
          capacity_ton,
          Math.max(0, current_load_ton || 0),
          recycled_percentage || 0,
          operating_hours || '08:00 - 16:00 WIB',
          accepted_wastes || 'Organik, Anorganik',
          coords || '-6.8945, 110.6382',
          id,
        ]
      );

      if (renamed) {
        await conn.execute(
          `UPDATE transportations
           SET destination = ?, facility_id = ?
           WHERE facility_id = ? OR LOWER(destination) = LOWER(?)`,
          [name, id, id, prevName]
        );
        await conn.execute(
          `UPDATE active_trips SET destination = ? WHERE LOWER(destination) = LOWER(?)`,
          [name, prevName]
        );
      }

      await logAudit(
        req.user,
        'EDIT_FASILITAS',
        name,
        renamed
          ? `Nama diperbarui dari "${prevName}" ke "${name}", kapasitas ${capacity_ton} Ton.`
          : `Data fasilitas Kec. ${district} diperbarui (kapasitas ${capacity_ton} Ton).`,
        conn
      );

      const [rows] = await conn.execute<RowDataPacket[]>('SELECT * FROM facilities WHERE id = ?', [id]);
      return rows[0];
    });

    void broadcastSync(
      renamed
        ? ['facilities', 'transportations', 'active_trips', 'notifications', 'audit_logs']
        : ['facilities', 'notifications', 'audit_logs']
    );
    res.json(updatedFacility);
  })
);

app.patch(
  '/api/facilities/:id',
  requireAuth,
  requireRole('ADMIN'),
  wrapAsync(async (req, res) => {
    const id = parsePositiveId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'ID fasilitas tidak valid.' });
      return;
    }

    const parsed = patchFacilitySchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data volume fasilitas tidak valid.' });
      return;
    }

    const [existing] = await pool.execute<RowDataPacket[]>(
      'SELECT name, current_load_ton, recycled_percentage FROM facilities WHERE id = ?',
      [id]
    );
    if (existing.length === 0) {
      res.status(404).json({ error: 'Fasilitas tidak ditemukan.' });
      return;
    }

    const nextLoad = parsed.data.current_load_ton ?? Number(existing[0].current_load_ton);
    const nextRecycled = parsed.data.recycled_percentage ?? Number(existing[0].recycled_percentage);

    await pool.execute(
      'UPDATE facilities SET current_load_ton = ?, recycled_percentage = ? WHERE id = ?',
      [nextLoad, nextRecycled, id]
    );

    await logAudit(
      req.user,
      'UBAH_VOLUME_FASILITAS',
      String(existing[0].name),
      `Beban diatur ke ${nextLoad} Ton (daur ulang ${nextRecycled}%).`
    );

    const [rows] = await pool.execute<RowDataPacket[]>('SELECT * FROM facilities WHERE id = ?', [id]);
    void broadcastSync(['facilities', 'notifications', 'audit_logs']);
    res.json(rows[0]);
  })
);

app.delete(
  '/api/facilities/:id',
  requireAuth,
  requireRole('ADMIN'),
  wrapAsync(async (req, res) => {
    const id = parsePositiveId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'ID fasilitas tidak valid.' });
      return;
    }
    await withTransaction(async (conn) => {
      const [existing] = await conn.execute<RowDataPacket[]>(
        'SELECT name FROM facilities WHERE id = ? FOR UPDATE',
        [id]
      );
      if (existing.length === 0) {
        throw new HttpError(404, 'Fasilitas tidak ditemukan.');
      }

      const facName = String(existing[0].name);
      const [depCount] = await conn.execute<RowDataPacket[]>(
        'SELECT COUNT(*) as count FROM deposits WHERE facility_id = ?',
        [id]
      );
      const [wdCount] = await conn.execute<RowDataPacket[]>(
        'SELECT COUNT(*) as count FROM withdrawals WHERE facility_id = ?',
        [id]
      );
      const [txCount] = await conn.execute<RowDataPacket[]>(
        'SELECT COUNT(*) as count FROM transportations WHERE facility_id = ? OR LOWER(destination) = LOWER(?)',
        [id, facName]
      );
      if (
        Number(depCount[0]?.count || 0) > 0 ||
        Number(wdCount[0]?.count || 0) > 0 ||
        Number(txCount[0]?.count || 0) > 0
      ) {
        throw new HttpError(
          409,
          'Fasilitas tidak dapat dihapus karena masih memiliki riwayat pengangkutan, setoran, atau penarikan saldo warga.'
        );
      }

      const [result] = await conn.execute<ResultSetHeader>('DELETE FROM facilities WHERE id = ?', [id]);
      if (result.affectedRows === 0) {
        throw new HttpError(404, 'Fasilitas tidak ditemukan.');
      }
      await logAudit(req.user, 'HAPUS_FASILITAS', facName, `Fasilitas #${id} dihapus oleh Admin.`, conn);
    });

    void broadcastSync(['facilities', 'notifications', 'audit_logs']);
    res.json({ deleted: true, id });
  })
);

// --- DEPOSITS ---
app.get(
  '/api/deposits',
  requireAuth,
  wrapAsync(async (req, res) => {
    res.json(await listDepositsForUser(req.user!));
  })
);

app.post(
  '/api/deposits',
  requireAuth,
  requireRole('ADMIN', 'CITIZEN'),
  wrapAsync(async (req, res) => {
    const parsed = depositSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data setoran tidak valid.' });
      return;
    }

    const { citizen_name, facility_id, waste_category, weight_kg, deposit_date, notes, proof_image } =
      parsed.data;

    const effectiveName = req.user?.role === 'CITIZEN' ? req.user.name : String(citizen_name || '').trim();
    const effectiveUserId = req.user?.role === 'CITIZEN' ? req.user.id : null;

    if (!effectiveName) {
      res.status(400).json({ error: 'Nama warga wajib diisi.' });
      return;
    }

    const createdDeposit = await withTransaction(async (conn) => {
      const [facRows] = await conn.execute<RowDataPacket[]>(
        'SELECT id, name FROM facilities WHERE id = ? LIMIT 1 FOR UPDATE',
        [facility_id]
      );
      if (facRows.length === 0) {
        throw new HttpError(404, 'Fasilitas Bank Sampah / TPS 3R tidak ditemukan.');
      }

      const [wtRows] = await conn.execute<RowDataPacket[]>(
        'SELECT id, name, price_per_kg FROM waste_types WHERE LOWER(name) = LOWER(?) OR LOWER(label) = LOWER(?) LIMIT 1',
        [waste_category, waste_category]
      );
      if (wtRows.length === 0) {
        throw new HttpError(400, 'Jenis sampah tidak ditemukan pada daftar tarif resmi DLH.');
      }
      const wasteTypeId = Number(wtRows[0].id);
      const canonicalCategory = String(wtRows[0].name);
      const authoritativeValueIdr = Math.round(weight_kg * Number(wtRows[0].price_per_kg || 0));

      const [lastRows] = await conn.execute<RowDataPacket[]>(
        'SELECT id FROM deposits ORDER BY id DESC LIMIT 1 FOR UPDATE'
      );
      const nextNum = Number(lastRows[0]?.id || 0) + 91;
      const deposit_code = `STR-${getWibYear()}-${String(nextNum).padStart(3, '0')}`;
      const dateStr = deposit_date || getWibDateKey();

      const [result] = await conn.execute<ResultSetHeader>(
        `INSERT INTO deposits
          (deposit_code, user_id, citizen_name, facility_id, waste_type_id, waste_category, weight_kg, estimated_value_idr, deposit_date, status, notes, proof_image)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          deposit_code,
          effectiveUserId,
          effectiveName,
          facility_id,
          wasteTypeId,
          canonicalCategory,
          weight_kg,
          authoritativeValueIdr,
          dateStr,
          'Tercatat',
          notes || '',
          proof_image || null,
        ]
      );

      await logAudit(
        req.user,
        'SETOR_SAMPAH',
        deposit_code,
        `${effectiveName} menyetor ${weight_kg} kg ${canonicalCategory} ke ${facRows[0].name} (Rp ${authoritativeValueIdr.toLocaleString('id-ID')})`,
        conn
      );

      const [rows] = await conn.execute<RowDataPacket[]>(
        `SELECT dep.*, f.name as facility_name
         FROM deposits dep
         JOIN facilities f ON dep.facility_id = f.id
         WHERE dep.id = ?`,
        [result.insertId]
      );
      return rows[0];
    });

    void broadcastSync(['deposits', 'notifications', 'audit_logs']);
    res.status(201).json(createdDeposit);
  })
);

app.patch(
  '/api/deposits/:id/status',
  requireAuth,
  requireRole('ADMIN'),
  wrapAsync(async (req, res) => {
    const id = parsePositiveId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'ID setoran tidak valid.' });
      return;
    }

    const parsed = patchDepositStatusSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Status setoran tidak valid.' });
      return;
    }

    const nextStatus = parsed.data.status;
    const rejectionReason =
      nextStatus === 'Ditolak' ? String(parsed.data.rejection_reason || '').trim() : null;
    const updatedDeposit = await withTransaction(async (conn) => {
      const [existing] = await conn.execute<RowDataPacket[]>(
        'SELECT id, deposit_code, facility_id, weight_kg, status FROM deposits WHERE id = ? FOR UPDATE',
        [id]
      );
      if (existing.length === 0) {
        throw new HttpError(404, 'Data setoran tidak ditemukan.');
      }

      await conn.execute('UPDATE deposits SET status = ?, rejection_reason = ? WHERE id = ?', [
        nextStatus,
        rejectionReason,
        id,
      ]);
      await logAudit(
        req.user,
        'VERIFIKASI_SETORAN',
        String(existing[0].deposit_code || `Setoran #${id}`),
        rejectionReason
          ? `Status diubah menjadi ${nextStatus} (Alasan: ${rejectionReason})`
          : `Status diubah menjadi ${nextStatus}`,
        conn
      );

      const wasVerified = isVerifiedDepositStatus(existing[0].status);
      const isNowVerified = isVerifiedDepositStatus(nextStatus);
      const depositTons = Number(existing[0].weight_kg) / 1000;
      if (!wasVerified && isNowVerified) {
        await adjustFacilityLoad({ id: Number(existing[0].facility_id) }, depositTons, conn);
      } else if (wasVerified && !isNowVerified) {
        await adjustFacilityLoad({ id: Number(existing[0].facility_id) }, -depositTons, conn);
      }

      const [rows] = await conn.execute<RowDataPacket[]>(
        `SELECT dep.*, f.name as facility_name
         FROM deposits dep
         JOIN facilities f ON dep.facility_id = f.id
         WHERE dep.id = ?`,
        [id]
      );
      return rows[0];
    });

    void broadcastSync(['deposits', 'facilities', 'notifications', 'audit_logs']);
    res.json(updatedDeposit);
  })
);

app.delete(
  '/api/deposits/:id',
  requireAuth,
  requireRole('ADMIN'),
  (_req, res) => {
    res.status(403).json({
      error:
        'Transaksi setoran warga bersifat permanen (audit trail) dan tidak dapat dihapus. Ubah status menjadi Ditolak jika setoran tidak valid.',
    });
  }
);

// --- WITHDRAWALS (PENARIKAN SALDO BANK SAMPAH) ---
async function listWithdrawalsForUser(user: { id: number; role: string }): Promise<RowDataPacket[]> {
  if (user.role === 'ADMIN') {
    const [rows] = await pool.execute<RowDataPacket[]>(
      `SELECT w.*, f.name as facility_name
       FROM withdrawals w
       JOIN facilities f ON w.facility_id = f.id
       ORDER BY w.id DESC`
    );
    return rows;
  }
  if (user.role === 'CITIZEN') {
    const [rows] = await pool.execute<RowDataPacket[]>(
      `SELECT w.*, f.name as facility_name
       FROM withdrawals w
       JOIN facilities f ON w.facility_id = f.id
       WHERE w.user_id = ?
       ORDER BY w.id DESC`,
      [user.id]
    );
    return rows;
  }
  return [];
}

app.post(
  '/api/withdrawals',
  requireAuth,
  requireRole('CITIZEN', 'ADMIN'),
  wrapAsync(async (req, res) => {
    const user = req.user!;
    const parsed = createWithdrawalSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data penarikan tidak valid.' });
      return;
    }

    const { facility_id, amount_idr, method, account_info, notes } = parsed.data;
    if (method === 'TRANSFER' && !account_info.trim()) {
      res.status(400).json({ error: 'Nomor rekening / e-wallet wajib diisi untuk metode TRANSFER.' });
      return;
    }

    const createdWithdrawal = await withTransaction(async (conn) => {
      // Lock the user row first so concurrent withdrawal requests serialize safely
      await conn.execute<RowDataPacket[]>('SELECT id FROM users WHERE id = ? FOR UPDATE', [user.id]);

      const [facRows] = await conn.execute<RowDataPacket[]>(
        'SELECT id FROM facilities WHERE id = ? LIMIT 1',
        [facility_id]
      );
      if (facRows.length === 0) {
        throw new HttpError(404, 'Fasilitas Bank Sampah tidak ditemukan.');
      }

      const [depRows] = await conn.execute<RowDataPacket[]>(
        `SELECT COALESCE(SUM(estimated_value_idr), 0) as total_verified
         FROM deposits
         WHERE (user_id = ? OR (user_id IS NULL AND LOWER(citizen_name) = LOWER(?)))
           AND status IN ('Terverifikasi', 'Selesai')`,
        [user.id, user.name]
      );
      const [wdRows] = await conn.execute<RowDataPacket[]>(
        `SELECT COALESCE(SUM(amount_idr), 0) as total_withdrawn
         FROM withdrawals
         WHERE user_id = ? AND status IN ('Menunggu', 'Disetujui')`,
        [user.id]
      );

      const availableBalance =
        Number(depRows[0]?.total_verified || 0) - Number(wdRows[0]?.total_withdrawn || 0);

      if (amount_idr > availableBalance) {
        throw new HttpError(
          400,
          `Saldo terverifikasi tidak mencukupi. Maksimal yang dapat ditarik: Rp ${Math.max(0, availableBalance).toLocaleString('id-ID')}.`
        );
      }

      const [lastWdRows] = await conn.execute<RowDataPacket[]>(
        'SELECT id FROM withdrawals ORDER BY id DESC LIMIT 1 FOR UPDATE'
      );
      const nextWdNum = Number(lastWdRows[0]?.id || 0) + 1;
      const withdrawal_code = `WDR-${getWibYear()}-${String(nextWdNum).padStart(3, '0')}`;
      const [result] = await conn.execute<ResultSetHeader>(
        `INSERT INTO withdrawals (withdrawal_code, user_id, citizen_name, facility_id, amount_idr, method, account_info, status, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'Menunggu', ?)`,
        [withdrawal_code, user.id, user.name, facility_id, amount_idr, method, account_info, notes]
      );

      await logAudit(
        req.user,
        'AJUKAN_PENARIKAN',
        withdrawal_code,
        `${user.name} mengajukan penarikan Rp ${amount_idr.toLocaleString('id-ID')} (${method})`,
        conn
      );

      const [rows] = await conn.execute<RowDataPacket[]>(
        `SELECT w.*, f.name as facility_name
         FROM withdrawals w
         JOIN facilities f ON w.facility_id = f.id
         WHERE w.id = ?`,
        [result.insertId]
      );
      return rows[0];
    });

    void broadcastSync(['withdrawals', 'notifications', 'audit_logs']);
    res.status(201).json(createdWithdrawal);
  })
);

app.patch(
  '/api/withdrawals/:id/status',
  requireAuth,
  requireRole('ADMIN'),
  wrapAsync(async (req, res) => {
    const id = parsePositiveId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'ID penarikan tidak valid.' });
      return;
    }

    const parsed = patchWithdrawalStatusSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Status harus Disetujui atau Ditolak.' });
      return;
    }
    const status = parsed.data.status;

    const updatedWithdrawal = await withTransaction(async (conn) => {
      const [existing] = await conn.execute<RowDataPacket[]>(
        'SELECT id, withdrawal_code, status FROM withdrawals WHERE id = ? FOR UPDATE',
        [id]
      );
      if (existing.length === 0) {
        throw new HttpError(404, 'Data penarikan tidak ditemukan.');
      }
      if (existing[0].status !== 'Menunggu') {
        throw new HttpError(409, `Pengajuan penarikan ini sudah diproses (${existing[0].status}).`);
      }

      await conn.execute('UPDATE withdrawals SET status = ? WHERE id = ?', [status, id]);
      await logAudit(
        req.user,
        'PROSES_PENARIKAN',
        String(existing[0].withdrawal_code || `Penarikan #${id}`),
        `Status diubah menjadi ${status}`,
        conn
      );

      const [rows] = await conn.execute<RowDataPacket[]>(
        `SELECT w.*, f.name as facility_name
         FROM withdrawals w
         JOIN facilities f ON w.facility_id = f.id
         WHERE w.id = ?`,
        [id]
      );
      return rows[0];
    });

    void broadcastSync(['withdrawals', 'notifications', 'audit_logs']);
    res.json(updatedWithdrawal);
  })
);

// --- LIVE ROLE-BASED NOTIFICATIONS ---
app.get(
  '/api/notifications',
  requireAuth,
  wrapAsync(async (req, res) => {
    res.json(await listNotificationsForUser(req.user!));
  })
);

// --- ACTIVE TRIPS (TEMPORARY LIVE PROGRESS, AUTO-DELETED ON COMPLETION) ---
app.get(
  '/api/active-trips',
  requireAuth,
  wrapAsync(async (req, res) => {
    res.json(await listActiveTripsForUser(req.user!));
  })
);

app.put(
  '/api/active-trips',
  requireAuth,
  requireRole('DRIVER', 'ADMIN'),
  wrapAsync(async (req, res) => {
    const parsed = activeTripSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Data perjalanan tidak valid.' });
      return;
    }

    const { driver_id, current_step, origin_location, destination } = parsed.data;
    const effectiveDriverId =
      req.user?.role === 'DRIVER' && req.user.driver_id ? req.user.driver_id : driver_id;

    if (!effectiveDriverId) {
      res.status(400).json({ error: 'Driver tidak ditemukan.' });
      return;
    }

    const driverCheck = await isDriverActive(effectiveDriverId);
    if (!driverCheck.exists) {
      res.status(404).json({ error: 'Driver tidak ditemukan.' });
      return;
    }
    if (!driverCheck.active) {
      res.status(403).json({
        error: 'Armada sedang dinonaktifkan oleh Admin DLH.',
      });
      return;
    }

    const statusLabel = TRIP_STEP_LABELS[current_step] || 'Menuju Lokasi';
    await pool.execute(
      `INSERT INTO active_trips (driver_id, current_step, status_label, origin_location, destination, updated_at)
       VALUES (?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
       ON DUPLICATE KEY UPDATE
         current_step = VALUES(current_step),
         status_label = VALUES(status_label),
         origin_location = VALUES(origin_location),
         destination = VALUES(destination),
         updated_at = CURRENT_TIMESTAMP`,
      [effectiveDriverId, current_step, statusLabel, origin_location, destination]
    );

    const rows = await listActiveTripsForUser(req.user!);
    const current = rows.find((r) => Number(r.driver_id) === effectiveDriverId) || null;
    void broadcastSync(['active_trips', 'notifications']);
    res.json({ cleared: false, trip: current });
  })
);

// --- SERVE PRODUCTION BUILD (dist/) ---
const distDir = path.resolve(__dirname, '..', 'dist');
if (fs.existsSync(path.join(distDir, 'index.html'))) {
  app.use(express.static(distDir));
  app.get('/{*splat}', (req, res, next) => {
    if (req.path.startsWith('/api')) {
      next();
      return;
    }
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

// --- 404 FOR UNKNOWN API ROUTES ---
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Endpoint API tidak ditemukan.' });
});

// --- GLOBAL ERROR HANDLER (NO STACK TRACE LEAK) ---
app.use((err: Error & { code?: string }, _req: Request, res: Response, _next: NextFunction) => {
  console.error('[SERVER ERROR]', err.message);
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: err.message });
    return;
  }
  if (err.code === 'ER_DUP_ENTRY') {
    res.status(409).json({ error: 'Data duplikat terdeteksi dan ditolak oleh database.' });
    return;
  }
  if (err.message.includes('CORS')) {
    res.status(403).json({ error: err.message });
    return;
  }
  res.status(500).json({ error: 'Terjadi kesalahan internal pada server.' });
});

type SyncTopic =
  | 'active_trips'
  | 'notifications'
  | 'facilities'
  | 'waste_types'
  | 'drivers'
  | 'transportations'
  | 'deposits'
  | 'withdrawals'
  | 'users'
  | 'audit_logs'
  | 'password_reset_requests';

const httpServer = http.createServer(app);
const wss = new WebSocketServer({ server: httpServer, path: '/ws' });
const wsUsers = new WeakMap<WebSocket, AuthUserPayload>();

wss.on('connection', async (ws, req) => {
  try {
    const parsedUrl = new URL(req.url || '/', 'http://localhost');
    const token = parsedUrl.searchParams.get('token') || '';
    const decoded = jwt.verify(token, JWT_SECRET!) as AuthUserPayload;
    const [rows] = await pool.execute<RowDataPacket[]>(
      'SELECT status, token_version FROM users WHERE id = ? LIMIT 1',
      [decoded.id]
    );
    if (
      rows.length === 0 ||
      rows[0].status === 'NONAKTIF' ||
      Number(rows[0].token_version ?? 1) !== Number(decoded.token_version ?? 1)
    ) {
      ws.close(1008, 'Sesi WebSocket tidak valid atau telah kedaluwarsa.');
      return;
    }
    wsUsers.set(ws, decoded);
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'connected', role: decoded.role }));
    }
  } catch {
    ws.close(1008, 'Sesi WebSocket tidak valid.');
  }
});

async function broadcastSync(topics: SyncTopic[]): Promise<void> {
  if (wss.clients.size === 0) return;

  try {
    const sharedFacilities = topics.includes('facilities')
      ? (await pool.execute<RowDataPacket[]>('SELECT * FROM facilities ORDER BY id ASC'))[0]
      : undefined;
    const sharedWasteTypes = topics.includes('waste_types')
      ? (await pool.execute<RowDataPacket[]>('SELECT * FROM waste_types ORDER BY id ASC'))[0]
      : undefined;
    const adminUsers = topics.includes('users')
      ? (
          await pool.execute<RowDataPacket[]>(
            'SELECT id, name, email, role, auth_provider, status, avatar FROM users ORDER BY id ASC'
          )
        )[0]
      : undefined;
    const adminAuditLogs = topics.includes('audit_logs')
      ? (
          await pool.execute<RowDataPacket[]>(
            'SELECT * FROM audit_logs ORDER BY created_at DESC, id DESC LIMIT 100'
          )
        )[0]
      : undefined;

    await Promise.all(
      Array.from(wss.clients).map(async (client) => {
        if (client.readyState !== WebSocket.OPEN) return;
        const user = wsUsers.get(client);
        if (!user) return;

        const payload: Record<string, unknown> = { type: 'sync', topics };
        if (sharedFacilities) payload.facilities = sharedFacilities;
        if (sharedWasteTypes) payload.waste_types = sharedWasteTypes;
        if (adminUsers && user.role === 'ADMIN') payload.users = adminUsers;
        if (adminAuditLogs && user.role === 'ADMIN') payload.audit_logs = adminAuditLogs;
        if (topics.includes('active_trips')) payload.active_trips = await listActiveTripsForUser(user);
        if (topics.includes('notifications')) payload.notifications = await listNotificationsForUser(user);
        if (topics.includes('drivers')) payload.drivers = await listDriversForUser(user);
        if (topics.includes('transportations')) payload.transportations = await listTransportationsForUser(user);
        if (topics.includes('deposits')) payload.deposits = await listDepositsForUser(user);
        if (topics.includes('withdrawals')) payload.withdrawals = await listWithdrawalsForUser(user);
        if (topics.includes('password_reset_requests') && user.role === 'ADMIN') {
          payload.password_reset_requests = (
            await pool.execute<RowDataPacket[]>(
              `SELECT * FROM password_reset_requests
               ORDER BY FIELD(status, 'Menunggu', 'Disetujui', 'Ditolak'), id DESC
               LIMIT 50`
            )
          )[0];
        }

        client.send(JSON.stringify(payload));
      })
    );
  } catch (err) {
    console.error('[WS BROADCAST ERROR]', err instanceof Error ? err.message : err);
  }
}

export { app, httpServer };

if (process.env.NODE_ENV !== 'test') {
  initDatabase()
    .then(() => {
      // Scheduled check every 60s to push live reset at 07:00 WIB without waiting for manual refresh
      setInterval(async () => {
        try {
          const [res] = await pool.execute<ResultSetHeader>(
            'DELETE FROM active_trips WHERE current_step = 4 AND UNIX_TIMESTAMP(updated_at) < ?',
            [getLast7AmWibEpochSeconds()]
          );
          if (res.affectedRows > 0) {
            void broadcastSync(['active_trips', 'notifications']);
          }
        } catch {
          // Ignore transient interval cleanup errors
        }
      }, 60_000).unref();

      httpServer.listen(PORT, () => {
        console.log(`SIMPAH Backend API + WebSocket (Hardened MySQL + Auth) running on http://localhost:${PORT}`);
      });
    })
    .catch((err) => {
      console.error('Failed to initialize Laragon MySQL database:', err);
      process.exit(1);
    });
}
