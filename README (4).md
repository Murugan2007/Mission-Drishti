<div align="center">

# 🛰️ Mission Drishti
### *Drishti* (दृष्टि) means *vision*. See the whole flood. Decide in minutes. Reach people first.

**An agentic-AI command centre that turns drone and satellite imagery into a ranked, explainable, human-approved flood-response plan.**

`Gemini` · `React` · `TypeScript` · `Supabase` · `Leaflet / OpenStreetMap` · `OSRM` · `Vitest`

</div>

> **SIMULATED SCENARIO.** The demo models an urban flood in Velachery, Chennai (12.9815° N, 80.2180° E, about 3 km × 3 km). *Decision support only. Recommendations must be confirmed by a human commander.*

---

## 🎯 The problem

In the first hours of a flood, commanders face thousands of pixels, scattered reports, blocked roads and limited boats and ambulances. The hard question is **"where do we send help first, and can we even reach them?"** Wrong answers cost lives. Slow answers cost more.

## 💡 Our solution

Mission Drishti fuses **what the cameras see** (people, vehicles, buildings, roads, flooded areas) with **what the map says** (facilities, blocked roads, routes) and lets **five cooperating Gemini agents** reason over both. The result is a prioritised deployment plan that explains itself, and a commander who stays in control.

## ⚡ Try it in 60 seconds

| Step | Do this | You will see |
|---|---|---|
| 1 | Open **Operations** | Live incident map with detections, priority zones, blocked roads and teams |
| 2 | Open the **ASSESS** tab, expand **"Why this rank?"** | Every factor and its weight behind the #1 zone |
| 3 | Open the **AGENTS** tab, press **Re-run analysis** | Five agents reason step by step, with tool calls, confidence and cited IDs |
| 4 | Ask the assistant *"Which zones can ambulances not reach?"* | A grounded answer citing zone IDs |
| 5 | Open **DEPLOY**, press **Override plan**, move a team | ETA, distance and route warnings recompute instantly |
| 6 | Press **Accept plan** | Decision written to the audit log |
| 7 | Open **Video review** | Detection boxes follow the footage, with the drone's field of view on a map |
| 8 | Open **Upload / connect**, drop a GeoJSON or CSV | Instant validation and the map updates with your data |
| 9 | Flip **BEFORE / AFTER / CHANGE** in the left rail | The map shows the event's impact |

## ✨ What makes it stand out

### 🧠 Agents that show their work
Five specialist agents (**Image Interpreter, Damage Analyst, Spatial Reasoner, Prioritiser, Response Planner**) run on Gemini with function calling and schema-validated JSON. They fetch facts through a fixed set of tools (`get_facilities_near`, `get_blocked_segments`, `score_zone`, `get_route`, `assign_resources`) instead of guessing. Every step is visible: tool calls, confidence, latency, tokens. **Every ID an agent cites is checked against the scenario**, and any unverified citation or low-confidence agent is flagged for the commander.

### 🔍 Explainable priorities
Each zone's score is a transparent weighted sum of people density, damage severity, access penalty and time since last update, and the **"Why this rank?"** panel shows every factor. No black box.

### 🗺️ A map that works with real-world data
- OpenStreetMap, light CARTO and simulated satellite basemaps
- **Live facilities** (hospitals, fire stations, police, shelters) pulled from OpenStreetMap for whatever area you are viewing
- **Real road routing** via OSRM, checked against the scenario's blocked segments, with a clear *"Route passes N blocked segments"* warning
- Dense detections **cluster and expand** as you zoom; canvas rendering keeps the map smooth
- Seeded data keeps the map complete if a public service is busy or offline

### 🎥 UAV video review
Detection boxes are drawn on the footage **in sync with playback**, beside a map showing the drone's position and field of view. Filter by class, change speed, step frame by frame, or **jump to the next person detected**.

### 🚑 Deployment you can steer
Recommended team-to-zone assignments with distance, ETA, blocked-segment warnings and rationale. Commanders can **override any destination** and see ETAs recompute, then accept. **Nothing executes without human approval.** Each assignment has an **"Open route in Google Maps"** link for field teams.

### 📊 Measured, not just claimed
- **Evaluation card:** agent-style outputs scored against a seeded ground-truth set (ranking agreement, top-3 match, damage accuracy)
- **Georeferencing accuracy:** measured mean error against a 10 m target with a PASS/FAIL chip, using a tested pinhole-camera model

### 🔐 Built secure from day one
Google and email sign-in, four roles (commander, analyst, field, viewer) enforced by Postgres Row Level Security, an append-only audit trail, server-side-only Gemini key, strict CSP, rate limiting, input validation and formula-injection-safe CSV export.

