# Website Integration Guide — Vedanta International Admin Panel

## Strict Website Preservation Guarantee

The original website archive (`Vedanta International.rar`) is **100% untouched**. The Admin Panel does **not** edit, delete, or overwrite files inside the original website archive.

Because the original website is a static HTML/CSS/JS site (`index.html`, `about.html`, `product.html`, `blog.html`, `contact.html`), dynamic content managed in the Admin Panel is connected through a **separate integration layer** located in `integration/`.

---

## Integration Architecture

Whenever you click **Publish** inside the Admin Panel:
1. An automatic safety backup is created in `backend/backups/`.
2. Your draft changes are committed to the `published_*` columns in SQLite (`backend/data/vedanta_admin.sqlite`).
3. The backend automatically exports the latest published state to `integration/published-bundle/`:
   - `cms-state.json` (all 5 pages, sections, products, blogs, design tokens, header, footer, SEO, redirects)
   - `sitemap.xml` (auto-generated XML sitemap)
   - `robots.txt`

---

## Two Ways to Connect to Your Live Deployment

### Option A — Exported Static Deployment Bundle (Recommended for Static Hosting)
Run:
```bash
npm run export-bundle
```
This generates ready-to-deploy HTML files (`index.html`, `about.html`, `product.html`, `blog.html`, `contact.html`), `sitemap.xml`, `robots.txt`, and `cms-state.json` inside `integration/published-bundle/` using your published database state. Copy your static `assets/`, `css/`, `js/`, `blog/`, and any `backend/uploads/` into your hosting root alongside these generated files—leaving your original ZIP completely intact.

### Option B — Runtime Bridge (`vedanta-cms-bridge.js`)
For a separate deployed copy of the static site that stays synced with the Admin Backend API:
1. Copy `integration/vedanta-cms-bridge.js` to your deployed web folder (not the original ZIP).
2. Add one script tag before `</body>` on your deployed copy:
   ```html
   <script>window.VEDANTA_CMS_ENDPOINT = 'https://your-admin-domain.com/api/preview/public-bundle';</script>
   <script src="vedanta-cms-bridge.js"></script>
   ```
3. Ensure `FRONTEND_ORIGIN` / CORS allows your public domain to read `/api/preview/public-bundle` (read-only public endpoint containing only published, non-sensitive content).
