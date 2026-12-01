/*
  Agent run store. Every orchestrated run (inputs, tool calls, outputs, latency,
  tokens) is written by the agent-run Edge Function with the service role.
  Browsers can only read; nothing can update or delete (append-only).
*/
create table if not exists agent_runs (
  id uuid primary key default gen_random_uuid(),
  incident_id text not null default 'velachery-flood-sim',
  run_group uuid not null,
  agent text not null,
  mode text not null check (mode in ('live','chat')),
  model text not null,
  inputs jsonb not null default '{}',
  tool_calls jsonb not null default '[]',
  outputs jsonb not null default '{}',
  confidence numeric check (confidence between 0 and 1),
  latency_ms integer,
  tokens integer,
  created_at timestamptz not null default now()
);
create index if not exists agent_runs_incident_time on agent_runs (incident_id, created_at desc);
alter table agent_runs enable row level security;
revoke all on agent_runs from anon, authenticated;
grant select on agent_runs to anon, authenticated;
create policy "read agent runs" on agent_runs for select to anon, authenticated using (true);
