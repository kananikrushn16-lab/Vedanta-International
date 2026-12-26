import { escapeHtml } from './catalogRenderer.js';
import { ALL_COUNTRIES } from './countriesData.js';

export const CONTACT_PAGE_CSS = `
  <style id="vedanta-contact-page-css">
    /* =========================================================================
       CONTACT US PAGE: BUSINESS INQUIRY FORM + OUR COMPANY DETAILS
       Vedanta International Palette (#DDF3FF, #FFFFFF, #078BC7, #0B3765, #315777, #65C9F2)
       ========================================================================= */
    .vi-cform-section {
      background-color: #FFFFFF;
      padding: 76px 0 80px;
      scroll-margin-top: 84px;
      font-family: var(--font-body, 'Inter', sans-serif);
    }
    .vi-cdetails-section {
      background-color: #DDF3FF;
      border-top: 1px solid #C8E0F0;
      padding: 76px 0 84px;
      scroll-margin-top: 84px;
      font-family: var(--font-body, 'Inter', sans-serif);
    }
    .vi-ch-head {
      text-align: center;
      max-width: 720px;
      margin: 0 auto 42px;
    }
    .vi-ch-title {
      font-family: var(--font-heading, 'Poppins', sans-serif);
      font-size: clamp(28px, 3vw, 38px);
      font-weight: 700;
      color: #0B3765;
      line-height: 1.22;
      margin: 0 0 12px;
    }
    .vi-ch-subtitle {
      font-size: 16px;
      line-height: 1.65;
      color: #315777;
      margin: 0;
    }

    /* Full-Width Form Card */
    .vi-cform-card {
      background-color: #FFFFFF;
      border: 1.5px solid #65C9F2;
      border-radius: 18px;
      padding: 38px;
      box-shadow: 0 14px 36px rgba(11, 55, 101, 0.08);
      max-width: 1080px;
      width: 100%;
      box-sizing: border-box;
      margin: 0 auto;
      scroll-margin-top: 90px;
    }
    @media (max-width: 768px) {
      .vi-cform-section,
      .vi-cdetails-section {
        padding: 54px 0;
      }
      .vi-cform-card {
        padding: 20px;
      }
    }
    .vi-cform-grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 20px 24px;
      width: 100%;
      min-width: 0;
    }
    @media (max-width: 768px) {
      .vi-cform-grid {
        grid-template-columns: minmax(0, 1fr);
        gap: 16px;
      }
    }
    .vi-cf-field {
      display: flex;
      flex-direction: column;
      position: relative;
      min-width: 0;
      max-width: 100%;
    }
    .vi-cf-field-full {
      grid-column: 1 / -1;
    }
    .vi-cf-label {
      font-size: 13.5px;
      font-weight: 600;
      color: #0B3765;
      margin-bottom: 7px;
      display: flex;
      align-items: center;
      gap: 4px;
    }
    .vi-cf-req {
      color: #DC2626;
      font-weight: 700;
    }
    .vi-cf-input-wrap {
      position: relative;
      display: flex;
      align-items: center;
      width: 100%;
      min-width: 0;
    }
    .vi-cf-input-icon {
      position: absolute;
      left: 14px;
      top: 50%;
      transform: translateY(-50%);
      width: 17px;
      height: 17px;
      color: #078BC7;
      pointer-events: none;
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }
    .vi-cf-input-icon svg {
      width: 17px;
      height: 17px;
    }
    .vi-cf-input,
    .vi-cf-textarea {
      width: 100%;
      box-sizing: border-box;
      border: 1.5px solid #C8E0F0;
      border-radius: 11px;
      background-color: #FFFFFF;
      color: #0B3765;
      font-family: inherit;
      font-size: 14.5px;
      transition: border-color 0.2s ease, box-shadow 0.2s ease;
    }
    .vi-cf-input {
      height: 46px;
      padding: 10px 14px 10px 42px;
    }
    .vi-cf-textarea {
      padding: 13px 16px;
      min-height: 130px;
      resize: vertical;
      line-height: 1.6;
    }
    .vi-cf-input:focus,
    .vi-cf-textarea:focus,
    .vi-cf-dial-btn:focus {
      outline: none;
      border-color: #078BC7;
      box-shadow: 0 0 0 3px rgba(7, 139, 199, 0.14);
    }
    .vi-cf-input.is-invalid,
    .vi-cf-textarea.is-invalid,
    .vi-cf-phone-group.is-invalid .vi-cf-dial-btn,
    .vi-cf-phone-group.is-invalid .vi-cf-phone-input {
      border-color: #DC2626;
    }
    .vi-cf-err {
      font-size: 12px;
      color: #DC2626;
      margin-top: 5px;
      display: none;
      font-weight: 500;
    }
    .vi-cf-err.visible {
      display: block;
    }

    /* Searchable Dropdown (Country & Calling Code) */
    .vi-combo-wrap {
      position: relative;
      width: 100%;
    }
    .vi-combo-chevron {
      position: absolute;
      right: 12px;
      top: 50%;
      transform: translateY(-50%);
      color: #315777;
      pointer-events: none;
      display: inline-flex;
    }
    .vi-combo-list {
      position: absolute;
      left: 0;
      right: 0;
      top: calc(100% + 5px);
      background-color: #FFFFFF;
      border: 1.5px solid #65C9F2;
      border-radius: 12px;
      box-shadow: 0 16px 36px rgba(11, 55, 101, 0.18);
      max-height: 250px;
      overflow-y: auto;
      z-index: 80;
      display: none;
    }
    .vi-combo-list.open {
      display: block;
    }
    .vi-combo-opt {
      width: 100%;
      border: none;
      background: transparent;
      padding: 9px 14px;
      text-align: left;
      font-size: 13.5px;
      color: #0B3765;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    .vi-combo-opt:hover,
    .vi-combo-opt:focus {
      background-color: #DDF3FF;
      outline: none;
    }
    .vi-combo-opt-left {
      display: flex;
      align-items: center;
      gap: 8px;
      min-width: 0;
    }
    .vi-combo-opt-name {
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    .vi-combo-opt-dial {
      font-size: 12px;
      font-weight: 700;
      color: #078BC7;
      flex-shrink: 0;
    }
    .vi-combo-empty {
      padding: 12px 14px;
      font-size: 13px;
      color: #315777;
    }

    /* Composite Contact Details (Calling Code Selector + Mobile Number) */
    .vi-cf-phone-group {
      display: flex;
      align-items: stretch;
      gap: 8px;
      position: relative;
      width: 100%;
      min-width: 0;
      max-width: 100%;
    }
    .vi-cf-dial-wrap {
      position: relative;
      flex-shrink: 0;
    }
    .vi-cf-dial-btn {
      height: 46px;
      padding: 0 10px;
      min-width: 96px;
      border: 1.5px solid #C8E0F0;
      border-radius: 11px;
      background-color: #F4FAFF;
      color: #0B3765;
      font-size: 13.5px;
      font-weight: 600;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      transition: border-color 0.2s ease, background-color 0.2s ease;
    }
    .vi-cf-dial-btn:hover:not(:disabled) {
      background-color: #DDF3FF;
      border-color: #65C9F2;
    }
    .vi-cf-dial-btn:disabled {
      cursor: not-allowed;
      opacity: 0.78;
    }
    .vi-cf-dial-dropdown {
      position: absolute;
      left: 0;
      top: calc(100% + 5px);
      width: 280px;
      max-width: 82vw;
      background-color: #FFFFFF;
      border: 1.5px solid #65C9F2;
      border-radius: 12px;
      box-shadow: 0 16px 36px rgba(11, 55, 101, 0.2);
      z-index: 90;
      display: none;
      overflow: hidden;
    }
    .vi-cf-dial-dropdown.open {
      display: block;
    }
    .vi-cf-dial-search {
      width: 100%;
      box-sizing: border-box;
      border: none;
      border-bottom: 1px solid #DDF3FF;
      padding: 10px 12px;
      font-size: 13px;
      color: #0B3765;
      background: #F8FCFF;
    }
    .vi-cf-dial-search:focus {
      outline: none;
    }
    .vi-cf-dial-scroll {
      max-height: 220px;
      overflow-y: auto;
    }
    @media (max-width: 480px) {
      .vi-cf-dial-btn {
        min-width: 84px;
        padding: 0 8px;
        font-size: 13px;
      }
    }
    .vi-cf-phone-input {
      flex: 1;
      min-width: 0;
      height: 46px;
      padding: 10px 14px;
      border: 1.5px solid #C8E0F0;
      border-radius: 11px;
      font-size: 14.5px;
      font-family: inherit;
      color: #0B3765;
      background: #FFFFFF;
      transition: border-color 0.2s ease, box-shadow 0.2s ease;
    }
    .vi-cf-phone-input:focus {
      outline: none;
      border-color: #078BC7;
      box-shadow: 0 0 0 3px rgba(7, 139, 199, 0.14);
    }

    /* Submit & Status */
    .vi-cf-submit-row {
      margin-top: 26px;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 12px;
    }
    .vi-cf-submit-btn {
      width: 100%;
      max-width: 360px;
      padding: 15px 30px;
      border-radius: 12px;
      border: none;
      background-color: #078BC7;
      color: #FFFFFF;
      font-size: 16px;
      font-weight: 700;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 10px;
      box-shadow: 0 10px 24px rgba(7, 139, 199, 0.25);
      transition: background-color 0.2s ease, transform 0.2s ease, box-shadow 0.2s ease;
    }
    .vi-cf-submit-btn:hover:not(:disabled) {
      background-color: #0B3765;
      transform: translateY(-2px);
      box-shadow: 0 14px 28px rgba(11, 55, 101, 0.25);
    }
    .vi-cf-submit-btn:disabled {
      opacity: 0.72;
      cursor: not-allowed;
    }
    .vi-cf-alert {
      display: none;
      padding: 14px 18px;
      border-radius: 12px;
      font-size: 14px;
      font-weight: 500;
      margin-bottom: 22px;
      line-height: 1.55;
    }
    .vi-cf-alert.success {
      display: block;
      background-color: #ECFDF5;
      color: #065F46;
      border: 1.5px solid #6EE7B7;
    }
    .vi-cf-alert.error {
      display: block;
      background-color: #FEF2F2;
      color: #991B1B;
      border: 1.5px solid #FCA5A5;
    }
    .vi-cf-hp {
      position: absolute !important;
      left: -9999px !important;
      width: 1px !important;
      height: 1px !important;
      overflow: hidden !important;
      opacity: 0 !important;
      pointer-events: none !important;
    }

    /* Section 2: Our Company Details (4 Equal Cards) */
    .vi-cd-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 24px;
      align-items: stretch;
    }
    @media (max-width: 1024px) {
      .vi-cd-grid {
        grid-template-columns: repeat(2, minmax(0, 1fr));
      }
    }
    @media (max-width: 640px) {
      .vi-cd-grid {
        grid-template-columns: 1fr;
      }
    }
    .vi-cd-card {
      background-color: #FFFFFF;
      border: 1.5px solid #65C9F2;
      border-radius: 16px;
      padding: 26px 18px;
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      height: 100%;
      min-width: 0;
      box-shadow: 0 8px 24px rgba(11, 55, 101, 0.06);
      transition: transform 0.25s ease, box-shadow 0.25s ease, border-color 0.25s ease;
    }
    .vi-cd-card:hover {
      transform: translateY(-4px);
      box-shadow: 0 14px 32px rgba(11, 55, 101, 0.12);
      border-color: #078BC7;
    }
    .vi-cd-icon-box {
      width: 54px;
      height: 54px;
      border-radius: 14px;
      background-color: #DDF3FF;
      color: #078BC7;
      border: 1px solid #65C9F2;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      margin-bottom: 18px;
      flex-shrink: 0;
    }
    .vi-cd-icon-box svg {
      width: 24px;
      height: 24px;
    }
    .vi-cd-title {
      font-family: var(--font-heading, 'Poppins', sans-serif);
      font-size: 18px;
      font-weight: 700;
      color: #0B3765;
      margin: 0 0 10px;
    }
    .vi-cd-val {
      font-size: 13.5px;
      line-height: 1.6;
      color: #315777;
      margin: 0;
      max-width: 100%;
      overflow-wrap: anywhere;
    }
    .vi-cd-link {
      color: #078BC7;
      font-weight: 600;
      text-decoration: none;
      transition: color 0.2s ease;
    }
    .vi-cd-link:hover {
      color: #0B3765;
      text-decoration: underline;
    }
  </style>
`;

