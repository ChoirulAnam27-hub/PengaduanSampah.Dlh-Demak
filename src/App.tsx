import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  LayoutDashboard,
  Truck,
  Factory,
  FileText,
  Clock,
  MapPin,
  Recycle,
  BookOpen,
  Bell,
  Menu,
  X,
  Leaf,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Wallet,
  LogOut,
  Banknote,
  History,
  KeyRound,
  Users,
  Eye,
  EyeOff,
} from 'lucide-react';
import { SimpahProvider, useSimpah } from './context/SimpahContext';
import { EcoLogoSVG } from './components/EcoIllustrations';
import { AuthScreen } from './components/AuthScreen';
import { AdminDashboard } from './components/AdminDashboard';
import { AdminTransports } from './components/AdminTransports';
import { AdminFacilities } from './components/AdminFacilities';
import { AdminCitizenDeposits } from './components/AdminCitizenDeposits';
import { AdminWastePrices } from './components/AdminWastePrices';
import { AdminAuditLogs } from './components/AdminAuditLogs';
import { AdminReports } from './components/AdminReports';
import { DriverWorkspace } from './components/DriverWorkspace';
import { CitizenPortal } from './components/CitizenPortal';

const ROLE_LABELS: Record<'ADMIN' | 'DRIVER' | 'CITIZEN', string> = {
  ADMIN: 'Admin DLH',
  DRIVER: 'Sopir Truk',
  CITIZEN: 'Warga',
};

