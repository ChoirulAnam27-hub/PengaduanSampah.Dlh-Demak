export type UserRole = 'ADMIN' | 'DRIVER' | 'CITIZEN';

export type DriverStatus = 'AKTIF' | 'NONAKTIF';

export type FacilityType = 'TPA' | 'TPS_3R' | 'BANK_SAMPAH';

export type TransportStatus =
  | 'Menuju Lokasi'
  | 'Memuat Sampah'
  | 'Menuju TPA'
  | 'Selesai'
  | 'Terverifikasi'
  | 'Menunggu Validasi';

export interface User {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  auth_provider?: 'LOCAL' | 'GOOGLE';
  status?: DriverStatus;
  avatar: string;
  driver_id?: number | null;
  must_change_password?: boolean;
}

export interface Driver {
  id: number;
  user_id?: number | null;
  email?: string;
  name: string;
  phone: string;
  license_number: string;
  vehicle_number: string;
  assigned_route: string;
  status: DriverStatus;
}

export interface WasteType {
  id: number;
  code: string;
  name: string;
  label: string;
  color_hex: string;
  price_per_kg: number;
}

export interface Transportation {
  id: number;
  ticket_code: string;
  driver_id: number;
  driver_name?: string;
  vehicle_number?: string;
  waste_type_id: number;
  waste_type_name?: string;
  waste_type_code?: string;
  waste_color_hex?: string;
  weight_kg: number;
  origin_location: string;
  destination: string;
  transport_date: string;
  transport_time: string;
  status: TransportStatus;
  notes: string;
  proof_image?: string | null;
}

export interface AuditLog {
  id: number;
  actor_id?: number | null;
  actor_name: string;
  actor_role: string;
  action: string;
  target: string;
  detail: string;
  created_at: string;
}

export interface PasswordResetRequest {
  id: number;
  user_id: number;
  user_name: string;
  user_email: string;
  user_role: 'DRIVER' | 'CITIZEN';
  notes: string;
  status: 'Menunggu' | 'Disetujui' | 'Ditolak';
  created_at: string;
  resolved_at?: string | null;
}

export interface Facility {
  id: number;
  name: string;
  type: FacilityType;
  district: string;
  address: string;
  capacity_ton: number;
  current_load_ton: number;
  recycled_percentage: number;
  operating_hours: string;
  accepted_wastes: string;
  coords: string;
}

export interface Deposit {
  id: number;
  deposit_code: string;
  user_id?: number | null;
  citizen_name: string;
  facility_id: number;
  facility_name?: string;
  waste_category: string;
  weight_kg: number;
  estimated_value_idr: number;
  deposit_date: string;
  status: string;
  notes: string;
  proof_image?: string | null;
  rejection_reason?: string | null;
}

export interface Withdrawal {
  id: number;
  withdrawal_code: string;
  user_id?: number | null;
  citizen_name: string;
  facility_id: number;
  facility_name?: string;
  amount_idr: number;
  method: 'TUNAI' | 'TRANSFER';
  account_info: string;
  status: 'Menunggu' | 'Disetujui' | 'Ditolak';
  notes: string;
  created_at: string;
}

export interface ActiveTrip {
  driver_id: number;
  driver_name?: string;
  vehicle_number: string;
  assigned_route?: string;
  current_step: number;
  status_label: string;
  origin_location: string;
  destination: string;
  updated_at: string;
}

export interface ServerNotification {
  id: string;
  title: string;
  time: string;
  level: 'info' | 'warning' | 'danger' | 'success';
  targetMenu?: string;
}

export interface BootstrapPayload {
  users: User[];
  drivers: Driver[];
  waste_types: WasteType[];
  transportations: Transportation[];
  facilities: Facility[];
  deposits: Deposit[];
  withdrawals?: Withdrawal[];
  active_trips?: ActiveTrip[];
  notifications?: ServerNotification[];
  password_reset_requests?: PasswordResetRequest[];
}
