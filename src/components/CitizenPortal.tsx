import React, { useEffect, useMemo, useState } from 'react';
import {
  Recycle,
  Wallet,
  Sparkles,
  Leaf,
  ShieldCheck,
  Truck,
  ExternalLink,
  MapPin,
  List,
  ArrowRight,
  Banknote,
  CreditCard,
  Landmark,
  ArrowUpRight,
  ArrowDownLeft,
  Search,
  Camera,
  X,
} from 'lucide-react';
import { useSimpah } from '../context/SimpahContext';
import { EcoHeroPatternSVG, SortedBinsIllustration } from './EcoIllustrations';
import { TripMiniTimeline } from './TripTimeline';
import { FacilityLeafletMap } from './FacilityLeafletMap';

export const CitizenPortal: React.FC = () => {
  const { currentUser, activeMenu, setActiveMenu, facilities, deposits, activeTrips, wasteTypes, withdrawals, createDeposit, createWithdrawal, showToast } =
    useSimpah();

  const [selectedFacilityId, setSelectedFacilityId] = useState<number>(facilities[1]?.id || 1);
  const [citizenName, setCitizenName] = useState(currentUser?.name || 'Hj. Siti Aminah');
  const [facilityId, setFacilityId] = useState<string>(String(facilities[1]?.id || 2));
  const [wasteCategory, setWasteCategory] = useState<string>(wasteTypes[0]?.name || '');
  const [weightKg, setWeightKg] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [proofImage, setProofImage] = useState<string | null>(null);
  const [withdrawAmount, setWithdrawAmount] = useState<string>('');
  const [withdrawMethod, setWithdrawMethod] = useState<'TUNAI' | 'TRANSFER'>('TUNAI');
  const [withdrawAccount, setWithdrawAccount] = useState<string>('');
  const [withdrawNotes, setWithdrawNotes] = useState<string>('');
  const [isDepositing, setIsDepositing] = useState(false);
  const [isWithdrawing, setIsWithdrawing] = useState(false);
  const [mobileMapView, setMobileMapView] = useState<'map' | 'list'>('map');
  const [eduFilter, setEduFilter] = useState<'ALL' | 'ORG' | 'ANORG' | 'B3'>('ALL');
  const [mutationFilter, setMutationFilter] = useState<'ALL' | 'WITHDRAW' | 'DEPOSIT'>('ALL');
  const [mutationSearch, setMutationSearch] = useState('');

  useEffect(() => {
    if (currentUser?.role === 'CITIZEN' && currentUser.name) {
      setCitizenName(currentUser.name);
    }
  }, [currentUser]);

  useEffect(() => {
    if (!wasteCategory && wasteTypes.length > 0) {
      setWasteCategory(wasteTypes[0].name);
    }
  }, [wasteCategory, wasteTypes]);

  const selectedWasteType = useMemo(
    () => wasteTypes.find((wt) => wt.name === wasteCategory) || wasteTypes[0],
    [wasteTypes, wasteCategory]
  );

  const activeFacility = useMemo(
    () => facilities.find((f) => f.id === selectedFacilityId) || facilities[0],
    [facilities, selectedFacilityId]
  );

  const estimatedValue = useMemo(() => {
    const w = parseFloat(weightKg) || 0;
    const rate = selectedWasteType?.price_per_kg || 0;
    return Math.round(w * rate);
  }, [weightKg, selectedWasteType]);

  const citizenSummary = useMemo(() => {
    const isCitizenUser = currentUser?.role === 'CITIZEN' && Boolean(currentUser?.id);
    const myDeposits = deposits.filter((d) =>
      isCitizenUser
        ? d.user_id === currentUser!.id ||
          (!d.user_id && d.citizen_name.toLowerCase() === citizenName.trim().toLowerCase())
        : d.citizen_name.toLowerCase() === citizenName.trim().toLowerCase()
    );
    const activeDeposits = myDeposits.filter((d) => d.status !== 'Ditolak');
    const grossTotalBalance = activeDeposits.reduce((s, d) => s + Number(d.estimated_value_idr), 0);
    const grossVerifiedBalance = activeDeposits
      .filter((d) => d.status === 'Selesai' || d.status === 'Terverifikasi')
      .reduce((s, d) => s + Number(d.estimated_value_idr), 0);
    const pendingBalance = grossTotalBalance - grossVerifiedBalance;
    const totalWeight = activeDeposits.reduce((s, d) => s + Number(d.weight_kg), 0);
    const myWithdrawals = withdrawals.filter((w) =>
      isCitizenUser
        ? w.user_id === currentUser!.id ||
          (!w.user_id && w.citizen_name.toLowerCase() === citizenName.trim().toLowerCase())
        : w.citizen_name.toLowerCase() === citizenName.trim().toLowerCase()
    );
    const approvedWithdrawn = myWithdrawals
      .filter((w) => w.status === 'Disetujui')
      .reduce((s, w) => s + Number(w.amount_idr), 0);
    const pendingWithdrawn = myWithdrawals
      .filter((w) => w.status === 'Menunggu')
      .reduce((s, w) => s + Number(w.amount_idr), 0);
    const withdrawnTotal = approvedWithdrawn + pendingWithdrawn;
    const totalBalance = Math.max(0, grossTotalBalance - approvedWithdrawn);
    const verifiedBalance = Math.max(0, grossVerifiedBalance - approvedWithdrawn);
    const availableBalance = Math.max(0, grossVerifiedBalance - withdrawnTotal);

    return {
      totalBalance,
      verifiedBalance,
      pendingBalance,
      approvedWithdrawn,
      pendingWithdrawn,
      withdrawnTotal,
      availableBalance,
      totalWeight: totalWeight.toFixed(1),
      count: activeDeposits.length,
    };
  }, [deposits, withdrawals, citizenName, currentUser]);

  const handleWithdrawSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amount = Number(withdrawAmount);
    if (!Number.isInteger(amount) || amount < 1000) {
      showToast('Nominal penarikan minimal Rp 1.000.', 'error');
      return;
    }
    if (amount > citizenSummary.availableBalance) {
      showToast('Nominal melebihi saldo terverifikasi yang dapat ditarik.', 'error');
      return;
    }
    if (withdrawMethod === 'TRANSFER' && !withdrawAccount.trim()) {
      showToast('Masukkan nomor rekening / e-wallet tujuan transfer.', 'error');
      return;
    }

    setIsWithdrawing(true);
    try {
      const ok = await createWithdrawal({
        facility_id: Number(facilityId),
        amount_idr: amount,
        method: withdrawMethod,
        account_info: withdrawAccount.trim(),
        notes: withdrawNotes.trim(),
      });
      if (ok) {
        setWithdrawAmount('');
        setWithdrawAccount('');
        setWithdrawNotes('');
      }
    } finally {
      setIsWithdrawing(false);
    }
  };

  const handleDepositSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isDepositing) return;
    if (!citizenName.trim() || !weightKg || Number(weightKg) <= 0) {
      showToast('Lengkapi nama penyetor dan berat sampah (kg)!', 'error');
      return;
    }
    if (!proofImage) {
      showToast('Foto sampah / bukti setoran wajib diunggah!', 'error');
      return;
    }

    setIsDepositing(true);
    try {
      const ok = await createDeposit({
        citizen_name: citizenName.trim(),
        facility_id: Number(facilityId),
        waste_category: wasteCategory,
        weight_kg: Number(weightKg),
        estimated_value_idr: estimatedValue,
        notes,
        proof_image: proofImage,
      });

      if (ok) {
        setWeightKg('');
        setNotes('');
        setProofImage(null);
      }
    } finally {
      setIsDepositing(false);
    }
  };

  const handleProofImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('File harus berupa gambar (JPG, PNG, WEBP).', 'error');
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const img = new Image();
      img.onload = () => {
        const maxDim = 1280;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          setProofImage(reader.result as string);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const compressed = canvas.toDataURL('image/jpeg', 0.78);
        if (compressed.length > 2_400_000) {
          showToast('Ukuran foto masih terlalu besar setelah kompresi. Gunakan foto lain.', 'error');
          e.target.value = '';
          return;
        }
        setProofImage(compressed);
      };
      img.onerror = () => {
        showToast('Gagal membaca file gambar.', 'error');
        e.target.value = '';
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  const addWeightPreset = (kg: number) => {
    const current = Number(weightKg) || 0;
    setWeightKg(String(Number((current + kg).toFixed(1))));
  };

  if (activeMenu === 'public-deposit') {
    const activeBinCode = selectedWasteType?.code || 'ALL';
    return (
      <div className="space-y-5 sm:space-y-6">
        {/* KARTU SALDO TABUNGAN SAMPAH WARGA */}
        <div className="bg-gradient-to-r from-[#064E3B] to-[#047857] rounded-3xl p-4 sm:p-6 text-white shadow-md grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5 items-center">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center space-x-3.5 min-w-0">
              <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
                <Wallet className="w-5 h-5 sm:w-6 sm:h-6 text-[#34D399]" />
              </div>
              <div className="min-w-0">
                <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-200 block truncate">
                  Saldo Tabungan ({citizenName})
                </span>
                <p className="text-2xl sm:text-3xl font-extrabold">
                  Rp {citizenSummary.totalBalance.toLocaleString('id-ID')}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveMenu('public-withdraw')}
              className="md:hidden px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-bold text-white inline-flex items-center gap-1 shrink-0 active:scale-95 transition cursor-pointer"
            >
              <span>Tarik</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="bg-emerald-950/40 rounded-2xl p-3.5 border border-emerald-400/20 text-xs space-y-1">
            <div className="flex justify-between">
              <span className="text-emerald-200">Saldo Terverifikasi:</span>
              <span className="font-extrabold text-[#34D399]">
                Rp {citizenSummary.verifiedBalance.toLocaleString('id-ID')}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-emerald-200">Menunggu Verifikasi:</span>
              <span className="font-extrabold text-amber-300">
                Rp {citizenSummary.pendingBalance.toLocaleString('id-ID')}
              </span>
            </div>
          </div>

          <div className="bg-emerald-950/40 rounded-2xl p-3.5 border border-emerald-400/20 text-xs space-y-1">
            <div className="flex justify-between">
              <span className="text-emerald-200">Total Sampah Disetor:</span>
              <span className="font-extrabold text-white">{citizenSummary.totalWeight} Kg</span>
            </div>
            <div className="flex justify-between">
              <span className="text-emerald-200">Jumlah Transaksi:</span>
              <span className="font-extrabold text-white">{citizenSummary.count} Setoran</span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-2xl p-6 border border-stone-200/80 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-stone-100 pb-4 mb-5">
            <div>
              <h2 className="text-lg font-extrabold text-[#1E293B]">
                Form Setor Sampah Daur Ulang (Bank Sampah)
              </h2>
              <p className="text-xs text-stone-500">
                Sistem otomatis menghitung estimasi tabungan rupiah &amp; menyimpan riwayat setoran
              </p>
            </div>
            <SortedBinsIllustration activeCode={activeBinCode} className="w-44 h-20" />
          </div>

          <form onSubmit={handleDepositSubmit} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-bold text-stone-700 mb-1.5">Nama Warga / Pengepul</label>
                <input
                  type="text"
                  required
                  readOnly={currentUser?.role === 'CITIZEN'}
                  value={citizenName}
                  onChange={(e) => setCitizenName(e.target.value)}
                  className={`w-full border border-stone-200 rounded-xl px-3.5 py-3 font-semibold ${
                    currentUser?.role === 'CITIZEN'
                      ? 'bg-stone-100 text-stone-600 cursor-not-allowed'
                      : 'bg-[#FAFAF9] text-[#1E293B]'
                  }`}
                />
              </div>

              <div>
                <label className="block font-bold text-stone-700 mb-1.5">
                  Tujuan Bank Sampah / TPS 3R
                </label>
                <select
                  value={facilityId}
                  onChange={(e) => setFacilityId(e.target.value)}
                  className="w-full bg-[#FAFAF9] border border-stone-200 rounded-xl px-3.5 py-3 font-semibold text-[#1E293B]"
                >
                  {facilities.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name} ({f.district})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-bold text-stone-700 mb-1.5">Jenis Sampah Terpilah</label>
                <select
                  value={wasteCategory}
                  onChange={(e) => setWasteCategory(e.target.value)}
                  className="w-full bg-[#FAFAF9] border border-stone-200 rounded-xl px-3.5 py-3 font-semibold text-[#1E293B]"
                >
                  {wasteTypes.map((wt) => (
                    <option key={wt.id} value={wt.name}>
                      {wt.name} (Rp {wt.price_per_kg.toLocaleString('id-ID')}/kg)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                  <label className="font-bold text-stone-700">Berat Sampah (Kg)</label>
                  <div className="flex flex-wrap gap-1.5">
                    {[1, 5, 10, 25].map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => addWeightPreset(preset)}
                        className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-[#064E3B] font-bold text-[11px] border border-emerald-200 active:scale-95 transition cursor-pointer"
                      >
                        +{preset} kg
                      </button>
                    ))}
                    {weightKg && (
                      <button
                        type="button"
                        onClick={() => setWeightKg('')}
                        className="px-2 py-1 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-600 font-bold text-[11px] active:scale-95 transition cursor-pointer"
                      >
                        Reset
                      </button>
                    )}
                  </div>
                </div>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.1"
                  min="0.1"
                  required
                  value={weightKg}
                  onChange={(e) => setWeightKg(e.target.value)}
                  placeholder="Contoh: 12.5"
                  className="w-full bg-[#FAFAF9] border border-stone-200 rounded-xl px-3.5 py-3 text-sm font-extrabold text-[#1E293B]"
                />
              </div>
            </div>

            <div>
              <label className="block font-bold text-stone-700 mb-1.5">Catatan (Opsional)</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Misal: Botol PET sudah bersih & dipress"
                className="w-full bg-[#FAFAF9] border border-stone-200 rounded-xl px-3.5 py-2.5"
              />
            </div>

            <div>
              <label className="block font-bold text-stone-700 mb-1.5">
                Foto Sampah / Bukti Setoran <span className="text-rose-600">*</span>{' '}
                <span className="text-xs font-normal text-stone-500">(Wajib, Maks 1.5 MB)</span>
              </label>
              {!proofImage ? (
                <label className="flex items-center justify-center gap-2.5 w-full bg-[#FAFAF9] hover:bg-emerald-50/50 border-2 border-dashed border-stone-300 hover:border-emerald-400 rounded-xl px-4 py-4 cursor-pointer transition">
                  <Camera className="w-5 h-5 text-emerald-700" />
                  <span className="text-xs sm:text-sm font-semibold text-stone-600">
                    Pilih atau Ambil Foto Sampah
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleProofImageChange}
                    className="hidden"
                  />
                </label>
              ) : (
                <div className="relative inline-block">
                  <img
                    src={proofImage}
                    alt="Preview bukti setoran"
                    className="h-32 w-auto rounded-xl border border-stone-200 object-cover shadow-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setProofImage(null)}
                    title="Hapus foto"
                    className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-rose-600 text-white flex items-center justify-center shadow hover:bg-rose-700 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center space-x-3">
                <div className="w-11 h-11 rounded-2xl bg-[#064E3B] text-white flex items-center justify-center shrink-0">
                  <Wallet className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[11px] font-bold text-[#064E3B] uppercase block">
                    Estimasi Nilai Tabungan Rupiah
                  </span>
                  <span className="text-xs text-emerald-800">
                    Tarif Rp {(selectedWasteType?.price_per_kg || 0).toLocaleString('id-ID')}/kg
                  </span>
                </div>
              </div>
              <div className="text-left sm:text-right">
                <span className="text-2xl font-extrabold text-[#064E3B]">
                  Rp {estimatedValue.toLocaleString('id-ID')}
                </span>
              </div>
            </div>

            <button
              type="submit"
              disabled={isDepositing}
              className="w-full py-3.5 bg-[#D97706] hover:bg-amber-600 disabled:opacity-60 text-white font-extrabold text-sm rounded-2xl shadow-md active:scale-[0.98] transition-all cursor-pointer"
            >
              {isDepositing ? 'Menyimpan Setoran...' : 'Simpan Setoran Sampah'}
            </button>
          </form>
        </div>

        {/* DEPOSIT HISTORY */}
        <div className="bg-white rounded-2xl p-5 border border-stone-200/80 shadow-xs space-y-4">
          <h3 className="text-base font-extrabold text-[#1E293B]">Riwayat Setoran ({deposits.length})</h3>
          {deposits.length === 0 ? (
            <p className="text-xs text-stone-400 py-6 text-center">Belum ada riwayat setoran.</p>
          ) : (
            <div className="space-y-3 max-h-[460px] overflow-y-auto pr-1">
              {deposits.map((dep) => (
                <div
                  key={dep.id}
                  className="p-4 rounded-2xl bg-[#FAFAF9] border border-stone-200/80 space-y-1.5"
                >
                  <div className="flex justify-between items-center text-[11px]">
                    <span className="font-bold text-[#064E3B]">{dep.deposit_code}</span>
                    <span className="text-stone-400">{dep.deposit_date}</span>
                  </div>
                  <p className="text-xs font-bold text-[#1E293B]">{dep.facility_name}</p>
                  <p className="text-[11px] text-stone-500">
                    {dep.citizen_name} • {dep.waste_category} (<b>{dep.weight_kg} kg</b>)
                  </p>
                  <div className="pt-2 flex justify-between items-center border-t border-stone-200/70">
                    <span className="text-xs font-extrabold text-[#10B981]">
                      + Rp {Number(dep.estimated_value_idr).toLocaleString('id-ID')}
                    </span>
                    <span
                      className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                        dep.status === 'Ditolak'
                          ? 'bg-red-100 text-red-900'
                          : dep.status === 'Tercatat'
                          ? 'bg-amber-100 text-amber-900'
                          : 'bg-emerald-100 text-emerald-900'
                      }`}
                    >
                      {dep.status}
                    </span>
                  </div>
                  {dep.status === 'Ditolak' && dep.rejection_reason && (
                    <div className="text-[11px] text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5">
                      Alasan ditolak: {dep.rejection_reason}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
        </div>
      </div>
    );
  }

  if (activeMenu === 'public-withdraw') {
    const quickAmounts = [10000, 25000, 50000];
    const draftWithdrawNum = Math.max(0, Number(withdrawAmount) || 0);
    const remainingAfterWithdraw = Math.max(0, citizenSummary.availableBalance - draftWithdrawNum);
    const mq = mutationSearch.trim().toLowerCase();
    const visibleWithdrawals =
      mutationFilter === 'DEPOSIT'
        ? []
        : withdrawals.filter(
            (w) =>
              !mq ||
              w.withdrawal_code.toLowerCase().includes(mq) ||
              (w.facility_name || '').toLowerCase().includes(mq) ||
              w.method.toLowerCase().includes(mq) ||
              w.status.toLowerCase().includes(mq)
          );
    const visibleDeposits =
      mutationFilter === 'WITHDRAW'
        ? []
        : deposits.filter(
            (d) =>
              !mq ||
              d.deposit_code.toLowerCase().includes(mq) ||
              (d.facility_name || '').toLowerCase().includes(mq) ||
              d.waste_category.toLowerCase().includes(mq) ||
              d.status.toLowerCase().includes(mq)
          );

    return (
      <div className="space-y-5 sm:space-y-6">
        {/* KARTU DOMPET TABUNGAN WARGA (PALET SIMPAH: EMERALD + AMBER) */}
        <div className="bg-gradient-to-r from-[#064E3B] via-[#065F46] to-[#047857] rounded-3xl p-4 sm:p-6 text-white shadow-md grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-5 items-center relative overflow-hidden">
          <EcoHeroPatternSVG />
          <div className="flex items-center justify-between gap-3 relative z-10">
            <div className="flex items-center space-x-3.5 min-w-0">
              <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-amber-500/20 border border-amber-300/30 flex items-center justify-center shrink-0">
                <Landmark className="w-5 h-5 sm:w-6 sm:h-6 text-amber-300" />
              </div>
              <div className="min-w-0">
                <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-200 block truncate">
                  Saldo Siap Tarik ({citizenName})
                </span>
                <p className="text-2xl sm:text-3xl font-extrabold text-white">
                  Rp {citizenSummary.availableBalance.toLocaleString('id-ID')}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setActiveMenu('public-deposit')}
              className="md:hidden px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-bold text-white inline-flex items-center gap-1 shrink-0 active:scale-95 transition cursor-pointer"
            >
              <span>+ Setor</span>
            </button>
          </div>

          <div className="bg-emerald-950/40 rounded-2xl p-3.5 border border-emerald-400/20 text-xs space-y-1 relative z-10">
            <div className="flex justify-between gap-2">
              <span className="text-emerald-200">Sudah Dicairkan:</span>
              <span className="font-extrabold text-[#34D399]">
                Rp {citizenSummary.approvedWithdrawn.toLocaleString('id-ID')}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-emerald-200">Menunggu Persetujuan:</span>
              <span className="font-extrabold text-amber-300">
                Rp {citizenSummary.pendingWithdrawn.toLocaleString('id-ID')}
              </span>
            </div>
          </div>

          <div className="bg-emerald-950/40 rounded-2xl p-3.5 border border-emerald-400/20 text-xs space-y-1 relative z-10">
            <div className="flex justify-between gap-2">
              <span className="text-emerald-200">Belum Verifikasi Setoran:</span>
              <span className="font-extrabold text-white">
                Rp {citizenSummary.pendingBalance.toLocaleString('id-ID')}
              </span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-emerald-200">Total Riwayat Penarikan:</span>
              <span className="font-extrabold text-white">{withdrawals.length} Transaksi</span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* FORM PENARIKAN SALDO (2/3 DESKTOP) */}
          <div className="lg:col-span-2 bg-white rounded-2xl p-4 sm:p-6 border border-stone-200/80 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-stone-100 pb-4 mb-5">
              <div>
                <h2 className="text-lg font-extrabold text-[#1E293B]">
                  Form Pencairan Saldo Tabungan Sampah
                </h2>
                <p className="text-xs text-stone-500">
                  Tarik saldo terverifikasi secara tunai di Bank Sampah atau transfer rekening/e-wallet
                </p>
              </div>
              <div className="inline-flex items-center gap-2.5 px-3.5 py-2 rounded-2xl bg-[#064E3B] text-white shadow-xs self-start sm:self-auto shrink-0 border border-emerald-700/60">
                {withdrawMethod === 'TUNAI' ? (
                  <Banknote className="w-4 h-4 text-amber-300" />
                ) : (
                  <CreditCard className="w-4 h-4 text-[#34D399]" />
                )}
                <div className="leading-tight">
                  <span className="text-[9px] uppercase tracking-wider text-emerald-200 block font-bold">
                    Dompet Warga
                  </span>
                  <span className="text-xs font-extrabold">
                    {withdrawMethod === 'TUNAI' ? 'Tunai Loket' : 'Transfer Bank'}
                  </span>
                </div>
              </div>
            </div>

            <form onSubmit={handleWithdrawSubmit} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-stone-700 mb-1.5">
                  Pilih Metode Pencairan
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setWithdrawMethod('TUNAI')}
                    className={`p-3 sm:p-3.5 rounded-2xl border text-left transition-all active:scale-[0.98] cursor-pointer flex items-center gap-2.5 ${
                      withdrawMethod === 'TUNAI'
                        ? 'bg-[#064E3B] text-white border-[#064E3B] shadow-sm'
                        : 'bg-[#FAFAF9] text-stone-700 border-stone-200 hover:bg-stone-100'
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                        withdrawMethod === 'TUNAI'
                          ? 'bg-amber-400/20 text-amber-300'
                          : 'bg-white text-stone-600 border border-stone-200'
                      }`}
                    >
                      <Banknote className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-extrabold truncate">Ambil Tunai</p>
                      <p
                        className={`text-[10px] truncate ${
                          withdrawMethod === 'TUNAI' ? 'text-emerald-200' : 'text-stone-500'
                        }`}
                      >
                        Loket Bank Sampah
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setWithdrawMethod('TRANSFER')}
                    className={`p-3 sm:p-3.5 rounded-2xl border text-left transition-all active:scale-[0.98] cursor-pointer flex items-center gap-2.5 ${
                      withdrawMethod === 'TRANSFER'
                        ? 'bg-[#D97706] text-white border-[#D97706] shadow-sm'
                        : 'bg-[#FAFAF9] text-stone-700 border-stone-200 hover:bg-stone-100'
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                        withdrawMethod === 'TRANSFER'
                          ? 'bg-white/20 text-white'
                          : 'bg-white text-stone-600 border border-stone-200'
                      }`}
                    >
                      <CreditCard className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-extrabold truncate">Transfer</p>
                      <p
                        className={`text-[10px] truncate ${
                          withdrawMethod === 'TRANSFER' ? 'text-amber-100' : 'text-stone-500'
                        }`}
                      >
                        Rekening / E-Wallet
                      </p>
                    </div>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold text-stone-700 mb-1.5">
                    Lokasi Bank Sampah / TPS 3R
                  </label>
                  <select
                    value={facilityId}
                    onChange={(e) => setFacilityId(e.target.value)}
                    className="w-full bg-[#FAFAF9] border border-stone-200 rounded-xl px-3.5 py-3 font-semibold text-[#1E293B]"
                  >
                    {facilities.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name} ({f.district})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                    <label className="font-bold text-stone-700">Nominal Penarikan (Rp)</label>
                    <div className="flex flex-wrap gap-1">
                      {quickAmounts.map((amt) => (
                        <button
                          key={amt}
                          type="button"
                          disabled={citizenSummary.availableBalance < amt}
                          onClick={() => setWithdrawAmount(String(amt))}
                          className="px-2 py-0.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 disabled:opacity-40 text-[#064E3B] font-bold text-[10px] border border-emerald-200 active:scale-95 transition cursor-pointer"
                        >
                          {(amt / 1000).toLocaleString('id-ID')}rb
                        </button>
                      ))}
                      {citizenSummary.availableBalance >= 1000 && (
                        <button
                          type="button"
                          onClick={() => setWithdrawAmount(String(citizenSummary.availableBalance))}
                          className="px-2 py-0.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-[#D97706] font-bold text-[10px] border border-amber-200 active:scale-95 transition cursor-pointer"
                        >
                          Semua
                        </button>
                      )}
                      {withdrawAmount && (
                        <button
                          type="button"
                          onClick={() => setWithdrawAmount('')}
                          className="px-2 py-0.5 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-600 font-bold text-[10px] active:scale-95 transition cursor-pointer"
                        >
                          Reset
                        </button>
                      )}
                    </div>
                  </div>
                  <input
                    type="number"
                    inputMode="numeric"
                    min="1000"
                    step="500"
                    required
                    value={withdrawAmount}
                    onChange={(e) => setWithdrawAmount(e.target.value)}
                    placeholder="Minimal Rp 1.000"
                    className="w-full bg-[#FAFAF9] border border-stone-200 rounded-xl px-3.5 py-3 text-sm font-extrabold text-[#1E293B]"
                  />
                </div>
              </div>

              {withdrawMethod === 'TRANSFER' && (
                <div>
                  <label className="block font-bold text-stone-700 mb-1.5">
                    Nomor Rekening / E-Wallet Tujuan
                  </label>
                  <input
                    type="text"
                    required
                    value={withdrawAccount}
                    onChange={(e) => setWithdrawAccount(e.target.value)}
                    placeholder="Contoh: BRI 1234-5678-90 a.n. Siti / DANA 0812xxx"
                    className="w-full bg-[#FAFAF9] border border-stone-200 rounded-xl px-3.5 py-3 font-semibold text-[#1E293B]"
                  />
                </div>
              )}

              <div>
                <label className="block font-bold text-stone-700 mb-1.5">Catatan (Opsional)</label>
                <input
                  type="text"
                  value={withdrawNotes}
                  onChange={(e) => setWithdrawNotes(e.target.value)}
                  placeholder="Misal: Ambil tunai hari Jumat pagi"
                  className="w-full bg-[#FAFAF9] border border-stone-200 rounded-xl px-3.5 py-2.5"
                />
              </div>

              {/* RINGKASAN PENCAIRAN */}
              <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center space-x-3">
                  <div className="w-11 h-11 rounded-2xl bg-[#064E3B] text-amber-300 flex items-center justify-center shrink-0">
                    <Wallet className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="text-[11px] font-bold text-[#064E3B] uppercase block">
                      Ringkasan Pengajuan Pencairan
                    </span>
                    <span className="text-xs text-emerald-800">
                      Sisa saldo siap tarik setelah penarikan:{' '}
                      <b className="text-[#064E3B]">
                        Rp {remainingAfterWithdraw.toLocaleString('id-ID')}
                      </b>
                    </span>
                  </div>
                </div>
                <div className="text-left sm:text-right">
                  <span className="text-2xl font-extrabold text-[#064E3B]">
                    Rp {draftWithdrawNum.toLocaleString('id-ID')}
                  </span>
                </div>
              </div>

              <button
                type="submit"
                disabled={isWithdrawing || citizenSummary.availableBalance < 1000}
                className="w-full py-3.5 bg-[#064E3B] hover:bg-emerald-950 disabled:opacity-45 text-white font-extrabold text-sm rounded-2xl shadow-md active:scale-[0.98] transition-all cursor-pointer"
              >
                {isWithdrawing ? 'Mengirim Pengajuan...' : 'Ajukan Penarikan Saldo'}
              </button>
            </form>
          </div>

          {/* RIWAYAT MUTASI SALDO (1/3 DESKTOP) */}
          <div className="bg-white rounded-2xl p-4 sm:p-5 border border-stone-200/80 shadow-xs space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-extrabold text-[#1E293B]">
                Riwayat Mutasi ({deposits.length + withdrawals.length})
              </h3>
            </div>

            <div className="grid grid-cols-3 gap-1.5 bg-stone-100 p-1 rounded-xl">
              {[
                { id: 'ALL' as const, label: 'Semua' },
                { id: 'WITHDRAW' as const, label: 'Penarikan' },
                { id: 'DEPOSIT' as const, label: 'Setoran' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setMutationFilter(tab.id)}
                  className={`py-1.5 px-2 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                    mutationFilter === tab.id
                      ? 'bg-[#064E3B] text-white shadow-2xs'
                      : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={mutationSearch}
                onChange={(e) => setMutationSearch(e.target.value)}
                placeholder="Cari kode, fasilitas, atau kategori..."
                className="w-full pl-8 pr-3 py-2 bg-[#FAFAF9] border border-stone-200 rounded-xl text-[11px] font-medium focus:outline-none focus:border-[#10B981]"
              />
            </div>

            {visibleWithdrawals.length === 0 && visibleDeposits.length === 0 ? (
              <p className="text-xs text-stone-400 py-8 text-center">Belum ada data mutasi saldo.</p>
            ) : (
              <div className="space-y-3 max-h-[480px] overflow-y-auto pr-1">
                {visibleWithdrawals.map((w) => (
                  <div
                    key={`w-${w.id}`}
                    className="p-4 rounded-2xl bg-amber-50/50 border border-amber-200/80 space-y-1.5"
                  >
                    <div className="flex justify-between items-center text-[11px]">
                      <span className="font-bold text-[#D97706] inline-flex items-center gap-1">
                        <ArrowUpRight className="w-3.5 h-3.5 text-[#D97706]" />
                        {w.withdrawal_code}
                      </span>
                      <span className="text-stone-500 font-semibold">{w.method}</span>
                    </div>
                    <p className="text-xs font-bold text-[#1E293B]">
                      {w.facility_name || 'Bank Sampah'}
                    </p>
                    {w.account_info && (
                      <p className="text-[11px] text-stone-500 truncate">{w.account_info}</p>
                    )}
                    <div className="pt-2 flex justify-between items-center border-t border-amber-200/60">
                      <span className="text-xs font-extrabold text-rose-600">
                        - Rp {Number(w.amount_idr).toLocaleString('id-ID')}
                      </span>
                      <span
                        className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                          w.status === 'Disetujui'
                            ? 'bg-emerald-100 text-emerald-900'
                            : w.status === 'Ditolak'
                            ? 'bg-red-100 text-red-900'
                            : 'bg-amber-100 text-amber-900'
                        }`}
                      >
                        {w.status}
                      </span>
                    </div>
                  </div>
                ))}

                {visibleDeposits.map((dep) => (
                  <div
                    key={`d-${dep.id}`}
                    className="p-4 rounded-2xl bg-[#FAFAF9] border border-stone-200/80 space-y-1.5"
                  >
                    <div className="flex justify-between items-center text-[11px]">
                      <span className="font-bold text-[#064E3B] inline-flex items-center gap-1">
                        <ArrowDownLeft className="w-3.5 h-3.5 text-[#10B981]" />
                        {dep.deposit_code}
                      </span>
                      <span className="text-stone-400">{dep.deposit_date}</span>
                    </div>
                    <p className="text-xs font-bold text-[#1E293B]">{dep.facility_name}</p>
                    <p className="text-[11px] text-stone-500">
                      {dep.waste_category} (<b>{dep.weight_kg} kg</b>)
                    </p>
                    <div className="pt-2 flex justify-between items-center border-t border-stone-200/70">
                      <span className="text-xs font-extrabold text-[#10B981]">
                        + Rp {Number(dep.estimated_value_idr).toLocaleString('id-ID')}
                      </span>
                      <span
                        className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                          dep.status === 'Ditolak'
                            ? 'bg-red-100 text-red-900'
                            : dep.status === 'Tercatat'
                            ? 'bg-amber-100 text-amber-900'
                            : 'bg-emerald-100 text-emerald-900'
                        }`}
                      >
                        {dep.status}
                      </span>
                    </div>
                    {dep.status === 'Ditolak' && dep.rejection_reason && (
                      <div className="text-[11px] text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-2.5 py-1.5">
                        Alasan ditolak: {dep.rejection_reason}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (activeMenu === 'public-edu') {
    const eduCards = [
      {
        code: 'ORG' as const,
        badge: 'Tong Hijau • Organik',
        badgeClass: 'bg-[#10B981]',
        cardClass: 'bg-emerald-50 border-emerald-200',
        titleClass: 'text-emerald-950',
        bodyClass: 'text-emerald-900/85',
        actionClass: 'text-emerald-800 border-emerald-200/70',
        Icon: Leaf,
        iconClass: 'text-[#10B981]',
        title: 'Sampah Mudah Terurai',
        examples: 'Sisa makanan, kulit buah, potongan sayuran, tulang ikan, dan daun kering.',
        action: 'Aksi 3R: Olah menjadi kompos padat/eco-enzyme atau pakan maggot BSF.',
      },
      {
        code: 'ANORG' as const,
        badge: 'Tong Kuning • Anorganik',
        badgeClass: 'bg-[#D97706]',
        cardClass: 'bg-amber-50 border-amber-200',
        titleClass: 'text-amber-950',
        bodyClass: 'text-amber-900/85',
        actionClass: 'text-amber-900 border-amber-200/70',
        Icon: Recycle,
        iconClass: 'text-[#D97706]',
        title: 'Sampah Bernilai Ekonomis',
        examples: 'Botol plastik PET, kardus paket, kertas HVS, kaleng minuman, dan kaca.',
        action: 'Aksi 3R: Kumpulkan bersih & setor ke Bank Sampah untuk ditukar saldo tabungan.',
      },
      {
        code: 'B3' as const,
        badge: 'Tong Merah • Limbah B3',
        badgeClass: 'bg-red-600',
        cardClass: 'bg-red-50 border-red-200',
        titleClass: 'text-red-950',
        bodyClass: 'text-red-900/85',
        actionClass: 'text-red-800 border-red-200/70',
        Icon: ShieldCheck,
        iconClass: 'text-red-600',
        title: 'Bahan Berbahaya & Beracun',
        examples: 'Baterai bekas, lampu neon/LED rusak, kaleng aerosol, dan limbah elektronik.',
        action: 'Aksi 3R: Pisahkan dalam wadah tertutup & serahkan ke titik dropbox B3 DLH.',
      },
    ];

    const visibleCards =
      eduFilter === 'ALL' ? eduCards : eduCards.filter((c) => c.code === eduFilter);

    return (
      <div className="bg-white rounded-2xl p-4 sm:p-8 border border-stone-200/80 shadow-xs space-y-5 sm:space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-stone-100 pb-5 sm:pb-6">
          <div className="max-w-xl">
            <span className="text-xs font-bold text-[#10B981] uppercase tracking-wider">
              Edukasi Masyarakat Demak
            </span>
            <h2 className="text-lg sm:text-xl font-extrabold text-[#1E293B] mt-1">
              Panduan Pemilahan Sampah 3R (Reduce, Reuse, Recycle)
            </h2>
            <p className="text-xs text-stone-500 mt-1 leading-relaxed">
              Memilah sampah sejak dari rumah tangga memudahkan petugas DLH dan Bank Sampah dalam
              mendaur ulang serta mengurangi timbunan di TPA Candisari.
            </p>
          </div>
          <SortedBinsIllustration activeCode={eduFilter} className="w-60 sm:w-72 h-24 sm:h-28 self-center md:self-auto" />
        </div>

        {/* INTERACTIVE CATEGORY FILTER PILLS */}
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'ALL' as const, label: 'Semua Tong (3)' },
            { id: 'ORG' as const, label: 'Organik (Hijau)' },
            { id: 'ANORG' as const, label: 'Anorganik (Kuning)' },
            { id: 'B3' as const, label: 'Limbah B3 (Merah)' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setEduFilter(tab.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-bold border active:scale-95 transition cursor-pointer ${
                eduFilter === tab.id
                  ? 'bg-[#064E3B] text-white border-[#064E3B] shadow-xs'
                  : 'bg-[#FAFAF9] text-stone-600 border-stone-200 hover:bg-stone-100'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className={`grid grid-cols-1 ${visibleCards.length > 1 ? 'md:grid-cols-3' : ''} gap-4 sm:gap-6`}>
          {visibleCards.map((card) => {
            const Icon = card.Icon;
            return (
              <div key={card.code} className={`p-5 sm:p-6 rounded-2xl border space-y-3 ${card.cardClass}`}>
                <div className="flex items-center justify-between">
                  <span className={`px-3 py-1 rounded-full text-white text-xs font-extrabold ${card.badgeClass}`}>
                    {card.badge}
                  </span>
                  <Icon className={`w-5 h-5 ${card.iconClass}`} />
                </div>
                <h3 className={`text-base font-extrabold ${card.titleClass}`}>{card.title}</h3>
                <p className={`text-xs leading-relaxed ${card.bodyClass}`}>
                  <b>Contoh:</b> {card.examples}
                </p>
                <div className={`pt-2 text-[11px] font-bold border-t ${card.actionClass}`}>
                  {card.action}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // DEFAULT: DIRECTORY & MAP
  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="bg-gradient-to-r from-[#064E3B] to-[#10B981] rounded-3xl p-4 sm:p-6 text-white shadow-md flex flex-col md:flex-row items-center justify-between gap-4 sm:gap-6 relative overflow-hidden">
        <EcoHeroPatternSVG />
        <div className="relative z-10 space-y-1.5 sm:space-y-2 max-w-xl">
          <span className="inline-flex items-center space-x-1.5 bg-amber-500/20 border border-amber-300/30 text-amber-200 text-[11px] sm:text-xs font-bold px-3 py-1 rounded-full">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Gerakan Demak Bersih &amp; Hijau</span>
          </span>
          <h2 className="text-lg sm:text-2xl font-extrabold leading-snug">
            Tukar Sampah Terpilah Menjadi Tabungan Berkah
          </h2>
          <p className="text-xs sm:text-sm text-emerald-100 leading-relaxed">
            Temukan lokasi TPA, TPS 3R, dan Bank Sampah mitra resmi DLH di Kabupaten Demak lengkap
            dengan jam layanan dan kapasitas tersedia.
          </p>
        </div>
        <div className="hidden md:block relative z-10 bg-white/95 rounded-2xl p-3 shadow-md">
          <SortedBinsIllustration className="w-64 h-24" />
        </div>
      </div>

      {/* LIVE PUBLIC FLEET PROGRESS (WITHOUT DRIVER PERSONAL DATA) */}
      <div className="bg-white rounded-2xl p-4 sm:p-5 border border-stone-200/80 shadow-xs space-y-3 min-w-0 overflow-hidden">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center space-x-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-[#10B981] flex items-center justify-center shrink-0">
              <Truck className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm font-extrabold text-[#1E293B] truncate">
                Pantauan Armada Angkut Live
              </h3>
              <p className="text-[11px] text-stone-500 truncate">
                Rute &amp; tahap pengangkutan armada DLH yang sedang bertugas
              </p>
            </div>
          </div>
          <span className="text-[11px] font-bold bg-emerald-50 text-[#064E3B] px-2.5 sm:px-3 py-1 rounded-full border border-emerald-200 shrink-0">
            {activeTrips.length} Aktif
          </span>
        </div>

        {activeTrips.length === 0 ? (
          <div className="p-3.5 rounded-xl bg-[#FAFAF9] border border-stone-200/70 text-xs text-stone-500 text-center">
            Saat ini belum ada armada yang sedang dalam perjalanan aktif.
          </div>
        ) : (
          <div className="flex overflow-x-auto snap-x snap-mandatory gap-3 pb-1 md:grid md:grid-cols-2 lg:grid-cols-3 md:overflow-visible">
            {activeTrips.map((trip) => (
              <div
                key={trip.driver_id}
                className="min-w-[270px] sm:min-w-[300px] md:min-w-0 snap-start shrink-0 p-4 rounded-2xl bg-gradient-to-b from-white to-emerald-50/40 border border-emerald-200/90 shadow-2xs space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div
                      className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                        trip.current_step === 4
                          ? 'bg-emerald-100 text-[#059669]'
                          : 'bg-[#064E3B] text-white'
                      }`}
                    >
                      <Truck className="w-4 h-4" />
                    </div>
                    <span className="text-xs font-extrabold text-[#1E293B] truncate">
                      {trip.vehicle_number}
                    </span>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-0.5 rounded-full text-white shrink-0 ${
                      trip.current_step === 4 ? 'bg-[#10B981]' : 'bg-[#D97706]'
                    }`}
                  >
                    {trip.current_step < 4 && <span className="w-1.5 h-1.5 rounded-full bg-white animate-pulse" />}
                    {trip.status_label}
                  </span>
                </div>
                <div className="px-2.5 py-1.5 rounded-xl bg-emerald-50/80 border border-emerald-200/60 text-[11px] font-semibold text-[#064E3B] truncate">
                  {trip.origin_location} → {trip.destination}
                </div>
                <TripMiniTimeline currentStep={trip.current_step} />
              </div>
            ))}
          </div>
        )}
      </div>

      {/* MOBILE VIEW SWITCHER: PETA VS DAFTAR */}
      <div className="lg:hidden grid grid-cols-2 bg-white p-1.5 rounded-2xl border border-stone-200 shadow-2xs">
        <button
          type="button"
          onClick={() => setMobileMapView('map')}
          className={`py-2.5 px-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
            mobileMapView === 'map'
              ? 'bg-[#064E3B] text-white shadow-xs'
              : 'text-stone-600 hover:bg-stone-50'
          }`}
        >
          <MapPin className="w-3.5 h-3.5" />
          <span>Peta Interaktif</span>
        </button>
        <button
          type="button"
          onClick={() => setMobileMapView('list')}
          className={`py-2.5 px-3 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
            mobileMapView === 'list'
              ? 'bg-[#064E3B] text-white shadow-xs'
              : 'text-stone-600 hover:bg-stone-50'
          }`}
        >
          <List className="w-3.5 h-3.5" />
          <span>Daftar Lokasi ({facilities.length})</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 min-w-0">
        <div
          className={`lg:col-span-2 min-w-0 bg-white rounded-2xl border border-stone-200/80 shadow-xs overflow-hidden flex-col ${
            mobileMapView === 'map' ? 'flex' : 'hidden lg:flex'
          }`}
        >
          <div className="p-4 sm:p-5 border-b border-stone-100 flex items-center justify-between gap-3">
            <div>
              <h3 className="text-sm sm:text-base font-extrabold text-[#1E293B]">
                Peta Lokasi TPA / TPS 3R / Bank Sampah Demak
              </h3>
              <p className="text-xs text-stone-500">
                Ketuk titik atau pilih lokasi di bawah untuk melihat detail &amp; kapasitas
              </p>
            </div>
            <span className="text-[11px] sm:text-xs font-bold bg-emerald-50 text-[#064E3B] px-2.5 sm:px-3 py-1 rounded-full border border-emerald-200 shrink-0">
              {facilities.length} Lokasi
            </span>
          </div>

          {/* MOBILE QUICK FACILITY PILLS */}
          <div className="lg:hidden flex overflow-x-auto gap-2 px-3.5 py-2.5 bg-stone-50/90 border-b border-stone-100">
            {facilities.map((f) => {
              const isSelected = activeFacility?.id === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setSelectedFacilityId(f.id)}
                  className={`shrink-0 px-3 py-1.5 rounded-full text-[11px] font-bold border active:scale-95 transition cursor-pointer ${
                    isSelected
                      ? 'bg-[#064E3B] text-white border-[#064E3B] shadow-xs'
                      : 'bg-white text-stone-700 border-stone-200 hover:bg-stone-100'
                  }`}
                >
                  {f.district} • {f.name.split(' ').slice(0, 2).join(' ')}
                </button>
              );
            })}
          </div>

          <div className="flex-1 flex flex-col">
            <FacilityLeafletMap
              facilities={facilities}
              selectedFacilityId={activeFacility?.id || selectedFacilityId}
              onSelectFacility={setSelectedFacilityId}
            />

            {activeFacility && (
              <div className="bg-stone-50/90 border-t border-stone-200/80 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <span className="text-[11px] font-bold text-[#10B981]">
                    Koordinat: {activeFacility.coords} • Jam Buka: {activeFacility.operating_hours}
                  </span>
                  <h4 className="text-sm font-extrabold text-[#1E293B]">{activeFacility.name}</h4>
                  <p className="text-xs text-stone-500">
                    Menerima: <b className="text-stone-700">{activeFacility.accepted_wastes}</b>
                  </p>
                </div>
                <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 shrink-0">
                  <a
                    href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(activeFacility.coords)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="bg-white hover:bg-stone-100 text-[#064E3B] border border-stone-200 font-bold text-xs px-3.5 py-3 sm:py-2.5 rounded-xl inline-flex items-center justify-center gap-1.5 shadow-2xs active:scale-95 transition"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Google Maps</span>
                  </a>
                  <button
                    onClick={() => {
                      setFacilityId(String(activeFacility.id));
                      setActiveMenu('public-deposit');
                    }}
                    className="bg-[#D97706] hover:bg-amber-600 text-white font-bold text-xs px-4 py-3 sm:py-2.5 rounded-xl shadow-xs active:scale-95 transition cursor-pointer"
                  >
                    Setor ke Lokasi Ini →
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* DIRECTORY LIST */}
        <div
          className={`min-w-0 bg-white rounded-2xl p-4 sm:p-5 border border-stone-200/80 shadow-xs space-y-4 ${
            mobileMapView === 'list' ? 'block' : 'hidden lg:block'
          }`}
        >
          <h3 className="text-base font-extrabold text-[#1E293B]">Direktori Fasilitas Demak</h3>
          <div className="space-y-3">
            {facilities.map((f) => {
              const isOverload = f.current_load_ton > f.capacity_ton;
              const available = Math.max(0, f.capacity_ton - f.current_load_ton).toFixed(1);
              return (
                <div
                  key={f.id}
                  onClick={() => {
                    setSelectedFacilityId(f.id);
                    setMobileMapView('map');
                  }}
                  className={`p-3.5 rounded-2xl border cursor-pointer active:scale-[0.98] transition-all ${
                    activeFacility?.id === f.id
                      ? 'border-[#10B981] bg-emerald-50/60'
                      : 'border-stone-200/80 hover:border-stone-300 bg-[#FAFAF9]'
                  }`}
                >
                  <div className="flex justify-between items-center">
                    <span className="text-[10px] font-bold text-[#064E3B] bg-emerald-100 px-2.5 py-0.5 rounded-full">
                      Kec. {f.district}
                    </span>
                    <span className="text-[11px] text-stone-500 font-semibold">{f.operating_hours}</span>
                  </div>
                  <h4 className="font-bold text-xs text-[#1E293B] mt-1.5">{f.name}</h4>
                  <p className="text-[11px] text-stone-500 mt-0.5">{f.address}</p>
                  <div className="flex items-center justify-between gap-2 mt-1.5">
                    <p
                      className={`text-[11px] font-semibold ${
                        isOverload ? 'text-red-600' : 'text-[#10B981]'
                      }`}
                    >
                      {isOverload
                        ? `Status: OVERLOAD (+${(f.current_load_ton - f.capacity_ton).toFixed(1)} Ton)`
                        : `Kapasitas Tersedia: ${available} Ton`}
                    </p>
                    <span className="lg:hidden text-[11px] font-bold text-[#064E3B]">
                      Lihat di Peta →
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