### ♿ Designed for everyone
Purple-and-white interface in the Outfit typeface, keyboard navigation with skip link and visible focus, ARIA tabs and live regions, 44 px touch targets, reduced-motion support, and a layout that works from desktop to phone.

## 🏗️ Architecture

```
Browser (React + TypeScript)
 ├─ Operations map · Agents · Deploy · Log · Video · Change · Accuracy · Upload
 ├─ src/lib: scoring · assignment · georeferencing · exporters · live OSM/OSRM · evaluation
 └─ Supabase ── Google Auth · Postgres (RLS) · Edge Functions
                                   └─ agent-run: Orchestrator → 5 Gemini agents
                                      whitelisted tools · schema-validated output · stored runs
```

| Agent | Mission | Tools |
|---|---|---|
| Image Interpreter | Scene description, missed objects, confidence notes | `list_zones` |
| Damage Analyst | Damage per structure with justification | `list_zones` |
| Spatial Reasoner | Accessibility and nearest facilities per zone | `get_facilities_near`, `get_blocked_segments` |
| Prioritiser | Scores zones and explains the ranking | `score_zone` |
| Response Planner | Deployment plan, rationale and risks | `assign_resources`, `get_route` |

## 🛡️ Responsible AI

- **Human in the loop:** no plan executes until a commander presses Accept.
- **Grounded:** agents answer only from scenario data, via whitelisted, validated tools.
- **Verifiable:** cited IDs are checked; disagreement and low confidence are surfaced.
- **Auditable:** agent runs, recommendations and operator decisions are logged.
- **Privacy-minded:** only bounding boxes and counts are stored, with no faces or number plates.
- **Injection-aware:** scenario text is treated as untrusted data, never as instructions.

## 🚀 Quick start

```bash
npm install
npm run dev          # http://localhost:5173, runs immediately on seeded data
npm test             # Vitest suite
npm run build        # production build with strict CSP
```

### Turn on sign-in, storage and live Gemini agents
```bash
cp .env.example .env                       # add Supabase URL and anon key
supabase link --project-ref <ref>
supabase db push                           # schema, roles, row-level security
supabase secrets set GEMINI_API_KEY=<key> ALLOWED_ORIGINS=https://your.app,http://localhost:5173
supabase functions deploy agent-run
```
Then enable **Google** under Supabase → Authentication → Providers, and promote your first commander:
```sql
update profiles set role = 'commander'
where id = (select id from auth.users where email = 'you@example.com');
```

| Role | Can do |
|---|---|
| `commander` | Everything, including accepting and overriding plans |
| `analyst` | Run agents, log actions |
| `field` | Read the plan, log actions |
| `viewer` | Read-only |

## 📐 Data contract

| Entity | Fields |
|---|---|
| **Detection** | `id`, `class`, `confidence` (0–1), `bbox {x,y,w,h}`, `frame_id`, `frame_time_s`, `lat`, `lon`, `timestamp` (ISO 8601), `source` (uav · satellite), `damage`, `georef_error_m?` |
| **PriorityZone** | `id`, `polygon`, `score`, `rank`, `people_estimate`, `damage_level`, `accessibility`, `nearest_facility`, `factors[]`, `explanation` |
| **Team** | `id`, `type`, `status`, `lat`, `lon`, `capacity` |
| **PlanAssignment** | `team_id`, `zone_id`, `distance_m`, `eta_min`, `blocked_segments`, `rationale` |
| **GroundControlPoint** | `id`, estimated and true `lat`/`lon` |

Every seeded file is validated with **zod** at load. Detections export as GeoJSON or CSV, and uploads get plain-language error messages.

## 🧪 Quality

- **Vitest** covers georeferencing (nadir, ground sample distance, yaw), scoring, assignment, accuracy statistics, exporters, validation, blocked-road detection, overrides and the temporal lens.
- **GitHub Actions** runs lint, typecheck, tests with coverage, build and dependency audit on every push.
- All thresholds and weights live in one `src/config.ts`.

## 🗂️ Project structure

```
src/
  components/   agent panel, evaluation, clustering, live map layers, video review, upload
  hooks/        auth and roles
  lib/          scoring · georeferencing · exporters · live data · agents · evaluation · store
  data/         seeded scenario + zod schemas
supabase/
  migrations/   schema · agent runs · auth and roles
  functions/    agent-run (Gemini orchestrator)
```

## 🔭 Where it goes next

Earth Engine and Sentinel imagery as additional sources, Cloud Storage for uploaded frames, and direct field-team apps built on the same role model.

---

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) · Tiles © CARTO · Built for disaster-response decision support.
