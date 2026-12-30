import React, { useMemo, useState } from 'react';
import { Calendar, Download, Printer, FileText, Truck, Wallet, Banknote } from 'lucide-react';
import { useSimpah } from '../context/SimpahContext';

type ReportTab = 'transports' | 'deposits' | 'withdrawals';

function downloadCsv(filename: string, headers: string[], rows: string[][]) {
  const csvContent =
    '\uFEFF' +
    [headers, ...rows]
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');

  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export const AdminReports: React.FC = () => {
  const { transportations, deposits, withdrawals, facilities, showToast } = useSimpah();
  const [reportTab, setReportTab] = useState<ReportTab>('transports');
  const [startDate, setStartDate] = useState('2026-12-01');
  const [endDate, setEndDate] = useState('2026-12-31');

  const filteredTransports = useMemo(
    () => transportations.filter((t) => t.transport_date >= startDate && t.transport_date <= endDate),
    [transportations, startDate, endDate]
  );

  const filteredDeposits = useMemo(
    () => deposits.filter((d) => d.deposit_date >= startDate && d.deposit_date <= endDate),
    [deposits, startDate, endDate]
  );

  const filteredWithdrawals = useMemo(
    () =>
      withdrawals.filter((w) => {
        const d = (w.created_at || '').slice(0, 10);
        return !d || (d >= startDate && d <= endDate);
      }),
    [withdrawals, startDate, endDate]
  );

  const totalTransportKg = useMemo(
    () => filteredTransports.reduce((sum, t) => sum + Number(t.weight_kg), 0),
    [filteredTransports]
  );

  const totalDepositIdr = useMemo(
    () =>
      filteredDeposits
        .filter((d) => d.status !== 'Ditolak')
        .reduce((sum, d) => sum + Number(d.estimated_value_idr), 0),
    [filteredDeposits]
  );

  const totalDepositKg = useMemo(
    () =>
      filteredDeposits
        .filter((d) => d.status !== 'Ditolak')
        .reduce((sum, d) => sum + Number(d.weight_kg), 0),
    [filteredDeposits]
  );

  const totalWithdrawalIdr = useMemo(
    () =>
      filteredWithdrawals
        .filter((w) => w.status === 'Disetujui')
        .reduce((sum, w) => sum + Number(w.amount_idr), 0),
    [filteredWithdrawals]
  );

  const handleExportCsv = () => {
    if (reportTab === 'transports') {
      downloadCsv(
        `Laporan_Pengangkutan_SIMPAH_${startDate}_sd_${endDate}.csv`,
        ['Kode Tiket', 'Tanggal', 'Waktu', 'Driver', 'Armada', 'Kategori', 'Asal', 'Tujuan', 'Berat (Kg)', 'Status'],
        filteredTransports.map((t) => [
          t.ticket_code,
          t.transport_date,
          t.transport_time,
          t.driver_name || '',
          t.vehicle_number || '',
          t.waste_type_name || '',
          t.origin_location,
          t.destination,
          String(t.weight_kg),
          t.status,
        ])
      );
      showToast(`Berhasil mengekspor ${filteredTransports.length} baris laporan pengangkutan!`);
    } else if (reportTab === 'deposits') {
      downloadCsv(
        `Laporan_Setoran_Warga_SIMPAH_${startDate}_sd_${endDate}.csv`,
        ['Kode Setoran', 'Tanggal', 'Nama Warga', 'Fasilitas', 'Kategori Sampah', 'Berat (Kg)', 'Nilai (Rp)', 'Status'],
        filteredDeposits.map((d) => [
          d.deposit_code,
          d.deposit_date,
          d.citizen_name,
          d.facility_name || '',
          d.waste_category,
          String(d.weight_kg),
          String(d.estimated_value_idr),
          d.status,
        ])
      );
      showToast(`Berhasil mengekspor ${filteredDeposits.length} baris laporan setoran warga!`);
    } else {
      downloadCsv(
        `Laporan_Penarikan_Saldo_SIMPAH_${startDate}_sd_${endDate}.csv`,
        ['Kode Penarikan', 'Tanggal', 'Nama Warga', 'Fasilitas', 'Metode', 'Tujuan', 'Nominal (Rp)', 'Status'],
        filteredWithdrawals.map((w) => [
          w.withdrawal_code,
          (w.created_at || '').slice(0, 10),
          w.citizen_name,
          w.facility_name || '',
          w.method,
          w.account_info || '-',
          String(w.amount_idr),
          w.status,
        ])
      );
      showToast(`Berhasil mengekspor ${filteredWithdrawals.length} baris laporan penarikan saldo!`);
    }
  };

  const reportTitle =
    reportTab === 'transports'
      ? 'LAPORAN REKAPITULASI PENGANGKUTAN SAMPAH (SIMPAH)'
      : reportTab === 'deposits'
      ? 'LAPORAN REKAPITULASI SETORAN & SALDO WARGA (BANK SAMPAH)'
      : 'LAPORAN REKAPITULASI PENCAIRAN / PENARIKAN SALDO WARGA';

  return (
    <div className="space-y-6">
      {/* REPORT TABS */}
      <div className="inline-flex flex-wrap bg-white p-1.5 rounded-2xl border border-stone-200 shadow-2xs no-print gap-1">
        <button
          type="button"
          onClick={() => setReportTab('transports')}
          className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer transition ${
            reportTab === 'transports' ? 'bg-[#064E3B] text-white' : 'text-stone-600 hover:text-stone-900'
          }`}
        >
          <Truck className="w-4 h-4" />
          <span>Pengangkutan Armada ({filteredTransports.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setReportTab('deposits')}
          className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer transition ${
            reportTab === 'deposits' ? 'bg-[#064E3B] text-white' : 'text-stone-600 hover:text-stone-900'
          }`}
        >
          <Wallet className="w-4 h-4" />
          <span>Setoran Warga ({filteredDeposits.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setReportTab('withdrawals')}
          className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-2 cursor-pointer transition ${
            reportTab === 'withdrawals' ? 'bg-[#064E3B] text-white' : 'text-stone-600 hover:text-stone-900'
          }`}
        >
          <Banknote className="w-4 h-4" />
          <span>Penarikan Saldo ({filteredWithdrawals.length})</span>
        </button>
      </div>

      {/* KOP SURAT RESMI */}
      <div className="bg-white rounded-2xl p-6 border border-stone-200/80 shadow-xs space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-stone-100 pb-5 no-print">
          <div>
            <h2 className="text-lg font-extrabold text-[#1E293B]">
              Rekapitulasi &amp; Laporan Resmi DLH Demak
            </h2>
            <p className="text-xs text-stone-500">
              Filter rentang tanggal, ekspor CSV untuk Excel, atau cetak dengan kop surat resmi
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center space-x-2 bg-[#FAFAF9] border border-stone-200 px-3.5 py-2 rounded-xl text-xs">
              <Calendar className="w-4 h-4 text-[#10B981]" />
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="bg-transparent font-semibold text-stone-700 focus:outline-none"
              />
              <span className="text-stone-400">s/d</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="bg-transparent font-semibold text-stone-700 focus:outline-none"
              />
            </div>

            <button
              onClick={handleExportCsv}
              className="px-4 py-2.5 bg-[#10B981] hover:bg-emerald-600 text-white font-bold text-xs rounded-xl flex items-center space-x-2 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Export CSV / Excel</span>
            </button>

            <button
              onClick={() => window.print()}
              className="px-4 py-2.5 bg-[#064E3B] hover:bg-emerald-950 text-white font-bold text-xs rounded-xl flex items-center space-x-2 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Cetak Laporan</span>
            </button>
          </div>
        </div>

        {/* OFFICIAL LETTERHEAD */}
        <div className="border-b-4 border-double border-stone-800 pb-4 text-center space-y-1">
          <p className="text-xs font-bold uppercase tracking-widest text-stone-600">
            PEMERINTAH KABUPATEN DEMAK
          </p>
          <h3 className="text-lg sm:text-xl font-extrabold uppercase tracking-wide text-[#1E293B]">
            DINAS LINGKUNGAN HIDUP KABUPATEN DEMAK
          </h3>
          <p className="text-xs text-stone-600">
            Jl. Bayangkara Baru No. 1, Mangunjiwan, Kec. Demak, Kabupaten Demak, Jawa Tengah 59515
          </p>
          <p className="text-xs font-bold text-[#064E3B] pt-1">
            {reportTitle} — PERIODE {startDate} s/d {endDate}
          </p>
        </div>

        {/* SUMMARY STRIP */}
        {reportTab === 'transports' && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-4 rounded-xl bg-[#FAFAF9] border border-stone-200">
              <span className="text-[11px] font-bold text-stone-500 uppercase">Total Ritase</span>
              <p className="text-xl font-extrabold text-[#1E293B] mt-1">{filteredTransports.length} Ritase</p>
            </div>
            <div className="p-4 rounded-xl bg-[#FAFAF9] border border-stone-200">
              <span className="text-[11px] font-bold text-stone-500 uppercase">Total Tonase</span>
              <p className="text-xl font-extrabold text-[#064E3B] mt-1">
                {(totalTransportKg / 1000).toFixed(2)} Ton ({totalTransportKg.toLocaleString('id-ID')} kg)
              </p>
            </div>
            <div className="p-4 rounded-xl bg-[#FAFAF9] border border-stone-200">
              <span className="text-[11px] font-bold text-stone-500 uppercase">Fasilitas Terpantau</span>
              <p className="text-xl font-extrabold text-[#D97706] mt-1">{facilities.length} Unit TPA / 3R</p>
            </div>
          </div>
        )}

        {reportTab === 'deposits' && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-4 rounded-xl bg-[#FAFAF9] border border-stone-200">
              <span className="text-[11px] font-bold text-stone-500 uppercase">Total Transaksi</span>
              <p className="text-xl font-extrabold text-[#1E293B] mt-1">{filteredDeposits.length} Setoran</p>
            </div>
            <div className="p-4 rounded-xl bg-[#FAFAF9] border border-stone-200">
              <span className="text-[11px] font-bold text-stone-500 uppercase">Total Berat Disetor</span>
              <p className="text-xl font-extrabold text-[#D97706] mt-1">{totalDepositKg.toFixed(1)} Kg</p>
            </div>
            <div className="p-4 rounded-xl bg-[#FAFAF9] border border-stone-200">
              <span className="text-[11px] font-bold text-stone-500 uppercase">Total Nilai Setoran</span>
              <p className="text-xl font-extrabold text-[#064E3B] mt-1">
                Rp {totalDepositIdr.toLocaleString('id-ID')}
              </p>
            </div>
          </div>
        )}

        {reportTab === 'withdrawals' && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="p-4 rounded-xl bg-[#FAFAF9] border border-stone-200">
              <span className="text-[11px] font-bold text-stone-500 uppercase">Total Pengajuan</span>
              <p className="text-xl font-extrabold text-[#1E293B] mt-1">{filteredWithdrawals.length} Pengajuan</p>
            </div>
            <div className="p-4 rounded-xl bg-[#FAFAF9] border border-stone-200">
              <span className="text-[11px] font-bold text-stone-500 uppercase">Menunggu Proses</span>
              <p className="text-xl font-extrabold text-[#D97706] mt-1">
                {filteredWithdrawals.filter((w) => w.status === 'Menunggu').length} Pengajuan
              </p>
            </div>
            <div className="p-4 rounded-xl bg-[#FAFAF9] border border-stone-200">
              <span className="text-[11px] font-bold text-stone-500 uppercase">Total Dicairkan (Disetujui)</span>
              <p className="text-xl font-extrabold text-[#064E3B] mt-1">
                Rp {totalWithdrawalIdr.toLocaleString('id-ID')}
              </p>
            </div>
          </div>
        )}

        {/* TABLE BY ACTIVE REPORT TAB */}
        <div className="overflow-x-auto rounded-2xl border border-stone-200">
          {reportTab === 'transports' && (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-stone-50 border-b border-stone-200 text-[11px] font-bold uppercase text-stone-600">
                  <th className="py-3 px-4">No</th>
                  <th className="py-3 px-4">Tiket</th>
                  <th className="py-3 px-4">Tanggal</th>
                  <th className="py-3 px-4">Driver / Armada</th>
                  <th className="py-3 px-4">Kategori</th>
                  <th className="py-3 px-4">Asal → Tujuan</th>
                  <th className="py-3 px-4 text-right">Berat (Kg)</th>
                  <th className="py-3 px-4 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {filteredTransports.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-stone-400">
                      <FileText className="w-6 h-6 mx-auto mb-2 opacity-50" />
                      Tidak ada data pengangkutan pada rentang tanggal yang dipilih.
                    </td>
                  </tr>
                ) : (
                  filteredTransports.map((t, idx) => (
                    <tr key={t.id}>
                      <td className="py-3 px-4 text-stone-500">{idx + 1}</td>
                      <td className="py-3 px-4 font-bold text-[#064E3B]">{t.ticket_code}</td>
                      <td className="py-3 px-4">{t.transport_date}</td>
                      <td className="py-3 px-4">
                        <div className="font-semibold">{t.driver_name}</div>
                        <div className="text-[11px] text-stone-500">{t.vehicle_number}</div>
                      </td>
                      <td className="py-3 px-4">{t.waste_type_name}</td>
                      <td className="py-3 px-4">
                        {t.origin_location} → {t.destination}
                      </td>
                      <td className="py-3 px-4 text-right font-bold">
                        {Number(t.weight_kg).toLocaleString('id-ID')}
                      </td>
                      <td className="py-3 px-4 text-center">{t.status}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {reportTab === 'deposits' && (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-stone-50 border-b border-stone-200 text-[11px] font-bold uppercase text-stone-600">
                  <th className="py-3 px-4">No</th>
                  <th className="py-3 px-4">Kode</th>
                  <th className="py-3 px-4">Tanggal</th>
                  <th className="py-3 px-4">Nama Warga</th>
                  <th className="py-3 px-4">Fasilitas</th>
                  <th className="py-3 px-4">Kategori</th>
                  <th className="py-3 px-4 text-right">Berat (Kg)</th>
                  <th className="py-3 px-4 text-right">Nilai (Rp)</th>
                  <th className="py-3 px-4 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {filteredDeposits.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-8 text-center text-stone-400">
                      <FileText className="w-6 h-6 mx-auto mb-2 opacity-50" />
                      Tidak ada data setoran warga pada rentang tanggal yang dipilih.
                    </td>
                  </tr>
                ) : (
                  filteredDeposits.map((d, idx) => (
                    <tr key={d.id}>
                      <td className="py-3 px-4 text-stone-500">{idx + 1}</td>
                      <td className="py-3 px-4 font-bold text-[#064E3B]">{d.deposit_code}</td>
                      <td className="py-3 px-4">{d.deposit_date}</td>
                      <td className="py-3 px-4 font-semibold">{d.citizen_name}</td>
                      <td className="py-3 px-4">{d.facility_name}</td>
                      <td className="py-3 px-4">{d.waste_category}</td>
                      <td className="py-3 px-4 text-right font-bold">{d.weight_kg}</td>
                      <td className="py-3 px-4 text-right font-bold">
                        {Number(d.estimated_value_idr).toLocaleString('id-ID')}
                      </td>
                      <td className="py-3 px-4 text-center">{d.status}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {reportTab === 'withdrawals' && (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-stone-50 border-b border-stone-200 text-[11px] font-bold uppercase text-stone-600">
                  <th className="py-3 px-4">No</th>
                  <th className="py-3 px-4">Kode</th>
                  <th className="py-3 px-4">Tanggal</th>
                  <th className="py-3 px-4">Nama Warga</th>
                  <th className="py-3 px-4">Metode</th>
                  <th className="py-3 px-4">Tujuan / Rekening</th>
                  <th className="py-3 px-4 text-right">Nominal (Rp)</th>
                  <th className="py-3 px-4 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {filteredWithdrawals.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-stone-400">
                      <FileText className="w-6 h-6 mx-auto mb-2 opacity-50" />
                      Tidak ada data penarikan saldo pada rentang tanggal yang dipilih.
                    </td>
                  </tr>
                ) : (
                  filteredWithdrawals.map((w, idx) => (
                    <tr key={w.id}>
                      <td className="py-3 px-4 text-stone-500">{idx + 1}</td>
                      <td className="py-3 px-4 font-bold text-[#064E3B]">{w.withdrawal_code}</td>
                      <td className="py-3 px-4">{(w.created_at || '').slice(0, 10)}</td>
                      <td className="py-3 px-4 font-semibold">{w.citizen_name}</td>
                      <td className="py-3 px-4">{w.method}</td>
                      <td className="py-3 px-4">{w.account_info || w.facility_name || '-'}</td>
                      <td className="py-3 px-4 text-right font-bold">
                        {Number(w.amount_idr).toLocaleString('id-ID')}
                      </td>
                      <td className="py-3 px-4 text-center">{w.status}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>

        {/* SIGNATURE BLOCK FOR PRINT */}
        <div className="pt-6 flex justify-end">
          <div className="text-center text-xs space-y-12 w-64">
            <div>
              <p className="text-stone-600">
                Demak, {new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })}
              </p>
              <p className="font-bold text-[#1E293B]">Kepala Bidang Pengelolaan Sampah &amp; B3</p>
            </div>
            <div>
              <p className="font-extrabold underline text-[#1E293B]">Ir. Budi Santoso, M.T.</p>
              <p className="text-stone-500">NIP. 19740512 200112 1 004</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
