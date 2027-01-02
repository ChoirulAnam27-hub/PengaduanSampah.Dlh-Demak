import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Format email tidak valid.').max(150),
  password: z.string().min(1, 'Password wajib diisi.').max(128),
});

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Nama minimal 2 karakter.').max(120),
  email: z.string().trim().toLowerCase().email('Format email tidak valid.').max(150),
  password: z.string().min(6, 'Password minimal 6 karakter.').max(128),
});

export const googleAuthSchema = z.object({
  access_token: z.string().trim().min(10, 'Token Google tidak valid.').max(4096),
});

export const createDriverSchema = z.object({
  name: z.string().trim().min(2).max(150),
  email: z.string().trim().toLowerCase().email('Format email login tidak valid.').max(150),
  password: z.string().min(6, 'Password minimal 6 karakter.').max(128),
  phone: z.string().trim().min(6).max(50),
  license_number: z.string().trim().min(3).max(50),
  vehicle_number: z.string().trim().min(3).max(100),
  assigned_route: z.string().trim().max(200).optional(),
  status: z.enum(['AKTIF', 'NONAKTIF']).optional(),
});

export const updateDriverSchema = z.object({
  name: z.string().trim().min(2).max(150),
  email: z.string().trim().toLowerCase().email().max(150).optional().or(z.literal('')),
  password: z.string().min(6).max(128).optional().or(z.literal('')),
  phone: z.string().trim().min(6).max(50),
  license_number: z.string().trim().min(3).max(50),
  vehicle_number: z.string().trim().min(3).max(100),
  assigned_route: z.string().trim().max(200).optional(),
  status: z.enum(['AKTIF', 'NONAKTIF']).optional(),
});

export const patchDriverStatusSchema = z.object({
  status: z.enum(['AKTIF', 'NONAKTIF'], {
    error: 'Status driver harus AKTIF atau NONAKTIF.',
  }),
});

export const patchUserStatusSchema = z.object({
  status: z.enum(['AKTIF', 'NONAKTIF'], {
    error: 'Status akun harus AKTIF atau NONAKTIF.',
  }),
});

export const transportSchema = z.object({
  driver_id: z.coerce.number().int().positive().optional(),
  waste_type_id: z.coerce.number().int().positive(),
  weight_kg: z.coerce.number().positive().max(100000),
  origin_location: z.string().trim().min(2).max(200),
  destination: z.string().trim().min(2).max(200),
  transport_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  transport_time: z.string().trim().max(30).optional(),
  status: z.enum(['Menuju Lokasi', 'Memuat Sampah', 'Menuju TPA', 'Selesai', 'Terverifikasi', 'Menunggu Validasi']).optional(),
  notes: z.string().trim().max(500).optional(),
  proof_image: z
    .string()
    .max(2_500_000, 'Ukuran foto terlalu besar (maks ~1.5MB).')
    .refine(
      (val) => !val || val.startsWith('data:image/'),
      'Format bukti harus berupa gambar.'
    )
    .optional()
    .nullable(),
});

export const changePasswordSchema = z.object({
  current_password: z.string().min(1, 'Password lama wajib diisi.').max(128),
  new_password: z.string().min(6, 'Password baru minimal 6 karakter.').max(128),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email('Format email tidak valid.').max(150),
  notes: z.string().trim().max(300).optional().default(''),
});

export const adminResetPasswordSchema = z.object({
  new_password: z.string().min(6, 'Password baru minimal 6 karakter.').max(128).optional(),
});

export const resolveResetRequestSchema = z.object({
  status: z.enum(['Disetujui', 'Ditolak']),
  new_password: z.string().min(6, 'Password baru minimal 6 karakter.').max(128).optional(),
});

export const facilitySchema = z.object({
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

export const patchFacilitySchema = z.object({
  current_load_ton: z.coerce.number().min(0, 'Beban tidak boleh negatif.').max(100000).optional(),
  recycled_percentage: z.coerce.number().min(0).max(100).optional(),
});

export const depositSchema = z.object({
  citizen_name: z.string().trim().max(150).optional(),
  facility_id: z.coerce.number().int().positive(),
  waste_category: z.string().trim().min(2).max(150),
  weight_kg: z.coerce.number().positive().max(10000),
  estimated_value_idr: z.coerce.number().min(0).max(100000000).optional(),
  deposit_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  notes: z.string().trim().max(500).optional(),
  proof_image: z
    .string({ error: 'Foto bukti setoran wajib diunggah.' })
    .min(1, 'Foto bukti setoran wajib diunggah.')
    .max(2_500_000, 'Ukuran foto terlalu besar (maks ~1.5MB).')
    .refine(
      (val) => val.startsWith('data:image/'),
      'Format bukti harus berupa gambar.'
    ),
});

export const patchDepositStatusSchema = z
  .object({
    status: z.enum(['Tercatat', 'Terverifikasi', 'Selesai', 'Ditolak'], {
      error: 'Status setoran tidak valid (pilih Tercatat, Terverifikasi, Selesai, atau Ditolak).',
    }),
    rejection_reason: z.string().trim().max(500).optional(),
  })
  .refine(
    (data) => data.status !== 'Ditolak' || (Boolean(data.rejection_reason) && data.rejection_reason!.trim().length > 0),
    {
      message: 'Alasan penolakan wajib diisi jika setoran ditolak.',
      path: ['rejection_reason'],
    }
  );

export const createWithdrawalSchema = z.object({
  facility_id: z.coerce.number().int().positive('Fasilitas Bank Sampah wajib dipilih.'),
  amount_idr: z.coerce.number().int('Nominal harus bilangan bulat.').min(1000, 'Minimal penarikan Rp 1.000.'),
  method: z.enum(['TUNAI', 'TRANSFER']),
  account_info: z.string().trim().max(200).optional().default(''),
  notes: z.string().trim().max(500).optional().default(''),
});

export const patchWithdrawalStatusSchema = z.object({
  status: z.enum(['Disetujui', 'Ditolak'], {
    error: 'Status penarikan harus Disetujui atau Ditolak.',
  }),
});

export const activeTripSchema = z.object({
  driver_id: z.coerce.number().int().positive().optional(),
  current_step: z.coerce.number().int().min(1).max(4),
  origin_location: z.string().trim().min(2).max(200),
  destination: z.string().trim().min(2).max(200),
});

export const wastePriceSchema = z.object({
  price_per_kg: z.coerce
    .number()
    .int('Harga per kg harus berupa bilangan bulat.')
    .min(0, 'Harga per kg tidak boleh negatif.')
    .max(10_000_000, 'Harga per kg terlalu besar.'),
});

export const wasteTypeSchema = z.object({
  code: z
    .string()
    .trim()
    .toUpperCase()
    .min(2, 'Kode minimal 2 karakter.')
    .max(20, 'Kode maksimal 20 karakter.')
    .regex(/^[A-Z0-9_-]+$/, 'Kode hanya boleh berisi huruf, angka, _ atau -.'),
  name: z.string().trim().min(2, 'Nama jenis sampah minimal 2 karakter.').max(100),
  label: z.string().trim().min(2, 'Keterangan minimal 2 karakter.').max(150),
  color_hex: z
    .string()
    .trim()
    .regex(/^#[0-9A-Fa-f]{6}$/, 'Format warna harus HEX (contoh: #10B981).')
    .default('#10B981'),
  price_per_kg: z.coerce
    .number()
    .int('Harga per kg harus berupa bilangan bulat.')
    .min(0, 'Harga per kg tidak boleh negatif.')
    .max(10_000_000, 'Harga per kg terlalu besar.'),
});
