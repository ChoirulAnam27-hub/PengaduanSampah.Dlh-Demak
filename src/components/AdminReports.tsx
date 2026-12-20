import React, { useMemo, useState } from 'react';
import { Calendar, Download, Printer, FileText } from 'lucide-react';
import { useSimpah } from '../context/SimpahContext';

export const AdminReports: React.FC = () => {
  const { transportations, facilities, showToast } = useSimpah();
  const [startDate, setStartDate] = useState('2026-12-01');
  const [endDate, setEndDate] = useState('2026-12-31');

  const filtered = useMemo(() => {
    return transportations.filter((t) => {
      return t.transport_date >= startDate && t.transport_date <= endDate;
    });
  }, [transportations, startDate, endDate]);

  const totalKg = useMemo(
    () => filtered.reduce((sum, t) => sum + Number(t.weight_kg), 0),
    [filtered]
  );

  const handleExportCsv = () => {
    const headers = [
      'Kode Tiket',
      'Tanggal',
      'Waktu',
      'Driver',
      'Armada',
      'Kategori Sampah',
      'Lokasi Asal',
      'Tujuan',
      'Berat (Kg)',
      'Status',
    ];

    const rows = filtered.map((t) => [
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
    ]);

    const csvContent =
      '\uFEFF' +
      [headers, ...rows]
        .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
        .join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `Laporan_SIMPAH_Demak_${startDate}_sd_${endDate}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    showToast(`Berhasil mengekspor ${filtered.length} baris data ke CSV!`);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-6">
      {/* KOP SURAT RESMI (UNTUK PRINT PREVIEW & CETAK) */}
      <div className="bg-white rounded-2xl p-6 border border-stone-200/80 shadow-xs space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-stone-100 pb-5 no-print">
          <div>
            <h2 className="text-lg font-extrabold text-[#1E293B]">
              Rekapitulasi &amp; Laporan Pengelolaan Sampah
            </h2>
            <p className="text-xs text-stone-500">
              Filter rentang tanggal, ekspor CSV untuk Excel, atau cetak dengan kop surat resmi DLH Demak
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
              onClick={handlePrint}
              className="px-4 py-2.5 bg-[#064E3B] hover:bg-emerald-950 text-white font-bold text-xs rounded-xl flex items-center space-x-2 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              <span>Cetak Laporan</span>
            </button>
          </div>
        </div>

        {/* OFFICIAL LETTERHEAD (VISIBLE IN PRINT & AS REPORT HEADER) */}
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
            LAPORAN REKAPITULASI PENGANGKUTAN SAMPAH (SIMPAH) — PERIODE {startDate} s/d {endDate}
          </p>
        </div>

        {/* SUMMARY STRIP */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-4 rounded-xl bg-[#FAFAF9] border border-stone-200">
            <span className="text-[11px] font-bold text-stone-500 uppercase">Total Ritase</span>
            <p className="text-xl font-extrabold text-[#1E293B] mt-1">{filtered.length} Ritase</p>
          </div>
          <div className="p-4 rounded-xl bg-[#FAFAF9] border border-stone-200">
            <span className="text-[11px] font-bold text-stone-500 uppercase">Total Tonase</span>
            <p className="text-xl font-extrabold text-[#064E3B] mt-1">
              {(totalKg / 1000).toFixed(2)} Ton ({totalKg.toLocaleString('id-ID')} kg)
            </p>
          </div>
          <div className="p-4 rounded-xl bg-[#FAFAF9] border border-stone-200">
            <span className="text-[11px] font-bold text-stone-500 uppercase">Fasilitas Terpantau</span>
            <p className="text-xl font-extrabold text-[#D97706] mt-1">{facilities.length} Unit TPA / 3R</p>
          </div>
        </div>

        {/* PRINTABLE TABLE */}
        <div className="overflow-x-auto rounded-2xl border border-stone-200">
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
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-stone-400">
                    <FileText className="w-6 h-6 mx-auto mb-2 opacity-50" />
                    Tidak ada data pengangkutan pada rentang tanggal yang dipilih.
                  </td>
                </tr>
              ) : (
                filtered.map((t, idx) => (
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
        </div>

        {/* SIGNATURE BLOCK FOR PRINT */}
        <div className="pt-6 flex justify-end">
          <div className="text-center text-xs space-y-12 w-64">
            <div>
              <p className="text-stone-600">Demak, 16 Desember 2026</p>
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
