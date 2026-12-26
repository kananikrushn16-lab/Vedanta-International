export function ensureIncotermsBlogPost(db) {
  const slug = 'fob-cif-cfr-exw-incoterms-guide';
  const existing = db.prepare('SELECT id FROM blogs WHERE slug = ?').get(slug);
  if (existing) return false;

  const now = new Date().toISOString();
  const id = 'blog-007';
  const title = "FOB, CIF, CFR and EXW Explained: A Buyer's Guide to Export Incoterms";
  const image = 'assets/images/blog/sea-freight-vs-air-freight.jpg';
  const shortDesc = 'Understand buyer and seller responsibilities, cost allocation, freight insurance, and risk transfer under EXW, FOB, CFR, and CIF Incoterms for agricultural imports from India.';
  const content = `
<p>When importing bulk agricultural commodities such as Indian spices, Basmati rice, non-Basmati rice, or pulses, choosing the right International Commercial Term (Incoterm) helps both buyer and exporter agree clearly on freight costs, insurance responsibility, export customs clearance, and risk transfer points.</p>
<p>Below is a practical overview of the four terms most commonly requested in B2B agricultural export quotations: <strong>EXW</strong>, <strong>FOB</strong>, <strong>CFR</strong>, and <strong>CIF</strong>.</p>

<h2>Quick Comparison: EXW vs. FOB vs. CFR vs. CIF</h2>
<div style="overflow-x:auto;margin:20px 0;">
<table style="width:100%;border-collapse:collapse;font-size:14px;">
  <thead>
    <tr style="background:#0B3765;color:#FFFFFF;">
      <th style="padding:10px;border:1px solid #CFE7F5;text-align:left;">Responsibility</th>
      <th style="padding:10px;border:1px solid #CFE7F5;text-align:left;">EXW</th>
      <th style="padding:10px;border:1px solid #CFE7F5;text-align:left;">FOB</th>
      <th style="padding:10px;border:1px solid #CFE7F5;text-align:left;">CFR</th>
      <th style="padding:10px;border:1px solid #CFE7F5;text-align:left;">CIF</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td style="padding:10px;border:1px solid #E2E8F0;font-weight:600;">Export Packing &amp; Loading at Origin</td>
      <td style="padding:10px;border:1px solid #E2E8F0;">Buyer</td>
      <td style="padding:10px;border:1px solid #E2E8F0;">Seller</td>
      <td style="padding:10px;border:1px solid #E2E8F0;">Seller</td>
      <td style="padding:10px;border:1px solid #E2E8F0;">Seller</td>
    </tr>
    <tr style="background:#F8FAFC;">
      <td style="padding:10px;border:1px solid #E2E8F0;font-weight:600;">Indian Export Customs Clearance</td>
      <td style="padding:10px;border:1px solid #E2E8F0;">Buyer</td>
      <td style="padding:10px;border:1px solid #E2E8F0;">Seller</td>
      <td style="padding:10px;border:1px solid #E2E8F0;">Seller</td>
      <td style="padding:10px;border:1px solid #E2E8F0;">Seller</td>
    </tr>
    <tr>
      <td style="padding:10px;border:1px solid #E2E8F0;font-weight:600;">Ocean Freight to Destination Port</td>
      <td style="padding:10px;border:1px solid #E2E8F0;">Buyer</td>
      <td style="padding:10px;border:1px solid #E2E8F0;">Buyer</td>
      <td style="padding:10px;border:1px solid #E2E8F0;">Seller</td>
      <td style="padding:10px;border:1px solid #E2E8F0;">Seller</td>
    </tr>
    <tr style="background:#F8FAFC;">
      <td style="padding:10px;border:1px solid #E2E8F0;font-weight:600;">Marine Cargo Insurance</td>
      <td style="padding:10px;border:1px solid #E2E8F0;">Buyer</td>
      <td style="padding:10px;border:1px solid #E2E8F0;">Buyer</td>
      <td style="padding:10px;border:1px solid #E2E8F0;">Buyer</td>
      <td style="padding:10px;border:1px solid #E2E8F0;">Seller (minimum cover)</td>
    </tr>
    <tr>
      <td style="padding:10px;border:1px solid #E2E8F0;font-weight:600;">Import Customs &amp; Destination Charges</td>
      <td style="padding:10px;border:1px solid #E2E8F0;">Buyer</td>
      <td style="padding:10px;border:1px solid #E2E8F0;">Buyer</td>
      <td style="padding:10px;border:1px solid #E2E8F0;">Buyer</td>
      <td style="padding:10px;border:1px solid #E2E8F0;">Buyer</td>
    </tr>
  </tbody>
</table>
</div>

<h2>1. EXW (Ex Works)</h2>
<p>Under EXW, the seller makes the packed goods available at the named warehouse or facility in India. The buyer arranges pickup, inland transport, export customs clearance, ocean freight, insurance, and destination import clearance. EXW is typically preferred only by importers who already manage local logistics agents inside India.</p>

<h2>2. FOB (Free On Board)</h2>
<p>Under FOB (used exclusively for sea and inland waterway transport), the exporter handles inland haulage, export customs documentation, and loading the container onto the nominated vessel at the Indian port of shipment (such as Mundra, Kandla, or Nhava Sheva/JNPT). Risk transfers once the cargo is on board the vessel. Importers with contracted shipping line rates frequently choose FOB to retain control over ocean freight selection.</p>

<h2>3. CFR (Cost and Freight)</h2>
<p>Under CFR, the seller arranges and pays for ocean freight up to the agreed destination port (for example, Port Klang in Malaysia, Laem Chabang/Bangkok in Thailand, Ho Chi Minh City in Vietnam, or Tanjung Priok in Indonesia). However, risk still transfers to the buyer once the cargo is loaded onto the vessel at the Indian origin port, so the buyer arranges marine cargo insurance independently.</p>

<h2>4. CIF (Cost, Insurance and Freight)</h2>
<p>Under CIF, the seller covers cost, ocean freight, and minimum marine cargo insurance (Institute Cargo Clauses C by default, unless higher cover is agreed in the contract) to the named destination port. Risk still passes to the buyer when cargo is placed on board the vessel in India. Many first-time importers prefer CIF quotes to compare landed port-to-port cost easily.</p>

<h2>Essential Export Documentation Checklist</h2>
<p>Regardless of whether your purchase order uses FOB, CFR, or CIF, typical Indian agricultural export shipments require clear coordination on standard trade documents such as:</p>
<ul>
  <li>Commercial Invoice and Packing List</li>
  <li>Bill of Lading (B/L)</li>
  <li>Certificate of Origin (where applicable under bilateral trade rules)</li>
  <li>Phytosanitary Certificate or destination-specific inspection reports (as required by the importing country)</li>
</ul>

<h2>Requesting an Accurate Export Quotation</h2>
<p>When requesting a quote from <a href="/contact.html">Vedanta International</a>, include your required commodity from our <a href="/product.html">export catalog</a>, target packaging weight, approximate container tonnage, preferred Incoterm (EXW, FOB, CFR, or CIF), and destination port so our trade desk can provide a clear commercial offer.</p>
`.trim();

  const data = {
    id,
    slug,
    title,
    category: 'Logistics & Shipping',
    author: 'Vedanta International Trade Desk',
    date: now.slice(0, 10),
    readTime: '5 min read',
    image,
    imageAlt: 'Container shipping and international agricultural export Incoterms guide — Vedanta International',
    shortDesc,
    content,
    status: 'published',
    seo: {
      seoTitle: 'FOB, CIF, CFR & EXW Incoterms Guide | Vedanta International',
      metaDescription: 'Learn buyer and seller duties, freight insurance & risk transfer under EXW, FOB, CFR, and CIF Incoterms for agricultural imports from India.',
      urlSlug: `blog/${slug}.html`,
      focusKeyword: 'FOB CIF CFR EXW Incoterms Guide',
      additionalKeywords: 'export Incoterms India, agricultural import shipping terms, FOB vs CIF spices rice',
      imageAlt: 'Container shipping and international agricultural export Incoterms guide — Vedanta International',
      canonicalUrl: `https://vedantainternational.com/blog/${slug}.html`,
      robotsIndex: 'index',
      robotsFollow: 'follow',
      ogTitle: title,
      ogDescription: shortDesc,
      ogImage: image,
      articleSchemaEnabled: true,
    },
  };

  const jsonStr = JSON.stringify(data);
  db.prepare(`
    INSERT OR IGNORE INTO blogs (
      id, slug, category, status, scheduled_at, draft_data, published_data, has_unpublished_changes, created_at, updated_at, published_at
    ) VALUES (?, ?, 'Logistics & Shipping', 'published', NULL, ?, ?, 0, ?, ?, ?)
  `).run(id, slug, jsonStr, jsonStr, now, now, now);

  return true;
}
