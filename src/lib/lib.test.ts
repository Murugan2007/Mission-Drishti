import { describe, expect, it } from 'vitest';
import { georeference, gsd } from './georeference';
import { csvCell, parseCSV, parseGeoJSON, toCSV, toGeoJSON } from './exporters';
import { accuracyStats, haversineM } from './algorithms';
import type { Detection } from '@/types';

const cam = { focalPx: 1000, cx: 960, cy: 540 };
const pose = { lat: 12.98, lon: 80.21, altM: 100, yawDeg: 0, pitchDeg: 0, rollDeg: 0 };
const det: Detection = { id: 'D1', class: 'person', confidence: 0.9, bbox: { x: 1, y: 2, w: 3, h: 4 }, frame_id: 'F1', frame_time_s: 1.5, lat: 12.98, lon: 80.21, timestamp: '2026-12-01T08:00:00Z', source: 'uav', damage: null };

describe('georeference', () => {
  it('nadir centre maps directly below', () => { const p = georeference({ x: 960, y: 540 }, cam, pose)!; expect(p.lat).toBeCloseTo(12.98, 8); expect(p.lon).toBeCloseTo(80.21, 8); });
  it('N pixel offset equals N x GSD metres', () => { const p = georeference({ x: 1060, y: 540 }, cam, pose)!; expect(haversineM([pose.lat, pose.lon], [p.lat, p.lon])).toBeCloseTo(100 * gsd(1000, 100), 0); expect(p.lon).toBeGreaterThan(pose.lon); });
  it('yaw 90 rotates image-up from north to east', () => { const p = georeference({ x: 960, y: 440 }, cam, { ...pose, yawDeg: 90 })!; expect(p.lon).toBeGreaterThan(pose.lon); expect(Math.abs(p.lat - pose.lat)).toBeLessThan(1e-7); });
});
describe('exporters', () => {
  it('round-trips CSV and GeoJSON', () => { expect(parseCSV(toCSV([det])).data).toEqual([{ ...det }]); expect(parseGeoJSON(JSON.stringify(toGeoJSON([det]))).data[0].id).toBe('D1'); });
  it('blocks formula injection', () => { expect(csvCell('=HYPERLINK("x")')).toBe(`"'=HYPERLINK(""x"")"`); });
  it('explains errors in plain language', () => { expect(parseGeoJSON('{"type":"FeatureCollection","features":[{"properties":{"id":"a","class":"cat"}}]}').errors[0]).toMatch(/class must be/); });
});
describe('stats', () => { it('passes at mean <= 10 m', () => { expect(accuracyStats([{ error_m: 5 }, { error_m: 9 }]).pass).toBe(true); expect(accuracyStats([{ error_m: 20 }]).pass).toBe(false); }); });
import { countBlocked, pointSegmentM } from './live';
describe('live routing', () => {
  const blocked: [number, number][][] = [[[12.98, 80.21], [12.98, 80.22]]];
  it('measures distance to a segment', () => { expect(pointSegmentM([12.9809, 80.215], [12.98, 80.21], [12.98, 80.22])).toBeCloseTo(100, -1); });
  it('counts routes crossing blocked roads only', () => { expect(countBlocked([[12.979, 80.215], [12.981, 80.215]], blocked, 40)).toBe(1); expect(countBlocked([[12.99, 80.215], [12.995, 80.215]], blocked, 40)).toBe(0); });
});
