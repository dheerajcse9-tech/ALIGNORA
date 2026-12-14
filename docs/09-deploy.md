# 09 — Deploy guide (Render + Vercel)

Goal: a public link a judge can open in incognito, with no sign-in.
Backend (FastAPI) → **Render** (long-running server). Frontend (React) → **Vercel**. Total time ≈ 15 minutes.

## 0. Which branch?
Render and Vercel deploy one branch. The GitHub repo has **no `main` branch yet**: its default (and only) branch is
`claude/awesome-albattani-1ecwe3`. For Round 2, deploy that branch (both services auto-redeploy on every push).
Creating `main` and deploying it is a later clean-up, done only with the owner's OK.

## 0b. Database on Neon (accounts and saved projects, FR-16)
1. Go to https://neon.tech → sign in with GitHub → **New project** (region: Singapore, the closest to India).
2. Copy the **connection string** (`postgresql://...`). It is a password: paste it only into Render.
3. The app creates its tables by itself on first start.

## 1. Backend on Render
1. Go to https://render.com → **Sign in with GitHub**.
2. **New → Blueprint** → pick the `ALIGNORA` repo → branch `claude/awesome-albattani-1ecwe3`. Render reads `render.yaml`.
   (Python version comes from `backend/.python-version` = 3.13. If the build fails on the Python version, add the
   environment variable `PYTHON_VERSION` with the newest 3.13.x listed in Render's docs.)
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

## 4b. Safety checks after the first deploy (tested locally on 5 Dec; repeat once online)
- **No caching of answers.** Newer Vercel projects can cache answers from an external rewrite. Our server sends
  `Cache-Control: no-store` and `Vary: Cookie` on every `/api` answer (tested), so no copy may be kept. Check:
  open `https://<your-vercel-url>/api/auth/me` twice; the response headers must show `cache-control: no-store`,
  and `x-vercel-cache` must never be `HIT`.
- **Real Postgres.** The 44 browser checks (accounts + client form) passed on a local Postgres 16 with the same
  code; tables are created on first start. Neon's `postgresql://…?sslmode=require&channel_binding=require` address works.
- **Visitor addresses.** The per-visitor limits read `x-forwarded-for`. If Vercel ever sent its own address
  instead, all visitors would share one limit. The review limit (12 a minute) is above the AI's own capacity
  (about 8 reviews a minute), so judges would not notice; login is 10 tries a minute.

## 4c. Google sign-in (FR-35, Round 3)
1. https://console.cloud.google.com → create a project “ALIGNORA”.
2. **APIs & Services → OAuth consent screen** (Google Auth Platform → Branding / Audience): External, app name ALIGNORA,
   support email = yours. Scopes: only `openid`, `email`, `profile`. **Audience → Publish app** (“In production”):
   these basic scopes need no Google review; while it is “Testing”, only listed test users can sign in.
3. **Clients → Create client → Web application**. Authorised redirect URIs:
   `https://<your-vercel-url>/api/auth/google/callback` and `http://localhost:5173/api/auth/google/callback`.
4. Render → `alignora-api` → **Environment**: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` (paste here only, never in
   chat or git) and `PUBLIC_URL` = `https://<your-vercel-url>`. Save → it redeploys.
5. Check: `https://<your-vercel-url>/api/auth/providers` → `{"google":true}`; then incognito → Log in →
   **Continue with Google** → you land in My work. The redirect goes through Vercel, so the cookie is first-party.
Without the two keys the button is simply hidden and email sign-in works as before.

## 4d. Real emails with Resend (FR-24, Round 3)
1. https://resend.com → sign up → **Domains → Add domain** → your domain (the one you will connect to Vercel).
2. Add the DNS records Resend shows (SPF/DKIM `TXT`, and the `MX` it asks for) at your domain's DNS provider; wait
   until Resend says **Verified**.
3. **API Keys → Create** (permission: sending access). Copy it once.
4. Render → `alignora-api` → **Environment**: `RESEND_API_KEY` = the key (here only, never in chat or git),
   `EMAIL_FROM` = `ALIGNORA <hello@your-domain>`, and `PUBLIC_URL` = your site's address (links in emails use it).
5. Check: `https://<your-site>/api/auth/providers` → `"email": true`; incognito → create an account → the confirmation
   email arrives → its link says “confirmed”; Log in → **Forgot password?** → the reset email arrives.
Without the two settings every feature works as before: invites stay links and “Forgot password” says email isn't
available.

## 4e. Payments in Razorpay test mode (FR-43, Round 3)
1. https://dashboard.razorpay.com → sign up → stay in **Test Mode** (the switch at the top).
2. **Account & Settings → API Keys → Generate Test Key**. You get a Key Id (`rzp_test_…`) and a Key Secret.
3. Render → `alignora-api` → **Environment**: `RAZORPAY_KEY_ID` = the `rzp_test_…` id, `RAZORPAY_KEY_SECRET` = the
   secret (here only, never in chat or git). Save → it redeploys.
4. Check: `https://<your-site>/api/billing` → `"available": true`; incognito → create an account → **Pricing** →
   **Buy Pro** → in Razorpay's window pay with UPI `success@razorpay` → “Payment verified. Pro is on.” → add a business
   name and logo → a project's Documents tab shows them.
A live key (`rzp_live_…`) is refused on purpose: the page says payments are switched off, and every feature still
works on Free. Without the keys the same happens.

## 4f. Own domain: alignora.cv (done 14 Dec)
The domain was registered at the .cv registry (ola.cv); its DNS is edited there (Domains → ⋮ → DNS records).
1. **Vercel** → project → Settings → Domains → add `alignora.cv`. Vercel made `www.alignora.cv` the main address
   (`alignora.cv` answers with a 308 redirect to it); the `alignora-frontend.vercel.app` address keeps working.
2. **DNS at ola.cv** (values copied from Vercel's Domains page; yours may differ):
   | Type | Name | Content |
   |---|---|---|
   | A | `alignora.cv` | `216.198.79.1` |
   | CNAME | `www.alignora.cv` | `<id>.vercel-dns-017.com` (the project's own value) |
   Vercel then shows “Generating SSL Certificate” and, a few minutes later, a blue ✓ (HTTPS on).
3. **Render** → `alignora-api` → Environment: `PUBLIC_URL` = `https://www.alignora.cv`;
   `ALLOWED_ORIGINS` = `https://www.alignora.cv,https://alignora.cv,https://alignora-frontend.vercel.app`.
   `PUBLIC_URL` must be the address people sign in on: Google's state cookie is set there.
4. **Google** → Clients → Web client → Authorised redirect URIs: add
   `https://www.alignora.cv/api/auth/google/callback`; Branding → Authorised domains: add `alignora.cv`.
5. **Resend** (step 4d) → Add domain `alignora.cv` → copy its records into the ola.cv DNS window: MX `send.alignora.cv`
   (priority 10), TXT `send.alignora.cv` (SPF), TXT `resend._domainkey.alignora.cv` (DKIM). They don't touch the
   Vercel records. After “Verified”: an API key with sending access → Render `RESEND_API_KEY`, and
   `EMAIL_FROM` = `ALIGNORA <hello@alignora.cv>`.
6. Check in incognito: `https://www.alignora.cv/api/auth/providers` → `"google": true, "email": true`; a sample review;
   Continue with Google; create an account → the confirmation email arrives; Forgot password → the reset email arrives.

## 5. Check like a judge (every time you deploy)
- [ ] Incognito window → Vercel URL → click a sample → **Review request** → result in ~10 s
- [ ] Paste your own message → review → edit a field → **Copy brief** → paste into Notes
- [ ] Phone: open the link, try one sample
- [ ] Incognito: **Create account** → review → it appears in **My work** → refresh → still there → **Log out**
- [ ] Incognito: **Continue with Google** → My work; sign-up with `name@gmial.com` shows “Did you mean …@gmail.com?”
- [ ] GitHub repo link opens in incognito (repo is public)
