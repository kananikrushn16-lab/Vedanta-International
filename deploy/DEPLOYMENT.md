# Production Deployment & `/admin` Routing Guide

## Architecture Summary
- **Public Website:** `https://vedantinternational.com` (`/`, `/about.html`, `/product.html`, `/blog.html`, `/contact.html`)
- **Admin Panel:** `https://vedantinternational.com/admin` (Login, Dashboard, Page Editors, Products, Blog, Media, Design, SEO, Settings & Backups)

The Admin Panel frontend is built with Vite `base: '/admin/'` and React Router `basename="/admin"`, so:
- All Admin assets resolve from `/admin/assets/...`.
- All Admin routes (`/admin/pages/home`, `/admin/products`, `/admin/blog`, `/admin/media`, `/admin/design`, `/admin/seo`, `/admin/settings`) work directly and survive page refreshes without `404` errors.
- Unauthenticated requests to any `/admin/*` route redirect immediately to the `/admin` login page.
- Logging out redirects back to `/admin`.
- `/admin` NEVER redirects to `localhost:4000`.

---

## Local Testing URLs
- **Public Website:** `http://localhost:4000/` (`index.html`, `about.html`, `product.html`, `blog.html`, `contact.html`)
- **Admin Panel:** `http://localhost:4000/admin` (and during Vite dev: `http://localhost:5173/admin`)

---

## Production Security Checklist (Required Before Going Live)
1. **Change Local Credentials:** If local test credentials were used during setup, change the admin password immediately in **Admin Panel → Settings, Backups & Security → Change Admin Password** (or initialize a fresh database with a new password) before production deployment.
2. **Environment Variables (`.env`):**
   - `NODE_ENV=production`
   - `COOKIE_SECURE=true` (requires HTTPS)
   - `SESSION_SECRET=<64+ random hex characters>`
   - `PUBLIC_SITE_ORIGIN=https://vedantinternational.com`
   - `FRONTEND_ORIGIN=https://vedantinternational.com`
3. **Reverse Proxy Setup:**
   - Use `deploy/nginx.conf` (for Nginx) or `deploy/apache-vhost.conf` (for Apache) to serve your untouched static website at `/` and proxy `/admin`, `/api/`, `/uploads/`, and `/preview-assets/` to the Node Admin backend on `127.0.0.1:4000`.
   - **Shared Static Hosting Note:** If your hosting provider only supports static HTML files (e.g., cPanel static-only or GitHub Pages without Node/proxy support), the static host cannot run the Node/SQLite backend under `/admin` directly. In that case, either:
     1. Use a reverse proxy / Cloudflare Worker / VPS (Nginx or Apache) in front of the domain to route `/admin`, `/api`, `/uploads`, `/preview-assets` to the Node server, OR
     2. Host the Node server on a VPS/PaaS that handles both `/` (static) and `/admin` (Admin Panel) from the same Express server (`npm start`).
