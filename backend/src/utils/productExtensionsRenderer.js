import { escapeHtml, resolveCatalogAssetUrl, getPublishedCategoriesWithCounts, compareProductsInCategory } from './catalogRenderer.js';

export const PRODUCT_EXTENSION_COUNTRY_LIST = [
  'Afghanistan', 'Albania', 'Algeria', 'Andorra', 'Angola', 'Antigua and Barbuda', 'Argentina',
  'Armenia', 'Australia', 'Austria', 'Azerbaijan', 'Bahamas', 'Bahrain', 'Bangladesh', 'Barbados',
  'Belarus', 'Belgium', 'Belize', 'Benin', 'Bhutan', 'Bolivia', 'Bosnia and Herzegovina', 'Botswana',
  'Brazil', 'Brunei', 'Bulgaria', 'Burkina Faso', 'Burundi', 'Cambodia', 'Cameroon', 'Canada',
  'Cape Verde', 'Central African Republic', 'Chad', 'Chile', 'China', 'Colombia', 'Comoros',
  'Congo', 'Costa Rica', 'Croatia', 'Cuba', 'Cyprus', 'Czech Republic', 'Denmark', 'Djibouti',
  'Dominica', 'Dominican Republic', 'Ecuador', 'Egypt', 'El Salvador', 'Equatorial Guinea',
  'Eritrea', 'Estonia', 'Eswatini', 'Ethiopia', 'Fiji', 'Finland', 'France', 'Gabon', 'Gambia',
  'Georgia', 'Germany', 'Ghana', 'Greece', 'Grenada', 'Guatemala', 'Guinea', 'Guinea-Bissau',
  'Guyana', 'Haiti', 'Honduras', 'Hong Kong', 'Hungary', 'Iceland', 'India', 'Indonesia', 'Iran',
  'Iraq', 'Ireland', 'Israel', 'Italy', 'Ivory Coast', 'Jamaica', 'Japan', 'Jordan', 'Kazakhstan',
  'Kenya', 'Kiribati', 'Kuwait', 'Kyrgyzstan', 'Laos', 'Latvia', 'Lebanon', 'Lesotho', 'Liberia',
  'Libya', 'Liechtenstein', 'Lithuania', 'Luxembourg', 'Madagascar', 'Malawi', 'Malaysia',
  'Maldives', 'Mali', 'Malta', 'Mauritania', 'Mauritius', 'Mexico', 'Moldova', 'Monaco', 'Mongolia',
  'Montenegro', 'Morocco', 'Mozambique', 'Myanmar', 'Namibia', 'Nauru', 'Nepal', 'Netherlands',
  'New Zealand', 'Nicaragua', 'Niger', 'Nigeria', 'North Macedonia', 'Norway', 'Oman', 'Pakistan',
  'Palau', 'Panama', 'Papua New Guinea', 'Paraguay', 'Peru', 'Philippines', 'Poland', 'Portugal',
  'Qatar', 'Romania', 'Russia', 'Rwanda', 'Saint Kitts and Nevis', 'Saint Lucia', 'Samoa',
  'San Marino', 'Saudi Arabia', 'Senegal', 'Serbia', 'Seychelles', 'Sierra Leone', 'Singapore',
  'Slovakia', 'Slovenia', 'Solomon Islands', 'Somalia', 'South Africa', 'South Korea', 'South Sudan',
  'Spain', 'Sri Lanka', 'Sudan', 'Suriname', 'Sweden', 'Switzerland', 'Syria', 'Taiwan',
  'Tajikistan', 'Tanzania', 'Thailand', 'Timor-Leste', 'Togo', 'Tonga', 'Trinidad and Tobago',
  'Tunisia', 'Turkey', 'Turkmenistan', 'Tuvalu', 'Uganda', 'Ukraine', 'United Arab Emirates',
  'United Kingdom', 'United States', 'Uruguay', 'Uzbekistan', 'Vanuatu', 'Vatican City',
  'Venezuela', 'Vietnam', 'Yemen', 'Zambia', 'Zimbabwe',
];

