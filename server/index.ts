import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initDatabase, pool, type ResultSetHeader, type RowDataPacket } from './db.js';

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
app.use(express.json({ limit: '1mb' }));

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

// --- ZOD VALIDATION SCHEMAS ---
const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Format email tidak valid.').max(150),
  password: z.string().min(1, 'Password wajib diisi.').max(128),
});

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Nama minimal 2 karakter.').max(120),
  email: z.string().trim().toLowerCase().email('Format email tidak valid.').max(150),
  password: z.string().min(6, 'Password minimal 6 karakter.').max(128),
});

const googleAuthSchema = z.object({
  access_token: z.string().trim().min(10, 'Token Google tidak valid.').max(4096),
});

const createDriverSchema = z.object({
  name: z.string().trim().min(2).max(150),
  email: z.string().trim().toLowerCase().email('Format email login tidak valid.').max(150),
  password: z.string().min(6, 'Password minimal 6 karakter.').max(128),
  phone: z.string().trim().min(6).max(50),
  license_number: z.string().trim().min(3).max(50),
  vehicle_number: z.string().trim().min(3).max(100),
  assigned_route: z.string().trim().max(200).optional(),
  status: z.enum(['AKTIF', 'NONAKTIF']).optional(),
});

const updateDriverSchema = z.object({
  name: z.string().trim().min(2).max(150),
  email: z.string().trim().toLowerCase().email().max(150).optional().or(z.literal('')),
  password: z.string().min(6).max(128).optional().or(z.literal('')),
  phone: z.string().trim().min(6).max(50),
  license_number: z.string().trim().min(3).max(50),
  vehicle_number: z.string().trim().min(3).max(100),
  assigned_route: z.string().trim().max(200).optional(),
  status: z.enum(['AKTIF', 'NONAKTIF']).optional(),
});

const transportSchema = z.object({
  driver_id: z.coerce.number().int().positive().optional(),
  waste_type_id: z.coerce.number().int().positive(),
  weight_kg: z.coerce.number().positive().max(100000),
  origin_location: z.string().trim().min(2).max(200),
  destination: z.string().trim().min(2).max(200),
  transport_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  transport_time: z.string().trim().max(30).optional(),
  status: z.enum(['Menuju Lokasi', 'Memuat Sampah', 'Menuju TPA', 'Selesai', 'Terverifikasi', 'Menunggu Validasi']).optional(),
  notes: z.string().trim().max(500).optional(),
});

const facilitySchema = z.object({
  name: z.string().trim().min(2).max(150),
  type: z.enum(['TPA', 'TPS_3R', 'BANK_SAMPAH']).optional(),
  district: z.string().trim().min(2).max(100),
  address: z.string().trim().min(3).max(255),
  capacity_ton: z.coerce.number().positive().max(100000),
  current_load_ton: z.coerce.number().min(0).max(100000).optional(),
  recycled_percentage: z.coerce.number().min(0).max(100).optional(),
  operating_hours: z.string().trim().max(100).optional(),
  accepted_wastes: z.string().trim().max(255).optional(),
  coords: z.string().trim().max(100).optional(),
});

const depositSchema = z.object({
  citizen_name: z.string().trim().max(150).optional(),
  facility_id: z.coerce.number().int().positive(),
  waste_category: z.string().trim().min(2).max(150),
  weight_kg: z.coerce.number().positive().max(10000),
  estimated_value_idr: z.coerce.number().min(0).max(100000000).optional(),
  deposit_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  notes: z.string().trim().max(500).optional(),
});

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
  };
}

function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Akses ditolak. Silakan login terlebih dahulu.' });
    return;
  }

  const token = authHeader.slice(7).trim();
  try {
    const decoded = jwt.verify(token, JWT_SECRET!) as AuthUserPayload;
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
      'SELECT id, name, email, password_hash, auth_provider, role, avatar FROM users WHERE email = ? LIMIT 1',
      [email]
    );

    if (rows.length === 0) {
      res.status(401).json({ error: 'Email atau password salah.' });
      return;
    }

    const userRow = rows[0];
    if (!userRow.password_hash) {
      res.status(401).json({ error: 'Akun ini terdaftar via Google. Silakan masuk menggunakan Google.' });
      return;
    }

    const valid = await bcrypt.compare(password, String(userRow.password_hash));
    if (!valid) {
      res.status(401).json({ error: 'Email atau password salah.' });
      return;
    }

    const userPayload = await buildAuthPayload(userRow);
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
      'SELECT id, name, email, auth_provider, role, avatar FROM users WHERE id = ? LIMIT 1',
      [result.insertId]
    );
    const userPayload = await buildAuthPayload(rows[0]);
    const token = signToken(userPayload);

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
      'SELECT id, name, email, auth_provider, role, avatar FROM users WHERE email = ? LIMIT 1',
      [cleanEmail]
    );

    let userRow: RowDataPacket;
    if (existing.length > 0) {
      userRow = existing[0];
      if (userRow.role !== 'CITIZEN') {
        res.status(403).json({
          error: 'Email ini terdaftar sebagai Admin/Driver DLH. Gunakan login email & password.',
        });
        return;
      }
    } else {
      const avatar = makeAvatar(cleanName);
      const [result] = await pool.execute<ResultSetHeader>(
        `INSERT INTO users (name, email, password_hash, auth_provider, role, avatar)
         VALUES (?, ?, '', 'GOOGLE', 'CITIZEN', ?)`,
        [cleanName, cleanEmail, avatar]
      );
      const [rows] = await pool.execute<RowDataPacket[]>(
        'SELECT id, name, email, auth_provider, role, avatar FROM users WHERE id = ? LIMIT 1',
        [result.insertId]
      );
      userRow = rows[0];
    }

    const userPayload = await buildAuthPayload(userRow);
    const token = signToken(userPayload);
    res.json({ token, user: userPayload });
  })
);

