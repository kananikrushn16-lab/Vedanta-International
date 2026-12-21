export function buildOrganizationSchema(globalSeo = {}, siteSettings = {}) {
  const org = globalSeo.organizationSchema || {};
  const baseUrl = (org.url || siteSettings.websiteUrl || 'https://vedantainternational.com').replace(/\/$/, '');
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: org.name || siteSettings.websiteName || 'Vedanta International',
    url: baseUrl,
    logo: org.logo || `${baseUrl}/${siteSettings.logo || 'assets/images/vedanta-logo.svg'}`,
    email: org.email || siteSettings.contactEmail || 'info@vedantainternational.com',
    areaServed: org.areaServed || 'Worldwide',
  };
}

export function buildWebSiteSchema(globalSeo = {}, siteSettings = {}) {
  const ws = globalSeo.websiteSchema || {};
  const baseUrl = (ws.url || siteSettings.websiteUrl || 'https://vedantainternational.com').replace(/\/$/, '');
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: ws.name || siteSettings.websiteName || 'Vedanta International',
    url: baseUrl,
    potentialAction: {
      '@type': 'SearchAction',
      target: `${baseUrl}/product.html?q={search_term_string}`,
      'query-input': 'required name=search_term_string',
    },
  };
}

export function buildLocalBusinessSchema(localSeo = {}, siteSettings = {}) {
  const baseUrl = (siteSettings.websiteUrl || 'https://vedantainternational.com').replace(/\/$/, '');
  return {
    '@context': 'https://schema.org',
    '@type': 'LocalBusiness',
    name: localSeo.businessName || siteSettings.websiteName || 'Vedanta International',
    description: localSeo.description || '',
    url: baseUrl,
    logo: localSeo.logo ? `${baseUrl}/${localSeo.logo.replace(/^\//, '')}` : `${baseUrl}/assets/images/vedanta-logo.svg`,
    telephone: localSeo.phone || siteSettings.phoneNumber || '',
    email: localSeo.email || siteSettings.contactEmail || '',
    priceRange: localSeo.priceRange || 'B2B Bulk Export',
    openingHours: localSeo.businessHours || 'Mo-Sa 09:00-18:00',
    areaServed: localSeo.geographicTargeting || 'Worldwide',
    address: {
      '@type': 'PostalAddress',
      streetAddress: localSeo.address || siteSettings.address || '',
      addressLocality: localSeo.city || 'Ahmedabad',
      addressRegion: localSeo.state || 'Gujarat',
      postalCode: localSeo.postalCode || '380001',
      addressCountry: localSeo.country || 'IN',
    },
    ...(Array.isArray(localSeo.sameAs) && localSeo.sameAs.length > 0 ? { sameAs: localSeo.sameAs } : {}),
  };
}

export function buildContactSchema(localSeo = {}, siteSettings = {}) {
  const baseUrl = (siteSettings.websiteUrl || 'https://vedantainternational.com').replace(/\/$/, '');
  return {
    '@context': 'https://schema.org',
    '@type': 'ContactPage',
    name: `Contact ${localSeo.businessName || siteSettings.websiteName || 'Vedanta International'}`,
    url: `${baseUrl}/contact.html`,
    mainEntity: {
      '@type': 'Organization',
      name: localSeo.businessName || siteSettings.websiteName || 'Vedanta International',
      contactPoint: {
        '@type': 'ContactPoint',
        telephone: localSeo.phone || siteSettings.phoneNumber || '',
        email: localSeo.email || siteSettings.contactEmail || '',
        contactType: 'sales',
        areaServed: 'Worldwide',
        availableLanguage: ['English', 'Hindi', 'Arabic'],
      },
    },
  };
}

export function buildBreadcrumbSchema(pageRow, seo = {}, siteSettings = {}) {
  const baseUrl = (siteSettings.websiteUrl || 'https://vedantainternational.com').replace(/\/$/, '');
  const items = [
    {
      '@type': 'ListItem',
      position: 1,
      name: 'Home',
      item: `${baseUrl}/`,
    },
  ];
  if (pageRow.slug !== 'home') {
    items.push({
      '@type': 'ListItem',
      position: 2,
      name: seo.breadcrumbLabel || pageRow.title,
      item: seo.canonicalUrl || `${baseUrl}/${pageRow.file_name}`,
    });
  }
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items,
  };
}

export function buildFaqSchema(faqs = []) {
  const valid = (Array.isArray(faqs) ? faqs : []).filter((f) => f?.question && f?.answer);
  if (valid.length === 0) return null;
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: valid.map((f) => ({
      '@type': 'Question',
      name: f.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: f.answer,
      },
    })),
  };
}

export function buildProductSchema(product, siteSettings = {}) {
  const baseUrl = (siteSettings.websiteUrl || 'https://vedantainternational.com').replace(/\/$/, '');
  const slug = product.slug || product.id;
  const categorySlug = product.category || 'spices';
  const prodUrl = `${baseUrl}/products/${categorySlug}/${slug}`;
  const images = [product.image, ...(Array.isArray(product.additionalImages) ? product.additionalImages : [])]
    .filter(Boolean)
    .map((im) => (/^https?:\/\//i.test(im) ? im : `${baseUrl}/${im.replace(/^\//, '')}`));

  const schema = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    description: product.shortDesc || product.detailedDesc || '',
    image: images.length > 1 ? images : images[0],
    category: categorySlug,
    brand: {
      '@type': 'Brand',
      name: siteSettings.websiteName || 'Vedanta International',
    },
    manufacturer: {
      '@type': 'Organization',
      name: siteSettings.websiteName || 'Vedanta International',
    },
    url: product.seo?.canonicalUrl && !product.seo.canonicalUrl.includes('product.html?')
      ? product.seo.canonicalUrl
      : prodUrl,
  };

  if (product.origin) {
    schema.countryOfOrigin = { '@type': 'Country', name: product.origin };
  }
  if (product.hsCode) {
    schema.additionalProperty = [
      ...(schema.additionalProperty || []),
      { '@type': 'PropertyValue', name: 'HS Code', value: product.hsCode },
    ];
  }
  return schema;
}

export function buildCatalogueBreadcrumbSchema(crumbs = [], siteSettings = {}) {
  const baseUrl = (siteSettings.websiteUrl || 'https://vedantainternational.com').replace(/\/$/, '');
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: crumbs.map((c, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: c.name,
      item: c.url ? (/^https?:\/\//i.test(c.url) ? c.url : `${baseUrl}${c.url.startsWith('/') ? '' : '/'}${c.url}`) : undefined,
    })),
  };
}