export const PRODUCT_EXTENSIONS_CSS = `
  <style id="vedanta-product-extensions-css">
    /* =========================================================================
       PRODUCT PAGE EXTENSIONS: BULK SUPPLY, PRIVATE LABEL & PRODUCT INQUIRY
       Matches Vedanta International Palette (#DDF3FF, #FFFFFF, #078BC7, #0B3765, #315777, #65C9F2)
       ========================================================================= */
    .vi-ext-section {
      position: relative;
      padding: 80px 0;
      font-family: var(--font-body, 'Inter', sans-serif);
    }
    .vi-ext-head {
      text-align: center;
      max-width: 760px;
      margin: 0 auto 48px;
    }
    .vi-ext-pill {
      display: inline-block;
      padding: 6px 16px;
      border-radius: 999px;
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 1.2px;
      text-transform: uppercase;
      border: 1px solid #65C9F2;
      margin-bottom: 14px;
    }
    .vi-ext-title {
      font-family: var(--font-heading, 'Poppins', sans-serif);
      font-size: clamp(26px, 3vw, 36px);
      font-weight: 700;
      color: #0B3765;
      line-height: 1.22;
      margin: 0 0 14px;
    }
    .vi-ext-desc {
      font-size: 15.5px;
      line-height: 1.7;
      color: #315777;
      margin: 0 auto;
    }

    /* Section 1: Bulk Supply & Export Capability */
    .vi-bulk-section {
      background-color: #DDF3FF;
      border-top: 1px solid #C8E0F0;
    }
    .vi-bulk-section .vi-ext-pill {
      background-color: #FFFFFF;
      color: #078BC7;
    }
    .vi-bulk-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 24px;
      align-items: stretch;
    }
    @media (max-width: 1024px) {
      .vi-bulk-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
    }
    @media (max-width: 640px) {
      .vi-bulk-grid {
        grid-template-columns: 1fr;
      }
    }
    .vi-bulk-card {
      background-color: #FFFFFF;
      border: 1.5px solid #65C9F2;
      border-radius: 16px;
      overflow: hidden;
      display: flex;
      flex-direction: column;
      height: 100%;
      box-shadow: 0 6px 20px rgba(11, 55, 101, 0.06);
      transition: transform 0.25s ease, box-shadow 0.25s ease, border-color 0.25s ease;
    }
    .vi-bulk-card:hover {
      transform: translateY(-4px);
      box-shadow: 0 14px 30px rgba(11, 55, 101, 0.12);
      border-color: #078BC7;
    }
    .vi-bulk-media {
      position: relative;
      width: 100%;
      aspect-ratio: 4 / 3;
      overflow: hidden;
      background-color: #EFF9FF;
      flex-shrink: 0;
    }
    .vi-bulk-media img {
      width: 100%;
      height: 100%;
      display: block;
      object-fit: cover;
      object-position: center center;
      transition: transform 0.35s ease;
    }
    .vi-bulk-card:hover .vi-bulk-media img {
      transform: scale(1.03);
    }
    .vi-bulk-body {
      padding: 22px;
      display: flex;
      flex-direction: column;
      flex: 1;
    }
    .vi-bulk-icon-box {
      width: 44px;
      height: 44px;
      border-radius: 12px;
      background-color: #DDF3FF;
      color: #078BC7;
      border: 1px solid #C8E0F0;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      margin-bottom: 14px;
      flex-shrink: 0;
    }
    .vi-bulk-icon-box svg {
      width: 22px;
      height: 22px;
    }
    .vi-bulk-card-title {
      font-family: var(--font-heading, 'Poppins', sans-serif);
      font-size: 17.5px;
      font-weight: 700;
      color: #0B3765;
      margin: 0 0 8px;
      line-height: 1.3;
    }
    .vi-bulk-card-desc {
      font-size: 14px;
      line-height: 1.62;
      color: #315777;
      margin: 0;
      flex: 1;
    }

    /* Section 2: Private Label & Custom Branding */
    .vi-pl-section {
      background-color: #FFFFFF;
      border-top: 1px solid #E5F3FC;
    }
    .vi-pl-section .vi-ext-pill {
      background-color: #DDF3FF;
      color: #078BC7;
    }
    .vi-pl-editorial {
      display: flex;
      align-items: center;
      gap: 44px;
    }
    .vi-pl-media-col {
      width: 48%;
      flex-shrink: 0;
    }
    .vi-pl-media-frame {
      width: 100%;
      height: 450px;
      aspect-ratio: 4 / 3;
      border-radius: 18px;
      overflow: hidden;
      border: 1.5px solid #65C9F2;
      background-color: #F4FAFF;
      box-shadow: 0 12px 32px rgba(11, 55, 101, 0.08);
    }
    .vi-pl-media-frame img {
      width: 100%;
      height: 100%;
      display: block;
      object-fit: cover;
      object-position: center center;
    }
    .vi-pl-content-col {
      flex: 1;
      min-width: 0;
    }
    .vi-pl-features {
      display: flex;
      flex-direction: column;
      gap: 0;
      margin-bottom: 28px;
    }
    .vi-pl-feature {
      display: flex;
      align-items: flex-start;
      gap: 16px;
      padding: 18px 14px;
      border-bottom: 1px solid #DDF3FF;
      border-radius: 12px;
      transition: background-color 0.2s ease, transform 0.2s ease;
    }
    .vi-pl-feature:last-child {
      border-bottom: none;
    }
    .vi-pl-feature:hover {
      background-color: #F5FBFF;
      transform: translateX(3px);
    }
    .vi-pl-feat-icon {
      width: 42px;
      height: 42px;
      border-radius: 11px;
      background-color: #DDF3FF;
      color: #078BC7;
      border: 1px solid #65C9F2;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      margin-top: 2px;
    }
    .vi-pl-feat-icon svg {
      width: 20px;
      height: 20px;
    }
    .vi-pl-feat-title {
      font-family: var(--font-heading, 'Poppins', sans-serif);
      font-size: 16.5px;
      font-weight: 700;
      color: #0B3765;
      margin: 0 0 4px;
    }
    .vi-pl-feat-desc {
      font-size: 14px;
      line-height: 1.58;
      color: #315777;
      margin: 0;
    }
    .vi-pl-cta-wrap {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 14px;
    }
    .vi-pl-cta-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      padding: 13px 26px;
      border-radius: 10px;
      background-color: #078BC7;
      color: #FFFFFF;
      font-size: 15px;
      font-weight: 600;
      text-decoration: none;
      border: 1.5px solid #078BC7;
      box-shadow: 0 6px 18px rgba(7, 139, 199, 0.22);
      transition: background-color 0.2s ease, transform 0.2s ease, box-shadow 0.2s ease;
    }
    .vi-pl-cta-btn:hover {
      background-color: #0B3765;
      border-color: #0B3765;
      color: #FFFFFF;
      transform: translateY(-2px);
      box-shadow: 0 10px 24px rgba(11, 55, 101, 0.22);
    }
    @media (max-width: 1024px) {
      .vi-pl-editorial {
        gap: 28px;
      }
      .vi-pl-media-col {
        width: 46%;
      }
      .vi-pl-media-frame {
        height: 420px;
      }
    }
    @media (max-width: 768px) {
      .vi-pl-editorial {
        flex-direction: column;
        align-items: stretch;
      }
      .vi-pl-media-col {
        width: 100% !important;
      }
      .vi-pl-media-frame {
        width: 100% !important;
        height: auto !important;
        max-height: 420px;
        aspect-ratio: 4 / 3;
      }
      .vi-pl-cta-btn {
        width: 100%;
      }
    }

    /* Section 3: Request a Product Inquiry */
    .vi-inq-section {
      background-color: #DDF3FF;
      border-top: 1px solid #C8E0F0;
    }
    .vi-inq-section .vi-ext-pill {
      background-color: #FFFFFF;
      color: #078BC7;
    }
    .vi-inq-layout {
      display: grid;
      grid-template-columns: 0.92fr 1.18fr;
      gap: 32px;
      align-items: stretch;
    }
    @media (max-width: 960px) {
      .vi-inq-layout {
        grid-template-columns: 1fr;
      }
    }
    .vi-inq-info-card {
      position: relative;
      background-color: #FFFFFF;
      border: 1.5px solid #65C9F2;
      border-radius: 18px;
      padding: 32px;
      box-shadow: 0 10px 28px rgba(11, 55, 101, 0.07);
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      overflow: hidden;
    }
    .vi-inq-map-backdrop {
      position: relative;
      border-radius: 14px;
      border: 1px solid #DDF3FF;
      background: linear-gradient(135deg, #F5FBFF 0%, #DDF3FF 100%);
      padding: 16px;
      margin-bottom: 22px;
      overflow: hidden;
    }
    .vi-inq-trade-visual {
      width: 100%;
      aspect-ratio: 16 / 9;
      border-radius: 10px;
      overflow: hidden;
      margin-top: 12px;
      border: 1px solid #C8E0F0;
    }
    .vi-inq-trade-visual img {
      width: 100%;
      height: 100%;
      display: block;
      object-fit: cover;
      object-position: center center;
    }
    .vi-inq-info-heading {
      font-family: var(--font-heading, 'Poppins', sans-serif);
      font-size: 22px;
      font-weight: 700;
      color: #0B3765;
      margin: 0 0 10px;
    }
    .vi-inq-info-desc {
      font-size: 14.5px;
      line-height: 1.65;
      color: #315777;
      margin: 0 0 22px;
    }
    .vi-inq-contact-list {
      display: flex;
      flex-direction: column;
      gap: 14px;
    }
    .vi-inq-contact-item {
      display: flex;
      align-items: flex-start;
      gap: 13px;
      padding: 12px 14px;
      border-radius: 12px;
      background-color: #F7FCFF;
      border: 1px solid #DDF3FF;
    }
    .vi-inq-contact-icon {
      width: 38px;
      height: 38px;
      border-radius: 10px;
      background-color: #DDF3FF;
      color: #078BC7;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }
    .vi-inq-contact-icon svg {
      width: 18px;
      height: 18px;
    }
    .vi-inq-contact-label {
      font-size: 12px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.4px;
      color: #078BC7;
      margin: 0 0 2px;
    }
    .vi-inq-contact-val {
      font-size: 14px;
      font-weight: 500;
      color: #0B3765;
      margin: 0;
      word-break: break-word;
    }

    /* Form Card */
    .vi-inq-form-card {
      background-color: #FFFFFF;
      border: 1.5px solid #65C9F2;
      border-radius: 18px;
      padding: 32px;
      box-shadow: 0 12px 34px rgba(11, 55, 101, 0.08);
    }
    @media (max-width: 640px) {
      .vi-ext-section {
        padding: 56px 0;
      }
      .vi-inq-info-card,
      .vi-inq-form-card {
        padding: 20px;
      }
    }
    .vi-inq-form-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 16px;
    }
    @media (max-width: 640px) {
      .vi-inq-form-grid {
        grid-template-columns: 1fr;
      }
    }
    .vi-inq-field {
      display: flex;
      flex-direction: column;
      position: relative;
    }
    .vi-inq-field-full {
      grid-column: 1 / -1;
    }
    .vi-inq-label {
      font-size: 13px;
      font-weight: 600;
      color: #0B3765;
      margin-bottom: 6px;
    }
    .vi-inq-req {
      color: #DC2626;
      margin-left: 2px;
    }
    .vi-inq-input,
    .vi-inq-select,
    .vi-inq-textarea {
      width: 100%;
      box-sizing: border-box;
      padding: 11px 14px;
      border: 1.5px solid #C8E0F0;
      border-radius: 10px;
      font-size: 14px;
      font-family: inherit;
      color: #0B3765;
      background-color: #FFFFFF;
      transition: border-color 0.2s ease, box-shadow 0.2s ease;
    }
    .vi-inq-input:focus,
    .vi-inq-select:focus,
    .vi-inq-textarea:focus {
      outline: none;
      border-color: #078BC7;
      box-shadow: 0 0 0 3px rgba(7, 139, 199, 0.14);
    }
    .vi-inq-input.is-invalid,
    .vi-inq-select.is-invalid,
    .vi-inq-textarea.is-invalid {
      border-color: #DC2626;
    }
    .vi-inq-err-msg {
      font-size: 12px;
      color: #DC2626;
      margin-top: 4px;
      display: none;
    }
    .vi-inq-err-msg.visible {
      display: block;
    }

    /* Searchable Country Dropdown */
    .vi-country-combo {
      position: relative;
    }
    .vi-country-dropdown {
      position: absolute;
      left: 0;
      right: 0;
      top: calc(100% + 4px);
      background-color: #FFFFFF;
      border: 1.5px solid #65C9F2;
      border-radius: 12px;
      box-shadow: 0 14px 32px rgba(11, 55, 101, 0.16);
      max-height: 230px;
      overflow-y: auto;
      z-index: 60;
      display: none;
    }
    .vi-country-dropdown.open {
      display: block;
    }
    .vi-country-opt {
      width: 100%;
      text-align: left;
      padding: 9px 14px;
      border: none;
      background: transparent;
      font-size: 13.5px;
      color: #0B3765;
      cursor: pointer;
      display: block;
    }
    .vi-country-opt:hover,
    .vi-country-opt:focus {
      background-color: #DDF3FF;
      outline: none;
    }
    .vi-country-empty {
      padding: 10px 14px;
      font-size: 13px;
      color: #315777;
    }

    .vi-inq-submit-btn {
      width: 100%;
      margin-top: 20px;
      padding: 14px 28px;
      border-radius: 12px;
      border: none;
      background-color: #078BC7;
      color: #FFFFFF;
      font-size: 15.5px;
      font-weight: 700;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      box-shadow: 0 8px 22px rgba(7, 139, 199, 0.25);
      transition: background-color 0.2s ease, transform 0.2s ease;
    }
    .vi-inq-submit-btn:hover:not(:disabled) {
      background-color: #0B3765;
      transform: translateY(-1px);
    }
    .vi-inq-submit-btn:disabled {
      opacity: 0.7;
      cursor: not-allowed;
    }
    .vi-inq-alert {
      display: none;
      padding: 14px 16px;
      border-radius: 12px;
      font-size: 14px;
      font-weight: 500;
      margin-bottom: 18px;
      line-height: 1.5;
    }
    .vi-inq-alert.success {
      display: block;
      background-color: #ECFDF5;
      color: #065F46;
      border: 1.5px solid #6EE7B7;
    }
    .vi-inq-alert.error {
      display: block;
      background-color: #FEF2F2;
      color: #991B1B;
      border: 1.5px solid #FCA5A5;
    }
    .vi-inq-hp {
      position: absolute !important;
      left: -9999px !important;
      width: 1px !important;
      height: 1px !important;
      overflow: hidden !important;
      opacity: 0 !important;
      pointer-events: none !important;
    }
  </style>
`;

