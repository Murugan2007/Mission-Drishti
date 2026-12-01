export type DetectionClass = 'person' | 'vehicle' | 'building' | 'road' | 'flooded_area';
export type PriorityLevel = 'Critical' | 'High' | 'Medium' | 'Low';
export type Accessibility = 'Open' | 'Partial' | 'Cut off';

export interface Detection {
  id: string;
  class: DetectionClass;
  confidence: number;
  bbox: { x: number; y: number; w: number; h: number };
  frame_id: string;
  frame_time_s: number;
  lat: number;
  lon: number;
  timestamp: string;
  source: 'uav' | 'satellite';
  damage: 'none' | 'minor' | 'major' | 'destroyed' | null;
  georef_error_m?: number;
}

export interface PriorityZone {
  id: string;
  name: string;
  polygon: [number, number][];
  score: number;
  rank: number;
  people_estimate: number;
  damage_level: PriorityLevel;
  accessibility: Accessibility;
  nearest_facility: { name: string; type: string; distance_m: number };
  factors: { name: string; weight: number; value: number }[];
  explanation: string;
}

export interface Team {
  id: string;
  callsign: string;
  type: 'Rescue boat' | 'Ambulance' | 'Medical' | 'Relief';
  status: 'Available' | 'En route' | 'On site';
  lat: number;
  lon: number;
  capacity: number;
  color: string;
}

export interface Facility {
  id: string;
  name: string;
  type: 'Hospital' | 'Fire station' | 'Police' | 'Shelter';
  lat: number;
  lon: number;
}

export interface PlanAssignment {
  team_id: string;
  zone_id: string;
  distance_m: number;
  eta_min: number;
  blocked_segments: number;
  rationale: string;
}

export interface AgentRun {
  agent: string;
  status: 'Complete' | 'Running' | 'Waiting';
  lastRun: string;
  inputs: string;
  outputs: string;
  log: string[];
}

export interface GroundControlPoint {
  id: string;
  estimated_lat: number;
  estimated_lon: number;
  true_lat: number;
  true_lon: number;
  error_m: number;
}
