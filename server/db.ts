import 'dotenv/config';
import mysql, { type Pool, type PoolConnection, type ResultSetHeader, type RowDataPacket } from 'mysql2/promise';
import bcrypt from 'bcryptjs';

const DB_HOST = process.env.DB_HOST || '127.0.0.1';
const DB_PORT = Number(process.env.DB_PORT) || 3306;
const DB_USER = process.env.DB_USER || 'root';
const DB_PASSWORD = process.env.DB_PASSWORD ?? '';
const DB_NAME = process.env.DB_NAME || 'simpah_demak';

if (!/^[a-zA-Z0-9_]+$/.test(DB_NAME)) {
  throw new Error('Nama database (DB_NAME) hanya boleh berisi huruf, angka, dan underscore.');
}

export let pool: Pool;

async function ensureColumnExists(
  table: string,
  column: string,
  definition: string
): Promise<void> {
  const [cols] = await pool.query<RowDataPacket[]>(
    `SHOW COLUMNS FROM \`${table}\` LIKE ?`,
    [column]
  );
  if (cols.length === 0) {
    await pool.query(`ALTER TABLE \`${table}\` ADD COLUMN \`${column}\` ${definition}`);
  }
}

async function ensureForeignKeyExists(
  table: string,
  constraintName: string,
  ddlClause: string,
  upgradeFromCascade = false
): Promise<void> {
  const [rows] = await pool.query<RowDataPacket[]>(
    `SELECT rc.CONSTRAINT_NAME, rc.DELETE_RULE
     FROM information_schema.REFERENTIAL_CONSTRAINTS rc
     WHERE rc.CONSTRAINT_SCHEMA = ?
       AND rc.TABLE_NAME = ?
       AND rc.CONSTRAINT_NAME = ?
     LIMIT 1`,
    [DB_NAME, table, constraintName]
  );
  if (rows.length > 0 && upgradeFromCascade && rows[0].DELETE_RULE === 'CASCADE') {
    await pool.query(`ALTER TABLE \`${table}\` DROP FOREIGN KEY \`${constraintName}\``);
    await pool.query(`ALTER TABLE \`${table}\` ADD CONSTRAINT \`${constraintName}\` ${ddlClause}`);
    return;
  }
  if (rows.length === 0) {
    await pool.query(`ALTER TABLE \`${table}\` ADD CONSTRAINT \`${constraintName}\` ${ddlClause}`);
  }
}

