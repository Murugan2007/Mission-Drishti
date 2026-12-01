import type { Facility } from '@/types';

type LL = [number, number];
const cache = new Map<string, Facility[]>();
const TYPE: Record<string, Facility['type']> = { hospital: 'Hospital', fire_station: 'Fire station', police: 'Police', shelter: 'Shelter' };

export type FacilityResult = { ok: true; data: Facility[] } | { ok: false; reason: 'offline' | 'rate_limited' };

/** Hospitals, fire stations, police and shelters inside bounds [south, west, north, east] via Overpass. Cached in memory. */
export async function fetchFacilities(b: [number, number, number, number]): Promise<FacilityResult> {
  const key = b.map((x) => x.toFixed(2)).join(',');
  const hit = cache.get(key); if (hit) return { ok: true, data: hit };
  const bb = b.map((x) => x.toFixed(5)).join(',');
  const q = `[out:json][timeout:15];(nwr["amenity"~"^(hospital|fire_station|police|shelter)$"](${bb}););out center 80;`;
  try {
    const r = await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: `data=${encodeURIComponent(q)}`, signal: AbortSignal.timeout(12000) });
    if (r.status === 429 || r.status === 504) return { ok: false, reason: 'rate_limited' };
    if (!r.ok) return { ok: false, reason: 'offline' };
    const j = await r.json();
    const data: Facility[] = (j.elements ?? []).flatMap((e: any) => {
      const lat = e.lat ?? e.center?.lat, lon = e.lon ?? e.center?.lon, type = TYPE[e.tags?.amenity];
      return type && Number.isFinite(lat) && Number.isFinite(lon) ? [{ id: `OSM-${e.type}-${e.id}`, name: String(e.tags?.name ?? type).slice(0, 80), type, lat, lon }] : [];
    });
    cache.set(key, data);
    return { ok: true, data };
  } catch { return { ok: false, reason: 'offline' }; }
}

const M = 111320;
/** Distance in metres from point p to segment a-b (local equirectangular projection). */
export function pointSegmentM(p: LL, a: LL, b: LL): number {
  const k = Math.cos((p[0] * Math.PI) / 180), P = [p[1] * M * k, p[0] * M], A = [a[1] * M * k, a[0] * M], B = [b[1] * M * k, b[0] * M];
  const dx = B[0] - A[0], dy = B[1] - A[1], l2 = dx * dx + dy * dy;
  const t = l2 ? Math.max(0, Math.min(1, ((P[0] - A[0]) * dx + (P[1] - A[1]) * dy) / l2)) : 0;
  return Math.hypot(P[0] - (A[0] + t * dx), P[1] - (A[1] + t * dy));
}
/** How many blocked-road polylines does this path pass within tolM metres of? */
export function countBlocked(path: LL[], blocked: LL[][], tolM = 40): number {
  const dense: LL[] = path.flatMap((p, i) => { if (!i) return [p]; const a = path[i - 1], n = Math.max(1, Math.ceil(Math.hypot((p[0] - a[0]) * M, (p[1] - a[1]) * M * Math.cos((a[0] * Math.PI) / 180)) / 20)); return Array.from({ length: n }, (_, k) => [a[0] + ((p[0] - a[0]) * (k + 1)) / n, a[1] + ((p[1] - a[1]) * (k + 1)) / n] as LL); });
  return blocked.filter((road) => dense.some((p) => road.slice(1).some((pt, i) => pointSegmentM(p, road[i], pt) <= tolM))).length;
}
const densify = (a: LL, b: LL, n = 40): LL[] => Array.from({ length: n + 1 }, (_, i) => [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n]);
const km = (a: LL, b: LL) => { const r = Math.PI / 180, h = Math.sin(((b[0] - a[0]) * r) / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(((b[1] - a[1]) * r) / 2) ** 2; return 12742 * Math.asin(Math.sqrt(h)); };

export interface RouteInfo { path: LL[]; distance_m: number; eta_min: number; blocked: number; live: boolean }
/** OSRM driving route with straight-line fallback. Blocked segments are counted either way. */
export async function routeBetween(from: LL, to: LL, blocked: LL[][], mode: 'road' | 'water' = 'road'): Promise<RouteInfo> {
  const straight = (): RouteInfo => { const path = densify(from, to), d = km(from, to) * 1000 * 1.3; return { path, distance_m: Math.round(d), eta_min: Math.max(1, Math.round((d / 1000 / (mode === 'water' ? 12 : 25)) * 60)), blocked: mode === 'water' ? 0 : countBlocked(path, blocked), live: false }; };
  if (mode === 'water') return straight();
  try {
    const r = await fetch(`https://router.project-osrm.org/route/v1/driving/${from[1]},${from[0]};${to[1]},${to[0]}?overview=full&geometries=geojson`, { signal: AbortSignal.timeout(8000) });
    if (!r.ok) return straight();
    const rt = (await r.json()).routes?.[0]; if (!rt) return straight();
    const path: LL[] = rt.geometry.coordinates.map(([lo, la]: number[]) => [la, lo]);
    return { path, distance_m: Math.round(rt.distance), eta_min: Math.max(1, Math.round(rt.duration / 60)), blocked: countBlocked(path, blocked), live: true };
  } catch { return straight(); }
}
