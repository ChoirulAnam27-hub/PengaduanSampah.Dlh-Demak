import React, { useEffect, useMemo, useState } from 'react';
import { Search, Filter, Wallet, Users, CheckCircle2, Trash2, Scale, Download, XCircle } from 'lucide-react';
import { useSimpah } from '../context/SimpahContext';

export const AdminCitizenDeposits: React.FC<{ initialTab?: 'deposits' | 'withdrawals' }> = ({
  initialTab = 'deposits',
}) => {
  const { deposits, updateDepositStatus, deleteDeposit, withdrawals, updateWithdrawalStatus } = useSimpah();
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [activeTab, setActiveTab] = useState<'deposits' | 'withdrawals'>(initialTab);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);
  const [deleteId, setDeleteId] = useState<{ id: number; code: string } | null>(null);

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
    const a = document.createElement('a');
    a.href = url;
    a.download = `rekap-setoran-warga-${new Date().toISOString().slice(0, 10)}.csv`;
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
      { name: string; count: number; weight: number; balance: number }
    > = {};

    for (const d of validDeposits) {
      if (!perCitizen[d.citizen_name]) {
        perCitizen[d.citizen_name] = { name: d.citizen_name, count: 0, weight: 0, balance: 0 };
      }
      perCitizen[d.citizen_name].count += 1;
      perCitizen[d.citizen_name].weight += Number(d.weight_kg);
      perCitizen[d.citizen_name].balance += Number(d.estimated_value_idr);
    }

    for (const w of withdrawals) {
      if (w.status === 'Disetujui' && perCitizen[w.citizen_name]) {
        perCitizen[w.citizen_name].balance = Math.max(
          0,
          perCitizen[w.citizen_name].balance - Number(w.amount_idr)
        );
      }
    }

    return {
      totalBalance,
      verifiedBalance,
      totalWeight: totalWeight.toFixed(1),
      citizenBalances: Object.values(perCitizen).sort((a, b) => b.balance - a.balance),
    };
  }, [deposits]);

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
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            w.status === 'Disetujui'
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
                              onClick={() => updateWithdrawalStatus(w.id, 'Disetujui')}
                              title="Setujui Penarikan"
                              className="p-1.5 rounded-lg text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                            >
                              <CheckCircle2 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => updateWithdrawalStatus(w.id, 'Ditolak')}
                              title="Tolak Penarikan"
                              className="p-1.5 rounded-lg text-rose-700 hover:bg-rose-100 cursor-pointer"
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
                  key={c.name}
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
                      </td>
                      <td className="py-3 px-4">{dep.waste_category}</td>
                      <td className="py-3 px-4 text-right font-bold">{dep.weight_kg} kg</td>
                      <td className="py-3 px-4 text-right font-extrabold text-[#064E3B]">
                        Rp {Number(dep.estimated_value_idr).toLocaleString('id-ID')}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <select
                          value={dep.status}
                          onChange={(e) => updateDepositStatus(dep.id, e.target.value)}
                          className={`px-2 py-1 rounded-full text-[11px] font-bold border cursor-pointer ${
                            dep.status === 'Selesai' || dep.status === 'Terverifikasi'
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
                          {dep.status === 'Tercatat' && (
                            <button
                              onClick={() => updateDepositStatus(dep.id, 'Selesai')}
                              title="Setujui & Selesaikan"
                              className="p-1.5 rounded-lg text-emerald-700 hover:bg-emerald-100 cursor-pointer"
                            >
                              <CheckCircle2 className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            onClick={() => setDeleteId({ id: dep.id, code: dep.deposit_code })}
                            title="Hapus Setoran"
                            className="p-1.5 rounded-lg text-stone-500 hover:bg-red-100 hover:text-red-700 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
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

      {/* DELETE CONFIRM */}
      {deleteId && (
        <div className="fixed inset-0 bg-stone-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl space-y-4 border border-stone-200">
            <h3 className="text-base font-extrabold text-[#1E293B]">Hapus Laporan Setoran?</h3>
            <p className="text-xs text-stone-600">
              Hapus setoran <b>{deleteId.code}</b> secara permanen dari database?
            </p>
            <div className="flex justify-end space-x-2 pt-2">
              <button
                onClick={() => setDeleteId(null)}
                className="px-4 py-2 rounded-xl border border-stone-200 text-xs font-bold text-stone-600 cursor-pointer"
              >
                Batal
              </button>
              <button
                onClick={async () => {
                  await deleteDeposit(deleteId.id);
                  setDeleteId(null);
                }}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer"
              >
                Ya, Hapus
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
