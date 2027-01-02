import React, { useEffect, useState } from 'react';
import { Lock, Mail, User, LogIn, UserPlus, Leaf, AlertCircle, KeyRound, CheckCircle2, X, ShieldAlert, Copy, Check, Eye, EyeOff } from 'lucide-react';
import { useSimpah } from '../context/SimpahContext';
import { EcoLogoSVG, GarbageTruckIllustration, EcoHeroPatternSVG } from './EcoIllustrations';

interface GoogleTokenResponse {
  access_token?: string;
  error?: string;
}

interface GoogleOAuth2Client {
  requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            callback: (response: GoogleTokenResponse) => void;
          }) => GoogleOAuth2Client;
        };
      };
    };
  }
}

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || '';

export const AuthScreen: React.FC = () => {
  const { login, registerCitizen, loginWithGoogle, requestPasswordReset } = useSimpah();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  // Forgot password modal (Driver & Citizen only)
  const [showForgotModal, setShowForgotModal] = useState(false);

  useEffect(() => {
    if (!showForgotModal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowForgotModal(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showForgotModal]);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotNotes, setForgotNotes] = useState('');
  const [forgotSubmitting, setForgotSubmitting] = useState(false);
  const [forgotError, setForgotError] = useState<string | null>(null);
  const [forgotSuccess, setForgotSuccess] = useState<string | null>(null);
  const [copiedForgotMsg, setCopiedForgotMsg] = useState(false);

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotError(null);
    setForgotSuccess(null);
    setForgotSubmitting(true);
    try {
      const res = await requestPasswordReset(forgotEmail, forgotNotes);
      if (!res.ok) {
        setForgotError(res.error || 'Gagal mengirim permintaan reset password.');
      } else {
        setForgotSuccess(
          res.message ||
            'Permintaan reset password terkirim ke Admin DLH. Silakan hubungi Admin untuk mendapatkan password baru.'
        );
        setForgotNotes('');
      }
    } finally {
      setForgotSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setSubmitting(true);

    try {
      if (mode === 'login') {
        const res = await login(email, password);
        if (!res.ok) setLocalError(res.error || 'Gagal login.');
      } else {
        const res = await registerCitizen(name, email, password);
        if (!res.ok) setLocalError(res.error || 'Gagal mendaftar.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = () => {
    setLocalError(null);

    if (!GOOGLE_CLIENT_ID) {
      setLocalError(
        'Google Client ID (VITE_GOOGLE_CLIENT_ID) belum diisi di file .env. Isi Client ID dari Google Cloud Console agar popup Login Google aktif.'
      );
      return;
    }

    const oauth2 = window.google?.accounts?.oauth2;
    if (!oauth2) {
      setLocalError('Layanan Google Sign-In sedang dimuat atau terblokir. Coba muat ulang halaman.');
      return;
    }

    const client = oauth2.initTokenClient({
      client_id: GOOGLE_CLIENT_ID,
      scope: 'openid email profile',
      callback: async (response: GoogleTokenResponse) => {
        if (response.error || !response.access_token) {
          setLocalError('Autentikasi Google dibatalkan atau gagal.');
          return;
        }
        setSubmitting(true);
        try {
          const res = await loginWithGoogle(response.access_token);
          if (!res.ok) setLocalError(res.error || 'Gagal masuk dengan Google.');
        } finally {
          setSubmitting(false);
        }
      },
    });

    client.requestAccessToken({ prompt: 'select_account' });
  };

  return (
    <div className="min-h-screen bg-[#FAFAF9] flex flex-col lg:flex-row">
      {/* LEFT HERO PANEL */}
      <div className="lg:w-1/2 bg-gradient-to-br from-[#064E3B] via-[#065F46] to-[#047857] text-white p-8 sm:p-12 flex flex-col justify-between relative overflow-hidden">
        <EcoHeroPatternSVG />

        <div className="relative z-10 flex items-center space-x-3">
          <EcoLogoSVG className="w-11 h-11" />
          <div>
            <div className="flex items-center space-x-2">
              <span className="text-2xl font-extrabold tracking-tight">SIMPAH</span>
              <span className="text-[11px] font-bold bg-emerald-500/20 text-emerald-200 px-2 py-0.5 rounded-md border border-emerald-400/25">
                KAB. DEMAK
              </span>
            </div>
            <p className="text-xs text-emerald-200/85">Dinas Lingkungan Hidup Kabupaten Demak</p>
          </div>
        </div>

        <div className="relative z-10 my-10 space-y-6 max-w-lg">
          <div className="inline-flex items-center space-x-2 bg-emerald-950/50 border border-emerald-400/25 px-3 py-1 rounded-full text-xs font-semibold text-emerald-200">
            <Leaf className="w-3.5 h-3.5 text-[#34D399]" />
            <span>Sistem Informasi Manajemen Pengelolaan Sampah</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-extrabold leading-tight">
            Kelola Kebersihan &amp; Bank Sampah Demak Lebih Terpadu
          </h1>
          <p className="text-sm text-emerald-100/90 leading-relaxed">
            Satu portal terintegrasi untuk Admin DLH, Driver Armada Truk, dan Warga/Pengepul Bank
            Sampah di seluruh Kabupaten Demak.
          </p>
          <div className="bg-emerald-950/35 border border-emerald-400/20 rounded-3xl p-4 inline-block">
            <GarbageTruckIllustration className="w-60 h-32" />
          </div>
        </div>

        <p className="relative z-10 text-xs text-emerald-200/75">
          © 2026 Dinas Lingkungan Hidup Kabupaten Demak
        </p>
      </div>

      {/* RIGHT AUTH FORM PANEL */}
      <div className="lg:w-1/2 flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md bg-white rounded-3xl p-7 sm:p-8 border border-stone-200/90 shadow-lg space-y-6">
          {/* TABS */}
          <div className="grid grid-cols-2 bg-stone-100 p-1.5 rounded-2xl border border-stone-200">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setLocalError(null);
              }}
              className={`py-2.5 rounded-xl text-xs font-bold flex items-center justify-center space-x-1.5 transition-all cursor-pointer ${
                mode === 'login' ? 'bg-[#064E3B] text-white shadow-xs' : 'text-stone-600'
              }`}
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>Masuk Akun</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setLocalError(null);
              }}
              className={`py-2.5 rounded-xl text-xs font-bold flex items-center justify-center space-x-1.5 transition-all cursor-pointer ${
                mode === 'register' ? 'bg-[#D97706] text-white shadow-xs' : 'text-stone-600'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>Daftar Warga</span>
            </button>
          </div>

          <div>
            <h2 className="text-xl font-extrabold text-[#1E293B]">
              {mode === 'login' ? 'Masuk ke SIMPAH' : 'Pendaftaran Akun Warga / Pengepul'}
            </h2>
            <p className="text-xs text-stone-500 mt-1">
              {mode === 'login'
                ? 'Gunakan akun Admin DLH, Driver Armada, atau Warga terdaftar.'
                : 'Daftar gratis untuk menyetor sampah daur ulang & memantau saldo tabungan.'}
            </p>
          </div>

          {localError && (
            <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-xs font-semibold flex items-start space-x-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
              <span>{localError}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4 text-xs">
            {mode === 'register' && (
              <div>
                <label className="block font-bold text-stone-700 mb-1.5">Nama Lengkap</label>
                <div className="relative">
                  <User className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Contoh: Ahmad Fauzan"
                    className="w-full pl-10 pr-4 py-3 bg-[#FAFAF9] border border-stone-200 rounded-xl font-semibold focus:outline-none focus:border-[#10B981]"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block font-bold text-stone-700 mb-1.5">Email</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="nama@email.com"
                  className="w-full pl-10 pr-4 py-3 bg-[#FAFAF9] border border-stone-200 rounded-xl font-semibold focus:outline-none focus:border-[#10B981]"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block font-bold text-stone-700">Password</label>
                {mode === 'login' && (
                  <button
                    type="button"
                    onClick={() => {
                      setForgotEmail(email);
                      setForgotError(null);
                      setForgotSuccess(null);
                      setShowForgotModal(true);
                    }}
                    className="text-[11px] font-bold text-[#064E3B] hover:text-[#10B981] hover:underline cursor-pointer"
                  >
                    Lupa Password?
                  </button>
                )}
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimal 6 karakter"
                  className="w-full pl-10 pr-10 py-3 bg-[#FAFAF9] border border-stone-200 rounded-xl font-semibold focus:outline-none focus:border-[#10B981]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-stone-400 hover:text-stone-700 cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className={`w-full py-3.5 rounded-2xl text-white font-extrabold text-sm shadow-md transition-colors cursor-pointer disabled:opacity-60 ${
                mode === 'login'
                  ? 'bg-[#064E3B] hover:bg-emerald-950'
                  : 'bg-[#D97706] hover:bg-amber-600'
              }`}
            >
              {submitting
                ? 'Memproses...'
                : mode === 'login'
                ? 'Masuk ke Aplikasi'
                : 'Daftar dengan Email'}
            </button>
          </form>

          {/* GOOGLE SIGN-IN FOR CITIZENS */}
          <div className="space-y-3">
            <div className="relative flex items-center justify-center">
              <div className="border-t border-stone-200 w-full" />
              <span className="bg-white px-3 text-[11px] font-bold text-stone-400 uppercase shrink-0">
                Atau untuk Warga
              </span>
              <div className="border-t border-stone-200 w-full" />
            </div>

            <button
              type="button"
              onClick={handleGoogleSignIn}
              disabled={submitting}
              className="w-full py-3 px-4 rounded-2xl border border-stone-300 bg-white hover:bg-stone-50 text-[#1E293B] font-bold text-xs flex items-center justify-center space-x-2.5 shadow-2xs transition-colors cursor-pointer disabled:opacity-60"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                />
              </svg>
              <span>Daftar / Masuk dengan Akun Google</span>
            </button>
          </div>
        </div>
      </div>

      {/* MODAL LUPA PASSWORD (SOPIR & WARGA) */}
      {showForgotModal && (
        <div
          onClick={() => setShowForgotModal(false)}
          className="fixed inset-0 bg-stone-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-4 border border-stone-200"
          >
            <div className="flex items-center justify-between border-b border-stone-100 pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-50 text-[#064E3B] flex items-center justify-center shrink-0">
                  <KeyRound className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-[#1E293B]">
                    Bantuan Lupa Password
                  </h3>
                  <p className="text-[11px] text-stone-500">
                    Khusus akun Sopir Armada &amp; Warga / Pengepul
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowForgotModal(false)}
                aria-label="Tutup bantuan lupa password"
                className="p-1.5 rounded-xl text-stone-400 hover:bg-stone-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3.5 rounded-2xl bg-amber-50/80 border border-amber-200 text-[11px] text-amber-950 space-y-1 leading-relaxed">
              <p className="font-extrabold flex items-center gap-1.5">
                <ShieldAlert className="w-3.5 h-3.5 text-[#D97706] shrink-0" />
                Alur Reset Password Aman (Tanpa OTP Email):
              </p>
              <p>
                1. Ajukan permintaan reset di bawah ini atau hubungi langsung <b>Admin DLH Kab. Demak</b>.
              </p>
              <p>
                2. Jika sebelumnya mendaftar lewat <b>Google</b>, tidak perlu password—cukup klik tombol{' '}
                <b>Daftar / Masuk dengan Akun Google</b>.
              </p>
              <p className="text-amber-800 font-semibold">
                * Akun Admin DLH tidak dapat direset melalui formulir ini.
              </p>
            </div>

            {forgotError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-semibold flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                <span>{forgotError}</span>
              </div>
            )}

            {forgotSuccess && (
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold space-y-2">
                <div className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#10B981]" />
                  <span>{forgotSuccess}</span>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    const text = `Halo Admin DLH Kab. Demak, saya sudah mengajukan reset password SIMPAH untuk akun ${forgotEmail}. Mohon bantuannya untuk penyetelan password sementara.`;
                    try {
                      await navigator.clipboard.writeText(text);
                      setCopiedForgotMsg(true);
                      setTimeout(() => setCopiedForgotMsg(false), 2500);
                    } catch {
                      // ignore clipboard error
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-emerald-300 text-[#064E3B] hover:bg-emerald-100/60 text-[11px] font-bold cursor-pointer"
                >
                  {copiedForgotMsg ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>
                    {copiedForgotMsg ? 'Pesan disalin! Kirim ke Admin DLH' : 'Salin Pesan Konfirmasi ke Admin'}
                  </span>
                </button>
              </div>
            )}

            <form onSubmit={handleForgotSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-stone-700 mb-1">
                  Email Terdaftar (Sopir / Warga)
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    autoFocus
                    required
                    value={forgotEmail}
                    onChange={(e) => setForgotEmail(e.target.value)}
                    placeholder="nama@email.com"
                    className="w-full pl-10 pr-4 py-2.5 bg-[#FAFAF9] border border-stone-200 rounded-xl font-semibold focus:outline-none focus:border-[#10B981]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-stone-700 mb-1">
                  Keterangan / No. HP Verifikasi (Opsional)
                </label>
                <input
                  type="text"
                  value={forgotNotes}
                  onChange={(e) => setForgotNotes(e.target.value)}
                  placeholder="Contoh: 0812xxxx / Armada H 8129 FB"
                  className="w-full px-3.5 py-2.5 bg-[#FAFAF9] border border-stone-200 rounded-xl font-medium focus:outline-none focus:border-[#10B981]"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowForgotModal(false)}
                  className="px-4 py-2.5 rounded-xl border border-stone-200 font-bold text-stone-600 cursor-pointer"
                >
                  Tutup
                </button>
                <button
                  type="submit"
                  disabled={forgotSubmitting}
                  className="px-4 py-2.5 rounded-xl bg-[#064E3B] hover:bg-emerald-950 text-white font-bold cursor-pointer disabled:opacity-60"
                >
                  {forgotSubmitting ? 'Mengirim...' : 'Kirim Permintaan ke Admin'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
