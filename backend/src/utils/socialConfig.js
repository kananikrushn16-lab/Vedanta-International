export const SOCIAL_PLATFORM_PRESETS = [
  {
    key: 'instagram',
    label: 'Instagram',
    handlePlaceholder: '@vedantainternational',
    urlLabel: 'Profile URL',
    urlPlaceholder: 'https://www.instagram.com/vedantainternational',
    allowedHosts: ['instagram.com', 'instagr.am'],
    hoverBackground: 'linear-gradient(135deg, #F58529 0%, #DD2A7B 50%, #8134AF 100%)',
    hoverShadow: '0 6px 16px rgba(221, 42, 123, 0.35)',
    brandColor: '#DD2A7B',
    iconKey: 'instagram',
  },
  {
    key: 'facebook',
    label: 'Facebook',
    handlePlaceholder: '@vedantainternational',
    urlLabel: 'Page URL',
    urlPlaceholder: 'https://www.facebook.com/vedantainternational',
    allowedHosts: ['facebook.com', 'fb.com', 'fb.me'],
    hoverBackground: '#1877F2',
    hoverShadow: '0 6px 16px rgba(24, 119, 242, 0.35)',
    brandColor: '#1877F2',
    iconKey: 'facebook',
  },
  {
    key: 'linkedin',
    label: 'LinkedIn',
    handlePlaceholder: 'vedantainternational',
    urlLabel: 'Company URL',
    urlPlaceholder: 'https://www.linkedin.com/company/vedantainternational',
    allowedHosts: ['linkedin.com'],
    hoverBackground: '#0A66C2',
    hoverShadow: '0 6px 16px rgba(10, 102, 198, 0.35)',
    brandColor: '#0A66C2',
    iconKey: 'linkedin',
  },
  {
    key: 'youtube',
    label: 'YouTube',
    handlePlaceholder: '@vedantainternational',
    urlLabel: 'Channel URL',
    urlPlaceholder: 'https://www.youtube.com/@vedantainternational',
    allowedHosts: ['youtube.com', 'youtu.be'],
    hoverBackground: '#FF0000',
    hoverShadow: '0 6px 16px rgba(255, 0, 0, 0.32)',
    brandColor: '#FF0000',
    iconKey: 'youtube',
  },
  {
    key: 'twitter',
    label: 'X (Twitter)',
    handlePlaceholder: '@vedantaexport',
    urlLabel: 'Profile URL',
    urlPlaceholder: 'https://x.com/vedantainternational',
    allowedHosts: ['x.com', 'twitter.com'],
    hoverBackground: '#0F1419',
    hoverShadow: '0 6px 16px rgba(15, 20, 25, 0.32)',
    brandColor: '#0F1419',
    iconKey: 'twitter',
  },
  {
    key: 'pinterest',
    label: 'Pinterest',
    handlePlaceholder: '@vedantainternational',
    urlLabel: 'Profile URL',
    urlPlaceholder: 'https://www.pinterest.com/vedantainternational',
    allowedHosts: ['pinterest.com', 'pin.it'],
    hoverBackground: '#E60023',
    hoverShadow: '0 6px 16px rgba(230, 0, 35, 0.32)',
    brandColor: '#E60023',
    iconKey: 'pinterest',
  },
  {
    key: 'whatsapp',
    label: 'WhatsApp',
    handlePlaceholder: '+91 98765 43210',
    urlLabel: 'WhatsApp Business Number or wa.me URL',
    urlPlaceholder: '+91 98765 43210',
    allowedHosts: ['wa.me', 'whatsapp.com', 'api.whatsapp.com'],
    hoverBackground: '#25D366',
    hoverShadow: '0 6px 16px rgba(37, 211, 102, 0.35)',
    brandColor: '#25D366',
    iconKey: 'whatsapp',
  },
];

