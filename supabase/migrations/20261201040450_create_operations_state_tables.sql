/*
# Create operations state tables (single-tenant, no sign-in)

1. Purpose
   Mission Drishti is a no-auth, single-tenant emergency-operations demo.
   These tables persist real operator decisions so they survive reloads:
   - `plan_decisions` — one row each time a commander accepts or overrides the
     recommended deployment plan. Stores a snapshot of the team→zone
     assignments as JSON so the decision stays auditable even if the scenario
     data changes later.
   - `audit_events` — append-only audit trail. The Decision Log screen reads
     from here and every consequential operator action (accept plan, override
     plan, re-run analysis) writes a new row.

2. New Tables
   - `plan_decisions`
     - `id` (uuid, primary key)
     - `incident_id` (text, defaults to the current simulated scenario id)
     - `status` (text: 'accepted' | 'overridden')
     - `commander` (text, display name entered by the operator)
     - `zone_assignments` (jsonb, snapshot of [{team_id, zone_id, eta_min, ...}])
     - `created_at` (timestamptz, defaults to now)
   - `audit_events`
     - `id` (uuid, primary key)
     - `incident_id` (text, scenario id)
     - `actor` (text, e.g. 'Operator · A. Kumar' or 'Response Planner')
     - `action` (text, short machine-readable verb e.g. 'plan_accepted')
     - `detail` (text, human-readable log line)
     - `created_at` (timestamptz, defaults to now)

3. Security
   - RLS enabled on both tables.
   - Because this app intentionally has no sign-in and all operators share one
     incident view, policies allow anon + authenticated with USING (true) /
     WITH CHECK (true). This is the documented single-tenant shared-data case.
   - `audit_events` is append-only: INSERT + SELECT only, no UPDATE/DELETE
     grants, so the trail cannot be edited through the API.
   - `plan_decisions` allows INSERT + SELECT only (decisions are immutable).
   - Both tables granted SELECT, INSERT to anon + authenticated, and SELECT to
     service_role for server-side use.

4. Seed data
   - Five historical audit rows matching the scenario's opening timeline, with
     explicit staggered timestamps so the log reads correctly on first load.
*/

CREATE TABLE IF NOT EXISTS plan_decisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  incident_id text NOT NULL DEFAULT 'SIM-2026-1201',
  status text NOT NULL DEFAULT 'accepted' CHECK (status IN ('accepted', 'overridden')),
  commander text NOT NULL DEFAULT 'Commander',
  zone_assignments jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS audit_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  incident_id text NOT NULL DEFAULT 'SIM-2026-1201',
  actor text NOT NULL,
  action text NOT NULL,
  detail text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS audit_events_incident_created_idx
  ON audit_events (incident_id, created_at DESC);

ALTER TABLE plan_decisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_events ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT ON plan_decisions TO anon, authenticated;
GRANT SELECT, INSERT ON audit_events TO anon, authenticated;
GRANT SELECT ON plan_decisions, audit_events TO service_role;

DROP POLICY IF EXISTS "Shared read of plan decisions" ON plan_decisions;
CREATE POLICY "Shared read of plan decisions"
ON plan_decisions FOR SELECT
TO anon, authenticated
USING (true);

DROP POLICY IF EXISTS "Anyone can record plan decisions" ON plan_decisions;
CREATE POLICY "Anyone can record plan decisions"
ON plan_decisions FOR INSERT
TO anon, authenticated
WITH CHECK (true);

DROP POLICY IF EXISTS "Shared read of audit events" ON audit_events;
CREATE POLICY "Shared read of audit events"
ON audit_events FOR SELECT
TO anon, authenticated
USING (true);

DROP POLICY IF EXISTS "Anyone can append audit events" ON audit_events;
CREATE POLICY "Anyone can append audit events"
ON audit_events FOR INSERT
TO anon, authenticated
WITH CHECK (true);

INSERT INTO audit_events (actor, action, detail, created_at) VALUES
  ('System', 'sync_completed', 'OSM facility sync completed with 20 results.', now() - interval '12 minutes'),
  ('Operator · A. Kumar', 'incident_opened', 'Incident opened as simulated Velachery Urban Flood.', now() - interval '10 minutes'),
  ('Image Interpreter', 'frames_ingested', 'UAV frame 038 ingested. 3 low-confidence detections queued.', now() - interval '2 minutes'),
  ('Spatial Reasoner', 'access_assessed', 'Marked ZONE-01 cut off and flagged 4 blocked road segments.', now() - interval '5 seconds'),
  ('Response Planner', 'plan_proposed', 'Proposed 4 assignments for ZONE-01, ZONE-02, ZONE-03 and ZONE-05.', now())
ON CONFLICT DO NOTHING;
