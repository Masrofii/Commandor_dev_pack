# Commandor Host v1.0.0

Host **many** projects from one panel: static HTML/CSS/JS, Node, Python, or any
language via a custom start command. Web VS Code editor (Monaco), env vars
through the site, run/stop/install/logs/terminal-command, custom domain
forwarding. Pure Node 22 stdlib — **zero npm dependencies**, Docker build can't
fail on install.

## Deploy on Render

1. Push this folder to a GitHub repo.
2. Render → New → Blueprint (uses `render.yaml`) **or** New Web Service →
   Docker, plan Starter, region Frankfurt, add a 5 GB disk mounted at `/data`,
   health check path `/health`.
3. Env vars: `DATA_DIR=/data`, `SERVICE_HOST=<your-service>.onrender.com`
   (used for DNS instructions). Optionally `ADMIN_USERNAME` + `ADMIN_PASSWORD`
   to skip first-run setup.
4. Open the service URL **immediately** and create your admin account
   (first-run setup window: 120 min after boot, `SETUP_WINDOW_MINUTES`).
5. Create projects. Static sites are live instantly at `/s/<slug>/`;
   Node/Python apps: Start them (enable *Auto-start* so they survive restarts).

## How projects work

- **Static** — files served at `/s/<slug>/`, index.html default, optional SPA
  fallback. Env vars named `PUBLIC_*` are exposed to visitors as
  `window.__ENV__` via `<script src="__env.js">`. **All other env vars stay
  secret** — never put secrets in `PUBLIC_*`.
- **Node / Python / Custom** — start command runs in the project folder with
  all env vars injected plus `PORT` (internal) and `HOST=127.0.0.1`. Your app
  **must listen on `$PORT`**. The panel reverse-proxies `/s/<slug>/*` to it.
  Install command (npm/pip/…) runs on demand from Settings/Logs.
- **Editor** — file tree, Monaco (VS Code editor) with tabs, Ctrl+S, preview
  pane, logs drawer, run-a-command box, upload, rename/delete/download.
  Falls back to a textarea if the Monaco CDN is unreachable.
- **Create** — template, upload zip/files (unzipped in browser), or import a
  public https Git repo (depth-1 clone, `.git` removed).
- **Duplicate / delete** projects from Settings.

## Custom domains

1. Project → Settings → Domains → add e.g. `app.example.com`.
2. At your DNS provider create **CNAME** `app.example.com` →
   your `SERVICE_HOST` (shown in the panel). Apex domains: use your provider's
   ALIAS/ANAME or a CNAME-flattening record if available, otherwise use `www`
   + redirect.
3. In **Render dashboard → this service → Settings → Custom Domains** add the
   same domain so Render issues the SSL certificate.
4. Hit **Verify DNS** in the panel. The project then serves at the domain
   root; `www.` also matches, with optional www→apex 301 redirect.

## Env vars (panel itself)

| Var | Default | Meaning |
|---|---|---|
| `PORT` | `10000` | Panel port (Render sets it) |
| `DATA_DIR` | `./data` | db.json + project files. On Render: `/data` (disk) |
| `SERVICE_HOST` | request host | Public hostname for DNS instructions / domain routing |
| `ADMIN_USERNAME` / `ADMIN_PASSWORD` | — | If set, this is the login (wins over setup) |
| `SETUP_WINDOW_MINUTES` | `120` | First-run setup allowed this long after boot |

## Limits (honest)

- **Single instance**: all apps share the one Render service's CPU/RAM
  (Starter ≈ 0.5 CPU / 512 MB). Many small apps OK; heavy apps need a bigger
  plan. Apps are child processes — a panel restart stops them (auto-start
  brings back the ones you marked).
- **WebSockets are not proxied** yet (HTTP only) — realtime apps won't work
  through `/s/<slug>/` or custom domains.
- No per-project resource limits/sandboxing: it's your own server, run code
  you trust. The panel login is the only gate.
- Uploads capped at 25 MB total per request; editor opens text files ≤ 2 MB.
- Data lives on the Render disk — back up `/data` if it matters.

## Local run

```sh
node server.js            # http://localhost:10000
npm test                  # smoke test
```
