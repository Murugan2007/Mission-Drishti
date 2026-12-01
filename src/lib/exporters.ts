import type { Detection } from '@/types';
export const COLUMNS = ['id', 'class', 'confidence', 'x', 'y', 'w', 'h', 'frame_id', 'frame_time_s', 'lat', 'lon', 'timestamp', 'source', 'damage', 'georef_error_m'] as const;
const CLASSES = ['person', 'vehicle', 'building', 'road', 'flooded_area'], DAMAGE = ['none', 'minor', 'major', 'destroyed'];

export const toGeoJSON = (d: Detection[]) => ({ type: 'FeatureCollection' as const, features: d.map((x) => ({ type: 'Feature' as const, geometry: { type: 'Point' as const, coordinates: [x.lon, x.lat] }, properties: { ...x } })) });

/** Neutralise spreadsheet formulas (=,+,-,@, tab, CR) and quote fields. */
export const csvCell = (v: unknown) => { let s = v == null ? '' : String(v); if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
export const toCSV = (d: Detection[]) => [COLUMNS.join(','), ...d.map((x) => [x.id, x.class, x.confidence, x.bbox.x, x.bbox.y, x.bbox.w, x.bbox.h, x.frame_id, x.frame_time_s, x.lat, x.lon, x.timestamp, x.source, x.damage, x.georef_error_m].map(csvCell).join(','))].join('\n');

/** Plain-language validation; returns errors (empty = valid). */
export function validateDetection(d: any, i = 0): string[] {
  const e: string[] = [], at = `Row ${i + 1}`;
  if (!d || typeof d.id !== 'string' || !d.id) e.push(`${at}: missing id`);
  if (!CLASSES.includes(d?.class)) e.push(`${at}: class must be one of ${CLASSES.join(', ')}`);
  if (!(d?.confidence >= 0 && d.confidence <= 1)) e.push(`${at}: confidence must be between 0 and 1`);
  if (!(d?.lat >= -90 && d.lat <= 90) || !(d?.lon >= -180 && d.lon <= 180)) e.push(`${at}: latitude/longitude out of range`);
  if (isNaN(Date.parse(d?.timestamp))) e.push(`${at}: timestamp must be ISO 8601`);
  if (!['uav', 'satellite'].includes(d?.source)) e.push(`${at}: source must be uav or satellite`);
  if (d?.damage != null && !DAMAGE.includes(d.damage)) e.push(`${at}: damage must be none, minor, major, destroyed or empty`);
  return e;
}
export function parseGeoJSON(text: string): { data: Detection[]; errors: string[] } {
  if (text.length > 5_000_000) return { data: [], errors: ['File is larger than 5 MB'] };
  let j: any; try { j = JSON.parse(text); } catch { return { data: [], errors: ['File is not valid JSON'] }; }
  if (j?.type !== 'FeatureCollection' || !Array.isArray(j.features)) return { data: [], errors: ['Expected a GeoJSON FeatureCollection'] };
  const data = j.features.map((f: any) => f.properties), errors = data.flatMap(validateDetection);
  return { data: errors.length ? [] : data, errors: errors.slice(0, 20) };
}
const splitCSV = (line: string) => { const o: string[] = []; let c = '', q = false; for (let i = 0; i < line.length; i++) { const ch = line[i]; if (q) { if (ch === '"' && line[i + 1] === '"') { c += '"'; i++; } else if (ch === '"') q = false; else c += ch; } else if (ch === '"') q = true; else if (ch === ',') { o.push(c); c = ''; } else c += ch; } o.push(c); return o; };
export function parseCSV(text: string): { data: Detection[]; errors: string[] } {
  const [head, ...rows] = text.trim().split(/\r?\n/); const cols = splitCSV(head ?? '');
  const miss = COLUMNS.filter((c) => !['georef_error_m', 'damage'].includes(c) && !cols.includes(c));
  if (miss.length) return { data: [], errors: [`Missing columns: ${miss.join(', ')}`] };
  const n = (s: string) => (s === '' ? undefined : Number(s));
  const data = rows.map((r) => { const v = Object.fromEntries(splitCSV(r).map((x, i) => [cols[i], x.replace(/^'(?=[=+\-@])/, '')])); return { id: v.id, class: v.class, confidence: Number(v.confidence), bbox: { x: Number(v.x), y: Number(v.y), w: Number(v.w), h: Number(v.h) }, frame_id: v.frame_id, frame_time_s: Number(v.frame_time_s), lat: Number(v.lat), lon: Number(v.lon), timestamp: v.timestamp, source: v.source, damage: v.damage || null, georef_error_m: n(v.georef_error_m ?? '') } as unknown as Detection; });
  const errors = data.flatMap(validateDetection);
  return { data: errors.length ? [] : data, errors: errors.slice(0, 20) };
}
