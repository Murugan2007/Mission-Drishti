import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CircleMarker, MapContainer, Polygon, Polyline, TileLayer, useMap } from 'react-leaflet';
import { ChevronRight, Pause, Play, Zap } from 'lucide-react';
import { detections } from '@/data/seed';
import { StatusChip } from '@/components/shared';
import { useDataVersion } from '@/lib/store';
import type { Detection, DetectionClass } from '@/types';

const COLORS: Record<DetectionClass, string> = { person: '#f472b6', vehicle: '#60a5fa', building: '#a78bfa', road: '#94a3b8', flooded_area: '#38bdf8' };
const CLASSES = Object.keys(COLORS) as DetectionClass[];
const REF_W = 1280, REF_H = 720, WINDOW_S = 1.2, DURATION_FALLBACK = 100;
const VIDEO_SRC = '/uav-sample.mp4';
const fmt = (s: number) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

function Follow({ pos }: { pos: [number, number] }) { const map = useMap(); useEffect(() => { map.setView(pos, map.getZoom(), { animate: false }); }, [map, pos]); return null; }

export function VideoReview() {
  useDataVersion();
  const video = useRef<HTMLVideoElement>(null), canvas = useRef<HTMLCanvasElement>(null), box = useRef<HTMLDivElement>(null);
  const [hasVideo, setHasVideo] = useState(true);
  const [duration, setDuration] = useState(DURATION_FALLBACK);
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [filter, setFilter] = useState<DetectionClass | 'all'>('all');
  const [jumpClass, setJumpClass] = useState<DetectionClass>('person');
  const [focus, setFocus] = useState<string | null>(null);
  const tRef = useRef(0); tRef.current = t;

  const uav = useMemo(() => detections.filter((d) => d.source === 'uav'), [detections.length]);
  const visible = useMemo(() => uav.filter((d) => (filter === 'all' || d.class === filter) && Math.abs(d.frame_time_s - t) <= WINDOW_S), [uav, filter, t]);

  // Drone path: mean position of detections per frame, ordered in time.
  const path = useMemo(() => {
    const byFrame = new Map<number, Detection[]>();
    uav.forEach((d) => byFrame.set(d.frame_time_s, [...(byFrame.get(d.frame_time_s) ?? []), d]));
    return [...byFrame.entries()].sort((a, b) => a[0] - b[0]).map(([time, ds]) => ({ time, lat: ds.reduce((s, d) => s + d.lat, 0) / ds.length, lon: ds.reduce((s, d) => s + d.lon, 0) / ds.length }));
  }, [uav]);
  const drone = useMemo(() => {
    if (!path.length) return { lat: 12.9815, lon: 80.218, heading: 0 };
    const i = Math.max(0, path.findIndex((p) => p.time > t) - 1), a = path[i], b = path[Math.min(i + 1, path.length - 1)];
    const f = b.time > a.time ? Math.min(1, Math.max(0, (t - a.time) / (b.time - a.time))) : 0;
    return { lat: a.lat + (b.lat - a.lat) * f, lon: a.lon + (b.lon - a.lon) * f, heading: Math.atan2(b.lon - a.lon, b.lat - a.lat) };
  }, [path, t]);
  const fov = useMemo<[number, number][]>(() => {
    const c = Math.cos(drone.heading), sn = Math.sin(drone.heading), k = 111320 * Math.cos((drone.lat * Math.PI) / 180);
    return ([[-45, -28], [45, -28], [45, 28], [-45, 28]] as const).map(([x, y]) => [drone.lat + (-x * sn + y * c) / 111320, drone.lon + (x * c + y * sn) / k] as [number, number]);
  }, [drone]);

  // One clock: the video element when present, otherwise a requestAnimationFrame timer.
  useEffect(() => {
    let raf = 0, last = performance.now();
    const tick = (now: number) => {
      const v = video.current;
      if (hasVideo && v) setT(v.currentTime);
      else if (playing) setT((x) => { const n = x + ((now - last) / 1000) * speed; return n >= duration ? 0 : n; });
      last = now; raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick); return () => cancelAnimationFrame(raf);
  }, [hasVideo, playing, speed, duration]);
  useEffect(() => { const v = video.current; if (!v || !hasVideo) return; v.playbackRate = speed; if (playing) void v.play().catch(() => setPlaying(false)); else v.pause(); }, [playing, speed, hasVideo]);

  const seek = useCallback((s: number) => { const n = Math.max(0, Math.min(duration, s)); if (video.current && hasVideo) video.current.currentTime = n; setT(n); }, [duration, hasVideo]);

  // Draw boxes (and the fallback scene) on the canvas, scaled to the displayed size.
  useEffect(() => {
    const c = canvas.current, host = box.current; if (!c || !host) return;
    const w = host.clientWidth, h = host.clientHeight, dpr = window.devicePixelRatio || 1;
    if (c.width !== w * dpr) { c.width = w * dpr; c.height = h * dpr; }
    const g = c.getContext('2d'); if (!g) return; g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
    if (!hasVideo) {
      const bg = g.createLinearGradient(0, 0, w, h); bg.addColorStop(0, '#4b3b6e'); bg.addColorStop(1, '#6f8a74'); g.fillStyle = bg; g.fillRect(0, 0, w, h);
      g.fillStyle = 'rgba(56,189,248,.35)'; g.fillRect(0, h * 0.55 + Math.sin(t) * 8, w, h * 0.3);
      g.fillStyle = 'rgba(255,255,255,.35)'; for (let i = -1; i < 10; i++) g.fillRect(((i * 160 - t * 60) % (w + 160)) + 0, h * 0.4, 70, 6);
      g.fillStyle = 'rgba(40,20,70,.55)'; for (let i = 0; i < 6; i++) g.fillRect(((i * 230 - t * 30) % (w + 230)), h * 0.1 + (i % 3) * 30, 90, 60);
    }
    const sx = w / REF_W, sy = h / REF_H;
    g.font = '600 11px Outfit, sans-serif';
    visible.forEach((d) => {
      const x = d.bbox.x * sx, y = d.bbox.y * sy, bw = d.bbox.w * sx * 1.6, bh = d.bbox.h * sy * 1.6, on = d.id === focus;
      g.lineWidth = on ? 3 : 2; g.strokeStyle = COLORS[d.class]; g.strokeRect(x, y, bw, bh);
      const label = `${d.class.replace('_', ' ')} ${Math.round(d.confidence * 100)}%`, lw = g.measureText(label).width + 8;
      g.fillStyle = COLORS[d.class]; g.fillRect(x, Math.max(0, y - 16), lw, 16); g.fillStyle = '#1a0b2e'; g.fillText(label, x + 4, Math.max(11, y - 4));
    });
    g.fillStyle = 'rgba(26,11,46,.7)'; g.fillRect(8, h - 26, 150, 18); g.fillStyle = '#fff'; g.fillText(`FRAME ${String(Math.round(t * 10)).padStart(4, '0')} · ${fmt(t)}`, 14, h - 13);
  }, [t, visible, focus, hasVideo]);

  const jump = () => {
    const later = uav.filter((d) => d.class === jumpClass && d.frame_time_s > t + 0.05).sort((a, b) => a.frame_time_s - b.frame_time_s)[0]
      ?? uav.filter((d) => d.class === jumpClass).sort((a, b) => a.frame_time_s - b.frame_time_s)[0];
    if (later) { seek(later.frame_time_s); setFocus(later.id); }
  };

  return <div className="special-screen" id="main"><div className="special-heading"><div><div className="eyebrow">UAV REVIEW · FLIGHT MD-04</div><h1>Frame-by-frame evidence</h1><p>Review detections in context before confirming damage classifications.</p></div><StatusChip tone="green">{uav.length} detections linked</StatusChip></div>
    <div className="video-layout"><div className="video-card">
      <div className="video-canvas" ref={box}>
        {hasVideo && <video ref={video} src={VIDEO_SRC} muted playsInline preload="metadata" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} onLoadedMetadata={(e) => setDuration(e.currentTarget.duration || DURATION_FALLBACK)} onError={() => setHasVideo(false)} onEnded={() => setPlaying(false)} />}
        <canvas ref={canvas} aria-label="UAV frame with detection boxes" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} />
        {!hasVideo && <span className="mini-label" style={{ top: 8, left: 8 }}>SIMULATED FEED (no video file)</span>}
      </div>
      <div className="video-controls"><button aria-label={playing ? 'Pause' : 'Play'} onClick={() => setPlaying(!playing)}>{playing ? <Pause size={16} /> : <Play size={16} />}</button>
        <input type="range" aria-label="Seek" min={0} max={duration} step={0.1} value={Math.min(t, duration)} onChange={(e) => seek(Number(e.target.value))} /><span>{fmt(t)} / {fmt(duration)}</span>
        <select className="assign-select" aria-label="Class filter" value={filter} onChange={(e) => setFilter(e.target.value as DetectionClass | 'all')}><option value="all">All classes</option>{CLASSES.map((c) => <option key={c} value={c}>{c.replace('_', ' ')}</option>)}</select></div>
      <div className="frame-controls"><button onClick={() => { setPlaying(false); seek(t - 0.1); }}>‹ Frame</button><div className="speed-toggle">{[0.5, 1, 2].map((s) => <button key={s} className={speed === s ? 'active' : ''} onClick={() => setSpeed(s)}>{s}×</button>)}</div><button onClick={() => { setPlaying(false); seek(t + 0.1); }}>Frame ›</button></div>
    </div>
    <div className="video-side">
      <div className="mini-map"><MapContainer center={[drone.lat, drone.lon]} zoom={17} zoomControl={false} attributionControl={false} className="leaflet-map" style={{ height: '100%' }}>
        <TileLayer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" /><Follow pos={[drone.lat, drone.lon]} />
        <Polyline positions={path.map((p) => [p.lat, p.lon] as [number, number])} pathOptions={{ color: '#6d28d9', weight: 2, opacity: 0.4 }} />
        <Polygon positions={fov} pathOptions={{ color: '#6d28d9', weight: 1.5, fillOpacity: 0.12 }} />
        {uav.map((d) => { const on = visible.includes(d); return <CircleMarker key={d.id} center={[d.lat, d.lon]} radius={on ? (d.id === focus ? 9 : 6) : 2} pathOptions={{ color: on ? '#ffffff' : COLORS[d.class], weight: on ? 2 : 1, fillColor: COLORS[d.class], fillOpacity: on ? 1 : 0.3 }} />; })}
        <CircleMarker center={[drone.lat, drone.lon]} radius={7} pathOptions={{ color: '#ffffff', weight: 2, fillColor: '#6d28d9', fillOpacity: 1 }} />
      </MapContainer><span className="mini-label">DRONE POSITION · FOV</span></div>
      <div className="review-list"><div className="eyebrow">VISIBLE IN FRAME · {visible.length}</div>
        {visible.length === 0 && <small>No detections in this frame.</small>}
        {visible.map((d) => <button key={d.id} onClick={() => { setFocus(d.id); setPlaying(false); seek(d.frame_time_s); }}><span className="legend-dot" style={{ background: COLORS[d.class] }} /><span><strong>{d.class.replace('_', ' ')}</strong><small>{d.id} · {Math.round(d.confidence * 100)}%</small></span><ChevronRight size={14} /></button>)}</div>
      <div className="jump-row"><select className="assign-select" aria-label="Class to jump to" value={jumpClass} onChange={(e) => setJumpClass(e.target.value as DetectionClass)}>{CLASSES.map((c) => <option key={c} value={c}>{c.replace('_', ' ')}</option>)}</select>
        <button className="jump-button" onClick={jump}><Zap size={14} />Jump to next detection of: <b>{jumpClass.replace('_', ' ')}</b></button></div>
    </div></div></div>;
}
