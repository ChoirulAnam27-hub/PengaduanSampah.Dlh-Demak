import React, { useMemo, useState } from 'react';
import {
  Check,
  Navigation,
  Scale,
  Clock,
  AlertTriangle,
  ArrowRight,
  Radio,
  Camera,
  X,
  Image as ImageIcon,
  Loader2,
} from 'lucide-react';
import { useSimpah } from '../context/SimpahContext';
import { GarbageTruckIllustration } from './EcoIllustrations';
import { TRIP_STEPS } from './TripTimeline';

const DEMAK_ORIGINS = [
  'Kec. Demak Kota (Pasar Bintoro)',
  'Kec. Mranggen (Pasar Mranggen)',
  'Kec. Sayung (Kawasan Industri)',
  'Kec. Karanganyar (Pasar Karanganyar)',
  'Kec. Wedung (TPS Pesisir)',
];

function getTodayDateInput(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const DriverWorkspace: React.FC = () => {
  const {
    currentUser,
    activeMenu,
    drivers,
    wasteTypes,
    facilities,
    transportations,
    activeTrips,
    updateActiveTrip,
    createTransportation,
    showToast,
  } = useSimpah();

  const activeDriver = useMemo(() => {
    if (currentUser?.driver_id) {
      return drivers.find((d) => d.id === currentUser.driver_id) || drivers[0];
    }
    return drivers.find((d) => d.status === 'AKTIF') || drivers[0];
  }, [drivers, currentUser]);

  const savedActiveTrip = useMemo(() => {
    if (!activeDriver) return undefined;
    return activeTrips.find((t) => t.driver_id === activeDriver.id);
  }, [activeTrips, activeDriver]);

  const isDriverInactive = activeDriver?.status === 'NONAKTIF';

  const currentStep = savedActiveTrip ? savedActiveTrip.current_step : 0;
  const [wasteTypeId, setWasteTypeId] = useState<string>('1');
  const [originLocation, setOriginLocation] = useState<string>(DEMAK_ORIGINS[0]);
  const [destination, setDestination] = useState<string>('TPA Candisari Mranggen');
  const [weightKg, setWeightKg] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [proofImage, setProofImage] = useState<string | null>(null);
  const [submittingStep, setSubmittingStep] = useState(false);
  const [submittingWeight, setSubmittingWeight] = useState(false);
  const [previewProof, setPreviewProof] = useState<{ ticket: string; image: string } | null>(null);

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast('File harus berupa gambar (JPG/PNG).', 'error');
      return;
    }
    if (file.size > 1.5 * 1024 * 1024) {
      showToast('Ukuran foto maksimal 1.5 MB.', 'error');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setProofImage(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const selectedFacility = useMemo(
    () => facilities.find((f) => f.name === destination),
    [facilities, destination]
  );
  const isDestinationFullOrOverload =
    Boolean(selectedFacility) && selectedFacility!.current_load_ton >= selectedFacility!.capacity_ton;

  const handleSelectStep = async (step: number, title: string) => {
    if (submittingStep) return;
    if (!activeDriver) {
      showToast('Tidak ada driver aktif yang tersedia.', 'error');
      return;
    }
    if (isDriverInactive) {
      showToast('Armada sedang dinonaktifkan oleh Admin DLH.', 'error');
      return;
    }
    setSubmittingStep(true);
    try {
      const ok = await updateActiveTrip({
        driver_id: activeDriver.id,
        current_step: step,
        origin_location: originLocation,
        destination,
      });
      if (ok) {
        if (step === 4) {
          showToast('Perjalanan selesai (Tahap 4) — akan ter-reset otomatis pukul 07:00 WIB.');
        } else {
          showToast(`Status perjalanan live diperbarui: ${title}`);
        }
      }
    } finally {
      setSubmittingStep(false);
    }
  };

  const addPreset = (amount: number) => {
    const current = Number(weightKg) || 0;
    setWeightKg(String(current + amount));
  };

  const handleSubmitWeight = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingWeight) return;
    if (!activeDriver) {
      showToast('Tidak ada driver aktif yang tersedia.', 'error');
      return;
    }
    if (isDriverInactive) {
      showToast('Armada sedang dinonaktifkan oleh Admin DLH.', 'error');
      return;
    }
    if (!weightKg || Number(weightKg) <= 0) {
      showToast('Masukkan berat bersih muatan sampah terlebih dahulu!', 'error');
      return;
    }

    setSubmittingWeight(true);
    try {
      const ok = await createTransportation({
        driver_id: activeDriver.id,
        waste_type_id: Number(wasteTypeId),
        weight_kg: Number(weightKg),
        origin_location: originLocation,
        destination,
        transport_date: getTodayDateInput(),
        status: 'Selesai',
        notes: notes || 'Input cepat operasional driver lapangan',
        proof_image: proofImage,
      });

      if (ok) {
        setWeightKg('');
        setNotes('');
        setProofImage(null);
      }
    } finally {
      setSubmittingWeight(false);
    }
  };

  const driverTrips = useMemo(() => {
    if (!activeDriver) return [];
    return transportations.filter((t) => t.driver_id === activeDriver.id);
  }, [transportations, activeDriver]);

  if (activeMenu === 'driver-history') {
    return (
      <div className="bg-white rounded-2xl p-4 sm:p-6 border border-stone-200/80 shadow-xs space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base sm:text-lg font-extrabold text-[#1E293B]">
              Riwayat Ritase Pribadi ({activeDriver?.name || 'Driver'})
            </h2>
            <p className="text-xs text-stone-500">
              Daftar pengangkutan yang telah diselesaikan dan tersinkron ke Dashboard Admin DLH
            </p>
          </div>
          <span className="text-xs font-bold bg-emerald-50 text-[#064E3B] px-3 py-1 rounded-full border border-emerald-200 shrink-0">
            {driverTrips.length} Ritase
          </span>
        </div>

        {/* MOBILE CARD LIST */}
        <div className="md:hidden space-y-3">
          {driverTrips.length === 0 ? (
            <div className="py-8 text-center text-xs text-stone-400 bg-[#FAFAF9] rounded-2xl border border-stone-200/80">
              Belum ada riwayat ritase hari ini.
            </div>
          ) : (
            driverTrips.map((t) => (
              <div
                key={t.id}
                className="p-4 rounded-2xl bg-[#FAFAF9] border border-stone-200/80 space-y-2.5 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-extrabold text-[#064E3B]">{t.ticket_code}</span>
                  <span className="bg-emerald-100 text-emerald-900 px-2.5 py-0.5 rounded-full text-[10px] font-bold">
                    {t.status}
                  </span>
                </div>
                <p className="font-bold text-[#1E293B] leading-snug">
                  {t.origin_location} → {t.destination}
                </p>
                {t.notes && (
                  <p className="text-[11px] text-stone-500 italic line-clamp-2">{t.notes}</p>
                )}
                <div className="flex items-center justify-between text-[11px] text-stone-500 pt-1 border-t border-stone-200/70">
                  <span>
                    {t.waste_type_name} • {t.transport_date}
                  </span>
                  <div className="flex items-center gap-2">
                    {t.proof_image && (
                      <button
                        type="button"
                        onClick={() => setPreviewProof({ ticket: t.ticket_code, image: t.proof_image! })}
                        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-50 text-[#064E3B] border border-emerald-200 text-[10px] font-bold cursor-pointer"
                      >
                        <ImageIcon className="w-3 h-3" />
                        <span>Bukti</span>
                      </button>
                    )}
                    <span className="text-sm font-extrabold text-[#1E293B]">
                      {Number(t.weight_kg).toLocaleString('id-ID')} kg
                    </span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* DESKTOP TABLE */}
        <div className="hidden md:block overflow-x-auto rounded-2xl border border-stone-200">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-stone-50 border-b border-stone-200 text-[11px] font-bold uppercase text-stone-500">
                <th className="py-3 px-4">Tiket</th>
                <th className="py-3 px-4">Waktu</th>
                <th className="py-3 px-4">Rute Pengangkutan</th>
                <th className="py-3 px-4">Jenis Sampah</th>
                <th className="py-3 px-4 text-right">Berat</th>
                <th className="py-3 px-4 text-center">Bukti</th>
                <th className="py-3 px-4 text-center">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {driverTrips.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-stone-400">
                    Belum ada riwayat ritase hari ini.
                  </td>
                </tr>
              ) : (
                driverTrips.map((t) => (
                  <tr key={t.id} className="hover:bg-stone-50">
                    <td className="py-3 px-4 font-extrabold text-[#064E3B]">{t.ticket_code}</td>
                    <td className="py-3 px-4 text-stone-600">
                      {t.transport_date} • {t.transport_time}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-[#1E293B]">
                        {t.origin_location} → {t.destination}
                      </div>
                      {t.notes && (
                        <div className="text-[11px] text-stone-400 truncate max-w-xs">{t.notes}</div>
                      )}
                    </td>
                    <td className="py-3 px-4">{t.waste_type_name}</td>
                    <td className="py-3 px-4 text-right font-extrabold text-[#1E293B]">
                      {Number(t.weight_kg).toLocaleString('id-ID')} kg
                    </td>
                    <td className="py-3 px-4 text-center">
                      {t.proof_image ? (
                        <button
                          type="button"
                          onClick={() => setPreviewProof({ ticket: t.ticket_code, image: t.proof_image! })}
                          title="Lihat Foto Bukti Timbangan"
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-[#064E3B] text-[11px] font-bold cursor-pointer"
                        >
                          <ImageIcon className="w-3.5 h-3.5" />
                          <span>Lihat</span>
                        </button>
                      ) : (
                        <span className="text-stone-400">-</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-center">
                      <span className="bg-emerald-100 text-emerald-900 px-2.5 py-0.5 rounded-full text-[11px] font-bold">
                        {t.status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {previewProof && (
          <div className="fixed inset-0 bg-stone-900/70 backdrop-blur-xs z-50 flex items-center justify-center p-4">
            <div className="bg-white rounded-3xl max-w-lg w-full p-5 shadow-2xl space-y-4 border border-stone-200">
              <div className="flex items-center justify-between border-b border-stone-100 pb-3">
                <h3 className="text-base font-extrabold text-[#1E293B]">
                  Foto Bukti Timbangan — {previewProof.ticket}
                </h3>
                <button
                  type="button"
                  onClick={() => setPreviewProof(null)}
                  className="p-1.5 rounded-xl text-stone-400 hover:bg-stone-100 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <img
                src={previewProof.image}
                alt={`Bukti ${previewProof.ticket}`}
                className="w-full max-h-[65vh] object-contain rounded-2xl border border-stone-200 bg-stone-50"
              />
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {isDriverInactive && (
        <div className="bg-amber-50 border border-amber-300 text-amber-950 rounded-2xl p-4 flex items-start space-x-3 shadow-xs">
          <AlertTriangle className="w-5 h-5 text-[#D97706] shrink-0 mt-0.5" />
          <div className="text-xs space-y-0.5">
            <p className="font-extrabold">Armada Anda sedang dinonaktifkan oleh Admin DLH</p>
            <p className="text-amber-900/90">
              Alur Perjalanan Ritase dan Input Tonase Timbangan dinonaktifkan sementara. Anda tetap dapat melihat{' '}
              <b>Riwayat Ritase Pribadi</b>.
            </p>
          </div>
        </div>
      )}

      {/* INTERACTIVE STEPPER */}
      <div className="bg-white rounded-3xl p-6 border border-stone-200/80 shadow-xs space-y-5 overflow-hidden relative">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#059669] bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full">
              <Radio className={`w-3 h-3 ${currentStep > 0 && currentStep < 4 ? 'animate-pulse text-[#10B981]' : ''}`} />
              <span>Status Operasional Lapangan</span>
            </div>
            <h2 className="text-lg font-extrabold text-[#1E293B]">
              Alur Perjalanan Ritase
            </h2>
            <p className="text-xs text-stone-500 flex flex-wrap items-center gap-1.5">
              <span>Klik tahap di bawah untuk sinkronisasi live ke Admin &amp; Warga • Rute:</span>
              <span className="inline-flex items-center gap-1 font-bold text-[#064E3B] bg-emerald-50/80 px-2 py-0.5 rounded-lg border border-emerald-200/70">
                {originLocation}
                <ArrowRight className="w-3 h-3 text-[#10B981]" />
                {destination}
              </span>
            </p>
          </div>

          <div
            className={`px-3.5 py-2 rounded-2xl text-xs font-extrabold flex items-center gap-2 self-start md:self-auto border ${
              currentStep === 4
                ? 'bg-emerald-50 text-[#064E3B] border-emerald-200'
                : currentStep > 0
                ? 'bg-amber-50 text-amber-900 border-amber-200'
                : 'bg-stone-100 text-stone-600 border-stone-200'
            }`}
          >
            <span
              className={`w-2 h-2 rounded-full ${
                currentStep === 4
                  ? 'bg-[#10B981]'
                  : currentStep > 0
                  ? 'bg-[#D97706] animate-ping'
                  : 'bg-stone-400'
              }`}
            />
            <span>
              {currentStep === 0
                ? 'Standby • Pilih Tahap 1–4'
                : `Tahap ${currentStep}/4: ${TRIP_STEPS[currentStep - 1]?.title}`}
            </span>
          </div>
        </div>

        {/* PROGRESS TRACK */}
        <div className="hidden sm:block relative px-10 pt-1">
          <div className="h-2 bg-stone-100 rounded-full overflow-hidden border border-stone-200/70">
            <div
              className="h-full bg-gradient-to-r from-[#10B981] via-[#059669] to-[#D97706] transition-all duration-500 rounded-full"
              style={{
                width: `${currentStep <= 0 ? 0 : currentStep === 1 ? 14 : ((currentStep - 1) / 3) * 100}%`,
              }}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
          {TRIP_STEPS.map((item) => {
            const StepIcon = item.Icon;
            const isCompleted = currentStep > item.step || (currentStep === 4 && item.step === 4);
            const isCurrent = currentStep === item.step && currentStep < 4;
            const isFinishedActive = currentStep === 4 && item.step === 4;
            const isHighlighted = isCurrent || isFinishedActive;

            return (
              <button
                key={item.step}
                disabled={isDriverInactive || submittingStep}
                onClick={() => handleSelectStep(item.step, item.title)}
                className={`group relative p-3.5 sm:p-4 rounded-2xl border text-left transition-all duration-200 active:scale-[0.98] ${
                  isDriverInactive ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer hover:-translate-y-0.5'
                } ${
                  isCurrent
                    ? 'bg-gradient-to-br from-[#064E3B] via-[#065F46] to-[#047857] text-white border-[#064E3B] shadow-lg shadow-emerald-950/15 ring-2 ring-[#10B981]/35'
                    : isFinishedActive
                    ? 'bg-gradient-to-br from-[#059669] to-[#10B981] text-white border-emerald-500 shadow-lg shadow-emerald-900/15'
                    : isCompleted
                    ? 'bg-emerald-50/90 text-[#064E3B] border-emerald-300 shadow-2xs'
                    : 'bg-[#FAFAF9] text-stone-600 border-stone-200 hover:border-emerald-300 hover:bg-emerald-50/30'
                }`}
              >
                <div className="flex items-center justify-between mb-3">
                  <div className="flex items-center gap-2">
                    <span
                      className={`w-8 h-8 rounded-xl text-xs font-extrabold flex items-center justify-center transition-transform group-hover:scale-105 ${
                        isCurrent
                          ? 'bg-[#D97706] text-white shadow-sm'
                          : isFinishedActive
                          ? 'bg-white text-[#059669]'
                          : isCompleted
                          ? 'bg-[#10B981] text-white'
                          : 'bg-white text-stone-600 border border-stone-200'
                      }`}
                    >
                      {isCompleted ? <Check className="w-4 h-4 stroke-[2.75]" /> : <StepIcon className="w-4 h-4" />}
                    </span>
                    <span
                      className={`text-[10px] font-extrabold uppercase tracking-wider ${
                        isHighlighted ? 'text-emerald-200' : isCompleted ? 'text-[#059669]' : 'text-stone-400'
                      }`}
                    >
                      Tahap {item.step}
                    </span>
                  </div>

                  {isCurrent && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase bg-white/15 text-amber-300 px-2 py-0.5 rounded-full">
                      <span className="w-1.5 h-1.5 rounded-full bg-amber-300 animate-pulse" />
                      Aktif
                    </span>
                  )}
                  {isFinishedActive && (
                    <span className="text-[10px] font-extrabold uppercase bg-white/20 text-white px-2 py-0.5 rounded-full">
                      Selesai
                    </span>
                  )}
                  {!isHighlighted && isCompleted && (
                    <span className="text-[10px] font-bold text-[#059669]">Selesai</span>
                  )}
                </div>

                <p className={`text-sm font-extrabold ${isHighlighted ? 'text-white' : 'text-[#1E293B]'}`}>
                  {item.title}
                </p>
                <p
                  className={`text-[11px] mt-1 leading-relaxed ${
                    isHighlighted ? 'text-emerald-100/90' : isCompleted ? 'text-emerald-800/80' : 'text-stone-500'
                  }`}
                >
                  {item.desc}
                </p>
              </button>
            );
          })}
        </div>

        {/* MOBILE 1-TAP NEXT STAGE ACTION */}
        {!isDriverInactive && currentStep < 4 && (
          <button
            type="button"
            disabled={submittingStep}
            onClick={() => {
              const target = TRIP_STEPS[currentStep] || TRIP_STEPS[0];
              void handleSelectStep(target.step, target.title);
            }}
            className="sm:hidden w-full py-3.5 px-4 rounded-2xl bg-[#D97706] hover:bg-amber-600 text-white font-extrabold text-xs flex items-center justify-center gap-2 shadow-md active:scale-[0.98] transition-all cursor-pointer disabled:opacity-60"
          >
            {submittingStep ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Memperbarui Status...</span>
              </>
            ) : (
              <>
                <span>
                  {currentStep === 0
                    ? 'Mulai Perjalanan: Tahap 1 (Menuju Lokasi)'
                    : `Lanjut Tahap ${currentStep + 1}: ${TRIP_STEPS[currentStep]?.title}`}
                </span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        )}
      </div>

      {/* FLEET CARD & QUICK INPUT */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-gradient-to-b from-[#064E3B] to-[#065F46] text-white rounded-3xl p-6 shadow-md flex flex-col justify-between space-y-5">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider bg-white/15 px-3 py-1 rounded-full">
                Armada Bertugas
              </span>
              <span
                className={`text-xs font-bold ${
                  isDriverInactive ? 'text-amber-300' : 'text-[#34D399]'
                }`}
              >
                ● {activeDriver?.status || 'AKTIF'}
              </span>
            </div>

            <div className="bg-emerald-950/40 rounded-2xl p-3 border border-emerald-400/20 flex justify-center">
              <GarbageTruckIllustration className="w-48 h-28" />
            </div>

            <div>
              <h3 className="text-lg font-extrabold">{activeDriver?.name || 'Sutrisno'}</h3>
              <p className="text-xs text-emerald-200">
                {activeDriver?.license_number || 'SIM B2 9821'} • {activeDriver?.phone || '0812-3456-7890'}
              </p>
            </div>

            <div className="bg-emerald-950/50 rounded-2xl p-4 border border-emerald-700/60 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-emerald-300">Kendaraan:</span>
                <span className="font-bold">{activeDriver?.vehicle_number || 'Hino Dutro H 8129 FB'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-emerald-300">Rute Hari Ini:</span>
                <span className="font-bold text-amber-300 text-right">
                  {activeDriver?.assigned_route || 'Pasar Bintoro → TPA Candisari'}
                </span>
              </div>
            </div>
          </div>

          <a
            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
              selectedFacility?.coords || destination
            )}`}
            target="_blank"
            rel="noreferrer"
            onClick={() => showToast(`Membuka navigasi ke ${destination}`)}
            className="w-full py-3.5 bg-white text-[#064E3B] hover:bg-emerald-50 font-extrabold text-xs rounded-2xl flex items-center justify-center space-x-2 transition-all active:scale-[0.98] cursor-pointer"
          >
            <Navigation className="w-4 h-4" />
            <span>Navigasi Jembatan Timbang</span>
          </a>
        </div>

        {/* QUICK WEIGHT FORM */}
        <div className="lg:col-span-2 bg-white rounded-3xl p-6 border border-stone-200/80 shadow-xs">
          <div className="border-b border-stone-100 pb-4 mb-5 flex items-center justify-between">
            <div>
              <h3 className="text-lg font-extrabold text-[#1E293B]">Input Cepat Tonase Timbangan</h3>
              <p className="text-xs text-stone-500">
                Data langsung tersimpan ke database MySQL &amp; tampil di Dashboard Admin DLH
              </p>
            </div>
            <Clock className="w-5 h-5 text-stone-400" />
          </div>

          <form onSubmit={handleSubmitWeight}>
            <fieldset disabled={isDriverInactive} className="space-y-5 text-xs disabled:opacity-60">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-bold text-stone-700 mb-1.5">Jenis Sampah</label>
                <select
                  value={wasteTypeId}
                  onChange={(e) => setWasteTypeId(e.target.value)}
                  className="w-full bg-[#FAFAF9] border border-stone-200 rounded-xl px-3.5 py-3 font-semibold text-[#1E293B]"
                >
                  {wasteTypes.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-stone-700 mb-1.5">Fasilitas Tujuan</label>
                <select
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  className="w-full bg-[#FAFAF9] border border-stone-200 rounded-xl px-3.5 py-3 font-semibold text-[#1E293B]"
                >
                  {facilities.map((f) => (
                    <option key={f.id} value={f.name}>
                      {f.name}
                      {f.current_load_ton > f.capacity_ton
                        ? ' [OVERLOAD]'
                        : f.current_load_ton >= f.capacity_ton
                        ? ' [PENUH]'
                        : ''}
                    </option>
                  ))}
                </select>
                {isDestinationFullOrOverload && selectedFacility && (
                  <p className="mt-1.5 text-[11px] font-bold text-red-600">
                    Peringatan: {selectedFacility.name} sudah mencapai {selectedFacility.current_load_ton}/
                    {selectedFacility.capacity_ton} Ton. Pengiriman tetap tersimpan sebagai overload.
                  </p>
                )}
              </div>
            </div>

            <div>
              <label className="block font-bold text-stone-700 mb-1.5">Asal Kecamatan / Titik Jemput</label>
              <select
                value={originLocation}
                onChange={(e) => setOriginLocation(e.target.value)}
                className="w-full bg-[#FAFAF9] border border-stone-200 rounded-xl px-3.5 py-3 font-semibold text-[#1E293B]"
              >
                {DEMAK_ORIGINS.map((loc) => (
                  <option key={loc} value={loc}>
                    {loc}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <label className="font-bold text-stone-700">Berat Bersih Sampah (Kg)</label>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => addPreset(500)}
                    className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-[#064E3B] font-bold text-[11px] rounded-xl border border-emerald-200 active:scale-95 transition cursor-pointer"
                  >
                    +500 kg
                  </button>
                  <button
                    type="button"
                    onClick={() => addPreset(1000)}
                    className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-[#064E3B] font-bold text-[11px] rounded-xl border border-emerald-200 active:scale-95 transition cursor-pointer"
                  >
                    +1000 kg
                  </button>
                  <button
                    type="button"
                    onClick={() => addPreset(2500)}
                    className="px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-[#D97706] font-bold text-[11px] rounded-xl border border-amber-200 active:scale-95 transition cursor-pointer"
                  >
                    +2500 kg
                  </button>
                  {weightKg && (
                    <button
                      type="button"
                      onClick={() => setWeightKg('')}
                      className="px-2.5 py-1.5 bg-stone-100 hover:bg-stone-200 text-stone-600 font-bold text-[11px] rounded-xl active:scale-95 transition cursor-pointer"
                    >
                      Reset
                    </button>
                  )}
                </div>
              </div>
              <div className="relative">
                <Scale className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="number"
                  inputMode="decimal"
                  min="1"
                  required
                  value={weightKg}
                  onChange={(e) => setWeightKg(e.target.value)}
                  placeholder="Masukkan berat dalam kg (cth: 3500)"
                  className="w-full pl-10 pr-12 py-3.5 bg-[#FAFAF9] border border-stone-200 rounded-xl text-sm font-extrabold text-[#1E293B]"
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-bold text-stone-400">
                  KG
                </span>
              </div>
            </div>

            <div>
              <label className="block font-bold text-stone-700 mb-1.5">Catatan Lapangan (Opsional)</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Kondisi muatan atau kendala rute..."
                className="w-full bg-[#FAFAF9] border border-stone-200 rounded-xl px-3.5 py-2.5"
              />
            </div>

            <div>
              <label className="block font-bold text-stone-700 mb-1.5">
                Foto Bukti Timbangan / Muatan (Opsional, maks 1.5 MB)
              </label>
              {proofImage ? (
                <div className="relative rounded-2xl overflow-hidden border border-emerald-200 bg-emerald-50/40 p-2 flex items-center gap-3">
                  <img
                    src={proofImage}
                    alt="Preview bukti timbangan"
                    className="w-20 h-16 object-cover rounded-xl border border-stone-200"
                  />
                  <span className="text-[11px] font-semibold text-[#064E3B] flex-1">
                    Foto bukti siap dikirim bersama data ritase
                  </span>
                  <button
                    type="button"
                    onClick={() => setProofImage(null)}
                    className="p-1.5 rounded-xl bg-white hover:bg-red-50 text-stone-500 hover:text-red-600 border border-stone-200 cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <label className="w-full py-3 px-4 rounded-2xl border-2 border-dashed border-stone-300 bg-[#FAFAF9] hover:bg-stone-100 text-stone-600 font-bold flex items-center justify-center gap-2 cursor-pointer transition">
                  <Camera className="w-4 h-4" />
                  <span>Unggah Foto Bukti Struk / Muatan</span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={handlePhotoChange}
                    className="hidden"
                  />
                </label>
              )}
            </div>

            <button
              type="submit"
              disabled={isDriverInactive || submittingWeight}
              className="w-full py-3.5 bg-[#10B981] hover:bg-emerald-600 disabled:bg-stone-300 disabled:cursor-not-allowed text-white font-extrabold text-sm rounded-2xl shadow-md transition-colors cursor-pointer flex items-center justify-center gap-2"
            >
              {submittingWeight ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Menyimpan Data Tonase...</span>
                </>
              ) : (
                <span>Simpan &amp; Kirim Tonase ke Pusat DLH</span>
              )}
            </button>
            </fieldset>
          </form>
        </div>
      </div>
    </div>
  );
};
