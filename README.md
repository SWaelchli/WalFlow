*Copyright (c) 2026 Sebastian Waelchli (https://swaelchli.com). All rights reserved. Licensed under the PolyForm Noncommercial License.*

<img width="1264" height="215" alt="Logo_WalFlow" src="https://github.com/user-attachments/assets/914e105e-2a84-4a10-85c1-22be7a99d3e4" />


**WalFlow** is a web-based hydraulic process simulator. Build, modify, and analyze Process Flow Diagrams (PFDs) directly in your browser with real-time steady-state solver telemetry.

**Try it online:** [walflow.swaelchli.com](https://walflow.swaelchli.com). Open **Examples** in the left rail to load a ready-made system and run it.

![WalFlow main view: an API 614 lube oil system coloured by the pressure heatmap, with the pump curve and operating point in the inspector](./docs/images/walflow-main.jpg)

---

## ✨ Features

* **Interactive Drag-and-Drop Canvas:** Build Process Flow Diagrams effortlessly using a component library built on ReactFlow.
* **Real-Time Physics Engine:** Fast Python-based steady-state static solver calculating algebraic pressure distributions, flow rates, and fluid temperatures over WebSocket connections.
* **Hydraulic Component Library:** Tanks, pressure and flow boundaries (1 to 8 neutral ports; a flow boundary supplies or draws), centrifugal and volumetric pumps, manual valves, remote control valves and 3-way temperature control valves, pressure regulators, check valves (also with orifice), orifices and calibrated restrictions, reducers, filters, heat exchangers, safety relief valves and rupture discs, junctions with 3 to 8 ports (tees, crosses, headers), and measurement taps. Orifices, calibrated restrictions, filters, junctions and measurement taps have neutral ports: a line to them can be drawn in either direction.
* **Live Telemetry & Component Inspection:** Instant visual readout of pressure drops, flow rates, temperature profiles, and operating curves.
* **Instruments & Alarms:** Place pressure, ΔP, flow, temperature, velocity and viscosity instruments on taps or component ports, with LL/L/H/HH alarm limits compared across all operating cases.
* **Operating Cases & Relief Analysis:** Run several operating cases of one diagram side by side, and check relief valves and rupture discs in a relief analysis matrix.
* **Custom Fluids & Solver Control:** Select standard fluids (ISO VG oils, water, etc.) or configure custom fluid properties (density, viscosity) and ambient conditions.
* **Light & Dark Mode:** Choose Light, Dark or System theme in the settings; it covers the whole app, including the canvas, equipment symbols and charts.
* **Examples & Cloud Storage:** Load ready-made examples, including the validation benchmarks, or save, export, and import your own simulation models.
* **Collaborative Project Structure:** Create projects and invite your team to work on your PFDs together.

![Dark mode with the temperature heatmap and instruments on the canvas, instrument readings with alarm limits per case, and the relief analysis matrix](./docs/images/walflow-collage-features.jpg)

---

## Model & Limits

WalFlow is a **steady-state** simulator: it solves the algebraic balance of pressures, flows and temperatures, with no time stepping (no transients, water hammer or dynamic filling).

* **Friction:** Darcy-Weisbach with the Churchill (1977) friction factor, using the roughness of the pipe class.
* **Fluids:** built-in properties are valid only over a limited temperature range per fluid (for example water 0 to 150 °C); runs outside the range are flagged.
* **Control valves:** the viscosity correction is a simplified form of the IEC 60534-2-1 Reynolds factor (within about 12 % up to 30 cSt, 0.7 to 1.7 times the standard up to 1000 cSt); choked flow is not modelled.
* **Not checked:** pipe class ratings, corrosion allowance, pump run-out and velocity limits are informational or unchecked. Review results against the applicable standards.

A fuller version is in the app under **Help > Model & Limits**.

---

![Close-up of a lube oil system coloured by the pressure heatmap, with the pump curve and operating point, the heatmap legend and the operating cases matrix](./docs/images/walflow-collage.jpg)

---

## Validation

WalFlow is checked against published pipe network solutions from R. W. Jeppson, *Steady Flow Analysis of Pipe Networks: An Instructional Manual* (Utah State University, 1974). Each case is a ready-to-open example under **Library & Examples > Validation Benchmarks**. A regression test keeps every pipe flow and friction loss within a set tolerance of the published values, so a change to the solver or the friction model that shifts the results fails the test suite. The remaining differences come from the reservoir entrance loss WalFlow includes and Jeppson neglects, and from Jeppson's fitted friction formula at an unstated water temperature; in percent they are largest on the smallest flows. Variants that need the Hazen-Williams formula are not covered, because WalFlow uses Darcy-Weisbach only.

| Benchmark | Network | Largest difference from published values |
| :--- | :--- | :--- |
| Jeppson 7-pipe, Ch. V problem 2 (also AFT Fathom Verification Case 63) | 3 reservoirs, pump, 1 demand | flow 2.4 %¹, friction loss 4.7 %¹, junction head 0.1 % |
| Jeppson 7-pipe, Ch. V problem 3 | 3 reservoirs, pump removed | flow 2.3 %¹, friction loss 3.7 %¹ |
| Jeppson 48-pipe, Ch. VI problem 3 | 2 supplies, 28 demands | flow 0.7 %, friction loss 0.6 %² |

¹ On the smallest pipe flow (0.13 and 0.23 cfs); all other pipes within 0.8 % (flow) and 1.2 % (friction loss). ² Except pipes 36 and 5, published as 0.05 ft and 0.22 ft: they differ by 8 % and 2.2 %, within the rounding of the published values to two decimals.

Single components are checked against handbook worked examples in the test suite as well:

| Check | Source | Largest difference from published values |
| :--- | :--- | :--- |
| Pipe friction, laminar and turbulent oil | Crane TP-410M (1999) Ex. 4-7, 4-8, 4-9, 4-13; Hicks & Chopey, *Handbook of Chemical Engineering Calculations*, 4th ed. (2012), Problems 6.3, 6.4 | 0.9 % |
| Pump NPSHa: suction lift, flooded suction, boiling water, vacuum hotwell | *Cameron Hydraulic Data*, 18th ed., Ex. 1, 2, 3, 5 | 0.04 ft |

The equations and constants of each equipment model are traced to their standard or reference book in [docs/STANDARDS_REGISTER.md](docs/STANDARDS_REGISTER.md), with the edition and clause each one was verified against.

## 🐳 Production Deployment (Docker Compose)

Deploy WalFlow using container images from GitHub Container Registry:

*Example Docker-Compose.yaml:*
```yaml
services:
  walflow-backend:
    image: ghcr.io/swaelchli/walflow-backend:latest
    container_name: walflow-backend
    restart: unless-stopped
    ports:
      - "127.0.0.1:5701:8000"
    volumes:
      - /docker/walflow/data:/app/data
    environment:
      - DATABASE_PATH=/app/data/walflow.db
      - PYTHONUNBUFFERED=1
      - ENVIRONMENT=production
      - WALFLOW_SECRET_KEY=${WALFLOW_SECRET_KEY:?set it in .env}
      - WALFLOW_ADMIN_SETUP_TOKEN=${WALFLOW_ADMIN_SETUP_TOKEN:-}

  walflow-frontend:
    image: ghcr.io/swaelchli/walflow-frontend:latest
    container_name: walflow-frontend
    restart: unless-stopped
    ports:
      - "5702:80"
    depends_on:
      - walflow-backend
```

Create a `.env` file with `WALFLOW_SECRET_KEY` (see below), run `docker compose up -d` and navigate to `http://localhost:5702` in order to access the web UI.

### Environment Variables Configuration

Copy [`.env.example`](./.env.example) to `.env` next to `docker-compose.yml` and set at least **`WALFLOW_SECRET_KEY`**. `docker compose` stops with an error until it is set. All other variables are optional; the compose file passes them to the containers with the defaults shown below.

> **Upgrading from an earlier compose file:** add `WALFLOW_SECRET_KEY` to `.env` before `docker compose pull`. All users are logged out once, because the previously random key is replaced. The backend port 5701 is now published on `127.0.0.1` only; use port 5702 (the frontend) for users.

> **Upgrading to 0.2.1:** the backend no longer runs as root. A data folder owned by root is handed to user `1000`, so set `PUID`/`PGID` if another user must own it. On a volume that refuses `chown` (NFS with `root_squash`, CIFS), make the folder writable for that user first, otherwise the backend stops with an error naming the folder.

**Backend (`walflow-backend`)**

| Variable | Default | What it does |
|---|---|---|
| `WALFLOW_SECRET_KEY` | none, **required** in compose | Key that signs login tokens. Generate with `openssl rand -hex 32`. Changing it logs everybody out. Without it the backend would invent a random key at each start and, with `ENVIRONMENT=production`, refuses to start. |
| `WALFLOW_ADMIN_SETUP_TOKEN` | none | Optional secret that creating the first administrator asks for. Generate with `openssl rand -hex 32`. Left out, whoever opens a new install first can become its administrator, so set it when others can reach the site before you have created the admin. Not used once an administrator exists. |
| `PUID` / `PGID` | owner of the data folder | User and group the backend runs as, which also own the data folder after each start. Left out, the backend takes the folder's current non-root owner; a new or root-owned folder goes to `1000`. |
| `ENVIRONMENT` | `production` in compose | `production` enforces the checks above. |
| `WALFLOW_SECURE_COOKIES` | `true` | Login cookies are sent over HTTPS only. Set to `false` for a plain-HTTP LAN install, otherwise login does not work. |
| `WALFLOW_TRUSTED_PROXY_HOPS` | `1` | Number of reverse proxies that append the client address to `X-Forwarded-For` (the bundled nginx is 1; use `2` when another proxy such as Traefik or Nginx Proxy Manager sits in front of it; `0` ignores the header). The login rate limit uses this address, so a wrong value either lets clients spoof their address or puts all users into one bucket. |
| `WALFLOW_REQUIRE_WS_AUTH` | `false` | `false`: anonymous users may run simulations (collaboration on shared diagrams always needs a login). `true`: the simulation also needs a login. |
| `WALFLOW_ALLOWED_ORIGINS` | none | Extra browser origins, comma-separated (e.g. `https://app.example.com`), allowed to use the API and the simulation WebSocket. Not needed when users open the app on its own address (e.g. `https://flow-calculation.com` or `http://server:5702`); that always works. Only for a frontend served from another domain, or a proxy in front that does not pass the original `Host` header. Full origins only (`scheme://host[:port]`); `*` and URLs with a path are ignored with a warning in the log. |
| `WALFLOW_MAX_NODES` | `500` | Largest diagram (number of components) accepted for simulation. |
| `WALFLOW_MAX_CASES` | `20` | Most operating cases accepted by `/api/simulation/batch`. |
| `WALFLOW_SOLVE_TIMEOUT_S` | `60` | Seconds one simulation request may take before it is stopped with an error. `0` turns the limit off. |
| `WALFLOW_MAX_CONCURRENT_SOLVES` | number of CPUs | Simulations running at the same time; further requests wait. |
| `UVICORN_WS_MAX_SIZE` | `2097152` (2 MiB) | Largest WebSocket message in bytes. |
| `WALFLOW_COLLAB_BROADCAST_INTERVAL_S` | `10` | Shortest gap between "diagram updated" notices that co-editors receive. |
| `WALFLOW_LOCK_LEASE_S`¹ | `180` | Seconds an edit lock lasts after its holder's last heartbeat or save (at least 120). |
| `WALFLOW_LOCK_DISCONNECT_GRACE_S`¹ | `60` | Seconds an edit lock survives a dropped connection before it is released. |
| `WALFLOW_RATE_LIMIT_ENABLED`¹ | `true` | `false` turns off the request rate limits (including the login limit). Leave on in production. |
| `REDIS_URL`¹ | none | Redis server for edit locks and logged-out tokens, instead of memory (see Notes). `WALFLOW_REDIS_URL`, if set, takes its place for the logged-out tokens only. |

¹ Not passed by the compose file; to use it, add it under `environment:` of `walflow-backend`.

**Frontend / nginx (`walflow-frontend`)**

| Variable | Default | What it does |
|---|---|---|
| `NGINX_MAX_BODY_SIZE` | `5m` | Largest request body, for example a cloud save or `/batch`. Larger requests get HTTP 413. |

**Notes**
*   WalFlow runs as a **single backend worker**. Edit locks and the list of logged-out tokens are kept in memory (or in Redis when `REDIS_URL` is set), so do not start more than one worker without Redis.
*   Saving a project diagram while nobody holds its edit lock takes the lock for the saver. A save is refused when someone else changed the diagram since you opened it ("changed elsewhere"); reload to see their version.
*   Disabling a user in the Admin Hub ends their access immediately. The last administrator cannot be demoted, disabled or deleted.

---


## 💻 Quick Start for Local Development

To run backend and frontend dev servers locally:

```bash
# 1. Start Backend (FastAPI)
python -m venv .venv
.\.venv\Scripts\Activate.ps1   # Linux/macOS: source .venv/bin/activate
pip install -r requirements-dev.txt   # runtime plus test dependencies
uvicorn main:app --app-dir backend --reload --reload-dir backend --port 8000

# 2. Start Frontend (Vite + React)
cd frontend
npm install
npm run dev
```

Run the tests before a change is finished (the same gate runs in CI on release tags):

```bash
cd backend && python -m pytest
cd frontend && npm run lint && npm test && npm run build
```

For complete development guidelines, graph parser extensions, and step-by-step equipment integration, see [DEVELOPMENT.md](./DEVELOPMENT.md).

---

## 📚 Documentation & Project Links

* 🛠️ **[Development Guide](./DEVELOPMENT.md)** — Architecture details and instructions for adding new hydraulic equipment.
* 🗺️ **[Project Roadmap](./ROADMAP.md)** — Upcoming features, solver enhancements, and planned overlays.
* 📜 **[Changelog](./CHANGELOG.md)** — Changes in the upcoming release.
* 🗂️ **[Release History](./docs/change_log_history.md)** — Release notes of all published versions.
* 📄 **[License](./LICENSE.txt)** — PolyForm Noncommercial License 1.0.0.