export function renderContactCardIconSvg(iconName = 'mail') {
  const key = String(iconName || 'mail').toLowerCase().trim();
  const icons = {
    mail: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="20" height="16" x="2" y="4" rx="2"></rect><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"></path></svg>`,
    'mail-open': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21.2 8.4c.5.38.8.97.8 1.6v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V10a2 2 0 0 1 .8-1.6l8-6a2 2 0 0 1 2.4 0l8 6Z"></path><path d="m22 10-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 10"></path></svg>`,
    'at-sign': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"></circle><path d="M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-4 8"></path></svg>`,
    phone: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"></path></svg>`,
    'phone-call': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z"></path><path d="M14.05 2a9 9 0 0 1 8 7.94"></path><path d="M14.05 6A5 5 0 0 1 18 10"></path></svg>`,
    smartphone: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect width="14" height="20" x="5" y="2" rx="2" ry="2"></rect><path d="M12 18h.01"></path></svg>`,
    'map-pin': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"></path><circle cx="12" cy="10" r="3"></circle></svg>`,
    'building-2': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z"></path><path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2"></path><path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2"></path><path d="M10 6h4"></path><path d="M10 10h4"></path><path d="M10 14h4"></path><path d="M10 18h4"></path></svg>`,
    globe: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"></path><path d="M2 12h20"></path></svg>`,
    clock: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>`,
    'calendar-clock': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 7.5V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h3.5"></path><path d="M16 2v4"></path><path d="M8 2v4"></path><path d="M3 10h5"></path><circle cx="16" cy="16" r="6"></circle><path d="M16 14v2l1 1"></path></svg>`,
    'calendar-days': `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 2v4"></path><path d="M16 2v4"></path><rect width="18" height="18" x="3" y="4" rx="2"></rect><path d="M3 10h18"></path></svg>`,
  };
  return icons[key] || icons.mail;
}