export function renderLucideSectionIconSvg(iconName = 'package') {
  const key = String(iconName || 'package').toLowerCase().trim();
  const icons = {
    warehouse: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 8.35V20a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8.35A2 2 0 0 1 3.26 6.5l8-3.2a2 2 0 0 1 1.48 0l8 3.2A2 2 0 0 1 22 8.35Z"></path><path d="M6 18h12"></path><path d="M6 14h12"></path><rect x="6" y="10" width="12" height="12"></rect></svg>`,
    package: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16.5 9.4 7.55 4.24"></path><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"></path><polyline points="3.29 7 12 12 20.71 7"></polyline><line x1="12" y1="22" x2="12" y2="12"></line></svg>`,
    'clipboard-list': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="8" height="4" x="8" y="2" rx="1" ry="1"></rect><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"></path><path d="M12 11h4"></path><path d="M12 16h4"></path><path d="M8 11h.01"></path><path d="M8 16h.01"></path></svg>`,
    'package-check': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m16 16 2 2 4-4"></path><path d="M21 10V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l2-1.14"></path><path d="m7.5 4.27 9 5.15"></path><polyline points="3.29 7 12 12 20.71 7"></polyline><line x1="12" y1="22" x2="12" y2="12"></line></svg>`,
    globe: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"></path><path d="M2 12h20"></path></svg>`,
    'globe-2': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21.54 15H17a2 2 0 0 0-2 2v4.54"></path><path d="M7 3.34V5a3 3 0 0 0 3 3a2 2 0 0 1 2 2c0 1.1.9 2 2 2a2 2 0 0 0 2-2c0-1.1.9-2 2-2h3.17"></path><path d="M11 21.95V18a2 2 0 0 0-2-2a2 2 0 0 1-2-2v-1a2 2 0 0 0-2-2H2.05"></path><circle cx="12" cy="12" r="10"></circle></svg>`,
    ship: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 21c.6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1 .6.5 1.2 1 2.5 1 2.5 0 2.5-2 5-2 1.3 0 1.9.5 2.5 1"></path><path d="M19.38 20A11.6 11.6 0 0 0 21 14l-9-4-9 4c0 2.9.94 5.34 2.81 7.76"></path><path d="M19 13V7a2 2 0 0 0-2-2H7a2 2 0 0 0-2 2v6"></path><path d="M12 10v4"></path><path d="M12 2v3"></path></svg>`,
    container: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 7.7c0-.6-.4-1.2-.8-1.5l-6.3-3.9a1.72 1.72 0 0 0-1.7 0l-10.3 6c-.5.2-.9.8-.9 1.4v6.6c0 .5.4 1.2.8 1.5l6.3 3.9a1.72 1.72 0 0 0 1.7 0l10.3-6c.5-.3.9-1 .9-1.5Z"></path><path d="M10 21.9V14L2.1 9.1"></path><path d="m10 14 11.9-6.9"></path><path d="M14 19.8v-8.1"></path><path d="M18 17.5V9.4"></path></svg>`,
    tag: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z"></path><circle cx="7.5" cy="7.5" r=".5" fill="currentColor"></circle></svg>`,
    'badge-check': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z"></path><path d="m9 12 2 2 4-4"></path></svg>`,
    palette: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="13.5" cy="6.5" r=".5" fill="currentColor"></circle><circle cx="17.5" cy="10.5" r=".5" fill="currentColor"></circle><circle cx="8.5" cy="7.5" r=".5" fill="currentColor"></circle><circle cx="6.5" cy="12.5" r=".5" fill="currentColor"></circle><path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"></path></svg>`,
    'shield-check': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"></path><path d="m9 12 2 2 4-4"></path></svg>`,
    truck: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"></path><path d="M15 18H9"></path><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"></path><circle cx="17" cy="18" r="2"></circle><circle cx="7" cy="18" r="2"></circle></svg>`,
    sparkles: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"></path></svg>`,
    layers: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z"></path><path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65"></path><path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65"></path></svg>`,
    'check-circle': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><path d="m9 12 2 2 4-4"></path></svg>`,
  };
  return icons[key] || icons.package;
}

function renderSubtleWorldMapSvg() {
  return `
    <svg viewBox="0 0 420 140" fill="none" xmlns="http://www.w3.org/2000/svg" style="width:100%;height:auto;display:block;" aria-hidden="true">
      <rect width="420" height="140" rx="10" fill="transparent"/>
      <!-- Simplified geometric world landmasses -->
      <path d="M44 38 L88 28 L108 42 L95 68 L62 66 L48 52 Z" fill="#C2E4F8"/>
      <path d="M84 74 L108 82 L102 118 L82 126 L72 98 Z" fill="#C2E4F8"/>
      <path d="M174 30 L214 26 L224 44 L198 52 L176 46 Z" fill="#C2E4F8"/>
      <path d="M178 58 L226 56 L236 86 L210 116 L184 96 Z" fill="#C2E4F8"/>
      <path d="M236 32 L326 24 L352 46 L334 72 L292 78 L252 64 Z" fill="#B5DCF5"/>
      <path d="M276 58 L292 76 L278 90 L264 74 Z" fill="#078BC7" fill-opacity="0.32"/>
      <path d="M324 90 L368 88 L374 114 L336 118 Z" fill="#C2E4F8"/>
      <!-- Trade arcs originating from India export desk -->
      <path d="M278 72 Q220 18 194 42" stroke="#078BC7" stroke-width="1.6" stroke-dasharray="4 3" fill="none"/>
      <path d="M278 72 Q180 12 88 46" stroke="#078BC7" stroke-width="1.6" stroke-dasharray="4 3" fill="none"/>
      <path d="M278 72 Q245 55 212 72" stroke="#078BC7" stroke-width="1.6" stroke-dasharray="4 3" fill="none"/>
      <path d="M278 72 Q325 46 338 56" stroke="#078BC7" stroke-width="1.6" stroke-dasharray="4 3" fill="none"/>
      <path d="M278 72 Q326 95 348 102" stroke="#078BC7" stroke-width="1.6" stroke-dasharray="4 3" fill="none"/>
      <circle cx="278" cy="72" r="5" fill="#0B3765"/>
      <circle cx="278" cy="72" r="10" stroke="#078BC7" stroke-width="1.5" stroke-opacity="0.45"/>
      <circle cx="194" cy="42" r="3.5" fill="#078BC7"/>
      <circle cx="88" cy="46" r="3.5" fill="#078BC7"/>
      <circle cx="212" cy="72" r="3.5" fill="#078BC7"/>
      <circle cx="338" cy="56" r="3.5" fill="#078BC7"/>
      <circle cx="348" cy="102" r="3.5" fill="#078BC7"/>
    </svg>
  `;
}

export function renderBulkSupplySectionHtml(sec, { assetPrefix = '/' } = {}) {
  const c = sec.content || {};
  const d = sec.design || {};
  const l = sec.layout || {};
  const items = Array.isArray(c.items) ? c.items : [];
  const slots = Array.isArray(sec.images) ? sec.images : [];

  const secStyle = [
    d.backgroundColor ? `background-color: ${d.backgroundColor}` : '',
    l.paddingTop ? `padding-top: ${l.paddingTop}` : '',
    l.paddingBottom ? `padding-bottom: ${l.paddingBottom}` : '',
  ].filter(Boolean).join('; ');

  const pillStyle = [
    d.badgeBgColor ? `background-color: ${d.badgeBgColor}` : '',
    d.badgeTextColor ? `color: ${d.badgeTextColor}` : '',
    d.cardBorderColor ? `border-color: ${d.cardBorderColor}` : '',
  ].filter(Boolean).join('; ');

  const hStyle = d.headingColor ? `color: ${d.headingColor}` : '';
  const descStyle = d.textColor ? `color: ${d.textColor}` : '';
  const gridStyle = l.gap ? `gap: ${l.gap}` : '';

  const cardsHtml = items.map((item, idx) => {
    const slot = slots.find((s) => s.slot === `card-${idx}`) || slots[idx] || {};
    const imgUrl = slot.url !== undefined ? slot.url : (item.image || '');
    const resolved = imgUrl ? resolveCatalogAssetUrl(imgUrl, assetPrefix) : '';
    const imgPos = slot.position || item.imagePosition || 'center center';
    const imgFit = slot.fit || item.imageFit || 'cover';
    const imgW = slot.customWidth || '';
    const imgH = slot.customHeight || l.imageHeight || '';
    const imgRadius = slot.borderRadius || '';

    const mediaStyle = imgH ? `height: ${imgH}; aspect-ratio: auto;` : '';
    const imgStyle = [
      `object-fit: ${imgFit}`,
      `object-position: ${imgPos}`,
      imgW ? `width: ${imgW}` : '',
      imgH ? `height: ${imgH}` : '',
      imgRadius ? `border-radius: ${imgRadius}` : '',
    ].filter(Boolean).join('; ');

    const cardStyle = [
      d.cardBgColor ? `background-color: ${d.cardBgColor}` : '',
      d.cardBorderColor ? `border-color: ${d.cardBorderColor}` : '',
      l.borderRadius ? `border-radius: ${l.borderRadius}` : '',
    ].filter(Boolean).join('; ');

    const iconBoxStyle = [
      d.iconBgColor ? `background-color: ${d.iconBgColor}` : '',
      d.iconColor ? `color: ${d.iconColor}` : '',
    ].filter(Boolean).join('; ');

    const bodyStyle = l.cardPadding ? `padding: ${l.cardPadding}` : '';

    return `
      <article class="vi-bulk-card" style="${escapeHtml(cardStyle)}">
        ${resolved ? `
          <div class="vi-bulk-media" style="${escapeHtml(mediaStyle)}">
            <img src="${escapeHtml(resolved)}" alt="${escapeHtml(slot.alt || item.imageAlt || item.title)}" width="1152" height="864" loading="lazy" decoding="async" data-cms-el="image" data-cms-img-slot="card-${idx}" style="${escapeHtml(imgStyle)}">
          </div>
        ` : ''}
        <div class="vi-bulk-body" style="${escapeHtml(bodyStyle)}">
          <div class="vi-bulk-icon-box" style="${escapeHtml(iconBoxStyle)}">
            ${renderLucideSectionIconSvg(item.icon || 'package')}
          </div>
          <h3 class="vi-bulk-card-title" style="${escapeHtml(hStyle)}">${escapeHtml(item.title || '')}</h3>
          <p class="vi-bulk-card-desc" style="${escapeHtml(descStyle)}">${escapeHtml(item.description || '')}</p>
        </div>
      </article>
    `;
  }).join('');

  return `
    <section id="bulk-supply-export" class="vi-ext-section vi-bulk-section" data-cms-section="${escapeHtml(sec.id)}" data-cms-label="${escapeHtml(sec.name || 'Bulk Supply & Export Capability')}" style="${escapeHtml(secStyle)}">
      <div class="container">
        <div class="vi-ext-head">
          ${c.badge ? `<span class="vi-ext-pill" data-cms-el="badge" style="${escapeHtml(pillStyle)}">${escapeHtml(c.badge)}</span>` : ''}
          <h2 class="vi-ext-title" data-cms-el="heading" style="${escapeHtml(hStyle)}">${escapeHtml(c.heading || 'Bulk Supply & Export Capability')}</h2>
          ${(c.paragraphs || [])[0] ? `<p class="vi-ext-desc" data-cms-el="paragraph" data-cms-p-idx="0" style="${escapeHtml(descStyle)}">${escapeHtml(c.paragraphs[0])}</p>` : ''}
        </div>
        <div class="vi-bulk-grid" style="${escapeHtml(gridStyle)}">
          ${cardsHtml}
        </div>
      </div>
    </section>
  `;
}

export function renderPrivateLabelSectionHtml(sec, { assetPrefix = '/' } = {}) {
  const c = sec.content || {};
  const d = sec.design || {};
  const l = sec.layout || {};
  const items = Array.isArray(c.items) ? c.items : [];
  const btns = Array.isArray(c.buttons) && c.buttons.length
    ? c.buttons
    : [{ text: 'Discuss Your Branding Requirements', link: '#product-inquiry', style: 'primary' }];
  const slot = (Array.isArray(sec.images) ? sec.images.find((s) => s.slot === 'featured') || sec.images[0] : null) || {};

  const secStyle = [
    d.backgroundColor ? `background-color: ${d.backgroundColor}` : '',
    l.paddingTop ? `padding-top: ${l.paddingTop}` : '',
    l.paddingBottom ? `padding-bottom: ${l.paddingBottom}` : '',
  ].filter(Boolean).join('; ');

  const pillStyle = [
    d.badgeBgColor ? `background-color: ${d.badgeBgColor}` : '',
    d.badgeTextColor ? `color: ${d.badgeTextColor}` : '',
  ].filter(Boolean).join('; ');

  const hStyle = d.headingColor ? `color: ${d.headingColor}` : '';
  const descStyle = d.textColor ? `color: ${d.textColor}` : '';

  const imgUrl = slot.url !== undefined ? slot.url : 'assets/images/03_PRODUCT_PAGE/private-label-packaging.jpg';
  const resolved = imgUrl ? resolveCatalogAssetUrl(imgUrl, assetPrefix) : '';
  const mediaColStyle = l.mediaColumnWidth ? `width: ${l.mediaColumnWidth}` : '';
  const mediaFrameStyle = [
    slot.customHeight || l.imageHeight ? `height: ${slot.customHeight || l.imageHeight}` : '',
    slot.borderRadius ? `border-radius: ${slot.borderRadius}` : '',
  ].filter(Boolean).join('; ');
  const imgStyle = [
    slot.fit ? `object-fit: ${slot.fit}` : 'object-fit: cover',
    slot.position ? `object-position: ${slot.position}` : 'object-position: center center',
    slot.customWidth ? `width: ${slot.customWidth}` : '',
  ].filter(Boolean).join('; ');

  const iconBoxStyle = [
    d.iconBgColor ? `background-color: ${d.iconBgColor}` : '',
    d.iconColor ? `color: ${d.iconColor}` : '',
  ].filter(Boolean).join('; ');

  const featuresHtml = items.map((feat, idx) => `
    <div class="vi-pl-feature" style="${escapeHtml([l.gap ? `padding-top: calc(${l.gap} * 0.7); padding-bottom: calc(${l.gap} * 0.7)` : '', d.dividerColor ? `border-bottom-color: ${d.dividerColor}` : ''].filter(Boolean).join('; '))}">
      <div class="vi-pl-feat-icon" style="${escapeHtml(iconBoxStyle)}">
        ${renderLucideSectionIconSvg(feat.icon || 'tag')}
      </div>
      <div>
        <h3 class="vi-pl-feat-title" style="${escapeHtml(hStyle)}">${escapeHtml(feat.title || '')}</h3>
        <p class="vi-pl-feat-desc" style="${escapeHtml(descStyle)}">${escapeHtml(feat.description || '')}</p>
      </div>
    </div>
  `).join('');

  const cta = btns[0];
  const ctaStyle = [
    d.buttonBgColor || cta.bgColor ? `background-color: ${cta.bgColor || d.buttonBgColor}; border-color: ${cta.bgColor || d.buttonBgColor}` : '',
    d.buttonTextColor || cta.textColor ? `color: ${cta.textColor || d.buttonTextColor}` : '',
  ].filter(Boolean).join('; ');

  const rawHref = cta.link || 'contact.html';
  const ctaHref = rawHref === '#product-inquiry' ? 'contact.html' : rawHref;

  return `
    <section id="private-label-branding" class="vi-ext-section vi-pl-section" data-cms-section="${escapeHtml(sec.id)}" data-cms-label="${escapeHtml(sec.name || 'Private Label & Custom Branding')}" style="${escapeHtml(secStyle)}">
      <div class="container">
        <div class="vi-ext-head">
          ${c.badge ? `<span class="vi-ext-pill" data-cms-el="badge" style="${escapeHtml(pillStyle)}">${escapeHtml(c.badge)}</span>` : ''}
          <h2 class="vi-ext-title" data-cms-el="heading" style="${escapeHtml(hStyle)}">${escapeHtml(c.heading || 'Private Label & Custom Branding')}</h2>
          ${(c.paragraphs || [])[0] ? `<p class="vi-ext-desc" data-cms-el="paragraph" data-cms-p-idx="0" style="${escapeHtml(descStyle)}">${escapeHtml(c.paragraphs[0])}</p>` : ''}
        </div>

        <div class="vi-pl-editorial">
          ${resolved ? `
            <div class="vi-pl-media-col" style="${escapeHtml(mediaColStyle)}">
              <div class="vi-pl-media-frame" style="${escapeHtml(mediaFrameStyle)}">
                <img src="${escapeHtml(resolved)}" alt="${escapeHtml(slot.alt || 'Private label food packaging featuring custom-branded spice pouches, rice bags, and pulses retail packaging for international buyers')}" width="1152" height="864" loading="lazy" decoding="async" data-cms-el="image" data-cms-img-slot="${escapeHtml(slot.slot || 'featured')}" style="${escapeHtml(imgStyle)}">
              </div>
            </div>
          ` : ''}

          <div class="vi-pl-content-col" style="${resolved ? '' : 'width:100%;'}">
            <div class="vi-pl-features">
              ${featuresHtml}
            </div>
            <div class="vi-pl-cta-wrap">
              <a
                href="${escapeHtml(ctaHref)}"
                class="vi-pl-cta-btn"
                data-cms-el="button"
                data-cms-btn-idx="0"
                style="${escapeHtml(ctaStyle)}"
              >
                <span>${escapeHtml(cta.text || 'Discuss Your Branding Requirements')}</span>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <line x1="5" y1="12" x2="19" y2="12"></line>
                  <polyline points="12 5 19 12 12 19"></polyline>
                </svg>
              </a>
            </div>
          </div>
        </div>
      </div>
    </section>
  `;
}

export function renderProductInquirySectionHtml(db, sec, { mode = 'published', assetPrefix = '/', localSeo = {}, footerCfg = {} } = {}) {
  const c = sec.content || {};
  const d = sec.design || {};
  const l = sec.layout || {};

  const categories = getPublishedCategoriesWithCounts(db, mode);
  const categoryOptions = categories.map((cat) => ({
    slug: cat.slug,
    name: cat.name,
    products: [...(cat.products || [])]
      .sort((a, b) => compareProductsInCategory(a, b, cat.slug))
      .map((p) => ({
        id: p.id,
        slug: p.slug,
        name: p.name,
      })),
  }));

  const slot = (Array.isArray(sec.images) ? sec.images.find((s) => s.slot === 'trade-visual') || sec.images[0] : null) || {};
  const imgUrl = slot.url !== undefined ? slot.url : 'assets/images/03_PRODUCT_PAGE/bulk-international-trade.jpg';
  const resolvedImg = imgUrl ? resolveCatalogAssetUrl(imgUrl, assetPrefix) : '';

  const secStyle = [
    d.backgroundColor ? `background-color: ${d.backgroundColor}` : '',
    l.paddingTop ? `padding-top: ${l.paddingTop}` : '',
    l.paddingBottom ? `padding-bottom: ${l.paddingBottom}` : '',
  ].filter(Boolean).join('; ');

  const pillStyle = [
    d.badgeBgColor ? `background-color: ${d.badgeBgColor}` : '',
    d.badgeTextColor ? `color: ${d.badgeTextColor}` : '',
  ].filter(Boolean).join('; ');

  const hStyle = d.headingColor ? `color: ${d.headingColor}` : '';
  const descStyle = d.textColor ? `color: ${d.textColor}` : '';
  const cardStyle = [
    d.formBgColor || d.cardBgColor ? `background-color: ${d.formBgColor || d.cardBgColor}` : '',
    d.formBorderColor || d.cardBorderColor ? `border-color: ${d.formBorderColor || d.cardBorderColor}` : '',
    l.borderRadius ? `border-radius: ${l.borderRadius}` : '',
  ].filter(Boolean).join('; ');

  const iconBoxStyle = [
    d.iconBgColor ? `background-color: ${d.iconBgColor}` : '',
    d.iconColor ? `color: ${d.iconColor}` : '',
  ].filter(Boolean).join('; ');

  const btnStyle = [
    d.buttonBgColor ? `background-color: ${d.buttonBgColor}` : '',
    d.buttonTextColor ? `color: ${d.buttonTextColor}` : '',
  ].filter(Boolean).join('; ');

  const tradeVisualFrameStyle = [
    slot.customWidth ? `width: ${slot.customWidth}` : '',
    slot.customHeight ? `height: ${slot.customHeight}; aspect-ratio: auto` : '',
    slot.borderRadius ? `border-radius: ${slot.borderRadius}` : '',
  ].filter(Boolean).join('; ');
  const tradeVisualImgStyle = [
    slot.fit ? `object-fit: ${slot.fit}` : 'object-fit: cover',
    slot.position ? `object-position: ${slot.position}` : 'object-position: center center',
  ].filter(Boolean).join('; ');

  // Use ONLY existing verified company contact details (never invent fake info)
  const contactEmail = footerCfg.email || localSeo.email || 'info@vedantainternational.com';
  const contactAddress = footerCfg.address || localSeo.address || 'Ahmedabad, Gujarat';
  const contactPhone = localSeo.phone || '+91 63559 25557';
  const submitLabel = (Array.isArray(c.buttons) && c.buttons[0]?.text) || 'Submit Inquiry';
  const leftHeading = c.subheading || "Let\u2019s Discuss Your Requirements";
  const leftDesc = (c.paragraphs && c.paragraphs[1]) || c.leftDescription || 'Whether you are exploring bulk product orders or customized branding options, we welcome your business inquiries.';

  return `
    <section id="product-inquiry" class="vi-ext-section vi-inq-section" data-cms-section="${escapeHtml(sec.id)}" data-cms-label="${escapeHtml(sec.name || 'Request a Product Inquiry')}" style="${escapeHtml(secStyle)}">
      <div class="container">
        <div class="vi-ext-head">
          ${c.badge ? `<span class="vi-ext-pill" data-cms-el="badge" style="${escapeHtml(pillStyle)}">${escapeHtml(c.badge)}</span>` : ''}
          <h2 class="vi-ext-title" data-cms-el="heading" style="${escapeHtml(hStyle)}">${escapeHtml(c.heading || 'Request a Product Inquiry')}</h2>
          ${(c.paragraphs || [])[0] ? `<p class="vi-ext-desc" data-cms-el="paragraph" data-cms-p-idx="0" style="${escapeHtml(descStyle)}">${escapeHtml(c.paragraphs[0])}</p>` : ''}
        </div>

        <div class="vi-inq-layout" style="${l.gap ? `gap: ${escapeHtml(l.gap)}` : ''}">
          <!-- Left Column: Company Information -->
          <div class="vi-inq-info-card" style="${escapeHtml(cardStyle)}">
            <div>
              <div class="vi-inq-map-backdrop">
                ${renderSubtleWorldMapSvg()}
                ${resolvedImg ? `
                  <div class="vi-inq-trade-visual" style="${escapeHtml(tradeVisualFrameStyle)}">
                    <img src="${escapeHtml(resolvedImg)}" alt="${escapeHtml(slot.alt || 'Global trade network for Indian spices exporter, Indian rice exporter, and pulses export from India')}" width="1152" height="864" loading="lazy" decoding="async" data-cms-el="image" data-cms-img-slot="${escapeHtml(slot.slot || 'trade-visual')}" style="${escapeHtml(tradeVisualImgStyle)}">
                  </div>
                ` : ''}
              </div>

              <h3 class="vi-inq-info-heading" style="${escapeHtml(hStyle)}">${escapeHtml(leftHeading)}</h3>
              <p class="vi-inq-info-desc" data-cms-el="paragraph" data-cms-p-idx="1" style="${escapeHtml(descStyle)}">${escapeHtml(leftDesc)}</p>
            </div>

            <div class="vi-inq-contact-list">
              <div class="vi-inq-contact-item">
                <div class="vi-inq-contact-icon" style="${escapeHtml(iconBoxStyle)}">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"></path><polyline points="22,6 12,13 2,6"></polyline></svg>
                </div>
                <div>
                  <div class="vi-inq-contact-label">Business Email</div>
                  <p class="vi-inq-contact-val">${escapeHtml(contactEmail)}</p>
                </div>
              </div>

              <div class="vi-inq-contact-item">
                <div class="vi-inq-contact-icon" style="${escapeHtml(iconBoxStyle)}">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path><circle cx="12" cy="10" r="3"></circle></svg>
                </div>
                <div>
                  <div class="vi-inq-contact-label">Trade Office</div>
                  <p class="vi-inq-contact-val">${escapeHtml(contactAddress)}</p>
                </div>
              </div>

              <div class="vi-inq-contact-item">
                <div class="vi-inq-contact-icon" style="${escapeHtml(iconBoxStyle)}">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"></path></svg>
                </div>
                <div>
                  <div class="vi-inq-contact-label">Export Desk Support</div>
                  <p class="vi-inq-contact-val">${escapeHtml(contactPhone)}</p>
                </div>
              </div>
            </div>
          </div>

          <!-- Right Column: Structured Product Inquiry Form -->
          <div class="vi-inq-form-card" style="${escapeHtml(cardStyle)}">
            <div id="viProductInquiryAlert" class="vi-inq-alert" role="status" aria-live="polite"></div>

            <form id="viProductInquiryForm" novalidate>
              <!-- Anti-spam honeypot & render timing -->
              <div class="vi-inq-hp" aria-hidden="true">
                <label for="viInqWebsite">Leave blank</label>
                <input type="text" id="viInqWebsite" name="website" tabindex="-1" autocomplete="off">
              </div>
              <input type="hidden" id="viInqRenderedAt" name="formRenderedAt" value="">

              <div class="vi-inq-form-grid">
                <!-- 1. Full Name -->
                <div class="vi-inq-field">
                  <label class="vi-inq-label" for="viInqFullName">Full Name <span class="vi-inq-req">*</span></label>
                  <input type="text" id="viInqFullName" name="fullName" class="vi-inq-input" placeholder="Your full name" required>
                  <span class="vi-inq-err-msg" id="err-viInqFullName"></span>
                </div>

                <!-- 2. Company Name -->
                <div class="vi-inq-field">
                  <label class="vi-inq-label" for="viInqCompany">Company Name</label>
                  <input type="text" id="viInqCompany" name="companyName" class="vi-inq-input" placeholder="Your company name (optional)">
                </div>

                <!-- 3. Business Email -->
                <div class="vi-inq-field">
                  <label class="vi-inq-label" for="viInqEmail">Business Email <span class="vi-inq-req">*</span></label>
                  <input type="email" id="viInqEmail" name="email" class="vi-inq-input" placeholder="buyer@company.com" required>
                  <span class="vi-inq-err-msg" id="err-viInqEmail"></span>
                </div>

                <!-- 4. Country (Searchable Dropdown) -->
                <div class="vi-inq-field">
                  <label class="vi-inq-label" for="viInqCountryInput">Country <span class="vi-inq-req">*</span></label>
                  <div class="vi-country-combo" id="viCountryCombo">
                    <input
                      type="text"
                      id="viInqCountryInput"
                      class="vi-inq-input"
                      placeholder="Search and select country..."
                      autocomplete="off"
                      role="combobox"
                      aria-expanded="false"
                      aria-autocomplete="list"
                      aria-controls="viCountryDropdownList"
                      required
                    >
                    <input type="hidden" id="viInqCountryValue" name="country" value="">
                    <div class="vi-country-dropdown" id="viCountryDropdownList" role="listbox"></div>
                  </div>
                  <span class="vi-inq-err-msg" id="err-viInqCountryInput"></span>
                </div>

                <!-- 5. Product Category -->
                <div class="vi-inq-field">
                  <label class="vi-inq-label" for="viInqCategory">Product Category <span class="vi-inq-req">*</span></label>
                  <select id="viInqCategory" name="categorySlug" class="vi-inq-select" required>
                    <option value="">Select Product Category</option>
                    ${categoryOptions.map((cat) => `<option value="${escapeHtml(cat.slug)}">${escapeHtml(cat.name)}</option>`).join('')}
                  </select>
                  <span class="vi-inq-err-msg" id="err-viInqCategory"></span>
                </div>

                <!-- 6. Product Name (Dynamically populated from DB) -->
                <div class="vi-inq-field">
                  <label class="vi-inq-label" for="viInqProduct">Product Name <span class="vi-inq-req">*</span></label>
                  <select id="viInqProduct" name="productId" class="vi-inq-select" required disabled>
                    <option value="">Select a Product Category first</option>
                  </select>
                  <span class="vi-inq-err-msg" id="err-viInqProduct"></span>
                </div>

                <!-- 7. Required Quantity -->
                <div class="vi-inq-field">
                  <label class="vi-inq-label" for="viInqQuantity">Required Quantity</label>
                  <input type="number" id="viInqQuantity" name="quantity" class="vi-inq-input" placeholder="e.g. 25" min="1" step="any">
                </div>

                <!-- 8. Quantity Unit -->
                <div class="vi-inq-field">
                  <label class="vi-inq-label" for="viInqUnit">Quantity Unit</label>
                  <select id="viInqUnit" name="quantityUnit" class="vi-inq-select">
                    <option value="MT">MT</option>
                    <option value="KG">KG</option>
                    <option value="Tons">Tons</option>
                  </select>
                </div>

                <!-- 9. Packaging Preference -->
                <div class="vi-inq-field">
                  <label class="vi-inq-label" for="viInqPackaging">Packaging Preference</label>
                  <select id="viInqPackaging" name="packagingPreference" class="vi-inq-select">
                    <option value="PP Bags">PP Bags</option>
                    <option value="HDPE Bags">HDPE Bags</option>
                    <option value="Jute Bags">Jute Bags</option>
                    <option value="Custom Packaging">Custom Packaging</option>
                    <option value="Other">Other</option>
                    <option value="To Be Discussed" selected>To Be Discussed</option>
                  </select>
                </div>

                <!-- 10. Destination Port -->
                <div class="vi-inq-field">
                  <label class="vi-inq-label" for="viInqPort">Destination Port</label>
                  <input type="text" id="viInqPort" name="destinationPort" class="vi-inq-input" placeholder="e.g. Jebel Ali / Rotterdam">
                </div>

                <!-- 11. Additional Requirements -->
                <div class="vi-inq-field vi-inq-field-full">
                  <label class="vi-inq-label" for="viInqRequirements">Additional Requirements</label>
                  <textarea id="viInqRequirements" name="message" rows="4" class="vi-inq-textarea" placeholder="Share purity specs, packaging sizes, labelling details, or any special import requirements..."></textarea>
                </div>
              </div>

              <button type="submit" id="viInqSubmitBtn" class="vi-inq-submit-btn" data-cms-el="button" data-cms-btn-idx="0" style="${escapeHtml(btnStyle)}">
                <span>${escapeHtml(submitLabel)}</span>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                  <line x1="22" y1="2" x2="11" y2="13"></line>
                  <polygon points="22 2 15 22 11 13 2 9 22 2"></polygon>
                </svg>
              </button>
            </form>
          </div>
        </div>
      </div>

      <script>
        (function() {
          const CATALOG_CATEGORIES = ${JSON.stringify(categoryOptions)};
          const COUNTRIES = ${JSON.stringify(PRODUCT_EXTENSION_COUNTRY_LIST)};

          const form = document.getElementById('viProductInquiryForm');
          if (!form) return;

          const renderedAtInput = document.getElementById('viInqRenderedAt');
          if (renderedAtInput) renderedAtInput.value = String(Date.now());

          const alertBox = document.getElementById('viProductInquiryAlert');
          const catSelect = document.getElementById('viInqCategory');
          const prodSelect = document.getElementById('viInqProduct');
          const fullNameInput = document.getElementById('viInqFullName');
          const emailInput = document.getElementById('viInqEmail');
          const countryInput = document.getElementById('viInqCountryInput');
          const countryValue = document.getElementById('viInqCountryValue');
          const countryDropdown = document.getElementById('viCountryDropdownList');
          const countryCombo = document.getElementById('viCountryCombo');
          const submitBtn = document.getElementById('viInqSubmitBtn');

          function setFieldError(inputId, msg) {
            const el = document.getElementById(inputId);
            const err = document.getElementById('err-' + inputId);
            if (el) el.classList.toggle('is-invalid', Boolean(msg));
            if (err) {
              err.textContent = msg || '';
              err.classList.toggle('visible', Boolean(msg));
            }
          }

          function showBanner(msg, type) {
            if (!alertBox) return;
            alertBox.className = 'vi-inq-alert ' + type;
            alertBox.textContent = msg;
            alertBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          }

          // Searchable Country Dropdown
          function renderCountryOptions(filterText) {
            if (!countryDropdown) return;
            const q = String(filterText || '').trim().toLowerCase();
            const matches = q
              ? COUNTRIES.filter(function(c) { return c.toLowerCase().includes(q); })
              : COUNTRIES;

            if (matches.length === 0) {
              countryDropdown.innerHTML = '<div class="vi-country-empty">No matching country found</div>';
              return;
            }
            countryDropdown.innerHTML = matches.map(function(c) {
              return '<button type="button" class="vi-country-opt" role="option" data-country="' + c.replace(/"/g, '&quot;') + '">' + c + '</button>';
            }).join('');
          }

          function openCountries(filterText) {
            if (!countryDropdown || !countryInput) return;
            renderCountryOptions(filterText);
            countryDropdown.classList.add('open');
            countryInput.setAttribute('aria-expanded', 'true');
          }

          function closeCountries() {
            if (!countryDropdown || !countryInput) return;
            countryDropdown.classList.remove('open');
            countryInput.setAttribute('aria-expanded', 'false');
          }

          if (countryInput && countryDropdown) {
            countryInput.addEventListener('focus', function() {
              openCountries(countryInput.value);
            });
            countryInput.addEventListener('input', function() {
              const typed = countryInput.value.trim();
              const exact = COUNTRIES.find(function(c) { return c.toLowerCase() === typed.toLowerCase(); });
              countryValue.value = exact || '';
              setFieldError('viInqCountryInput', '');
              openCountries(typed);
            });
            countryDropdown.addEventListener('mousedown', function(e) {
              const btn = e.target.closest('.vi-country-opt');
              if (!btn) return;
              e.preventDefault();
              const chosen = btn.getAttribute('data-country') || '';
              countryInput.value = chosen;
              countryValue.value = chosen;
              setFieldError('viInqCountryInput', '');
              closeCountries();
            });
            document.addEventListener('click', function(e) {
              if (countryCombo && !countryCombo.contains(e.target)) {
                closeCountries();
              }
            });
          }

          // Dynamic Product Filtering by Selected Category
          function populateProductsForCategory(catSlug) {
            if (!prodSelect) return;
            const found = CATALOG_CATEGORIES.find(function(c) { return c.slug === catSlug; });
            if (!found || !Array.isArray(found.products) || found.products.length === 0) {
              prodSelect.innerHTML = '<option value="">' + (catSlug ? 'No products in this category' : 'Select a Product Category first') + '</option>';
              prodSelect.disabled = true;
              return;
            }
            prodSelect.disabled = false;
            prodSelect.innerHTML = '<option value="">Select Product (' + found.products.length + ' available)</option>' +
              found.products.map(function(p) {
                return '<option value="' + String(p.id).replace(/"/g, '&quot;') + '">' +
                  String(p.name).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;') +
                '</option>';
              }).join('');
          }

          if (catSelect) {
            catSelect.addEventListener('change', function() {
              setFieldError('viInqCategory', '');
              setFieldError('viInqProduct', '');
              populateProductsForCategory(catSelect.value);
            });
          }
          if (prodSelect) {
            prodSelect.addEventListener('change', function() {
              setFieldError('viInqProduct', '');
            });
          }
          if (fullNameInput) fullNameInput.addEventListener('input', function() { setFieldError('viInqFullName', ''); });
          if (emailInput) emailInput.addEventListener('input', function() { setFieldError('viInqEmail', ''); });

          form.addEventListener('submit', async function(e) {
            e.preventDefault();
            if (alertBox) { alertBox.className = 'vi-inq-alert'; alertBox.textContent = ''; }

            const fullName = (fullNameInput?.value || '').trim();
            const email = (emailInput?.value || '').trim();
            const typedCountry = (countryInput?.value || '').trim();
            const matchedCountry = COUNTRIES.find(function(c) { return c.toLowerCase() === typedCountry.toLowerCase(); }) || countryValue.value.trim();
            const categorySlug = (catSelect?.value || '').trim();
            const productId = (prodSelect?.value || '').trim();
            const selectedProdOption = prodSelect && prodSelect.selectedIndex >= 0 ? prodSelect.options[prodSelect.selectedIndex] : null;
            const productName = productId && selectedProdOption ? selectedProdOption.textContent.trim() : '';

            let hasErr = false;
            if (!fullName || fullName.length < 2) {
              setFieldError('viInqFullName', 'Please enter your full name.');
              hasErr = true;
            }
            if (!email || !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)) {
              setFieldError('viInqEmail', 'Please enter a valid business email address.');
              hasErr = true;
            }
            if (!matchedCountry) {
              setFieldError('viInqCountryInput', 'Please select a country from the list.');
              hasErr = true;
            }
            if (!categorySlug) {
              setFieldError('viInqCategory', 'Please choose a product category.');
              hasErr = true;
            }
            if (!productId || !productName) {
              setFieldError('viInqProduct', 'Please select a product name.');
              hasErr = true;
            }

            if (hasErr) {
              showBanner('Please complete all required fields highlighted below before submitting.', 'error');
              return;
            }

            const qtyVal = (document.getElementById('viInqQuantity')?.value || '').trim();
            const unitVal = (document.getElementById('viInqUnit')?.value || '').trim();
            const pkgVal = (document.getElementById('viInqPackaging')?.value || '').trim();
            const portVal = (document.getElementById('viInqPort')?.value || '').trim();
            const reqText = (document.getElementById('viInqRequirements')?.value || '').trim();
            const companyVal = (document.getElementById('viInqCompany')?.value || '').trim();
            const websiteHp = (document.getElementById('viInqWebsite')?.value || '').trim();
            const renderedAtVal = (renderedAtInput?.value || '');

            const origHtml = submitBtn.innerHTML;
            submitBtn.disabled = true;
            submitBtn.textContent = 'Submitting Inquiry...';

            try {
              const resp = await fetch('/api/inquiries', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  sourceType: 'product-page-inquiry',
                  sourceUrl: window.location.pathname,
                  fullName: fullName,
                  companyName: companyVal,
                  email: email,
                  country: matchedCountry,
                  categorySlug: categorySlug,
                  productId: productId,
                  productName: productName,
                  quantity: qtyVal,
                  quantityUnit: unitVal,
                  packagingPreference: pkgVal,
                  destinationPort: portVal,
                  message: reqText,
                  website: websiteHp,
                  formRenderedAt: renderedAtVal,
                }),
              });
              const data = await resp.json();
              if (!resp.ok || !data.success) {
                showBanner(data.error || 'Unable to submit your inquiry at this moment. Please check your details and try again.', 'error');
              } else {
                showBanner(data.message || 'Thank you for your inquiry! Our team has received your request and will review your requirements.', 'success');
                if (typeof window.__viTrackConversion === 'function') {
                  window.__viTrackConversion('generate_lead', data.referenceId || '', {
                    form_type: 'product-page-inquiry',
                    product_name: productName || '',
                    country: matchedCountry || '',
                  });
                }
                form.reset();
                countryValue.value = '';
                populateProductsForCategory('');
                if (renderedAtInput) renderedAtInput.value = String(Date.now());
              }
            } catch (err) {
              showBanner('Network error while submitting your inquiry. Please try again shortly.', 'error');
            } finally {
              submitBtn.disabled = false;
              submitBtn.innerHTML = origHtml;
            }
          });
        })();
      </script>
    </section>
  `;
}
