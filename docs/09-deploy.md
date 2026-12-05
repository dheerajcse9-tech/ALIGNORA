# 09 — Deploy guide (Render + Vercel)

Goal: a public link a judge can open in incognito, with no sign-in.
Backend (FastAPI) → **Render** (long-running server). Frontend (React) → **Vercel**. Total time ≈ 15 minutes.

## 0. Which branch?
Render and Vercel deploy one branch. `main` = production (docs/00-project-plan.md §6): merge the dev branch into
`main` with a pull request first, then deploy `main`.

## 0b. Database on Neon (accounts and saved projects, FR-16)
1. Go to https://neon.tech → sign in with GitHub → **New project** (region: Singapore, the closest to India).
2. Copy the **connection string** (`postgresql://...`). It is a password: paste it only into Render.
3. The app creates its tables by itself on first start.

## 1. Backend on Render
1. Go to https://render.com → **Sign in with GitHub**.
2. **New → Blueprint** → pick the `ALIGNORA` repo → branch `main`. Render reads `render.yaml`.
3. It asks for two values:
   - `ADAPTION_API_KEY` = your Adaption key (paste it here only, never in chat or code).
   - `ALLOWED_ORIGINS` = leave `http://localhost:5173` for now; you will update it in step 3.
   - `DATABASE_URL` = the Neon connection string from step 0b.
4. **Apply**. Wait for "Live" (3–5 min). Copy the URL, e.g. `https://alignora-api.onrender.com`.
5. Check: open `https://alignora-api.onrender.com/api/health` → `{"status":"ok",...}`.

## 2. Frontend on Vercel
1. Go to https://vercel.com → **Sign in with GitHub** → **Add New → Project** → import `ALIGNORA`.
2. **Root Directory:** `frontend`. Framework: Vite (auto-detected). Build: `npm run build`, Output: `dist`.
3. **Environment Variables:** `VITE_API_URL` = `/` (a single slash: the page calls `/api` on its own address).
4. **Before deploying**, edit `frontend/vercel.json` so Vercel forwards `/api` to Render (put this rewrite FIRST):
   `{ "source": "/api/:path*", "destination": "https://<your-render-url>/api/:path*" }`.
   Why: judges use incognito, which blocks cross-site cookies. With the rewrite the login cookie belongs to the
   Vercel address itself, so login works everywhere.
5. **Deploy**. Copy the URL, e.g. `https://alignora.vercel.app`.

## 3. Connect them (CORS)
1. Render → `alignora-api` → **Environment** → set `ALLOWED_ORIGINS` = your Vercel URL
   (e.g. `https://alignora.vercel.app`). Save → it redeploys.
2. CORS = the browser only lets a page call an API that lists the page's address. That is why this step exists.

## 4. Keep the server awake (recommended for judging)
Render's free server sleeps after 15 minutes without traffic; the first request then takes ~1 minute.
The app shows a "waking up" message, but it is better if it never sleeps:
1. Create a free account at https://uptimerobot.com.
2. **New monitor** → HTTP(s) → URL `https://<your-render-url>/api/health` → every **5 minutes**.

## 5. Check like a judge (every time you deploy)
- [ ] Incognito window → Vercel URL → click a sample → **Review request** → result in ~10 s
- [ ] Paste your own message → review → edit a field → **Copy brief** → paste into Notes
- [ ] Phone: open the link, try one sample
- [ ] Incognito: **Create account** → review → it appears in **My work** → refresh → still there → **Log out**
- [ ] GitHub repo link opens in incognito (repo is public)
