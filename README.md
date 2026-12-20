# Vedanta International — Complete Admin Panel

A standalone, secure, full-stack Admin Panel, Backend API, SQLite Database, and Integration Layer built to manage the **Vedanta International** website without modifying a single file of the original website archive (`Vedanta International.rar`).

---

## Project Structure

```text
Admin 1/
├── .env.example                 # Environment variable template (copy to .env)
├── package.json                 # Workspace scripts (setup-admin, seed, dev, build, start)
├── backend/                     # Node.js + Express + node:sqlite API & security layer
│   ├── src/
│   │   ├── server.js
│   │   ├── config.js
│   │   ├── db/                  # SQLite schema, seeder, and admin setup script
│   │   ├── middleware/          # Auth, CSRF, rate limiter, secure magic-byte upload
│   │   ├── routes/              # Auth, Dashboard, Pages, Products, Blogs, Media, Design, SEO, Settings, Backups, Preview
│   │   └── utils/               # scrypt hashing, image dimensions, preview renderer, backup & bundle exporter
├── frontend/                    # React + TypeScript + Vite + Tailwind CSS Admin UI
├── reference-site/              # Read-only reference mirror for live preview, visual editor & asset indexing
└── integration/                 # Separate non-invasive website integration layer
    ├── INTEGRATION.md
    ├── vedanta-cms-bridge.js
    └── export-static-bundle.js
```

---

## 1. Installation Instructions

Prerequisites: **Node.js 22+ (tested on Node v24.22.0)** and **npm 10+**.

1. **Install dependencies:**
   ```bash
   npm run install:all
   ```
2. **Configure environment variables:**
   Copy `.env.example` to `.env` in the root folder and set a strong `SESSION_SECRET` (64+ random characters):
   ```bash
   copy .env.example .env
   ```
   > **Security Note:** Never store real credentials in `.env.example` or frontend code. Configure secrets only in `.env`.
3. **Seed the database from the existing website snapshot:**
   ```bash
   npm run seed
   ```
   This imports the exact **5 pages** (`Home`, `About Us`, `Products`, `Blog`, `Contact Us`), **39 products**, **6 blog articles**, **266 media assets** (with exact pixel dimensions), and existing header/footer/SEO metadata.

---

## 2. Admin Login Setup Instructions

You can set up your administrator account in either of two secure ways:

- **Option 1 (UI First-Time Setup):**
  Start the backend & frontend, open the Admin Panel in your browser, and complete the **First-Time Admin Setup** screen (enforces strong password rules: ≥10 chars, uppercase, lowercase, number, special symbol).
- **Option 2 (CLI / `.env` Bootstrap):**
  Set `ADMIN_INITIAL_EMAIL` and `ADMIN_INITIAL_PASSWORD` in `.env`, then run:
  ```bash
  npm run setup-admin
  ```

---

## 3. Running the Admin Panel

### Development Mode (Two Terminals)
- Terminal 1 (Backend API on port `4000`):
  ```bash
  npm run dev:backend
  ```
- Terminal 2 (Frontend Vite UI on port `5173`):
  ```bash
  npm run dev:frontend
  ```
  Open `http://localhost:5173` in your browser.

### Production Mode (Single Server)
1. Build the React frontend:
   ```bash
   npm run build
   ```
2. Start the server (serves both API and built UI on port `4000`):
   ```bash
   npm start
   ```

---

## 4. Backup & Restore Instructions

- **Automatic Backups:** Created automatically before every Page Publish, Design Publish, or Backup Restore.
- **Manual Backups:** Go to **Settings, Backups & Security → Backups & Restore**, enter a label, and click **Create Manual Backup**.
- **Download Backup:** Click **Download** next to any backup to save a complete portable `.json` archive.
- **Restore Backup:** Click **Restore** on a stored backup (or **Upload & Restore Backup JSON**) and confirm. A pre-restore safety backup is always generated before overwriting database state.
- **Version History:** Go to **Version History** (or the Version History tab inside any Page Editor) to preview previous snapshots and restore individual pages, products, blogs, design, or SEO settings into Draft mode.

---

## 5. Key Features Implemented

- **Strict 5-Page Architecture:** Manages only Home Page, About Us, Products, Blog, and Contact Us.
- **All-in-One Page Editors:** Edit sections in website order (Edit, Hide/Show, Duplicate, Delete, Move Up/Down, Add New Section, Section Preview, Save Draft, Reset to Saved, Publish).
- **Complete Section Editor:** Context-aware tabs for Content, Design, Layout, Images (with current pixel dimensions e.g. `1920 × 1080 px` + interactive Cropper), and Responsive overrides (Desktop / Tablet / Mobile).
- **Live Visual Website Editor:** Click headings, text, buttons, images, backgrounds, or sections directly inside the live website preview to edit in a synchronized side panel.
- **Products & Blog Management:** Manage all 39 existing commodities and 6 trade articles, categories, rich-text editing, scheduled blog publishing, and per-item SEO.
- **Two-Level SEO + Global Diagnostics:** Per-page/product/blog SEO with Google Search Preview + Global SEO (GA4, GSC, XML Sitemap generator, Robots.txt editor, JSON-LD Schemas, 301 Redirects, Broken Link Checker, Mobile & Speed Checks).
- **Centralized Media Library:** Displays pixel dimensions, file size, format, alt/title/description editing, and **Where Used** dependency checking before deletion.
- **Security:** `scrypt` salted password hashing, `timingSafeEqual` verification, HTTP-only `SameSite=Strict` signed sessions, CSRF tokens, login rate limiting, magic-byte file upload validation, HTML sanitization, and full Admin Activity Logs.