app.get(
  '/api/auth/me',
  requireAuth,
  wrapAsync(async (req, res) => {
    const [rows] = await pool.execute<RowDataPacket[]>(
      'SELECT id, name, email, auth_provider, role, avatar FROM users WHERE id = ? LIMIT 1',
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
              'SELECT id, name, email, role, auth_provider, avatar FROM users ORDER BY id ASC'
            )
          )[0]
        : [];

    const drivers = await listDriversForUser(user);
    const [waste_types] = await pool.execute<RowDataPacket[]>('SELECT * FROM waste_types ORDER BY id ASC');
    const [facilities] = await pool.execute<RowDataPacket[]>('SELECT * FROM facilities ORDER BY id ASC');
    const transportations = await listTransportationsForUser(user);
    const deposits = await listDepositsForUser(user);

    res.json({
      users,
      drivers,
      waste_types,
      facilities,
      transportations,
      deposits,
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

    const [existingUser] = await pool.execute<RowDataPacket[]>(
      'SELECT id FROM users WHERE email = ? LIMIT 1',
      [email]
    );
    if (existingUser.length > 0) {
      res.status(409).json({ error: 'Email login tersebut sudah digunakan akun lain.' });
      return;
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const [userRes] = await pool.execute<ResultSetHeader>(
      `INSERT INTO users (name, email, password_hash, auth_provider, role, avatar)
       VALUES (?, ?, ?, 'LOCAL', 'DRIVER', ?)`,
      [name, email, passwordHash, makeAvatar(name)]
    );

    const [result] = await pool.execute<ResultSetHeader>(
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

    const [rows] = await pool.execute<RowDataPacket[]>(
      `SELECT d.*, u.email as email FROM drivers d LEFT JOIN users u ON d.user_id = u.id WHERE d.id = ?`,
      [result.insertId]
    );
    res.status(201).json(rows[0]);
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

    const [existing] = await pool.execute<RowDataPacket[]>('SELECT * FROM drivers WHERE id = ?', [id]);
    if (existing.length === 0) {
      res.status(404).json({ error: 'Driver tidak ditemukan.' });
      return;
    }

    const driverRow = existing[0];
    const { name, email, password, phone, license_number, vehicle_number, assigned_route, status } = parsed.data;

    await pool.execute(
      `UPDATE drivers
       SET name = ?, phone = ?, license_number = ?, vehicle_number = ?, assigned_route = ?, status = ?
       WHERE id = ?`,
      [name, phone, license_number, vehicle_number, assigned_route || 'Demak Kota → TPA Candisari', status || 'AKTIF', id]
    );

    if (driverRow.user_id) {
      if (email) {
        await pool.execute('UPDATE users SET name = ?, email = ? WHERE id = ?', [
          name,
          email,
          driverRow.user_id,
        ]);
      }
      if (password) {
        const hash = await bcrypt.hash(password, 10);
        await pool.execute('UPDATE users SET password_hash = ? WHERE id = ?', [hash, driverRow.user_id]);
      }
    }

    const [rows] = await pool.execute<RowDataPacket[]>(
      `SELECT d.*, u.email as email FROM drivers d LEFT JOIN users u ON d.user_id = u.id WHERE d.id = ?`,
      [id]
    );
    res.json(rows[0]);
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
    const [existing] = await pool.execute<RowDataPacket[]>('SELECT id FROM drivers WHERE id = ?', [id]);
    if (existing.length === 0) {
      res.status(404).json({ error: 'Driver tidak ditemukan.' });
      return;
    }

    const nextStatus = req.body?.status === 'NONAKTIF' ? 'NONAKTIF' : 'AKTIF';
    await pool.execute('UPDATE drivers SET status = ? WHERE id = ?', [nextStatus, id]);
    const [rows] = await pool.execute<RowDataPacket[]>(
      `SELECT d.*, u.email as email FROM drivers d LEFT JOIN users u ON d.user_id = u.id WHERE d.id = ?`,
      [id]
    );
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
    const [existing] = await pool.execute<RowDataPacket[]>('SELECT user_id FROM drivers WHERE id = ?', [id]);
    if (existing.length === 0) {
      res.status(404).json({ error: 'Driver tidak ditemukan.' });
      return;
    }

    const userId = existing[0].user_id;
    await pool.execute<ResultSetHeader>('DELETE FROM drivers WHERE id = ?', [id]);
    if (userId) {
      await pool.execute('DELETE FROM users WHERE id = ? AND role = ?', [userId, 'DRIVER']);
    }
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

    const [countRows] = await pool.execute<RowDataPacket[]>(
      'SELECT COALESCE(MAX(id), 0) + 1 as nextId FROM transportations'
    );
    const nextId = Number(countRows[0]?.nextId || 1);
    const ticket_code = `RIT-2026-${String(nextId).padStart(3, '0')}`;
    const dateStr = transport_date || new Date().toISOString().slice(0, 10);
    const timeStr =
      transport_time ||
      `${new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB`;

    const [result] = await pool.execute<ResultSetHeader>(
      `INSERT INTO transportations
        (ticket_code, driver_id, waste_type_id, weight_kg, origin_location, destination, transport_date, transport_time, status, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        ticket_code,
        effectiveDriverId,
        waste_type_id,
        weight_kg,
        origin_location,
        destination,
        dateStr,
        timeStr,
        status || 'Terverifikasi',
        notes || '',
      ]
    );

    const tons = weight_kg / 1000;
    await pool.execute(
      `UPDATE facilities
       SET current_load_ton = ROUND(LEAST(capacity_ton, current_load_ton + ?), 2)
       WHERE name = ?`,
      [tons, destination]
    );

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
       WHERE t.id = ?`,
      [result.insertId]
    );

    res.status(201).json(rows[0]);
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

    const [existing] = await pool.execute<RowDataPacket[]>('SELECT id FROM transportations WHERE id = ?', [id]);
    if (existing.length === 0) {
      res.status(404).json({ error: 'Data ritase tidak ditemukan.' });
      return;
    }

    const { driver_id, waste_type_id, weight_kg, origin_location, destination, transport_date, status, notes } =
      parsed.data;

    if (!driver_id) {
      res.status(400).json({ error: 'Driver wajib dipilih.' });
      return;
    }

    await pool.execute(
      `UPDATE transportations
       SET driver_id = ?, waste_type_id = ?, weight_kg = ?, origin_location = ?, destination = ?, transport_date = ?, status = ?, notes = ?
       WHERE id = ?`,
      [
        driver_id,
        waste_type_id,
        weight_kg,
        origin_location,
        destination,
        transport_date || new Date().toISOString().slice(0, 10),
        status || 'Terverifikasi',
        notes || '',
        id,
      ]
    );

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
       WHERE t.id = ?`,
      [id]
    );

    res.json(rows[0]);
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
    const [result] = await pool.execute<ResultSetHeader>('DELETE FROM transportations WHERE id = ?', [id]);
    if (result.affectedRows === 0) {
      res.status(404).json({ error: 'Data ritase tidak ditemukan.' });
      return;
    }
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
        Math.min(capacity_ton, current_load_ton || 0),
        recycled_percentage || 0,
        operating_hours || '08:00 - 16:00 WIB',
        accepted_wastes || 'Organik, Anorganik',
        coords || '-6.8945, 110.6382',
      ]
    );

    const [rows] = await pool.execute<RowDataPacket[]>('SELECT * FROM facilities WHERE id = ?', [result.insertId]);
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

    const [existing] = await pool.execute<RowDataPacket[]>('SELECT id FROM facilities WHERE id = ?', [id]);
    if (existing.length === 0) {
      res.status(404).json({ error: 'Fasilitas tidak ditemukan.' });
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

    await pool.execute(
      `UPDATE facilities
       SET name = ?, type = ?, district = ?, address = ?, capacity_ton = ?, current_load_ton = ?, recycled_percentage = ?, operating_hours = ?, accepted_wastes = ?, coords = ?
       WHERE id = ?`,
      [
        name,
        type || 'TPS_3R',
        district,
        address,
        capacity_ton,
        Math.min(capacity_ton, current_load_ton || 0),
        recycled_percentage || 0,
        operating_hours || '08:00 - 16:00 WIB',
        accepted_wastes || 'Organik, Anorganik',
        coords || '-6.8945, 110.6382',
        id,
      ]
    );

    const [rows] = await pool.execute<RowDataPacket[]>('SELECT * FROM facilities WHERE id = ?', [id]);
    res.json(rows[0]);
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

    const [existing] = await pool.execute<RowDataPacket[]>('SELECT capacity_ton FROM facilities WHERE id = ?', [id]);
    if (existing.length === 0) {
      res.status(404).json({ error: 'Fasilitas tidak ditemukan.' });
      return;
    }

    const capacityTon = Number(existing[0].capacity_ton);
    const nextLoad = Math.max(0, Math.min(capacityTon, Number(req.body?.current_load_ton) || 0));
    const nextRecycled = Math.max(0, Math.min(100, Number(req.body?.recycled_percentage) || 0));

    await pool.execute(
      'UPDATE facilities SET current_load_ton = ?, recycled_percentage = ? WHERE id = ?',
      [nextLoad, nextRecycled, id]
    );

    const [rows] = await pool.execute<RowDataPacket[]>('SELECT * FROM facilities WHERE id = ?', [id]);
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
    const [result] = await pool.execute<ResultSetHeader>('DELETE FROM facilities WHERE id = ?', [id]);
    if (result.affectedRows === 0) {
      res.status(404).json({ error: 'Fasilitas tidak ditemukan.' });
      return;
    }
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

    const { citizen_name, facility_id, waste_category, weight_kg, estimated_value_idr, deposit_date, notes } =
      parsed.data;

    const effectiveName = req.user?.role === 'CITIZEN' ? req.user.name : String(citizen_name || '').trim();
    const effectiveUserId = req.user?.role === 'CITIZEN' ? req.user.id : null;

    if (!effectiveName) {
      res.status(400).json({ error: 'Nama warga wajib diisi.' });
      return;
    }

    const [countRows] = await pool.execute<RowDataPacket[]>(
      'SELECT COALESCE(MAX(id), 0) + 91 as nextNum FROM deposits'
    );
    const nextNum = Number(countRows[0]?.nextNum || 91);
    const deposit_code = `STR-2026-${String(nextNum).padStart(3, '0')}`;
    const dateStr = deposit_date || new Date().toISOString().slice(0, 10);

    const [result] = await pool.execute<ResultSetHeader>(
      `INSERT INTO deposits
        (deposit_code, user_id, citizen_name, facility_id, waste_category, weight_kg, estimated_value_idr, deposit_date, status, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        deposit_code,
        effectiveUserId,
        effectiveName,
        facility_id,
        waste_category,
        weight_kg,
        Math.round(estimated_value_idr || 0),
        dateStr,
        'Tercatat',
        notes || '',
      ]
    );

    const [rows] = await pool.execute<RowDataPacket[]>(
      `SELECT dep.*, f.name as facility_name
       FROM deposits dep
       JOIN facilities f ON dep.facility_id = f.id
       WHERE dep.id = ?`,
      [result.insertId]
    );

    res.status(201).json(rows[0]);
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

    const [existing] = await pool.execute<RowDataPacket[]>('SELECT id FROM deposits WHERE id = ?', [id]);
    if (existing.length === 0) {
      res.status(404).json({ error: 'Data setoran tidak ditemukan.' });
      return;
    }

    const allowed = ['Tercatat', 'Terverifikasi', 'Selesai', 'Ditolak'];
    const nextStatus = allowed.includes(req.body?.status) ? req.body.status : 'Tercatat';

    await pool.execute('UPDATE deposits SET status = ? WHERE id = ?', [nextStatus, id]);

    const [rows] = await pool.execute<RowDataPacket[]>(
      `SELECT dep.*, f.name as facility_name
       FROM deposits dep
       JOIN facilities f ON dep.facility_id = f.id
       WHERE dep.id = ?`,
      [id]
    );

    res.json(rows[0]);
  })
);

app.delete(
  '/api/deposits/:id',
  requireAuth,
  requireRole('ADMIN'),
  wrapAsync(async (req, res) => {
    const id = parsePositiveId(req.params.id);
    if (!id) {
      res.status(400).json({ error: 'ID setoran tidak valid.' });
      return;
    }
    const [result] = await pool.execute<ResultSetHeader>('DELETE FROM deposits WHERE id = ?', [id]);
    if (result.affectedRows === 0) {
      res.status(404).json({ error: 'Data setoran tidak ditemukan.' });
      return;
    }
    res.json({ deleted: true, id });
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
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error('[SERVER ERROR]', err.message);
  if (err.message.includes('CORS')) {
    res.status(403).json({ error: err.message });
    return;
  }
  res.status(500).json({ error: 'Terjadi kesalahan internal pada server.' });
});

initDatabase()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`SIMPAH Backend API (Hardened MySQL + Auth) running on http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('Failed to initialize Laragon MySQL database:', err);
    process.exit(1);
  });
