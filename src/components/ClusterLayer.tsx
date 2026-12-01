import { useState } from 'react';
import { CircleMarker, Tooltip, useMap, useMapEvents } from 'react-leaflet';
import type { Detection } from '@/types';

/** Grid clustering that expands as you zoom in. Singles are drawn by the caller. */
export function ClusterLayer({ items, render }: { items: Detection[]; render: (d: Detection) => React.ReactNode }) {
  const map = useMap();
  const [zoom, setZoom] = useState(map.getZoom());
  useMapEvents({ zoomend: () => setZoom(map.getZoom()) });
  if (zoom >= 16) return <>{items.map(render)}</>;
  const cell = 0.0016 * 2 ** (16 - zoom);
  const groups = new Map<string, Detection[]>();
  items.forEach((d) => { const k = `${Math.floor(d.lat / cell)}:${Math.floor(d.lon / cell)}`; groups.set(k, [...(groups.get(k) ?? []), d]); });
  return <>{[...groups.entries()].map(([k, g]) => {
    if (g.length === 1) return <span key={k}>{render(g[0])}</span>;
    const lat = g.reduce((s, d) => s + d.lat, 0) / g.length, lon = g.reduce((s, d) => s + d.lon, 0) / g.length;
    return <CircleMarker key={k} center={[lat, lon]} radius={Math.min(26, 9 + Math.log2(g.length) * 4)} pathOptions={{ color: '#ffffff', weight: 2, fillColor: '#6d28d9', fillOpacity: 0.85 }} eventHandlers={{ click: () => map.flyTo([lat, lon], Math.min(17, zoom + 2)) }}>
      <Tooltip direction="top">{g.length} detections · click to zoom</Tooltip>
    </CircleMarker>;
  })}</>;
}
