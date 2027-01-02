import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Crosshair, MapPin, Search, Loader2, WifiOff } from 'lucide-react';

interface FacilityPinPickerProps {
  coords: string;
  onChangeCoords: (nextCoords: string) => void;
  onSuggestAddress?: (suggestion: { address?: string; district?: string }) => void;
}

const DEFAULT_CENTER: [number, number] = [-6.8945, 110.6382];

export function extractCoordsFromText(raw: string): [number, number] | null {
  const text = String(raw || '').trim();
  if (!text) return null;

  // Match Google Maps !3d<lat>!4d<lng>
  const bangMatch = text.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/);
  if (bangMatch) {
    const lat = Number(bangMatch[1]);
    const lng = Number(bangMatch[2]);
    if (isValidLatLng(lat, lng)) return [lat, lng];
  }

  // Match @<lat>,<lng> or q=<lat>,<lng> or plain "<lat>, <lng>"
  const pairMatch = text.match(/(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)/);
  if (pairMatch) {
    const lat = Number(pairMatch[1]);
    const lng = Number(pairMatch[2]);
    if (isValidLatLng(lat, lng)) return [lat, lng];
  }

  return null;
}

function isValidLatLng(lat: number, lng: number): boolean {
  return Number.isFinite(lat) && Number.isFinite(lng) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180;
}

function formatCoords(lat: number, lng: number): string {
  return `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
}

interface NominatimAddress {
  amenity?: string;
  road?: string;
  hamlet?: string;
  neighbourhood?: string;
  quarter?: string;
  village?: string;
  suburb?: string;
  city_district?: string;
  subdistrict?: string;
  municipality?: string;
  town?: string;
  city?: string;
  county?: string;
  state?: string;
  postcode?: string;
}

interface NominatimItem {
  display_name: string;
  lat: string;
  lon: string;
  address?: NominatimAddress;
}

const KNOWN_DEMAK_DISTRICTS = [
  'Demak Kota',
  'Mranggen',
  'Sayung',
  'Karanganyar',
  'Wedung',
  'Bonang',
  'Dempet',
  'Gajah',
  'Guntur',
  'Karangawen',
  'Karangtengah',
  'Kebonagung',
  'Mijen',
  'Wonosalam',
];

function parseNominatimSuggestion(item: { display_name?: string; address?: NominatimAddress }): {
  address?: string;
  district?: string;
} {
  const addr = item.address || {};

  const candidates = [
    addr.city_district,
    addr.subdistrict,
    addr.municipality,
    addr.town,
    ...(String(item.display_name || '').split(',').map((s) => s.trim())),
  ].filter(Boolean) as string[];

  let matchedDistrict: string | undefined;
  for (const raw of candidates) {
    const cleaned = raw.replace(/^kecamatan\s+/i, '').replace(/^kec\.\s*/i, '').trim();
    if (!cleaned) continue;
    if (cleaned.toLowerCase() === 'demak') {
      matchedDistrict = 'Demak Kota';
      break;
    }
    const found = KNOWN_DEMAK_DISTRICTS.find((d) => d.toLowerCase() === cleaned.toLowerCase());
    if (found) {
      matchedDistrict = found;
      break;
    }
  }

  const rawSubdistrict = addr.city_district || addr.subdistrict || addr.municipality || addr.town || matchedDistrict;
  const formattedDistrict = rawSubdistrict
    ? /^kec/i.test(rawSubdistrict.trim())
      ? rawSubdistrict.trim()
      : `Kec. ${rawSubdistrict.trim()}`
    : undefined;

  const rawParts = [
    addr.amenity,
    addr.road,
    addr.hamlet || addr.neighbourhood || addr.quarter,
    addr.village || addr.suburb,
    formattedDistrict,
    addr.county || addr.city,
    addr.state,
    addr.postcode,
  ]
    .map((p) => String(p || '').trim())
    .filter(Boolean);

  const uniqueParts: string[] = [];
  for (const part of rawParts) {
    const norm = part.toLowerCase();
    if (!uniqueParts.some((existing) => existing.toLowerCase() === norm)) {
      uniqueParts.push(part);
    }
  }

  let fullAddress = uniqueParts.join(', ');
  if (uniqueParts.length < 3 && item.display_name) {
    fullAddress = item.display_name
      .replace(/,\s*Indonesia$/i, '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .join(', ');
  }

  return {
    address: fullAddress ? fullAddress.slice(0, 250) : undefined,
    district: matchedDistrict,
  };
}

function buildPinMarkerIcon(): L.DivIcon {
  return L.divIcon({
    className: 'simpah-picker-pin',
    iconSize: [34, 34],
    iconAnchor: [17, 17],
    html: `<div style="
      width:34px;height:34px;border-radius:9999px;
      background:#064E3B;border:3px solid #ffffff;
      box-shadow:0 0 0 4px rgba(217,119,6,0.35),0 6px 14px rgba(0,0,0,0.28);
      display:flex;align-items:center;justify-content:center;cursor:grab;
    "><div style="width:10px;height:10px;border-radius:9999px;background:#F59E0B;"></div></div>`,
  });
}

