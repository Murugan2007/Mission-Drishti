import { describe, expect, it } from 'vitest';
import { accuracy, spearman, topKAgreement, runEvaluation } from './evaluation';
import { accuracyStats, assignTeams, haversineM, histogramBins, nearestFacility, scoreZones, WEIGHTS } from './algorithms';
import { overrideAssignment, resetPlan } from './store';
import { assignments, blockedRoads, detections, facilities, teams, zones } from '@/data/seed';

describe('algorithms', () => {
  it('haversine: 0.01 deg latitude is about 1.11 km', () => { expect(haversineM([12, 80], [12.01, 80])).toBeGreaterThan(1100); expect(haversineM([12, 80], [12.01, 80])).toBeLessThan(1125); });
  it('weights sum to 1', () => { expect(Object.values(WEIGHTS).reduce((a, b) => a + b, 0)).toBeCloseTo(1); });
  it('scoring returns factor breakdowns and an explanation', () => { const s = scoreZones(zones, detections); expect(s).toHaveLength(zones.length); s.forEach((z) => { expect(z.factors.length).toBeGreaterThan(0); expect(z.explanation.length).toBeGreaterThan(10); expect(z.score).toBeGreaterThanOrEqual(0); expect(z.score).toBeLessThanOrEqual(100); }); });
  it('never assigns a team twice', () => { const a = assignTeams(zones, teams, blockedRoads); expect(new Set(a.map((x) => x.team_id)).size).toBe(a.length); expect(a.length).toBeLessThanOrEqual(4); });
  it('finds the nearest facility', () => { const f = nearestFacility(zones[0], facilities); expect(f.distance_m).toBeGreaterThan(0); });
  it('accuracy stats: median, rmse, p90', () => { const s = accuracyStats([1, 2, 3, 4, 10].map((e) => ({ error_m: e }))); expect(s.median).toBe(3); expect(s.p90).toBe(10); expect(s.rmse).toBeCloseTo(Math.sqrt(26)); expect(accuracyStats([]).pass).toBe(true); });
  it('histogram bins errors', () => { expect(histogramBins([2.1, 2.9, 3.5], 2, 1, 3)).toEqual([2, 1, 0]); });
});
describe('evaluation', () => {
  it('spearman is 1 for identical and -1 for reversed rankings', () => { expect(spearman(['a', 'b', 'c'], ['a', 'b', 'c'])).toBe(1); expect(spearman(['a', 'b', 'c'], ['c', 'b', 'a'])).toBe(-1); });
  it('top-k agreement and accuracy', () => { expect(topKAgreement(['a', 'b', 'c'], ['a', 'c', 'd'], 3)).toBeCloseTo(2 / 3); expect(accuracy({ x: 1, y: 2 }, { x: 1, y: 3 })).toBe(0.5); });
  it('runs on the seeded set', () => { const r = runEvaluation(); expect(r.damageN).toBeGreaterThan(0); expect(r.rankingAgreement).toBeGreaterThanOrEqual(-1); expect(r.rankingAgreement).toBeLessThanOrEqual(1); });
});
describe('plan override', () => {
  it('re-routes a team and recomputes ETA, then resets', () => {
    const a = assignments[0], from = a.zone_id, to = zones.find((z) => z.id !== from)!.id;
    const r = overrideAssignment(a.team_id, to);
    expect(r?.to).toBe(to); expect(a.zone_id).toBe(to); expect(a.eta_min).toBeGreaterThanOrEqual(1); expect(a.rationale).toMatch(/override/i);
    expect(overrideAssignment(a.team_id, to)).toBeNull();
    resetPlan(); expect(assignments[0].zone_id).toBe(from);
  });
});
import { validateSeed, DetectionSchema } from '@/data/schemas';
import { gcps } from '@/data/seed';
describe('data contract (zod)', () => {
  it('seeded data satisfies the contract', () => { expect(validateSeed({ detections, zones, teams, assignments, gcps })).toEqual([]); });
  it('rejects bad rows in plain terms', () => { expect(DetectionSchema.safeParse({ ...detections[0], confidence: 2 }).success).toBe(false); expect(validateSeed({ detections: [{ id: 'x' }], zones: [], teams: [], assignments: [], gcps: [] })[0]).toMatch(/^detection\[0\]/); });
});
import { lensFilter } from './store';
describe('temporal lens', () => {
  const flood = { ...detections[0], class: 'flooded_area' as const, damage: null }, wrecked = { ...detections[0], class: 'building' as const, damage: 'destroyed' as const }, fine = { ...detections[0], class: 'building' as const, damage: 'none' as const };
  it('before hides flood and damage; change keeps only what changed; after keeps all', () => {
    expect([flood, wrecked, fine].map((d) => lensFilter(d, 'before'))).toEqual([false, false, true]);
    expect([flood, wrecked, fine].map((d) => lensFilter(d, 'change'))).toEqual([true, true, false]);
    expect([flood, wrecked, fine].every((d) => lensFilter(d, 'after'))).toBe(true);
  });
});
