import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import type {
  ActiveTrip,
  AuditLog,
  BootstrapPayload,
  Deposit,
  Driver,
  DriverStatus,
  Facility,
  PasswordResetRequest,
  ServerNotification,
  Transportation,
  User,
  UserRole,
  WasteType,
  Withdrawal,
} from '../types';

export interface NotificationItem {
  id: string;
  title: string;
  time: string;
  read: boolean;
  level?: 'info' | 'warning' | 'danger' | 'success';
  targetMenu?: string;
}

export interface ToastState {
  message: string;
  type: 'success' | 'error';
}

const TOKEN_STORAGE_KEY = 'simpah_jwt_token';
const READ_NOTIFS_PREFIX = 'simpah_read_notifs_';

interface SimpahContextValue {
  loading: boolean;
  error: string | null;
  currentUser: User | null;
  currentRole: UserRole;
  activeMenu: string;
  setActiveMenu: (menu: string) => void;
  login: (email: string, password: string) => Promise<{ ok: boolean; error?: string }>;
  registerCitizen: (
    name: string,
    email: string,
    password: string
  ) => Promise<{ ok: boolean; error?: string }>;
  loginWithGoogle: (accessToken: string) => Promise<{ ok: boolean; error?: string }>;
  logout: () => void;
  users: User[];
  drivers: Driver[];
  wasteTypes: WasteType[];
  facilities: Facility[];
  transportations: Transportation[];
  deposits: Deposit[];
  activeTrips: ActiveTrip[];
  toast: ToastState | null;
  showToast: (message: string, type?: 'success' | 'error') => void;
  notifications: NotificationItem[];
  markAllNotificationsRead: () => void;
  markNotificationRead: (id: string) => void;
  refreshData: () => Promise<void>;
  updateActiveTrip: (payload: {
    driver_id?: number;
    current_step: number;
    origin_location: string;
    destination: string;
  }) => Promise<boolean>;
  createTransportation: (payload: {
    driver_id: number;
    waste_type_id: number;
    weight_kg: number;
    origin_location: string;
    destination: string;
    transport_date: string;
    status?: string;
    notes?: string;
    proof_image?: string | null;
  }) => Promise<boolean>;
  updateTransportation: (
    id: number,
    payload: {
      driver_id: number;
      waste_type_id: number;
      weight_kg: number;
      origin_location: string;
      destination: string;
      transport_date: string;
      status: string;
      notes?: string;
    }
  ) => Promise<boolean>;
  deleteTransportation: (id: number) => Promise<boolean>;
  createDriver: (payload: Omit<Driver, 'id'> & { email: string; password: string }) => Promise<boolean>;
  updateDriver: (
    id: number,
    payload: Omit<Driver, 'id'> & { email?: string; password?: string }
  ) => Promise<boolean>;
  toggleDriverStatus: (id: number, nextStatus: DriverStatus) => Promise<boolean>;
  deleteDriver: (id: number) => Promise<boolean>;
  createFacility: (payload: Omit<Facility, 'id'>) => Promise<boolean>;
  updateFacility: (id: number, payload: Omit<Facility, 'id'>) => Promise<boolean>;
  updateFacilityLoad: (id: number, current_load_ton: number, recycled_percentage: number) => Promise<boolean>;
  deleteFacility: (id: number) => Promise<boolean>;
  createDeposit: (payload: {
    citizen_name: string;
    facility_id: number;
    waste_category: string;
    weight_kg: number;
    estimated_value_idr: number;
    deposit_date?: string;
    notes?: string;
    proof_image?: string | null;
  }) => Promise<boolean>;
  updateDepositStatus: (id: number, status: string, rejectionReason?: string) => Promise<boolean>;
  createWasteType: (payload: Omit<WasteType, 'id'>) => Promise<boolean>;
  updateWasteType: (id: number, payload: Omit<WasteType, 'id'>) => Promise<boolean>;
  deleteWasteType: (id: number) => Promise<boolean>;
  updateWasteTypePrice: (id: number, price_per_kg: number) => Promise<boolean>;
  withdrawals: Withdrawal[];
  createWithdrawal: (payload: {
    facility_id: number;
    amount_idr: number;
    method: 'TUNAI' | 'TRANSFER';
    account_info?: string;
    notes?: string;
  }) => Promise<boolean>;
  updateWithdrawalStatus: (id: number, status: 'Disetujui' | 'Ditolak') => Promise<boolean>;
  changePassword: (current_password: string, new_password: string) => Promise<{ ok: boolean; error?: string }>;
  auditLogs: AuditLog[];
  fetchAuditLogs: () => Promise<AuditLog[]>;
  passwordResetRequests: PasswordResetRequest[];
  requestPasswordReset: (
    email: string,
    notes?: string
  ) => Promise<{ ok: boolean; message?: string; error?: string }>;
  adminResetUserPassword: (
    userId: number,
    newPassword?: string
  ) => Promise<{ ok: boolean; error?: string; temp_token?: string; expires_in_minutes?: number }>;
  resolvePasswordResetRequest: (
    id: number,
    status: 'Disetujui' | 'Ditolak',
    newPassword?: string
  ) => Promise<{ ok: boolean; error?: string; temp_token?: string; expires_in_minutes?: number }>;
  toggleCitizenStatus: (userId: number, nextStatus: DriverStatus) => Promise<boolean>;
}

