import React, { useMemo, useState } from 'react';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import {
  Truck,
  UserCheck,
  Factory,
  Recycle,
  ArrowUpRight,
  Plus,
  Leaf,
  Clock,
  Wallet,
} from 'lucide-react';
import { useSimpah } from '../context/SimpahContext';
import { EcoHeroPatternSVG, AdminDashboardIllustration } from './EcoIllustrations';
import { TripMiniTimeline } from './TripTimeline';

function toLocalDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const AdminDashboard: React.FC = () => {
  const { drivers, facilities, transportations, deposits, withdrawals, activeTrips, setActiveMenu } = useSimpah();
  const [chartMode, setChartMode] = useState<'area' | 'bar'>('area');
  const [chartRange, setChartRange] = useState<'1d' | '7d' | '30d' | 'all'>('all');

  const kpi = useMemo(() => {
    const validatedRows = transportations.filter((t) => t.status !== 'Menunggu Validasi');
    const pendingRows = transportations.filter((t) => t.status === 'Menunggu Validasi');
    const totalKg = transportations.reduce((sum, t) => sum + Number(t.weight_kg), 0);
    const validatedKg = validatedRows.reduce((sum, t) => sum + Number(t.weight_kg), 0);
    const pendingKg = pendingRows.reduce((sum, t) => sum + Number(t.weight_kg), 0);
    const activeDrivers = drivers.filter((d) => d.status === 'AKTIF').length;
    const tpaCandisari = facilities.find((f) => f.type === 'TPA') || facilities[0];
    const tpaPct = tpaCandisari
      ? Math.round((tpaCandisari.current_load_ton / tpaCandisari.capacity_ton) * 100)
      : 0;
    const alertFacilities = facilities
      .map((f) => ({
        ...f,
        pct: f.capacity_ton > 0 ? Math.round((f.current_load_ton / f.capacity_ton) * 100) : 0,
      }))
      .filter((f) => f.pct >= 75)
      .sort((a, b) => b.pct - a.pct);
    const tps3rList = facilities.filter((f) => f.type !== 'TPA');
    const avgRecycle =
      tps3rList.length > 0
        ? (
            tps3rList.reduce((sum, f) => sum + Number(f.recycled_percentage), 0) /
            tps3rList.length
          ).toFixed(1)
        : '0.0';
    const approvedWithdrawn = withdrawals
      .filter((w) => w.status === 'Disetujui')
      .reduce((s, w) => s + Number(w.amount_idr), 0);
    const grossCitizenBalance = deposits
      .filter((d) => d.status !== 'Ditolak')
      .reduce((s, d) => s + Number(d.estimated_value_idr), 0);

    return {
      totalKg,
      totalTons: (totalKg / 1000).toFixed(2),
      validatedTons: (validatedKg / 1000).toFixed(2),
      pendingCount: pendingRows.length,
      pendingTons: (pendingKg / 1000).toFixed(2),
      totalRitase: transportations.length,
      activeDrivers,
      totalDrivers: drivers.length,
      tpaName: tpaCandisari?.name || 'TPA Candisari',
      tpaLoad: tpaCandisari?.current_load_ton || 0,
      tpaCap: tpaCandisari?.capacity_ton || 150,
      tpaPct,
      alertFacilities,
      avgRecycle,
      citizenBalance: Math.max(0, grossCitizenBalance - approvedWithdrawn),
      citizenCount: deposits.length,
    };
  }, [transportations, drivers, facilities, deposits, withdrawals]);

  const { filteredTripsCount, trendData } = useMemo(() => {
    const now = new Date();
    const todayKey = toLocalDateKey(now);

    if (chartRange === '1d') {
      const todayRows = [...transportations]
        .filter((t) => t.transport_date === todayKey)
        .sort((a, b) => a.id - b.id);
      return {
        filteredTripsCount: todayRows.length,
        trendData: todayRows.map((t) => {
          const tons = Number((Number(t.weight_kg) / 1000).toFixed(2));
          const organik = t.waste_type_code === 'ORG' ? tons : 0;
          const anorganik = t.waste_type_code === 'ANORG' ? tons : 0;
          const b3 = t.waste_type_code !== 'ORG' && t.waste_type_code !== 'ANORG' ? tons : 0;
          const shortTime = String(t.transport_time || '').replace(/\s*WIB/i, '').trim();
          const shortCode = String(t.ticket_code || `#${t.id}`).slice(-3);
          return {
            tanggal: shortTime ? `${shortTime} (${shortCode})` : t.ticket_code,
            organik,
            anorganik,
            b3,
            total: tons,
          };
        }),
      };
    }

    const grouped: Record<
      string,
      { tanggal: string; organik: number; anorganik: number; b3: number }
    > = {};

    const cutoff =
      chartRange === 'all'
        ? null
        : toLocalDateKey(new Date(now.getTime() - (chartRange === '7d' ? 6 : 29) * 24 * 60 * 60 * 1000));

    let count = 0;
    for (const t of transportations) {
      if (cutoff && t.transport_date < cutoff) continue;
      count += 1;
      const dateKey = t.transport_date;
      if (!grouped[dateKey]) {
        const d = new Date(`${dateKey}T00:00:00`);
        const label = Number.isNaN(d.getTime())
          ? dateKey
          : d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short' });
        grouped[dateKey] = { tanggal: label, organik: 0, anorganik: 0, b3: 0 };
      }
      const tons = Number(t.weight_kg) / 1000;
      if (t.waste_type_code === 'ORG') grouped[dateKey].organik += tons;
      else if (t.waste_type_code === 'ANORG') grouped[dateKey].anorganik += tons;
      else grouped[dateKey].b3 += tons;
    }

    return {
      filteredTripsCount: count,
      trendData: Object.entries(grouped)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([, v]) => {
          const organik = Number(v.organik.toFixed(2));
          const anorganik = Number(v.anorganik.toFixed(2));
          const b3 = Number(v.b3.toFixed(2));
          return {
            tanggal: v.tanggal,
            organik,
            anorganik,
            b3,
            total: Number((organik + anorganik + b3).toFixed(2)),
          };
        }),
    };
  }, [transportations, chartRange]);

  const chartSummary = useMemo(() => {
    const sumOrg = trendData.reduce((s, d) => s + d.organik, 0);
    const sumAnorg = trendData.reduce((s, d) => s + d.anorganik, 0);
    const sumB3 = trendData.reduce((s, d) => s + d.b3, 0);
    const totalAll = sumOrg + sumAnorg + sumB3;
    const totalKg = Math.round(totalAll * 1000);
    const avgDaily = trendData.length > 0 ? totalAll / trendData.length : 0;
    const peak = trendData.reduce<(typeof trendData)[number] | null>(
      (best, cur) => (!best || cur.total > best.total ? cur : best),
      null
    );

    return {
      totalAll: totalAll.toFixed(2),
      totalKg,
      tripCount: filteredTripsCount,
      avgDaily: avgDaily.toFixed(2),
      daysCount: trendData.length,
      peakLabel: peak ? `${peak.tanggal} (${peak.total} T)` : '-',
    };
  }, [trendData, filteredTripsCount]);

  const recentTransports = transportations.slice(0, 5);

  return (
    <div className="space-y-6">
      {/* HERO BANNER */}
      <div className="bg-gradient-to-br from-[#064E3B] via-[#065F46] to-[#047857] rounded-3xl p-6 sm:p-8 text-white shadow-lg relative overflow-hidden flex flex-col md:flex-row items-center justify-between gap-6">
        <EcoHeroPatternSVG />
        <div className="relative z-10 max-w-xl space-y-3">
          <div className="inline-flex items-center space-x-2 bg-emerald-950/50 border border-emerald-400/25 px-3 py-1 rounded-full text-xs font-semibold text-emerald-200">
            <Leaf className="w-3.5 h-3.5 text-[#34D399]" />
            <span>Kendali Operasional Kebersihan &amp; Persampahan</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight leading-snug">
            Pantau Kebersihan Kabupaten Demak Secara Terpadu
          </h2>
          <p className="text-xs sm:text-sm text-emerald-100/90 leading-relaxed">
            Data ritase armada truk, timbangan TPA Candisari Mranggen, serta capaian pengolahan
            Bank Sampah &amp; TPS 3R tersimpan persisten dan terintegrasi langsung.
          </p>
          <div className="pt-2 flex flex-wrap gap-3">
            <button
              onClick={() => setActiveMenu('transports')}
              className="bg-[#D97706] hover:bg-amber-600 text-white font-bold text-xs px-5 py-3 rounded-2xl shadow-md flex items-center space-x-2 transition-all cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Kelola Pengangkutan &amp; Driver</span>
            </button>
            <button
              onClick={() => setActiveMenu('facilities')}
              className="bg-white/15 hover:bg-white/25 text-white font-bold text-xs px-4 py-3 rounded-2xl backdrop-blur-xs transition-all cursor-pointer"
            >
              Pantau Kapasitas TPA
            </button>
          </div>
        </div>

        <div className="relative z-10 shrink-0 bg-emerald-950/30 p-4 rounded-3xl border border-emerald-400/20 backdrop-blur-xs">
          <AdminDashboardIllustration className="w-56 sm:w-64 h-32 sm:h-36" />
        </div>
      </div>

      {/* 4 KPI CARDS */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        <div className="bg-white rounded-2xl p-5 border border-stone-200/80 shadow-xs hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-stone-500">Total Sampah Terangkut</span>
            <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-[#10B981] flex items-center justify-center">
              <Truck className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline space-x-2">
            <span className="text-3xl font-extrabold text-[#1E293B]">{kpi.totalTons}</span>
            <span className="text-xs font-bold text-stone-500">Ton</span>
          </div>
          <div className="mt-2.5 flex items-center text-xs font-semibold text-[#10B981]">
            <ArrowUpRight className="w-4 h-4 mr-1 shrink-0" />
            <span>
              {kpi.totalKg.toLocaleString('id-ID')} kg ({kpi.totalRitase} ritase)
            </span>
          </div>
          {kpi.pendingCount > 0 && (
            <p className="mt-1 text-[11px] font-semibold text-[#D97706]">
              Tervalidasi: {kpi.validatedTons} T • Menunggu validasi: {kpi.pendingTons} T ({kpi.pendingCount})
            </p>
          )}
        </div>

        <div className="bg-white rounded-2xl p-5 border border-stone-200/80 shadow-xs hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-stone-500">Armada Driver Aktif</span>
            <div className="w-10 h-10 rounded-2xl bg-amber-50 text-[#D97706] flex items-center justify-center">
              <UserCheck className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline space-x-2">
            <span className="text-3xl font-extrabold text-[#1E293B]">{kpi.activeDrivers}</span>
            <span className="text-xs font-bold text-stone-500">/ {kpi.totalDrivers} Armada</span>
          </div>
          <div className="mt-2.5 text-xs text-stone-500 font-medium">
            Siap melayani 14 Kecamatan Demak
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-stone-200/80 shadow-xs hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-stone-500">Kapasitas TPA Candisari</span>
            <div className="w-10 h-10 rounded-2xl bg-emerald-50 text-[#064E3B] flex items-center justify-center">
              <Factory className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline space-x-2">
            <span
              className={`text-3xl font-extrabold ${
                kpi.tpaPct > 100 ? 'text-red-600' : 'text-[#1E293B]'
              }`}
            >
              {kpi.tpaPct}%
            </span>
            <span className="text-xs font-bold text-stone-500">
              ({kpi.tpaLoad}/{kpi.tpaCap} T)
            </span>
            {kpi.tpaPct > 100 && (
              <span className="text-[10px] font-extrabold bg-red-600 text-white px-2 py-0.5 rounded-full">
                OVERLOAD
              </span>
            )}
          </div>
          <div className="mt-2.5 w-full h-2 bg-stone-100 rounded-full overflow-hidden">
            <div
              className={`h-full rounded-full ${
                kpi.tpaPct >= 90 ? 'bg-red-600' : kpi.tpaPct >= 75 ? 'bg-[#D97706]' : 'bg-[#10B981]'
              }`}
              style={{ width: `${Math.min(100, kpi.tpaPct)}%` }}
            />
          </div>
        </div>

        <div className="bg-white rounded-2xl p-5 border border-stone-200/80 shadow-xs hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-stone-500">Persentase Daur Ulang 3R</span>
            <div className="w-10 h-10 rounded-2xl bg-teal-50 text-teal-700 flex items-center justify-center">
              <Recycle className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-3 flex items-baseline space-x-2">
            <span className="text-3xl font-extrabold text-[#1E293B]">{kpi.avgRecycle}%</span>
            <span className="text-xs font-bold text-stone-500">Rata-rata 3R</span>
          </div>
          <div className="mt-2.5 text-xs text-teal-700 font-semibold">
            TPS 3R Bintoro, Sayung &amp; Bank Sampah
          </div>
        </div>
      </div>

      {/* FACILITY CAPACITY ALERT SUMMARY (WASPADA / KRITIS / OVERLOAD) */}
      {kpi.alertFacilities.length > 0 && (
        <div className="bg-amber-50/80 border border-amber-200 rounded-2xl px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-extrabold text-amber-950">
              Peringatan Okupansi Fasilitas ({kpi.alertFacilities.length}):
            </span>
            {kpi.alertFacilities.map((f) => (
              <span
                key={f.id}
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                  f.pct > 100 || f.pct >= 90
                    ? 'bg-red-100 text-red-900 border-red-200'
                    : 'bg-amber-100 text-amber-900 border-amber-300'
                }`}
              >
                {f.name} ({f.pct}%)
              </span>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setActiveMenu('facilities')}
            className="text-xs font-extrabold text-[#064E3B] hover:underline shrink-0 self-start sm:self-auto cursor-pointer"
          >
            Kelola Kapasitas →
          </button>
        </div>
      )}

      {/* LIVE ARMADA TRACKING (TEMPORARY ACTIVE TRIPS) */}
      <div className="bg-white rounded-2xl p-6 border border-stone-200/80 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center space-x-2.5">
            <span className="w-2.5 h-2.5 rounded-full bg-[#10B981] animate-pulse" />
            <div>
              <h3 className="text-base font-extrabold text-[#1E293B]">
                Alur Perjalanan Armada Live ({activeTrips.length} Beroperasi)
              </h3>
              <p className="text-xs text-stone-500">
                Status operasional driver secara real-time (tahap Selesai ter-reset otomatis tiap pukul 07:00 WIB)
              </p>
            </div>
          </div>
          <button
            onClick={() => setActiveMenu('transports')}
            className="text-xs font-bold text-[#064E3B] hover:underline self-start sm:self-auto cursor-pointer"
          >
            Buka Log Pengangkutan →
          </button>
        </div>

        {activeTrips.length === 0 ? (
          <div className="p-4 rounded-xl bg-[#FAFAF9] border border-stone-200/70 text-xs text-stone-500 text-center">
            Semua armada sedang standby. Status akan muncul otomatis saat driver memilih tahap perjalanan.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {activeTrips.map((trip) => (
              <div
                key={trip.driver_id}
                className="p-4 rounded-2xl bg-gradient-to-b from-white to-emerald-50/40 border border-emerald-200/90 shadow-2xs space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                        trip.current_step === 4
                          ? 'bg-emerald-100 text-[#059669]'
                          : 'bg-[#064E3B] text-white'
                      }`}
                    >
                      <Truck className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-[#1E293B] truncate">
                        {trip.driver_name || `Driver #${trip.driver_id}`}
                      </p>
                      <p className="text-[11px] text-stone-500 truncate">{trip.vehicle_number}</p>
                    </div>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-1 rounded-full text-white shrink-0 ${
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

      {/* CHART & RECENT ACTIVITY */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-2xl p-6 border border-stone-200/80 shadow-xs flex flex-col justify-between gap-5">
          <div>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
            <div>
              <h3 className="text-base font-extrabold text-[#1E293B]">
                Tren Pengangkutan Sampah Harian &amp; Total Keseluruhan
              </h3>
              <p className="text-xs text-stone-500">
                Tonase harian per kategori (Organik, Anorganik, B3/Residu) beserta total gabungan harian
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 self-start">
              <div className="inline-flex bg-stone-100 p-1 rounded-xl border border-stone-200">
                {(
                  [
                    { key: '1d', label: '1 Hari' },
                    { key: '7d', label: '7 Hari' },
                    { key: '30d', label: '1 Bulan' },
                    { key: 'all', label: 'Semua' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.key}
                    onClick={() => setChartRange(opt.key)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                      chartRange === opt.key ? 'bg-white text-[#064E3B] shadow-2xs' : 'text-stone-500'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <div className="inline-flex bg-stone-100 p-1 rounded-xl border border-stone-200">
                <button
                  onClick={() => setChartMode('area')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                    chartMode === 'area' ? 'bg-[#064E3B] text-white' : 'text-stone-600'
                  }`}
                >
                  Area
                </button>
                <button
                  onClick={() => setChartMode('bar')}
                  className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                    chartMode === 'bar' ? 'bg-[#064E3B] text-white' : 'text-stone-600'
                  }`}
                >
                  Batang
                </button>
              </div>
            </div>
          </div>

          <div className="h-72 w-full">
            {trendData.length === 0 ? (
              <div className="h-full rounded-2xl border border-dashed border-stone-200 bg-[#FAFAF9] flex flex-col items-center justify-center text-center px-4 gap-3">
                <p className="text-xs font-semibold text-stone-500">
                  {chartRange === '1d'
                    ? 'Belum ada ritase pengangkutan yang masuk hari ini.'
                    : 'Belum ada data pengangkutan pada rentang waktu yang dipilih.'}
                </p>
                {chartRange !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setChartRange('all')}
                    className="px-3.5 py-1.5 rounded-xl bg-[#064E3B] hover:bg-emerald-950 text-white text-[11px] font-bold cursor-pointer"
                  >
                    Tampilkan Semua Riwayat
                  </button>
                )}
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                {chartMode === 'area' ? (
                  <AreaChart data={trendData} margin={{ top: 10, right: 15, left: -15, bottom: 0 }}>
                    <defs>
                      <linearGradient id="gradTotal" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#064E3B" stopOpacity={0.18} />
                        <stop offset="95%" stopColor="#064E3B" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="gradOrg" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10B981" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#10B981" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="gradAnorg" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#D97706" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="#D97706" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="gradB3" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#DC2626" stopOpacity={0.25} />
                        <stop offset="95%" stopColor="#DC2626" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E7E5E4" />
                    <XAxis dataKey="tanggal" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} />
                    <YAxis tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FAFAF9',
                        borderRadius: '14px',
                        border: '1px solid #D6D3D1',
                        fontSize: '12px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                    <Area
                      type="monotone"
                      dataKey="total"
                      name={chartRange === '1d' ? 'Total Ritase (Ton)' : 'Total Harian (Ton)'}
                      stroke="#064E3B"
                      strokeWidth={2.5}
                      strokeDasharray="5 4"
                      dot={{ r: 3.5 }}
                      fill="url(#gradTotal)"
                    />
                    <Area
                      type="monotone"
                      dataKey="organik"
                      name="Organik (Ton)"
                      stroke="#10B981"
                      strokeWidth={2.5}
                      dot={{ r: 3 }}
                      fill="url(#gradOrg)"
                    />
                    <Area
                      type="monotone"
                      dataKey="anorganik"
                      name="Anorganik (Ton)"
                      stroke="#D97706"
                      strokeWidth={2.5}
                      dot={{ r: 3 }}
                      fill="url(#gradAnorg)"
                    />
                    <Area
                      type="monotone"
                      dataKey="b3"
                      name="B3 / Residu (Ton)"
                      stroke="#DC2626"
                      strokeWidth={2}
                      dot={{ r: 3 }}
                      fill="url(#gradB3)"
                    />
                  </AreaChart>
                ) : (
                  <BarChart data={trendData} margin={{ top: 10, right: 15, left: -15, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#E7E5E4" />
                    <XAxis dataKey="tanggal" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} />
                    <YAxis tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FAFAF9',
                        borderRadius: '14px',
                        border: '1px solid #D6D3D1',
                        fontSize: '12px',
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                    <Bar
                      dataKey="total"
                      name={chartRange === '1d' ? 'Total Ritase (Ton)' : 'Total Harian (Ton)'}
                      fill="#064E3B"
                      radius={[6, 6, 0, 0]}
                    />
                    <Bar dataKey="organik" name="Organik (Ton)" fill="#10B981" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="anorganik" name="Anorganik (Ton)" fill="#D97706" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="b3" name="B3 / Residu (Ton)" fill="#DC2626" radius={[6, 6, 0, 0]} />
                  </BarChart>
                )}
              </ResponsiveContainer>
            )}
          </div>
          </div>

          {/* SUMMARY STRIP FILLING SPACE BELOW CHART */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-stone-100">
            <div className="p-3 rounded-xl bg-[#FAFAF9] border border-stone-200/80">
              <span className="text-[10px] font-bold uppercase text-stone-500 block">
                Total Ritase (
                {chartRange === '1d'
                  ? '1 Hari'
                  : chartRange === '7d'
                  ? '7 Hari'
                  : chartRange === '30d'
                  ? '1 Bulan'
                  : 'Semua'}
                )
              </span>
              <span className="text-base font-extrabold text-[#1E293B] mt-0.5 block">
                {chartSummary.tripCount} Ritase
              </span>
            </div>
            <div className="p-3 rounded-xl bg-[#FAFAF9] border border-stone-200/80">
              <span className="text-[10px] font-bold uppercase text-stone-500 block">
                {chartRange === '1d' ? 'Rata-rata / Ritase' : 'Rata-rata Harian'}
              </span>
              <span className="text-base font-extrabold text-[#1E293B] mt-0.5 block">
                {chartSummary.avgDaily} {chartRange === '1d' ? 'T/rit' : 'T/hari'}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-[#FAFAF9] border border-stone-200/80">
              <span className="text-[10px] font-bold uppercase text-stone-500 block">
                Puncak Tertinggi
              </span>
              <span className="text-sm font-extrabold text-[#D97706] mt-0.5 block truncate">
                {chartSummary.peakLabel}
              </span>
            </div>
            <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200/80">
              <span className="text-[10px] font-bold uppercase text-[#064E3B] block">
                Total Semua Sampah (
                {chartRange === '1d'
                  ? '1 Hari'
                  : chartRange === '7d'
                  ? '7 Hari'
                  : chartRange === '30d'
                  ? '1 Bulan'
                  : 'Semua'}
                )
              </span>
              <span className="text-base font-extrabold text-[#064E3B] mt-0.5 block">
                {chartSummary.totalAll} Ton
              </span>
              <span className="text-[10px] font-semibold text-emerald-700 block">
                {chartSummary.totalKg.toLocaleString('id-ID')} kg
              </span>
            </div>
          </div>
        </div>

        {/* RECENT ACTIVITY */}
        <div className="bg-white rounded-2xl p-6 border border-stone-200/80 shadow-xs flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-base font-extrabold text-[#1E293B]">Aktivitas Pengangkutan Terbaru</h3>
              <Clock className="w-4 h-4 text-stone-400" />
            </div>

            {recentTransports.length === 0 ? (
              <p className="text-xs text-stone-400 py-8 text-center">Belum ada aktivitas pengangkutan.</p>
            ) : (
              <div className="space-y-3">
                {recentTransports.map((item) => (
                  <div
                    key={item.id}
                    className="p-3 rounded-xl bg-[#FAFAF9] border border-stone-200/70 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center space-x-2">
                        <span className="text-[11px] font-extrabold text-[#064E3B]">
                          {item.ticket_code}
                        </span>
                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900 font-bold">
                          {item.waste_type_code}
                        </span>
                      </div>
                      <p className="text-xs font-bold text-[#1E293B] truncate mt-0.5">
                        {item.origin_location}
                      </p>
                      <p className="text-[11px] text-stone-500 truncate">
                        {item.driver_name} • {item.transport_date}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="text-xs font-extrabold text-[#1E293B] block">
                        {Number(item.weight_kg).toLocaleString('id-ID')} kg
                      </span>
                      <span className="text-[10px] font-semibold text-[#10B981]">{item.status}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <button
            onClick={() => setActiveMenu('transports')}
            className="mt-5 w-full py-2.5 bg-emerald-50 hover:bg-emerald-100 text-[#064E3B] font-bold text-xs rounded-xl border border-emerald-200 transition-colors cursor-pointer"
          >
            Lihat Semua Log Pengangkutan →
          </button>
        </div>
      </div>

      {/* RINGKASAN SALDO & LAPORAN WARGA */}
      <div className="bg-white rounded-2xl p-6 border border-stone-200/80 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center space-x-4">
          <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-[#064E3B] flex items-center justify-center shrink-0">
            <Wallet className="w-6 h-6" />
          </div>
          <div>
            <span className="text-xs font-bold text-stone-500">
              Total Saldo Tabungan Warga ({kpi.citizenCount} Setoran Bank Sampah)
            </span>
            <p className="text-2xl font-extrabold text-[#064E3B]">
              Rp {kpi.citizenBalance.toLocaleString('id-ID')}
            </p>
          </div>
        </div>
        <button
          onClick={() => setActiveMenu('citizen-deposits')}
          className="px-5 py-3 bg-[#064E3B] hover:bg-emerald-950 text-white font-bold text-xs rounded-2xl shrink-0 cursor-pointer"
        >
          Kelola Laporan &amp; Saldo Warga →
        </button>
      </div>
    </div>
  );
};