export function buildCategoryCollectionSchema(category, products = [], siteSettings = {}) {
  const baseUrl = (siteSettings.websiteUrl || 'https://vedantainternational.com').replace(/\/$/, '');
  const catUrl = `${baseUrl}/products/${category.slug}`;
  return {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: category.seo?.seoTitle || `${category.name} — Export Catalogue | Vedanta International`,
    description: category.seo?.metaDescription || category.intro || category.description,
    url: category.seo?.canonicalUrl || catUrl,
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: products.length,
      itemListElement: products.slice(0, 50).map((p, idx) => ({
        '@type': 'ListItem',
        position: idx + 1,
        name: p.name,
        url: `${baseUrl}/products/${category.slug}/${p.slug || p.id}`,
      })),
    },
  };
}

export function buildAboutPageSchema(siteSettings = {}, pageRow = {}) {
  const baseUrl = (siteSettings.websiteUrl || 'https://vedantainternational.com').replace(/\/$/, '');
  return {
    '@context': 'https://schema.org',
    '@type': 'AboutPage',
    name: pageRow.title || 'About Vedanta International | Indian Export Company',
    description: pageRow.description || 'Learn about Vedanta International, our business approach, Indian agricultural product sourcing and commitment to international trade.',
    url: `${baseUrl}/about.html`,
    isPartOf: { '@id': `${baseUrl}/#website` },
    about: { '@id': `${baseUrl}/#organization` },
  };
}

export function buildArticleSchema(blog = {}, siteSettings = {}) {
  const baseUrl = (siteSettings.websiteUrl || 'https://vedantainternational.com').replace(/\/$/, '');
  const slug = String(blog.slug || '').trim();
  const articleUrl = blog.seo?.canonicalUrl || `${baseUrl}/blog/${slug}.html`;
  const img = blog.image
    ? (/^https?:\/\//i.test(blog.image) ? blog.image : `${baseUrl}/${String(blog.image).replace(/^\/+/, '')}`)
    : `${baseUrl}/assets/images/04_BLOG_PAGE/Vedant_Blog_Hero_Original_2048x768.png`;
  return {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: blog.title || 'Vedanta International Trade Insight',
    description: blog.seo?.metaDescription || blog.shortDesc || '',
    image: img,
    datePublished: String(blog.date || new Date().toISOString()).slice(0, 10),
    author: {
      '@type': 'Organization',
      name: blog.author || 'Vedanta International Trade Desk',
    },
    publisher: {
      '@type': 'Organization',
      name: 'Vedanta International',
      url: baseUrl,
      logo: {
        '@type': 'ImageObject',
        url: `${baseUrl}/assets/images/vedanta-logo.svg`,
      },
    },
    mainEntityOfPage: articleUrl,
    url: articleUrl,
  };
}

export function validateJsonLdSchema(schema) {
  const errors = [];
  const warnings = [];
  if (!schema || typeof schema !== 'object') {
    return { type: 'Unknown', valid: false, errors: ['Schema is not a JSON object'], warnings: [] };
  }
  const type = schema['@type'] || 'Unknown';
  if (schema['@context'] !== 'https://schema.org') errors.push('Missing or invalid @context (expected https://schema.org)');
  if (!schema['@type']) errors.push('Missing @type');

  if (type === 'Organization') {
    if (!schema.name) errors.push('Organization.name is required');
    if (!schema.url) errors.push('Organization.url is required');
    if (!schema.logo) warnings.push('Organization.logo is recommended');
  } else if (type === 'WebSite') {
    if (!schema.name) errors.push('WebSite.name is required');
    if (!schema.url) errors.push('WebSite.url is required');
  } else if (type === 'LocalBusiness') {
    if (!schema.name) errors.push('LocalBusiness.name is required');
    if (!schema.address?.streetAddress) warnings.push('LocalBusiness.address.streetAddress is recommended');
    if (!schema.telephone) warnings.push('LocalBusiness.telephone is recommended');
  } else if (type === 'BreadcrumbList') {
    if (!Array.isArray(schema.itemListElement) || schema.itemListElement.length === 0) {
      errors.push('BreadcrumbList.itemListElement must contain at least 1 item');
    }
  } else if (type === 'Product') {
    if (!schema.name) errors.push('Product.name is required');
    if (!schema.description) warnings.push('Product.description is recommended');
    if (!schema.image) warnings.push('Product.image is recommended');
  } else if (type === 'BlogPosting') {
    if (!schema.headline) errors.push('BlogPosting.headline is required');
    if (!schema.datePublished) warnings.push('BlogPosting.datePublished is recommended');
  }

  return {
    type,
    valid: errors.length === 0,
    errors,
    warnings,
    schema,
  };
}
