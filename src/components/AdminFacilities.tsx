import React, { useEffect, useState } from 'react';
import { MapPin, SlidersHorizontal, X, Plus, Pencil, Trash2, Clock, Compass, AlertTriangle } from 'lucide-react';
import { useSimpah } from '../context/SimpahContext';
import type { Facility, FacilityType } from '../types';
import { FacilityPinPicker, extractCoordsFromText } from './FacilityPinPicker';

const DEMAK_DISTRICTS: Array<{ name: string; coords: string }> = [
  { name: 'Demak Kota', coords: '-6.8945, 110.6382' },
  { name: 'Mranggen', coords: '-7.0226, 110.5177' },
  { name: 'Sayung', coords: '-6.9381, 110.5144' },
  { name: 'Karanganyar', coords: '-6.8612, 110.7521' },
  { name: 'Wedung', coords: '-6.7745, 110.6128' },
  { name: 'Bonang', coords: '-6.8194, 110.5944' },
  { name: 'Dempet', coords: '-6.9562, 110.7204' },
  { name: 'Gajah', coords: '-6.8856, 110.7138' },
  { name: 'Guntur', coords: '-6.9684, 110.6152' },
  { name: 'Karangawen', coords: '-7.0432, 110.5858' },
  { name: 'Karangtengah', coords: '-6.9212, 110.5794' },
  { name: 'Kebonagung', coords: '-7.0074, 110.6789' },
  { name: 'Mijen', coords: '-6.8091, 110.6927' },
  { name: 'Wonosalam', coords: '-6.9261, 110.6641' },
];

const WASTE_CHIP_OPTIONS = [
  'Organik',
  'Plastik PET',
  'Kardus',
  'Kertas',
  'Logam',
  'Kaca',
  'Minyak Jelantah',
  'Residu',
  'Limbah B3',
];

