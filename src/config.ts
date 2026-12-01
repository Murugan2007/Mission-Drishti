/** Single source of truth for thresholds and weights. */
export const WEIGHTS = { density: 0.4, damage: 0.25, access: 0.2, staleness: 0.15 } as const;
export const GEOREF_TARGET_M = 10;
export const BLOCKED_ROAD_TOLERANCE_M = 40;
export const VIDEO_VISIBLE_WINDOW_S = 1.2;
export const UPLOAD_MAX_BYTES = 5_000_000;
export const LOW_CONFIDENCE = 0.6;
export const AGENT_RATE_LIMIT_PER_MIN = 8;
export const SPEED_KMH = { boat: 12, road: 25 } as const;
