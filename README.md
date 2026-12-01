<div align="center">

# Mission Drishti

**AI-assisted emergency operations dashboard for flood response**

Drone and satellite detections, damage and access analysis, ranked priority zones and recommended team deployment, with a human commander always in the loop.

`React` · `TypeScript` · `Vite` · `Tailwind CSS` · `Leaflet` · `Supabase` · `Google Gemini`

</div>

> **SIMULATED SCENARIO** — the bundled data models an urban flood around Velachery, Chennai (12.9815° N, 80.2180° E, ~3 km × 3 km). *Decision support only. Recommendations must be confirmed by a human commander.*

## Highlights

- **Live incident map** — OpenStreetMap, light CARTO and a simulated satellite basemap, with layers for detections, damage, flood extent, priority zones, facilities, road network with blocked segments, teams, routes and georeferencing error vectors.
- **Ranked priority zones** — every card shows score, people estimate, damage level, accessibility (Open / Partial / Cut off), nearest facility and an expandable **"Why this rank?"** factor breakdown.
- **Five-agent AI pipeline** — Image Interpreter, Damage Analyst, Spatial Reasoner, Prioritiser and Response Planner, powered by Gemini with function calling and schema-validated output. Each step shows its tool calls, confidence, latency and token use, and cites the zone, detection and team IDs it relied on.
- **Commander assistant** — ask natural-language questions such as *"Which zones can ambulances not reach?"*, answered only from scenario data.
- **Deployment planning** — team-to-zone recommendations with distance, ETA, blocked-segment warnings and rationale. Nothing is executed until a commander presses **Accept**.
- **Audit trail** — operator decisions and agent runs are recorded with timestamps.
- **Live map data** — hospitals, fire stations, police and shelters from OpenStreetMap (Overpass) for the visible map area, and driving routes from OSRM, with blocked-road warnings ("Route passes N blocked segments"). Seeded data keeps the map complete when a service is unavailable.
- **UAV video review** — playback with bounding boxes synced to the video clock, drone position and field-of-view on a map, class filter, speed and frame-step controls, and "jump to next detection". Drop your own footage at `public/uav-sample.mp4`.
- **Analysis screens** — UAV video review, before/after change detection, georeferencing accuracy (10 m target, PASS/FAIL), and data upload/connect.
- **Sign-in and roles** — Google or email sign-in with commander, analyst, field and viewer roles enforced in the database.
- **Purple and white design** — an Instamart-inspired interface in the Outfit typeface, responsive from desktop to phone.

## Quick start

```bash
npm install
npm run dev        # http://localhost:5173
```

The app runs immediately on seeded data with no configuration. Add Supabase to turn on sign-in, persistence and live agents.

| Command | Purpose |
|---|---|
| `npm run dev` | Start the dev server |
| `npm run build` | Production build |
| `npm test` | Run the Vitest suite |
| `npm run typecheck` | Type-check the app |
| `npm run lint` | Lint the codebase |

## Configuration

Copy `.env.example` to `.env`:

```
VITE_SUPABASE_URL=
VITE_SUPABASE_ANON_KEY=
```

Only browser-safe values live in `.env`. The Gemini key is stored as a server-side secret and never reaches the browser.

## Backend setup (Supabase + Gemini)

1. Create a Supabase project and put its URL and anon key in `.env`.
2. Apply the database schema:
   ```bash
   supabase link --project-ref <ref>
   supabase db push
   ```
3. Set the function secrets and deploy the agent service:
   ```bash
   supabase secrets set GEMINI_API_KEY=<key> ALLOWED_ORIGINS=https://your.app,http://localhost:5173
   # optional: GEMINI_MODEL, GEMINI_PLANNER_MODEL
   supabase functions deploy agent-run
   ```
4. Enable sign-in: **Authentication → Providers → Google** (paste your OAuth Client ID and Secret), then add your app URL under **Authentication → URL Configuration**.
5. Promote your first commander:
   ```sql
   update profiles set role = 'commander'
   where id = (select id from auth.users where email = 'you@example.com');
   ```

### Roles

| Role | Can do |
|---|---|
| `commander` | Everything, including accepting deployment plans |
| `analyst` | Run agents, log actions |
| `field` | Read the plan, log actions |
| `viewer` | Read-only |

## Architecture