export const AdminFacilities: React.FC = () => {
  const { facilities, createFacility, updateFacility, updateFacilityLoad, deleteFacility } = useSimpah();

  // Quick volume modal
  const [editingVolume, setEditingVolume] = useState<Facility | null>(null);
  const [loadTon, setLoadTon] = useState('');
  const [recyclePct, setRecyclePct] = useState('');

  // Full Facility / Map Location modal (Add or Edit)
  const [showLocationModal, setShowLocationModal] = useState(false);
  const [editingLocation, setEditingLocation] = useState<Facility | null>(null);
  const [addressTouched, setAddressTouched] = useState(false);
  const [customDistrictMode, setCustomDistrictMode] = useState(false);
  const [locForm, setLocForm] = useState({
    name: '',
    type: 'TPS_3R' as FacilityType,
    district: 'Demak Kota',
    address: '',
    capacity_ton: '25',
    current_load_ton: '0',
    recycled_percentage: '50',
    operating_hours: '08:00 - 16:00 WIB',
    accepted_wastes: 'Organik, Plastik PET, Kardus',
    coords: '-6.8945, 110.6382',
  });

  // Delete confirm & loading guards
  const [deleteTarget, setDeleteTarget] = useState<Facility | null>(null);
  const [savingVolume, setSavingVolume] = useState(false);
  const [savingLocation, setSavingLocation] = useState(false);
  const [deletingFacility, setDeletingFacility] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setShowLocationModal(false);
      setEditingVolume(null);
      setDeleteTarget(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const openVolumeEditor = (fac: Facility) => {
    setEditingVolume(fac);
    setLoadTon(String(fac.current_load_ton));
    setRecyclePct(String(fac.recycled_percentage));
  };

  const adjustLoadDraft = (delta: number) => {
    const next = Math.max(0, Number(((Number(loadTon) || 0) + delta).toFixed(2)));
    setLoadTon(String(next));
  };

  const handleSaveVolume = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingVolume || savingVolume) return;
    setSavingVolume(true);
    try {
      const ok = await updateFacilityLoad(editingVolume.id, Number(loadTon), Number(recyclePct));
      if (ok) setEditingVolume(null);
    } finally {
      setSavingVolume(false);
    }
  };

  const openNewLocationModal = () => {
    setEditingLocation(null);
    setAddressTouched(false);
    setCustomDistrictMode(false);
    setLocForm({
      name: '',
      type: 'TPS_3R',
      district: 'Demak Kota',
      address: '',
      capacity_ton: '25',
      current_load_ton: '0',
      recycled_percentage: '50',
      operating_hours: '08:00 - 16:00 WIB',
      accepted_wastes: 'Organik, Plastik PET, Kardus',
      coords: '-6.8945, 110.6382',
    });
    setShowLocationModal(true);
  };

  const openEditLocationModal = (fac: Facility) => {
    setEditingLocation(fac);
    setAddressTouched(true);
    const inPreset = DEMAK_DISTRICTS.some(
      (d) => d.name.toLowerCase() === fac.district.trim().toLowerCase()
    );
    setCustomDistrictMode(!inPreset && Boolean(fac.district.trim()));
    setLocForm({
      name: fac.name,
      type: fac.type,
      district: fac.district,
      address: fac.address,
      capacity_ton: String(fac.capacity_ton),
      current_load_ton: String(fac.current_load_ton),
      recycled_percentage: String(fac.recycled_percentage),
      operating_hours: fac.operating_hours,
      accepted_wastes: fac.accepted_wastes,
      coords: fac.coords,
    });
    setShowLocationModal(true);
  };

  const handleSaveLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingLocation || !locForm.name.trim() || !locForm.district.trim() || !locForm.address.trim()) return;

    const payload = {
      name: locForm.name.trim(),
      type: locForm.type,
      district: locForm.district.trim(),
      address: locForm.address.trim(),
      capacity_ton: Math.max(1, Number(locForm.capacity_ton) || 1),
      current_load_ton: Math.max(0, Number(locForm.current_load_ton) || 0),
      recycled_percentage: Math.max(0, Math.min(100, Number(locForm.recycled_percentage) || 0)),
      operating_hours: locForm.operating_hours.trim(),
      accepted_wastes: locForm.accepted_wastes.trim(),
      coords: locForm.coords.trim(),
    };

    setSavingLocation(true);
    try {
      const ok = editingLocation
        ? await updateFacility(editingLocation.id, payload)
        : await createFacility(payload);

      if (ok) setShowLocationModal(false);
    } finally {
      setSavingLocation(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deletingFacility) return;
    setDeletingFacility(true);
    try {
      await deleteFacility(deleteTarget.id);
      setDeleteTarget(null);
    } finally {
      setDeletingFacility(false);
    }
  };

  const toggleWasteChip = (label: string) => {
    const items = locForm.accepted_wastes
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const exists = items.some((x) => x.toLowerCase() === label.toLowerCase());
    const next = exists
      ? items.filter((x) => x.toLowerCase() !== label.toLowerCase())
      : [...items, label];
    setLocForm((prev) => ({ ...prev, accepted_wastes: next.join(', ') }));
  };

  return (
    <div className="space-y-6">
      {/* HEADER BAR */}
      <div className="bg-white rounded-2xl p-5 border border-stone-200/80 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-extrabold text-[#1E293B]">
            Manajemen Fasilitas &amp; Titik Peta TPA / TPS 3R / Bank Sampah
          </h2>
          <p className="text-xs text-stone-500">
            Kelola lokasi, koordinat peta, jam operasional, dan kapasitas. Perubahan langsung tampil di Peta Portal Warga.
          </p>
        </div>
        <button
          onClick={openNewLocationModal}
          className="bg-[#064E3B] hover:bg-emerald-950 text-white font-bold text-xs px-4 py-3 rounded-2xl shadow-sm flex items-center space-x-2 self-start sm:self-auto cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Tambah Titik Lokasi Peta</span>
        </button>
      </div>

      {/* FACILITY CARDS */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {facilities.map((fac) => {
          const pct = Math.round((fac.current_load_ton / fac.capacity_ton) * 100);
          const barWidth = Math.min(100, Math.max(0, pct));
          const isOverload = fac.current_load_ton > fac.capacity_ton;
          const isCritical = pct >= 90;
          const isWarning = pct >= 75;
          const remainingTon = Number(Math.max(0, fac.capacity_ton - fac.current_load_ton).toFixed(2));
          const overloadTon = Number(Math.max(0, fac.current_load_ton - fac.capacity_ton).toFixed(2));
          const barColorClass = isCritical
            ? 'bg-red-600'
            : isWarning
            ? 'bg-[#D97706]'
            : 'bg-[#10B981]';
          const textColorClass = isCritical
            ? 'text-red-600'
            : isWarning
            ? 'text-[#D97706]'
            : 'text-[#064E3B]';
          const typeLabel =
            fac.type === 'TPA'
              ? 'TPA Utama (Controlled Landfill)'
              : fac.type === 'TPS_3R'
              ? 'TPS 3R Terpadu'
              : 'Bank Sampah Induk';

          return (
            <div
              key={fac.id}
              className={`bg-white rounded-2xl p-6 border shadow-xs space-y-4 flex flex-col justify-between ${
                isOverload ? 'border-red-400 ring-1 ring-red-200' : 'border-stone-200/80'
              }`}
            >
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#064E3B] bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200">
                        {typeLabel}
                      </span>
                      {isOverload && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-white bg-red-600 px-2.5 py-1 rounded-full animate-pulse">
                          <AlertTriangle className="w-3 h-3" />
                          OVERLOAD +{overloadTon} Ton
                        </span>
                      )}
                      {!isOverload && isCritical && (
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-red-700 bg-red-100 px-2.5 py-1 rounded-full border border-red-200">
                          Kritis
                        </span>
                      )}
                    </div>
                    <h3 className="text-lg font-extrabold text-[#1E293B] mt-2.5">{fac.name}</h3>
                    <p className="text-xs text-stone-500 flex items-center mt-0.5">
                      <MapPin className="w-3.5 h-3.5 mr-1 text-[#10B981] shrink-0" />
                      {fac.address} (Kec. {fac.district})
                    </p>
                  </div>
                  <div className="flex items-center space-x-1 shrink-0">
                    <button
                      onClick={() => openEditLocationModal(fac)}
                      title="Ubah Detail & Koordinat Peta"
                      aria-label={`Ubah lokasi ${fac.name}`}
                      className="p-2 rounded-xl text-stone-500 hover:bg-emerald-50 hover:text-[#064E3B] cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setDeleteTarget(fac)}
                      title="Hapus Lokasi"
                      aria-label={`Hapus lokasi ${fac.name}`}
                      className="p-2 rounded-xl text-stone-500 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap gap-3 text-[11px] text-stone-600">
                  <span className="inline-flex items-center bg-[#FAFAF9] px-2.5 py-1 rounded-lg border border-stone-200">
                    <Compass className="w-3.5 h-3.5 mr-1 text-[#D97706]" />
                    {fac.coords}
                  </span>
                  <span className="inline-flex items-center bg-[#FAFAF9] px-2.5 py-1 rounded-lg border border-stone-200">
                    <Clock className="w-3.5 h-3.5 mr-1 text-[#10B981]" />
                    {fac.operating_hours}
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-3 bg-[#FAFAF9] p-4 rounded-2xl border border-stone-200/70">
                  <div>
                    <span className="text-[11px] text-stone-500 block">Beban Saat Ini</span>
                    <span className="text-sm font-extrabold text-[#1E293B]">
                      {fac.current_load_ton} Ton
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-stone-500 block">Kapasitas Maks</span>
                    <span className="text-sm font-extrabold text-stone-700">
                      {fac.capacity_ton} Ton
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-stone-500 block">Terolah 3R</span>
                    <span className="text-sm font-extrabold text-[#10B981]">
                      {fac.recycled_percentage}%
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs font-bold">
                    <span className="text-stone-600">Okupansi Penampungan</span>
                    <span className={textColorClass}>
                      {pct}%{isOverload ? ' (OVERLOAD)' : ''}
                    </span>
                  </div>
                  <div className="w-full h-3 bg-stone-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${barColorClass}`}
                      style={{ width: `${barWidth}%` }}
                    />
                  </div>
                  <div className="flex justify-between items-center text-[11px]">
                    {isOverload ? (
                      <span className="font-bold text-red-600">
                        Melebihi kapasitas (OVERLOAD): +{overloadTon} Ton
                      </span>
                    ) : remainingTon === 0 ? (
                      <span className="font-bold text-red-600">Kapasitas penuh (0 Ton tersisa)</span>
                    ) : (
                      <span className="font-semibold text-stone-500">
                        Sisa daya tampung: <b className="text-[#1E293B]">{remainingTon} Ton</b>
                      </span>
                    )}
                    <span className={`font-bold ${textColorClass}`}>
                      {isOverload ? 'Overload' : isCritical ? 'Kritis' : isWarning ? 'Waspada' : 'Aman'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-2">
                <button
                  onClick={() => openEditLocationModal(fac)}
                  className="py-2.5 bg-stone-100 hover:bg-stone-200 text-[#1E293B] font-bold text-xs rounded-xl flex items-center justify-center space-x-1.5 transition-colors cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  <span>Ubah Info &amp; Peta</span>
                </button>
                <button
                  onClick={() => openVolumeEditor(fac)}
                  className="py-2.5 bg-emerald-50 hover:bg-emerald-100 text-[#064E3B] font-bold text-xs rounded-xl border border-emerald-200 flex items-center justify-center space-x-1.5 transition-colors cursor-pointer"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>Update Tonase</span>
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* MODAL ADD / EDIT MAP LOCATION */}
      {showLocationModal && (
        <div className="fixed inset-0 bg-stone-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-5 sm:p-6 shadow-2xl space-y-4 border border-stone-200 max-h-[92vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-stone-100 pb-3">
              <div>
                <h3 className="text-base font-extrabold text-[#1E293B]">
                  {editingLocation ? `Ubah Lokasi Peta: ${editingLocation.name}` : 'Tambah Titik Lokasi Peta Baru'}
                </h3>
                <p className="text-[11px] text-stone-500">
                  Klik/geser pin di peta atau cari nama lokasi — koordinat terisi otomatis &amp; sinkron ke Portal Warga
                </p>
              </div>
              <button
                onClick={() => setShowLocationModal(false)}
                aria-label="Tutup modal lokasi fasilitas"
                className="p-1.5 rounded-xl text-stone-400 hover:bg-stone-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveLocation} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-stone-700 mb-1">Nama Fasilitas / Lokasi</label>
                <input
                  type="text"
                  autoFocus
                  required
                  value={locForm.name}
                  onChange={(e) => setLocForm({ ...locForm, name: e.target.value })}
                  placeholder="Contoh: Bank Sampah Melati Demak"
                  className="w-full bg-[#FAFAF9] border border-stone-200 rounded-xl p-2.5 font-semibold"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-stone-700 mb-1">Jenis Fasilitas</label>
                  <select
                    value={locForm.type}
                    onChange={(e) => setLocForm({ ...locForm, type: e.target.value as FacilityType })}
                    className="w-full bg-[#FAFAF9] border border-stone-200 rounded-xl p-2.5 font-semibold"
                  >
                    <option value="TPA">TPA (Tempat Pemrosesan Akhir)</option>
                    <option value="TPS_3R">TPS 3R Terpadu</option>
                    <option value="BANK_SAMPAH">Bank Sampah</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-stone-700 mb-1">Kecamatan</label>
                  {!customDistrictMode ? (
                    <select
                      required
                      value={
                        DEMAK_DISTRICTS.find(
                          (d) => d.name.toLowerCase() === locForm.district.trim().toLowerCase()
                        )?.name || ''
                      }
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === '__CUSTOM__') {
                          setCustomDistrictMode(true);
                          setLocForm((prev) => ({ ...prev, district: '' }));
                          return;
                        }
                        const matched = DEMAK_DISTRICTS.find((d) => d.name === val);
                        setLocForm((prev) => ({
                          ...prev,
                          district: val,
                          coords: !editingLocation && matched ? matched.coords : prev.coords,
                        }));
                      }}
                      className="w-full bg-[#FAFAF9] border border-stone-200 rounded-xl p-2.5 font-semibold"
                    >
                      <option value="" disabled>
                        -- Pilih Kecamatan --
                      </option>
                      {DEMAK_DISTRICTS.map((d) => (
                        <option key={d.name} value={d.name}>
                          Kec. {d.name}
                        </option>
                      ))}
                      <option value="__CUSTOM__">+ Ketik Kecamatan Lain...</option>
                    </select>
                  ) : (
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        required
                        value={locForm.district}
                        onChange={(e) => setLocForm({ ...locForm, district: e.target.value })}
                        placeholder="Ketik nama kecamatan..."
                        className="flex-1 bg-[#FAFAF9] border border-stone-200 rounded-xl p-2.5 font-semibold"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setCustomDistrictMode(false);
                          if (!locForm.district.trim()) {
                            setLocForm((prev) => ({ ...prev, district: 'Demak Kota' }));
                          }
                        }}
                        className="px-2.5 py-2 rounded-xl border border-stone-200 bg-stone-50 hover:bg-stone-100 text-[11px] font-bold text-stone-600 shrink-0 cursor-pointer"
                      >
                        Daftar
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* INTERACTIVE MAP PIN PICKER */}
              <FacilityPinPicker
                coords={locForm.coords}
                onChangeCoords={(nextCoords) => setLocForm((prev) => ({ ...prev, coords: nextCoords }))}
                onSuggestAddress={({ address, district }) => {
                  if (district) setCustomDistrictMode(false);
                  setLocForm((prev) => ({
                    ...prev,
                    address: !addressTouched || !prev.address.trim() ? address || prev.address : prev.address,
                    district: district || prev.district,
                  }));
                }}
              />

              <div>
                <label className="block font-bold text-stone-700 mb-1">Alamat Lengkap</label>
                <input
                  type="text"
                  required
                  value={locForm.address}
                  onChange={(e) => {
                    setAddressTouched(true);
                    setLocForm({ ...locForm, address: e.target.value });
                  }}
                  placeholder="Jl. Raya / Desa ... (terisi otomatis saat cari/klik peta)"
                  className="w-full bg-[#FAFAF9] border border-stone-200 rounded-xl p-2.5 font-semibold"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-stone-700 mb-1">
                    Koordinat Peta (Lat, Lng) — atau tempel link Maps
                  </label>
                  <input
                    type="text"
                    required
                    value={locForm.coords}
                    onChange={(e) => {
                      const raw = e.target.value;
                      const parsed = extractCoordsFromText(raw);
                      setLocForm({
                        ...locForm,
                        coords:
                          raw.includes('http') && parsed
                            ? `${parsed[0].toFixed(4)}, ${parsed[1].toFixed(4)}`
                            : raw,
                      });
                    }}
                    placeholder="-6.8945, 110.6382"
                    className="w-full bg-[#FAFAF9] border border-stone-200 rounded-xl p-2.5 font-semibold font-mono"
                  />
                </div>

                <div>
                  <label className="block font-bold text-stone-700 mb-1">Jam Operasional</label>
                  <input
                    type="text"
                    required
                    value={locForm.operating_hours}
                    onChange={(e) => setLocForm({ ...locForm, operating_hours: e.target.value })}
                    placeholder="08:00 - 16:00 WIB"
                    className="w-full bg-[#FAFAF9] border border-stone-200 rounded-xl p-2.5 font-semibold"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-stone-700 mb-1">Jenis Sampah Diterima</label>
                <div className="flex flex-wrap gap-1.5 mb-2">
                  {WASTE_CHIP_OPTIONS.map((chip) => {
                    const active = locForm.accepted_wastes
                      .toLowerCase()
                      .split(',')
                      .map((s) => s.trim())
                      .includes(chip.toLowerCase());
                    return (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => toggleWasteChip(chip)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer ${
                          active
                            ? 'bg-[#064E3B] text-white border-[#064E3B]'
                            : 'bg-stone-50 text-stone-600 border-stone-200 hover:bg-stone-100'
                        }`}
                      >
                        {active ? '✓ ' : '+ '}
                        {chip}
                      </button>
                    );
                  })}
                </div>
                <input
                  type="text"
                  required
                  value={locForm.accepted_wastes}
                  onChange={(e) => setLocForm({ ...locForm, accepted_wastes: e.target.value })}
                  placeholder="Organik, Plastik PET, Kardus, Logam"
                  className="w-full bg-[#FAFAF9] border border-stone-200 rounded-xl p-2.5 font-semibold"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-stone-700 mb-1">Kapasitas (Ton)</label>
                  <input
                    type="number"
                    min="1"
                    step="0.5"
                    required
                    value={locForm.capacity_ton}
                    onChange={(e) => setLocForm({ ...locForm, capacity_ton: e.target.value })}
                    className="w-full bg-[#FAFAF9] border border-stone-200 rounded-xl p-2.5 font-extrabold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-stone-700 mb-1">Beban (Ton)</label>
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    required
                    value={locForm.current_load_ton}
                    onChange={(e) => setLocForm({ ...locForm, current_load_ton: e.target.value })}
                    className="w-full bg-[#FAFAF9] border border-stone-200 rounded-xl p-2.5 font-extrabold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-stone-700 mb-1">Daur Ulang (%)</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.5"
                    required
                    value={locForm.recycled_percentage}
                    onChange={(e) => setLocForm({ ...locForm, recycled_percentage: e.target.value })}
                    className="w-full bg-[#FAFAF9] border border-stone-200 rounded-xl p-2.5 font-extrabold"
                  />
                </div>
              </div>

              <div className="flex justify-end space-x-2 pt-3 border-t border-stone-100">
                <button
                  type="button"
                  onClick={() => setShowLocationModal(false)}
                  className="px-4 py-2.5 rounded-xl border border-stone-200 font-bold text-stone-600 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingLocation}
                  className="px-5 py-2.5 rounded-xl bg-[#064E3B] hover:bg-emerald-950 text-white font-bold cursor-pointer disabled:opacity-60"
                >
                  {savingLocation
                    ? 'Menyimpan...'
                    : editingLocation
                    ? 'Simpan Perubahan Peta'
                    : 'Tambah Lokasi'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* UPDATE VOLUME MODAL */}
      {editingVolume && (
        <div className="fixed inset-0 bg-stone-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-5 border border-stone-200">
            <div className="flex items-center justify-between border-b border-stone-100 pb-3">
              <div>
                <h3 className="text-base font-extrabold text-[#1E293B]">
                  Update Tonase &amp; Daur Ulang
                </h3>
                <p className="text-[11px] text-stone-500">{editingVolume.name}</p>
              </div>
              <button
                onClick={() => setEditingVolume(null)}
                aria-label="Tutup modal tonase fasilitas"
                className="p-1.5 rounded-xl text-stone-400 hover:bg-stone-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveVolume} className="space-y-4 text-xs">
              <div>
                <label className="block font-bold text-stone-700 mb-1">
                  Beban Timbunan Saat Ini (Ton) — Kapasitas Maks {editingVolume.capacity_ton} Ton
                </label>
                <input
                  type="number"
                  autoFocus
                  step="0.01"
                  min="0"
                  required
                  value={loadTon}
                  onChange={(e) => setLoadTon(e.target.value)}
                  className="w-full bg-[#FAFAF9] border border-stone-200 rounded-xl p-3 font-extrabold text-sm"
                />
                <div className="flex flex-wrap gap-1.5 mt-2">
                  <button
                    type="button"
                    onClick={() => adjustLoadDraft(-5)}
                    className="px-2.5 py-1 bg-stone-100 hover:bg-stone-200 text-stone-700 font-bold text-[11px] rounded-lg cursor-pointer"
                  >
                    -5 Ton
                  </button>
                  <button
                    type="button"
                    onClick={() => adjustLoadDraft(-10)}
                    className="px-2.5 py-1 bg-stone-100 hover:bg-stone-200 text-stone-700 font-bold text-[11px] rounded-lg cursor-pointer"
                  >
                    -10 Ton
                  </button>
                  <button
                    type="button"
                    onClick={() => adjustLoadDraft(-25)}
                    className="px-2.5 py-1 bg-stone-100 hover:bg-stone-200 text-stone-700 font-bold text-[11px] rounded-lg cursor-pointer"
                  >
                    -25 Ton
                  </button>
                  <button
                    type="button"
                    onClick={() => setLoadTon('0')}
                    className="px-2.5 py-1 bg-red-50 hover:bg-red-100 text-red-700 font-bold text-[11px] rounded-lg border border-red-200 cursor-pointer"
                  >
                    Kosongkan (0 Ton)
                  </button>
                </div>
              </div>

              <div>
                <label className="block font-bold text-stone-700 mb-1">
                  Persentase Sampah Terolah 3R (%)
                </label>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  max="100"
                  required
                  value={recyclePct}
                  onChange={(e) => setRecyclePct(e.target.value)}
                  className="w-full bg-[#FAFAF9] border border-stone-200 rounded-xl p-3 font-extrabold text-sm"
                />
              </div>

              <div className="flex justify-end space-x-2 pt-3 border-t border-stone-100">
                <button
                  type="button"
                  onClick={() => setEditingVolume(null)}
                  className="px-4 py-2.5 rounded-xl border border-stone-200 font-bold text-stone-600 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingVolume}
                  className="px-5 py-2.5 rounded-xl bg-[#064E3B] hover:bg-emerald-950 text-white font-bold cursor-pointer disabled:opacity-60"
                >
                  {savingVolume ? 'Menyimpan...' : 'Simpan Pembaruan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE CONFIRMATION */}
      {deleteTarget && (
        <div className="fixed inset-0 bg-stone-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl space-y-4 border border-stone-200">
            <h3 className="text-base font-extrabold text-[#1E293B]">Hapus Titik Lokasi?</h3>
            <p className="text-xs text-stone-600 leading-relaxed">
              Apakah Anda yakin ingin menghapus <b>{deleteTarget.name}</b> dari peta dan database?
            </p>
            <div className="flex justify-end space-x-2 pt-2">
              <button
                onClick={() => setDeleteTarget(null)}
                disabled={deletingFacility}
                className="px-4 py-2 rounded-xl border border-stone-200 text-xs font-bold text-stone-600 cursor-pointer disabled:opacity-50"
              >
                Batal
              </button>
              <button
                onClick={handleConfirmDelete}
                disabled={deletingFacility}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                {deletingFacility ? 'Menghapus...' : 'Ya, Hapus'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
