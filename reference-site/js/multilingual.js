/**
 * VEDANTA INTERNATIONAL - MULTILINGUAL LANGUAGE SELECTOR SYSTEM
 * Handles 21 Languages, Live Instant Search, Flags, RTL Layout Mode, and UI Translation
 */

(function () {
  'use strict';

  // Base path resolution for root vs subdirectories (e.g. blog/*.html)
  function getBasePath() {
    const isSubfolder = window.location.pathname.includes('/blog/') || 
                        document.querySelector('link[href*="../css/"]') !== null ||
                        document.querySelector('script[src*="../js/"]') !== null;
    return isSubfolder ? '../' : './';
  }

  // Get saved language or fallback to 'en'
  function getCurrentLangId() {
    try {
      const saved = localStorage.getItem('vi_selected_lang');
      if (saved && typeof VI_TRANSLATIONS !== 'undefined' && VI_TRANSLATIONS[saved]) {
        return saved;
      }
    } catch (e) {
      console.warn('LocalStorage access error:', e);
    }
    return 'en';
  }

  // Find metadata for a language
  function getLangMeta(langId) {
    if (typeof VI_LANGUAGES !== 'undefined' && Array.isArray(VI_LANGUAGES)) {
      const found = VI_LANGUAGES.find(function (l) { return l.id === langId; });
      if (found) return found;
    }
    return { id: 'en', code: 'EN', name: 'English', native: 'English', flag: 'assets/flags/gb.svg', dir: 'ltr' };
  }

  // Apply translation dictionary to DOM elements
  function translateDOM(langId) {
    if (typeof VI_TRANSLATIONS === 'undefined' || !VI_TRANSLATIONS[langId]) {
      return;
    }

    const dict = VI_TRANSLATIONS[langId];

    // 1. Elements with explicit data-i18n attribute
    const i18nElements = document.querySelectorAll('[data-i18n]');
    i18nElements.forEach(function (el) {
      const key = el.getAttribute('data-i18n');
      if (key && dict[key] !== undefined) {
        // If element has a .highlight child, preserve or replace cleanly
        if (el.querySelector('.highlight') && dict[key].includes('<span')) {
          el.innerHTML = dict[key];
        } else {
          el.textContent = dict[key];
        }
      }
    });

    // 2. Elements with data-i18n-attr (e.g. placeholder:lang_search_placeholder)
    const attrElements = document.querySelectorAll('[data-i18n-attr]');
    attrElements.forEach(function (el) {
      const spec = el.getAttribute('data-i18n-attr');
      if (spec) {
        const parts = spec.split(':');
        const attrName = parts[0];
        const key = parts[1];
        if (attrName && key && dict[key] !== undefined) {
          el.setAttribute(attrName, dict[key]);
        }
      }
    });

    // 3. Fallback translation for standard navigation links if not marked with data-i18n
    const navMapping = {
      'index.html': 'nav_home',
      'about.html': 'nav_about',
      'certificates.html': 'nav_certificates',
      'product.html': 'nav_product',
      'products.html': 'nav_product',
      'blog.html': 'nav_blog',
      'contact.html': 'nav_contact'
    };

    document.querySelectorAll('.main-nav .nav-link').forEach(function (link) {
      if (!link.hasAttribute('data-i18n')) {
        const href = (link.getAttribute('href') || '').split('/').pop();
        const key = navMapping[href];
        if (key && dict[key]) {
          link.textContent = dict[key];
        }
      }
    });

    // Fallback translation for Header CTA Inquire Now button
    document.querySelectorAll('.btn-header-cta').forEach(function (btn) {
      if (!btn.hasAttribute('data-i18n') && dict['nav_inquire']) {
        btn.textContent = dict['nav_inquire'];
      }
    });
  }

  // Set direction and language on root document
  function setDocumentLocale(langMeta) {
    const isRTL = langMeta.dir === 'rtl';
    document.documentElement.lang = langMeta.id;
    document.documentElement.dir = isRTL ? 'rtl' : 'ltr';

    if (isRTL) {
      document.documentElement.classList.add('rtl-mode');
      if (document.body) document.body.classList.add('rtl-mode');
    } else {
      document.documentElement.classList.remove('rtl-mode');
      if (document.body) document.body.classList.remove('rtl-mode');
    }
  }

  // Main UI Component Controller
  function initLanguageSelector() {
    if (typeof VI_LANGUAGES === 'undefined') {
      console.warn('VI_LANGUAGES not loaded.');
      return;
    }

    const basePath = getBasePath();
    let currentLangId = getCurrentLangId();
    let currentMeta = getLangMeta(currentLangId);

    // Ensure document locale matches initially
    setDocumentLocale(currentMeta);

    // Locate or create wrapper
    let wrapper = document.getElementById('langSelectorWrapper');
    if (!wrapper) {
      // Find where to inject: immediately AFTER .btn-header-cta in .main-nav
      const headerCta = document.querySelector('.main-nav .btn-header-cta');
      if (!headerCta) {
        console.warn('Header CTA not found for language selector placement.');
        return;
      }

      // Check if already in header-action-group
      let parentGroup = headerCta.closest('.header-action-group');
      if (!parentGroup) {
        parentGroup = document.createElement('div');
        parentGroup.className = 'header-action-group';
        headerCta.parentNode.insertBefore(parentGroup, headerCta);
        parentGroup.appendChild(headerCta);
      }

      wrapper = document.createElement('div');
      wrapper.className = 'lang-selector-wrapper';
      wrapper.id = 'langSelectorWrapper';
      parentGroup.appendChild(wrapper);
    }

    // Build the Language Selector DOM
    wrapper.innerHTML = `
      <button type="button" class="lang-selector-btn" id="langSelectorBtn" aria-haspopup="listbox" aria-expanded="false" aria-label="Select Language">
        <svg class="lang-globe-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="10"></circle>
          <line x1="2" y1="12" x2="22" y2="12"></line>
          <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path>
        </svg>
        <img class="lang-current-flag" id="langCurrentFlag" src="${basePath}${currentMeta.flag}" alt="${currentMeta.name}" width="18" height="18">
        <span class="lang-current-code" id="langCurrentCode">${currentMeta.code}</span>
        <svg class="lang-chevron-icon" id="langChevronIcon" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <polyline points="6 9 12 15 18 9"></polyline>
        </svg>
      </button>

      <div class="lang-dropdown-panel" id="langDropdownPanel" role="dialog" aria-modal="false" aria-label="Language options" style="display: none;">
        <div class="lang-dropdown-header">
          <div class="lang-dropdown-title-row">
            <span class="lang-dropdown-title" data-i18n="lang_select_title">Select Your Language</span>
            <span class="lang-count-badge">21 Languages</span>
          </div>
          <div class="lang-search-wrapper">
            <svg class="lang-search-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <circle cx="11" cy="11" r="8"></circle>
              <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
            </svg>
            <input type="text" class="lang-search-input" id="langSearchInput" placeholder="Search language..." data-i18n-attr="placeholder:lang_search_placeholder" aria-label="Search language" autocomplete="off" spellcheck="false">
            <button type="button" class="lang-search-clear" id="langSearchClear" aria-label="Clear search" style="display: none;">&times;</button>
          </div>
        </div>

        <ul class="lang-options-list" id="langOptionsList" role="listbox">
          ${VI_LANGUAGES.map(function (lang) {
            const isActive = lang.id === currentLangId;
            return `
              <li class="lang-option ${isActive ? 'active' : ''}" role="option" aria-selected="${isActive ? 'true' : 'false'}" data-lang-id="${lang.id}" data-lang-name="${lang.name.toLowerCase()}" data-lang-native="${lang.native.toLowerCase()}" data-lang-code="${lang.code.toLowerCase()}">
                <div class="lang-option-left">
                  <img class="lang-flag-img" src="${basePath}${lang.flag}" alt="${lang.name}" width="20" height="20" loading="lazy">
                  <div class="lang-option-names">
                    <span class="lang-native-name">${lang.native}</span>
                    <span class="lang-eng-name">${lang.name}</span>
                  </div>
                </div>
                <div class="lang-option-right">
                  <span class="lang-code-pill">${lang.code}</span>
                  <svg class="lang-check-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <polyline points="20 6 9 17 4 12"></polyline>
                  </svg>
                </div>
              </li>
            `;
          }).join('')}
        </ul>

        <div class="lang-no-match" id="langNoMatch" style="display: none;" data-i18n="lang_no_match">No language found</div>
      </div>
    `;

    // Elements
    const btn = document.getElementById('langSelectorBtn');
    const panel = document.getElementById('langDropdownPanel');
    const searchInput = document.getElementById('langSearchInput');
    const searchClear = document.getElementById('langSearchClear');
    const optionsList = document.getElementById('langOptionsList');
    const noMatch = document.getElementById('langNoMatch');
    const currentFlag = document.getElementById('langCurrentFlag');
    const currentCode = document.getElementById('langCurrentCode');
    const chevron = document.getElementById('langChevronIcon');

    let isDropdownOpen = false;

    function openDropdown() {
      isDropdownOpen = true;
      panel.style.display = 'flex';
      btn.setAttribute('aria-expanded', 'true');
      btn.classList.add('active');
      searchInput.value = '';
      searchClear.style.display = 'none';
      filterLanguages('');
      setTimeout(function () {
        searchInput.focus();
      }, 50);
    }

    function closeDropdown() {
      isDropdownOpen = false;
      panel.style.display = 'none';
      btn.setAttribute('aria-expanded', 'false');
      btn.classList.remove('active');
    }

    function toggleDropdown() {
      if (isDropdownOpen) {
        closeDropdown();
      } else {
        openDropdown();
      }
    }

    // Filter languages in dropdown
    function filterLanguages(query) {
      const q = query.trim().toLowerCase();
      let matchCount = 0;
      const options = optionsList.querySelectorAll('.lang-option');

      options.forEach(function (opt) {
        const name = opt.getAttribute('data-lang-name') || '';
        const nativeName = opt.getAttribute('data-lang-native') || '';
        const code = opt.getAttribute('data-lang-code') || '';
        const id = opt.getAttribute('data-lang-id') || '';

        const matches = q === '' || name.includes(q) || nativeName.includes(q) || code.includes(q) || id.includes(q);

        if (matches) {
          opt.style.display = 'flex';
          matchCount++;
        } else {
          opt.style.display = 'none';
        }
      });

      if (matchCount === 0) {
        noMatch.style.display = 'block';
      } else {
        noMatch.style.display = 'none';
      }

      searchClear.style.display = q.length > 0 ? 'block' : 'none';
    }

    // Language selection handler
    function selectLanguage(newLangId) {
      const meta = getLangMeta(newLangId);
      currentLangId = meta.id;
      currentMeta = meta;

      // Update button flag and code
      currentFlag.src = `${basePath}${meta.flag}`;
      currentFlag.alt = meta.name;
      currentCode.textContent = meta.code;

      // Update list active indicators
      const options = optionsList.querySelectorAll('.lang-option');
      options.forEach(function (opt) {
        const isCurrent = opt.getAttribute('data-lang-id') === currentLangId;
        opt.classList.toggle('active', isCurrent);
        opt.setAttribute('aria-selected', isCurrent ? 'true' : 'false');
      });

      // Update document locale and direction
      setDocumentLocale(meta);

      // Persist choice
      try {
        localStorage.setItem('vi_selected_lang', currentLangId);
      } catch (e) {
        console.warn('LocalStorage save error:', e);
      }

      // Close dropdown
      closeDropdown();
      btn.focus();

      // Translate page content
      translateDOM(currentLangId);

      // Trigger custom event for other page scripts
      window.dispatchEvent(new CustomEvent('vi_language_changed', {
        detail: { langId: currentLangId, lang: meta }
      }));
    }

    // Event Listeners
    btn.addEventListener('click', function (e) {
      e.stopPropagation();
      toggleDropdown();
    });

    searchInput.addEventListener('input', function () {
      filterLanguages(this.value);
    });

    searchClear.addEventListener('click', function (e) {
      e.stopPropagation();
      searchInput.value = '';
      filterLanguages('');
      searchInput.focus();
    });

    optionsList.addEventListener('click', function (e) {
      const opt = e.target.closest('.lang-option');
      if (opt) {
        const langId = opt.getAttribute('data-lang-id');
        if (langId) {
          selectLanguage(langId);
        }
      }
    });

    // Close on outside click
    document.addEventListener('click', function (e) {
      if (isDropdownOpen && !wrapper.contains(e.target)) {
        closeDropdown();
      }
    });

    // Close on Escape
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && isDropdownOpen) {
        closeDropdown();
        btn.focus();
      }
    });

    // Initial translation application
    translateDOM(currentLangId);
  }

  // Self-initialize on DOM ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initLanguageSelector);
  } else {
    initLanguageSelector();
  }

  // Expose global API
  window.VedantaMultilingual = {
    init: initLanguageSelector,
    setLanguage: function (id) {
      const meta = getLangMeta(id);
      setDocumentLocale(meta);
      try { localStorage.setItem('vi_selected_lang', meta.id); } catch (e) {}
      translateDOM(meta.id);
      window.location.reload();
    },
    getCurrentLanguage: function () {
      return getCurrentLangId();
    }
  };
})();
