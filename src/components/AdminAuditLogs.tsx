import React, { useEffect, useMemo, useState } from 'react';
import { Filter, History, RefreshCw, Search } from 'lucide-react';
import { useSimpah } from '../context/SimpahContext';
import type { AuditLog } from '../types';

export const AdminAuditLogs: React.FC = () => {
  const { auditLogs, fetchAuditLogs } = useSimpah();
  const [logs, setLogs] = useState<AuditLog[]>(auditLogs);
  const [loading, setLoading] = useState(auditLogs.length === 0);
  const [search, setSearch] = useState('');
  const [actionFilter, setActionFilter] = useState('ALL');

  const loadLogs = async () => {
    setLoading(true);
    try {
      setLogs(await fetchAuditLogs());
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadLogs();
  }, []);

  useEffect(() => {
    if (auditLogs.length > 0) {
      setLogs(auditLogs);
    }
  }, [auditLogs]);

  const availableActions = useMemo(
    () => Array.from(new Set(logs.map((l) => l.action))).sort(),
    [logs]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((l) => {
      const matchAction = actionFilter === 'ALL' || l.action === actionFilter;
      const matchSearch =
        !q ||
        l.actor_name.toLowerCase().includes(q) ||
        l.action.toLowerCase().includes(q) ||
        l.target.toLowerCase().includes(q) ||
        l.detail.toLowerCase().includes(q);
      return matchAction && matchSearch;
    });
  }, [logs, search, actionFilter]);

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-stone-200/80 p-6 shadow-xs space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-2xl bg-emerald-50 text-[#064E3B] flex items-center justify-center shrink-0">
              <History className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-[#1E293B]">Log Aktivitas Sistem (Audit Trail)</h2>
              <p className="text-xs text-stone-500">
                Pantauan live riwayat pengangkutan, driver, fasilitas 3R, harga sampah, setoran, penarikan saldo, dan password.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={loadLogs}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-stone-100 hover:bg-stone-200 text-[#1E293B] text-xs font-bold self-start sm:self-auto cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Muat Ulang</span>
          </button>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama pelaku, aksi, target, atau detail perubahan..."
              className="w-full pl-10 pr-4 py-2.5 bg-[#FAFAF9] border border-stone-200 rounded-xl text-xs font-medium focus:outline-none focus:border-[#10B981]"
            />
          </div>
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-stone-400 shrink-0" />
            <select
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
              className="bg-[#FAFAF9] border border-stone-200 rounded-xl px-3 py-2.5 text-xs font-semibold text-stone-700"
            >
              <option value="ALL">Semua Aksi ({logs.length})</option>
              {availableActions.map((act) => (
                <option key={act} value={act}>
                  {act}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto rounded-2xl border border-stone-200">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-stone-50 border-b border-stone-200 text-[11px] font-bold uppercase text-stone-500">
                <th className="py-3 px-4">Waktu</th>
                <th className="py-3 px-4">Pelaku</th>
                <th className="py-3 px-4">Aksi</th>
                <th className="py-3 px-4">Target</th>
                <th className="py-3 px-4">Detail</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-stone-400">
                    Memuat riwayat aktivitas...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-stone-400">
                    Belum ada log aktivitas yang tercatat.
                  </td>
                </tr>
              ) : (
                filtered.map((l) => (
                  <tr key={l.id} className="hover:bg-emerald-50/30">
                    <td className="py-3 px-4 text-stone-500 whitespace-nowrap">
                      {new Date(l.created_at).toLocaleString('id-ID', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-bold text-[#1E293B]">{l.actor_name}</div>
                      <div className="text-[10px] font-semibold text-[#10B981]">{l.actor_role}</div>
                    </td>
                    <td className="py-3 px-4">
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-50 text-[#064E3B] border border-emerald-200">
                        {l.action}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-semibold text-stone-800">{l.target}</td>
                    <td className="py-3 px-4 text-stone-600">{l.detail}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