const SimpahContext = createContext<SimpahContextValue | null>(null);

export const SimpahProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [token, setToken] = useState<string | null>(() => localStorage.getItem(TOKEN_STORAGE_KEY));
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [activeMenu, setActiveMenu] = useState<string>('dashboard');

  const [users, setUsers] = useState<User[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [wasteTypes, setWasteTypes] = useState<WasteType[]>([]);
  const [facilities, setFacilities] = useState<Facility[]>([]);
  const [transportations, setTransportations] = useState<Transportation[]>([]);
  const [deposits, setDeposits] = useState<Deposit[]>([]);
  const [withdrawals, setWithdrawals] = useState<Withdrawal[]>([]);
  const [activeTrips, setActiveTrips] = useState<ActiveTrip[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [passwordResetRequests, setPasswordResetRequests] = useState<PasswordResetRequest[]>([]);

  const [toast, setToast] = useState<ToastState | null>(null);
  const [serverNotifications, setServerNotifications] = useState<ServerNotification[]>([]);
  const [readNotifIds, setReadNotifIds] = useState<string[]>([]);

  const loadReadIdsForUser = useCallback((userId: number | null): string[] => {
    if (!userId) return [];
    try {
      const raw = localStorage.getItem(`${READ_NOTIFS_PREFIX}${userId}`);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
    } catch {
      return [];
    }
  }, []);

  const persistReadIds = useCallback((userId: number | null, ids: string[]) => {
    if (!userId) return;
    try {
      localStorage.setItem(`${READ_NOTIFS_PREFIX}${userId}`, JSON.stringify(ids.slice(-100)));
    } catch {
      // Ignore storage quota issues
    }
  }, []);

  const notifications: NotificationItem[] = React.useMemo(() => {
    const readSet = new Set(readNotifIds);
    return serverNotifications.map((n) => ({
      ...n,
      read: readSet.has(n.id),
    }));
  }, [serverNotifications, readNotifIds]);

  const showToast = useCallback((message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  }, []);

  const markAllNotificationsRead = useCallback(() => {
    if (!currentUser) return;
    const allIds = serverNotifications.map((n) => n.id);
    const merged = Array.from(new Set([...readNotifIds, ...allIds]));
    setReadNotifIds(merged);
    persistReadIds(currentUser.id, merged);
  }, [currentUser, serverNotifications, readNotifIds, persistReadIds]);

  const markNotificationRead = useCallback(
    (id: string) => {
      if (!currentUser || readNotifIds.includes(id)) return;
      const merged = [...readNotifIds, id];
      setReadNotifIds(merged);
      persistReadIds(currentUser.id, merged);
    },
    [currentUser, readNotifIds, persistReadIds]
  );

  const authFetch = useCallback(
    async (input: string, init: RequestInit = {}) => {
      const headers = new Headers(init.headers || {});
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
      if (init.body && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      const res = await fetch(input, { ...init, headers });
      if (res.status === 401 && token) {
        localStorage.removeItem(TOKEN_STORAGE_KEY);
        setToken(null);
        setCurrentUser(null);
        showToast('Sesi Anda telah berakhir. Silakan login kembali.', 'error');
      }
      return res;
    },
    [token, showToast]
  );

  const setDefaultMenuForRole = useCallback((role: UserRole) => {
    if (role === 'ADMIN') setActiveMenu('dashboard');
    else if (role === 'DRIVER') setActiveMenu('driver-ops');
    else setActiveMenu('public-map');
  }, []);

  const refreshData = useCallback(async () => {
    if (!token) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const meRes = await fetch('/api/auth/me', {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (meRes.status === 401) {
        localStorage.removeItem(TOKEN_STORAGE_KEY);
        setToken(null);
        setCurrentUser(null);
        setLoading(false);
        return;
      }

      if (!meRes.ok) throw new Error(`HTTP ${meRes.status}`);
      const meData = await meRes.json();
      setCurrentUser(meData.user);
      setReadNotifIds(loadReadIdsForUser(meData.user.id));
      setDefaultMenuForRole(meData.user.role);

      const res = await fetch('/api/bootstrap', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: BootstrapPayload = await res.json();
      setUsers(data.users);
      setDrivers(data.drivers);
      setWasteTypes(data.waste_types);
      setFacilities(data.facilities);
      setTransportations(data.transportations);
      setDeposits(data.deposits);
      setWithdrawals(data.withdrawals || []);
      setActiveTrips(data.active_trips || []);
      setServerNotifications(data.notifications || []);
      setPasswordResetRequests(data.password_reset_requests || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal terhubung ke server database SIMPAH.');
    } finally {
      setLoading(false);
    }
  }, [token, setDefaultMenuForRole, loadReadIdsForUser]);

  const syncLiveNotifications = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch('/api/notifications', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const rows: ServerNotification[] = await res.json();
        setServerNotifications(rows);
      }
    } catch {
      // Ignore transient network errors
    }
  }, [token]);

  useEffect(() => {
    refreshData();
  }, [refreshData]);

  // Real-time WebSocket sync (replaces 5s polling) with auto-reconnect
  useEffect(() => {
    if (!token || !currentUser) return;

    let closedByUser = false;
    let ws: WebSocket | null = null;
    let reconnectTimer: number | null = null;

    const connect = () => {
      if (closedByUser) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws?token=${encodeURIComponent(token)}`;
      ws = new WebSocket(wsUrl);

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(String(event.data || '{}')) as {
            type?: string;
            active_trips?: ActiveTrip[];
            notifications?: ServerNotification[];
            facilities?: Facility[];
            waste_types?: WasteType[];
            drivers?: Driver[];
            transportations?: Transportation[];
            deposits?: Deposit[];
            withdrawals?: Withdrawal[];
            users?: User[];
            audit_logs?: AuditLog[];
            password_reset_requests?: PasswordResetRequest[];
          };
          if (msg.type === 'sync') {
            if (Array.isArray(msg.active_trips)) setActiveTrips(msg.active_trips);
            if (Array.isArray(msg.notifications)) setServerNotifications(msg.notifications);
            if (Array.isArray(msg.facilities)) setFacilities(msg.facilities);
            if (Array.isArray(msg.waste_types)) setWasteTypes(msg.waste_types);
            if (Array.isArray(msg.drivers)) setDrivers(msg.drivers);
            if (Array.isArray(msg.transportations)) setTransportations(msg.transportations);
            if (Array.isArray(msg.deposits)) setDeposits(msg.deposits);
            if (Array.isArray(msg.withdrawals)) setWithdrawals(msg.withdrawals);
            if (Array.isArray(msg.users)) setUsers(msg.users);
            if (Array.isArray(msg.audit_logs)) setAuditLogs(msg.audit_logs);
            if (Array.isArray(msg.password_reset_requests)) {
              setPasswordResetRequests(msg.password_reset_requests);
            }
          }
        } catch {
          // Ignore malformed frame
        }
      };

      ws.onclose = () => {
        if (!closedByUser) {
          reconnectTimer = window.setTimeout(connect, 2500);
        }
      };
    };

    connect();

    return () => {
      closedByUser = true;
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      if (ws && (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING)) {
        ws.close();
      }
    };
  }, [token, currentUser]);

  const login = useCallback(
    async (email: string, password: string) => {
      try {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          return { ok: false, error: data.error || 'Email atau password salah.' };
        }
        localStorage.setItem(TOKEN_STORAGE_KEY, data.token);
        setToken(data.token);
        setCurrentUser(data.user);
        setDefaultMenuForRole(data.user.role);
        showToast(`Selamat datang, ${data.user.name}!`);
        return { ok: true };
      } catch {
        return { ok: false, error: 'Gagal menghubungi server autentikasi.' };
      }
    },
    [setDefaultMenuForRole, showToast]
  );

  const registerCitizen = useCallback(
    async (name: string, email: string, password: string) => {
      try {
        const res = await fetch('/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name, email, password }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          return { ok: false, error: data.error || 'Gagal mendaftar.' };
        }
        localStorage.setItem(TOKEN_STORAGE_KEY, data.token);
        setToken(data.token);
        setCurrentUser(data.user);
        setDefaultMenuForRole(data.user.role);
        showToast(`Pendaftaran berhasil! Selamat datang, ${data.user.name}.`);
        return { ok: true };
      } catch {
        return { ok: false, error: 'Gagal menghubungi server pendaftaran.' };
      }
    },
    [setDefaultMenuForRole, showToast]
  );

  const loginWithGoogle = useCallback(
    async (accessToken: string) => {
      try {
        const res = await fetch('/api/auth/google', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ access_token: accessToken }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          return { ok: false, error: data.error || 'Gagal masuk dengan Google.' };
        }
        localStorage.setItem(TOKEN_STORAGE_KEY, data.token);
        setToken(data.token);
        setCurrentUser(data.user);
        setDefaultMenuForRole(data.user.role);
        showToast(`Masuk sebagai ${data.user.name} via Google!`);
        return { ok: true };
      } catch {
        return { ok: false, error: 'Gagal menghubungi server autentikasi.' };
      }
    },
    [setDefaultMenuForRole, showToast]
  );

  const logout = useCallback(() => {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
    setToken(null);
    setCurrentUser(null);
    setUsers([]);
    setDrivers([]);
    setTransportations([]);
    setDeposits([]);
    setWithdrawals([]);
    setActiveTrips([]);
    setPasswordResetRequests([]);
    setServerNotifications([]);
    setReadNotifIds([]);
    showToast('Anda telah keluar dari aplikasi.');
  }, [showToast]);

  const changePassword = useCallback(
    async (current_password: string, new_password: string) => {
      try {
        const res = await authFetch('/api/auth/change-password', {
          method: 'POST',
          body: JSON.stringify({ current_password, new_password }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          return { ok: false, error: data.error || 'Gagal mengganti password.' };
        }
        if (data.token) {
          setToken(data.token);
          localStorage.setItem('simpah_token', data.token);
        }
        if (data.user) {
          setCurrentUser(data.user);
        } else {
          setCurrentUser((prev) => (prev ? { ...prev, must_change_password: false } : prev));
        }
        showToast('Password akun berhasil diperbarui!');
        return { ok: true };
      } catch {
        return { ok: false, error: 'Gagal menghubungi server.' };
      }
    },
    [authFetch, showToast]
  );

  const requestPasswordReset = useCallback(async (email: string, notes = '') => {
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, notes }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        return { ok: false, error: data.error || 'Gagal mengirim permintaan reset password.' };
      }
      return { ok: true, message: data.message };
    } catch {
      return { ok: false, error: 'Gagal menghubungi server autentikasi.' };
    }
  }, []);

  const adminResetUserPassword = useCallback(
    async (userId: number, newPassword?: string) => {
      try {
        const res = await authFetch(`/api/admin/users/${userId}/reset-password`, {
          method: 'POST',
          body: JSON.stringify(newPassword ? { new_password: newPassword } : {}),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          const msg = data.error || 'Gagal mereset password pengguna.';
          showToast(msg, 'error');
          return { ok: false, error: msg };
        }
        setPasswordResetRequests((prev) =>
          prev.map((r) => (r.user_id === userId && r.status === 'Menunggu' ? { ...r, status: 'Disetujui' } : r))
        );
        await syncLiveNotifications();
        showToast('Token sementara 6 digit berhasil dibuat.');
        return {
          ok: true,
          temp_token: data.temp_token,
          expires_in_minutes: data.expires_in_minutes,
        };
      } catch {
        return { ok: false, error: 'Gagal menghubungi server.' };
      }
    },
    [authFetch, showToast, syncLiveNotifications]
  );

  const resolvePasswordResetRequest = useCallback(
    async (id: number, status: 'Disetujui' | 'Ditolak', newPassword?: string) => {
      try {
        const res = await authFetch(`/api/admin/password-resets/${id}`, {
          method: 'PATCH',
          body: JSON.stringify({ status, ...(newPassword ? { new_password: newPassword } : {}) }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          const msg = data.error || 'Gagal memproses permintaan reset password.';
          showToast(msg, 'error');
          return { ok: false, error: msg };
        }
        setPasswordResetRequests((prev) => prev.map((r) => (r.id === id ? data : r)));
        await syncLiveNotifications();
        showToast(
          status === 'Disetujui'
            ? `Token sementara untuk ${data.user_name} berhasil dibuat.`
            : `Permintaan reset password ${data.user_name} ditolak.`
        );
        return {
          ok: true,
          temp_token: data.temp_token,
          expires_in_minutes: data.expires_in_minutes,
        };
      } catch {
        return { ok: false, error: 'Gagal menghubungi server.' };
      }
    },
    [authFetch, showToast, syncLiveNotifications]
  );

  const fetchAuditLogs = useCallback(async () => {
    try {
      const res = await authFetch('/api/audit-logs');
      if (!res.ok) return [];
      const rows: AuditLog[] = await res.json();
      return rows;
    } catch {
      return [];
    }
  }, [authFetch]);

  const createTransportation = useCallback(
    async (payload: {
      driver_id: number;
      waste_type_id: number;
      weight_kg: number;
      origin_location: string;
      destination: string;
      transport_date: string;
      status?: string;
      notes?: string;
      proof_image?: string | null;
    }) => {
      try {
        const res = await authFetch('/api/transportations', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        if (!res.ok) {
          const errBody = await res.json().catch(() => ({}));
          throw new Error(errBody.error || 'Gagal menyimpan data ritase.');
        }
        const created: Transportation = await res.json();
        setTransportations((prev) => [created, ...prev]);
        const [facRes, tripsRes] = await Promise.all([
          authFetch('/api/facilities'),
          authFetch('/api/active-trips'),
        ]);
        if (facRes.ok) {
          const updatedFacilities: Facility[] = await facRes.json();
          setFacilities(updatedFacilities);
        }
        if (tripsRes.ok) setActiveTrips(await tripsRes.json());
        await syncLiveNotifications();
        showToast(`Ritase ${created.ticket_code} (${created.weight_kg.toLocaleString('id-ID')} kg) tersimpan!`);
        return true;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Gagal menyimpan ritase.', 'error');
        return false;
      }
    },
    [authFetch, showToast, syncLiveNotifications]
  );

  const updateTransportation = useCallback(
    async (
      id: number,
      payload: {
        driver_id: number;
        waste_type_id: number;
        weight_kg: number;
        origin_location: string;
        destination: string;
        transport_date: string;
        status: string;
        notes?: string;
      }
    ) => {
      try {
        const res = await authFetch(`/api/transportations/${id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        if (!res.ok) throw new Error('Gagal memperbarui data ritase.');
        const updated: Transportation = await res.json();
        setTransportations((prev) => prev.map((t) => (t.id === id ? updated : t)));
        const facRes = await authFetch('/api/facilities');
        if (facRes.ok) {
          const updatedFacilities: Facility[] = await facRes.json();
          setFacilities(updatedFacilities);
        }
        await syncLiveNotifications();
        showToast(`Data ritase ${updated.ticket_code} diperbarui.`);
        return true;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Gagal memperbarui ritase.', 'error');
        return false;
      }
    },
    [authFetch, showToast, syncLiveNotifications]
  );

  const deleteTransportation = useCallback(
    async (id: number) => {
      try {
        const res = await authFetch(`/api/transportations/${id}`, { method: 'DELETE' });
        if (!res.ok) throw new Error('Gagal menghapus data ritase.');
        setTransportations((prev) => prev.filter((t) => t.id !== id));
        const facRes = await authFetch('/api/facilities');
        if (facRes.ok) setFacilities(await facRes.json());
        await syncLiveNotifications();
        showToast('Data ritase berhasil dihapus.');
        return true;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Gagal menghapus ritase.', 'error');
        return false;
      }
    },
    [authFetch, showToast, syncLiveNotifications]
  );

  const createDriver = useCallback(
    async (payload: Omit<Driver, 'id'> & { email: string; password: string }) => {
      try {
        const res = await authFetch('/api/drivers', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        if (!res.ok) {
          const errBody = await res.json().catch(() => ({}));
          throw new Error(errBody.error || 'Gagal menambah driver.');
        }
        const created: Driver = await res.json();
        setDrivers((prev) => [...prev, created]);
        showToast(`Akun Driver ${created.name} (${created.email}) siap digunakan untuk login!`);
        return true;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Gagal menambah driver.', 'error');
        return false;
      }
    },
    [authFetch, showToast]
  );

  const updateDriver = useCallback(
    async (id: number, payload: Omit<Driver, 'id'> & { email?: string; password?: string }) => {
      try {
        const res = await authFetch(`/api/drivers/${id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        if (!res.ok) throw new Error('Gagal memperbarui data driver.');
        const updated: Driver = await res.json();
        setDrivers((prev) => prev.map((d) => (d.id === id ? updated : d)));
        if (updated.status === 'NONAKTIF') {
          setActiveTrips((prev) => prev.filter((t) => t.driver_id !== id));
        }
        showToast(`Data & akun driver ${updated.name} diperbarui.`);
        return true;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Gagal memperbarui driver.', 'error');
        return false;
      }
    },
    [authFetch, showToast]
  );

  const toggleDriverStatus = useCallback(
    async (id: number, nextStatus: DriverStatus) => {
      try {
        const res = await authFetch(`/api/drivers/${id}/status`, {
          method: 'PATCH',
          body: JSON.stringify({ status: nextStatus }),
        });
        if (!res.ok) throw new Error('Gagal mengubah status driver.');
        const updated: Driver = await res.json();
        setDrivers((prev) => prev.map((d) => (d.id === id ? updated : d)));
        if (updated.status === 'NONAKTIF') {
          setActiveTrips((prev) => prev.filter((t) => t.driver_id !== id));
        }
        showToast(`Status ${updated.name} diubah menjadi ${updated.status}.`);
        return true;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Gagal mengubah status.', 'error');
        return false;
      }
    },
    [authFetch, showToast]
  );

  const deleteDriver = useCallback(
    async (id: number) => {
      try {
        const res = await authFetch(`/api/drivers/${id}`, { method: 'DELETE' });
        if (!res.ok) throw new Error('Gagal menghapus driver.');
        setDrivers((prev) => prev.filter((d) => d.id !== id));
        showToast('Data & akun login driver berhasil dihapus.');
        return true;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Gagal menghapus driver.', 'error');
        return false;
      }
    },
    [authFetch, showToast]
  );

  const createFacility = useCallback(
    async (payload: Omit<Facility, 'id'>) => {
      try {
        const res = await authFetch('/api/facilities', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        if (!res.ok) {
          const errBody = await res.json().catch(() => ({}));
          throw new Error(errBody.error || 'Gagal menambah lokasi fasilitas.');
        }
        const created: Facility = await res.json();
        setFacilities((prev) => [...prev, created]);
        await syncLiveNotifications();
        showToast(`Lokasi ${created.name} berhasil ditambahkan ke peta!`);
        return true;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Gagal menambah lokasi.', 'error');
        return false;
      }
    },
    [authFetch, showToast, syncLiveNotifications]
  );

  const updateFacility = useCallback(
    async (id: number, payload: Omit<Facility, 'id'>) => {
      try {
        const res = await authFetch(`/api/facilities/${id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        if (!res.ok) {
          const errBody = await res.json().catch(() => ({}));
          throw new Error(errBody.error || 'Gagal memperbarui lokasi fasilitas.');
        }
        const updated: Facility = await res.json();
        setFacilities((prev) => prev.map((f) => (f.id === id ? updated : f)));
        showToast(`Data lokasi ${updated.name} berhasil diperbarui.`);
        return true;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Gagal memperbarui lokasi.', 'error');
        return false;
      }
    },
    [authFetch, showToast]
  );

  const updateFacilityLoad = useCallback(
    async (id: number, current_load_ton: number, recycled_percentage: number) => {
      try {
        const res = await authFetch(`/api/facilities/${id}`, {
          method: 'PATCH',
          body: JSON.stringify({ current_load_ton, recycled_percentage }),
        });
        if (!res.ok) throw new Error('Gagal memperbarui kapasitas fasilitas.');
        const updated: Facility = await res.json();
        setFacilities((prev) => prev.map((f) => (f.id === id ? updated : f)));
        await syncLiveNotifications();
        showToast(`Volume ${updated.name} diperbarui (${updated.current_load_ton} Ton).`);
        return true;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Gagal memperbarui fasilitas.', 'error');
        return false;
      }
    },
    [authFetch, showToast, syncLiveNotifications]
  );

  const deleteFacility = useCallback(
    async (id: number) => {
      try {
        const res = await authFetch(`/api/facilities/${id}`, { method: 'DELETE' });
        if (!res.ok) throw new Error('Gagal menghapus lokasi fasilitas.');
        setFacilities((prev) => prev.filter((f) => f.id !== id));
        showToast('Lokasi fasilitas berhasil dihapus dari peta.');
        return true;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Gagal menghapus lokasi.', 'error');
        return false;
      }
    },
    [authFetch, showToast]
  );

  const createDeposit = useCallback(
    async (payload: {
      citizen_name: string;
      facility_id: number;
      waste_category: string;
      weight_kg: number;
      estimated_value_idr: number;
      deposit_date?: string;
      notes?: string;
    }) => {
      try {
        const res = await authFetch('/api/deposits', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        if (!res.ok) {
          const errBody = await res.json().catch(() => ({}));
          throw new Error(errBody.error || 'Gagal mencatat setoran sampah.');
        }
        const created: Deposit = await res.json();
        setDeposits((prev) => [created, ...prev]);
        await syncLiveNotifications();
        showToast(`Setoran ${created.deposit_code} (${created.weight_kg} kg) tercatat!`);
        return true;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Gagal mencatat setoran.', 'error');
        return false;
      }
    },
    [authFetch, showToast, syncLiveNotifications]
  );

  const updateDepositStatus = useCallback(
    async (id: number, status: string, rejectionReason?: string) => {
      try {
        const res = await authFetch(`/api/deposits/${id}/status`, {
          method: 'PATCH',
          body: JSON.stringify({
            status,
            ...(rejectionReason !== undefined ? { rejection_reason: rejectionReason } : {}),
          }),
        });
        if (!res.ok) {
          const data = await res.json().catch(() => null);
          throw new Error(data?.error || 'Gagal mengubah status setoran.');
        }
        const updated: Deposit = await res.json();
        setDeposits((prev) => prev.map((d) => (d.id === id ? updated : d)));
        const facRes = await authFetch('/api/facilities');
        if (facRes.ok) {
          const updatedFacilities: Facility[] = await facRes.json();
          setFacilities(updatedFacilities);
        }
        await syncLiveNotifications();
        showToast(`Setoran ${updated.deposit_code} diubah menjadi ${updated.status}.`);
        return true;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Gagal mengubah status.', 'error');
        return false;
      }
    },
    [authFetch, showToast, syncLiveNotifications]
  );

  const updateActiveTrip = useCallback(
    async (payload: {
      driver_id?: number;
      current_step: number;
      origin_location: string;
      destination: string;
    }) => {
      try {
        const res = await authFetch('/api/active-trips', {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        if (!res.ok) {
          const errBody = await res.json().catch(() => ({}));
          throw new Error(errBody.error || 'Gagal memperbarui status perjalanan.');
        }
        const data: { cleared: boolean; driver_id?: number; trip?: ActiveTrip | null } = await res.json();
        if (data.cleared) {
          setActiveTrips((prev) => prev.filter((t) => t.driver_id !== data.driver_id));
        } else if (data.trip) {
          const updatedTrip = data.trip;
          setActiveTrips((prev) => {
            const exists = prev.some((t) => t.driver_id === updatedTrip.driver_id);
            return exists
              ? prev.map((t) => (t.driver_id === updatedTrip.driver_id ? updatedTrip : t))
              : [updatedTrip, ...prev];
          });
        }
        await syncLiveNotifications();
        return true;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Gagal memperbarui status perjalanan.', 'error');
        return false;
      }
    },
    [authFetch, showToast, syncLiveNotifications]
  );

  const createWasteType = useCallback(
    async (payload: Omit<WasteType, 'id'>) => {
      try {
        const res = await authFetch('/api/waste-types', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.error || 'Gagal menambah jenis sampah.');
        }
        const created: WasteType = await res.json();
        setWasteTypes((prev) => [...prev, created]);
        showToast(`Jenis sampah "${created.name}" berhasil ditambahkan.`);
        return true;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Gagal menambah jenis sampah.', 'error');
        return false;
      }
    },
    [authFetch, showToast]
  );

  const updateWasteType = useCallback(
    async (id: number, payload: Omit<WasteType, 'id'>) => {
      try {
        const res = await authFetch(`/api/waste-types/${id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.error || 'Gagal memperbarui jenis sampah.');
        }
        const updated: WasteType = await res.json();
        setWasteTypes((prev) => prev.map((wt) => (wt.id === id ? updated : wt)));
        showToast(`Jenis sampah "${updated.name}" berhasil diperbarui.`);
        return true;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Gagal memperbarui jenis sampah.', 'error');
        return false;
      }
    },
    [authFetch, showToast]
  );

  const deleteWasteType = useCallback(
    async (id: number) => {
      try {
        const res = await authFetch(`/api/waste-types/${id}`, {
          method: 'DELETE',
        });
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.error || 'Gagal menghapus jenis sampah.');
        }
        setWasteTypes((prev) => prev.filter((wt) => wt.id !== id));
        showToast('Jenis sampah berhasil dihapus.');
        return true;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Gagal menghapus jenis sampah.', 'error');
        return false;
      }
    },
    [authFetch, showToast]
  );

  const updateWasteTypePrice = useCallback(
    async (id: number, price_per_kg: number) => {
      try {
        const res = await authFetch(`/api/waste-types/${id}/price`, {
          method: 'PATCH',
          body: JSON.stringify({ price_per_kg }),
        });
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.error || 'Gagal memperbarui harga sampah.');
        }
        const updated: WasteType = await res.json();
        setWasteTypes((prev) => prev.map((wt) => (wt.id === id ? updated : wt)));
        showToast(`Harga ${updated.name} diperbarui menjadi Rp ${updated.price_per_kg.toLocaleString('id-ID')}/kg.`);
        return true;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Gagal memperbarui harga sampah.', 'error');
        return false;
      }
    },
    [authFetch, showToast]
  );

  const createWithdrawal = useCallback(
    async (payload: {
      facility_id: number;
      amount_idr: number;
      method: 'TUNAI' | 'TRANSFER';
      account_info?: string;
      notes?: string;
    }) => {
      try {
        const res = await authFetch('/api/withdrawals', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.error || 'Gagal mengajukan penarikan saldo.');
        }
        const created: Withdrawal = await res.json();
        setWithdrawals((prev) => [created, ...prev]);
        await syncLiveNotifications();
        showToast(`Pengajuan penarikan ${created.withdrawal_code} sebesar Rp ${created.amount_idr.toLocaleString('id-ID')} terkirim.`);
        return true;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Gagal mengajukan penarikan saldo.', 'error');
        return false;
      }
    },
    [authFetch, showToast, syncLiveNotifications]
  );

  const updateWithdrawalStatus = useCallback(
    async (id: number, status: 'Disetujui' | 'Ditolak') => {
      try {
        const res = await authFetch(`/api/withdrawals/${id}/status`, {
          method: 'PATCH',
          body: JSON.stringify({ status }),
        });
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.error || 'Gagal memperbarui status penarikan.');
        }
        const updated: Withdrawal = await res.json();
        setWithdrawals((prev) => prev.map((w) => (w.id === id ? updated : w)));
        await syncLiveNotifications();
        showToast(`Penarikan ${updated.withdrawal_code} diubah menjadi ${updated.status}.`);
        return true;
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Gagal memperbarui status penarikan.', 'error');
        return false;
      }
    },
    [authFetch, showToast, syncLiveNotifications]
  );

  const toggleCitizenStatus = useCallback(
    async (userId: number, nextStatus: DriverStatus) => {
      try {
        const res = await authFetch(`/api/admin/users/${userId}/status`, {
          method: 'PATCH',
          body: JSON.stringify({ status: nextStatus }),
        });
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.error || 'Gagal memperbarui status akun warga.');
        }
        const updated: User = await res.json();
        setUsers((prev) => prev.map((u) => (u.id === userId ? updated : u)));
        showToast(
          `Akun ${updated.name} ${nextStatus === 'AKTIF' ? 'diaktifkan kembali' : 'dinonaktifkan'}.`
        );
        return true;
      } catch (err) {
        showToast(
          err instanceof Error ? err.message : 'Gagal memperbarui status akun warga.',
          'error'
        );
        return false;
      }
    },
    [authFetch, showToast]
  );

  const currentRole: UserRole = currentUser?.role || 'CITIZEN';

  return (
    <SimpahContext.Provider
      value={{
        loading,
        error,
        currentUser,
        currentRole,
        activeMenu,
        setActiveMenu,
        login,
        registerCitizen,
        loginWithGoogle,
        logout,
        users,
        drivers,
        wasteTypes,
        facilities,
        transportations,
        deposits,
        activeTrips,
        toast,
        showToast,
        notifications,
        markAllNotificationsRead,
        markNotificationRead,
        refreshData,
        updateActiveTrip,
        createTransportation,
        updateTransportation,
        deleteTransportation,
        createDriver,
        updateDriver,
        toggleDriverStatus,
        deleteDriver,
        createFacility,
        updateFacility,
        updateFacilityLoad,
        deleteFacility,
        createDeposit,
        updateDepositStatus,
        createWasteType,
        updateWasteType,
        deleteWasteType,
        updateWasteTypePrice,
        withdrawals,
        createWithdrawal,
        updateWithdrawalStatus,
        changePassword,
        auditLogs,
        fetchAuditLogs,
        passwordResetRequests,
        requestPasswordReset,
        adminResetUserPassword,
        resolvePasswordResetRequest,
        toggleCitizenStatus,
      }}
    >
      {children}
    </SimpahContext.Provider>
  );
};

export function useSimpah(): SimpahContextValue {
  const ctx = useContext(SimpahContext);
  if (!ctx) throw new Error('useSimpah must be used within SimpahProvider');
  return ctx;
}