export const ICON_SVGS = {
  instagram:
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="2" width="20" height="20" rx="5" ry="5"></rect><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"></path><line x1="17.5" y1="6.5" x2="17.51" y2="6.5"></line></svg>',
  facebook:
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M14 13.5h2.5l1-4H14v-2c0-1.03 0-2 2-2h1.5V2.14c-.326-.043-1.557-.14-2.857-.14C11.928 2 10 3.657 10 6.7v2.8H7v4h3V22h4v-8.5z"/></svg>',
  linkedin:
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6.94 5a2 2 0 1 1-4-.002 2 2 0 0 1 4 .002zM7 8.48H3V21h4V8.48zm6.32 0H9.34V21h3.94v-6.57c0-3.66 4.77-4 4.77 0V21H22v-7.93c0-6.17-7.06-5.94-8.72-2.91l.04-1.68z"/></svg>',
  youtube:
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/></svg>',
  twitter:
    '<svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>',
  pinterest:
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12.017 2C6.486 2 2 6.486 2 12.017c0 4.242 2.636 7.868 6.354 9.327-.087-.793-.167-2.01.035-2.875.182-.78 1.174-4.977 1.174-4.977s-.3-.599-.3-1.485c0-1.391.806-2.43 1.81-2.43.854 0 1.266.641 1.266 1.409 0 .858-.546 2.141-.829 3.331-.236.998.501 1.812 1.485 1.812 1.783 0 3.153-1.88 3.153-4.593 0-2.401-1.725-4.08-4.189-4.08-2.853 0-4.528 2.14-4.528 4.352 0 .862.332 1.786.746 2.288.082.099.094.186.069.287-.076.316-.246.998-.279 1.137-.044.183-.146.222-.337.134-1.256-.585-2.041-2.42-2.041-3.895 0-3.172 2.304-6.084 6.643-6.084 3.488 0 6.198 2.485 6.198 5.806 0 3.465-2.185 6.254-5.219 6.254-1.019 0-1.977-.53-2.305-1.156l-.627 2.388c-.227.874-.841 1.97-1.252 2.639.942.291 1.944.449 2.984.449 5.531 0 10.017-4.486 10.017-10.017S17.548 2 12.017 2z"/></svg>',
  whatsapp:
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12.031 2c-5.516 0-9.969 4.453-9.969 9.969 0 1.766.469 3.484 1.344 5l-1.406 5.156 5.281-1.375c1.469.797 3.109 1.219 4.75 1.219 5.516 0 9.969-4.453 9.969-9.969S17.547 2 12.031 2zm5.813 14.125c-.25.703-1.438 1.344-2 1.422-.516.078-1.172.109-1.891-.125-.438-.141-1-.328-1.719-.641-3.016-1.297-4.984-4.328-5.141-4.531-.141-.203-1.234-1.641-1.234-3.125s.781-2.219 1.063-2.516c.281-.297.609-.375.813-.375.203 0 .406 0 .578.016.188.016.438-.078.688.516.25.609.859 2.094.938 2.25.078.156.125.344.031.547-.094.203-.141.328-.297.5-.156.172-.313.391-.453.516-.156.141-.313.297-.141.594.172.297.781 1.281 1.672 2.078 1.156 1.031 2.125 1.344 2.422 1.5.297.156.469.125.641-.078.172-.203.75-.875.953-1.172.203-.297.406-.25.672-.141.281.109 1.75.828 2.047.969.297.156.5.219.578.344.078.125.078.734-.172 1.438z"/></svg>',
  globe:
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"></circle><line x1="2" y1="12" x2="22" y2="12"></line><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path></svg>',
  share:
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"></circle><circle cx="6" cy="12" r="3"></circle><circle cx="18" cy="19" r="3"></circle><line x1="8.59" y1="13.51" x2="15.42" y2="17.49"></line><line x1="15.41" y1="6.51" x2="8.59" y2="10.49"></line></svg>',
  send:
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="22" y1="2" x2="11" y2="13"></line><polygon points="22 2 15 22 11 13 2 9 22 2"></polygon></svg>',
  message:
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"></path></svg>',
  link:
    '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"></path><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"></path></svg>',
};

const PRESET_MAP = new Map(SOCIAL_PLATFORM_PRESETS.map((p) => [p.key, p]));

export function defaultSocialMediaConfig() {
  return {
    sectionTitle: 'Follow Us',
    accounts: [],
  };
}

export function normalizeSocialMediaConfig(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const sectionTitle = String(src.sectionTitle || 'Follow Us').trim().slice(0, 60) || 'Follow Us';

  let rawList = [];
  if (Array.isArray(src.accounts)) {
    rawList = src.accounts;
  } else if (src.platforms && typeof src.platforms === 'object') {
    // Migrate legacy object-based platforms format cleanly
    for (const preset of SOCIAL_PLATFORM_PRESETS) {
      const legacy = src.platforms[preset.key];
      if (!legacy) continue;
      const val = String(preset.key === 'whatsapp' ? legacy.number || legacy.url || '' : legacy.url || '').trim();
      if (!val && !legacy.enabled) continue;
      rawList.push({
        id: `soc_${preset.key}_1`,
        platformKey: preset.key,
        platformName: preset.label,
        handle: preset.key === 'whatsapp' ? val : '',
        url: val,
        iconKey: preset.iconKey,
        brandColor: preset.brandColor,
        enabled: Boolean(legacy.enabled && legacy.visible !== false && val),
      });
    }
  }

  const accounts = rawList
    .filter((item) => item && typeof item === 'object')
    .map((item, idx) => {
      const key = String(item.platformKey || item.key || 'custom').toLowerCase();
      const preset = PRESET_MAP.get(key);
      const platformKey = preset ? preset.key : 'custom';
      const platformName = String(item.platformName || item.label || preset?.label || 'Social Link').trim().slice(0, 50);
      const handle = String(item.handle || '').trim().slice(0, 120);
      const url = String(item.url ?? item.number ?? '').trim().slice(0, 500);
      const iconKey = ICON_SVGS[item.iconKey] ? item.iconKey : preset?.iconKey || 'globe';
      const brandColor = /^#[0-9a-f]{3,8}$/i.test(String(item.brandColor || ''))
        ? String(item.brandColor)
        : preset?.brandColor || '#0088C8';
      const enabled = Boolean(item.enabled) && Boolean(url);
      return {
        id: String(item.id || `soc_${platformKey}_${idx + 1}`).trim(),
        platformKey,
        platformName,
        handle,
        url,
        iconKey,
        brandColor,
        enabled,
      };
    });

  return { sectionTitle, accounts };
}

