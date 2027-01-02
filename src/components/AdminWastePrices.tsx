import React, { useEffect, useState } from 'react';
import { Banknote, Check, Pencil, Plus, RotateCcw, Save, Trash2, X } from 'lucide-react';
import { useSimpah } from '../context/SimpahContext';
import type { WasteType } from '../types';

const formatRupiah = (value: number) =>
  new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(value);

const COLOR_PRESETS = ['#10B981', '#D97706', '#0284C7', '#7C3AED', '#DC2626', '#64748B', '#059669', '#EA580C'];

export const AdminWastePrices: React.FC = () => {
  const { wasteTypes, createWasteType, updateWasteType, deleteWasteType, updateWasteTypePrice } =
    useSimpah();
  const [draftPrices, setDraftPrices] = useState<Record<number, string>>({});
  const [savingId, setSavingId] = useState<number | null>(null);

  // Modal Add / Edit Waste Type
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState<WasteType | null>(null);
  const [submittingModal, setSubmittingModal] = useState(false);
  const [form, setForm] = useState({
    code: '',
    name: '',
    label: '',
    color_hex: '#10B981',
    price_per_kg: '0',
  });

  // Confirm Delete
  const [deleteTarget, setDeleteTarget] = useState<WasteType | null>(null);
  const [deletingWaste, setDeletingWaste] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setShowModal(false);
      setDeleteTarget(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    const initial: Record<number, string> = {};
    for (const wt of wasteTypes) {
      initial[wt.id] = String(wt.price_per_kg ?? 0);
    }
    setDraftPrices(initial);
  }, [wasteTypes]);

  const handlePriceChange = (id: number, raw: string) => {
    const sanitized = raw.replace(/[^\d]/g, '');
    setDraftPrices((prev) => ({ ...prev, [id]: sanitized }));
  };

  const handleReset = (id: number, originalPrice: number) => {
    setDraftPrices((prev) => ({ ...prev, [id]: String(originalPrice) }));
  };

  const handleSubmitPrice = async (e: React.FormEvent, id: number) => {
    e.preventDefault();
    const rawValue = draftPrices[id] ?? '0';
    const numericPrice = Number(rawValue);
    if (!Number.isInteger(numericPrice) || numericPrice < 0) return;

    setSavingId(id);
    try {
      await updateWasteTypePrice(id, numericPrice);
    } finally {
      setSavingId(null);
    }
  };

  const openAddModal = () => {
    setEditing(null);
    setForm({
      code: '',
      name: '',
      label: '',
      color_hex: '#10B981',
      price_per_kg: '1000',
    });
    setShowModal(true);
  };

  const openEditModal = (wt: WasteType) => {
    setEditing(wt);
    setForm({
      code: wt.code,
      name: wt.name,
      label: wt.label,
      color_hex: wt.color_hex || '#10B981',
      price_per_kg: String(wt.price_per_kg ?? 0),
    });
    setShowModal(true);
  };

  const handleSaveModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.code.trim() || !form.name.trim() || !form.label.trim()) return;

    setSubmittingModal(true);
    try {
      const payload = {
        code: form.code.trim().toUpperCase(),
        name: form.name.trim(),
        label: form.label.trim(),
        color_hex: form.color_hex,
        price_per_kg: Math.max(0, Math.round(Number(form.price_per_kg) || 0)),
      };

      const ok = editing
        ? await updateWasteType(editing.id, payload)
        : await createWasteType(payload);

      if (ok) setShowModal(false);
    } finally {
      setSubmittingModal(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget || deletingWaste) return;
    setDeletingWaste(true);
    try {
      await deleteWasteType(deleteTarget.id);
      setDeleteTarget(null);
    } finally {
      setDeletingWaste(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <Banknote className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Pengaturan Harga &amp; Jenis Sampah
              </h2>
              <p className="text-sm text-slate-500 mt-0.5">
                Tambah kategori baru, ubah detail jenis sampah, atau sesuaikan tarif beli per kg.
                Perubahan langsung tersinkron ke form setoran warga.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2.5 self-start sm:self-auto">
            <div className="text-xs font-medium text-slate-500 bg-slate-50 px-3 py-2 rounded-xl border border-slate-200">
              Total Kategori: <span className="text-slate-800 font-semibold">{wasteTypes.length}</span>
            </div>
            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-[#064E3B] hover:bg-emerald-950 transition shadow-sm cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Tambah Jenis Sampah</span>
            </button>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {wasteTypes.map((wt) => {
          const currentDraft = draftPrices[wt.id] ?? String(wt.price_per_kg ?? 0);
          const parsedDraft = Number(currentDraft || 0);
          const isDirty = parsedDraft !== wt.price_per_kg;
          const isSaving = savingId === wt.id;

          return (
            <form
              key={wt.id}
              onSubmit={(e) => handleSubmitPrice(e, wt.id)}
              className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm flex flex-col justify-between gap-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className="w-4 h-4 rounded-full shrink-0 border border-black/10"
                    style={{ backgroundColor: wt.color_hex || '#10b981' }}
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-semibold text-slate-900 truncate">{wt.name}</h3>
                      <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                        {wt.code}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">{wt.label}</p>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEditModal(wt)}
                    title="Edit jenis sampah"
                    aria-label={`Edit jenis sampah ${wt.name}`}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-[#064E3B] hover:bg-emerald-50 transition cursor-pointer"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(wt)}
                    title="Hapus jenis sampah"
                    aria-label={`Hapus jenis sampah ${wt.name}`}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span>Harga saat ini</span>
                  <span className="font-semibold text-slate-700">
                    {formatRupiah(wt.price_per_kg)} / kg
                  </span>
                </div>

                <label className="block">
                  <span className="sr-only">Harga baru per kg untuk {wt.name}</span>
                  <div className="relative flex items-center">
                    <span className="absolute left-3 text-sm font-medium text-slate-500">
                      Rp
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={currentDraft}
                      onChange={(e) => handlePriceChange(wt.id, e.target.value)}
                      className="w-full pl-10 pr-12 py-2.5 text-sm font-semibold text-slate-900 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 focus:bg-white transition"
                      placeholder="0"
                    />
                    <span className="absolute right-3 text-xs text-slate-400 font-medium">
                      / kg
                    </span>
                  </div>
                </label>
              </div>

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="submit"
                  disabled={!isDirty || isSaving}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-45 disabled:cursor-not-allowed transition cursor-pointer"
                >
                  {isSaving ? (
                    <span>Menyimpan...</span>
                  ) : isDirty ? (
                    <>
                      <Save className="w-4 h-4" />
                      <span>Simpan Harga</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-4 h-4" />
                      <span>Tersimpan</span>
                    </>
                  )}
                </button>
                {isDirty && (
                  <button
                    type="button"
                    onClick={() => handleReset(wt.id, wt.price_per_kg)}
                    disabled={isSaving}
                    title="Reset ke harga awal"
                    aria-label={`Reset harga ${wt.name}`}
                    className="p-2 rounded-xl border border-slate-200 text-slate-500 hover:text-slate-700 hover:bg-slate-50 transition cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                )}
              </div>
            </form>
          );
        })}
      </div>

      {/* MODAL TAMBAH / EDIT JENIS SAMPAH */}
      {showModal && (
        <div className="fixed inset-0 bg-stone-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-5 border border-stone-200">
            <div className="flex items-center justify-between border-b border-stone-100 pb-3">
              <div>
                <h3 className="text-base font-extrabold text-[#1E293B]">
                  {editing ? `Edit Jenis Sampah: ${editing.name}` : 'Tambah Jenis Sampah Baru'}
                </h3>
                <p className="text-[11px] text-stone-500">
                  Otomatis tersedia di form setoran warga &amp; laporan pengangkutan
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                aria-label="Tutup modal jenis sampah"
                className="p-1.5 rounded-xl text-stone-400 hover:bg-stone-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveModal} className="space-y-4 text-xs">
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-bold text-stone-700 mb-1">Kode</label>
                  <input
                    type="text"
                    autoFocus
                    required
                    maxLength={20}
                    value={form.code}
                    onChange={(e) =>
                      setForm({ ...form, code: e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, '') })
                    }
                    placeholder="PLS"
                    className="w-full bg-[#FAFAF9] border border-stone-200 rounded-xl p-2.5 font-mono font-bold"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block font-bold text-stone-700 mb-1">Nama Kategori</label>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="Contoh: Plastik PET"
                    className="w-full bg-[#FAFAF9] border border-stone-200 rounded-xl p-2.5 font-semibold"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-stone-700 mb-1">Deskripsi / Label Lengkap</label>
                <input
                  type="text"
                  required
                  maxLength={150}
                  value={form.label}
                  onChange={(e) => setForm({ ...form, label: e.target.value })}
                  placeholder="Contoh: Botol Plastik Bersih / Gelas Cup"
                  className="w-full bg-[#FAFAF9] border border-stone-200 rounded-xl p-2.5 font-semibold"
                />
              </div>

              <div>
                <label className="block font-bold text-stone-700 mb-1">Harga Beli per Kg (Rp)</label>
                <div className="relative flex items-center">
                  <span className="absolute left-3 font-semibold text-stone-500">Rp</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    required
                    value={form.price_per_kg}
                    onChange={(e) =>
                      setForm({ ...form, price_per_kg: e.target.value.replace(/[^\d]/g, '') })
                    }
                    placeholder="0"
                    className="w-full pl-9 pr-12 py-2.5 bg-[#FAFAF9] border border-stone-200 rounded-xl font-extrabold text-sm"
                  />
                  <span className="absolute right-3 text-stone-400 font-semibold">/ kg</span>
                </div>
              </div>

              <div>
                <label className="block font-bold text-stone-700 mb-1.5">Warna Badge Kategori</label>
                <div className="flex flex-wrap items-center gap-2">
                  {COLOR_PRESETS.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setForm({ ...form, color_hex: hex })}
                      className={`w-7 h-7 rounded-full border-2 transition cursor-pointer ${
                        form.color_hex === hex ? 'border-stone-900 scale-110' : 'border-transparent'
                      }`}
                      style={{ backgroundColor: hex }}
                      title={hex}
                    />
                  ))}
                  <input
                    type="color"
                    value={form.color_hex}
                    onChange={(e) => setForm({ ...form, color_hex: e.target.value })}
                    className="w-8 h-7 rounded-lg border border-stone-200 cursor-pointer"
                  />
                </div>
              </div>

              <div className="flex justify-end space-x-2 pt-3 border-t border-stone-100">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2.5 rounded-xl border border-stone-200 font-bold text-stone-600 cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submittingModal}
                  className="px-5 py-2.5 rounded-xl bg-[#064E3B] hover:bg-emerald-950 text-white font-bold cursor-pointer disabled:opacity-60"
                >
                  {submittingModal ? 'Menyimpan...' : editing ? 'Simpan Perubahan' : 'Tambah Kategori'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL KONFIRMASI HAPUS */}
      {deleteTarget && (
        <div className="fixed inset-0 bg-stone-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl space-y-4 border border-stone-200">
            <h3 className="text-base font-extrabold text-[#1E293B]">Hapus Jenis Sampah?</h3>
            <p className="text-xs text-stone-600 leading-relaxed">
              Apakah Anda yakin ingin menghapus kategori <b>{deleteTarget.name}</b> ({deleteTarget.code})?
              Kategori yang masih dipakai pada log pengangkutan tidak dapat dihapus.
            </p>
            <div className="flex justify-end space-x-2 pt-2">
              <button
                type="button"
                disabled={deletingWaste}
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl border border-stone-200 text-xs font-bold text-stone-600 cursor-pointer disabled:opacity-50"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={deletingWaste}
                onClick={handleConfirmDelete}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                {deletingWaste ? 'Menghapus...' : 'Ya, Hapus'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
