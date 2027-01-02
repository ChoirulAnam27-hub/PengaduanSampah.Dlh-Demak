import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  Filter,
  Wallet,
  Users,
  CheckCircle2,
  Scale,
  Download,
  XCircle,
  KeyRound,
  X,
  Copy,
  Check,
  Wand2,
  AlertTriangle,
  Power,
  Image as ImageIcon,
} from 'lucide-react';
import { useSimpah } from '../context/SimpahContext';

type ConfirmActionState = {
  title: string;
  description: string;
  confirmLabel: string;
  tone: 'emerald' | 'rose';
  onConfirm: () => Promise<void>;
};


export const AdminCitizenDeposits: React.FC<{ initialTab?: 'deposits' | 'withdrawals' | 'resets' }> = ({
  initialTab = 'deposits',
}) => {
  const {
    users,
    deposits,
    updateDepositStatus,
    withdrawals,
    updateWithdrawalStatus,
    passwordResetRequests,
    adminResetUserPassword,
    resolvePasswordResetRequest,
    toggleCitizenStatus,
    showToast,
  } = useSimpah();
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [resetSearch, setResetSearch] = useState('');
  const [resetStatusFilter, setResetStatusFilter] = useState('ALL');
  const [accountSearch, setAccountSearch] = useState('');
  const [accountProviderFilter, setAccountProviderFilter] = useState<'ALL' | 'LOCAL' | 'GOOGLE'>('ALL');
  const [activeTab, setActiveTab] = useState<'deposits' | 'withdrawals' | 'resets'>(initialTab);
  const [resetTarget, setResetTarget] = useState<{
    mode: 'direct' | 'request';
    id: number;
    name: string;
    email: string;
    roleLabel: string;
  } | null>(null);
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [copiedPw, setCopiedPw] = useState(false);
  const [resettingPw, setResettingPw] = useState(false);
  const [processingKey, setProcessingKey] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<ConfirmActionState | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);
  const [previewPhoto, setPreviewPhoto] = useState<{
    code: string;
    citizenName: string;
    url: string;
  } | null>(null);
  const [rejectTarget, setRejectTarget] = useState<{
    id: number;
    code: string;
    citizenName: string;
  } | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setResetTarget(null);
      setConfirmAction(null);
      setPreviewPhoto(null);
      setRejectTarget(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const pendingResetRequests = useMemo(
    () => passwordResetRequests.filter((r) => r.status === 'Menunggu'),
    [passwordResetRequests]
  );

  const handleCopyPassword = async () => {
    if (!newPasswordInput) return;
    try {
      await navigator.clipboard.writeText(newPasswordInput);
      setCopiedPw(true);
      showToast('Password sementara disalin ke clipboard.');
      setTimeout(() => setCopiedPw(false), 2000);
    } catch {
      showToast('Gagal menyalin otomatis. Silakan salin manual.', 'error');
    }
  };

  const runDepositStatusChange = async (id: number, nextStatus: string, rejectionReason?: string) => {
    setProcessingKey(`dep-${id}`);
    try {
      await updateDepositStatus(id, nextStatus, rejectionReason);
    } finally {
      setProcessingKey(null);
    }
  };

  const requestDepositStatusChange = (id: number, code: string, citizenName: string, nextStatus: string) => {
    if (nextStatus === 'Ditolak') {
      setRejectTarget({ id, code, citizenName });
      setRejectReason('');
      return;
    }
    void runDepositStatusChange(id, nextStatus);
  };

  const runWithdrawalStatusChange = (
    id: number,
    code: string,
    citizenName: string,
    amountIdr: number,
    nextStatus: 'Disetujui' | 'Ditolak'
  ) => {
    setConfirmAction({
      title: nextStatus === 'Disetujui' ? `Setujui Penarikan ${code}?` : `Tolak Penarikan ${code}?`,
      description:
        nextStatus === 'Disetujui'
          ? `Saldo milik ${citizenName} sebesar Rp ${amountIdr.toLocaleString('id-ID')} akan ditandai telah dicairkan.`
          : `Pengajuan penarikan Rp ${amountIdr.toLocaleString('id-ID')} milik ${citizenName} akan ditolak dan saldo tetap utuh.`,
      confirmLabel: nextStatus === 'Disetujui' ? 'Ya, Setujui Pencairan' : 'Ya, Tolak Pengajuan',
      tone: nextStatus === 'Disetujui' ? 'emerald' : 'rose',
      onConfirm: async () => {
        setProcessingKey(`wd-${id}`);
        try {
          await updateWithdrawalStatus(id, nextStatus);
        } finally {
          setProcessingKey(null);
        }
      },
    });
  };

  const handleConfirmResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget || newPasswordInput) return;
    setResettingPw(true);
    try {
      const res =
        resetTarget.mode === 'direct'
          ? await adminResetUserPassword(resetTarget.id)
          : await resolvePasswordResetRequest(resetTarget.id, 'Disetujui');
      if (res.ok && res.temp_token) {
        setNewPasswordInput(res.temp_token);
        setCopiedPw(false);
      }
    } finally {
      setResettingPw(false);
    }
  };

  const citizenAccounts = useMemo(() => {
    return users
      .filter((u) => u.role === 'CITIZEN')
      .map((u) => {
        const userDeps = deposits.filter(
          (d) =>
            d.status !== 'Ditolak' &&
            (d.user_id === u.id ||
              (!d.user_id && d.citizen_name.toLowerCase() === u.name.toLowerCase()))
        );
        const totalWeight = userDeps.reduce((s, d) => s + Number(d.weight_kg), 0);
        const gross = userDeps.reduce((s, d) => s + Number(d.estimated_value_idr), 0);
        const withdrawn = withdrawals
          .filter(
            (w) =>
              w.status === 'Disetujui' &&
              (w.user_id === u.id ||
                (!w.user_id && w.citizen_name.toLowerCase() === u.name.toLowerCase()))
          )
          .reduce((s, w) => s + Number(w.amount_idr), 0);
        return {
          ...u,
          depositCount: userDeps.length,
          totalWeight,
          withdrawn,
          balance: Math.max(0, gross - withdrawn),
        };
      });
  }, [users, deposits, withdrawals]);

  const filteredResetRequests = useMemo(() => {
    const q = resetSearch.trim().toLowerCase();
    return passwordResetRequests.filter((r) => {
      const matchSearch =
        !q ||
        r.user_name.toLowerCase().includes(q) ||
        r.user_email.toLowerCase().includes(q) ||
        (r.notes || '').toLowerCase().includes(q);
      const matchStatus = resetStatusFilter === 'ALL' || r.status === resetStatusFilter;
      return matchSearch && matchStatus;
    });
  }, [passwordResetRequests, resetSearch, resetStatusFilter]);

  const filteredCitizenAccounts = useMemo(() => {
    const q = accountSearch.trim().toLowerCase();
    return citizenAccounts.filter((acc) => {
      const matchSearch =
        !q || acc.name.toLowerCase().includes(q) || acc.email.toLowerCase().includes(q);
      const matchProvider =
        accountProviderFilter === 'ALL' || acc.auth_provider === accountProviderFilter;
      return matchSearch && matchProvider;
    });
  }, [citizenAccounts, accountSearch, accountProviderFilter]);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const handleExportCsv = () => {
    const header = ['Kode', 'Tanggal', 'Nama Warga', 'Fasilitas', 'Kategori Sampah', 'Berat (kg)', 'Nilai (Rp)', 'Status'];
    const rows = filtered.map((d) => [
      d.deposit_code,
      d.deposit_date,
      `"${d.citizen_name.replace(/"/g, '""')}"`,
      `"${(d.facility_name || '').replace(/"/g, '""')}"`,
      `"${d.waste_category.replace(/"/g, '""')}"`,
      d.weight_kg,
      d.estimated_value_idr,
      d.status,
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const now = new Date();
    const localDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')}`;
    const a = document.createElement('a');
    a.href = url;
    a.download = `rekap-setoran-warga-${localDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return deposits.filter((d) => {
      const matchSearch =
        !q ||
        d.deposit_code.toLowerCase().includes(q) ||
        d.citizen_name.toLowerCase().includes(q) ||
        (d.facility_name || '').toLowerCase().includes(q) ||
        d.waste_category.toLowerCase().includes(q);
      const matchStatus = statusFilter === 'ALL' || d.status === statusFilter;
      return matchSearch && matchStatus;
    });
  }, [deposits, searchQuery, statusFilter]);

  const summary = useMemo(() => {
    const validDeposits = deposits.filter((d) => d.status !== 'Ditolak');
    const approvedWithdrawn = withdrawals
      .filter((w) => w.status === 'Disetujui')
      .reduce((s, w) => s + Number(w.amount_idr), 0);
    const totalBalance = Math.max(
      0,
      validDeposits.reduce((s, d) => s + Number(d.estimated_value_idr), 0) - approvedWithdrawn
    );
    const verifiedBalance = Math.max(
      0,
      deposits
        .filter((d) => d.status === 'Terverifikasi' || d.status === 'Selesai')
        .reduce((s, d) => s + Number(d.estimated_value_idr), 0) - approvedWithdrawn
    );
    const totalWeight = validDeposits.reduce((s, d) => s + Number(d.weight_kg), 0);

    const perCitizen: Record<
      string,
      { key: string; name: string; count: number; weight: number; balance: number }
    > = {};

    for (const d of validDeposits) {
      const key = d.user_id ? `user-${d.user_id}` : `name-${d.citizen_name.trim().toLowerCase()}`;
      if (!perCitizen[key]) {
        perCitizen[key] = { key, name: d.citizen_name, count: 0, weight: 0, balance: 0 };
      }
      perCitizen[key].count += 1;
      perCitizen[key].weight += Number(d.weight_kg);
      perCitizen[key].balance += Number(d.estimated_value_idr);
    }

    for (const w of withdrawals) {
      if (w.status !== 'Disetujui') continue;
      const byUserKey = w.user_id ? `user-${w.user_id}` : null;
      const byNameKey = `name-${w.citizen_name.trim().toLowerCase()}`;
      const matched =
        (byUserKey && perCitizen[byUserKey]) ||
        perCitizen[byNameKey] ||
        Object.values(perCitizen).find(
          (entry) => entry.name.trim().toLowerCase() === w.citizen_name.trim().toLowerCase()
        );
      if (matched) {
        matched.balance = Math.max(0, matched.balance - Number(w.amount_idr));
      }
    }

    return {
      totalBalance,
      verifiedBalance,
      totalWeight: totalWeight.toFixed(1),
      citizenBalances: Object.values(perCitizen).sort((a, b) => b.balance - a.balance),
    };
  }, [deposits, withdrawals]);

  const resetRequestsCard = (
    <div
      className={`bg-white rounded-2xl p-6 border shadow-xs space-y-4 ${pendingResetRequests.length > 0
          ? 'border-amber-300 ring-1 ring-amber-200'
          : 'border-stone-200/80'
        }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-amber-50 text-[#D97706] flex items-center justify-center shrink-0">
            <KeyRound className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-extrabold text-[#1E293B]">
              Permintaan Reset Password ({pendingResetRequests.length} Menunggu)
            </h3>
            <p className="text-xs text-stone-500">
              Pengajuan lupa password dari Sopir Armada atau Warga. Setujui untuk menyetel password sementara.
            </p>
          </div>
        </div>
      </div>

      {passwordResetRequests.length > 0 && (
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={resetSearch}
              onChange={(e) => setResetSearch(e.target.value)}
              placeholder="Cari nama, email, atau keterangan..."
              className="w-full pl-10 pr-4 py-2 bg-[#FAFAF9] border border-stone-200 rounded-xl text-xs font-medium focus:outline-none focus:border-[#10B981]"
            />
          </div>
          <select
            value={resetStatusFilter}
            onChange={(e) => setResetStatusFilter(e.target.value)}
            className="bg-[#FAFAF9] border border-stone-200 rounded-xl px-3 py-2 text-xs font-semibold text-stone-700"
          >
            <option value="ALL">Semua Status ({passwordResetRequests.length})</option>
            <option value="Menunggu">Menunggu</option>
            <option value="Disetujui">Disetujui</option>
            <option value="Ditolak">Ditolak</option>
          </select>
        </div>
      )}

      {filteredResetRequests.length === 0 ? (
        <p className="text-xs text-stone-400 py-6 text-center">
          {passwordResetRequests.length === 0
            ? 'Belum ada permintaan reset password dari Sopir atau Warga.'
            : 'Tidak ada permintaan reset password yang cocok dengan filter.'}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-stone-200">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-stone-50 border-b border-stone-200 text-[11px] font-bold uppercase text-stone-500">
                <th className="py-3 px-4">Pengguna</th>
                <th className="py-3 px-4">Email</th>
                <th className="py-3 px-4">Peran</th>
                <th className="py-3 px-4">Keterangan</th>
                <th className="py-3 px-4 text-center">Status</th>
                <th className="py-3 px-4 text-center">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {filteredResetRequests.map((req) => (
                <tr key={req.id} className="hover:bg-amber-50/30">
                  <td className="py-3 px-4 font-bold text-[#1E293B]">{req.user_name}</td>
                  <td className="py-3 px-4 text-stone-600">{req.user_email}</td>
                  <td className="py-3 px-4">
                    <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-stone-100 text-stone-700">
                      {req.user_role === 'DRIVER' ? 'Sopir Truk' : 'Warga'}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-stone-600">{req.notes || '-'}</td>
                  <td className="py-3 px-4 text-center">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${req.status === 'Disetujui'
                          ? 'bg-emerald-100 text-emerald-900'
                          : req.status === 'Ditolak'
                            ? 'bg-red-100 text-red-900'
                            : 'bg-amber-100 text-amber-900'
                        }`}
                    >
                      {req.status}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-center">
                    {req.status === 'Menunggu' ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={processingKey === `pw-${req.id}`}
                          onClick={() => {
                            setNewPasswordInput('');
                            setCopiedPw(false);
                            setResetTarget({
                              mode: 'request',
                              id: req.id,
                              name: req.user_name,
                              email: req.user_email,
                              roleLabel: req.user_role === 'DRIVER' ? 'Sopir Truk' : 'Warga',
                            });
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-[#064E3B] hover:bg-emerald-950 text-white text-[11px] font-bold cursor-pointer disabled:opacity-50"
                        >
                          Setel Password
                        </button>
                        <button
                          type="button"
                          disabled={processingKey === `pw-${req.id}`}
                          onClick={() =>
                            setConfirmAction({
                              title: 'Tolak Permintaan Reset Password?',
                              description: `Permintaan reset password atas nama ${req.user_name} (${req.user_email}) akan ditolak.`,
                              confirmLabel: 'Ya, Tolak Permintaan',
                              tone: 'rose',
                              onConfirm: async () => {
                                setProcessingKey(`pw-${req.id}`);
                                try {
                                  await resolvePasswordResetRequest(req.id, 'Ditolak');
                                } finally {
                                  setProcessingKey(null);
                                }
                              },
                            })
                          }
                          title="Tolak Permintaan"
                          aria-label={`Tolak permintaan reset password ${req.user_name}`}
                          className="p-1.5 rounded-lg text-rose-700 hover:bg-rose-100 cursor-pointer disabled:opacity-50"
                        >
                          <XCircle className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <span className="text-stone-400">-</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );

  const citizenAccountsCard = (
    <div className="bg-white rounded-2xl p-6 border border-stone-200/80 shadow-xs space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-extrabold text-[#1E293B]">
            Manajemen Akun Warga / Pengepul ({citizenAccounts.length})
          </h3>
          <p className="text-xs text-stone-500">
            Daftar akun warga terdaftar beserta metode login, total setor, saldo aktif, dan reset password akun lokal
          </p>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={accountSearch}
            onChange={(e) => setAccountSearch(e.target.value)}
            placeholder="Cari nama atau email akun warga..."
            className="w-full pl-10 pr-4 py-2 bg-[#FAFAF9] border border-stone-200 rounded-xl text-xs font-medium focus:outline-none focus:border-[#10B981]"
          />
        </div>
        <select
          value={accountProviderFilter}
          onChange={(e) => setAccountProviderFilter(e.target.value as 'ALL' | 'LOCAL' | 'GOOGLE')}
          className="bg-[#FAFAF9] border border-stone-200 rounded-xl px-3 py-2 text-xs font-semibold text-stone-700"
        >
          <option value="ALL">Semua Metode Daftar</option>
          <option value="LOCAL">Akun Email (Lokal)</option>
          <option value="GOOGLE">Akun Google</option>
        </select>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-stone-200">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-stone-50 border-b border-stone-200 text-[11px] font-bold uppercase text-stone-500">
              <th className="py-3 px-4">Warga</th>
              <th className="py-3 px-4">Email</th>
              <th className="py-3 px-4 text-center">Metode Daftar</th>
              <th className="py-3 px-4 text-right">Setoran</th>
              <th className="py-3 px-4 text-right">Total Berat</th>
              <th className="py-3 px-4 text-right">Sudah Ditarik</th>
              <th className="py-3 px-4 text-right">Saldo Aktif</th>
              <th className="py-3 px-4 text-center">Status</th>
              <th className="py-3 px-4 text-center">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {filteredCitizenAccounts.length === 0 ? (
              <tr>
                <td colSpan={9} className="py-8 text-center text-stone-400">
                  {citizenAccounts.length === 0
                    ? 'Belum ada akun warga yang terdaftar.'
                    : 'Tidak ada akun warga yang cocok dengan pencarian.'}
                </td>
              </tr>
            ) : (
              filteredCitizenAccounts.map((acc) => {
                const isInactive = acc.status === 'NONAKTIF';
                return (
                  <tr key={acc.id} className="hover:bg-emerald-50/30">
                    <td className="py-3 px-4 font-bold text-[#1E293B]">
                      <div className="flex items-center gap-2.5">
                        <span className="w-7 h-7 rounded-xl bg-[#064E3B] text-white text-[10px] font-extrabold flex items-center justify-center shrink-0">
                          {acc.avatar}
                        </span>
                        <span>{acc.name}</span>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-stone-600">{acc.email}</td>
                    <td className="py-3 px-4 text-center">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${acc.auth_provider === 'GOOGLE'
                            ? 'bg-sky-100 text-sky-800'
                            : 'bg-emerald-100 text-emerald-800'
                          }`}
                      >
                        {acc.auth_provider === 'GOOGLE' ? 'Google' : 'Email'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-semibold">{acc.depositCount}x</td>
                    <td className="py-3 px-4 text-right font-semibold">{acc.totalWeight.toFixed(1)} kg</td>
                    <td className="py-3 px-4 text-right text-stone-600">
                      Rp {acc.withdrawn.toLocaleString('id-ID')}
                    </td>
                    <td className="py-3 px-4 text-right font-extrabold text-[#064E3B]">
                      Rp {acc.balance.toLocaleString('id-ID')}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${isInactive
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-emerald-100 text-emerald-800'
                          }`}
                      >
                        {acc.status || 'AKTIF'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-center">
                      <div className="inline-flex items-center justify-center gap-1.5 flex-wrap">
                        {acc.auth_provider !== 'GOOGLE' && (
                          <button
                            type="button"
                            onClick={() => {
                              setNewPasswordInput('');
                              setCopiedPw(false);
                              setResetTarget({
                                mode: 'direct',
                                id: acc.id,
                                name: acc.name,
                                email: acc.email,
                                roleLabel: 'Warga',
                              });
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-[#064E3B] border border-emerald-200 text-[11px] font-bold cursor-pointer"
                          >
                            <KeyRound className="w-3 h-3" />
                            <span>Reset Password</span>
                          </button>
                        )}
                        {(isInactive || (acc.depositCount === 0 && acc.balance === 0)) && (
                          <button
                            type="button"
                            disabled={processingKey === `user-${acc.id}`}
                            onClick={() => {
                              if (!isInactive) {
                                setConfirmAction({
                                  title: `Nonaktifkan Akun ${acc.name}?`,
                                  description: `Warga dengan email ${acc.email} akan langsung keluar dari sesi aktif dan tidak dapat masuk hingga diaktifkan kembali.`,
                                  confirmLabel: 'Ya, Nonaktifkan',
                                  tone: 'rose',
                                  onConfirm: async () => {
                                    setProcessingKey(`user-${acc.id}`);
                                    try {
                                      await toggleCitizenStatus(acc.id, 'NONAKTIF');
                                    } finally {
                                      setProcessingKey(null);
                                    }
                                  },
                                });
                              } else {
                                setProcessingKey(`user-${acc.id}`);
                                void toggleCitizenStatus(acc.id, 'AKTIF').finally(() =>
                                  setProcessingKey(null)
                                );
                              }
                            }}
                            title={isInactive ? 'Aktifkan Akun Kembali' : 'Nonaktifkan Akun'}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer disabled:opacity-50 ${isInactive
                                ? 'bg-emerald-50 hover:bg-emerald-100 text-[#064E3B] border-emerald-200'
                                : 'bg-amber-50 hover:bg-amber-100 text-[#D97706] border-amber-200'
                              }`}
                          >
                            <Power className="w-3 h-3" />
                            <span>{isInactive ? 'Aktifkan' : 'Nonaktifkan'}</span>
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );

  const confirmActionModal = confirmAction && (
    <div className="fixed inset-0 bg-stone-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl space-y-4 border border-stone-200">
        <div className="flex items-start gap-3">
          <div
            className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${confirmAction.tone === 'rose'
                ? 'bg-rose-50 text-rose-600'
                : 'bg-emerald-50 text-[#064E3B]'
              }`}
          >
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-extrabold text-[#1E293B]">{confirmAction.title}</h3>
            <p className="text-xs text-stone-600 mt-1 leading-relaxed">
              {confirmAction.description}
            </p>
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            disabled={confirmBusy}
            onClick={() => setConfirmAction(null)}
            className="px-4 py-2 rounded-xl border border-stone-200 text-xs font-bold text-stone-600 cursor-pointer disabled:opacity-50"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={confirmBusy}
            onClick={async () => {
              setConfirmBusy(true);
              try {
                await confirmAction.onConfirm();
                setConfirmAction(null);
              } finally {
                setConfirmBusy(false);
              }
            }}
            className={`px-4 py-2 rounded-xl text-white text-xs font-bold cursor-pointer disabled:opacity-60 ${confirmAction.tone === 'rose'
                ? 'bg-rose-600 hover:bg-rose-700'
                : 'bg-[#064E3B] hover:bg-emerald-950'
              }`}
          >
            {confirmBusy ? 'Memproses...' : confirmAction.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );

  const resetPasswordModal = resetTarget && (
    <div className="fixed inset-0 bg-stone-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl space-y-4 border border-stone-200">
        <div className="flex items-center justify-between border-b border-stone-100 pb-3">
          <div>
            <h3 className="text-base font-extrabold text-[#1E293B]">
              Reset Password ({resetTarget.roleLabel})
            </h3>
            <p className="text-[11px] text-stone-500 truncate">
              {resetTarget.name} • {resetTarget.email}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setResetTarget(null)}
            aria-label="Tutup modal reset password"
            className="p-1.5 rounded-xl text-stone-400 hover:bg-stone-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleConfirmResetPassword} className="space-y-3 text-xs">
          {!newPasswordInput ? (
            <>
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-amber-900 space-y-1">
                <p className="font-bold">Generate Token Sementara (6 Digit)</p>
                <p className="text-[11px] leading-relaxed">
                  Sistem akan membuat kode token acak 6 digit yang berlaku selama <strong>30 menit</strong>.
                  Warga dapat login dengan token tersebut dan wajib langsung membuat password baru secara mandiri.
                </p>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setResetTarget(null)}
                  className="px-4 py-2 rounded-xl border border-stone-200 font-bold text-stone-600 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={resettingPw}
                  className="px-4 py-2 rounded-xl bg-[#064E3B] hover:bg-emerald-950 text-white font-bold cursor-pointer disabled:opacity-60 inline-flex items-center gap-1.5"
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  <span>{resettingPw ? 'Membuat Token...' : 'Generate Token 6 Digit'}</span>
                </button>
              </div>
            </>
          ) : (
            <>
              <div>
                <label className="block font-bold text-stone-700 mb-1">
                  Token Sementara (Berlaku 30 Menit)
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    readOnly
                    value={newPasswordInput}
                    className="flex-1 bg-emerald-50 border border-emerald-200 rounded-xl p-2.5 font-mono text-base tracking-widest font-extrabold text-[#064E3B] text-center"
                  />
                  <button
                    type="button"
                    onClick={() => void handleCopyPassword()}
                    title="Salin Token"
                    aria-label="Salin token sementara"
                    className="px-3 rounded-xl border border-stone-200 bg-stone-50 hover:bg-stone-100 text-stone-700 font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    {copiedPw ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    <span className="text-[11px]">{copiedPw ? 'Disalin' : 'Salin'}</span>
                  </button>
                </div>
                <p className="text-[11px] text-stone-500 mt-1.5">
                  Kirimkan token 6 digit ini ke warga. Setelah login, sistem akan mewajibkan warga membuat password baru sendiri.
                </p>
              </div>
              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setResetTarget(null);
                    setNewPasswordInput('');
                    setCopiedPw(false);
                  }}
                  className="px-4 py-2 rounded-xl bg-[#064E3B] hover:bg-emerald-950 text-white font-bold cursor-pointer"
                >
                  Selesai
                </button>
              </div>
            </>
          )}
        </form>
      </div>
    </div>
  );

  if (activeTab === 'resets') {
    return (
      <div className="space-y-6">
        {resetRequestsCard}
        {citizenAccountsCard}
        {resetPasswordModal}
        {confirmActionModal}
      </div>
    );
  }

  if (activeTab === 'withdrawals') {
    return (
      <div className="space-y-6">
        <div className="bg-white rounded-2xl border border-stone-200/80 shadow-xs p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-extrabold text-[#1E293B]">
                Permintaan Penarikan Saldo Warga ({withdrawals.length})
              </h3>
              <p className="text-xs text-stone-500">
                Setujui atau tolak pengajuan pencairan saldo tabungan sampah warga.
              </p>
            </div>
          </div>

          {withdrawals.length === 0 ? (
            <p className="text-xs text-stone-400 py-8 text-center">Belum ada permintaan penarikan saldo.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-stone-200 text-stone-500 uppercase text-[11px]">
                    <th className="py-2.5 px-3">Kode</th>
                    <th className="py-2.5 px-3">Warga</th>
                    <th className="py-2.5 px-3">Metode & Tujuan</th>
                    <th className="py-2.5 px-3">Nominal</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-3 text-center">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {withdrawals.map((w) => (
                    <tr key={w.id} className="hover:bg-stone-50/70">
                      <td className="py-2.5 px-3 font-mono font-bold text-[#064E3B]">{w.withdrawal_code}</td>
                      <td className="py-2.5 px-3 font-semibold text-stone-800">{w.citizen_name}</td>
                      <td className="py-2.5 px-3 text-stone-600">
                        {w.method} {w.account_info ? `• ${w.account_info}` : ''}
                      </td>
                      <td className="py-2.5 px-3 font-bold text-stone-900">
                        Rp {Number(w.amount_idr).toLocaleString('id-ID')}
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${w.status === 'Disetujui'
                              ? 'bg-emerald-100 text-emerald-800'
                              : w.status === 'Ditolak'
                                ? 'bg-red-100 text-red-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                        >
                          {w.status}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        {w.status === 'Menunggu' ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              disabled={processingKey === `wd-${w.id}`}
                              onClick={() =>
                                runWithdrawalStatusChange(
                                  w.id,
                                  w.withdrawal_code,
                                  w.citizen_name,
                                  Number(w.amount_idr),
                                  'Disetujui'
                                )
                              }
                              title="Setujui Penarikan"
                              aria-label={`Setujui penarikan ${w.withdrawal_code}`}
                              className="p-1.5 rounded-lg text-emerald-700 hover:bg-emerald-100 cursor-pointer disabled:opacity-50"
                            >
                              <CheckCircle2 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              disabled={processingKey === `wd-${w.id}`}
                              onClick={() =>
                                runWithdrawalStatusChange(
                                  w.id,
                                  w.withdrawal_code,
                                  w.citizen_name,
                                  Number(w.amount_idr),
                                  'Ditolak'
                                )
                              }
                              title="Tolak Penarikan"
                              aria-label={`Tolak penarikan ${w.withdrawal_code}`}
                              className="p-1.5 rounded-lg text-rose-700 hover:bg-rose-100 cursor-pointer disabled:opacity-50"
                            >
                              <XCircle className="w-4 h-4" />
                            </button>
                          </div>
                        ) : (
                          <span className="text-stone-400">-</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
        {confirmActionModal}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* KPI SALDO & SETORAN WARGA */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
        <div className="bg-white rounded-2xl p-5 border border-stone-200/80 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-stone-500">Total Saldo Tabungan Warga</span>
            <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-[#064E3B] flex items-center justify-center">
              <Wallet className="w-5 h-5" />
            </div>
          </div>
          <p className="text-2xl font-extrabold text-[#064E3B] mt-3">
            Rp {summary.totalBalance.toLocaleString('id-ID')}
          </p>
          <p className="text-[11px] text-stone-500 mt-1">
            Terverifikasi/Selesai: <b>Rp {summary.verifiedBalance.toLocaleString('id-ID')}</b>
          </p>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-stone-200/80 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-stone-500">Total Sampah Disetor Warga</span>
            <div className="w-10 h-10 rounded-2xl bg-amber-50 text-[#D97706] flex items-center justify-center">
              <Scale className="w-5 h-5" />
            </div>
          </div>
          <p className="text-2xl font-extrabold text-[#1E293B] mt-3">{summary.totalWeight} Kg</p>
          <p className="text-[11px] text-stone-500 mt-1">Dari {deposits.length} laporan setoran</p>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-stone-200/80 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-stone-500">Nasabah / Warga Aktif</span>
            <div className="w-10 h-10 rounded-2xl bg-teal-50 text-teal-700 flex items-center justify-center">
              <Users className="w-5 h-5" />
            </div>
          </div>
          <p className="text-2xl font-extrabold text-[#1E293B] mt-3">
            {summary.citizenBalances.length} Warga
          </p>
          <p className="text-[11px] text-[#10B981] font-semibold mt-1">
            Terdaftar di Bank Sampah &amp; TPS 3R
          </p>
        </div>
      </div>

      {/* SALDO PER WARGA + TABEL LAPORAN */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* SALDO PER WARGA */}
        <div className="bg-white rounded-2xl p-5 border border-stone-200/80 shadow-xs space-y-4">
          <div>
            <h3 className="text-base font-extrabold text-[#1E293B]">Saldo Tabungan per Warga</h3>
            <p className="text-xs text-stone-500">Akumulasi saldo dari setoran sampah terpilah</p>
          </div>
          {summary.citizenBalances.length === 0 ? (
            <p className="text-xs text-stone-400 py-6 text-center">Belum ada data saldo warga.</p>
          ) : (
            <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
              {summary.citizenBalances.map((c) => (
                <div
                  key={c.key}
                  className="p-3.5 rounded-2xl bg-[#FAFAF9] border border-stone-200/80 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-extrabold text-[#1E293B] truncate">{c.name}</p>
                    <p className="text-[11px] text-stone-500">
                      {c.count} setoran • {c.weight.toFixed(1)} kg
                    </p>
                  </div>
                  <span className="text-xs font-extrabold text-[#064E3B] shrink-0">
                    Rp {c.balance.toLocaleString('id-ID')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* DAFTAR LAPORAN SETORAN WARGA */}
        <div className="lg:col-span-2 bg-white rounded-2xl p-6 border border-stone-200/80 shadow-xs space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-extrabold text-[#1E293B]">
                Laporan Setoran Sampah Warga / Pengepul
              </h3>
              <p className="text-xs text-stone-500">
                Verifikasi setoran masuk agar saldo warga tercatat resmi
              </p>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Cari kode setoran, nama warga, fasilitas..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 bg-[#FAFAF9] border border-stone-200 rounded-xl text-xs font-medium focus:outline-none focus:border-[#10B981]"
              />
            </div>
            <div className="flex items-center space-x-2">
              <Filter className="w-4 h-4 text-stone-400 shrink-0" />
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="bg-[#FAFAF9] border border-stone-200 rounded-xl px-3 py-2.5 text-xs font-semibold text-stone-700"
              >
                <option value="ALL">Semua Status</option>
                <option value="Tercatat">Tercatat</option>
                <option value="Terverifikasi">Terverifikasi</option>
                <option value="Selesai">Selesai</option>
                <option value="Ditolak">Ditolak</option>
              </select>
            </div>
          </div>

          {/* EXPORT */}
          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white transition cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Export Rekap CSV
            </button>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-stone-200">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-stone-50 border-b border-stone-200 text-[11px] font-bold uppercase text-stone-500">
                  <th className="py-3 px-4">Kode</th>
                  <th className="py-3 px-4">Warga &amp; Fasilitas</th>
                  <th className="py-3 px-4">Jenis Sampah</th>
                  <th className="py-3 px-4 text-right">Berat</th>
                  <th className="py-3 px-4 text-right">Nilai Saldo</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-stone-400">
                      Tidak ada laporan setoran warga yang cocok.
                    </td>
                  </tr>
                ) : (
                  filtered.map((dep) => (
                    <tr key={dep.id} className="hover:bg-emerald-50/30">
                      <td className="py-3 px-4 font-extrabold text-[#064E3B]">
                        <div>{dep.deposit_code}</div>
                        <div className="text-[10px] font-normal text-stone-400">{dep.deposit_date}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-bold text-[#1E293B]">{dep.citizen_name}</div>
                        <div className="text-[11px] text-stone-500">{dep.facility_name}</div>
                        {dep.status === 'Ditolak' && dep.rejection_reason && (
                          <div className="mt-1 text-[11px] text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2 py-1">
                            Alasan: {dep.rejection_reason}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4">{dep.waste_category}</td>
                      <td className="py-3 px-4 text-right font-bold">{dep.weight_kg} kg</td>
                      <td className="py-3 px-4 text-right font-extrabold text-[#064E3B]">
                        Rp {Number(dep.estimated_value_idr).toLocaleString('id-ID')}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <select
                          disabled={processingKey === `dep-${dep.id}`}
                          value={dep.status}
                          onChange={(e) =>
                            requestDepositStatusChange(
                              dep.id,
                              dep.deposit_code,
                              dep.citizen_name,
                              e.target.value
                            )
                          }
                          className={`px-2 py-1 rounded-full text-[11px] font-bold border cursor-pointer disabled:opacity-50 ${dep.status === 'Selesai' || dep.status === 'Terverifikasi'
                              ? 'bg-emerald-100 text-emerald-900 border-emerald-200'
                              : dep.status === 'Ditolak'
                                ? 'bg-red-100 text-red-900 border-red-200'
                                : 'bg-amber-100 text-amber-900 border-amber-200'
                            }`}
                        >
                          <option value="Tercatat">Tercatat</option>
                          <option value="Terverifikasi">Terverifikasi</option>
                          <option value="Selesai">Selesai</option>
                          <option value="Ditolak">Ditolak</option>
                        </select>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-center space-x-1">
                          {dep.proof_image && (
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewPhoto({
                                  code: dep.deposit_code,
                                  citizenName: dep.citizen_name,
                                  url: dep.proof_image!,
                                })
                              }
                              title="Lihat Foto Setoran"
                              aria-label={`Lihat foto setoran ${dep.deposit_code}`}
                              className="p-1.5 rounded-lg text-sky-700 hover:bg-sky-100 cursor-pointer"
                            >
                              <ImageIcon className="w-4 h-4" />
                            </button>
                          )}
                          {dep.status === 'Tercatat' ? (
                            <>
                              <button
                                type="button"
                                disabled={processingKey === `dep-${dep.id}`}
                                onClick={() =>
                                  requestDepositStatusChange(
                                    dep.id,
                                    dep.deposit_code,
                                    dep.citizen_name,
                                    'Selesai'
                                  )
                                }
                                title="Setujui & Selesaikan"
                                aria-label={`Setujui setoran ${dep.deposit_code}`}
                                className="p-1.5 rounded-lg text-emerald-700 hover:bg-emerald-100 cursor-pointer disabled:opacity-50"
                              >
                                <CheckCircle2 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                disabled={processingKey === `dep-${dep.id}`}
                                onClick={() =>
                                  requestDepositStatusChange(
                                    dep.id,
                                    dep.deposit_code,
                                    dep.citizen_name,
                                    'Ditolak'
                                  )
                                }
                                title="Tolak Setoran"
                                aria-label={`Tolak setoran ${dep.deposit_code}`}
                                className="p-1.5 rounded-lg text-rose-700 hover:bg-rose-100 cursor-pointer disabled:opacity-50"
                              >
                                <XCircle className="w-4 h-4" />
                              </button>
                            </>
                          ) : (
                            <span className="text-stone-400">-</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* MODAL RESET PASSWORD OLEH ADMIN */}
      {resetPasswordModal}
      {confirmActionModal}

      {rejectTarget && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setRejectTarget(null)}
        >
          <div
            className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-stone-200 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-extrabold text-[#1E293B] text-base">
                  Tolak Setoran {rejectTarget.code}?
                </h3>
                <p className="text-xs text-stone-500 mt-0.5">
                  Atas nama <span className="font-semibold text-stone-700">{rejectTarget.citizenName}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="p-1.5 rounded-xl text-stone-400 hover:text-stone-700 hover:bg-stone-100 cursor-pointer"
                aria-label="Tutup modal penolakan"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-700 mb-1.5">
                Alasan Penolakan <span className="text-rose-600">*</span>
              </label>
              <textarea
                rows={3}
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="Misal: Foto tidak jelas / sampah tidak sesuai kategori / berat tidak sesuai"
                className="w-full bg-[#FAFAF9] border border-stone-200 rounded-xl px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-rose-500/30"
                autoFocus
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="px-4 py-2 rounded-xl text-xs font-bold text-stone-600 hover:bg-stone-100 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={!rejectReason.trim() || processingKey === `dep-${rejectTarget.id}`}
                onClick={async () => {
                  const target = rejectTarget;
                  const reason = rejectReason.trim();
                  if (!reason) return;
                  await runDepositStatusChange(target.id, 'Ditolak', reason);
                  setRejectTarget(null);
                  setRejectReason('');
                }}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-rose-600 hover:bg-rose-700 text-white disabled:opacity-50 cursor-pointer"
              >
                Ya, Tolak Setoran
              </button>
            </div>
          </div>
        </div>
      )}

      {previewPhoto && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setPreviewPhoto(null)}
        >
          <div
            className="bg-white rounded-3xl max-w-lg w-full overflow-hidden shadow-2xl border border-stone-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-stone-100">
              <div>
                <h3 className="font-extrabold text-[#1E293B] text-sm">
                  Foto Bukti Setoran {previewPhoto.code}
                </h3>
                <p className="text-xs text-stone-500">Warga: {previewPhoto.citizenName}</p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewPhoto(null)}
                className="p-1.5 rounded-xl text-stone-400 hover:text-stone-700 hover:bg-stone-100 cursor-pointer"
                aria-label="Tutup preview foto"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 bg-stone-50 flex items-center justify-center">
              <img
                src={previewPhoto.url}
                alt={`Bukti setoran ${previewPhoto.code}`}
                className="max-h-[70vh] w-auto rounded-2xl object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
