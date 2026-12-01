import { useSyncExternalStore } from 'react';
import { assignments, detections, teams, zones } from '@/data/seed';
import { haversineM } from '@/lib/algorithms';
import type { Detection } from '@/types';

const seededDetections = [...detections];
const seededAssignments = assignments.map((a) => ({ ...a }));
export interface LogEntry { time: string; actor: string; detail: string }
export const operatorLog: LogEntry[] = [];
let version = 0, dataVer = 0;
const listeners = new Set<() => void>();
const bump = () => { version++; listeners.forEach((l) => l()); };
export const useDataVersion = () => useSyncExternalStore((cb) => { listeners.add(cb); return () => listeners.delete(cb); }, () => version);

export const isCustomData = () => detections.length !== seededDetections.length || detections.some((d, i) => d !== seededDetections[i]);
export const useDetectionsVersion = () => useSyncExternalStore((cb) => { listeners.add(cb); return () => listeners.delete(cb); }, () => dataVer);
export function replaceDetections(next: Detection[]) { detections.splice(0, detections.length, ...next); dataVer++; bump(); }
export const resetDetections = () => replaceDetections(seededDetections);
export function addLog(actor: string, detail: string) { operatorLog.unshift({ time: new Date().toLocaleTimeString('en-GB', { hour12: false }), actor, detail }); bump(); }

export const centroid = (poly: [number, number][]): [number, number] => [poly.reduce((s, p) => s + p[0], 0) / poly.length, poly.reduce((s, p) => s + p[1], 0) / poly.length];
/** Re-route a team to another zone and recompute distance, ETA and blocked segments. */
export function overrideAssignment(teamId: string, zoneId: string) {
  const a = assignments.find((x) => x.team_id === teamId), t = teams.find((x) => x.id === teamId), z = zones.find((x) => x.id === zoneId);
  if (!a || !t || !z || a.zone_id === zoneId) return null;
  const from = a.zone_id, d = Math.round(haversineM([t.lat, t.lon], centroid(z.polygon)) * 1.3), speed = t.type === 'Rescue boat' ? 12 : 25;
  Object.assign(a, { zone_id: zoneId, distance_m: d, eta_min: Math.max(1, Math.round((d / 1000 / speed) * 60)), blocked_segments: z.accessibility === 'Cut off' ? 2 : z.accessibility === 'Partial' ? 1 : 0, rationale: `Operator override: redirected from ${from} to ${zoneId}.` });
  addLog('Operator', `Override: ${t.callsign} ${from} → ${zoneId} (ETA ${a.eta_min} min)`);
  return { from, to: zoneId, eta_min: a.eta_min };
}
export const resetPlan = () => { assignments.splice(0, assignments.length, ...seededAssignments.map((a) => ({ ...a }))); bump(); };

export type Lens = 'after' | 'before' | 'change';
let lens: Lens = 'after';
export const setLens = (l: Lens) => { lens = l; bump(); };
export const useLens = () => useSyncExternalStore((cb) => { listeners.add(cb); return () => listeners.delete(cb); }, () => lens);
/** Temporal lens: BEFORE = pre-event (no flood, no damage); CHANGE = what the event changed; AFTER = everything. */
export const lensFilter = (d: Detection, l: Lens) => l === 'after' || (l === 'before' ? d.class !== 'flooded_area' && (d.damage == null || d.damage === 'none') : d.class === 'flooded_area' || d.damage === 'major' || d.damage === 'destroyed');
