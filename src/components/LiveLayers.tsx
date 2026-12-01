import { useEffect, useState } from 'react';
import { CircleMarker, Polyline, Tooltip, useMap } from 'react-leaflet';
import { assignments, blockedRoads, facilities as seeded, teams, zones } from '@/data/seed';
import { fetchFacilities, routeBetween, type RouteInfo } from '@/lib/live';
import { useDataVersion } from '@/lib/store';
import type { Facility } from '@/types';

export interface LiveStatus { facilities: 'seeded' | 'live' | 'offline' | 'rate_limited'; routesLive: boolean; blocked: number }
const centroid = (p: [number, number][]): [number, number] => [p.reduce((s, x) => s + x[0], 0) / p.length, p.reduce((s, x) => s + x[1], 0) / p.length];

export function LiveLayers({ showFacilities, showRoutes, onStatus }: { showFacilities: boolean; showRoutes: boolean; onStatus: (s: LiveStatus) => void }) {
  const map = useMap();
  useDataVersion();
  const [facs, setFacs] = useState<Facility[]>(seeded);
  const [fstat, setFstat] = useState<LiveStatus['facilities']>('seeded');
  const [routes, setRoutes] = useState<(RouteInfo & { team_id: string })[]>([]);
  const sig = assignments.map((a) => a.team_id + a.zone_id).join();

  useEffect(() => {
    let t: number | undefined, dead = false;
    const run = () => { window.clearTimeout(t); t = window.setTimeout(async () => { const b = map.getBounds(); const r = await fetchFacilities([b.getSouth(), b.getWest(), b.getNorth(), b.getEast()]); if (dead) return; if (r.ok) { setFacs(r.data.length ? r.data : seeded); setFstat(r.data.length ? 'live' : 'seeded'); } else setFstat(r.reason); }, 700); };
    run(); map.on('moveend', run);
    return () => { dead = true; window.clearTimeout(t); map.off('moveend', run); };
  }, [map]);

  useEffect(() => {
    let dead = false;
    void Promise.all(assignments.map(async (a) => {
      const team = teams.find((x) => x.id === a.team_id), zone = zones.find((x) => x.id === a.zone_id);
      if (!team || !zone) return null;
      return { team_id: a.team_id, ...(await routeBetween([team.lat, team.lon], centroid(zone.polygon), blockedRoads, team.type === 'Rescue boat' ? 'water' : 'road')) };
    })).then((r) => { if (!dead) setRoutes(r.filter((x): x is NonNullable<typeof x> => !!x)); });
    return () => { dead = true; };
  }, [sig]);

  useEffect(() => { onStatus({ facilities: fstat, routesLive: routes.some((r) => r.live), blocked: routes.reduce((s, r) => s + r.blocked, 0) }); }, [fstat, routes, onStatus]);

  return <>
    {showRoutes && routes.map((r) => <Polyline key={r.team_id} positions={r.path} pathOptions={{ color: r.blocked ? '#be123c' : '#b45309', weight: 3, dashArray: r.live ? undefined : '4 6' }}><Tooltip sticky>{teams.find((t) => t.id === r.team_id)?.callsign} · {(r.distance_m / 1000).toFixed(1)} km · {r.eta_min} min{r.blocked ? ` · route passes ${r.blocked} blocked segment${r.blocked > 1 ? 's' : ''}` : ''}</Tooltip></Polyline>)}
    {showFacilities && facs.map((f) => <CircleMarker key={f.id} center={[f.lat, f.lon]} radius={5} pathOptions={{ color: '#ffffff', weight: 2, fillColor: '#047857', fillOpacity: 1 }}><Tooltip direction="top" offset={[0, -4]}>{f.name} · {f.type}</Tooltip></CircleMarker>)}
  </>;
}
