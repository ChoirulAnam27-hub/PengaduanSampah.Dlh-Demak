import React, { useEffect, useState } from 'react';
import { Banknote, Check, RotateCcw, Save } from 'lucide-react';
import { useSimpah } from '../context/SimpahContext';

const formatRupiah = (value: number) =>
  new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(value);

export const AdminWastePrices: React.FC = () => {
  const { wasteTypes, updateWasteTypePrice } = useSimpah();
  const [draftPrices, setDraftPrices] = useState<Record<number, string>>({});
  const [savingId, setSavingId] = useState<number | null>(null);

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

  const handleSubmit = async (e: React.FormEvent, id: number) => {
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
                Pengaturan Harga Sampah per Kilogram
              </h2>
              <p className="text-sm text-slate-500 mt-0.5">
                Perbarui tarif beli sampah per kg untuk setiap kategori. Perubahan hanya berlaku untuk transaksi setoran baru.
              </p>
            </div>
          </div>
          <div className="text-xs font-medium text-slate-500 bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-200 self-start sm:self-auto">
            Total Kategori: <span className="text-slate-800 font-semibold">{wasteTypes.length}</span>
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
              onSubmit={(e) => handleSubmit(e, wt.id)}
              className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm flex flex-col justify-between gap-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span
                    className="w-4 h-4 rounded-full shrink-0 border border-black/10"
                    style={{ backgroundColor: wt.color_hex || '#10b981' }}
                  />
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-semibold text-slate-900">{wt.name}</h3>
                      <span className="text-[11px] font-mono px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                        {wt.code}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">{wt.label}</p>
                  </div>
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
    </div>
  );
};
