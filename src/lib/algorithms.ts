import type { Detection, Facility, PlanAssignment, PriorityZone, Team } from '@/types';

import { GEOREF_TARGET_M, WEIGHTS } from '@/config';
export { WEIGHTS };

export function haversineM(a: [number, number], b: [number, number]): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b[0] - a[0]);
  const dLon = toRad(b[1] - a[1]);
  const lat1 = toRad(a[0]);
  const now2 = toRad(b[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(now2) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

const damageSeverity: Record<PriorityZone['damage_level'], number> = { Critical: 1, High: 0.72, Medium: 0.45, Low: 0.2 };
const accessPenalty: Record<PriorityZone['accessibility'], number> = { 'Cut off': 0.96, Partial: 0.68, Open: 0.18 };

export interface ZoneScore {
  zone: PriorityZone;
  score: number;
  factors: { name: string; weight: number; value: number }[];
  explanation: string;
}

/*
Weighted-criteria priority scoring. Each factor is normalised to 0-100 and
combined with the weights exported above. Also produces the plain-language
explanation so the ranking is always auditable.
*/
export function scoreZones(
  zones: PriorityZone[],
  detections: Detection[],
): ZoneScore[] {
  const damageCounts = new Map<string, number>();
  for (const zone of zones) {
    const center = zone.polygon[0];
    let damaged = 0;
    for (const detection of detections) {
      if (detection.damage && detection.damage !== 'none' && detection.class === 'building'
        && haversineM(center, [detection.lat, detection.lon]) < 350) damaged += 1;
    }
    damageCounts.set(zone.id, damaged);
  }

  const zoneScores = zones.map((zone, index) => {
    const recencyMinutes = 34;
    const densityValue = clamp(zone.people_estimate / 2, 0, 100);
    const damageValue = clamp(damageSeverity[zone.damage_level] * 100, 0, 100);
    const accessValue = accessPenalty[zone.accessibility] * 100;
    const stalenessValue = clamp(100 - recencyMinutes * 2, 0, 100);
    const score = Math.round(
      densityValue * WEIGHTS.density +
      damageValue * WEIGHTS.damage +
      accessValue * WEIGHTS.access +
      stalenessValue * WEIGHTS.staleness,
    );
    return {
      zone,
      score,
      factors: [
        { name: 'People density', weight: WEIGHTS.density, value: Math.round(densityValue) },
        { name: 'Damage severity', weight: WEIGHTS.damage, value: Math.round(damageValue) },
        { name: 'Access penalty', weight: WEIGHTS.access, value: Math.round(accessValue) },
        { name: 'Time since update', weight: WEIGHTS.staleness, value: Math.round(stalenessValue) },
      ],
      explanation: buildExplanation(zone, score, index, damageCounts.get(zone.id) ?? 0),
    };
  });

  return zoneScores
    .sort((a, b) => b.score - a.score || a.zone.name.localeCompare(b.zone.name))
    .map((entry, rank) => ({ ...entry, zone: { ...entry.zone, rank: rank + 1 } }));
}

function buildExplanation(zone: PriorityZone, score: number, index: number, damagedBuildings: number): string {
  if (zone.accessibility === 'Cut off') {
    return `Ranked #${index + 1} (score ${score}): ${zone.people_estimate} people inside the active flood extent with all road access cut off — water rescue is the only viable approach.`;
  }
  if (zone.damage_level === 'Critical' && damagedBuildings > 0) {
    return `Ranked #${index + 1} (score ${score}): dense residential blocks with major structural damage (${damagedBuildings} damaged structures observed) and ${zone.accessibility.toLowerCase()} road access.`;
  }
  return `Ranked #${index + 1} (score ${score}): priority driven by ${zone.people_estimate} people, ${zone.damage_level.toLowerCase()} damage and recency of confirming frames.`;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

const walkSpeedMPerMin = 45;
const vehicleSpeedMPerMin = 380;

/*
Greedy nearest-capable-team assignment. Teams are matched to the highest
priority unassigned zone they can reach fastest, respecting team type to
zone damage: boats go to cut-off zones, ambulances to critical damage.
*/
export function assignTeams(zones: PriorityZone[], teams: Team[], blockedRoads: [number, number][][]): PlanAssignment[] {
  const remaining = [...zones].sort((a, b) => a.rank - b.rank).slice(0, 4);
  const taken = new Set<string>();
  const assignments: PlanAssignment[] = [];

  for (const zone of remaining) {
    const needsBoat = zone.accessibility === 'Cut off';
    const candidates = teams
      .filter((team) => !taken.has(team.id))
      .filter((team) => (needsBoat ? team.type === 'Rescue boat' : team.type !== 'Rescue boat' || zone.damage_level === 'Low'))
      .map((team) => {
        const distance = haversineM([team.lat, team.lon], zone.polygon[0]);
        const blocked = blockedRoads.filter((road) => segmentNear(road, zone.polygon[0], 900)).length;
        const speed = needsBoat ? walkSpeedMPerMin : vehicleSpeedMPerMin;
        const eta = Math.max(2, Math.round(distance / speed + blocked * 2));
        return { team, distance, blocked, eta };
      })
      .filter((candidate) => candidate.blocked < 3)
      .sort((a, b) => a.eta - b.eta);

    const chosen = candidates[0];
    if (!chosen) continue;
    taken.add(chosen.team.id);
    assignments.push({
      team_id: chosen.team.id,
      zone_id: zone.id,
      distance_m: Math.round(chosen.distance),
      eta_min: chosen.eta,
      blocked_segments: chosen.blocked,
      rationale: buildRationale(zone, chosen.team, chosen.eta, chosen.blocked),
    });
  }
  return assignments;
}

function buildRationale(zone: PriorityZone, team: Team, eta: number, blocked: number): string {
  if (zone.accessibility === 'Cut off') {
    return `Water rescue is the only viable approach to the cut-off ${zone.name}; ${team.callsign} arrives in ~${eta} min.`;
  }
  if (blocked > 0) {
    return `${team.callsign} staged on the accessible approach to ${zone.name}; ${blocked} flooded segment${blocked > 1 ? 's' : ''} flagged on the direct route, ETA ~${eta} min.`;
  }
  return `${team.callsign} has a clear route to ${zone.name} with a ${eta} minute ETA — fastest available unit.`;
}

function segmentNear(road: [number, number][], point: [number, number], maxMeters: number): boolean {
  return road.some((vertex) => haversineM(vertex, point) < maxMeters);
}

export function nearestFacility(zone: PriorityZone, facilities: Facility[]): Facility & { distance_m: number } {
  const center = zone.polygon[0];
  let best = { facility: facilities[0], distance: Infinity };
  for (const facility of facilities) {
    const distance = haversineM(center, [facility.lat, facility.lon]);
    if (distance < best.distance) best = { facility, distance };
  }
  return { ...best.facility, distance_m: Math.round(best.distance) };
}

export interface AccuracyStats {
  mean: number;
  median: number;
  rmse: number;
  p90: number;
  pass: boolean;
  target: number;
}

export function accuracyStats(points: { error_m: number }[], target = GEOREF_TARGET_M): AccuracyStats {
  if (points.length === 0) return { mean: 0, median: 0, rmse: 0, p90: 0, pass: true, target };
  const errors = points.map((point) => point.error_m).sort((a, b) => a - b);
  const mean = errors.reduce((sum, value) => sum + value, 0) / errors.length;
  const middle = Math.floor(errors.length / 2);
  const median = errors.length % 2 ? errors[middle] : (errors[middle - 1] + errors[middle]) / 2;
  const rmse = Math.sqrt(errors.reduce((sum, value) => sum + value * value, 0) / errors.length);
  const p90 = errors[Math.min(errors.length - 1, Math.ceil(errors.length * 0.9) - 1)];
  return { mean, median, rmse, p90, pass: mean <= target, target };
}

export function histogramBins(errors: number[], binStart = 2, binWidth = 1, binCount = 10): number[] {
  const bins = new Array(binCount).fill(0);
  for (const error of errors) {
    const index = Math.floor((error - binStart) / binWidth);
    if (index >= 0 && index < binCount) bins[index] += 1;
  }
  return bins;
}
