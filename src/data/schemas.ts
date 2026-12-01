import { z } from 'zod';

const lat = z.number().min(-90).max(90), lon = z.number().min(-180).max(180);
export const DetectionSchema = z.object({
  id: z.string().min(1), class: z.enum(['person', 'vehicle', 'building', 'road', 'flooded_area']), confidence: z.number().min(0).max(1),
  bbox: z.object({ x: z.number(), y: z.number(), w: z.number().nonnegative(), h: z.number().nonnegative() }),
  frame_id: z.string(), frame_time_s: z.number().nonnegative(), lat, lon, timestamp: z.string().datetime(),
  source: z.enum(['uav', 'satellite']), damage: z.enum(['none', 'minor', 'major', 'destroyed']).nullable(), georef_error_m: z.number().optional(),
});
export const ZoneSchema = z.object({
  id: z.string(), polygon: z.array(z.tuple([lat, lon])).min(3), score: z.number().min(0).max(100), rank: z.number().int().positive(),
  people_estimate: z.number().nonnegative(), damage_level: z.enum(['Critical', 'High', 'Medium', 'Low']), accessibility: z.enum(['Open', 'Partial', 'Cut off']),
  nearest_facility: z.object({ name: z.string(), type: z.string(), distance_m: z.number() }),
  factors: z.array(z.object({ name: z.string(), weight: z.number(), value: z.number() })), explanation: z.string(),
}).passthrough();
export const TeamSchema = z.object({ id: z.string(), type: z.string(), status: z.enum(['Available', 'En route', 'On site']), lat, lon, capacity: z.number().nonnegative() }).passthrough();
export const AssignmentSchema = z.object({ team_id: z.string(), zone_id: z.string(), distance_m: z.number(), eta_min: z.number(), blocked_segments: z.number(), rationale: z.string() });
export const GcpSchema = z.object({ id: z.string(), estimated_lat: lat, estimated_lon: lon, true_lat: lat, true_lon: lon }).passthrough();

/** Validate every seeded file at load; returns plain-language problems (empty = all valid). */
export function validateSeed(d: { detections: unknown[]; zones: unknown[]; teams: unknown[]; assignments: unknown[]; gcps: unknown[] }): string[] {
  const check = (name: string, schema: z.ZodTypeAny, rows: unknown[]) => rows.flatMap((r, i) => { const p = schema.safeParse(r); return p.success ? [] : [`${name}[${i}]: ${p.error.issues[0].path.join('.')} ${p.error.issues[0].message}`]; });
  return [...check('detection', DetectionSchema, d.detections), ...check('zone', ZoneSchema, d.zones), ...check('team', TeamSchema, d.teams), ...check('assignment', AssignmentSchema, d.assignments), ...check('gcp', GcpSchema, d.gcps)].slice(0, 20);
}