export function renderContactPageSectionsHtml(contactCfg = {}) {
  const formCfg = contactCfg?.form || {};
  const detailsCfg = contactCfg?.details || {};
  const f = formCfg.fields || {};
  const cs = formCfg.countrySettings || {};
  const cards = detailsCfg.cards || {};

  const priorityNames = Array.isArray(cs.priorityCountries) ? cs.priorityCountries : [];
  const sortedCountries = [...ALL_COUNTRIES].sort((a, b) => {
    const ia = priorityNames.indexOf(a.name);
    const ib = priorityNames.indexOf(b.name);
    if (ia >= 0 && ib >= 0) return ia - ib;
    if (ia >= 0) return -1;
    if (ib >= 0) return 1;
    return a.name.localeCompare(b.name, 'en');
  });

  const defaultDial = String(cs.defaultCallingCode || '+91').trim();
  const initialDialObj = sortedCountries.find((c) => c.dial === defaultDial) || sortedCountries.find((c) => c.code === 'IN') || sortedCountries[0];

  const fieldVisible = (k) => f[k]?.visible !== false;
  const fieldReq = (k, def) => (f[k]?.required !== undefined ? Boolean(f[k].required) : def);
  const star = (isReq) => (isReq ? '<span class="vi-cf-req" aria-hidden="true">*</span>' : '');

  const formHtml = formCfg.enabled === false ? '' : `
    <section id="business-inquiry-form" class="vi-cform-section" data-cms-section="contact-business-form" data-cms-label="Business Inquiry Form">
      <div class="container">
        <div class="vi-ch-head">
          <h2 class="vi-ch-title" data-cms-el="heading">${escapeHtml(formCfg.heading || 'Business Inquiry')}</h2>
          <p class="vi-ch-subtitle" data-cms-el="paragraph" data-cms-p-idx="0">${escapeHtml(formCfg.subtitle || 'Send us your business requirements and we will get back to you soon.')}</p>
        </div>

        <div id="inquiryFormCard" class="vi-cform-card">
          <div id="viContactFormAlert" class="vi-cf-alert" role="status" aria-live="polite"></div>

          <form id="viBusinessInquiryForm" novalidate>
            <div class="vi-cf-hp" aria-hidden="true">
              <label for="viBizWebsite">Leave empty</label>
              <input type="text" id="viBizWebsite" name="website" tabindex="-1" autocomplete="off">
            </div>
            <input type="hidden" id="viBizRenderedAt" name="formRenderedAt" value="">

            <div class="vi-cform-grid">
              ${fieldVisible('fullName') ? `
                <div class="vi-cf-field">
                  <label class="vi-cf-label" for="viBizFullName">
                    <span>${escapeHtml(f.fullName?.label || 'Full Name')}</span>${star(fieldReq('fullName', true))}
                  </label>
                  <div class="vi-cf-input-wrap">
                    <span class="vi-cf-input-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"></path><circle cx="12" cy="7" r="4"></circle></svg></span>
                    <input type="text" id="viBizFullName" name="fullName" class="vi-cf-input" placeholder="${escapeHtml(f.fullName?.placeholder || 'Enter your full name')}" ${fieldReq('fullName', true) ? 'required' : ''}>
                  </div>
                  <span class="vi-cf-err" id="err-viBizFullName"></span>
                </div>
              ` : ''}

              ${fieldVisible('country') ? `
                <div class="vi-cf-field">
                  <label class="vi-cf-label" for="viBizCountryInput">
                    <span>${escapeHtml(f.country?.label || 'Country')}</span>${star(fieldReq('country', true))}
                  </label>
                  <div class="vi-combo-wrap" id="viBizCountryCombo">
                    <div class="vi-cf-input-wrap">
                      <span class="vi-cf-input-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"></circle><path d="M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20"></path><path d="M2 12h20"></path></svg></span>
                      <input
                        type="text"
                        id="viBizCountryInput"
                        class="vi-cf-input"
                        placeholder="${escapeHtml(f.country?.placeholder || 'Search and select your country...')}"
                        autocomplete="off"
                        role="combobox"
                        aria-expanded="false"
                        aria-autocomplete="list"
                        ${cs.searchable === false ? 'readonly' : ''}
                        ${fieldReq('country', true) ? 'required' : ''}
                      >
                      <span class="vi-combo-chevron">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 12 15 18 9"></polyline></svg>
                      </span>
                    </div>
                    <input type="hidden" id="viBizCountryVal" name="country" value="">
                    <div class="vi-combo-list" id="viBizCountryList" role="listbox"></div>
                  </div>
                  <span class="vi-cf-err" id="err-viBizCountryInput"></span>
                </div>
              ` : ''}

              ${fieldVisible('companyName') ? `
                <div class="vi-cf-field">
                  <label class="vi-cf-label" for="viBizCompany">
                    <span>${escapeHtml(f.companyName?.label || 'Company Name')}</span>${star(fieldReq('companyName', false))}
                  </label>
                  <div class="vi-cf-input-wrap">
                    <span class="vi-cf-input-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z"></path><path d="M10 6h4"></path><path d="M10 10h4"></path><path d="M10 14h4"></path></svg></span>
                    <input type="text" id="viBizCompany" name="companyName" class="vi-cf-input" placeholder="${escapeHtml(f.companyName?.placeholder || 'Enter your company name (optional)')}" ${fieldReq('companyName', false) ? 'required' : ''}>
                  </div>
                  <span class="vi-cf-err" id="err-viBizCompany"></span>
                </div>
              ` : ''}

              ${fieldVisible('email') ? `
                <div class="vi-cf-field">
                  <label class="vi-cf-label" for="viBizEmail">
                    <span>${escapeHtml(f.email?.label || 'Email Address')}</span>${star(fieldReq('email', true))}
                  </label>
                  <div class="vi-cf-input-wrap">
                    <span class="vi-cf-input-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect width="20" height="16" x="2" y="4" rx="2"></rect><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"></path></svg></span>
                    <input type="email" id="viBizEmail" name="email" class="vi-cf-input" placeholder="${escapeHtml(f.email?.placeholder || 'name@company.com')}" ${fieldReq('email', true) ? 'required' : ''}>
                  </div>
                  <span class="vi-cf-err" id="err-viBizEmail"></span>
                </div>
              ` : ''}

              ${fieldVisible('phone') ? `
                <div class="vi-cf-field">
                  <label class="vi-cf-label" for="viBizPhoneNumber">
                    <span>${escapeHtml(f.phone?.label || 'Contact Details')}</span>${star(fieldReq('phone', true))}
                  </label>
                  <div class="vi-cf-phone-group" id="viBizPhoneGroup">
                    <div class="vi-cf-dial-wrap" id="viBizDialWrap">
                      <button
                        type="button"
                        id="viBizDialBtn"
                        class="vi-cf-dial-btn"
                        aria-haspopup="listbox"
                        aria-expanded="false"
                        ${cs.allowManualCallingCode === false ? 'disabled' : ''}
                      >
                        <span id="viBizDialDisplay">${escapeHtml(initialDialObj ? `${initialDialObj.flag} ${initialDialObj.dial}` : '+91')}</span>
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="6 9 12 15 18 9"></polyline></svg>
                      </button>
                      <input type="hidden" id="viBizPhoneCodeVal" name="phoneCode" value="${escapeHtml(initialDialObj?.dial || '+91')}">
                      <div class="vi-cf-dial-dropdown" id="viBizDialDropdown">
                        <input type="text" id="viBizDialSearch" class="vi-cf-dial-search" placeholder="Search country or +code...">
                        <div class="vi-cf-dial-scroll" id="viBizDialList" role="listbox"></div>
                      </div>
                    </div>
                    <input
                      type="tel"
                      id="viBizPhoneNumber"
                      name="phoneNumber"
                      class="vi-cf-phone-input"
                      placeholder="${escapeHtml(f.phone?.placeholder || 'Enter mobile number')}"
                      inputmode="tel"
                      ${fieldReq('phone', true) ? 'required' : ''}
                    >
                  </div>
                  <span class="vi-cf-err" id="err-viBizPhoneNumber"></span>
                </div>
              ` : ''}

              ${fieldVisible('productName') ? `
                <div class="vi-cf-field">
                  <label class="vi-cf-label" for="viBizProductName">
                    <span>${escapeHtml(f.productName?.label || 'Product Name')}</span>${star(fieldReq('productName', true))}
                  </label>
                  <div class="vi-cf-input-wrap">
                    <span class="vi-cf-input-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M16.5 9.4 7.55 4.24"></path><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"></path><polyline points="3.29 7 12 12 20.71 7"></polyline></svg></span>
                    <input type="text" id="viBizProductName" name="productName" class="vi-cf-input" placeholder="${escapeHtml(f.productName?.placeholder || 'e.g. Cumin Seeds, 1121 Basmati Rice, Chickpeas')}" ${fieldReq('productName', true) ? 'required' : ''}>
                  </div>
                  <span class="vi-cf-err" id="err-viBizProductName"></span>
                </div>
              ` : ''}

              ${fieldVisible('additionalDetails') ? `
                <div class="vi-cf-field vi-cf-field-full">
                  <label class="vi-cf-label" for="viBizAdditionalDetails">
                    <span>${escapeHtml(f.additionalDetails?.label || 'Additional Details')}</span>${star(fieldReq('additionalDetails', false))}
                  </label>
                  <textarea id="viBizAdditionalDetails" name="additionalDetails" rows="5" class="vi-cf-textarea" placeholder="${escapeHtml(f.additionalDetails?.placeholder || 'Share required quantity, packaging preferences, destination port, or specific business requirements...')}" ${fieldReq('additionalDetails', false) ? 'required' : ''}></textarea>
                  <span class="vi-cf-err" id="err-viBizAdditionalDetails"></span>
                </div>
              ` : ''}
            </div>

            <div class="vi-cf-submit-row">
              <button type="submit" id="viBizSubmitBtn" class="vi-cf-submit-btn" data-cms-el="button" data-cms-btn-idx="0">
                <span>${escapeHtml(formCfg.submitButtonText || 'Submit Business Inquiry')}</span>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true">
                  <line x1="22" y1="2" x2="11" y2="13"></line>
                  <polygon points="22 2 15 22 11 13 2 9 22 2"></polygon>
                </svg>
              </button>
            </div>
          </form>
        </div>
      </div>

      <script>
        (function() {
          const COUNTRIES = ${JSON.stringify(sortedCountries)};
          const FORM_CFG = ${JSON.stringify({
            autoSelectCallingCode: cs.autoSelectCallingCode !== false,
            allowManualCallingCode: cs.allowManualCallingCode !== false,
            defaultCountry: String(cs.defaultCountry || ''),
            defaultCallingCode: String(cs.defaultCallingCode || '+91'),
            successMessage: String(formCfg.successMessage || ''),
            fields: {
              fullName: { visible: fieldVisible('fullName'), required: fieldReq('fullName', true), label: f.fullName?.label || 'Full Name' },
              country: { visible: fieldVisible('country'), required: fieldReq('country', true), label: f.country?.label || 'Country' },
              companyName: { visible: fieldVisible('companyName'), required: fieldReq('companyName', false), label: f.companyName?.label || 'Company Name' },
              email: { visible: fieldVisible('email'), required: fieldReq('email', true), label: f.email?.label || 'Email Address' },
              phone: { visible: fieldVisible('phone'), required: fieldReq('phone', true), label: f.phone?.label || 'Contact Details' },
              productName: { visible: fieldVisible('productName'), required: fieldReq('productName', true), label: f.productName?.label || 'Product Name' },
              additionalDetails: { visible: fieldVisible('additionalDetails'), required: fieldReq('additionalDetails', false), label: f.additionalDetails?.label || 'Additional Details' },
            },
          })};

          const form = document.getElementById('viBusinessInquiryForm');
          if (!form) return;

          const renderedAt = document.getElementById('viBizRenderedAt');
          if (renderedAt) renderedAt.value = String(Date.now());

          const alertBox = document.getElementById('viContactFormAlert');
          const countryInput = document.getElementById('viBizCountryInput');
          const countryVal = document.getElementById('viBizCountryVal');
          const countryList = document.getElementById('viBizCountryList');
          const countryCombo = document.getElementById('viBizCountryCombo');

          const dialWrap = document.getElementById('viBizDialWrap');
          const dialBtn = document.getElementById('viBizDialBtn');
          const dialDisplay = document.getElementById('viBizDialDisplay');
          const dialVal = document.getElementById('viBizPhoneCodeVal');
          const dialDropdown = document.getElementById('viBizDialDropdown');
          const dialSearch = document.getElementById('viBizDialSearch');
          const dialList = document.getElementById('viBizDialList');

          const productInput = document.getElementById('viBizProductName');
          const submitBtn = document.getElementById('viBizSubmitBtn');

          let manualDialOverride = false;
          let lastSubmittedKey = '';
          let lastSubmittedTime = 0;

          // URL ?product=... prefill support
          let hasProductPrefill = false;
          try {
            const qProd = new URLSearchParams(window.location.search).get('product');
            if (qProd && productInput && !productInput.value) {
              productInput.value = qProd;
              hasProductPrefill = true;
            }
          } catch {}

          // Direct scroll & focus when arriving via "Inquire Now" (#business-inquiry-form) or product inquiry link
          const curHash = String(window.location.hash || '').toLowerCase();
          if (curHash === '#business-inquiry-form' || curHash === '#inquiryformcard' || hasProductPrefill) {
            requestAnimationFrame(() => {
              setTimeout(() => {
                if (typeof window.__viScrollAndFocusInquiryForm === 'function') {
                  window.__viScrollAndFocusInquiryForm();
                } else {
                  const sec = document.getElementById('business-inquiry-form') || document.getElementById('inquiryFormCard');
                  if (sec) {
                    const header = document.querySelector('.site-header');
                    const offset = header ? Math.ceil(header.getBoundingClientRect().height) + 12 : 84;
                    window.scrollTo({ top: Math.max(0, sec.getBoundingClientRect().top + window.scrollY - offset), behavior: 'smooth' });
                  }
                  const firstInput = document.getElementById('viBizFullName');
                  if (firstInput) {
                    try { firstInput.focus({ preventScroll: true }); } catch {}
                  }
                }
              }, 80);
            });
          }

          function setErr(fieldDomId, msg) {
            const inp = document.getElementById(fieldDomId);
            const err = document.getElementById('err-' + fieldDomId);
            if (inp) inp.classList.toggle('is-invalid', Boolean(msg));
            if (fieldDomId === 'viBizPhoneNumber') {
              const pg = document.getElementById('viBizPhoneGroup');
              if (pg) pg.classList.toggle('is-invalid', Boolean(msg));
            }
            if (err) {
              err.textContent = msg || '';
              err.classList.toggle('visible', Boolean(msg));
            }
          }

          function showBanner(msg, type) {
            if (!alertBox) return;
            alertBox.className = 'vi-cf-alert ' + type;
            alertBox.textContent = msg;
            alertBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
          }

          function setSelectedDial(countryObj) {
            if (!countryObj || !dialVal || !dialDisplay) return;
            dialVal.value = countryObj.dial;
            dialDisplay.textContent = countryObj.flag + ' ' + countryObj.dial;
            setErr('viBizPhoneNumber', '');
          }

          function renderCountryDropdown(q) {
            if (!countryList) return;
            const term = String(q || '').trim().toLowerCase();
            const matches = term
              ? COUNTRIES.filter(function(c) { return c.name.toLowerCase().includes(term) || c.code.toLowerCase().includes(term); })
              : COUNTRIES;
            if (!matches.length) {
              countryList.innerHTML = '<div class="vi-combo-empty">No matching country found</div>';
              return;
            }
            countryList.innerHTML = matches.map(function(c) {
              return '<button type="button" class="vi-combo-opt" role="option" data-name="' + c.name.replace(/"/g, '&quot;') + '">' +
                '<span class="vi-combo-opt-left"><span>' + c.flag + '</span><span class="vi-combo-opt-name">' + c.name + '</span></span>' +
                '<span class="vi-combo-opt-dial">' + c.dial + '</span>' +
              '</button>';
            }).join('');
          }

          function renderDialDropdown(q) {
            if (!dialList) return;
            const term = String(q || '').trim().toLowerCase();
            const matches = term
              ? COUNTRIES.filter(function(c) { return c.name.toLowerCase().includes(term) || c.dial.includes(term) || c.code.toLowerCase().includes(term); })
              : COUNTRIES;
            if (!matches.length) {
              dialList.innerHTML = '<div class="vi-combo-empty">No calling code found</div>';
              return;
            }
            dialList.innerHTML = matches.map(function(c) {
              return '<button type="button" class="vi-combo-opt" role="option" data-code="' + c.code + '">' +
                '<span class="vi-combo-opt-left"><span>' + c.flag + '</span><span class="vi-combo-opt-name">' + c.name + '</span></span>' +
                '<span class="vi-combo-opt-dial">' + c.dial + '</span>' +
              '</button>';
            }).join('');
          }

          function selectCountry(cObj) {
            if (!cObj || !countryInput || !countryVal) return;
            countryInput.value = cObj.name;
            countryVal.value = cObj.name;
            setErr('viBizCountryInput', '');
            if (FORM_CFG.autoSelectCallingCode && !manualDialOverride) {
              setSelectedDial(cObj);
            }
          }

          if (FORM_CFG.defaultCountry) {
            const defC = COUNTRIES.find(function(c) { return c.name.toLowerCase() === FORM_CFG.defaultCountry.toLowerCase(); });
            if (defC) selectCountry(defC);
          }

          if (countryInput && countryList) {
            countryInput.addEventListener('focus', function() {
              renderCountryDropdown(countryInput.hasAttribute('readonly') ? '' : countryInput.value);
              countryList.classList.add('open');
              countryInput.setAttribute('aria-expanded', 'true');
            });
            countryInput.addEventListener('input', function() {
              const typed = countryInput.value.trim();
              const exact = COUNTRIES.find(function(c) { return c.name.toLowerCase() === typed.toLowerCase(); });
              countryVal.value = exact ? exact.name : '';
              if (exact && FORM_CFG.autoSelectCallingCode && !manualDialOverride) {
                setSelectedDial(exact);
              }
              setErr('viBizCountryInput', '');
              renderCountryDropdown(typed);
              countryList.classList.add('open');
            });
            countryList.addEventListener('mousedown', function(e) {
              const opt = e.target.closest('.vi-combo-opt');
              if (!opt) return;
              e.preventDefault();
              const chosen = opt.getAttribute('data-name') || '';
              const obj = COUNTRIES.find(function(c) { return c.name === chosen; });
              if (obj) selectCountry(obj);
              countryList.classList.remove('open');
              countryInput.setAttribute('aria-expanded', 'false');
            });
          }

          if (dialBtn && dialDropdown && dialList) {
            dialBtn.addEventListener('click', function() {
              if (!FORM_CFG.allowManualCallingCode) return;
              const isOpen = dialDropdown.classList.toggle('open');
              dialBtn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
              if (isOpen) {
                renderDialDropdown('');
                if (dialSearch) { dialSearch.value = ''; dialSearch.focus(); }
              }
            });
            if (dialSearch) {
              dialSearch.addEventListener('input', function() {
                renderDialDropdown(dialSearch.value);
              });
            }
            dialList.addEventListener('mousedown', function(e) {
              const opt = e.target.closest('.vi-combo-opt');
              if (!opt) return;
              e.preventDefault();
              const iso = opt.getAttribute('data-code');
              const obj = COUNTRIES.find(function(c) { return c.code === iso; });
              if (obj) {
                manualDialOverride = true;
                setSelectedDial(obj);
              }
              dialDropdown.classList.remove('open');
              dialBtn.setAttribute('aria-expanded', 'false');
            });
          }

          document.addEventListener('click', function(e) {
            if (countryCombo && !countryCombo.contains(e.target) && countryList) {
              countryList.classList.remove('open');
              if (countryInput) countryInput.setAttribute('aria-expanded', 'false');
            }
            if (dialWrap && !dialWrap.contains(e.target) && dialDropdown) {
              dialDropdown.classList.remove('open');
              if (dialBtn) dialBtn.setAttribute('aria-expanded', 'false');
            }
          });

          ['viBizFullName', 'viBizCompany', 'viBizEmail', 'viBizPhoneNumber', 'viBizProductName', 'viBizAdditionalDetails'].forEach(function(id) {
            const el = document.getElementById(id);
            if (el) el.addEventListener('input', function() { setErr(id, ''); });
          });

          let submitting = false;
          form.addEventListener('submit', async function(e) {
            e.preventDefault();
            if (submitting) return;
            if (alertBox) { alertBox.className = 'vi-cf-alert'; alertBox.textContent = ''; }

            const getVal = function(id) { return (document.getElementById(id)?.value || '').trim(); };
            const fullName = getVal('viBizFullName');
            const typedCountry = getVal('viBizCountryInput');
            const matchedCountryObj = COUNTRIES.find(function(c) { return c.name.toLowerCase() === typedCountry.toLowerCase(); });
            const country = matchedCountryObj ? matchedCountryObj.name : getVal('viBizCountryVal');
            const companyName = getVal('viBizCompany');
            const email = getVal('viBizEmail');
            const phoneCode = getVal('viBizPhoneCodeVal') || '+91';
            const phoneNumber = getVal('viBizPhoneNumber');
            const phoneDigits = phoneNumber.replace(/\\D/g, '');
            const productName = getVal('viBizProductName');
            const additionalDetails = getVal('viBizAdditionalDetails');

            let hasErr = false;
            if (FORM_CFG.fields.fullName.visible && FORM_CFG.fields.fullName.required && (!fullName || fullName.length < 2)) {
              setErr('viBizFullName', 'Please enter your Full Name.');
              hasErr = true;
            }
            if (FORM_CFG.fields.country.visible && FORM_CFG.fields.country.required && !country) {
              setErr('viBizCountryInput', 'Please select a country from the list.');
              hasErr = true;
            }
            if (FORM_CFG.fields.companyName.visible && FORM_CFG.fields.companyName.required && !companyName) {
              setErr('viBizCompany', 'Please enter your Company Name.');
              hasErr = true;
            }
            if (FORM_CFG.fields.email.visible) {
              if (FORM_CFG.fields.email.required && !email) {
                setErr('viBizEmail', 'Please enter your Email Address.');
                hasErr = true;
              } else if (email && !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)) {
                setErr('viBizEmail', 'Please enter a valid Email Address format.');
                hasErr = true;
              }
            }
            if (FORM_CFG.fields.phone.visible) {
              if (FORM_CFG.fields.phone.required && (!/^\\+\\d{1,4}$/.test(phoneCode) || phoneDigits.length < 6 || phoneDigits.length > 15)) {
                setErr('viBizPhoneNumber', 'Enter a valid international mobile number (6 to 15 digits).');
                hasErr = true;
              } else if (phoneNumber && (phoneDigits.length < 6 || phoneDigits.length > 15)) {
                setErr('viBizPhoneNumber', 'Enter a valid mobile number (6 to 15 digits).');
                hasErr = true;
              }
            }
            if (FORM_CFG.fields.productName.visible && FORM_CFG.fields.productName.required && !productName) {
              setErr('viBizProductName', 'Please enter the Product Name.');
              hasErr = true;
            }
            if (FORM_CFG.fields.additionalDetails.visible && FORM_CFG.fields.additionalDetails.required && !additionalDetails) {
              setErr('viBizAdditionalDetails', 'Please enter Additional Details.');
              hasErr = true;
            }

            if (hasErr) {
              showBanner('Please review the highlighted required fields before submitting.', 'error');
              return;
            }

            const sigKey = (email + '|' + phoneDigits + '|' + productName).toLowerCase();
            if (sigKey === lastSubmittedKey && Date.now() - lastSubmittedTime < 30000) {
              showBanner('Your inquiry was just submitted. Please wait before sending a duplicate request.', 'error');
              return;
            }

            submitting = true;
            const origHtml = submitBtn.innerHTML;
            submitBtn.disabled = true;
            submitBtn.textContent = 'Submitting Business Inquiry...';

            try {
              const resp = await fetch('/api/inquiries', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  sourceType: 'contact-business-inquiry',
                  sourceUrl: window.location.pathname,
                  fullName: fullName,
                  country: country,
                  companyName: companyName,
                  email: email,
                  phoneCode: phoneCode,
                  phoneNumber: phoneNumber,
                  productName: productName,
                  additionalDetails: additionalDetails,
                  message: additionalDetails,
                  website: getVal('viBizWebsite'),
                  formRenderedAt: getVal('viBizRenderedAt'),
                }),
              });
              const data = await resp.json();
              if (!resp.ok || !data.success) {
                showBanner(data.error || 'Failed to submit inquiry. Please verify your information and try again.', 'error');
              } else {
                lastSubmittedKey = sigKey;
                lastSubmittedTime = Date.now();
                form.querySelectorAll('.is-invalid').forEach(function(el) { el.classList.remove('is-invalid'); });
                form.querySelectorAll('.vi-cf-err.visible').forEach(function(el) { el.textContent = ''; el.classList.remove('visible'); });
                showBanner(data.message || FORM_CFG.successMessage || 'Thank you for your business inquiry! Our team has received your requirements and will get back to you soon.', 'success');
                if (typeof window.__viTrackConversion === 'function') {
                  window.__viTrackConversion('generate_lead', data.referenceId || '', {
                    form_type: 'contact-business-inquiry',
                    product_name: productName || '',
                    country: country || '',
                  });
                }
                form.reset();
                manualDialOverride = false;
                if (countryVal) countryVal.value = '';
                const resetDialObj = COUNTRIES.find(function(c) { return c.dial === FORM_CFG.defaultCallingCode; }) || COUNTRIES[0];
                if (resetDialObj) setSelectedDial(resetDialObj);
                if (renderedAt) renderedAt.value = String(Date.now());
              }
            } catch (err) {
              showBanner('Unable to reach server. Your inquiry was not submitted — please check your connection and try again.', 'error');
            } finally {
              submitting = false;
              submitBtn.disabled = false;
              submitBtn.innerHTML = origHtml;
            }
          });
        })();
      </script>
    </section>
  `;

  const emailCard = cards.email || {};
  const phoneCard = cards.phone || {};
  const addressCard = cards.address || {};
  const hoursCard = cards.hours || {};

  const emailStr = String(emailCard.value || 'info@vedantainternational.com').trim();
  const phoneStr = String(phoneCard.value || '+91 63559 25557').trim();
  const phoneCleanHref = phoneStr.replace(/[^+\d]/g, '');
  const addressStr = String(addressCard.value || 'Ahmedabad, Gujarat').trim();
  const mapsHref = addressCard.mapUrl
    ? String(addressCard.mapUrl).trim()
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(addressStr)}`;
  const hoursStr = String(hoursCard.value || 'Mon – Sat: 09:00 AM – 06:00 PM IST').trim();

  const cardHtmlList = [
    emailCard.visible !== false ? `
      <article class="vi-cd-card" data-cms-node="contact-card-email" data-cms-label="Email Address Card">
        <div class="vi-cd-icon-box">${renderContactCardIconSvg(emailCard.icon || 'mail')}</div>
        <h3 class="vi-cd-title">${escapeHtml(emailCard.title || 'Email Address')}</h3>
        <p class="vi-cd-val">
          <a href="mailto:${escapeHtml(emailStr)}" class="vi-cd-link">${escapeHtml(emailStr)}</a>
        </p>
      </article>
    ` : '',
    phoneCard.visible !== false ? `
      <article class="vi-cd-card" data-cms-node="contact-card-phone" data-cms-label="Phone Number Card">
        <div class="vi-cd-icon-box">${renderContactCardIconSvg(phoneCard.icon || 'phone')}</div>
        <h3 class="vi-cd-title">${escapeHtml(phoneCard.title || 'Phone Number')}</h3>
        <p class="vi-cd-val">
          ${phoneCleanHref.length >= 6
            ? `<a href="tel:${escapeHtml(phoneCleanHref)}" class="vi-cd-link">${escapeHtml(phoneStr)}</a>`
            : `<a href="tel:${escapeHtml(phoneStr.replace(/\s+/g, ''))}" class="vi-cd-link">${escapeHtml(phoneStr)}</a>`}
        </p>
      </article>
    ` : '',
    addressCard.visible !== false ? `
      <article class="vi-cd-card" data-cms-node="contact-card-address" data-cms-label="Office Address Card">
        <div class="vi-cd-icon-box">${renderContactCardIconSvg(addressCard.icon || 'map-pin')}</div>
        <h3 class="vi-cd-title">${escapeHtml(addressCard.title || 'Office Address')}</h3>
        <p class="vi-cd-val">
          <a href="${escapeHtml(mapsHref)}" target="_blank" rel="noopener noreferrer" class="vi-cd-link">${escapeHtml(addressStr)}</a>
        </p>
      </article>
    ` : '',
    hoursCard.visible !== false ? `
      <article class="vi-cd-card" data-cms-node="contact-card-hours" data-cms-label="Business Hours Card">
        <div class="vi-cd-icon-box">${renderContactCardIconSvg(hoursCard.icon || 'clock')}</div>
        <h3 class="vi-cd-title">${escapeHtml(hoursCard.title || 'Business Hours')}</h3>
        <p class="vi-cd-val">${escapeHtml(hoursStr)}</p>
      </article>
    ` : '',
  ].filter(Boolean).join('');

  const detailsHtml = detailsCfg.enabled === false ? '' : `
    <section id="company-details" class="vi-cdetails-section" data-cms-section="contact-company-details" data-cms-label="Our Company Details">
      <div class="container">
        <div class="vi-ch-head">
          <h2 class="vi-ch-title" data-cms-el="heading">${escapeHtml(detailsCfg.heading || 'Contact Information')}</h2>
        </div>
        <div class="vi-cd-grid">
          ${cardHtmlList}
        </div>
      </div>
    </section>
  `;

  return `${formHtml}\n${detailsHtml}`;
}