```
Browser (React)
  ├─ Seeded scenario / uploaded GeoJSON & CSV
  ├─ src/lib      scoring, assignment, georeferencing, exporters (unit-tested)
  └─ Supabase client ── Auth · Postgres (RLS) · Realtime
                         │
                         └─ Edge Function: agent-run
                              Orchestrator → 5 agents → Gemini
                              whitelisted tools · schema-validated JSON
                              runs stored in agent_runs
```

### Agent pipeline

| Agent | Role | Tools |
|---|---|---|
| Image Interpreter | Scene description, likely missed objects, confidence notes | `list_zones` |
| Damage Analyst | Damage classification with justification | `list_zones` |
| Spatial Reasoner | Accessibility and nearest facilities per zone | `get_facilities_near`, `get_blocked_segments`, `list_zones` |
| Prioritiser | Weighted scoring and plain-language ranking | `list_zones`, `score_zone` |
| Response Planner | Deployment plan, rationale and risks | `assign_resources`, `get_route`, `list_zones` |

Cited IDs are verified against the scenario, and agents with low confidence or unverified citations are flagged for review. Every run records inputs, tool calls, outputs, latency and tokens.

## Data contract

| Entity | Fields |
|---|---|
| **Detection** | `id`, `class` (person · vehicle · building · road · flooded_area), `confidence` (0–1), `bbox {x,y,w,h}`, `frame_id`, `frame_time_s`, `lat`, `lon`, `timestamp` (ISO 8601), `source` (uav · satellite), `damage` (none · minor · major · destroyed · null), `georef_error_m?` |
| **PriorityZone** | `id`, `polygon`, `score` (0–100), `rank`, `people_estimate`, `damage_level`, `accessibility`, `nearest_facility`, `factors[]`, `explanation` |
| **Team** | `id`, `type`, `status`, `lat`, `lon`, `capacity` |
| **PlanAssignment** | `team_id`, `zone_id`, `distance_m`, `eta_min`, `blocked_segments`, `rationale` |
| **GroundControlPoint** | `id`, estimated and true `lat`/`lon` |

Detections export as a GeoJSON `FeatureCollection` (Point geometry, all fields in `properties`) or CSV with the same columns. Uploaded files are validated with plain-language error messages.

## Core logic (`src/lib`)

- `georeference` — pinhole-camera ray cast to flat ground using focal length, principal point, UAV position, altitude and yaw/pitch/roll.
- `algorithms` — haversine distance, weighted priority scoring with factor breakdown, greedy resource assignment by priority and ETA, and accuracy statistics (mean, median, RMSE, p90).
- `exporters` — GeoJSON and CSV writers and parsers with validation and spreadsheet-formula protection.
- `agents` — client for the agent service and commander assistant.

Weights and thresholds are defined in one place so they are easy to tune.

## Security

- Gemini and service keys exist only as Edge Function secrets.
- Postgres Row Level Security enforces roles; audit and agent tables are append-only for clients.
- Agent service: signed-in access, per-IP rate limiting, request-size limit, CORS allow-list and strict input validation.
- AI safety: scenario text is treated as untrusted data, agents can only call whitelisted tools with validated arguments, output is schema-checked, and plans need explicit human approval.
- CSV export neutralises formula injection. Only bounding boxes and counts are stored; faces and number plates are not.

See [SECURITY.md](SECURITY.md) for the full threat model.

## Project structure

```
src/
  components/   map, panels, agent trace, detections drawer
  hooks/        auth, operations state, clock, toasts
  lib/          scoring, georeferencing, exporters, agents, supabase client
  data/         seeded scenario
  types.ts      data contract
supabase/
  migrations/   schema, agent runs, auth and roles
  functions/    agent-run (Gemini orchestrator)
```

## Attribution

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). Basemap tiles © CARTO. Built for disaster-response decision support.

## Quality
- **CI:** GitHub Actions runs lint, typecheck, tests with coverage, build and a dependency audit on every push.
- **Evaluation:** the Agents tab scores the ranking and damage labels against a seeded ground-truth set (Spearman agreement, top-3 match, damage accuracy).
- **Accessibility:** skip link, visible focus, ARIA tabs and live regions, keyboard-operable controls, 44 px touch targets, reduced-motion support.
- **Security headers:** production builds ship a strict Content-Security-Policy; `npm run audit:deps` checks dependencies.
- **Data contract:** every seeded file is validated with zod at load; uploads get plain-language errors.
- **Temporal lens:** BEFORE / AFTER / CHANGE switch the map between pre-event, full and changed-only detections; dense areas cluster and expand as you zoom.
- **Field use:** "Open route in Google Maps" links on each assignment.