const SimpahShell: React.FC = () => {
  const {
    loading,
    error,
    refreshData,
    currentUser,
    currentRole,
    activeMenu,
    setActiveMenu,
    logout,
    changePassword,
    transportations,
    deposits,
    withdrawals,
    passwordResetRequests,
    toast,
    notifications,
    markAllNotificationsRead,
    markNotificationRead,
  } = useSimpah();

  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement | null>(null);
  const mainScrollRef = useRef<HTMLElement | null>(null);
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [pwForm, setPwForm] = useState({ current: '', next: '', confirm: '' });
  const [pwShow, setPwShow] = useState({ current: false, next: false, confirm: false });
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwSaving, setPwSaving] = useState(false);

  useEffect(() => {
    if (!notifOpen && !showPasswordModal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setNotifOpen(false);
        setShowPasswordModal(false);
      }
    };
    const onPointerDown = (e: MouseEvent) => {
      if (notifOpen && notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onPointerDown);
    };
  }, [notifOpen, showPasswordModal]);

  const pendingCounts = useMemo(
    () => ({
      transports: transportations.filter((t) => t.status === 'Menunggu Validasi').length,
      deposits: deposits.filter((d) => d.status === 'Tercatat').length,
      withdrawals: withdrawals.filter((w) => w.status === 'Menunggu').length,
      driverResets: passwordResetRequests.filter(
        (r) => r.status === 'Menunggu' && r.user_role === 'DRIVER'
      ).length,
      passwordResets: passwordResetRequests.filter((r) => r.status === 'Menunggu').length,
    }),
    [transportations, deposits, withdrawals, passwordResetRequests]
  );

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError(null);
    if (pwForm.next.length < 6) {
      setPwError('Password baru minimal 6 karakter.');
      return;
    }
    if (pwForm.next !== pwForm.confirm) {
      setPwError('Konfirmasi password baru tidak cocok.');
      return;
    }
    setPwSaving(true);
    try {
      const res = await changePassword(pwForm.current, pwForm.next);
      if (!res.ok) {
        setPwError(res.error || 'Gagal mengganti password.');
      } else {
        setPwForm({ current: '', next: '', confirm: '' });
        setShowPasswordModal(false);
      }
    } finally {
      setPwSaving(false);
    }
  };

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const navigationItems = useMemo(() => {
    if (currentRole === 'ADMIN') {
      return [
        { id: 'dashboard', label: 'Dashboard Eksekutif', icon: LayoutDashboard, badge: 0 },
        {
          id: 'transports',
          label: 'Pengangkutan & Driver',
          icon: Truck,
          badge: pendingCounts.transports + pendingCounts.driverResets,
        },
        { id: 'facilities', label: 'Peta & Fasilitas 3R', icon: Factory, badge: 0 },
        { id: 'citizen-deposits', label: 'Setoran & Saldo Warga', icon: Wallet, badge: pendingCounts.deposits },
        {
          id: 'citizen-resets',
          label: 'Manajemen Akun',
          icon: Users,
          badge: pendingCounts.passwordResets,
        },
        { id: 'waste-prices', label: 'Harga & Jenis Sampah', icon: Banknote, badge: 0 },
        { id: 'reports', label: 'Rekapitulasi & Laporan', icon: FileText, badge: 0 },
        { id: 'audit-logs', label: 'Log Aktivitas', icon: History, badge: 0 },
      ];
    }
    if (currentRole === 'DRIVER') {
      return [
        { id: 'driver-ops', label: 'Tugas & Timbangan Muatan', icon: Truck, badge: 0 },
        { id: 'driver-history', label: 'Riwayat Ritase Pribadi', icon: Clock, badge: 0 },
      ];
    }
    return [
      { id: 'public-map', label: 'Direktori & Peta 3R', icon: MapPin, badge: 0 },
      { id: 'public-deposit', label: 'Setor Sampah Daur Ulang', icon: Recycle, badge: 0 },
      { id: 'public-withdraw', label: 'Tabungan & Penarikan Saldo', icon: Wallet, badge: 0 },
      { id: 'public-edu', label: 'Edukasi Pemilahan 3R', icon: BookOpen, badge: 0 },
    ];
  }, [currentRole, pendingCounts]);

  const isMobileAppRole = currentRole === 'DRIVER' || currentRole === 'CITIZEN';

  const mobileNavItems = useMemo(() => {
    if (currentRole === 'DRIVER') {
      return [
        { id: 'driver-ops', shortLabel: 'Tugas', icon: Truck },
        { id: 'driver-history', shortLabel: 'Riwayat', icon: Clock },
      ];
    }
    if (currentRole === 'CITIZEN') {
      return [
        { id: 'public-map', shortLabel: 'Peta 3R', icon: MapPin },
        { id: 'public-deposit', shortLabel: 'Setor', icon: Recycle },
        { id: 'public-withdraw', shortLabel: 'Tabungan', icon: Wallet },
        { id: 'public-edu', shortLabel: 'Edukasi', icon: BookOpen },
      ];
    }
    return [];
  }, [currentRole]);

  const currentPageTitle =
    activeMenu === 'citizen-withdrawals'
      ? 'Permintaan Penarikan'
      : navigationItems.find((n) => n.id === activeMenu)?.label || 'SIMPAH Kabupaten Demak';

  if (!loading && !currentUser) {
    return (
      <>
        {toast && (
          <div
            className={`fixed bottom-6 right-6 z-50 px-5 py-3.5 rounded-2xl shadow-xl border flex items-center space-x-3 text-sm font-semibold transition-all ${
              toast.type === 'error'
                ? 'bg-red-900 text-white border-red-700'
                : 'bg-[#064E3B] text-white border-emerald-700'
            }`}
          >
            <span>{toast.message}</span>
          </div>
        )}
        <AuthScreen />
      </>
    );
  }

  return (
    <div
      className={`${
        isMobileAppRole
          ? 'h-dvh overflow-hidden lg:h-auto lg:min-h-screen lg:overflow-x-clip'
          : 'min-h-screen overflow-x-clip'
      } w-full bg-[#FAFAF9] text-[#1E293B] flex flex-col lg:flex-row antialiased selection:bg-emerald-200 selection:text-emerald-950`}
    >
      {/* TOAST FEEDBACK */}
      {toast && (
        <div
          className={`fixed ${
            isMobileAppRole ? 'bottom-20 lg:bottom-6' : 'bottom-6'
          } right-4 left-4 sm:left-auto sm:right-6 z-[1100] px-5 py-3.5 rounded-2xl shadow-xl border flex items-center space-x-3 text-sm font-semibold transition-all ${
            toast.type === 'error'
              ? 'bg-red-900 text-white border-red-700'
              : 'bg-[#064E3B] text-white border-emerald-700'
          }`}
        >
          <div className="w-6 h-6 rounded-full bg-[#10B981]/20 flex items-center justify-center shrink-0">
            {toast.type === 'error' ? (
              <AlertCircle className="w-4 h-4 text-red-300" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-[#34D399]" />
            )}
          </div>
          <span>{toast.message}</span>
        </div>
      )}

      {/* MOBILE BACKDROP */}
      {mobileSidebarOpen && (
        <div
          className="fixed inset-0 bg-stone-900/50 backdrop-blur-xs z-[900] lg:hidden"
          onClick={() => setMobileSidebarOpen(false)}
        />
      )}

      {/* LEFT SIDEBAR */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-[1000] lg:z-auto w-72 bg-[#064E3B] text-emerald-50 flex flex-col transition-transform duration-300 ease-in-out shadow-xl lg:shadow-none ${
          mobileSidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="p-6 border-b border-emerald-800/80 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <EcoLogoSVG />
            <div>
              <div className="flex items-center space-x-1.5">
                <span className="text-xl font-extrabold tracking-tight text-white">SIMPAH</span>
                <span className="text-[10px] font-bold bg-emerald-500/20 text-emerald-300 px-1.5 py-0.5 rounded-md border border-emerald-400/20">
                  DEMAK
                </span>
              </div>
              <span className="text-[11px] font-medium text-emerald-200/80 block mt-0.5">
                Dinas Lingkungan Hidup
              </span>
            </div>
          </div>
          <button
            onClick={() => setMobileSidebarOpen(false)}
            className="lg:hidden p-1.5 rounded-xl hover:bg-emerald-800 text-emerald-200 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* ACTIVE ROLE BADGE */}
        <div className="px-4 pt-5 pb-2">
          <div className="bg-emerald-950/60 border border-emerald-700/50 rounded-2xl p-4">
            <div className="flex items-center justify-between text-[10px] font-bold text-emerald-300 uppercase tracking-wider mb-1.5">
              <span className="flex items-center">
                <Leaf className="w-3 h-3 mr-1 text-[#10B981]" /> Ruang Kerja Aktif
              </span>
              <span className="w-2 h-2 rounded-full bg-[#10B981] animate-pulse" />
            </div>
            <p className="text-sm font-bold text-white truncate">
              {currentUser?.name || 'Pengguna'}
            </p>
            <p className="text-xs text-emerald-200/75 mt-0.5 truncate">
              {currentRole === 'ADMIN' && 'Admin Utama DLH Demak'}
              {currentRole === 'DRIVER' && 'Driver Armada Truk'}
              {currentRole === 'CITIZEN' && 'Warga & Mitra Pengepul 3R'}
            </p>
          </div>
        </div>

        {/* NAVIGATION */}
        <nav className="flex-1 px-4 py-4 space-y-1.5 overflow-y-auto">
          <div className="px-3 pb-2 text-[10px] font-bold uppercase tracking-widest text-emerald-300/70">
            Navigasi Modul
          </div>
          {navigationItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeMenu === item.id;
            return (
              <React.Fragment key={item.id}>
                <button
                  onClick={() => {
                    setActiveMenu(item.id);
                    setMobileSidebarOpen(false);
                  }}
                  className={`w-full flex items-center justify-between gap-2 px-4 py-3 rounded-2xl text-xs font-bold transition-all cursor-pointer ${
                    isActive
                      ? 'bg-[#D97706] text-white shadow-lg shadow-amber-950/30'
                      : 'text-emerald-100/85 hover:bg-emerald-800/70 hover:text-white'
                  }`}
                >
                  <span className="flex items-center space-x-3 min-w-0">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.badge > 0 && (
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold shrink-0 ${
                        isActive ? 'bg-white text-[#D97706]' : 'bg-[#D97706] text-white'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
                {currentRole === 'ADMIN' && item.id === 'citizen-deposits' && (
                  <button
                    onClick={() => {
                      setActiveMenu('citizen-withdrawals');
                      setMobileSidebarOpen(false);
                    }}
                    className={`w-[calc(100%-1.25rem)] ml-5 flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl text-[11px] font-bold transition-all cursor-pointer ${
                      activeMenu === 'citizen-withdrawals'
                        ? 'bg-[#D97706] text-white shadow-md shadow-amber-950/30'
                        : 'text-emerald-100/75 hover:bg-emerald-800/60 hover:text-white'
                    }`}
                  >
                    <span className="flex items-center space-x-2.5 min-w-0">
                      <span className="w-1.5 h-1.5 rounded-full bg-current shrink-0" />
                      <span className="truncate">Permintaan Penarikan</span>
                    </span>
                    {pendingCounts.withdrawals > 0 && (
                      <span
                        className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold shrink-0 ${
                          activeMenu === 'citizen-withdrawals'
                            ? 'bg-white text-[#D97706]'
                            : 'bg-rose-500 text-white'
                        }`}
                      >
                        {pendingCounts.withdrawals}
                      </span>
                    )}
                  </button>
                )}
              </React.Fragment>
            );
          })}
        </nav>

        {/* CAMPAIGN CARD */}
        <div className="p-4 m-4 rounded-2xl bg-gradient-to-br from-emerald-800/80 to-emerald-950 border border-emerald-700/50 text-xs space-y-2">
          <div className="flex items-center space-x-2 text-amber-300 font-bold">
            <Sparkles className="w-4 h-4" />
            <span>Demak Hijau Lestari</span>
          </div>
          <p className="text-[11px] text-emerald-100/80 leading-relaxed">
            Pilah sampah dari sumbernya untuk mengurangi beban timbunan TPA Candisari Mranggen.
          </p>
        </div>
      </aside>

      {/* MAIN SHELL */}
      <div
        className={`flex-1 flex flex-col min-w-0 ${
          isMobileAppRole ? 'min-h-0 h-full lg:h-auto' : ''
        }`}
      >
        {/* TOP HEADER */}
        <header
          className={`bg-white/95 backdrop-blur-md border-b border-stone-200/80 z-[700] px-3.5 sm:px-8 py-2.5 sm:py-3.5 shrink-0 ${
            isMobileAppRole ? 'lg:sticky lg:top-0' : 'sticky top-0'
          }`}
        >
          <div className="max-w-7xl mx-auto flex items-center justify-between gap-2.5 sm:gap-4">
            <div className="flex items-center space-x-2.5 sm:space-x-3 min-w-0">
              <button
                onClick={() => setMobileSidebarOpen(true)}
                className="lg:hidden p-2 rounded-xl border border-stone-200 text-stone-600 hover:bg-stone-100 shrink-0 cursor-pointer"
                aria-label="Buka Menu"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <div className="flex items-center space-x-1.5 text-[10px] sm:text-[11px] font-semibold text-stone-500 truncate">
                  <span className="text-[#10B981] font-bold">DLH Kab. Demak</span>
                  <span className="hidden sm:inline">/</span>
                  <span className="hidden sm:inline">Sistem Informasi Persampahan</span>
                </div>
                <h1 className="text-sm sm:text-xl font-extrabold text-[#1E293B] tracking-tight truncate">
                  {currentPageTitle}
                </h1>
              </div>
            </div>

            <div className="flex items-center space-x-2 sm:space-x-3 shrink-0">
              {/* NOTIFICATION BELL */}
              <div ref={notifRef} className="relative">
                <button
                  onClick={() => setNotifOpen((o) => !o)}
                  className="p-2.5 rounded-2xl bg-stone-100 hover:bg-stone-200/70 border border-stone-200 text-stone-700 relative cursor-pointer"
                  aria-label="Notifikasi"
                >
                  <Bell className="w-4 h-4" />
                  {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#D97706] text-white text-[10px] font-extrabold flex items-center justify-center">
                      {unreadCount}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <div className="fixed sm:absolute right-3.5 sm:right-0 left-3.5 sm:left-auto top-14 sm:top-auto sm:mt-2 sm:w-80 bg-white rounded-2xl shadow-xl border border-stone-200 p-4 z-[950] space-y-3">
                    <div className="flex items-center justify-between border-b border-stone-100 pb-2">
                      <span className="text-xs font-extrabold text-[#1E293B]">Notifikasi Sistem</span>
                      <button
                        onClick={markAllNotificationsRead}
                        className="text-[11px] font-bold text-[#10B981] hover:underline cursor-pointer"
                      >
                        Tandai sudah dibaca
                      </button>
                    </div>
                    <div className="space-y-2 max-h-60 overflow-y-auto">
                      {notifications.length === 0 ? (
                        <p className="text-xs text-stone-400 py-6 text-center">
                          Belum ada notifikasi baru.
                        </p>
                      ) : (
                        notifications.map((n) => (
                          <button
                            key={n.id}
                            type="button"
                            onClick={() => {
                              markNotificationRead(n.id);
                              if (n.targetMenu) {
                                setActiveMenu(n.targetMenu);
                                setNotifOpen(false);
                              }
                            }}
                            className={`w-full text-left p-2.5 rounded-xl text-xs border transition-colors cursor-pointer ${
                              n.read
                                ? 'bg-[#FAFAF9] border-stone-100 text-stone-500'
                                : n.level === 'danger'
                                ? 'bg-red-50/80 border-red-200 text-red-950 font-semibold'
                                : n.level === 'warning'
                                ? 'bg-amber-50/80 border-amber-200 text-amber-950 font-semibold'
                                : 'bg-emerald-50/70 border-emerald-200 text-[#1E293B] font-semibold'
                            }`}
                          >
                            <p>{n.title}</p>
                            <span className="text-[10px] text-stone-400 block mt-1">{n.time}</span>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* LOGGED IN USER & LOGOUT */}
              <div className="flex items-center space-x-2.5 bg-stone-100 pl-3 pr-1.5 py-1.5 rounded-2xl border border-stone-200/90">
                <div className="w-7 h-7 rounded-xl bg-[#064E3B] text-white text-[11px] font-extrabold flex items-center justify-center">
                  {currentUser?.avatar || 'US'}
                </div>
                <div className="hidden sm:block text-left pr-1">
                  <p className="text-xs font-extrabold text-[#1E293B] leading-tight">
                    {currentUser?.name}
                  </p>
                  <p className="text-[10px] font-semibold text-[#10B981] leading-tight">
                    {ROLE_LABELS[currentRole]}
                  </p>
                </div>
                {currentRole !== 'ADMIN' && currentUser?.auth_provider !== 'GOOGLE' && (
                  <button
                    type="button"
                    onClick={() => {
                      setPwError(null);
                      setShowPasswordModal(true);
                    }}
                    title="Ganti Password"
                    aria-label="Ganti password akun"
                    className="p-1.5 rounded-xl bg-white hover:bg-emerald-50 text-stone-600 hover:text-[#064E3B] border border-stone-200 transition-colors cursor-pointer"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  onClick={logout}
                  className="px-3 py-1.5 rounded-xl bg-white hover:bg-red-50 text-stone-700 hover:text-red-700 border border-stone-200 text-xs font-bold flex items-center space-x-1.5 transition-colors cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Keluar</span>
                </button>
              </div>
            </div>
          </div>
        </header>

        {/* WORKSPACE BODY */}
        <main
          ref={mainScrollRef}
          className={`flex-1 p-3.5 sm:p-8 max-w-7xl w-full mx-auto overflow-x-hidden ${
            isMobileAppRole
              ? 'min-h-0 overflow-y-auto overscroll-y-contain pb-6 lg:overflow-visible lg:pb-8'
              : ''
          }`}
        >
          {loading ? (
            <div className="h-72 flex flex-col items-center justify-center space-y-3 text-stone-500">
              <RefreshCw className="w-7 h-7 animate-spin text-[#10B981]" />
              <p className="text-xs font-semibold">Memuat data SIMPAH DLH Kabupaten Demak...</p>
            </div>
          ) : error ? (
            <div className="bg-white rounded-2xl p-8 border border-red-200 text-center space-y-3 max-w-md mx-auto mt-10">
              <AlertCircle className="w-8 h-8 text-red-600 mx-auto" />
              <h3 className="text-sm font-extrabold text-[#1E293B]">Koneksi Database Gagal</h3>
              <p className="text-xs text-stone-500">{error}</p>
              <button
                onClick={refreshData}
                className="px-4 py-2 bg-[#064E3B] text-white text-xs font-bold rounded-xl cursor-pointer"
              >
                Coba Hubungkan Ulang
              </button>
            </div>
          ) : (
            <>
              {currentRole === 'ADMIN' && activeMenu === 'dashboard' && <AdminDashboard />}
              {currentRole === 'ADMIN' && activeMenu === 'transports' && <AdminTransports />}
              {currentRole === 'ADMIN' && activeMenu === 'facilities' && <AdminFacilities />}
              {currentRole === 'ADMIN' && activeMenu === 'citizen-deposits' && (
                <AdminCitizenDeposits initialTab="deposits" />
              )}
              {currentRole === 'ADMIN' && activeMenu === 'citizen-withdrawals' && (
                <AdminCitizenDeposits initialTab="withdrawals" />
              )}
              {currentRole === 'ADMIN' && activeMenu === 'citizen-resets' && (
                <AdminCitizenDeposits initialTab="resets" />
              )}
              {currentRole === 'ADMIN' && activeMenu === 'waste-prices' && <AdminWastePrices />}
              {currentRole === 'ADMIN' && activeMenu === 'audit-logs' && <AdminAuditLogs />}
              {currentRole === 'ADMIN' && activeMenu === 'reports' && <AdminReports />}
              {currentRole === 'DRIVER' && <DriverWorkspace />}
              {currentRole === 'CITIZEN' && <CitizenPortal />}
            </>
          )}
        </main>

        {/* MOBILE BOTTOM NAVIGATION (DRIVER & CITIZEN) - PINNED IN FLEX COLUMN */}
        {isMobileAppRole && mobileNavItems.length > 0 && (
          <nav
            aria-label="Navigasi Mobile"
            className="lg:hidden shrink-0 z-[800] bg-white/95 backdrop-blur-md border-t border-stone-200/90 px-2 py-1.5 shadow-[0_-6px_24px_rgba(15,23,42,0.08)]"
          >
            <div
              className={`grid gap-1 max-w-lg mx-auto ${
                mobileNavItems.length === 2 ? 'grid-cols-2' : 'grid-cols-4'
              }`}
            >
              {mobileNavItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeMenu === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveMenu(item.id);
                      mainScrollRef.current?.scrollTo({ top: 0, behavior: 'smooth' });
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className={`flex flex-col items-center justify-center py-2 px-1 rounded-2xl transition-all active:scale-95 cursor-pointer ${
                      isActive
                        ? 'bg-[#064E3B] text-white shadow-sm'
                        : 'text-stone-500 hover:bg-stone-100 hover:text-stone-800'
                    }`}
                  >
                    <Icon className={`w-4 h-4 mb-0.5 ${isActive ? 'text-[#34D399]' : ''}`} />
                    <span className="text-[11px] font-bold leading-tight truncate max-w-full">
                      {item.shortLabel}
                    </span>
                  </button>
                );
              })}
            </div>
          </nav>
        )}
      </div>

      {/* MODAL GANTI PASSWORD */}
      {(showPasswordModal || currentUser?.must_change_password) && currentRole !== 'ADMIN' && (
        <div
          onClick={() => {
            if (!currentUser?.must_change_password) setShowPasswordModal(false);
          }}
          className="fixed inset-0 bg-stone-900/60 backdrop-blur-xs z-[1050] flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl space-y-4 border border-stone-200"
          >
            <div className="flex items-center justify-between border-b border-stone-100 pb-3">
              <div>
                <h3 className="text-base font-extrabold text-[#1E293B]">
                  {currentUser?.must_change_password ? 'Wajib Buat Password Baru' : 'Ganti Password Akun'}
                </h3>
                <p className="text-[11px] text-stone-500">{currentUser?.email}</p>
              </div>
              {!currentUser?.must_change_password && (
                <button
                  type="button"
                  onClick={() => setShowPasswordModal(false)}
                  aria-label="Tutup modal ganti password"
                  className="p-1.5 rounded-xl text-stone-400 hover:bg-stone-100 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              )}
            </div>
            {currentUser?.must_change_password && (
              <div className="bg-amber-50 border border-amber-200 text-amber-900 text-xs rounded-xl p-3">
                Anda masuk menggunakan token sementara. Masukkan token sementara pada kolom password saat ini, lalu buat password baru Anda sendiri.
              </div>
            )}

            {pwError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-semibold">
                {pwError}
              </div>
            )}

            <form onSubmit={handlePasswordSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-stone-700 mb-1">Password Saat Ini</label>
                <div className="relative">
                  <input
                    type={pwShow.current ? 'text' : 'password'}
                    autoFocus
                    required
                    value={pwForm.current}
                    onChange={(e) => setPwForm({ ...pwForm, current: e.target.value })}
                    className="w-full bg-[#FAFAF9] border border-stone-200 rounded-xl p-2.5 pr-9 font-semibold"
                  />
                  <button
                    type="button"
                    aria-label={pwShow.current ? 'Sembunyikan password saat ini' : 'Tampilkan password saat ini'}
                    onClick={() => setPwShow((p) => ({ ...p, current: !p.current }))}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 cursor-pointer"
                  >
                    {pwShow.current ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <div>
                <label className="block font-bold text-stone-700 mb-1">Password Baru (min 6 karakter)</label>
                <div className="relative">
                  <input
                    type={pwShow.next ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={pwForm.next}
                    onChange={(e) => setPwForm({ ...pwForm, next: e.target.value })}
                    className="w-full bg-[#FAFAF9] border border-stone-200 rounded-xl p-2.5 pr-9 font-semibold"
                  />
                  <button
                    type="button"
                    aria-label={pwShow.next ? 'Sembunyikan password baru' : 'Tampilkan password baru'}
                    onClick={() => setPwShow((p) => ({ ...p, next: !p.next }))}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 cursor-pointer"
                  >
                    {pwShow.next ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <div>
                <label className="block font-bold text-stone-700 mb-1">Konfirmasi Password Baru</label>
                <div className="relative">
                  <input
                    type={pwShow.confirm ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={pwForm.confirm}
                    onChange={(e) => setPwForm({ ...pwForm, confirm: e.target.value })}
                    className="w-full bg-[#FAFAF9] border border-stone-200 rounded-xl p-2.5 pr-9 font-semibold"
                  />
                  <button
                    type="button"
                    aria-label={pwShow.confirm ? 'Sembunyikan konfirmasi password' : 'Tampilkan konfirmasi password'}
                    onClick={() => setPwShow((p) => ({ ...p, confirm: !p.confirm }))}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 cursor-pointer"
                  >
                    {pwShow.confirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
              <div className="flex justify-end space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowPasswordModal(false)}
                  className="px-4 py-2 rounded-xl border border-stone-200 font-bold text-stone-600 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={pwSaving}
                  className="px-5 py-2 rounded-xl bg-[#064E3B] hover:bg-emerald-950 text-white font-bold cursor-pointer disabled:opacity-60"
                >
                  {pwSaving ? 'Menyimpan...' : 'Simpan Password'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default function App() {
  return (
    <SimpahProvider>
      <SimpahShell />
    </SimpahProvider>
  );
}
