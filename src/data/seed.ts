import type { AgentRun, Detection, Facility, GroundControlPoint, PlanAssignment, PriorityZone, Team } from '@/types';

export const CENTER: [number, number] = [12.9815, 80.218];

const zoneCenters: Array<[number, number]> = [
  [12.9854, 80.2158], [12.9838, 80.2208], [12.9808, 80.2228], [12.9778, 80.2198],
  [12.9768, 80.2147], [12.9797, 80.2115], [12.9842, 80.2116], [12.9873, 80.2185],
  [12.9822, 80.2251], [12.9748, 80.2222], [12.9882, 80.2142], [12.9786, 80.2256],
];

const zoneNames = ['Velachery Lake Edge', 'Tansi Nagar', 'Dhandeeswaram', 'Vijayanagaram', 'Baby Nagar', 'Seshadripuram', 'Guindy Link', '100 Feet Road', 'Phoenix Perimeter', 'Ram Nagar South', 'Inner Ring North', 'Pallikaranai Gate'];
const zoneScores = [94, 89, 84, 78, 73, 67, 61, 55, 49, 43, 36, 28];
const zoneAccess = ['Cut off', 'Partial', 'Partial', 'Open', 'Cut off', 'Open', 'Open', 'Partial', 'Open', 'Cut off', 'Open', 'Partial'] as const;
const damageLevels = ['Critical', 'Critical', 'High', 'High', 'High', 'Medium', 'Medium', 'Medium', 'Low', 'Low', 'Low', 'Low'] as const;

export const zones: PriorityZone[] = zoneCenters.map(([lat, lon], index) => ({
  id: `ZONE-${String(index + 1).padStart(2, '0')}`,
  name: zoneNames[index],
  polygon: [[lat + 0.0011, lon - 0.0012], [lat + 0.00125, lon + 0.0013], [lat - 0.001, lon + 0.00145], [lat - 0.00125, lon - 0.0011]],
  score: zoneScores[index],
  rank: index + 1,
  people_estimate: [186, 142, 118, 93, 87, 72, 61, 48, 38, 31, 24, 18][index],
  damage_level: damageLevels[index],
  accessibility: zoneAccess[index],
  nearest_facility: [
    { name: 'Kauvery Hospital', type: 'Hospital', distance_m: 680 }, { name: 'Velachery Fire Unit', type: 'Fire station', distance_m: 420 }, { name: 'St. Thomas Shelter', type: 'Shelter', distance_m: 910 }, { name: 'Vijayanagaram Police', type: 'Police', distance_m: 320 },
  ][index % 4],
  factors: [
    { name: 'People density', weight: 0.4, value: Math.max(38, 96 - index * 5) },
    { name: 'Damage severity', weight: 0.25, value: Math.max(26, 92 - index * 6) },
    { name: 'Access penalty', weight: 0.2, value: zoneAccess[index] === 'Cut off' ? 96 : zoneAccess[index] === 'Partial' ? 68 : 18 },
    { name: 'Time since update', weight: 0.15, value: 88 - index * 4 },
  ],
  explanation: index === 0 ? 'Highest concentration of people inside the active flood extent. Road access is cut off and the nearest safe approach requires water rescue.' : index === 1 ? 'Dense residential blocks with major structural damage. Partial access remains on the eastern approach, but the route crosses a flagged segment.' : 'Priority is driven by people count, observed damage and the time since the last confirming frame.',
}));

const classes: Array<Detection['class']> = ['person', 'vehicle', 'building', 'road', 'flooded_area'];
const damages: Array<Detection['damage']> = ['none', 'minor', 'major', 'destroyed', null];
export const detections: Detection[] = Array.from({ length: 96 }, (_, index) => {
  const zone = zoneCenters[index % zoneCenters.length];
  const angle = (index % 8) * 0.00022;
  const lat = zone[0] + Math.sin(index * 1.7) * 0.0012 + angle;
  const lon = zone[1] + Math.cos(index * 1.2) * 0.0014 - angle;
  const detectionClass = classes[index % classes.length];
  return {
    id: `DET-${String(index + 1).padStart(3, '0')}`,
    class: detectionClass,
    confidence: Number((0.72 + ((index * 13) % 25) / 100).toFixed(2)),
    bbox: { x: 180 + (index * 31) % 680, y: 90 + (index * 19) % 420, w: 24 + (index % 5) * 14, h: 30 + (index % 4) * 18 },
    frame_id: `FRAME-${String((index % 40) + 1).padStart(3, '0')}`,
    frame_time_s: Number(((index % 40) * 2.4 + 1.2).toFixed(1)),
    lat,
    lon,
    timestamp: `2026-12-01T08:${String(14 + Math.floor(index / 6)).padStart(2, '0')}:${String((index * 7) % 60).padStart(2, '0')}Z`,
    source: index % 4 === 0 ? 'satellite' : 'uav',
    damage: detectionClass === 'building' || detectionClass === 'road' ? damages[index % damages.length] : null,
    georef_error_m: Number((4.2 + (index % 9) * 0.7).toFixed(1)),
  };
});

