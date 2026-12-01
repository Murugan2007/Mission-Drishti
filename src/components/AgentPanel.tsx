import { useEffect, useState } from 'react';
import { Bot, ChevronRight, MessageSquare, RefreshCw, Sparkles, Wrench } from 'lucide-react';
import { EvaluationCard } from '@/components/EvaluationCard';
import { StatusChip } from '@/components/shared';
import { askCommander, loadLatestRuns, runPipeline, type LiveRun, type PipelineResult } from '@/lib/agents';
import { supabase } from '@/lib/supabase';

const NAMES = ['Image Interpreter', 'Damage Analyst', 'Spatial Reasoner', 'Prioritiser', 'Response Planner'];

export function AgentPanel({ runId, setRunId }: { runId: number; setRunId: (id: number) => void }) {
  const [result, setResult] = useState<PipelineResult | null>(null);
  const [running, setRunning] = useState(false);
  const [question, setQuestion] = useState('');
  const [reply, setReply] = useState<{ answer: string; live: boolean; cited: string[] } | null>(null);
  const [asking, setAsking] = useState(false);

  const run = async () => {
    setRunning(true);
    const r = await runPipeline();
    setResult(r); setRunning(false);
    void supabase?.from('audit_events').insert({ incident_id: 'velachery-flood-sim', actor: 'operator', action: 'Re-run analysis', detail: `${r.mode} run · ${r.runs.length} agents` });
  };
  useEffect(() => { void loadLatestRuns().then((r) => r ? setResult({ mode: 'live', runs: r, disagreement: [] }) : run()); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
  useEffect(() => { if (runId > 0) { void run(); setRunId(0); } /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [runId]);

  const ask = async (q: string) => { if (!q.trim()) return; setAsking(true); setReply(await askCommander(q)); setAsking(false); };
  const runs: (LiveRun | undefined)[] = NAMES.map((n) => result?.runs.find((r) => r.agent === n));
  const live = result?.mode === 'live';

  return <div className="panel-content agents-panel">
    <div className="panel-intro"><div><div className="eyebrow">AGENTIC PIPELINE · GEMINI</div><h2>Assessment trace</h2></div>
      <StatusChip tone={running ? 'orange' : live ? 'green' : 'orange'}>{running ? 'Running' : live ? 'Live Gemini' : 'Scripted mode'}</StatusChip></div>
    {result?.error && <div className="assistant-answer" role="status"><Sparkles size={13} />{result.error} — showing scripted run.</div>}
    {!!result?.disagreement.length && <div className="assistant-answer" role="status"><Sparkles size={13} />Low confidence or unverified citations: {result.disagreement.join(', ')}. Review before accepting.</div>}
    <div className="pipeline">{NAMES.map((n, i) => <div className="pipeline-node" key={n}><div className={`pipeline-icon ${running || !runs[i] ? 'waiting' : ''}`}><Bot size={15} /></div><span>{n.split(' ')[0]}</span>{i < NAMES.length - 1 && <div className="pipeline-link" />}</div>)}</div>
    <div className="agent-list">{NAMES.map((n, i) => { const r = runs[i]; return <div className={`agent-card ${running ? 'agent-running' : ''}`} key={n}>
      <div className="agent-card-top"><div className="agent-avatar"><Bot size={15} /></div><div><strong>{n}</strong><span>{r ? `${r.model} · ${r.tool_calls.length} tool calls` : 'Waiting'}</span></div>
        <StatusChip tone={r && !running ? 'green' : 'orange'}>{running ? 'Running' : r ? `${Math.round(r.confidence * 100)}% conf` : 'Waiting'}</StatusChip></div>
      {r && <><div className="agent-output"><span>OUTPUT</span><b>{r.outputs || r.summary}</b><small>{r.latency_ms} ms{r.tokens ? ` · ${r.tokens} tokens` : ''}{r.cited_ids.length ? ` · cites ${r.cited_ids.slice(0, 6).join(', ')}` : ''}</small></div>
        <div className="agent-log">{r.tool_calls.map((t, k) => <div key={`t${k}`}><span><Wrench size={10} /></span>{t.name}({Object.values((t.args as object) ?? {}).join(', ')})</div>)}{r.log.map((l, k) => <div key={k}><span>{k === r.log.length - 1 ? '›' : '✓'}</span>{l}</div>)}</div></>}
    </div>; })}</div>
    <div className="assistant-box"><div className="assistant-top"><div><MessageSquare size={15} /><strong>Ask the commander assistant</strong></div><span>GROUNDING: SCENARIO DATA ONLY</span></div>
      <div className="assistant-suggestions"><button onClick={() => { setQuestion('Which zones can ambulances not reach?'); void ask('Which zones can ambulances not reach?'); }}>Ambulance access?</button><button onClick={() => { setQuestion('Why is ZONE-01 critical?'); void ask('Why is ZONE-01 critical?'); }}>Why Zone 01?</button></div>
      <div className="assistant-input"><input value={question} maxLength={300} onChange={(e) => setQuestion(e.target.value)} placeholder="Ask about zones, routes or resources…" onKeyDown={(e) => e.key === 'Enter' && void ask(question)} /><button disabled={asking} onClick={() => void ask(question)}><ChevronRight size={16} /></button></div>
      {asking && <div className="assistant-answer" role="status"><Sparkles size={13} />Thinking…</div>}
      {reply && !asking && <div className="assistant-answer" role="status"><Sparkles size={13} />{reply.answer}{reply.cited.length > 0 && <small> · {reply.cited.join(', ')}</small>}{!reply.live && <small> · scripted</small>}</div>}</div>
    <EvaluationCard />
    <button className="rerun-button" disabled={running} onClick={() => void run()}><RefreshCw size={15} />Re-run analysis</button>
  </div>;
}