export async function initDatabase(): Promise<Pool> {
  const bootstrapConn = await mysql.createConnection({
    host: DB_HOST,
    port: DB_PORT,
    user: DB_USER,
    password: DB_PASSWORD,
  });

  await bootstrapConn.query(
    `CREATE DATABASE IF NOT EXISTS \`${DB_NAME}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
  );
  await bootstrapConn.end();

  pool = mysql.createPool({
    host: DB_HOST,
    port: DB_PORT,
    user: DB_USER,
    password: DB_PASSWORD,
    database: DB_NAME,
    waitForConnections: true,
    connectionLimit: 10,
  });

  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(150) NOT NULL,
      email VARCHAR(150) NOT NULL UNIQUE,
      password_hash VARCHAR(255) NOT NULL DEFAULT '',
      auth_provider ENUM('LOCAL', 'GOOGLE') NOT NULL DEFAULT 'LOCAL',
      role ENUM('ADMIN', 'DRIVER', 'CITIZEN') NOT NULL,
      status ENUM('AKTIF', 'NONAKTIF') NOT NULL DEFAULT 'AKTIF',
      token_version INT NOT NULL DEFAULT 1,
      avatar VARCHAR(16) NOT NULL
    ) ENGINE=InnoDB;
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS drivers (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT NULL,
      name VARCHAR(150) NOT NULL,
      phone VARCHAR(50) NOT NULL,
      license_number VARCHAR(50) NOT NULL,
      vehicle_number VARCHAR(100) NOT NULL,
      assigned_route VARCHAR(200) NOT NULL DEFAULT 'Demak Kota → TPA Candisari',
      status ENUM('AKTIF', 'NONAKTIF') NOT NULL DEFAULT 'AKTIF',
      CONSTRAINT fk_driver_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
    ) ENGINE=InnoDB;
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS audit_logs (
      id INT AUTO_INCREMENT PRIMARY KEY,
      actor_id INT NULL,
      actor_name VARCHAR(150) NOT NULL,
      actor_role VARCHAR(30) NOT NULL,
      action VARCHAR(100) NOT NULL,
      target VARCHAR(150) NOT NULL,
      detail TEXT NOT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB;
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS password_reset_requests (
      id INT AUTO_INCREMENT PRIMARY KEY,
      user_id INT NOT NULL,
      user_name VARCHAR(150) NOT NULL,
      user_email VARCHAR(150) NOT NULL,
      user_role ENUM('DRIVER', 'CITIZEN') NOT NULL,
      notes VARCHAR(300) NOT NULL DEFAULT '',
      status ENUM('Menunggu', 'Disetujui', 'Ditolak') NOT NULL DEFAULT 'Menunggu',
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      resolved_at TIMESTAMP NULL,
      CONSTRAINT fk_reset_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB;
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS active_trips (
      driver_id INT PRIMARY KEY,
      current_step TINYINT NOT NULL,
      status_label VARCHAR(50) NOT NULL,
      origin_location VARCHAR(200) NOT NULL,
      destination VARCHAR(200) NOT NULL,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      CONSTRAINT fk_active_trip_driver FOREIGN KEY (driver_id) REFERENCES drivers(id) ON DELETE CASCADE
    ) ENGINE=InnoDB;
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS waste_types (
      id INT AUTO_INCREMENT PRIMARY KEY,
      code VARCHAR(20) NOT NULL UNIQUE,
      name VARCHAR(100) NOT NULL,
      label VARCHAR(150) NOT NULL,
      color_hex VARCHAR(20) NOT NULL,
      price_per_kg INT NOT NULL DEFAULT 0
    ) ENGINE=InnoDB;
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS facilities (
      id INT AUTO_INCREMENT PRIMARY KEY,
      name VARCHAR(150) NOT NULL,
      type ENUM('TPA', 'TPS_3R', 'BANK_SAMPAH') NOT NULL,
      district VARCHAR(100) NOT NULL,
      address VARCHAR(255) NOT NULL,
      capacity_ton DOUBLE NOT NULL,
      current_load_ton DOUBLE NOT NULL DEFAULT 0,
      recycled_percentage DOUBLE NOT NULL DEFAULT 0,
      operating_hours VARCHAR(100) NOT NULL DEFAULT '08:00 - 16:00 WIB',
      accepted_wastes VARCHAR(255) NOT NULL DEFAULT 'Organik, Anorganik',
      coords VARCHAR(100) NOT NULL DEFAULT '-6.8945, 110.6382'
    ) ENGINE=InnoDB;
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS transportations (
      id INT AUTO_INCREMENT PRIMARY KEY,
      ticket_code VARCHAR(50) NOT NULL UNIQUE,
      driver_id INT NOT NULL,
      waste_type_id INT NOT NULL,
      facility_id INT NULL,
      weight_kg DOUBLE NOT NULL,
      origin_location VARCHAR(200) NOT NULL,
      destination VARCHAR(200) NOT NULL,
      transport_date VARCHAR(20) NOT NULL,
      transport_time VARCHAR(30) NOT NULL DEFAULT '08:00 WIB',
      status VARCHAR(50) NOT NULL DEFAULT 'Terverifikasi',
      notes TEXT NOT NULL,
      CONSTRAINT fk_transport_driver FOREIGN KEY (driver_id) REFERENCES drivers(id) ON DELETE RESTRICT,
      CONSTRAINT fk_transport_waste FOREIGN KEY (waste_type_id) REFERENCES waste_types(id) ON DELETE RESTRICT
    ) ENGINE=InnoDB;
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS deposits (
      id INT AUTO_INCREMENT PRIMARY KEY,
      deposit_code VARCHAR(50) NOT NULL UNIQUE,
      user_id INT NULL,
      citizen_name VARCHAR(150) NOT NULL,
      facility_id INT NOT NULL,
      waste_type_id INT NULL,
      waste_category VARCHAR(150) NOT NULL,
      weight_kg DOUBLE NOT NULL,
      estimated_value_idr INT NOT NULL,
      deposit_date VARCHAR(20) NOT NULL,
      status VARCHAR(50) NOT NULL DEFAULT 'Tercatat',
      notes TEXT NOT NULL,
      CONSTRAINT fk_deposit_facility FOREIGN KEY (facility_id) REFERENCES facilities(id) ON DELETE RESTRICT
    ) ENGINE=InnoDB;
  `);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS withdrawals (
      id INT AUTO_INCREMENT PRIMARY KEY,
      withdrawal_code VARCHAR(50) NOT NULL UNIQUE,
      user_id INT NULL,
      citizen_name VARCHAR(150) NOT NULL,
      facility_id INT NOT NULL,
      amount_idr INT NOT NULL,
      method ENUM('TUNAI', 'TRANSFER') NOT NULL DEFAULT 'TUNAI',
      account_info VARCHAR(200) NOT NULL DEFAULT '',
      status ENUM('Menunggu', 'Disetujui', 'Ditolak') NOT NULL DEFAULT 'Menunggu',
      notes TEXT NOT NULL,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      CONSTRAINT fk_withdrawal_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
      CONSTRAINT fk_withdrawal_facility FOREIGN KEY (facility_id) REFERENCES facilities(id) ON DELETE RESTRICT
    ) ENGINE=InnoDB;
  `);

  // Safe column & foreign key migrations (run after all CREATE TABLE statements)
  await ensureColumnExists('users', 'password_hash', "VARCHAR(255) NOT NULL DEFAULT ''");
  await ensureColumnExists('users', 'auth_provider', "ENUM('LOCAL', 'GOOGLE') NOT NULL DEFAULT 'LOCAL'");
  await ensureColumnExists('users', 'status', "ENUM('AKTIF', 'NONAKTIF') NOT NULL DEFAULT 'AKTIF'");
  await ensureColumnExists('users', 'token_version', 'INT NOT NULL DEFAULT 1');
  await ensureColumnExists('users', 'must_change_password', 'TINYINT(1) NOT NULL DEFAULT 0');
  await ensureColumnExists('users', 'temp_token_expires_at', 'DATETIME NULL');
  await ensureColumnExists('drivers', 'user_id', 'INT NULL');
  await ensureColumnExists('deposits', 'user_id', 'INT NULL');
  await ensureColumnExists('deposits', 'waste_type_id', 'INT NULL');
  await ensureColumnExists('deposits', 'proof_image', 'MEDIUMTEXT NULL');
  await ensureColumnExists('deposits', 'rejection_reason', 'TEXT NULL');
  await ensureColumnExists('transportations', 'facility_id', 'INT NULL');
  await ensureColumnExists('transportations', 'proof_image', 'MEDIUMTEXT NULL');

  // Clean up any orphaned nullable FKs & backfill relational IDs before adding explicit constraints
  await pool.query(`
    UPDATE transportations t
    LEFT JOIN facilities f ON t.facility_id = f.id
    SET t.facility_id = NULL
    WHERE t.facility_id IS NOT NULL AND f.id IS NULL
  `);
  await pool.query(`
    UPDATE transportations t
    JOIN facilities f ON LOWER(TRIM(t.destination)) = LOWER(TRIM(f.name))
    SET t.facility_id = f.id
    WHERE t.facility_id IS NULL
  `);
  await pool.query(`
    UPDATE deposits d
    LEFT JOIN users u ON d.user_id = u.id
    SET d.user_id = NULL
    WHERE d.user_id IS NOT NULL AND u.id IS NULL
  `);
  await pool.query(`
    UPDATE deposits d
    JOIN users u ON u.role = 'CITIZEN' AND LOWER(TRIM(d.citizen_name)) = LOWER(TRIM(u.name))
    SET d.user_id = u.id
    WHERE d.user_id IS NULL
  `);
  await pool.query(`
    UPDATE deposits d
    LEFT JOIN waste_types wt ON d.waste_type_id = wt.id
    SET d.waste_type_id = NULL
    WHERE d.waste_type_id IS NOT NULL AND wt.id IS NULL
  `);
  await pool.query(`
    UPDATE deposits d
    JOIN waste_types wt
      ON LOWER(TRIM(d.waste_category)) = LOWER(TRIM(wt.name))
      OR LOWER(TRIM(d.waste_category)) = LOWER(TRIM(wt.label))
    SET d.waste_type_id = wt.id
    WHERE d.waste_type_id IS NULL
  `);

  await ensureForeignKeyExists(
    'transportations',
    'fk_transport_facility',
    'FOREIGN KEY (`facility_id`) REFERENCES `facilities`(`id`) ON DELETE SET NULL'
  );
  await ensureForeignKeyExists(
    'deposits',
    'fk_deposit_user',
    'FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON DELETE SET NULL'
  );
  await ensureForeignKeyExists(
    'deposits',
    'fk_deposit_waste_type',
    'FOREIGN KEY (`waste_type_id`) REFERENCES `waste_types`(`id`) ON DELETE SET NULL'
  );
  await ensureForeignKeyExists(
    'transportations',
    'fk_transport_driver',
    'FOREIGN KEY (`driver_id`) REFERENCES `drivers`(`id`) ON DELETE RESTRICT',
    true
  );
  await ensureForeignKeyExists(
    'deposits',
    'fk_deposit_facility',
    'FOREIGN KEY (`facility_id`) REFERENCES `facilities`(`id`) ON DELETE RESTRICT',
    true
  );
  await ensureForeignKeyExists(
    'withdrawals',
    'fk_withdrawal_facility',
    'FOREIGN KEY (`facility_id`) REFERENCES `facilities`(`id`) ON DELETE RESTRICT',
    true
  );

  const [rows] = await pool.query<RowDataPacket[]>('SELECT COUNT(*) as count FROM users');
  if (Number(rows[0]?.count || 0) === 0) {
    await seedDatabase();
  } else {
    await ensureSeededAuthAccounts();
  }

  return pool;
}

function makeAvatar(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('') || 'US';
}

async function ensureSeededAuthAccounts(): Promise<void> {
  const adminHash = await bcrypt.hash('admin123', 10);
  const driverHash = await bcrypt.hash('driver123', 10);
  const citizenHash = await bcrypt.hash('warga123', 10);

  // Ensure single Admin has password hash
  await pool.query(
    `UPDATE users SET password_hash = ? WHERE role = 'ADMIN' AND (password_hash = '' OR password_hash IS NULL)`,
    [adminHash]
  );

  // Ensure Citizen has password hash
  await pool.query(
    `UPDATE users SET password_hash = ? WHERE role = 'CITIZEN' AND (password_hash = '' OR password_hash IS NULL)`,
    [citizenHash]
  );

  // Ensure every driver in drivers table has a linked users account
  const [drivers] = await pool.query<RowDataPacket[]>('SELECT * FROM drivers ORDER BY id ASC');
  for (const d of drivers) {
    if (!d.user_id) {
      const slug = String(d.name)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '.')
        .replace(/^\.+|\.+$/g, '');
      const email = `${slug}@dlh.demakkab.go.id`;

      const [existingUsers] = await pool.query<RowDataPacket[]>(
        'SELECT id FROM users WHERE email = ? OR (name = ? AND role = ?)',
        [email, d.name, 'DRIVER']
      );

      let userId: number;
      if (existingUsers.length > 0) {
        userId = Number(existingUsers[0].id);
        await pool.query(
          `UPDATE users SET password_hash = CASE WHEN password_hash = '' THEN ? ELSE password_hash END WHERE id = ?`,
          [driverHash, userId]
        );
      } else {
        const [ins] = await pool.query<ResultSetHeader>(
          'INSERT INTO users (name, email, password_hash, auth_provider, role, avatar) VALUES (?, ?, ?, ?, ?, ?)',
          [d.name, email, driverHash, 'LOCAL', 'DRIVER', makeAvatar(String(d.name))]
        );
        userId = ins.insertId;
      }

      await pool.query('UPDATE drivers SET user_id = ? WHERE id = ?', [userId, d.id]);
    }
  }
}

async function seedDatabase(): Promise<void> {
  const adminHash = await bcrypt.hash('admin123', 10);
  const driverHash = await bcrypt.hash('driver123', 10);
  const citizenHash = await bcrypt.hash('warga123', 10);

  // 1 Admin Utama + 5 Driver Accounts + 1 Citizen Account
  await pool.query(
    `INSERT INTO users (name, email, password_hash, auth_provider, role, avatar) VALUES
     (?, ?, ?, 'LOCAL', 'ADMIN', 'BS'),
     (?, ?, ?, 'LOCAL', 'DRIVER', 'ST'),
     (?, ?, ?, 'LOCAL', 'DRIVER', 'BH'),
     (?, ?, ?, 'LOCAL', 'DRIVER', 'EP'),
     (?, ?, ?, 'LOCAL', 'DRIVER', 'SR'),
     (?, ?, ?, 'LOCAL', 'DRIVER', 'AS'),
     (?, ?, ?, 'LOCAL', 'CITIZEN', 'SA')`,
    [
      'Ir. Budi Santoso, M.T.', 'admin@dlh.demakkab.go.id', adminHash,
      'Sutrisno', 'sutrisno@dlh.demakkab.go.id', driverHash,
      'Bambang Herman', 'bambang.herman@dlh.demakkab.go.id', driverHash,
      'Eko Prasetyo', 'eko.prasetyo@dlh.demakkab.go.id', driverHash,
      'Slamet Riyadi', 'slamet.riyadi@dlh.demakkab.go.id', driverHash,
      'Agus Setiawan', 'agus.setiawan@dlh.demakkab.go.id', driverHash,
      'Hj. Siti Aminah', 'siti.aminah@warga.demak.id', citizenHash,
    ]
  );

  await pool.query(
    'INSERT INTO drivers (user_id, name, phone, license_number, vehicle_number, assigned_route, status) VALUES (?, ?, ?, ?, ?, ?, ?), (?, ?, ?, ?, ?, ?, ?), (?, ?, ?, ?, ?, ?, ?), (?, ?, ?, ?, ?, ?, ?), (?, ?, ?, ?, ?, ?, ?)',
    [
      2, 'Sutrisno', '0812-3456-7890', 'SIM B2 9821', 'Hino Dutro H 8129 FB', 'Pasar Bintoro → TPA Candisari', 'AKTIF',
      3, 'Bambang Herman', '0857-1234-9912', 'SIM B2 1290', 'Isuzu Elf H 9021 BA', 'Kawasan Sayung → TPS 3R Sayung', 'AKTIF',
      4, 'Eko Prasetyo', '0821-9921-8273', 'SIM B1 3341', 'Mitsubishi Fuso H 8002 AB', 'RSUD Sunan Kalijaga → Depo B3', 'AKTIF',
      5, 'Slamet Riyadi', '0813-8877-6655', 'SIM B2 5542', 'Hino Ranger H 8441 CD', 'Kec. Karanganyar → TPA Candisari', 'AKTIF',
      6, 'Agus Setiawan', '0815-6677-8899', 'SIM B2 7731', 'Toyota Dyna H 8310 EF', 'Kec. Wedung → TPS 3R Wedung', 'NONAKTIF',
    ]
  );

  await pool.query(
    'INSERT INTO waste_types (code, name, label, color_hex, price_per_kg) VALUES (?, ?, ?, ?, ?), (?, ?, ?, ?, ?), (?, ?, ?, ?, ?), (?, ?, ?, ?, ?)',
    [
      'ORG', 'Organik', 'Sampah Organik (Basah/Daun)', '#10B981', 500,
      'ANORG', 'Anorganik', 'Sampah Anorganik (Plastik/Kardus)', '#D97706', 2800,
      'B3', 'B3', 'Limbah B3 / Bahan Berbahaya', '#DC2626', 0,
      'RES', 'Residu', 'Sampah Residu Campuran', '#64748B', 0,
    ]
  );

  await pool.query(
    `INSERT INTO facilities (name, type, district, address, capacity_ton, current_load_ton, recycled_percentage, operating_hours, accepted_wastes, coords)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?),
            (?, ?, ?, ?, ?, ?, ?, ?, ?, ?),
            (?, ?, ?, ?, ?, ?, ?, ?, ?, ?),
            (?, ?, ?, ?, ?, ?, ?, ?, ?, ?),
            (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      'TPA Candisari Mranggen', 'TPA', 'Mranggen', 'Desa Candisari, Kec. Mranggen, Kab. Demak', 150, 112.5, 24.5, '06:00 - 17:00 WIB', 'Organik, Residu, Anorganik Terpilah', '-7.0184, 110.5261',
      'TPS 3R Bintoro Demak Kota', 'TPS_3R', 'Demak Kota', 'Jl. Pemuda No. 45, Bintoro, Kec. Demak', 25, 13.8, 72.0, '08:00 - 16:00 WIB', 'Organik Pasar, Plastik PET, Kardus, Logam', '-6.8945, 110.6382',
      'TPS 3R Terpadu Sayung Berseri', 'TPS_3R', 'Sayung', 'Jl. Raya Semarang-Demak Km 10, Kec. Sayung', 30, 19.2, 68.5, '07:30 - 17:00 WIB', 'Plastik Industri, Kardus, Besi Tua', '-6.9381, 110.5144',
      'Bank Sampah Induk Karanganyar', 'BANK_SAMPAH', 'Karanganyar', 'Jl. Raya Karanganyar No. 18, Kab. Demak', 18, 7.4, 84.0, '08:30 - 15:30 WIB', 'Plastik, Kertas, Logam, Minyak Jelantah', '-6.8612, 110.7521',
      'TPS 3R Pesisir Wedung', 'TPS_3R', 'Wedung', 'Desa Mutih Kulon, Kec. Wedung, Kab. Demak', 20, 9.6, 61.0, '07:30 - 15:00 WIB', 'Plastik Kemasan, Jaring Bekas, Organik', '-6.7745, 110.6128',
    ]
  );

  await pool.query(
    `INSERT INTO transportations (ticket_code, driver_id, waste_type_id, facility_id, weight_kg, origin_location, destination, transport_date, transport_time, status, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?),
            (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?),
            (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?),
            (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?),
            (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?),
            (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?),
            (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?),
            (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      'RIT-2026-001', 1, 1, 1, 3450, 'Pasar Bintoro, Demak Kota', 'TPA Candisari Mranggen', '2026-12-16', '08:15 WIB', 'Terverifikasi', 'Muatan pasar pagi',
      'RIT-2026-002', 2, 2, 3, 2150, 'Kawasan Industri Sayung', 'TPS 3R Terpadu Sayung Berseri', '2026-12-16', '09:30 WIB', 'Terverifikasi', 'Plastik kemasan & kardus',
      'RIT-2026-003', 3, 3, 1, 480, 'RSUD Sunan Kalijaga Demak', 'TPA Candisari Mranggen', '2026-12-15', '14:10 WIB', 'Terverifikasi', 'Limbah B3 tersegel',
      'RIT-2026-004', 1, 1, 1, 4120, 'Perumahan Demak Indah, Demak Kota', 'TPA Candisari Mranggen', '2026-12-15', '11:20 WIB', 'Terverifikasi', 'Sampah rumah tangga',
      'RIT-2026-005', 4, 4, 1, 5200, 'Pasar Karanganyar, Demak', 'TPA Candisari Mranggen', '2026-12-14', '10:05 WIB', 'Menunggu Validasi', 'Menunggu verifikasi struk',
      'RIT-2026-006', 2, 2, 2, 1890, 'Kec. Mranggen Zona Timur', 'TPS 3R Bintoro Demak Kota', '2026-12-14', '13:45 WIB', 'Terverifikasi', 'Anorganik terpilah',
      'RIT-2026-007', 1, 1, 1, 3780, 'Alun-Alun & Pasar Bintoro', 'TPA Candisari Mranggen', '2026-12-13', '08:40 WIB', 'Terverifikasi', 'Rutin harian',
      'RIT-2026-008', 4, 2, 5, 2640, 'Kec. Wedung Pesisir', 'TPS 3R Pesisir Wedung', '2026-12-12', '10:15 WIB', 'Selesai', 'Botol plastik & kardus',
    ]
  );

  await pool.query(
    `INSERT INTO deposits (deposit_code, user_id, citizen_name, facility_id, waste_type_id, waste_category, weight_kg, estimated_value_idr, deposit_date, status, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?),
            (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?),
            (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      'STR-2026-091', 7, 'Hj. Siti Aminah', 2, 2, 'Plastik PET & Kardus', 18.5, 51800, '2026-12-15', 'Tercatat', 'Botol bersih tanpa tutup',
      'STR-2026-092', null, 'Ahmad Fauzan', 4, null, 'Logam & Kaleng', 9.0, 37800, '2026-12-14', 'Selesai', 'Kaleng minuman & besi ringan',
      'STR-2026-093', null, 'Ibu Nurul Hidayah', 3, 1, 'Organik Terpilah', 24.0, 12000, '2026-12-13', 'Selesai', 'Bahan kompos rumah tangga',
    ]
  );
}

export type { PoolConnection, ResultSetHeader, RowDataPacket };
