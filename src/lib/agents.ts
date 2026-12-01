import { agents as scripted, blockedRoads, detections, facilities, teams, zones } from '@/data/seed';
import { supabase } from '@/lib/supabase';

export interface LiveRun {
  agent: string; summary: string; outputs: string; log: string[]; confidence: number;
  cited_ids: string[]; unverified_ids: string[]; tool_calls: { name: string; args: unknown; result: unknown }[];
  latency_ms: number; tokens: number; model: string;
}
export interface PipelineResult { mode: 'live' | 'scripted'; runs: LiveRun[]; disagreement: string[]; error?: string }

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anon = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
export const agentsConfigured = Boolean(url && anon);

const centroid = (poly: [number, number][]) => [poly.reduce((s, p) => s + p[0], 0) / poly.length, poly.reduce((s, p) => s + p[1], 0) / poly.length];

export function buildScenario() {
  const byClass: Record<string, number> = {};
  detections.forEach((d) => { byClass[d.class] = (byClass[d.class] ?? 0) + 1; });
  return {
    zones: zones.map((z) => { const [lat, lon] = centroid(z.polygon); return { id: z.id, name: z.name, lat, lon, score: z.score, people: z.people_estimate, damage: z.damage_level, access: z.accessibility, factors: z.factors }; }),
    facilities: facilities.map(({ id, name, type, lat, lon }) => ({ id, name, type, lat, lon })),
    teams: teams.map(({ id, type, status, lat, lon, capacity }) => ({ id, type, status, lat, lon, capacity })),
    blocked: blockedRoads,
    detections: { total: detections.length, byClass, lowConfidenceIds: detections.filter((d) => d.confidence < 0.6).slice(0, 30).map((d) => d.id) },
  };
}

async function call(mode: 'pipeline' | 'chat', question?: string) {
  const token = (await supabase?.auth.getSession())?.data.session?.access_token ?? anon;
  const res = await fetch(`${url}/functions/v1/agent-run`, { method: 'POST', headers: { 'content-type': 'application/json', apikey: anon!, authorization: `Bearer ${token}` }, body: JSON.stringify({ mode, question, scenario: buildScenario() }) });
  if (!res.ok) throw new Error(res.status === 429 ? 'Rate limited — try again in a minute' : res.status === 503 ? 'Gemini key not configured on server' : `Agent service error (${res.status})`);
  return res.json();
}

const scriptedRuns = (): LiveRun[] => scripted.map((a) => ({ agent: a.agent, summary: a.outputs, outputs: a.outputs, log: a.log, confidence: 0.8, cited_ids: [], unverified_ids: [], tool_calls: [], latency_ms: 1800, tokens: 0, model: 'scripted' }));

export async function runPipeline(): Promise<PipelineResult> {
  if (!agentsConfigured) return { mode: 'scripted', runs: scriptedRuns(), disagreement: [] };
  try { const r = await call('pipeline'); return { mode: 'live', runs: r.runs, disagreement: r.disagreement }; }
  catch (e) { return { mode: 'scripted', runs: scriptedRuns(), disagreement: [], error: (e as Error).message }; }
}

export async function askCommander(question: string): Promise<{ answer: string; live: boolean; cited: string[] }> {
  if (agentsConfigured) {
    try { const r = await call('chat', question); return { answer: r.runs[0].summary, live: true, cited: r.runs[0].cited_ids }; } catch { /* fall through */ }
  }
  const cut = zones.filter((z) => z.accessibility !== 'Open').map((z) => z.id);
  return { answer: `Scripted mode: ambulances cannot reach ${cut.join(', ')} without a water-rescue hand-off.`, live: false, cited: cut };
}

export async function loadLatestRuns(): Promise<LiveRun[] | null> {
  if (!supabase) return null;
  const { data } = await supabase.from('agent_runs').select('*').eq('mode', 'live').order('created_at', { ascending: false }).limit(5);
  if (!data?.length) return null;
  return data.reverse().map((r) => ({ agent: r.agent, model: r.model, summary: r.outputs.summary, outputs: r.outputs.outputs, log: r.outputs.log, confidence: Number(r.confidence), cited_ids: r.outputs.cited_ids, unverified_ids: [], tool_calls: r.tool_calls, latency_ms: r.latency_ms, tokens: r.tokens }));
}
