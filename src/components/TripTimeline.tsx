import React from 'react';
import { Check, CheckCircle2, MapPin, Package, Truck } from 'lucide-react';

export const TRIP_STEPS = [
  { step: 1, short: 'Lokasi', title: 'Menuju Lokasi', desc: 'Armada bergerak ke titik jemput', Icon: MapPin },
  { step: 2, short: 'Muat', title: 'Memuat Sampah', desc: 'Pengangkutan kontainer di lapangan', Icon: Package },
  { step: 3, short: 'Ke TPA', title: 'Menuju TPA', desc: 'Perjalanan ke jembatan timbang TPA', Icon: Truck },
  { step: 4, short: 'Selesai', title: 'Selesai', desc: 'Bongkar muatan & validasi tiket', Icon: CheckCircle2 },
] as const;

interface TripMiniTimelineProps {
  currentStep: number;
}

/**
 * Compact 4-stage visual milestone bar for live fleet tracking cards.
 */
export const TripMiniTimeline: React.FC<TripMiniTimelineProps> = ({ currentStep }) => {
  const clamped = Math.max(0, Math.min(4, currentStep));
  const fillPct = clamped <= 1 ? 0 : ((clamped - 1) / 3) * 100;

  return (
    <div className="pt-1">
      <div className="relative flex items-center justify-between px-2">
        <div className="absolute left-4 right-4 top-3 h-1 bg-stone-200 rounded-full overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-[#10B981] via-[#059669] to-[#D97706] transition-all duration-500 rounded-full"
            style={{ width: `${fillPct}%` }}
          />
        </div>
        {TRIP_STEPS.map(({ step, short, Icon }) => {
          const isDone = clamped > step || (clamped === 4 && step === 4);
          const isActive = clamped === step && clamped < 4;
          return (
            <div key={step} className="relative z-10 flex flex-col items-center gap-1">
              <div
                className={`w-6 h-6 rounded-full flex items-center justify-center border transition-all ${
                  isActive
                    ? 'bg-[#D97706] text-white border-amber-300 ring-4 ring-amber-400/25 scale-110'
                    : isDone
                    ? 'bg-[#10B981] text-white border-emerald-400'
                    : 'bg-white text-stone-400 border-stone-200'
                }`}
              >
                {isDone ? (
                  <Check className="w-3 h-3 stroke-[3]" />
                ) : (
                  <Icon className="w-3 h-3" />
                )}
              </div>
              <span
                className={`text-[10px] font-bold ${
                  isActive ? 'text-[#D97706]' : isDone ? 'text-[#064E3B]' : 'text-stone-400'
                }`}
              >
                {short}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
