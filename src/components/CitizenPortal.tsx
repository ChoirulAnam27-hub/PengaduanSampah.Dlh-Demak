import React, { useEffect, useMemo, useState } from 'react';
import { MapPin, Recycle, Wallet, Sparkles, Leaf, ShieldCheck, Truck } from 'lucide-react';
import { useSimpah } from '../context/SimpahContext';
import { EcoHeroPatternSVG, SortedBinsIllustration } from './EcoIllustrations';
import { TripMiniTimeline } from './TripTimeline';

export const CitizenPortal: React.FC = () => {
  const { currentUser, activeMenu, setActiveMenu, facilities, deposits, activeTrips, wasteTypes, withdrawals, createDeposit, createWithdrawal, showToast } =
    useSimpah();

  const [selectedFacilityId, setSelectedFacilityId] = useState<number>(facilities[1]?.id || 1);
  const [citizenName, setCitizenName] = useState(currentUser?.name || 'Hj. Siti Aminah');
  const [facilityId, setFacilityId] = useState<string>(String(facilities[1]?.id || 2));
  const [wasteCategory, setWasteCategory] = useState<string>(wasteTypes[0]?.name || '');
  const [weightKg, setWeightKg] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [withdrawAmount, setWithdrawAmount] = useState<string>('');
  const [withdrawMethod, setWithdrawMethod] = useState<'TUNAI' | 'TRANSFER'>('TUNAI');
  const [withdrawAccount, setWithdrawAccount] = useState<string>('');
  const [withdrawNotes, setWithdrawNotes] = useState<string>('');
  const [isWithdrawing, setIsWithdrawing] = useState(false);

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
    const myDeposits = deposits.filter(
      (d) => d.citizen_name.toLowerCase() === citizenName.trim().toLowerCase()
    );
    const activeDeposits = myDeposits.filter((d) => d.status !== 'Ditolak');
    const grossTotalBalance = activeDeposits.reduce((s, d) => s + Number(d.estimated_value_idr), 0);
    const grossVerifiedBalance = activeDeposits
      .filter((d) => d.status === 'Selesai' || d.status === 'Terverifikasi')
      .reduce((s, d) => s + Number(d.estimated_value_idr), 0);
    const pendingBalance = grossTotalBalance - grossVerifiedBalance;
    const totalWeight = activeDeposits.reduce((s, d) => s + Number(d.weight_kg), 0);
    const approvedWithdrawn = withdrawals
      .filter((w) => w.status === 'Disetujui')
      .reduce((s, w) => s + Number(w.amount_idr), 0);
    const withdrawnTotal = withdrawals
      .filter((w) => w.status === 'Menunggu' || w.status === 'Disetujui')
      .reduce((s, w) => s + Number(w.amount_idr), 0);
    const totalBalance = Math.max(0, grossTotalBalance - approvedWithdrawn);
    const verifiedBalance = Math.max(0, grossVerifiedBalance - approvedWithdrawn);
    const availableBalance = Math.max(0, grossVerifiedBalance - withdrawnTotal);

    return {
      totalBalance,
      verifiedBalance,
      pendingBalance,
      withdrawnTotal,
      availableBalance,
      totalWeight: totalWeight.toFixed(1),
      count: activeDeposits.length,
    };
  }, [deposits, withdrawals, citizenName]);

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
    if (!citizenName.trim() || !weightKg || Number(weightKg) <= 0) {
      showToast('Lengkapi nama penyetor dan berat sampah (kg)!', 'error');
      return;
    }

    const ok = await createDeposit({
      citizen_name: citizenName.trim(),
      facility_id: Number(facilityId),
      waste_category: wasteCategory,
      weight_kg: Number(weightKg),
      estimated_value_idr: estimatedValue,
      notes,
    });

    if (ok) {
      setWeightKg('');
      setNotes('');
    }
  };

  if (activeMenu === 'public-deposit') {
    const activeBinCode = selectedWasteType?.code || 'ALL';
    return (
      <div className="space-y-6">
        {/* KARTU SALDO TABUNGAN SAMPAH WARGA */}
        <div className="bg-gradient-to-r from-[#064E3B] to-[#047857] rounded-3xl p-6 text-white shadow-md grid grid-cols-1 md:grid-cols-3 gap-5 items-center">
          <div className="flex items-center space-x-4">
            <div className="w-12 h-12 rounded-2xl bg-white/15 flex items-center justify-center shrink-0">
              <Wallet className="w-6 h-6 text-[#34D399]" />
            </div>
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-200 block">
                Saldo Tabungan ({citizenName})
              </span>
              <p className="text-2xl sm:text-3xl font-extrabold">
                Rp {citizenSummary.totalBalance.toLocaleString('id-ID')}
              </p>
            </div>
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
                  value={citizenName}
                  onChange={(e) => setCitizenName(e.target.value)}
                  className="w-full bg-[#FAFAF9] border border-stone-200 rounded-xl px-3.5 py-3 font-semibold text-[#1E293B]"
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
                <label className="block font-bold text-stone-700 mb-1.5">Berat Sampah (Kg)</label>
                <input
                  type="number"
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
              className="w-full py-3.5 bg-[#D97706] hover:bg-amber-600 text-white font-extrabold text-sm rounded-2xl shadow-md transition-colors cursor-pointer"
            >
              Simpan Setoran Sampah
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
                    <span className="text-[10px] font-bold bg-emerald-100 text-emerald-900 px-2.5 py-0.5 rounded-full">
                      {dep.status}
                    </span>
                  </div>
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
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form
            onSubmit={handleWithdrawSubmit}
            className="bg-white rounded-2xl p-5 border border-stone-200/80 shadow-xs space-y-4"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold text-[#1E293B]">Ajukan Penarikan Saldo</h3>
                <p className="text-xs text-stone-500">
                  Saldo dapat ditarik (Terverifikasi):{' '}
                  <b className="text-emerald-700">
                    Rp {citizenSummary.availableBalance.toLocaleString('id-ID')}
                  </b>
                </p>
              </div>
              <Wallet className="w-5 h-5 text-emerald-600" />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-bold text-stone-700 mb-1">Nominal Penarikan (Rp)</label>
                <input
                  type="number"
                  min="1000"
                  step="500"
                  required
                  value={withdrawAmount}
                  onChange={(e) => setWithdrawAmount(e.target.value)}
                  placeholder="Min. 1000"
                  className="w-full bg-[#FAFAF9] border border-stone-200 rounded-xl px-3.5 py-2.5 font-semibold text-[#1E293B]"
                />
              </div>
              <div>
                <label className="block font-bold text-stone-700 mb-1">Metode Pencairan</label>
                <select
                  value={withdrawMethod}
                  onChange={(e) => setWithdrawMethod(e.target.value as 'TUNAI' | 'TRANSFER')}
                  className="w-full bg-[#FAFAF9] border border-stone-200 rounded-xl px-3.5 py-2.5 font-semibold text-[#1E293B]"
                >
                  <option value="TUNAI">Ambil Tunai di Bank Sampah</option>
                  <option value="TRANSFER">Transfer Bank / E-Wallet</option>
                </select>
              </div>
            </div>

            {withdrawMethod === 'TRANSFER' && (
              <div className="text-xs">
                <label className="block font-bold text-stone-700 mb-1">Nomor Rekening / E-Wallet</label>
                <input
                  type="text"
                  required
                  value={withdrawAccount}
                  onChange={(e) => setWithdrawAccount(e.target.value)}
                  placeholder="Contoh: BRI 1234-5678-90 a.n. Siti"
                  className="w-full bg-[#FAFAF9] border border-stone-200 rounded-xl px-3.5 py-2.5"
                />
              </div>
            )}

            <div className="text-xs">
              <label className="block font-bold text-stone-700 mb-1">Catatan (Opsional)</label>
              <input
                type="text"
                value={withdrawNotes}
                onChange={(e) => setWithdrawNotes(e.target.value)}
                placeholder="Keterangan tambahan"
                className="w-full bg-[#FAFAF9] border border-stone-200 rounded-xl px-3.5 py-2.5"
              />
            </div>

            <button
              type="submit"
              disabled={isWithdrawing || citizenSummary.availableBalance < 1000}
              className="w-full py-3 bg-[#064E3B] hover:bg-emerald-900 disabled:opacity-45 text-white font-bold text-sm rounded-xl transition cursor-pointer"
            >
              {isWithdrawing ? 'Mengirim Pengajuan...' : 'Ajukan Penarikan Saldo'}
            </button>
          </form>

          <div className="bg-white rounded-2xl p-5 border border-stone-200/80 shadow-xs space-y-4">
            <h3 className="text-base font-extrabold text-[#1E293B]">
              Riwayat Mutasi Saldo ({deposits.length + withdrawals.length})
            </h3>
            {deposits.length === 0 && withdrawals.length === 0 ? (
              <p className="text-xs text-stone-400 py-6 text-center">Belum ada mutasi saldo.</p>
            ) : (
              <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
                {withdrawals.map((w) => (
                  <div
                    key={`w-${w.id}`}
                    className="p-3.5 rounded-xl bg-amber-50/50 border border-amber-200/70 flex items-center justify-between gap-3"
                  >
                    <div>
                      <p className="text-xs font-bold text-stone-800">
                        Penarikan ({w.method}) • {w.withdrawal_code}
                      </p>
                      <p className="text-[11px] text-stone-500">
                        {w.facility_name || 'Bank Sampah'} {w.account_info ? `• ${w.account_info}` : ''}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs font-extrabold text-rose-600">
                        - Rp {Number(w.amount_idr).toLocaleString('id-ID')}
                      </p>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                        {w.status}
                      </span>
                    </div>
                  </div>
                ))}
                {deposits.map((dep) => (
                  <div
                    key={`d-${dep.id}`}
                    className="p-3.5 rounded-xl bg-[#FAFAF9] border border-stone-200/70 flex items-center justify-between gap-3"
                  >
                    <div>
                      <p className="text-xs font-bold text-stone-800">
                        Setoran {dep.waste_category} ({dep.weight_kg} kg)
                      </p>
                      <p className="text-[11px] text-stone-500">
                        {dep.deposit_code} • {dep.deposit_date}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs font-extrabold text-emerald-600">
                        + Rp {Number(dep.estimated_value_idr).toLocaleString('id-ID')}
                      </p>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                        {dep.status}
                      </span>
                    </div>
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
    return (
      <div className="bg-white rounded-2xl p-6 sm:p-8 border border-stone-200/80 shadow-xs space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-stone-100 pb-6">
          <div className="max-w-xl">
            <span className="text-xs font-bold text-[#10B981] uppercase tracking-wider">
              Edukasi Masyarakat Demak
            </span>
            <h2 className="text-xl font-extrabold text-[#1E293B] mt-1">
              Panduan Pemilahan Sampah 3R (Reduce, Reuse, Recycle)
            </h2>
            <p className="text-xs text-stone-500 mt-1 leading-relaxed">
              Memilah sampah sejak dari rumah tangga memudahkan petugas DLH dan Bank Sampah dalam
              mendaur ulang serta mengurangi timbunan di TPA Candisari.
            </p>
          </div>
          <SortedBinsIllustration className="w-72 h-28" />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="p-6 rounded-2xl bg-emerald-50 border border-emerald-200 space-y-3">
            <div className="flex items-center justify-between">
              <span className="px-3 py-1 rounded-full bg-[#10B981] text-white text-xs font-extrabold">
                Tong Hijau • Organik
              </span>
              <Leaf className="w-5 h-5 text-[#10B981]" />
            </div>
            <h3 className="text-base font-extrabold text-emerald-950">Sampah Mudah Terurai</h3>
            <p className="text-xs text-emerald-900/85 leading-relaxed">
              <b>Contoh:</b> Sisa makanan, kulit buah, potongan sayuran, tulang ikan, dan daun kering.
            </p>
            <div className="pt-2 text-[11px] font-bold text-emerald-800 border-t border-emerald-200/70">
              Aksi 3R: Olah menjadi kompos padat/eco-enzyme atau pakan maggot BSF.
            </div>
          </div>

          <div className="p-6 rounded-2xl bg-amber-50 border border-amber-200 space-y-3">
            <div className="flex items-center justify-between">
              <span className="px-3 py-1 rounded-full bg-[#D97706] text-white text-xs font-extrabold">
                Tong Kuning • Anorganik
              </span>
              <Recycle className="w-5 h-5 text-[#D97706]" />
            </div>
            <h3 className="text-base font-extrabold text-amber-950">Sampah Bernilai Ekonomis</h3>
            <p className="text-xs text-amber-900/85 leading-relaxed">
              <b>Contoh:</b> Botol plastik PET, kardus paket, kertas HVS, kaleng minuman, dan kaca.
            </p>
            <div className="pt-2 text-[11px] font-bold text-amber-900 border-t border-amber-200/70">
              Aksi 3R: Kumpulkan bersih &amp; setor ke Bank Sampah untuk ditukar saldo tabungan.
            </div>
          </div>

          <div className="p-6 rounded-2xl bg-red-50 border border-red-200 space-y-3">
            <div className="flex items-center justify-between">
              <span className="px-3 py-1 rounded-full bg-red-600 text-white text-xs font-extrabold">
                Tong Merah • Limbah B3
              </span>
              <ShieldCheck className="w-5 h-5 text-red-600" />
            </div>
            <h3 className="text-base font-extrabold text-red-950">Bahan Berbahaya &amp; Beracun</h3>
            <p className="text-xs text-red-900/85 leading-relaxed">
              <b>Contoh:</b> Baterai bekas, lampu neon/LED rusak, kaleng aerosol, dan limbah elektronik.
            </p>
            <div className="pt-2 text-[11px] font-bold text-red-800 border-t border-red-200/70">
              Aksi 3R: Pisahkan dalam wadah tertutup &amp; serahkan ke titik dropbox B3 DLH.
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (activeMenu === 'public-withdraw') {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form
            onSubmit={handleWithdrawSubmit}
            className="bg-white rounded-2xl p-5 border border-stone-200/80 shadow-xs space-y-4"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold text-[#1E293B]">Ajukan Penarikan Saldo</h3>
                <p className="text-xs text-stone-500">
                  Saldo dapat ditarik (Terverifikasi):{' '}
                  <b className="text-emerald-700">
                    Rp {citizenSummary.availableBalance.toLocaleString('id-ID')}
                  </b>
                </p>
              </div>
              <Wallet className="w-5 h-5 text-emerald-600" />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-bold text-stone-700 mb-1">Nominal Penarikan (Rp)</label>
                <input
                  type="number"
                  min="1000"
                  step="500"
                  required
                  value={withdrawAmount}
                  onChange={(e) => setWithdrawAmount(e.target.value)}
                  placeholder="Min. 1000"
                  className="w-full bg-[#FAFAF9] border border-stone-200 rounded-xl px-3.5 py-2.5 font-semibold text-[#1E293B]"
                />
              </div>
              <div>
                <label className="block font-bold text-stone-700 mb-1">Metode Pencairan</label>
                <select
                  value={withdrawMethod}
                  onChange={(e) => setWithdrawMethod(e.target.value as 'TUNAI' | 'TRANSFER')}
                  className="w-full bg-[#FAFAF9] border border-stone-200 rounded-xl px-3.5 py-2.5 font-semibold text-[#1E293B]"
                >
                  <option value="TUNAI">Ambil Tunai di Bank Sampah</option>
                  <option value="TRANSFER">Transfer Bank / E-Wallet</option>
                </select>
              </div>
            </div>

            {withdrawMethod === 'TRANSFER' && (
              <div className="text-xs">
                <label className="block font-bold text-stone-700 mb-1">Nomor Rekening / E-Wallet</label>
                <input
                  type="text"
                  required
                  value={withdrawAccount}
                  onChange={(e) => setWithdrawAccount(e.target.value)}
                  placeholder="Contoh: BRI 1234-5678-90 a.n. Siti"
                  className="w-full bg-[#FAFAF9] border border-stone-200 rounded-xl px-3.5 py-2.5"
                />
              </div>
            )}

            <div className="text-xs">
              <label className="block font-bold text-stone-700 mb-1">Catatan (Opsional)</label>
              <input
                type="text"
                value={withdrawNotes}
                onChange={(e) => setWithdrawNotes(e.target.value)}
                placeholder="Keterangan tambahan"
                className="w-full bg-[#FAFAF9] border border-stone-200 rounded-xl px-3.5 py-2.5"
              />
            </div>

            <button
              type="submit"
              disabled={isWithdrawing || citizenSummary.availableBalance < 1000}
              className="w-full py-3 bg-[#064E3B] hover:bg-emerald-900 disabled:opacity-45 text-white font-bold text-sm rounded-xl transition cursor-pointer"
            >
              {isWithdrawing ? 'Mengirim Pengajuan...' : 'Ajukan Penarikan Saldo'}
            </button>
          </form>

          <div className="bg-white rounded-2xl p-5 border border-stone-200/80 shadow-xs space-y-4">
            <h3 className="text-base font-extrabold text-[#1E293B]">
              Riwayat Mutasi Saldo ({deposits.length + withdrawals.length})
            </h3>
            {deposits.length === 0 && withdrawals.length === 0 ? (
              <p className="text-xs text-stone-400 py-6 text-center">Belum ada mutasi saldo.</p>
            ) : (
              <div className="space-y-2.5 max-h-[340px] overflow-y-auto pr-1">
                {withdrawals.map((w) => (
                  <div
                    key={`w-${w.id}`}
                    className="p-3.5 rounded-xl bg-amber-50/50 border border-amber-200/70 flex items-center justify-between gap-3"
                  >
                    <div>
                      <p className="text-xs font-bold text-stone-800">
                        Penarikan ({w.method}) • {w.withdrawal_code}
                      </p>
                      <p className="text-[11px] text-stone-500">
                        {w.facility_name || 'Bank Sampah'} {w.account_info ? `• ${w.account_info}` : ''}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs font-extrabold text-rose-600">
                        - Rp {Number(w.amount_idr).toLocaleString('id-ID')}
                      </p>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                        {w.status}
                      </span>
                    </div>
                  </div>
                ))}
                {deposits.map((dep) => (
                  <div
                    key={`d-${dep.id}`}
                    className="p-3.5 rounded-xl bg-[#FAFAF9] border border-stone-200/70 flex items-center justify-between gap-3"
                  >
                    <div>
                      <p className="text-xs font-bold text-stone-800">
                        Setoran {dep.waste_category} ({dep.weight_kg} kg)
                      </p>
                      <p className="text-[11px] text-stone-500">
                        {dep.deposit_code} • {dep.deposit_date}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs font-extrabold text-emerald-600">
                        + Rp {Number(dep.estimated_value_idr).toLocaleString('id-ID')}
                      </p>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                        {dep.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // DEFAULT: DIRECTORY & MAP
  return (
    <div className="space-y-6">
      <div className="bg-gradient-to-r from-[#064E3B] to-[#10B981] rounded-3xl p-6 text-white shadow-md flex flex-col md:flex-row items-center justify-between gap-6 relative overflow-hidden">
        <EcoHeroPatternSVG />
        <div className="relative z-10 space-y-2 max-w-xl">
          <span className="inline-flex items-center space-x-1.5 bg-amber-500/20 border border-amber-300/30 text-amber-200 text-xs font-bold px-3 py-1 rounded-full">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Gerakan Demak Bersih &amp; Hijau</span>
          </span>
          <h2 className="text-2xl font-extrabold">Tukar Sampah Terpilah Menjadi Tabungan Berkah</h2>
          <p className="text-xs sm:text-sm text-emerald-100">
            Temukan lokasi TPA, TPS 3R, dan Bank Sampah mitra resmi DLH di Kabupaten Demak lengkap
            dengan jam layanan dan kapasitas tersedia.
          </p>
        </div>
        <div className="relative z-10 bg-white/95 rounded-2xl p-3 shadow-md">
          <SortedBinsIllustration className="w-64 h-24" />
        </div>
      </div>

      {/* LIVE PUBLIC FLEET PROGRESS (WITHOUT DRIVER PERSONAL DATA) */}
      <div className="bg-white rounded-2xl p-5 border border-stone-200/80 shadow-xs space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center space-x-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-[#10B981] flex items-center justify-center shrink-0">
              <Truck className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-[#1E293B]">
                Pantauan Armada Angkut Sampah Live
              </h3>
              <p className="text-[11px] text-stone-500">
                Informasi rute dan tahap pengangkutan armada DLH yang sedang bertugas
              </p>
            </div>
          </div>
          <span className="text-[11px] font-bold bg-emerald-50 text-[#064E3B] px-3 py-1 rounded-full border border-emerald-200 self-start sm:self-auto">
            {activeTrips.length} Armada Aktif
          </span>
        </div>

        {activeTrips.length === 0 ? (
          <div className="p-3.5 rounded-xl bg-[#FAFAF9] border border-stone-200/70 text-xs text-stone-500 text-center">
            Saat ini belum ada armada yang sedang dalam perjalanan aktif.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {activeTrips.map((trip) => (
              <div
                key={trip.driver_id}
                className="p-4 rounded-2xl bg-gradient-to-b from-white to-emerald-50/40 border border-emerald-200/90 shadow-2xs space-y-3"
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

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-2xl border border-stone-200/80 shadow-xs overflow-hidden flex flex-col">
          <div className="p-5 border-b border-stone-100 flex items-center justify-between">
            <div>
              <h3 className="text-base font-extrabold text-[#1E293B]">
                Peta Lokasi TPA / TPS 3R / Bank Sampah Demak
              </h3>
              <p className="text-xs text-stone-500">
                Klik titik fasilitas untuk melihat jenis sampah diterima &amp; kapasitas tersedia
              </p>
            </div>
            <span className="text-xs font-bold bg-emerald-50 text-[#064E3B] px-3 py-1 rounded-full border border-emerald-200">
              {facilities.length} Lokasi Aktif
            </span>
          </div>

          <div className="relative flex-1 min-h-[340px] bg-gradient-to-br from-emerald-50 via-stone-100 to-amber-50/70 p-6 flex flex-col justify-between">
            <div
              className="absolute inset-0 opacity-20"
              style={{
                backgroundImage: 'radial-gradient(#064E3B 1px, transparent 1px)',
                backgroundSize: '22px 22px',
              }}
            />

            <div className="relative z-10 grid grid-cols-1 sm:grid-cols-2 gap-3.5 my-auto">
              {facilities.map((fac) => {
                const isSelected = activeFacility?.id === fac.id;
                const isOverload = fac.current_load_ton > fac.capacity_ton;
                const availableTon = Math.max(0, fac.capacity_ton - fac.current_load_ton).toFixed(1);
                return (
                  <button
                    key={fac.id}
                    onClick={() => setSelectedFacilityId(fac.id)}
                    className={`p-4 rounded-2xl border text-left transition-all flex items-start space-x-3 cursor-pointer ${
                      isSelected
                        ? 'bg-[#064E3B] text-white border-[#064E3B] shadow-lg'
                        : 'bg-white/95 hover:bg-white text-[#1E293B] border-stone-200 shadow-2xs'
                    }`}
                  >
                    <div
                      className={`p-2.5 rounded-xl shrink-0 ${
                        isSelected ? 'bg-[#D97706] text-white' : 'bg-emerald-50 text-[#10B981]'
                      }`}
                    >
                      <MapPin className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <span
                        className={`text-[10px] font-bold uppercase block ${
                          isOverload
                            ? isSelected
                              ? 'text-red-300'
                              : 'text-red-600'
                            : isSelected
                            ? 'text-amber-300'
                            : 'text-[#10B981]'
                        }`}
                      >
                        Kec. {fac.district} •{' '}
                        {isOverload ? 'OVERLOAD' : `Sisa ${availableTon} Ton`}
                      </span>
                      <p className="text-xs font-extrabold truncate mt-0.5">{fac.name}</p>
                      <p
                        className={`text-[11px] truncate mt-0.5 ${
                          isSelected ? 'text-emerald-200' : 'text-stone-500'
                        }`}
                      >
                        {fac.accepted_wastes}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>

            {activeFacility && (
              <div className="relative z-10 mt-5 bg-white/95 backdrop-blur-xs border border-stone-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
                <div>
                  <span className="text-[11px] font-bold text-[#10B981]">
                    Koordinat: {activeFacility.coords} • Jam Buka: {activeFacility.operating_hours}
                  </span>
                  <h4 className="text-sm font-extrabold text-[#1E293B]">{activeFacility.name}</h4>
                  <p className="text-xs text-stone-500">
                    Menerima: <b className="text-stone-700">{activeFacility.accepted_wastes}</b>
                  </p>
                </div>
                <button
                  onClick={() => {
                    setFacilityId(String(activeFacility.id));
                    setActiveMenu('public-deposit');
                  }}
                  className="bg-[#D97706] hover:bg-amber-600 text-white font-bold text-xs px-4 py-2.5 rounded-xl shrink-0 shadow-xs cursor-pointer"
                >
                  Setor ke Lokasi Ini →
                </button>
              </div>
            )}
          </div>
        </div>

        {/* DIRECTORY LIST */}
        <div className="bg-white rounded-2xl p-5 border border-stone-200/80 shadow-xs space-y-4">
          <h3 className="text-base font-extrabold text-[#1E293B]">Direktori Fasilitas Demak</h3>
          <div className="space-y-3">
            {facilities.map((f) => {
              const isOverload = f.current_load_ton > f.capacity_ton;
              const available = Math.max(0, f.capacity_ton - f.current_load_ton).toFixed(1);
              return (
                <div
                  key={f.id}
                  onClick={() => setSelectedFacilityId(f.id)}
                  className={`p-3.5 rounded-2xl border cursor-pointer transition-all ${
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
                  <p
                    className={`text-[11px] font-semibold mt-1 ${
                      isOverload ? 'text-red-600' : 'text-[#10B981]'
                    }`}
                  >
                    {isOverload
                      ? `Status: OVERLOAD (+${(f.current_load_ton - f.capacity_ton).toFixed(1)} Ton)`
                      : `Kapasitas Tersedia: ${available} Ton`}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
