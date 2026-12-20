# Production Deployment & Hostinger Node.js Guide (`/admin` Routing)

## Architecture Summary
- **Public Website:** `https://vedantainternational.com` (`/`, `/about.html`, `/product.html`, `/products/...`, `/blog.html`, `/contact.html`)
- **Admin Panel:** `https://vedantainternational.com/admin` (Login, Dashboard, Page Editors, Products, Blog, Media, Design, SEO, Settings & Backups)
- **API & Assets:** `/api/*`, `/uploads/*`, `/preview-assets/*`, `/sitemap.xml`, `/robots.txt`, `/llms.txt`

The Admin Panel frontend is built with Vite `base: '/admin/'` and React Router `basename="/admin"`, so:
- All Admin assets resolve from `/admin/assets/...`.
- All Admin routes (`/admin/pages/home`, `/admin/products`, `/admin/blog`, `/admin/media`, `/admin/design`, `/admin/seo`, `/admin/settings`, `/admin/admin-settings`) work directly and survive page refreshes without `404` errors.
- Unauthenticated requests to any `/admin/*` route redirect immediately to the `/admin` login page.
- Logging out redirects back to `/admin`.
- `/admin` NEVER redirects to `localhost:4000`.
- Both `kananikrushn16@gmail.com` and `info@vedantainternational.com` (as well as the Login ID `Vedanta International`) work independently for admin sign-in with the same password when configured via `ADMIN_LOGIN_EMAIL_1` and `ADMIN_LOGIN_EMAIL_2` (legacy comma-separated `ADMIN_INITIAL_EMAIL` is also still supported).

---

## Hostinger Node.js Hosting Deployment Checklist

### 1. Prerequisites
- **Node.js Version:** Select **Node.js 24 LTS** (minimum `>=22.5.0` required for built-in `node:sqlite`).
- **Repository:** `https://github.com/kananikrushn16-lab/Vedanta-International.git` (branch `main`).
- **Root Directory:** `.` (project root containing `package.json`, `backend/`, `frontend/`, `reference-site/`, `integration/`, `deploy/`).

### 2. Build & Start Commands in Hostinger
- **Package Manager:** Select **`npm`** (do **not** use `bun`).
- **Install:** Hostinger runs `npm install` / `npm ci` at the root, which automatically triggers `postinstall`:
  - `cd backend && npm ci` (uses `backend/package-lock.json`)
  - `cd frontend && npm ci --include=dev` (uses `frontend/package-lock.json` and ensures `typescript` and `vite` are installed even when `NODE_ENV=production`)
- **Build Command:**
  ```bash
  npm run build
  ```
  *(Runs `cd frontend && npm run build` → `tsc && vite build` to generate `frontend/dist/`. If Hostinger runs with `--ignore-scripts`, use `npm run hostinger:build` instead to run `install:all` + `build`.)*
- **Start Command:**
  ```bash
  npm start
  ```
  *(Runs `node backend/src/server.js`, which initializes/seeds SQLite, bootstraps the initial admin account from env vars if no admin exists yet, serves the public website at `/`, and serves the built Admin Panel at `/admin`.)*

### 3. Required Environment Variables (Enter in Hostinger hPanel)
| Variable | Value |
| --- | --- |
| `PORT` | `4000` *(or keep Hostinger's assigned port)* |
| `NODE_ENV` | `production` |
| `DB_PATH` | `./backend/data/vedanta_admin.sqlite` |
| `SESSION_SECRET` | Generate locally with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `FRONTEND_ORIGIN` | `https://vedantainternational.com` |
| `PUBLIC_SITE_ORIGIN` | `https://vedantainternational.com` |
| `REFERENCE_SITE_DIR` | `./reference-site` |
| `UPLOADS_DIR` | `./backend/uploads` |
| `BACKUPS_DIR` | `./backend/backups` |
| `INTEGRATION_BUNDLE_DIR` | `./integration/published-bundle` |
| `COOKIE_SECURE` | `true` |
| `ADMIN_INITIAL_NAME` | `Vedanta International` |
| `ADMIN_LOGIN_EMAIL_1` | `kananikrushn16@gmail.com` |
| `ADMIN_LOGIN_EMAIL_2` | `info@vedantainternational.com` |
| `ADMIN_INITIAL_PASSWORD` | *Enter your strong password directly in Hostinger (min 10 chars, upper, lower, digit, symbol)* |

> **Important (Domain Spelling):** Verify your live domain in Hostinger hPanel matches `https://vedantainternational.com` (with the `a` in `vedanta`). If your Hostinger domain omits the `a`, update `FRONTEND_ORIGIN` and `PUBLIC_SITE_ORIGIN` to match exactly.

> **Important (Persistent Storage):** Ensure `./backend/data`, `./backend/uploads`, `./backend/backups`, and `./integration/published-bundle` persist across redeploys on your Hostinger plan (standard Hostinger VPS / persistent Node.js deployments keep these directories; avoid wiping them on deploy).

### 4. Local Testing URLs
- **Public Website:** `http://localhost:4000/`
- **Admin Panel:** `http://localhost:4000/admin` (Vite dev mode: `http://localhost:5173/admin`)

### 5. Reverse Proxy Setup (VPS Only — Optional)
If deploying on a Hostinger VPS behind Nginx or Apache instead of direct Node.js hosting:
- Use `deploy/nginx.conf` (Nginx) or `deploy/apache-vhost.conf` (Apache) to serve/proxy `/`, `/admin`, `/api/`, `/uploads/`, and `/preview-assets/` to `127.0.0.1:4000`.
- `app.set('trust proxy', 1)` is enabled in `backend/src/server.js` so HTTPS cookies (`COOKIE_SECURE=true`), rate limiting, and client IPs work accurately behind Hostinger's proxy.

### 6. Post-Deployment Verification
1. Visit `https://vedantainternational.com/api/health` → expect `{"ok":true,"service":"Vedanta International Admin API"}`.
2. Visit `https://vedantainternational.com/` → public homepage loads with all images and styles.
3. Visit `https://vedantainternational.com/admin` → login screen loads (no 404 on refresh of `/admin/pages/home`).
4. Sign in with `info@vedantainternational.com` and test `kananikrushn16@gmail.com` and `Vedanta International`.
5. Test uploading an image in Media Library, creating a manual backup in **Settings, Backups & Security**, and confirming **Admin Settings** shows both primary and secondary emails.
