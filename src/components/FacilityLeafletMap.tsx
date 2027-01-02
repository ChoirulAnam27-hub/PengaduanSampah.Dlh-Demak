import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { WifiOff } from 'lucide-react';
import type { Facility } from '../types';

interface FacilityLeafletMapProps {
  facilities: Facility[];
  selectedFacilityId: number;
  onSelectFacility: (id: number) => void;
}

const DEMAK_CENTER: [number, number] = [-6.8945, 110.6382];

function parseCoords(raw: string): [number, number] | null {
  const parts = String(raw || '')
    .split(',')
    .map((p) => Number(p.trim()));
  if (parts.length !== 2 || !Number.isFinite(parts[0]) || !Number.isFinite(parts[1])) {
    return null;
  }
  const [lat, lng] = parts;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return [lat, lng];
}

function escapeHtml(str: string): string {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function createPinIcon(color: string, isSelected: boolean, typeLabel: string): L.DivIcon {
  const size = isSelected ? 36 : 28;
  const ring = isSelected ? 'box-shadow: 0 0 0 4px rgba(217, 119, 6, 0.35), 0 6px 14px rgba(0,0,0,0.25);' : 'box-shadow: 0 3px 8px rgba(0,0,0,0.22);';
  return L.divIcon({
    className: 'simpah-leaflet-pin',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2],
    html: `<div style="
      width:${size}px;
      height:${size}px;
      border-radius:9999px;
      background:${color};
      border:3px solid #ffffff;
      color:#ffffff;
      font-weight:800;
      font-size:${isSelected ? 11 : 9}px;
      display:flex;
      align-items:center;
      justify-content:center;
      ${ring}
      cursor:pointer;
      transition:transform 0.15s ease;
    ">${escapeHtml(typeLabel)}</div>`,
  });
}

/**
 * Interactive Leaflet OpenStreetMap view for DLH Demak waste management facilities.
 */
export const FacilityLeafletMap: React.FC<FacilityLeafletMapProps> = ({
  facilities,
  selectedFacilityId,
  onSelectFacility,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const markersRef = useRef<Map<number, L.Marker>>(new Map());
  const hasFittedBoundsRef = useRef(false);
  const [tileOffline, setTileOffline] = useState(false);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: DEMAK_CENTER,
      zoom: 11,
      zoomControl: true,
    });

    const tiles = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    tiles.on('tileerror', () => setTileOffline(true));
    tiles.on('load', () => setTileOffline(false));

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    const container = containerRef.current;
    const resizeObserver =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(() => {
            map.invalidateSize();
          })
        : null;
    if (resizeObserver && container) {
      resizeObserver.observe(container);
    }

    return () => {
      resizeObserver?.disconnect();
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
      markersRef.current.clear();
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();
    markersRef.current.clear();

    const coordsList: [number, number][] = [];

    for (const fac of facilities) {
      const pos = parseCoords(fac.coords);
      if (!pos) continue;
      coordsList.push(pos);

      const isSelected = fac.id === selectedFacilityId;
      const pct = fac.capacity_ton > 0 ? Math.round((fac.current_load_ton / fac.capacity_ton) * 100) : 0;
      const isOverload = fac.current_load_ton > fac.capacity_ton;
      const isWarning = pct >= 75;
      const availableTon = Math.max(0, fac.capacity_ton - fac.current_load_ton).toFixed(1);

      const pinColor = isSelected
        ? '#064E3B'
        : isOverload
        ? '#DC2626'
        : isWarning
        ? '#D97706'
        : '#10B981';

      const shortCode = fac.type === 'TPA' ? 'TPA' : fac.type === 'TPS_3R' ? '3R' : 'BS';
      const marker = L.marker(pos, {
        icon: createPinIcon(pinColor, isSelected, shortCode),
        zIndexOffset: isSelected ? 500 : 0,
      });

      const statusHtml = isOverload
        ? `<span style="color:#DC2626;font-weight:700;">OVERLOAD (+${(fac.current_load_ton - fac.capacity_ton).toFixed(1)} Ton)</span>`
        : `<span style="color:#059669;font-weight:700;">Sisa ${availableTon} Ton (${pct}% terisi)</span>`;

      marker.bindPopup(
        `<div style="font-family:inherit;min-width:190px;line-height:1.45;">
          <div style="font-size:10px;font-weight:700;color:#059669;text-transform:uppercase;">Kec. ${escapeHtml(fac.district)}</div>
          <div style="font-size:13px;font-weight:800;color:#1E293B;margin:2px 0;">${escapeHtml(fac.name)}</div>
          <div style="font-size:11px;color:#475569;margin-bottom:4px;">${escapeHtml(fac.address)}</div>
          <div style="font-size:11px;">${statusHtml}</div>
          <div style="font-size:10px;color:#64748B;margin-top:3px;">Jam buka: ${escapeHtml(fac.operating_hours)}</div>
        </div>`
      );

      marker.on('click', () => {
        onSelectFacility(fac.id);
      });

      marker.addTo(group);
      markersRef.current.set(fac.id, marker);
    }

    if (!hasFittedBoundsRef.current && coordsList.length > 0) {
      map.fitBounds(L.latLngBounds(coordsList), { padding: [36, 36], maxZoom: 12 });
      hasFittedBoundsRef.current = true;
    }
  }, [facilities, selectedFacilityId, onSelectFacility]);

  useEffect(() => {
    const map = mapRef.current;
    const marker = markersRef.current.get(selectedFacilityId);
    if (!map || !marker) return;
    const latLng = marker.getLatLng();
    map.panTo(latLng, { animate: true });
    marker.openPopup();
  }, [selectedFacilityId]);

  return (
    <div className="relative isolate z-0 overflow-hidden w-full flex-1 min-h-[340px] sm:min-h-[420px] bg-stone-100">
      <div ref={containerRef} className="absolute inset-0 z-0" />
      {tileOffline && (
        <div className="absolute top-3 right-3 z-[400] max-w-xs bg-amber-50/95 backdrop-blur-xs border border-amber-300 text-amber-900 rounded-xl px-3 py-1.5 shadow-sm flex items-center gap-2 text-[11px] font-bold">
          <WifiOff className="w-3.5 h-3.5 text-[#D97706] shrink-0" />
          <span>Peta dasar offline — pin lokasi tetap dapat diklik.</span>
        </div>
      )}
      <div className="absolute bottom-3 left-3 z-[400] bg-white/95 backdrop-blur-xs border border-stone-200 rounded-xl px-3 py-2 shadow-sm flex flex-wrap items-center gap-3 text-[10px] font-bold text-stone-700">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-[#10B981]" /> Aman
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-[#D97706]" /> Waspada (≥75%)
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-[#DC2626]" /> Overload
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-[#064E3B] ring-2 ring-amber-400/50" /> Dipilih
        </span>
      </div>
    </div>
  );
};
