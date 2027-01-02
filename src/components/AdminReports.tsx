import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, Download, Printer, FileText, Truck, Wallet, Banknote, FileSpreadsheet, Search, Filter } from 'lucide-react';
import { useSimpah } from '../context/SimpahContext';
import { EcoLogoSVG } from './EcoIllustrations';

type ReportTab = 'transports' | 'deposits' | 'withdrawals';

function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseTimestampToLocalDateKey(raw: string | undefined | null): string {
  if (!raw) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) return String(raw).slice(0, 10);
  return toLocalDateKey(dt);
}

function formatDateIndo(dateStr: string): string {
  if (!dateStr) return '-';
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
}

function escapeHtml(value: string | number): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function downloadExcelReport(opts: {
  filename: string;
  title: string;
  periodText: string;
  summaryPairs: Array<{ label: string; value: string }>;
  headers: string[];
  rows: Array<Array<string | number>>;
  numericCols: number[];
  footerCells: Array<string | number>;
}) {
  const { filename, title, periodText, summaryPairs, headers, rows, numericCols, footerCells } = opts;

  const summaryRowsHtml = summaryPairs
    .map(
      (s) =>
        `<tr>
          <td colspan="2" style="font-weight:bold;background:#F5F5F4;border:1px solid #D6D3D1;padding:6px 8px;">${escapeHtml(s.label)}</td>
          <td colspan="${Math.max(1, headers.length - 2)}" style="border:1px solid #D6D3D1;padding:6px 8px;">${escapeHtml(s.value)}</td>
        </tr>`
    )
    .join('');

  const theadHtml = `<tr>${headers
    .map(
      (h) =>
        `<th style="background:#064E3B;color:#FFFFFF;font-weight:bold;border:1px solid #064E3B;padding:8px;text-align:center;">${escapeHtml(h)}</th>`
    )
    .join('')}</tr>`;

  const tbodyHtml =
    rows.length === 0
      ? `<tr><td colspan="${headers.length}" style="text-align:center;padding:16px;border:1px solid #D6D3D1;color:#78716C;">Tidak ada data pada periode ini.</td></tr>`
      : rows
          .map((row, rIdx) => {
            const bg = rIdx % 2 === 1 ? '#FAFAF9' : '#FFFFFF';
            return `<tr>${row
              .map((cell, cIdx) => {
                const isNum = numericCols.includes(cIdx);
                const align = cIdx === 0 ? 'center' : isNum ? 'right' : 'left';
                const numStyle = isNum ? 'mso-number-format:"\\#\\,\\#\\#0";' : 'mso-number-format:"\\@";';
                return `<td style="background:${bg};border:1px solid #D6D3D1;padding:6px 8px;text-align:${align};${numStyle}">${escapeHtml(cell)}</td>`;
              })
              .join('')}</tr>`;
          })
          .join('');

  const tfootHtml = `<tr>${footerCells
    .map((cell, cIdx) => {
      const isNum = numericCols.includes(cIdx) && cell !== '';
      const align = isNum ? 'right' : cIdx === 0 ? 'center' : 'left';
      const numStyle = isNum ? 'mso-number-format:"\\#\\,\\#\\#0";' : '';
      return `<td style="background:#ECFDF5;color:#064E3B;font-weight:bold;border:1px solid #A7F3D0;padding:8px;text-align:${align};${numStyle}">${escapeHtml(cell)}</td>`;
    })
    .join('')}</tr>`;

  const html = `
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
<head>
  <meta charset="UTF-8" />
  <!--[if gte mso 9]><xml><x:ExcelWorkbook><x:ExcelWorksheets><x:ExcelWorksheet><x:Name>Laporan SIMPAH</x:Name><x:WorksheetOptions><x:DisplayGridlines/></x:WorksheetOptions></x:ExcelWorksheet></x:ExcelWorksheets></x:ExcelWorkbook></xml><![endif]-->
  <style>
    body { font-family: Calibri, Arial, sans-serif; font-size: 11pt; color: #1E293B; }
    table { border-collapse: collapse; width: 100%; }
  </style>
</head>
<body>
  <table>
    <tr><td colspan="${headers.length}" style="font-size:11pt;font-weight:bold;text-align:center;">PEMERINTAH KABUPATEN DEMAK</td></tr>
    <tr><td colspan="${headers.length}" style="font-size:14pt;font-weight:bold;text-align:center;color:#064E3B;">DINAS LINGKUNGAN HIDUP KABUPATEN DEMAK</td></tr>
    <tr><td colspan="${headers.length}" style="font-size:10pt;text-align:center;color:#475569;">Jl. Bayangkara Baru No. 1, Mangunjiwan, Kec. Demak, Kab. Demak 59515</td></tr>
    <tr><td colspan="${headers.length}" style="font-size:12pt;font-weight:bold;text-align:center;padding-top:8px;">${escapeHtml(title)}</td></tr>
    <tr><td colspan="${headers.length}" style="font-size:10pt;text-align:center;padding-bottom:10px;">${escapeHtml(periodText)}</td></tr>
    ${summaryRowsHtml}
    <tr><td colspan="${headers.length}" style="height:8px;"></td></tr>
    <thead>${theadHtml}</thead>
    <tbody>${tbodyHtml}</tbody>
    <tfoot>${tfootHtml}</tfoot>
  </table>
</body>
</html>`.trim();

  const blob = new Blob(['\uFEFF', html], { type: 'application/vnd.ms-excel;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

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
  const { currentUser, transportations, deposits, withdrawals, facilities, showToast } = useSimpah();
  const [reportTab, setReportTab] = useState<ReportTab>('transports');

  const todayKey = useMemo(() => toLocalDateKey(new Date()), []);
  const earliestDataDate = useMemo(() => {
    const allDates = [
      ...transportations.map((t) => t.transport_date),
      ...deposits.map((d) => d.deposit_date),
      ...withdrawals.map((w) => parseTimestampToLocalDateKey(w.created_at)),
    ].filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d));
    if (allDates.length === 0) return `${todayKey.slice(0, 7)}-01`;
    return allDates.sort()[0];
  }, [transportations, deposits, withdrawals, todayKey]);

  const [startDate, setStartDate] = useState<string>(earliestDataDate);
  const [endDate, setEndDate] = useState<string>(todayKey);
  const [dateTouched, setDateTouched] = useState(false);
  const [reportSearch, setReportSearch] = useState('');
  const [reportStatusFilter, setReportStatusFilter] = useState('ALL');

  useEffect(() => {
    if (!dateTouched) {
      setStartDate(earliestDataDate);
    }
  }, [earliestDataDate, dateTouched]);

  useEffect(() => {
    setReportStatusFilter('ALL');
    setReportSearch('');
  }, [reportTab]);

  const applyPresetRange = (preset: 'today' | '7d' | 'month' | 'all') => {
    setDateTouched(true);
    const now = new Date();
    const end = toLocalDateKey(now);
    if (preset === 'today') {
      setStartDate(end);
      setEndDate(end);
    } else if (preset === '7d') {
      const start = new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000);
      setStartDate(toLocalDateKey(start));
      setEndDate(end);
    } else if (preset === 'month') {
      setStartDate(`${end.slice(0, 7)}-01`);
      setEndDate(end);
    } else {
      setStartDate(earliestDataDate);
      setEndDate(end);
    }
  };

  const normalizedQuery = reportSearch.trim().toLowerCase();

  const filteredTransports = useMemo(
    () =>
      transportations.filter((t) => {
        if (t.transport_date < startDate || t.transport_date > endDate) return false;
        if (reportStatusFilter !== 'ALL' && t.status !== reportStatusFilter) return false;
        if (!normalizedQuery) return true;
        return (
          t.ticket_code.toLowerCase().includes(normalizedQuery) ||
          (t.driver_name || '').toLowerCase().includes(normalizedQuery) ||
          t.origin_location.toLowerCase().includes(normalizedQuery) ||
          t.destination.toLowerCase().includes(normalizedQuery)
        );
      }),
    [transportations, startDate, endDate, reportStatusFilter, normalizedQuery]
  );

  const filteredDeposits = useMemo(
    () =>
      deposits.filter((d) => {
        if (d.deposit_date < startDate || d.deposit_date > endDate) return false;
        if (reportStatusFilter !== 'ALL' && d.status !== reportStatusFilter) return false;
        if (!normalizedQuery) return true;
        return (
          d.deposit_code.toLowerCase().includes(normalizedQuery) ||
          d.citizen_name.toLowerCase().includes(normalizedQuery) ||
          (d.facility_name || '').toLowerCase().includes(normalizedQuery) ||
          d.waste_category.toLowerCase().includes(normalizedQuery)
        );
      }),
    [deposits, startDate, endDate, reportStatusFilter, normalizedQuery]
  );

  const filteredWithdrawals = useMemo(
    () =>
      withdrawals.filter((w) => {
        const d = parseTimestampToLocalDateKey(w.created_at);
        if (d && (d < startDate || d > endDate)) return false;
        if (reportStatusFilter !== 'ALL' && w.status !== reportStatusFilter) return false;
        if (!normalizedQuery) return true;
        return (
          w.withdrawal_code.toLowerCase().includes(normalizedQuery) ||
          w.citizen_name.toLowerCase().includes(normalizedQuery) ||
          (w.facility_name || '').toLowerCase().includes(normalizedQuery) ||
          w.method.toLowerCase().includes(normalizedQuery)
        );
      }),
    [withdrawals, startDate, endDate, reportStatusFilter, normalizedQuery]
  );

  const transportSummary = useMemo(() => {
    const totalKg = filteredTransports.reduce((sum, t) => sum + Number(t.weight_kg), 0);
    const verifiedCount = filteredTransports.filter(
      (t) => t.status === 'Terverifikasi' || t.status === 'Selesai'
    ).length;
    const pendingCount = filteredTransports.filter((t) => t.status === 'Menunggu Validasi').length;
    return {
      totalKg,
      totalTons: (totalKg / 1000).toFixed(2),
      verifiedCount,
      pendingCount,
    };
  }, [filteredTransports]);

  const depositSummary = useMemo(() => {
    const valid = filteredDeposits.filter((d) => d.status !== 'Ditolak');
    const totalKg = valid.reduce((sum, d) => sum + Number(d.weight_kg), 0);
    const totalIdr = valid.reduce((sum, d) => sum + Number(d.estimated_value_idr), 0);
    const verifiedCount = filteredDeposits.filter(
      (d) => d.status === 'Terverifikasi' || d.status === 'Selesai'
    ).length;
    const rejectedCount = filteredDeposits.filter((d) => d.status === 'Ditolak').length;
    return { totalKg, totalIdr, validCount: valid.length, verifiedCount, rejectedCount };
  }, [filteredDeposits]);

  const withdrawalSummary = useMemo(() => {
    const approved = filteredWithdrawals.filter((w) => w.status === 'Disetujui');
    const pending = filteredWithdrawals.filter((w) => w.status === 'Menunggu');
    const rejected = filteredWithdrawals.filter((w) => w.status === 'Ditolak');
    return {
      approvedCount: approved.length,
      approvedIdr: approved.reduce((sum, w) => sum + Number(w.amount_idr), 0),
      pendingCount: pending.length,
      pendingIdr: pending.reduce((sum, w) => sum + Number(w.amount_idr), 0),
      rejectedCount: rejected.length,
    };
  }, [filteredWithdrawals]);

  const reportTitle =
    reportTab === 'transports'
      ? 'LAPORAN REKAPITULASI PENGANGKUTAN SAMPAH'
      : reportTab === 'deposits'
      ? 'LAPORAN REKAPITULASI SETORAN & TABUNGAN WARGA'
      : 'LAPORAN REKAPITULASI PENCAIRAN SALDO BANK SAMPAH';

  const periodText = `Periode: ${formatDateIndo(startDate)} s/d ${formatDateIndo(endDate)}`;

  const handleExportExcel = () => {
    if (reportTab === 'transports') {
      downloadExcelReport({
        filename: `Laporan_Pengangkutan_SIMPAH_${startDate}_sd_${endDate}.xls`,
        title: reportTitle,
        periodText,
        summaryPairs: [
          { label: 'Total Ritase', value: `${filteredTransports.length} Ritase (${transportSummary.verifiedCount} Terverifikasi/Selesai, ${transportSummary.pendingCount} Menunggu)` },
          { label: 'Total Tonase', value: `${transportSummary.totalTons} Ton (${transportSummary.totalKg.toLocaleString('id-ID')} kg)` },
        ],
        headers: ['No', 'Kode Tiket', 'Tanggal', 'Waktu', 'Driver', 'Armada', 'Kategori', 'Lokasi Asal', 'Fasilitas Tujuan', 'Berat (Kg)', 'Status'],
        rows: filteredTransports.map((t, idx) => [
          idx + 1,
          t.ticket_code,
          t.transport_date,
          t.transport_time,
          t.driver_name || '-',
          t.vehicle_number || '-',
          t.waste_type_name || '-',
          t.origin_location,
          t.destination,
          Number(t.weight_kg),
          t.status,
        ]),
        numericCols: [9],
        footerCells: ['', 'TOTAL KESELURUHAN', '', '', '', '', '', '', `${filteredTransports.length} Ritase`, transportSummary.totalKg, `${transportSummary.totalTons} Ton`],
      });
      showToast(`File Excel Pengangkutan (${filteredTransports.length} baris) berhasil diunduh!`);
    } else if (reportTab === 'deposits') {
      downloadExcelReport({
        filename: `Laporan_Setoran_Warga_SIMPAH_${startDate}_sd_${endDate}.xls`,
        title: reportTitle,
        periodText,
        summaryPairs: [
          { label: 'Setoran Aktif / Terverifikasi', value: `${depositSummary.validCount} Setoran (${depositSummary.verifiedCount} Terverifikasi/Selesai, ${depositSummary.rejectedCount} Ditolak)` },
          { label: 'Total Berat & Nilai', value: `${depositSummary.totalKg.toFixed(1)} Kg • Rp ${depositSummary.totalIdr.toLocaleString('id-ID')}` },
        ],
        headers: ['No', 'Kode Setoran', 'Tanggal', 'Nama Warga', 'Fasilitas', 'Kategori Sampah', 'Berat (Kg)', 'Nilai Saldo (Rp)', 'Status'],
        rows: filteredDeposits.map((d, idx) => [
          idx + 1,
          d.deposit_code,
          d.deposit_date,
          d.citizen_name,
          d.facility_name || '-',
          d.waste_category,
          Number(d.weight_kg),
          Number(d.estimated_value_idr),
          d.status,
        ]),
        numericCols: [6, 7],
        footerCells: ['', 'TOTAL SETORAN VALID', '', '', '', `${depositSummary.validCount} Transaksi`, Number(depositSummary.totalKg.toFixed(1)), depositSummary.totalIdr, ''],
      });
      showToast(`File Excel Setoran Warga (${filteredDeposits.length} baris) berhasil diunduh!`);
    } else {
      downloadExcelReport({
        filename: `Laporan_Penarikan_Saldo_SIMPAH_${startDate}_sd_${endDate}.xls`,
        title: reportTitle,
        periodText,
        summaryPairs: [
          { label: 'Pengajuan Penarikan', value: `${filteredWithdrawals.length} Pengajuan (${withdrawalSummary.approvedCount} Disetujui, ${withdrawalSummary.pendingCount} Menunggu, ${withdrawalSummary.rejectedCount} Ditolak)` },
          { label: 'Total Dicairkan (Disetujui)', value: `Rp ${withdrawalSummary.approvedIdr.toLocaleString('id-ID')}` },
        ],
        headers: ['No', 'Kode Penarikan', 'Tanggal', 'Nama Warga', 'Fasilitas', 'Metode', 'Tujuan / Rekening', 'Nominal (Rp)', 'Status'],
        rows: filteredWithdrawals.map((w, idx) => [
          idx + 1,
          w.withdrawal_code,
          parseTimestampToLocalDateKey(w.created_at) || '-',
          w.citizen_name,
          w.facility_name || '-',
          w.method,
          w.account_info || '-',
          Number(w.amount_idr),
          w.status,
        ]),
        numericCols: [7],
        footerCells: ['', 'TOTAL DICAIRKAN (DISETUJUI)', '', '', '', '', `${withdrawalSummary.approvedCount} Disetujui`, withdrawalSummary.approvedIdr, ''],
      });
      showToast(`File Excel Penarikan Saldo (${filteredWithdrawals.length} baris) berhasil diunduh!`);
    }
  };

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
      showToast(`CSV Pengangkutan (${filteredTransports.length} baris) berhasil diunduh!`);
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
      showToast(`CSV Setoran Warga (${filteredDeposits.length} baris) berhasil diunduh!`);
    } else {
      downloadCsv(
        `Laporan_Penarikan_Saldo_SIMPAH_${startDate}_sd_${endDate}.csv`,
        ['Kode Penarikan', 'Tanggal', 'Nama Warga', 'Fasilitas', 'Metode', 'Tujuan', 'Nominal (Rp)', 'Status'],
        filteredWithdrawals.map((w) => [
          w.withdrawal_code,
          parseTimestampToLocalDateKey(w.created_at),
          w.citizen_name,
          w.facility_name || '',
          w.method,
          w.account_info || '-',
          String(w.amount_idr),
          w.status,
        ])
      );
      showToast(`CSV Penarikan Saldo (${filteredWithdrawals.length} baris) berhasil diunduh!`);
    }
  };

  return (
    <div className="space-y-6 print:space-y-4">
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

      {/* KOP SURAT RESMI & AREA LAPORAN */}
      <div className="bg-white rounded-2xl p-6 border border-stone-200/80 shadow-xs space-y-6 print:border-0 print:shadow-none print:rounded-none print:p-0 print:space-y-4">
        {/* TOOLBAR FILTER & EXPORT (NO-PRINT) */}
        <div className="flex flex-col gap-4 border-b border-stone-100 pb-5 no-print">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-extrabold text-[#1E293B]">
                Rekapitulasi &amp; Laporan Resmi DLH Demak
              </h2>
              <p className="text-xs text-stone-500">
                Pilih rentang tanggal, lalu unduh Excel (.xls) / CSV atau cetak &amp; simpan sebagai PDF resmi
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleExportExcel}
                className="px-4 py-2.5 bg-[#10B981] hover:bg-emerald-600 text-white font-bold text-xs rounded-xl flex items-center space-x-2 shadow-2xs cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4" />
                <span>Export Excel (.xls)</span>
              </button>

              <button
                type="button"
                onClick={handleExportCsv}
                className="px-3.5 py-2.5 bg-stone-100 hover:bg-stone-200 text-stone-700 font-bold text-xs rounded-xl border border-stone-200 flex items-center space-x-1.5 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>CSV</span>
              </button>

              <button
                type="button"
                onClick={() => window.print()}
                className="px-4 py-2.5 bg-[#064E3B] hover:bg-emerald-950 text-white font-bold text-xs rounded-xl flex items-center space-x-2 shadow-2xs cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Cetak / Simpan PDF</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center space-x-2 bg-[#FAFAF9] border border-stone-200 px-3.5 py-2 rounded-xl text-xs">
              <Calendar className="w-4 h-4 text-[#10B981]" />
              <input
                type="date"
                value={startDate}
                onChange={(e) => {
                  setDateTouched(true);
                  setStartDate(e.target.value);
                }}
                className="bg-transparent font-semibold text-stone-700 focus:outline-none"
              />
              <span className="text-stone-400">s/d</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => {
                  setDateTouched(true);
                  setEndDate(e.target.value);
                }}
                className="bg-transparent font-semibold text-stone-700 focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="text-stone-500 font-semibold mr-1">Cepat:</span>
              {(
                [
                  { id: 'today', label: 'Hari Ini' },
                  { id: '7d', label: '7 Hari' },
                  { id: 'month', label: 'Bulan Ini' },
                  { id: 'all', label: 'Semua Periode' },
                ] as const
              ).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyPresetRange(p.id)}
                  className="px-3 py-1.5 rounded-lg bg-stone-100 hover:bg-emerald-50 hover:text-[#064E3B] font-bold text-stone-600 border border-stone-200 transition cursor-pointer"
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={reportSearch}
                onChange={(e) => setReportSearch(e.target.value)}
                placeholder="Filter cepat kode, nama driver/warga, lokasi, atau fasilitas..."
                className="w-full pl-10 pr-4 py-2 bg-[#FAFAF9] border border-stone-200 rounded-xl text-xs font-medium focus:outline-none focus:border-[#10B981]"
              />
            </div>
            <div className="flex items-center gap-2">
              <Filter className="w-4 h-4 text-stone-400 shrink-0" />
              <select
                value={reportStatusFilter}
                onChange={(e) => setReportStatusFilter(e.target.value)}
                className="bg-[#FAFAF9] border border-stone-200 rounded-xl px-3 py-2 text-xs font-semibold text-stone-700"
              >
                <option value="ALL">Semua Status</option>
                {reportTab === 'transports' && (
                  <>
                    <option value="Terverifikasi">Terverifikasi</option>
                    <option value="Menunggu Validasi">Menunggu Validasi</option>
                    <option value="Selesai">Selesai</option>
                  </>
                )}
                {reportTab === 'deposits' && (
                  <>
                    <option value="Tercatat">Tercatat</option>
                    <option value="Terverifikasi">Terverifikasi</option>
                    <option value="Selesai">Selesai</option>
                    <option value="Ditolak">Ditolak</option>
                  </>
                )}
                {reportTab === 'withdrawals' && (
                  <>
                    <option value="Menunggu">Menunggu</option>
                    <option value="Disetujui">Disetujui</option>
                    <option value="Ditolak">Ditolak</option>
                  </>
                )}
              </select>
            </div>
          </div>
        </div>

        {/* OFFICIAL LETTERHEAD */}
        <div className="border-b-4 border-double border-stone-800 pb-4">
          <div className="flex items-center justify-center gap-4 text-center">
            <div className="hidden sm:block print:block shrink-0">
              <EcoLogoSVG className="w-12 h-12" />
            </div>
            <div className="space-y-0.5">
              <p className="text-xs font-bold uppercase tracking-widest text-stone-600">
                PEMERINTAH KABUPATEN DEMAK
              </p>
              <h3 className="text-lg sm:text-xl font-extrabold uppercase tracking-wide text-[#1E293B]">
                DINAS LINGKUNGAN HIDUP KABUPATEN DEMAK
              </h3>
              <p className="text-xs text-stone-600">
                Jl. Bayangkara Baru No. 1, Mangunjiwan, Kec. Demak, Kabupaten Demak, Jawa Tengah 59515
              </p>
            </div>
          </div>
          <div className="text-center mt-3 pt-2.5 border-t border-stone-200">
            <p className="text-xs sm:text-sm font-extrabold text-[#064E3B] uppercase tracking-wide">
              {reportTitle}
            </p>
            <p className="text-[11px] font-semibold text-stone-600 mt-0.5">{periodText}</p>
          </div>
        </div>

        {/* SUMMARY STRIP */}
        {reportTab === 'transports' && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 print:grid-cols-3 print:gap-2.5">
            <div className="p-4 rounded-xl bg-[#FAFAF9] border border-stone-200 print:p-2.5 print:bg-white">
              <span className="text-[11px] font-bold text-stone-500 uppercase">Total Ritase</span>
              <p className="text-xl font-extrabold text-[#1E293B] mt-1 print:text-base">
                {filteredTransports.length} Ritase
              </p>
              <p className="text-[11px] text-stone-500 mt-0.5">
                {transportSummary.verifiedCount} Terverifikasi/Selesai • {transportSummary.pendingCount} Menunggu
              </p>
            </div>
            <div className="p-4 rounded-xl bg-[#FAFAF9] border border-stone-200 print:p-2.5 print:bg-white">
              <span className="text-[11px] font-bold text-stone-500 uppercase">Total Tonase</span>
              <p className="text-xl font-extrabold text-[#064E3B] mt-1 print:text-base">
                {transportSummary.totalTons} Ton
              </p>
              <p className="text-[11px] text-stone-500 mt-0.5">
                Akumulasi {transportSummary.totalKg.toLocaleString('id-ID')} kg
              </p>
            </div>
            <div className="p-4 rounded-xl bg-[#FAFAF9] border border-stone-200 print:p-2.5 print:bg-white">
              <span className="text-[11px] font-bold text-stone-500 uppercase">Fasilitas Terpantau</span>
              <p className="text-xl font-extrabold text-[#D97706] mt-1 print:text-base">
                {facilities.length} Unit TPA / 3R
              </p>
              <p className="text-[11px] text-stone-500 mt-0.5">TPA, TPS 3R &amp; Bank Sampah</p>
            </div>
          </div>
        )}

        {reportTab === 'deposits' && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 print:grid-cols-3 print:gap-2.5">
            <div className="p-4 rounded-xl bg-[#FAFAF9] border border-stone-200 print:p-2.5 print:bg-white">
              <span className="text-[11px] font-bold text-stone-500 uppercase">Total Transaksi Setoran</span>
              <p className="text-xl font-extrabold text-[#1E293B] mt-1 print:text-base">
                {filteredDeposits.length} Setoran
              </p>
              <p className="text-[11px] text-stone-500 mt-0.5">
                {depositSummary.verifiedCount} Terverifikasi/Selesai • {depositSummary.rejectedCount} Ditolak
              </p>
            </div>
            <div className="p-4 rounded-xl bg-[#FAFAF9] border border-stone-200 print:p-2.5 print:bg-white">
              <span className="text-[11px] font-bold text-stone-500 uppercase">Total Berat Disetor (Valid)</span>
              <p className="text-xl font-extrabold text-[#D97706] mt-1 print:text-base">
                {depositSummary.totalKg.toFixed(1)} Kg
              </p>
              <p className="text-[11px] text-stone-500 mt-0.5">Dari {depositSummary.validCount} setoran aktif</p>
            </div>
            <div className="p-4 rounded-xl bg-[#FAFAF9] border border-stone-200 print:p-2.5 print:bg-white">
              <span className="text-[11px] font-bold text-stone-500 uppercase">Total Nilai Tabungan (Valid)</span>
              <p className="text-xl font-extrabold text-[#064E3B] mt-1 print:text-base">
                Rp {depositSummary.totalIdr.toLocaleString('id-ID')}
              </p>
              <p className="text-[11px] text-stone-500 mt-0.5">Tidak termasuk setoran ditolak</p>
            </div>
          </div>
        )}

        {reportTab === 'withdrawals' && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 print:grid-cols-3 print:gap-2.5">
            <div className="p-4 rounded-xl bg-[#FAFAF9] border border-stone-200 print:p-2.5 print:bg-white">
              <span className="text-[11px] font-bold text-stone-500 uppercase">Total Pengajuan</span>
              <p className="text-xl font-extrabold text-[#1E293B] mt-1 print:text-base">
                {filteredWithdrawals.length} Pengajuan
              </p>
              <p className="text-[11px] text-stone-500 mt-0.5">
                {withdrawalSummary.approvedCount} Disetujui • {withdrawalSummary.rejectedCount} Ditolak
              </p>
            </div>
            <div className="p-4 rounded-xl bg-[#FAFAF9] border border-stone-200 print:p-2.5 print:bg-white">
              <span className="text-[11px] font-bold text-stone-500 uppercase">Menunggu Proses</span>
              <p className="text-xl font-extrabold text-[#D97706] mt-1 print:text-base">
                {withdrawalSummary.pendingCount} Pengajuan
              </p>
              <p className="text-[11px] text-stone-500 mt-0.5">
                Senilai Rp {withdrawalSummary.pendingIdr.toLocaleString('id-ID')}
              </p>
            </div>
            <div className="p-4 rounded-xl bg-[#FAFAF9] border border-stone-200 print:p-2.5 print:bg-white">
              <span className="text-[11px] font-bold text-stone-500 uppercase">Total Dicairkan (Disetujui)</span>
              <p className="text-xl font-extrabold text-[#064E3B] mt-1 print:text-base">
                Rp {withdrawalSummary.approvedIdr.toLocaleString('id-ID')}
              </p>
              <p className="text-[11px] text-stone-500 mt-0.5">Dana tersalurkan ke warga</p>
            </div>
          </div>
        )}

        {/* TABLE BY ACTIVE REPORT TAB */}
        <div className="overflow-x-auto rounded-2xl border border-stone-200 print:overflow-visible print:rounded-none print:border-stone-400">
          {reportTab === 'transports' && (
            <table className="w-full text-left border-collapse text-xs print:text-[10px]">
              <thead>
                <tr className="bg-stone-50 border-b border-stone-200 text-[11px] font-bold uppercase text-stone-600 print:bg-stone-100 print:text-[9px] print:border-stone-400">
                  <th className="py-3 px-3.5 print:py-2 print:px-2">No</th>
                  <th className="py-3 px-3.5 print:py-2 print:px-2">Tiket</th>
                  <th className="py-3 px-3.5 print:py-2 print:px-2">Tanggal</th>
                  <th className="py-3 px-3.5 print:py-2 print:px-2">Driver / Armada</th>
                  <th className="py-3 px-3.5 print:py-2 print:px-2">Kategori</th>
                  <th className="py-3 px-3.5 print:py-2 print:px-2">Asal → Tujuan</th>
                  <th className="py-3 px-3.5 text-right print:py-2 print:px-2">Berat (Kg)</th>
                  <th className="py-3 px-3.5 text-center print:py-2 print:px-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 print:divide-stone-300">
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
                      <td className="py-3 px-3.5 text-stone-500 print:py-1.5 print:px-2">{idx + 1}</td>
                      <td className="py-3 px-3.5 font-bold text-[#064E3B] print:py-1.5 print:px-2">
                        {t.ticket_code}
                      </td>
                      <td className="py-3 px-3.5 whitespace-nowrap print:py-1.5 print:px-2">
                        {t.transport_date}
                      </td>
                      <td className="py-3 px-3.5 print:py-1.5 print:px-2">
                        <div className="font-semibold">{t.driver_name}</div>
                        <div className="text-[11px] text-stone-500 print:text-[9px]">{t.vehicle_number}</div>
                      </td>
                      <td className="py-3 px-3.5 print:py-1.5 print:px-2">{t.waste_type_name}</td>
                      <td className="py-3 px-3.5 print:py-1.5 print:px-2">
                        {t.origin_location} → {t.destination}
                      </td>
                      <td className="py-3 px-3.5 text-right font-bold whitespace-nowrap print:py-1.5 print:px-2">
                        {Number(t.weight_kg).toLocaleString('id-ID')}
                      </td>
                      <td className="py-3 px-3.5 text-center print:py-1.5 print:px-2">{t.status}</td>
                    </tr>
                  ))
                )}
              </tbody>
              {filteredTransports.length > 0 && (
                <tfoot>
                  <tr className="bg-emerald-50/80 border-t-2 border-emerald-200 font-extrabold text-[#064E3B] print:bg-stone-100 print:border-stone-400">
                    <td colSpan={6} className="py-3 px-3.5 text-right uppercase print:py-2 print:px-2">
                      Total Keseluruhan ({filteredTransports.length} Ritase)
                    </td>
                    <td className="py-3 px-3.5 text-right whitespace-nowrap print:py-2 print:px-2">
                      {transportSummary.totalKg.toLocaleString('id-ID')} kg
                    </td>
                    <td className="py-3 px-3.5 text-center whitespace-nowrap print:py-2 print:px-2">
                      {transportSummary.totalTons} Ton
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          )}

          {reportTab === 'deposits' && (
            <table className="w-full text-left border-collapse text-xs print:text-[10px]">
              <thead>
                <tr className="bg-stone-50 border-b border-stone-200 text-[11px] font-bold uppercase text-stone-600 print:bg-stone-100 print:text-[9px] print:border-stone-400">
                  <th className="py-3 px-3.5 print:py-2 print:px-2">No</th>
                  <th className="py-3 px-3.5 print:py-2 print:px-2">Kode</th>
                  <th className="py-3 px-3.5 print:py-2 print:px-2">Tanggal</th>
                  <th className="py-3 px-3.5 print:py-2 print:px-2">Nama Warga</th>
                  <th className="py-3 px-3.5 print:py-2 print:px-2">Fasilitas</th>
                  <th className="py-3 px-3.5 print:py-2 print:px-2">Kategori</th>
                  <th className="py-3 px-3.5 text-right print:py-2 print:px-2">Berat (Kg)</th>
                  <th className="py-3 px-3.5 text-right print:py-2 print:px-2">Nilai (Rp)</th>
                  <th className="py-3 px-3.5 text-center print:py-2 print:px-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 print:divide-stone-300">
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
                      <td className="py-3 px-3.5 text-stone-500 print:py-1.5 print:px-2">{idx + 1}</td>
                      <td className="py-3 px-3.5 font-bold text-[#064E3B] print:py-1.5 print:px-2">
                        {d.deposit_code}
                      </td>
                      <td className="py-3 px-3.5 whitespace-nowrap print:py-1.5 print:px-2">
                        {d.deposit_date}
                      </td>
                      <td className="py-3 px-3.5 font-semibold print:py-1.5 print:px-2">{d.citizen_name}</td>
                      <td className="py-3 px-3.5 print:py-1.5 print:px-2">{d.facility_name}</td>
                      <td className="py-3 px-3.5 print:py-1.5 print:px-2">{d.waste_category}</td>
                      <td className="py-3 px-3.5 text-right font-bold print:py-1.5 print:px-2">
                        {Number(d.weight_kg).toLocaleString('id-ID')}
                      </td>
                      <td className="py-3 px-3.5 text-right font-bold whitespace-nowrap print:py-1.5 print:px-2">
                        Rp {Number(d.estimated_value_idr).toLocaleString('id-ID')}
                      </td>
                      <td className="py-3 px-3.5 text-center print:py-1.5 print:px-2">{d.status}</td>
                    </tr>
                  ))
                )}
              </tbody>
              {filteredDeposits.length > 0 && (
                <tfoot>
                  <tr className="bg-emerald-50/80 border-t-2 border-emerald-200 font-extrabold text-[#064E3B] print:bg-stone-100 print:border-stone-400">
                    <td colSpan={6} className="py-3 px-3.5 text-right uppercase print:py-2 print:px-2">
                      Total Setoran Valid ({depositSummary.validCount} Transaksi)
                    </td>
                    <td className="py-3 px-3.5 text-right whitespace-nowrap print:py-2 print:px-2">
                      {depositSummary.totalKg.toFixed(1)} kg
                    </td>
                    <td className="py-3 px-3.5 text-right whitespace-nowrap print:py-2 print:px-2">
                      Rp {depositSummary.totalIdr.toLocaleString('id-ID')}
                    </td>
                    <td className="py-3 px-3.5 text-center print:py-2 print:px-2">-</td>
                  </tr>
                </tfoot>
              )}
            </table>
          )}

          {reportTab === 'withdrawals' && (
            <table className="w-full text-left border-collapse text-xs print:text-[10px]">
              <thead>
                <tr className="bg-stone-50 border-b border-stone-200 text-[11px] font-bold uppercase text-stone-600 print:bg-stone-100 print:text-[9px] print:border-stone-400">
                  <th className="py-3 px-3.5 print:py-2 print:px-2">No</th>
                  <th className="py-3 px-3.5 print:py-2 print:px-2">Kode</th>
                  <th className="py-3 px-3.5 print:py-2 print:px-2">Tanggal</th>
                  <th className="py-3 px-3.5 print:py-2 print:px-2">Nama Warga</th>
                  <th className="py-3 px-3.5 print:py-2 print:px-2">Fasilitas</th>
                  <th className="py-3 px-3.5 print:py-2 print:px-2">Metode &amp; Tujuan</th>
                  <th className="py-3 px-3.5 text-right print:py-2 print:px-2">Nominal (Rp)</th>
                  <th className="py-3 px-3.5 text-center print:py-2 print:px-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 print:divide-stone-300">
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
                      <td className="py-3 px-3.5 text-stone-500 print:py-1.5 print:px-2">{idx + 1}</td>
                      <td className="py-3 px-3.5 font-bold text-[#064E3B] print:py-1.5 print:px-2">
                        {w.withdrawal_code}
                      </td>
                      <td className="py-3 px-3.5 whitespace-nowrap print:py-1.5 print:px-2">
                        {parseTimestampToLocalDateKey(w.created_at) || '-'}
                      </td>
                      <td className="py-3 px-3.5 font-semibold print:py-1.5 print:px-2">{w.citizen_name}</td>
                      <td className="py-3 px-3.5 print:py-1.5 print:px-2">{w.facility_name || '-'}</td>
                      <td className="py-3 px-3.5 print:py-1.5 print:px-2">
                        {w.method}
                        {w.account_info ? ` • ${w.account_info}` : ''}
                      </td>
                      <td className="py-3 px-3.5 text-right font-bold whitespace-nowrap print:py-1.5 print:px-2">
                        Rp {Number(w.amount_idr).toLocaleString('id-ID')}
                      </td>
                      <td className="py-3 px-3.5 text-center print:py-1.5 print:px-2">{w.status}</td>
                    </tr>
                  ))
                )}
              </tbody>
              {filteredWithdrawals.length > 0 && (
                <tfoot>
                  <tr className="bg-emerald-50/80 border-t-2 border-emerald-200 font-extrabold text-[#064E3B] print:bg-stone-100 print:border-stone-400">
                    <td colSpan={6} className="py-3 px-3.5 text-right uppercase print:py-2 print:px-2">
                      Total Dicairkan ({withdrawalSummary.approvedCount} Disetujui)
                    </td>
                    <td className="py-3 px-3.5 text-right whitespace-nowrap print:py-2 print:px-2">
                      Rp {withdrawalSummary.approvedIdr.toLocaleString('id-ID')}
                    </td>
                    <td className="py-3 px-3.5 text-center print:py-2 print:px-2">-</td>
                  </tr>
                </tfoot>
              )}
            </table>
          )}
        </div>

        {/* SIGNATURE BLOCK FOR PRINT */}
        <div className="pt-6 flex flex-col sm:flex-row sm:items-end justify-between gap-6 break-inside-avoid">
          <div className="text-[11px] text-stone-500 space-y-0.5">
            <p className="font-semibold text-stone-600">Catatan Laporan:</p>
            <p>
              Dicetak oleh: {currentUser?.name || 'Admin DLH'} •{' '}
              {new Date().toLocaleDateString('id-ID', {
                day: 'numeric',
                month: 'long',
                year: 'numeric',
              })}
            </p>
            <p>Dokumen ini dihasilkan otomatis oleh Sistem Informasi SIMPAH DLH Kabupaten Demak.</p>
          </div>
          <div className="text-center text-xs space-y-12 w-64 self-end shrink-0">
            <div>
              <p className="text-stone-600">Demak, {formatDateIndo(todayKey)}</p>
              <p className="font-bold text-[#1E293B]">Kepala Bidang Pengelolaan Sampah &amp; B3</p>
            </div>
            <div>
              <p className="font-extrabold underline text-[#1E293B]">
                {currentUser?.name || 'Ir. Budi Santoso, M.T.'}
              </p>
              <p className="text-stone-500">Dinas Lingkungan Hidup Kab. Demak</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
