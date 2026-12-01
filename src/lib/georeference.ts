export interface Camera { focalPx: number; cx: number; cy: number }
export interface Pose { lat: number; lon: number; altM: number; yawDeg: number; pitchDeg: number; rollDeg: number }
const R = 6378137, rad = (d: number) => (d * Math.PI) / 180;

/** Pinhole model, flat ground. Nadir = pitch 0. Image +x right, +y down; yaw clockwise from north. Returns null if ray misses ground. */
export function georeference(px: { x: number; y: number }, cam: Camera, pose: Pose): { lat: number; lon: number } | null {
  // camera frame (x right, y down, z forward) -> body frame (x fwd/north-ish, y right, z down) for a nadir camera
  let v = [(px.x - cam.cx) / cam.focalPx, (px.y - cam.cy) / cam.focalPx, 1];
  const rx = (a: number, [x, y, z]: number[]) => [x, y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)];
  const ry = (a: number, [x, y, z]: number[]) => [x * Math.cos(a) + z * Math.sin(a), y, -x * Math.sin(a) + z * Math.cos(a)];
  const rz = (a: number, [x, y, z]: number[]) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a), z];
  // nadir camera: image up = forward (north at yaw 0): body = (-y_img, x_img, z_down)
  v = [-v[1], v[0], v[2]];
  v = rx(rad(pose.rollDeg), v); v = ry(rad(pose.pitchDeg), v); v = rz(rad(pose.yawDeg), v);
  if (v[2] <= 1e-9) return null;
  const t = pose.altM / v[2];
  const north = v[0] * t, east = v[1] * t;
  return { lat: pose.lat + (north / R) * (180 / Math.PI), lon: pose.lon + (east / (R * Math.cos(rad(pose.lat)))) * (180 / Math.PI) };
}
export const gsd = (focalPx: number, altM: number) => altM / focalPx;
