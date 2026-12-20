import fs from 'node:fs';
import path from 'node:path';
import { config } from '../backend/src/config.js';
import { getDb } from '../backend/src/db/database.js';
import { renderWebsitePage } from '../backend/src/utils/previewRenderer.js';
import { exportPublishedIntegrationBundle } from '../backend/src/utils/bundleExporter.js';

const db = getDb();
const outDir = config.integrationBundleDir;
fs.mkdirSync(outDir, { recursive: true });

// 1. Export cms-state.json, sitemap.xml, robots.txt
const bundle = exportPublishedIntegrationBundle(db);

// 2. Render the 5 published HTML pages into integration/published-bundle/
// Note: assetPrefix is './' so deployed static bundles reference assets/ and css/ natively
const pages = db.prepare('SELECT slug, file_name FROM pages ORDER BY sort_order ASC').all();
for (const p of pages) {
  const html = renderWebsitePage(db, {
    pageSlug: p.slug,
    mode: 'published',
    visual: false,
    assetPrefix: '',
  });
  fs.writeFileSync(path.join(outDir, p.file_name), html, 'utf8');
}

console.log(`Exported published static bundle (${pages.length} pages, ${bundle.products.length} products, ${bundle.blogs.length} blogs) to: ${outDir}`);