function hostMatches(hostname, allowedHosts) {
  if (!allowedHosts || allowedHosts.length === 0) return true;
  const h = hostname.toLowerCase();
  return allowedHosts.some((domain) => h === domain || h.endsWith(`.${domain}`));
}

export function buildWhatsappHref(value) {
  const str = String(value || '').trim();
  if (!str) return '';
  if (/^https?:\/\//i.test(str)) {
    try {
      const parsed = new URL(str);
      if (hostMatches(parsed.hostname, ['wa.me', 'whatsapp.com', 'api.whatsapp.com'])) {
        return parsed.toString();
      }
      return '';
    } catch {
      return '';
    }
  }
  if (!/^[+\d\s().-]+$/.test(str)) return '';
  const digits = str.replace(/\D/g, '');
  if (digits.length < 7 || digits.length > 15) return '';
  return `https://wa.me/${digits}`;
}

export function validateSocialMediaConfig(raw) {
  const normalized = normalizeSocialMediaConfig(raw);
  const itemErrors = {};

  normalized.accounts.forEach((acc) => {
    if (!acc.platformName) {
      itemErrors[acc.id] = 'Platform name is required.';
      return;
    }
    if (!acc.url) {
      acc.enabled = false;
      return;
    }
    const preset = PRESET_MAP.get(acc.platformKey);
    if (acc.platformKey === 'whatsapp') {
      const waHref = buildWhatsappHref(acc.url);
      if (!waHref) {
        itemErrors[acc.id] = 'Enter a valid WhatsApp Business number (7–15 digits with country code) or wa.me URL.';
      }
    } else {
      try {
        const parsed = new URL(acc.url);
        if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
          itemErrors[acc.id] = `${acc.platformName} URL must start with https:// or http://.`;
        } else if (preset && !hostMatches(parsed.hostname, preset.allowedHosts)) {
          itemErrors[acc.id] = `Enter a valid ${preset.label} URL (e.g. ${preset.urlPlaceholder}).`;
        }
      } catch {
        itemErrors[acc.id] = `Enter a valid URL starting with https:// (e.g. ${preset?.urlPlaceholder || 'https://example.com/profile'}).`;
      }
    }
  });

  return {
    valid: Object.keys(itemErrors).length === 0,
    itemErrors,
    normalized,
  };
}

export function getActiveSocialLinks(raw) {
  const normalized = normalizeSocialMediaConfig(raw);
  const links = [];

  for (const acc of normalized.accounts) {
    if (!acc.enabled || !acc.url) continue;
    const preset = PRESET_MAP.get(acc.platformKey);

    let href = '';
    if (acc.platformKey === 'whatsapp') {
      href = buildWhatsappHref(acc.url);
    } else {
      try {
        const parsed = new URL(acc.url);
        if (
          (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
          (!preset || hostMatches(parsed.hostname, preset.allowedHosts))
        ) {
          href = parsed.toString();
        }
      } catch {
        href = '';
      }
    }

    if (!href) continue;

    links.push({
      id: acc.id,
      key: acc.platformKey,
      label: acc.platformName,
      handle: acc.handle,
      href,
      iconSvg: ICON_SVGS[acc.iconKey] || ICON_SVGS.globe,
      hoverBackground: preset?.hoverBackground || acc.brandColor || '#0088C8',
      hoverShadow: preset?.hoverShadow || '0 6px 16px rgba(0, 136, 200, 0.32)',
      brandColor: acc.brandColor || preset?.brandColor || '#0088C8',
    });
  }

  return {
    sectionTitle: normalized.sectionTitle || 'Follow Us',
    links,
  };
}

export function ensureSocialMediaDefaults(db) {
  const now = new Date().toISOString();
  const str = JSON.stringify(defaultSocialMediaConfig());
  db.prepare(`
    INSERT OR IGNORE INTO site_configs (key, draft_value, published_value, has_unpublished_changes, updated_at, published_at)
    VALUES ('social_media_config', ?, ?, 0, ?, ?)
  `).run(str, str, now, now);
}
