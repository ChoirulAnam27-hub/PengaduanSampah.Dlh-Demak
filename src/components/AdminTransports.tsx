import React, { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Filter,
  Pencil,
  Trash2,
  X,
  Truck,
  UserCheck,
  Power,
  Image as ImageIcon,
  Eye,
  EyeOff,
} from 'lucide-react';
import { useSimpah } from '../context/SimpahContext';
import type { Driver, DriverStatus, Transportation } from '../types';
import { TripMiniTimeline } from './TripTimeline';

function getTodayDateInput(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const AdminTransports: React.FC = () => {
  const {
    drivers,
    wasteTypes,
    facilities,
    transportations,
    activeTrips,
    passwordResetRequests,
    createTransportation,
    updateTransportation,
    deleteTransportation,
    createDriver,
    updateDriver,
    toggleDriverStatus,
    deleteDriver,
  } = useSimpah();

  const [tab, setTab] = useState<'ritase' | 'drivers'>('ritase');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterWaste, setFilterWaste] = useState('ALL');
  const [filterStatus, setFilterStatus] = useState('ALL');

  // Transport Modal
  const [showTransportModal, setShowTransportModal] = useState(false);
  const [editingTransport, setEditingTransport] = useState<Transportation | null>(null);
  const [transportForm, setTransportForm] = useState({
    driver_id: '',
    waste_type_id: '',
    weight_kg: '',
    origin_location: '',
    destination: 'TPA Candisari Mranggen',
    transport_date: getTodayDateInput(),
    status: 'Terverifikasi',
    notes: '',
  });

  // Delete Confirmation & Status Toggle Confirmation
  const [deleteTarget, setDeleteTarget] = useState<{ type: 'transport' | 'driver'; id: number; label: string } | null>(
    null
  );
  const [deactivateTarget, setDeactivateTarget] = useState<Driver | null>(null);
  const [togglingDriverId, setTogglingDriverId] = useState<number | null>(null);
  const [savingTransport, setSavingTransport] = useState(false);
  const [savingDriver, setSavingDriver] = useState(false);
  const [deletingItem, setDeletingItem] = useState(false);
  const [showDriverPw, setShowDriverPw] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setShowTransportModal(false);
      setShowDriverModal(false);
      setPreviewProof(null);
      setDeactivateTarget(null);
      setDeleteTarget(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const [previewProof, setPreviewProof] = useState<{ ticket: string; image: string } | null>(null);

  // Driver Modal
  const [showDriverModal, setShowDriverModal] = useState(false);
  const [editingDriver, setEditingDriver] = useState<Driver | null>(null);
  const [driverForm, setDriverForm] = useState({
    name: '',
    email: '',
    password: '',
    phone: '',
    license_number: '',
    vehicle_number: '',
    assigned_route: 'Demak Kota → TPA Candisari',
    status: 'AKTIF' as DriverStatus,
  });

  const filteredTransports = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return transportations.filter((t) => {
      const matchSearch =
        !q ||
        t.ticket_code.toLowerCase().includes(q) ||
        t.origin_location.toLowerCase().includes(q) ||
        t.destination.toLowerCase().includes(q) ||
        (t.driver_name || '').toLowerCase().includes(q);
      const matchWaste = filterWaste === 'ALL' || t.waste_type_id === Number(filterWaste);
      const matchStatus = filterStatus === 'ALL' || t.status === filterStatus;
      return matchSearch && matchWaste && matchStatus;
    });
  }, [transportations, searchQuery, filterWaste, filterStatus]);

  const openNewTransportModal = () => {
    const firstActiveDriver = drivers.find((d) => d.status === 'AKTIF');
    setEditingTransport(null);
    setTransportForm({
      driver_id: String(firstActiveDriver?.id || drivers[0]?.id || 1),
      waste_type_id: String(wasteTypes[0]?.id || 1),
      weight_kg: '',
      origin_location: '',
      destination: facilities[0]?.name || 'TPA Candisari Mranggen',
      transport_date: getTodayDateInput(),
      status: 'Terverifikasi',
      notes: '',
    });
    setShowTransportModal(true);
  };

  const openEditTransportModal = (item: Transportation) => {
    setEditingTransport(item);
    setTransportForm({
      driver_id: String(item.driver_id),
      waste_type_id: String(item.waste_type_id),
      weight_kg: String(item.weight_kg),
      origin_location: item.origin_location,
      destination: item.destination,
      transport_date: item.transport_date,
      status: item.status,
      notes: item.notes || '',
    });
    setShowTransportModal(true);
  };

  const handleSaveTransport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transportForm.weight_kg || Number(transportForm.weight_kg) <= 0 || !transportForm.origin_location.trim()) {
      return;
    }

    const payload = {
      driver_id: Number(transportForm.driver_id),
      waste_type_id: Number(transportForm.waste_type_id),
      weight_kg: Number(transportForm.weight_kg),
      origin_location: transportForm.origin_location.trim(),
      destination: transportForm.destination,
      transport_date: transportForm.transport_date,
      status: transportForm.status,
      notes: transportForm.notes,
    };

    if (savingTransport) return;
    setSavingTransport(true);
    try {
      const ok = editingTransport
        ? await updateTransportation(editingTransport.id, payload)
        : await createTransportation(payload);

      if (ok) setShowTransportModal(false);
    } finally {
      setSavingTransport(false);
    }
  };

  const openNewDriverModal = () => {
    setEditingDriver(null);
    setDriverForm({
      name: '',
      email: '',
      password: '',
      phone: '',
      license_number: '',
      vehicle_number: '',
      assigned_route: 'Demak Kota → TPA Candisari',
      status: 'AKTIF',
    });
    setShowDriverModal(true);
  };

  const openEditDriverModal = (d: Driver) => {
    setEditingDriver(d);
    setDriverForm({
      name: d.name,
      email: d.email || '',
      password: '',
      phone: d.phone,
      license_number: d.license_number,
      vehicle_number: d.vehicle_number,
      assigned_route: d.assigned_route,
      status: d.status,
    });
    setShowDriverModal(true);
  };

  const handleSaveDriver = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingDriver || !driverForm.name.trim() || !driverForm.vehicle_number.trim()) return;
    if (!editingDriver && (!driverForm.email.trim() || driverForm.password.length < 6)) return;
    setSavingDriver(true);
    try {
      const ok = editingDriver
        ? await updateDriver(editingDriver.id, driverForm)
        : await createDriver(driverForm);
      if (ok) setShowDriverModal(false);
    } finally {
      setSavingDriver(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deletingItem) return;
    setDeletingItem(true);
    try {
      if (deleteTarget.type === 'transport') {
        await deleteTransportation(deleteTarget.id);
      } else {
        await deleteDriver(deleteTarget.id);
      }
      setDeleteTarget(null);
    } finally {
      setDeletingItem(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* SUB-TAB SWITCHER */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex bg-white p-1.5 rounded-2xl border border-stone-200 shadow-2xs">
          <button
            onClick={() => setTab('ritase')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center space-x-2 transition-all cursor-pointer ${
              tab === 'ritase' ? 'bg-[#064E3B] text-white' : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            <Truck className="w-4 h-4" />
            <span>Log Pengangkutan ({transportations.length})</span>
          </button>
          <button
            onClick={() => setTab('drivers')}
            className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center space-x-2 transition-all cursor-pointer ${
              tab === 'drivers' ? 'bg-[#064E3B] text-white' : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            <UserCheck className="w-4 h-4" />
            <span>Master Driver &amp; Armada ({drivers.length})</span>
            {passwordResetRequests.filter(
              (r) => r.status === 'Menunggu' && r.user_role === 'DRIVER'
            ).length > 0 && (
              <span
                className={`px-1.5 py-0.5 rounded-full text-[10px] font-extrabold ${
                  tab === 'drivers' ? 'bg-white text-[#D97706]' : 'bg-amber-500 text-white'
                }`}
              >
                {
                  passwordResetRequests.filter(
                    (r) => r.status === 'Menunggu' && r.user_role === 'DRIVER'
                  ).length
                }
              </span>
            )}
          </button>
        </div>

        {tab === 'ritase' ? (
          <button
            onClick={openNewTransportModal}
            className="bg-[#10B981] hover:bg-emerald-600 text-white font-bold text-xs px-4 py-3 rounded-2xl shadow-sm flex items-center space-x-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Data Pengangkutan</span>
          </button>
        ) : (
          <button
            onClick={openNewDriverModal}
            className="bg-[#D97706] hover:bg-amber-600 text-white font-bold text-xs px-4 py-3 rounded-2xl shadow-sm flex items-center space-x-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Armada Driver</span>
          </button>
        )}
      </div>

      {/* TAB 1: LOG PENGANGKUTAN */}
      {tab === 'ritase' && (
        <div className="space-y-5">
          {activeTrips.length > 0 && (
            <div className="bg-emerald-50/70 rounded-2xl p-5 border border-emerald-200 space-y-3">
              <div className="flex items-center space-x-2">
                <span className="w-2.5 h-2.5 rounded-full bg-[#10B981] animate-pulse" />
                <h3 className="text-sm font-extrabold text-[#064E3B]">
                  Sedang Dalam Perjalanan ({activeTrips.length} Armada)
                </h3>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {activeTrips.map((trip) => (
                  <div
                    key={trip.driver_id}
                    className="bg-white rounded-2xl p-4 border border-emerald-200/80 space-y-2.5 text-xs shadow-2xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-extrabold text-[#1E293B] truncate">
                        {trip.driver_name || `Driver #${trip.driver_id}`}
                      </span>
                      <span
                        className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full text-white shrink-0 ${
                          trip.current_step === 4 ? 'bg-[#10B981]' : 'bg-[#D97706]'
                        }`}
                      >
                        {trip.status_label}
                      </span>
                    </div>
                    <p className="text-[11px] text-stone-500">{trip.vehicle_number}</p>
                    <p className="text-[11px] font-semibold text-[#064E3B] truncate bg-emerald-50/70 px-2.5 py-1 rounded-lg">
                      {trip.origin_location} → {trip.destination}
                    </p>
                    <TripMiniTimeline currentStep={trip.current_step} />
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="bg-white rounded-2xl p-6 border border-stone-200/80 shadow-xs space-y-5">
          <div className="flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Cari nomor tiket, supir, asal kecamatan, atau tujuan TPA..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 bg-[#FAFAF9] border border-stone-200 rounded-xl text-xs font-medium focus:outline-none focus:border-[#10B981]"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Filter className="w-4 h-4 text-stone-400 shrink-0" />
              <select
                value={filterWaste}
                onChange={(e) => setFilterWaste(e.target.value)}
                className="bg-[#FAFAF9] border border-stone-200 rounded-xl px-3 py-2.5 text-xs font-semibold text-stone-700 focus:outline-none"
              >
                <option value="ALL">Semua Kategori</option>
                {wasteTypes.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="bg-[#FAFAF9] border border-stone-200 rounded-xl px-3 py-2.5 text-xs font-semibold text-stone-700 focus:outline-none"
              >
                <option value="ALL">Semua Status</option>
                <option value="Terverifikasi">Terverifikasi</option>
                <option value="Menunggu Validasi">Menunggu Validasi</option>
                <option value="Selesai">Selesai</option>
              </select>
            </div>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-stone-200">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-stone-50 border-b border-stone-200 text-[11px] font-bold uppercase text-stone-500">
                  <th className="py-3.5 px-4">Tiket</th>
                  <th className="py-3.5 px-4">Driver &amp; Armada</th>
                  <th className="py-3.5 px-4">Kategori</th>
                  <th className="py-3.5 px-4">Rute Pengangkutan</th>
                  <th className="py-3.5 px-4">Tanggal</th>
                  <th className="py-3.5 px-4 text-right">Berat (Kg)</th>
                  <th className="py-3.5 px-4 text-center">Status</th>
                  <th className="py-3.5 px-4 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 text-xs">
                {filteredTransports.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-stone-400">
                      Tidak ada data pengangkutan yang sesuai dengan filter.
                    </td>
                  </tr>
                ) : (
                  filteredTransports.map((item) => (
                    <tr key={item.id} className="hover:bg-emerald-50/30 transition-colors">
                      <td className="py-3.5 px-4 font-extrabold text-[#064E3B]">{item.ticket_code}</td>
                      <td className="py-3.5 px-4">
                        <div className="font-bold text-[#1E293B]">{item.driver_name}</div>
                        <div className="text-[11px] text-stone-500">{item.vehicle_number}</div>
                      </td>
                      <td className="py-3.5 px-4">
                        <span
                          className="px-2.5 py-1 rounded-full text-[11px] font-bold text-white"
                          style={{ backgroundColor: item.waste_color_hex || '#10B981' }}
                        >
                          {item.waste_type_name}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-[#1E293B]">{item.origin_location}</div>
                        <div className="text-[11px] text-stone-500">→ {item.destination}</div>
                      </td>
                      <td className="py-3.5 px-4 text-stone-600">
                        <div>{item.transport_date}</div>
                        <div className="text-[11px] text-stone-400">{item.transport_time}</div>
                      </td>
                      <td className="py-3.5 px-4 text-right font-extrabold text-[#1E293B]">
                        {Number(item.weight_kg).toLocaleString('id-ID')} kg
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <span
                          className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                            item.status === 'Terverifikasi' || item.status === 'Selesai'
                              ? 'bg-emerald-100 text-emerald-900'
                              : 'bg-amber-100 text-amber-900'
                          }`}
                        >
                          {item.status}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center justify-center space-x-1.5">
                          {item.proof_image && (
                            <button
                              onClick={() =>
                                setPreviewProof({ ticket: item.ticket_code, image: item.proof_image! })
                              }
                              title="Lihat Foto Bukti Timbangan"
                              aria-label={`Lihat foto bukti ${item.ticket_code}`}
                              className="p-1.5 rounded-lg text-emerald-700 bg-emerald-50 hover:bg-emerald-100 cursor-pointer"
                            >
                              <ImageIcon className="w-4 h-4" />
                            </button>
                          )}
                          <button
                            onClick={() => openEditTransportModal(item)}
                            title="Edit Data"
                            aria-label={`Edit data pengangkutan ${item.ticket_code}`}
                            className="p-1.5 rounded-lg text-stone-600 hover:bg-emerald-100 hover:text-[#064E3B] cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() =>
                              setDeleteTarget({
                                type: 'transport',
                                id: item.id,
                                label: `${item.ticket_code} (${item.origin_location})`,
                              })
                            }
                            title="Hapus Data"
                            aria-label={`Hapus data pengangkutan ${item.ticket_code}`}
                            className="p-1.5 rounded-lg text-stone-600 hover:bg-red-100 hover:text-red-700 cursor-pointer"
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
      )}

      {/* TAB 2: MASTER DRIVER */}
      {tab === 'drivers' && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {drivers.length === 0 ? (
            <div className="col-span-full bg-white rounded-2xl p-10 text-center text-xs text-stone-400 border border-stone-200">
              Belum ada data master driver.
            </div>
          ) : (
            drivers.map((d) => {
              const hasResetReq = passwordResetRequests.some(
                (r) => r.status === 'Menunggu' && r.user_id === d.user_id
              );
              return (
              <div
                key={d.id}
                className="bg-white rounded-2xl p-5 border border-stone-200/80 shadow-xs flex flex-col justify-between space-y-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                            d.status === 'AKTIF'
                              ? 'bg-emerald-100 text-emerald-900'
                              : 'bg-stone-200 text-stone-600'
                          }`}
                        >
                          {d.status}
                        </span>
                        {hasResetReq && (
                          <button
                            type="button"
                            onClick={() => openEditDriverModal(d)}
                            title="Klik untuk menyetel password baru driver ini"
                            className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-200 cursor-pointer transition-colors"
                          >
                            Minta Reset Password
                          </button>
                        )}
                      </div>
                      <h3 className="text-base font-extrabold text-[#1E293B] mt-2">{d.name}</h3>
                      <p className="text-xs font-semibold text-[#064E3B]">{d.vehicle_number}</p>
                    </div>
                    <div className="flex space-x-1">
                      <button
                        onClick={() => openEditDriverModal(d)}
                        title="Edit Driver"
                        aria-label={`Edit driver ${d.name}`}
                        className="p-1.5 rounded-lg text-stone-500 hover:bg-stone-100 cursor-pointer"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() =>
                          setDeleteTarget({
                            type: 'driver',
                            id: d.id,
                            label: `${d.name} (${d.vehicle_number})`,
                          })
                        }
                        title="Hapus Driver"
                        aria-label={`Hapus driver ${d.name}`}
                        className="p-1.5 rounded-lg text-stone-500 hover:bg-red-50 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <div className="bg-[#FAFAF9] rounded-xl p-3 border border-stone-200/70 text-xs space-y-1.5">
                    <div className="flex justify-between gap-2">
                      <span className="text-stone-500">Email Login:</span>
                      <span className="font-semibold text-[#064E3B] truncate">{d.email || '-'}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-stone-500">Telepon:</span>
                      <span className="font-semibold text-[#1E293B]">{d.phone}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-stone-500">No. SIM:</span>
                      <span className="font-semibold text-[#1E293B]">{d.license_number}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="text-stone-500 shrink-0">Rute:</span>
                      <span className="font-semibold text-[#064E3B] text-right truncate">
                        {d.assigned_route}
                      </span>
                    </div>
                  </div>
                </div>

                <button
                  disabled={togglingDriverId === d.id}
                  onClick={async () => {
                    if (d.status === 'AKTIF') {
                      setDeactivateTarget(d);
                      return;
                    }
                    setTogglingDriverId(d.id);
                    try {
                      await toggleDriverStatus(d.id, 'AKTIF');
                    } finally {
                      setTogglingDriverId(null);
                    }
                  }}
                  className={`w-full py-2.5 rounded-xl text-xs font-bold flex items-center justify-center space-x-2 border transition-colors cursor-pointer disabled:opacity-50 ${
                    d.status === 'AKTIF'
                      ? 'bg-amber-50 hover:bg-amber-100 text-[#D97706] border-amber-200'
                      : 'bg-emerald-50 hover:bg-emerald-100 text-[#064E3B] border-emerald-200'
                  }`}
                >
                  <Power className="w-3.5 h-3.5" />
                  <span>
                    {togglingDriverId === d.id
                      ? 'Memproses...'
                      : d.status === 'AKTIF'
                      ? 'Nonaktifkan Armada'
                      : 'Aktifkan Kembali'}
                  </span>
                </button>
              </div>
            );
            })
          )}
        </div>
      )}

      {/* MODAL ADD / EDIT TRANSPORT */}
      {showTransportModal && (
        <div className="fixed inset-0 bg-stone-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl space-y-5 border border-stone-200">
            <div className="flex items-center justify-between border-b border-stone-100 pb-3">
              <div>
                <h3 className="text-base font-extrabold text-[#1E293B]">
                  {editingTransport ? `Edit Ritase ${editingTransport.ticket_code}` : 'Tambah Data Pengangkutan'}
                </h3>
                <p className="text-[11px] text-stone-500">
                  Data tersimpan langsung ke database MySQL SIMPAH
                </p>
              </div>
              <button
                onClick={() => setShowTransportModal(false)}
                aria-label="Tutup modal pengangkutan"
                className="p-1.5 rounded-xl text-stone-400 hover:bg-stone-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveTransport} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold text-stone-700 mb-1">Driver &amp; Armada</label>
                  <select
                    autoFocus
                    value={transportForm.driver_id}
                    onChange={(e) => setTransportForm({ ...transportForm, driver_id: e.target.value })}
                    className="w-full bg-[#FAFAF9] border border-stone-200 rounded-xl p-2.5 font-semibold"
                  >
                    {drivers
                      .filter(
                        (d) =>
                          d.status === 'AKTIF' ||
                          (editingTransport !== null && d.id === editingTransport.driver_id)
                      )
                      .map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name} ({d.vehicle_number})
                          {d.status === 'NONAKTIF' ? ' [NONAKTIF]' : ''}
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-stone-700 mb-1">Kategori Sampah</label>
                  <select
                    value={transportForm.waste_type_id}
                    onChange={(e) => setTransportForm({ ...transportForm, waste_type_id: e.target.value })}
                    className="w-full bg-[#FAFAF9] border border-stone-200 rounded-xl p-2.5 font-semibold"
                  >
                    {wasteTypes.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold text-stone-700 mb-1">Berat Bersih (Kg)</label>
                  <input
                    type="number"
                    min="1"
                    required
                    placeholder="Contoh: 3500"
                    value={transportForm.weight_kg}
                    onChange={(e) => setTransportForm({ ...transportForm, weight_kg: e.target.value })}
                    className="w-full bg-[#FAFAF9] border border-stone-200 rounded-xl p-2.5 font-extrabold"
                  />
                </div>

                <div>
                  <label className="block font-bold text-stone-700 mb-1">Tanggal Ritase</label>
                  <input
                    type="date"
                    required
                    value={transportForm.transport_date}
                    onChange={(e) => setTransportForm({ ...transportForm, transport_date: e.target.value })}
                    className="w-full bg-[#FAFAF9] border border-stone-200 rounded-xl p-2.5 font-semibold"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-stone-700 mb-1">Lokasi Asal Penjemputan</label>
                <input
                  type="text"
                  required
                  placeholder="Contoh: Pasar Mranggen / Kec. Wedung"
                  value={transportForm.origin_location}
                  onChange={(e) => setTransportForm({ ...transportForm, origin_location: e.target.value })}
                  className="w-full bg-[#FAFAF9] border border-stone-200 rounded-xl p-2.5 font-semibold"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block font-bold text-stone-700 mb-1">Fasilitas Tujuan</label>
                  <select
                    value={transportForm.destination}
                    onChange={(e) => setTransportForm({ ...transportForm, destination: e.target.value })}
                    className="w-full bg-[#FAFAF9] border border-stone-200 rounded-xl p-2.5 font-semibold"
                  >
                    {facilities.map((f) => (
                      <option key={f.id} value={f.name}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-stone-700 mb-1">Status</label>
                  <select
                    value={transportForm.status}
                    onChange={(e) => setTransportForm({ ...transportForm, status: e.target.value })}
                    className="w-full bg-[#FAFAF9] border border-stone-200 rounded-xl p-2.5 font-semibold"
                  >
                    <option value="Terverifikasi">Terverifikasi</option>
                    <option value="Menunggu Validasi">Menunggu Validasi</option>
                    <option value="Selesai">Selesai</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-bold text-stone-700 mb-1">Catatan (Opsional)</label>
                <input
                  type="text"
                  placeholder="Keterangan tambahan muatan..."
                  value={transportForm.notes}
                  onChange={(e) => setTransportForm({ ...transportForm, notes: e.target.value })}
                  className="w-full bg-[#FAFAF9] border border-stone-200 rounded-xl p-2.5"
                />
              </div>

              <div className="flex justify-end space-x-2 pt-3 border-t border-stone-100">
                <button
                  type="button"
                  onClick={() => setShowTransportModal(false)}
                  className="px-4 py-2.5 rounded-xl border border-stone-200 font-bold text-stone-600 hover:bg-stone-50 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingTransport}
                  className="px-5 py-2.5 rounded-xl bg-[#10B981] hover:bg-emerald-600 text-white font-bold shadow-xs cursor-pointer disabled:opacity-60"
                >
                  {savingTransport
                    ? 'Menyimpan...'
                    : editingTransport
                    ? 'Simpan Perubahan'
                    : 'Simpan Data'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL ADD / EDIT DRIVER */}
      {showDriverModal && (
        <div className="fixed inset-0 bg-stone-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-5 border border-stone-200">
            <div className="flex items-center justify-between border-b border-stone-100 pb-3">
              <h3 className="text-base font-extrabold text-[#1E293B]">
                {editingDriver ? `Edit Driver: ${editingDriver.name}` : 'Tambah Master Driver & Armada'}
              </h3>
              <button
                onClick={() => setShowDriverModal(false)}
                aria-label="Tutup modal driver"
                className="p-1.5 rounded-xl text-stone-400 hover:bg-stone-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveDriver} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-bold text-stone-700 mb-1">Nama Lengkap Driver</label>
                <input
                  type="text"
                  autoFocus
                  required
                  value={driverForm.name}
                  onChange={(e) => setDriverForm({ ...driverForm, name: e.target.value })}
                  placeholder="Contoh: Hendra Wijaya"
                  className="w-full bg-[#FAFAF9] border border-stone-200 rounded-xl p-2.5 font-semibold"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-stone-700 mb-1">Email Login Driver</label>
                  <input
                    type="email"
                    required={!editingDriver}
                    value={driverForm.email}
                    onChange={(e) => setDriverForm({ ...driverForm, email: e.target.value })}
                    placeholder="driver@dlh.demakkab.go.id"
                    className="w-full bg-[#FAFAF9] border border-stone-200 rounded-xl p-2.5 font-semibold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-stone-700 mb-1">
                    {editingDriver ? 'Password Baru (Opsional)' : 'Password Login'}
                  </label>
                  <div className="relative">
                    <input
                      type={showDriverPw ? 'text' : 'password'}
                      required={!editingDriver}
                      minLength={6}
                      value={driverForm.password}
                      onChange={(e) => setDriverForm({ ...driverForm, password: e.target.value })}
                      placeholder={editingDriver ? 'Kosongkan jika tetap' : 'Min 6 karakter'}
                      className="w-full bg-[#FAFAF9] border border-stone-200 rounded-xl p-2.5 pr-9 font-semibold"
                    />
                    <button
                      type="button"
                      aria-label={showDriverPw ? 'Sembunyikan password driver' : 'Tampilkan password driver'}
                      onClick={() => setShowDriverPw((v) => !v)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700 cursor-pointer"
                    >
                      {showDriverPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-stone-700 mb-1">Nomor HP</label>
                  <input
                    type="text"
                    required
                    value={driverForm.phone}
                    onChange={(e) => setDriverForm({ ...driverForm, phone: e.target.value })}
                    placeholder="0812-xxxx-xxxx"
                    className="w-full bg-[#FAFAF9] border border-stone-200 rounded-xl p-2.5 font-semibold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-stone-700 mb-1">Nomor SIM</label>
                  <input
                    type="text"
                    required
                    value={driverForm.license_number}
                    onChange={(e) => setDriverForm({ ...driverForm, license_number: e.target.value })}
                    placeholder="SIM B2 4412"
                    className="w-full bg-[#FAFAF9] border border-stone-200 rounded-xl p-2.5 font-semibold"
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold text-stone-700 mb-1">Armada &amp; Plat Nomor</label>
                <input
                  type="text"
                  required
                  value={driverForm.vehicle_number}
                  onChange={(e) => setDriverForm({ ...driverForm, vehicle_number: e.target.value })}
                  placeholder="Hino Dutro H 8810 XY"
                  className="w-full bg-[#FAFAF9] border border-stone-200 rounded-xl p-2.5 font-semibold"
                />
              </div>
              <div>
                <label className="block font-bold text-stone-700 mb-1">Rute Penugasan</label>
                <input
                  type="text"
                  required
                  value={driverForm.assigned_route}
                  onChange={(e) => setDriverForm({ ...driverForm, assigned_route: e.target.value })}
                  className="w-full bg-[#FAFAF9] border border-stone-200 rounded-xl p-2.5 font-semibold"
                />
              </div>
              <div className="flex justify-end space-x-2 pt-3 border-t border-stone-100">
                <button
                  type="button"
                  onClick={() => setShowDriverModal(false)}
                  className="px-4 py-2.5 rounded-xl border border-stone-200 font-bold text-stone-600 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingDriver}
                  className="px-5 py-2.5 rounded-xl bg-[#064E3B] hover:bg-emerald-950 text-white font-bold cursor-pointer disabled:opacity-60"
                >
                  {savingDriver ? 'Menyimpan...' : 'Simpan Driver'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE CONFIRMATION MODAL */}
      {previewProof && (
        <div className="fixed inset-0 bg-stone-900/70 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-5 shadow-2xl space-y-4 border border-stone-200">
            <div className="flex items-center justify-between border-b border-stone-100 pb-3">
              <h3 className="text-base font-extrabold text-[#1E293B]">
                Foto Bukti Timbangan — {previewProof.ticket}
              </h3>
              <button
                onClick={() => setPreviewProof(null)}
                aria-label="Tutup pratinjau foto bukti"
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

      {deactivateTarget && (
        <div className="fixed inset-0 bg-stone-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl space-y-4 border border-stone-200">
            <h3 className="text-base font-extrabold text-[#1E293B]">Nonaktifkan Armada Driver?</h3>
            <p className="text-xs text-stone-600 leading-relaxed">
              Armada <b>{deactivateTarget.name} ({deactivateTarget.vehicle_number})</b> akan dinonaktifkan sementara.
              Status perjalanan aktifnya akan dihentikan dan driver tidak dapat mengirim laporan hingga diaktifkan kembali.
            </p>
            <div className="flex justify-end space-x-2 pt-2">
              <button
                type="button"
                disabled={togglingDriverId === deactivateTarget.id}
                onClick={() => setDeactivateTarget(null)}
                className="px-4 py-2 rounded-xl border border-stone-200 text-xs font-bold text-stone-600 cursor-pointer"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={togglingDriverId === deactivateTarget.id}
                onClick={async () => {
                  const targetId = deactivateTarget.id;
                  setTogglingDriverId(targetId);
                  try {
                    await toggleDriverStatus(targetId, 'NONAKTIF');
                    setDeactivateTarget(null);
                  } finally {
                    setTogglingDriverId(null);
                  }
                }}
                className="px-4 py-2 rounded-xl bg-[#D97706] hover:bg-amber-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                {togglingDriverId === deactivateTarget.id ? 'Menonaktifkan...' : 'Ya, Nonaktifkan'}
              </button>
            </div>
          </div>
        </div>
      )}

      {deleteTarget && (
        <div className="fixed inset-0 bg-stone-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl space-y-4 border border-stone-200">
            <h3 className="text-base font-extrabold text-[#1E293B]">Konfirmasi Hapus Data</h3>
            <p className="text-xs text-stone-600 leading-relaxed">
              Apakah Anda yakin ingin menghapus <b>{deleteTarget.label}</b> secara permanen dari
              database?
            </p>
            <div className="flex justify-end space-x-2 pt-2">
              <button
                onClick={() => setDeleteTarget(null)}
                disabled={deletingItem}
                className="px-4 py-2 rounded-xl border border-stone-200 text-xs font-bold text-stone-600 cursor-pointer disabled:opacity-50"
              >
                Batal
              </button>
              <button
                onClick={handleConfirmDelete}
                disabled={deletingItem}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                {deletingItem ? 'Menghapus...' : 'Ya, Hapus'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