export const facilities: Facility[] = [
  { id: 'FAC-01', name: 'Kauvery Hospital', type: 'Hospital', lat: 12.9853, lon: 80.2131 }, { id: 'FAC-02', name: 'Velachery Fire Unit', type: 'Fire station', lat: 12.981, lon: 80.2242 }, { id: 'FAC-03', name: 'Vijayanagaram Police', type: 'Police', lat: 12.9779, lon: 80.2206 }, { id: 'FAC-04', name: 'St. Thomas Shelter', type: 'Shelter', lat: 12.9882, lon: 80.2211 },
  { id: 'FAC-05', name: 'Global Hospital', type: 'Hospital', lat: 12.9702, lon: 80.2204 }, { id: 'FAC-06', name: 'Guindy Fire Unit', type: 'Fire station', lat: 12.9886, lon: 80.209 }, { id: 'FAC-07', name: 'Taramani Police', type: 'Police', lat: 12.9845, lon: 80.231 }, { id: 'FAC-08', name: 'Perungudi Shelter', type: 'Shelter', lat: 12.9657, lon: 80.241 },
];

export const teams: Team[] = [
  { id: 'TEAM-01', callsign: 'Delta 01', type: 'Rescue boat', status: 'Available', lat: 12.991, lon: 80.208, capacity: 12, color: '#6d28d9' }, { id: 'TEAM-02', callsign: 'Medic 04', type: 'Ambulance', status: 'En route', lat: 12.975, lon: 80.208, capacity: 4, color: '#be123c' }, { id: 'TEAM-03', callsign: 'Alpha 07', type: 'Medical', status: 'On site', lat: 12.986, lon: 80.226, capacity: 8, color: '#a78bfa' }, { id: 'TEAM-04', callsign: 'Relief 02', type: 'Relief', status: 'Available', lat: 12.971, lon: 80.216, capacity: 30, color: '#b45309' }, { id: 'TEAM-05', callsign: 'Delta 03', type: 'Rescue boat', status: 'Available', lat: 12.991, lon: 80.229, capacity: 10, color: '#047857' }, { id: 'TEAM-06', callsign: 'Medic 09', type: 'Ambulance', status: 'Available', lat: 12.968, lon: 80.228, capacity: 4, color: '#f97316' },
];

export const assignments: PlanAssignment[] = [
  { team_id: 'TEAM-01', zone_id: 'ZONE-01', distance_m: 1840, eta_min: 9, blocked_segments: 0, rationale: 'Water rescue is the only viable approach to the cut-off lake edge.' }, { team_id: 'TEAM-02', zone_id: 'ZONE-02', distance_m: 2360, eta_min: 14, blocked_segments: 1, rationale: 'Ambulance staged on the eastern approach; one flooded underpass is flagged.' }, { team_id: 'TEAM-03', zone_id: 'ZONE-03', distance_m: 1280, eta_min: 8, blocked_segments: 0, rationale: 'Medical support follows the highest accessible concentration.' }, { team_id: 'TEAM-04', zone_id: 'ZONE-05', distance_m: 3120, eta_min: 18, blocked_segments: 2, rationale: 'Relief capacity covers the displaced households near Baby Nagar.' },
];

export const agents: AgentRun[] = [
  { agent: 'Image Interpreter', status: 'Complete', lastRun: '08:24:18', inputs: '12 UAV frames · 84 boxes', outputs: '17 scene objects · 3 missed detections', log: ['Frame 038 aligned to scene', 'Flooded road edge confirmed', '3 low-confidence boxes queued'] }, { agent: 'Damage Analyst', status: 'Complete', lastRun: '08:24:24', inputs: '96 detections · 12 zones', outputs: '31 structures classified', log: ['Building DET-003 → major damage', 'Road DET-017 → blocked', 'Uncertainty flag on ZONE-05'] }, { agent: 'Spatial Reasoner', status: 'Complete', lastRun: '08:24:31', inputs: 'OSM network · 8 facilities', outputs: '12 access states', log: ['Route graph refreshed', 'ZONE-01 marked cut off', '4 blocked segments found'] }, { agent: 'Prioritiser', status: 'Complete', lastRun: '08:24:36', inputs: 'Scoring weights · zone facts', outputs: '12 ranked zones', log: ['People density weighted 40%', 'Damage weighted 25%', 'Ranking stable vs prior run'] }, { agent: 'Response Planner', status: 'Waiting', lastRun: '08:24:36', inputs: '6 teams · 5 resources', outputs: '4 proposed assignments', log: ['Awaiting commander approval', 'No plan execution performed'] },
];

export const gcps: GroundControlPoint[] = Array.from({ length: 15 }, (_, index) => {
  const lat = 12.971 + (index % 5) * 0.0043;
  const lon = 80.207 + Math.floor(index / 5) * 0.008;
  const northError = [-3.1, 4.7, -6.2, 2.3, 8.1][index % 5];
  const eastError = [4.1, -2.8, 3.4, -5.2, 1.7][index % 5];
  return { id: `GCP-${String(index + 1).padStart(2, '0')}`, estimated_lat: lat, estimated_lon: lon, true_lat: lat + northError / 111000, true_lon: lon + eastError / 108000, error_m: Number(Math.sqrt(northError ** 2 + eastError ** 2).toFixed(1)) };
});

export const blockedRoads: Array<[number, number][]> = [
  [[12.9839, 80.215], [12.9828, 80.219]], [[12.9794, 80.217], [12.9775, 80.220]], [[12.9867, 80.220], [12.9878, 80.224]], [[12.9752, 80.222], [12.9738, 80.224]],
];