/**
 * Interactive Leaflet map pin picker with place search, Google Maps link parsing, and GPS support.
 */
export const FacilityPinPicker: React.FC<FacilityPinPickerProps> = ({
  coords,
  onChangeCoords,
  onSuggestAddress,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const onChangeRef = useRef(onChangeCoords);
  onChangeRef.current = onChangeCoords;
  const onSuggestRef = useRef(onSuggestAddress);
  onSuggestRef.current = onSuggestAddress;

  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [locatingGps, setLocatingGps] = useState(false);
  const [results, setResults] = useState<NominatimItem[]>([]);
  const [helperMsg, setHelperMsg] = useState<string | null>(null);
  const [tileOffline, setTileOffline] = useState(false);

  const initialPos = extractCoordsFromText(coords) || DEFAULT_CENTER;

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: initialPos,
      zoom: 13,
      zoomControl: true,
    });

    const tiles = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap',
      maxZoom: 19,
    }).addTo(map);

    tiles.on('tileerror', () => setTileOffline(true));
    tiles.on('load', () => setTileOffline(false));

    const marker = L.marker(initialPos, {
      icon: buildPinMarkerIcon(),
      draggable: true,
    }).addTo(map);

    const reverseLookup = async (lat: number, lng: number) => {
      if (!onSuggestRef.current) return;
      try {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&addressdetails=1`,
          { headers: { Accept: 'application/json' } }
        );
        if (!res.ok) return;
        const data = (await res.json()) as { display_name?: string; address?: NominatimAddress };
        const suggestion = parseNominatimSuggestion(data);
        if (suggestion.address || suggestion.district) {
          onSuggestRef.current(suggestion);
        }
      } catch {
        // Ignore reverse geocode failure; coordinates are already captured
      }
    };

    marker.on('dragend', () => {
      const pos = marker.getLatLng();
      onChangeRef.current(formatCoords(pos.lat, pos.lng));
      setHelperMsg('Titik koordinat diperbarui dari posisi pin.');
      void reverseLookup(pos.lat, pos.lng);
    });

    map.on('click', (e: L.LeafletMouseEvent) => {
      marker.setLatLng(e.latlng);
      onChangeRef.current(formatCoords(e.latlng.lat, e.latlng.lng));
      setHelperMsg('Titik koordinat diperbarui dari klik peta.');
      void reverseLookup(e.latlng.lat, e.latlng.lng);
    });

    mapRef.current = map;
    markerRef.current = marker;

    const resizeTimer = window.setTimeout(() => map.invalidateSize(), 120);

    return () => {
      window.clearTimeout(resizeTimer);
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep marker synced if parent edits coords manually or via preset
  useEffect(() => {
    const parsed = extractCoordsFromText(coords);
    const map = mapRef.current;
    const marker = markerRef.current;
    if (!parsed || !map || !marker) return;
    const cur = marker.getLatLng();
    if (Math.abs(cur.lat - parsed[0]) > 0.0001 || Math.abs(cur.lng - parsed[1]) > 0.0001) {
      marker.setLatLng(parsed);
      map.panTo(parsed, { animate: true });
    }
  }, [coords]);

  const movePinTo = (lat: number, lng: number, zoom = 15) => {
    const nextStr = formatCoords(lat, lng);
    onChangeCoords(nextStr);
    if (markerRef.current && mapRef.current) {
      markerRef.current.setLatLng([lat, lng]);
      mapRef.current.setView([lat, lng], zoom, { animate: true });
    }
  };

  const handleSearch = async () => {
    const trimmed = query.trim();
    if (!trimmed) return;
    setHelperMsg(null);
    setResults([]);

    // 1. Check if user pasted Google Maps link or raw coords
    const direct = extractCoordsFromText(trimmed);
    if (direct) {
      movePinTo(direct[0], direct[1], 16);
      setHelperMsg('Koordinat berhasil diambil dari tautan/input!');
      if (onSuggestRef.current) {
        void fetch(
          `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${direct[0]}&lon=${direct[1]}&addressdetails=1`,
          { headers: { Accept: 'application/json' } }
        )
          .then((r) => (r.ok ? r.json() : null))
          .then((data) => {
            if (data) onSuggestRef.current?.(parseNominatimSuggestion(data));
          })
          .catch(() => {});
      }
      return;
    }

    // 2. Otherwise search OpenStreetMap Nominatim around Demak
    setSearching(true);
    try {
      const qWithContext = trimmed.toLowerCase().includes('demak') ? trimmed : `${trimmed}, Demak, Jawa Tengah`;
      const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&countrycodes=id&limit=5&q=${encodeURIComponent(
        qWithContext
      )}`;
      const res = await fetch(url, { headers: { Accept: 'application/json' } });
      if (!res.ok) throw new Error('Gagal mencari lokasi.');
      const items = (await res.json()) as NominatimItem[];
      if (items.length === 0) {
        setHelperMsg('Lokasi tidak ditemukan. Coba kata kunci lebih spesifik atau klik langsung pada peta.');
      } else if (items.length === 1) {
        applySearchResult(items[0]);
      } else {
        setResults(items);
      }
    } catch {
      setHelperMsg('Pencarian alamat sedang terkendala jaringan. Anda tetap bisa klik/geser pin di peta.');
    } finally {
      setSearching(false);
    }
  };

  const applySearchResult = (item: NominatimItem) => {
    const lat = Number(item.lat);
    const lng = Number(item.lon);
    if (!isValidLatLng(lat, lng)) return;
    movePinTo(lat, lng, 15);
    setResults([]);

    if (onSuggestAddress) {
      onSuggestAddress(parseNominatimSuggestion(item));
    }
    setHelperMsg('Pin & info lokasi disesuaikan. Geser pin di peta jika ingin lebih presisi.');
  };

  const handleUseGps = () => {
    if (!navigator.geolocation) {
      setHelperMsg('Browser tidak mendukung GPS/lokasi perangkat.');
      return;
    }
    setLocatingGps(true);
    setHelperMsg(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocatingGps(false);
        movePinTo(pos.coords.latitude, pos.coords.longitude, 16);
        setHelperMsg('Titik peta dipindahkan ke posisi GPS Anda saat ini.');
        if (onSuggestRef.current) {
          void fetch(
            `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${pos.coords.latitude}&lon=${pos.coords.longitude}&addressdetails=1`,
            { headers: { Accept: 'application/json' } }
          )
            .then((r) => (r.ok ? r.json() : null))
            .then((data) => {
              if (data) onSuggestRef.current?.(parseNominatimSuggestion(data));
            })
            .catch(() => {});
        }
      },
      () => {
        setLocatingGps(false);
        setHelperMsg('Izin lokasi ditolak atau GPS tidak aktif.');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  return (
    <div className="rounded-2xl border border-emerald-200/90 bg-emerald-50/40 p-3 space-y-2.5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <span className="text-[11px] font-extrabold text-[#064E3B] inline-flex items-center gap-1.5">
          <MapPin className="w-3.5 h-3.5 text-[#10B981]" />
          Pilih Titik Lokasi di Peta (Klik / Geser Pin)
        </span>
        <button
          type="button"
          onClick={handleUseGps}
          disabled={locatingGps}
          className="inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white hover:bg-emerald-50 text-[#064E3B] border border-emerald-200 text-[11px] font-bold shadow-2xs cursor-pointer disabled:opacity-60 self-start sm:self-auto"
        >
          {locatingGps ? <Loader2 className="w-3 h-3 animate-spin" /> : <Crosshair className="w-3 h-3 text-[#D97706]" />}
          <span>{locatingGps ? 'Mencari GPS...' : 'Lokasi Saya (GPS)'}</span>
        </button>
      </div>

      {/* SEARCH PLACE OR PASTE GOOGLE MAPS URL */}
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void handleSearch();
              }
            }}
            placeholder="Cari desa/pasar/jalan atau tempel link Google Maps..."
            className="w-full pl-8 pr-3 py-2 bg-white border border-stone-200 rounded-xl text-xs font-medium focus:outline-none focus:border-[#10B981]"
          />
        </div>
        <button
          type="button"
          onClick={() => void handleSearch()}
          disabled={searching}
          className="px-3.5 py-2 rounded-xl bg-[#064E3B] hover:bg-emerald-950 text-white text-xs font-bold shrink-0 cursor-pointer disabled:opacity-60"
        >
          {searching ? 'Cari...' : 'Cari'}
        </button>
      </div>

      {/* SEARCH RESULTS DROPDOWN */}
      {results.length > 0 && (
        <div className="bg-white rounded-xl border border-stone-200 divide-y divide-stone-100 max-h-36 overflow-y-auto shadow-sm">
          {results.map((item, idx) => (
            <button
              key={`${item.lat}-${item.lon}-${idx}`}
              type="button"
              onClick={() => applySearchResult(item)}
              className="w-full text-left px-3 py-2 hover:bg-emerald-50 text-[11px] text-stone-700 font-medium cursor-pointer"
            >
              {item.display_name}
            </button>
          ))}
        </div>
      )}

      {/* INTERACTIVE MAP */}
      <div className="relative isolate z-0 w-full h-52 rounded-xl overflow-hidden border border-stone-200 bg-stone-100">
        <div ref={containerRef} className="w-full h-full" />
        {tileOffline && (
          <div className="absolute top-2 right-2 z-[400] bg-amber-50/95 border border-amber-300 text-amber-900 rounded-lg px-2.5 py-1 shadow-xs flex items-center gap-1.5 text-[10px] font-bold">
            <WifiOff className="w-3 h-3 text-[#D97706]" />
            <span>Peta dasar offline — gunakan link Google Maps atau GPS.</span>
          </div>
        )}
      </div>

      {helperMsg && <p className="text-[11px] font-semibold text-[#064E3B]">{helperMsg}</p>}
    </div>
  );
};
