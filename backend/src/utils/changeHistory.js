import crypto from 'node:crypto';
import { createBackup } from './backupService.js';
import { exportPublishedIntegrationBundle } from './bundleExporter.js';
import { logActivity, recordVersion } from '../db/database.js';

const PAGE_DISPLAY_NAMES = {
  home: 'Home',
  about: 'About Us',
  products: 'Product',
  blog: 'Blog',
  contact: 'Contact Us',
  footer: 'Footer',
  'global-footer': 'Footer',
};

export function getPageDisplayName(slug, fallbackTitle = '') {
  return PAGE_DISPLAY_NAMES[slug] || fallbackTitle || slug || 'Global';
}

const PROPERTY_LABELS = {
  heading: 'Text',
  headingHtml: 'Rich HTML Text',
  badge: 'Badge Text',
  title: 'Title',
  description: 'Description',
  text: 'Text',
  link: 'Link URL',
  linkUrl: 'Link URL',
  target: 'Link Target',
  linkTarget: 'Link Target',
  url: 'URL',
  alt: 'Alt Text',
  alt_text: 'Alt Text',
  backgroundColor: 'Background Color',
  bgColor: 'Background Color',
  backgroundGradient: 'Gradient Background',
  backgroundImage: 'Background Image',
  backgroundPosition: 'Background Position',
  backgroundSize: 'Background Size',
  backgroundOpacity: 'Background Opacity',
  overlayColor: 'Overlay Color',
  overlayOpacity: 'Overlay Opacity',
  color: 'Text Color',
  textColor: 'Text Color',
  headingColor: 'Heading Color',
  fontFamily: 'Font Family',
  headingFontFamily: 'Font Family',
  fontSize: 'Font Size',
  headingFontSize: 'Font Size',
  bodyFontSize: 'Body Font Size',
  fontWeight: 'Font Weight',
  headingFontWeight: 'Font Weight',
  lineHeight: 'Line Height',
  headingLineHeight: 'Line Height',
  letterSpacing: 'Letter Spacing',
  headingLetterSpacing: 'Letter Spacing',
  textAlign: 'Text Alignment',
  alignment: 'Alignment',
  textDecoration: 'Text Decoration',
  textTransform: 'Capitalization',
  headingTextTransform: 'Capitalization',
  width: 'Width',
  customWidth: 'Width',
  imageWidth: 'Image Width',
  sectionWidth: 'Section Width',
  height: 'Height',
  customHeight: 'Height',
  imageHeight: 'Image Height',
  sectionHeight: 'Section Height',
  minWidth: 'Min Width',
  maxWidth: 'Max Width',
  minHeight: 'Min Height',
  maxHeight: 'Max Height',
  paddingTop: 'Padding Top',
  paddingRight: 'Padding Right',
  paddingBottom: 'Padding Bottom',
  paddingLeft: 'Padding Left',
  padding: 'Padding',
  marginTop: 'Margin Top',
  marginRight: 'Margin Right',
  marginBottom: 'Margin Bottom',
  marginLeft: 'Margin Left',
  margin: 'Margin',
  gap: 'Gap',
  borderWidth: 'Border Width',
  borderStyle: 'Border Style',
  borderColor: 'Border Color',
  borderRadius: 'Border Radius',
  boxShadow: 'Box Shadow',
  shadow: 'Box Shadow',
  opacity: 'Opacity',
  transition: 'Transition',
  hoverBackgroundColor: 'Hover Background Color',
  hoverBgColor: 'Hover Background Color',
  hoverColor: 'Hover Text Color',
  hoverTextColor: 'Hover Text Color',
  hoverTransform: 'Hover Effect',
  hoverBoxShadow: 'Hover Shadow',
  position: 'Position',
  imagePosition: 'Image Position',
  top: 'Top Offset',
  right: 'Right Offset',
  bottom: 'Bottom Offset',
  left: 'Left Offset',
  zIndex: 'Z-Index',
  display: 'Display',
  displayMode: 'Layout Mode',
  flexDirection: 'Flex Direction',
  justifyContent: 'Justify Content',
  alignItems: 'Align Items',
  gridTemplateColumns: 'Grid Columns',
  gridColumns: 'Grid Columns',
  columns: 'Columns',
  fit: 'Object Fit',
  visible: 'Visibility',
  locked: 'Lock State',
  order: 'Display Order',
  size: 'Size',
  style: 'Style Variant',
  seoTitle: 'SEO Title',
  metaTitle: 'Meta Title',
  metaDescription: 'Meta Description',
  keywords: 'Keywords',
  canonicalUrl: 'Canonical URL',
  ogImage: 'Open Graph Image',
  platform: 'Platform Name',
  handle: 'Username / Handle',
  enabled: 'Enabled Status',
  brandName: 'Brand Name',
  copyrightText: 'Copyright Text',
};

function formatHumanWord(raw = '') {
  return String(raw)
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}

function describeNodeKey(nodeKey = '', isFooter = false) {
  const k = String(nodeKey || '').trim();
  if (!k || k === 'root') return isFooter ? 'Footer Background & Container' : 'Main Section Background';
  if (k === 'overlay') return 'Background Overlay';
  if (k === 'content' || k === 'inner') return 'Inner Content Container';
  if (k === 'badge') return 'Badge / Eyebrow Tag';
  if (k === 'heading') return 'Main Heading';
  if (k === 'divider') return isFooter ? 'Footer Divider' : 'Section Divider';
  if (k === 'bottom-bar') return 'Footer Bottom Bar';
  if (k === 'brand-col') return 'Footer Brand Column';
  if (k === 'social-row') return 'Footer Social Icons Row';
  if (k.startsWith('group:')) {
    const grp = k.slice(6);
    if (grp === 'cards') return 'All Cards (Shared Group)';
    if (grp === 'card-icons') return 'All Card Icons (Shared Group)';
    if (grp === 'points') return 'All Point Items (Shared Group)';
    if (grp === 'buttons') return 'All Buttons (Shared Group)';
    return `All ${formatHumanWord(grp)} (Shared Group)`;
  }
  const mCol = k.match(/^col-(\d+)$/);
  if (mCol) return `Footer Column #${Number(mCol[1]) + 1}`;
  const mPara = k.match(/^p-(\d+)$/);
  if (mPara) return `Paragraph #${Number(mPara[1]) + 1}`;
  const mBtn = k.match(/^btn-(\d+)$/);
  if (mBtn) return `Button #${Number(mBtn[1]) + 1}`;
  const mCardIcon = k.match(/^card-(\d+)-icon$/);
  if (mCardIcon) return `Card #${Number(mCardIcon[1]) + 1} Icon Background`;
  const mCardTitle = k.match(/^card-(\d+)-title$/);
  if (mCardTitle) return `Card #${Number(mCardTitle[1]) + 1} Title`;
  const mCardText = k.match(/^card-(\d+)-text$/);
  if (mCardText) return `Card #${Number(mCardText[1]) + 1} Text`;
  const mCard = k.match(/^card-(\d+)$/);
  if (mCard) return `Card #${Number(mCard[1]) + 1} Background`;
  const mPtIcon = k.match(/^point-(\d+)-icon$/);
  if (mPtIcon) return `Point #${Number(mPtIcon[1]) + 1} Icon Background`;
  const mPt = k.match(/^point-(\d+)$/);
  if (mPt) return `Point #${Number(mPt[1]) + 1} Background`;
  const mImg = k.match(/^img-(\d+)$/);
  if (mImg) return `Image #${Number(mImg[1]) + 1} Container`;
  return formatHumanWord(k);
}

export function describeDiffPath(rawPath = '', context = {}) {
  let clean = String(rawPath || '').trim();
  // Strip optional sections.<sectionName>. prefix added by queue diffs
  if (clean.startsWith('sections.')) {
    const rest = clean.slice('sections.'.length);
    const dotIdx = rest.indexOf('.');
    if (dotIdx !== -1) clean = rest.slice(dotIdx + 1);
  }

  const isFooter = clean.startsWith('footer_config.') || context.sectionId === 'footer_config' || context.sectionName === 'Footer (Global)';
  if (clean.startsWith('footer_config.')) clean = clean.slice('footer_config.'.length);

  // Nested per-element styles: elementStyles.<nodeKey>.<device>.<prop>
  if (clean.startsWith('elementStyles.')) {
    const parts = clean.slice('elementStyles.'.length).split('.');
    const nodeKey = parts[0] || 'root';
    const device = parts[1] || 'desktop';
    const prop = parts.slice(2).join('.') || 'style';
    const elementName = describeNodeKey(nodeKey, isFooter);
    const propLabel = PROPERTY_LABELS[prop] || formatHumanWord(prop);
    const fieldName = device && device !== 'desktop' ? `${propLabel} (${formatHumanWord(device)})` : propLabel;
    return { elementName, fieldName, label: `${elementName} — ${fieldName}` };
  }

  // Content fields
  if (clean.startsWith('content.')) {
    const sub = clean.slice('content.'.length);
    if (sub === 'heading' || sub === 'headingHtml') {
      const fieldName = PROPERTY_LABELS[sub] || 'Text';
      return { elementName: 'Main Heading', fieldName, label: `Main Heading — ${fieldName}` };
    }
    if (sub === 'badge') {
      return { elementName: 'Badge / Eyebrow Tag', fieldName: 'Text', label: 'Badge / Eyebrow Tag — Text' };
    }
    const mPara = sub.match(/^paragraphs\[(\d+)\]$/);
    if (mPara) {
      const el = `Paragraph #${mPara[1]}`;
      return { elementName: el, fieldName: 'Text', label: `${el} — Text` };
    }
    const mBtn = sub.match(/^buttons\[(\d+)\]\.(.+)$/);
    if (mBtn) {
      const el = `Button #${mBtn[1]}`;
      const fieldName = PROPERTY_LABELS[mBtn[2]] || formatHumanWord(mBtn[2]);
      return { elementName: el, fieldName, label: `${el} — ${fieldName}` };
    }
    const mItem = sub.match(/^items\[(\d+)\]\.(.+)$/);
    if (mItem) {
      const el = `Card / Item #${mItem[1]}`;
      const fieldName = PROPERTY_LABELS[mItem[2]] || formatHumanWord(mItem[2]);
      return { elementName: el, fieldName, label: `${el} — ${fieldName}` };
    }
    const fieldName = PROPERTY_LABELS[sub] || formatHumanWord(sub);
    return { elementName: 'Section Content', fieldName, label: `Section Content — ${fieldName}` };
  }

  // Image slots
  const mImg = clean.match(/^images\[(\d+)\]\.?([^.]*)?(?:\.(.*))?$/);
  if (mImg) {
    const el = `Image #${mImg[1]}`;
    const prop = mImg[3] ? `${mImg[2]}.${mImg[3]}` : mImg[2] || 'url';
    const fieldName = prop === 'url' ? 'Image URL' : (PROPERTY_LABELS[prop] || formatHumanWord(prop));
    return { elementName: el, fieldName, label: `${el} — ${fieldName}` };
  }

  // Section design / layout / responsive
  if (clean.startsWith('design.')) {
    const prop = clean.slice('design.'.length);
    const el = prop.startsWith('overlay')
      ? 'Background Overlay'
      : prop.startsWith('heading')
        ? 'Heading Typography'
        : prop.startsWith('body') || prop === 'lineHeight' || prop === 'textAlign' || prop === 'fontFamily'
          ? 'Body Typography'
          : 'Section Background & Border';
    const fieldName = PROPERTY_LABELS[prop] || formatHumanWord(prop);
    return { elementName: el, fieldName, label: `${el} — ${fieldName}` };
  }

  if (clean.startsWith('layout.')) {
    const prop = clean.slice('layout.'.length);
    const fieldName = PROPERTY_LABELS[prop] || formatHumanWord(prop);
    return { elementName: 'Section Layout', fieldName, label: `Section Layout — ${fieldName}` };
  }

  if (clean.startsWith('responsive.')) {
    const parts = clean.slice('responsive.'.length).split('.');
    const dev = formatHumanWord(parts[0] || 'desktop');
    const prop = parts.slice(1).join('.') || 'settings';
    const fieldName = PROPERTY_LABELS[prop] || formatHumanWord(prop);
    const el = `Responsive (${dev})`;
    return { elementName: el, fieldName, label: `${el} — ${fieldName}` };
  }

  if (clean.startsWith('seo.')) {
    const prop = clean.slice('seo.'.length);
    const fieldName = PROPERTY_LABELS[prop] || formatHumanWord(prop);
    return { elementName: 'SEO Metadata', fieldName, label: `SEO Metadata — ${fieldName}` };
  }

  if (clean.startsWith('social_media.')) {
    const mAcc = clean.slice('social_media.'.length).match(/^accounts\[(\d+)\]\.?(.+)?$/);
    if (mAcc) {
      const el = `Social Account #${mAcc[1]}`;
      const prop = mAcc[2] || 'profile';
      const fieldName = prop === 'url' ? 'Profile URL' : (PROPERTY_LABELS[prop] || formatHumanWord(prop));
      return { elementName: el, fieldName, label: `${el} — ${fieldName}` };
    }
  }

  if (clean === 'visible' || clean === 'locked' || clean === 'order' || clean === 'name') {
    const fieldName = PROPERTY_LABELS[clean] || formatHumanWord(clean);
    return { elementName: 'Section Settings', fieldName, label: `Section Settings — ${fieldName}` };
  }

  const lastSeg = clean.split('.').pop() || clean;
  const fieldName = PROPERTY_LABELS[lastSeg] || formatHumanWord(lastSeg);
  const parentSeg = clean.split('.').slice(0, -1).map(formatHumanWord).join(' → ');
  const elementName = parentSeg || (isFooter ? 'Footer Content' : context.sectionName || 'Element');
  return { elementName, fieldName, label: `${elementName} — ${fieldName}` };
}

export function summarizeDiffFields(diffs = [], fallbackElement = '', fallbackField = '') {
  if (!Array.isArray(diffs) || diffs.length === 0) {
    return { elementName: fallbackElement, changedField: fallbackField };
  }
  const elements = [];
  const fields = [];
  for (const d of diffs) {
    const el = d.elementName || '';
    const fld = d.fieldName || d.label || '';
    if (el && !elements.includes(el)) elements.push(el);
    if (fld && !fields.includes(fld)) fields.push(fld);
  }
  const fmt = (arr, fallback) => {
    if (arr.length === 0) return fallback;
    if (arr.length <= 2) return arr.join(', ');
    return `${arr.slice(0, 2).join(', ')} (+${arr.length - 2})`;
  };
  return {
    elementName: fmt(elements, fallbackElement),
    changedField: fmt(fields, fallbackField),
  };
}

export function inferStatusFromAction(action = '', isLive = false) {
  switch (action) {
    case 'approve_publish':
    case 'scheduled_publish':
    case 'draft_publish_now':
    case 'publish':
      return 'published';
    case 'save_draft':
    case 'edit_draft':
      return 'draft';
    case 'submit_approval':
    case 'edit_update':
    case 'cancel_schedule':
      return 'pending_approval';
    case 'approve_schedule':
    case 'draft_schedule_publish':
    case 'reschedule':
      return 'scheduled';
    case 'reject_update':
      return 'rejected';
    case 'discard_unsaved':
    case 'discard_draft':
      return 'discarded';
    case 'publish_failed':
      return 'failed';
    case 'delete_draft':
      return 'deleted';
    case 'restore':
      return 'restored';
    default:
      return isLive ? 'published' : 'draft';
  }
}

function isPlainObject(v) {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

export function computeObjectDiff(prevVal, nextVal, prefix = '', out = [], context = {}) {
  if (JSON.stringify(prevVal) === JSON.stringify(nextVal)) return out;

  const makeEntry = (pathKey, type, previous, current) => {
    const desc = describeDiffPath(pathKey, context);
    return {
      field: pathKey,
      sectionId: context.sectionId || '',
      sectionName: context.sectionName || '',
      elementName: desc.elementName,
      fieldName: desc.fieldName,
      label: desc.label,
      type,
      previous,
      current,
    };
  };

  if (prevVal === undefined || prevVal === null) {
    out.push(makeEntry(prefix || 'value', 'added', null, nextVal));
    return out;
  }

  if (nextVal === undefined || nextVal === null) {
    out.push(makeEntry(prefix || 'value', 'removed', prevVal, null));
    return out;
  }

  if (Array.isArray(prevVal) && Array.isArray(nextVal)) {
    const maxLen = Math.max(prevVal.length, nextVal.length);
    if (maxLen > 12) {
      out.push(makeEntry(prefix || 'items', 'modified', prevVal, nextVal));
      return out;
    }
    for (let i = 0; i < maxLen; i++) {
      const pItem = prevVal[i];
      const nItem = nextVal[i];
      const childPath = `${prefix}[${i + 1}]`;
      if (i >= prevVal.length) {
        out.push(makeEntry(childPath, 'added', null, nItem));
      } else if (i >= nextVal.length) {
        out.push(makeEntry(childPath, 'removed', pItem, null));
      } else if (JSON.stringify(pItem) !== JSON.stringify(nItem)) {
        computeObjectDiff(pItem, nItem, childPath, out, context);
      }
    }
    return out;
  }

  if (isPlainObject(prevVal) && isPlainObject(nextVal)) {
    const keys = new Set([...Object.keys(prevVal), ...Object.keys(nextVal)]);
    for (const k of keys) {
      const childPath = prefix ? `${prefix}.${k}` : k;
      if (!(k in prevVal)) {
        if (isPlainObject(nextVal[k]) && Object.keys(nextVal[k]).length > 0 && Object.keys(nextVal[k]).length <= 20) {
          computeObjectDiff({}, nextVal[k], childPath, out, context);
        } else {
          out.push(makeEntry(childPath, 'added', null, nextVal[k]));
        }
      } else if (!(k in nextVal)) {
        if (isPlainObject(prevVal[k]) && Object.keys(prevVal[k]).length > 0 && Object.keys(prevVal[k]).length <= 20) {
          computeObjectDiff(prevVal[k], {}, childPath, out, context);
        } else {
          out.push(makeEntry(childPath, 'removed', prevVal[k], null));
        }
      } else {
        computeObjectDiff(prevVal[k], nextVal[k], childPath, out, context);
      }
    }
    return out;
  }

  out.push(makeEntry(prefix || 'value', 'modified', prevVal, nextVal));
  return out;
}

export function recordChangeHistory(
  db,
  {
    entityType,
    entityId,
    pageSlug = '',
    pageName = '',
    sectionId = '',
    sectionName = '',
    elementName = '',
    changedField = '',
    changeSummary,
    action = 'update',
    status = '',
    previousValue = null,
    newValue = null,
    diff = null,
    adminUser = 'admin',
    approvedBy = '',
    approvedAt = null,
    publishedAt = null,
    queueId = '',
    isLive = true,
    isFinalApproved = false,
  }
) {
  const id = `ch_${Date.now()}_${crypto.randomUUID().slice(0, 6)}`;
  const rawDiffs = Array.isArray(diff)
    ? diff.map((d) => {
        if (d && d.elementName && d.fieldName) return d;
        const desc = describeDiffPath(d?.field || '', { sectionId, sectionName });
        return {
          ...d,
          sectionId: d?.sectionId || sectionId || '',
          sectionName: d?.sectionName || sectionName || '',
          elementName: d?.elementName || desc.elementName,
          fieldName: d?.fieldName || desc.fieldName,
          label: d?.label || desc.label,
        };
      })
    : computeObjectDiff(previousValue, newValue, '', [], { sectionId, sectionName });

  const now = new Date().toISOString();
  const resolvedStatus = status || inferStatusFromAction(action, isLive);
  const summaryFields = summarizeDiffFields(rawDiffs, elementName, changedField);
  const finalPublishedAt = publishedAt || (isLive && resolvedStatus === 'published' ? now : null);

  db.prepare(`
    INSERT INTO change_history (
      id, entity_type, entity_id, page_slug, page_name, section_id, section_name,
      element_name, changed_field, change_summary, action, status,
      previous_value, new_value, diff_json, admin_user,
      approved_by, approved_at, published_at, queue_id,
      is_live, is_final_approved, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    entityType,
    String(entityId),
    String(pageSlug || ''),
    String(pageName || ''),
    String(sectionId || ''),
    String(sectionName || ''),
    String(elementName || summaryFields.elementName || ''),
    String(changedField || summaryFields.changedField || ''),
    String(changeSummary || 'Updated setting'),
    String(action || 'update'),
    String(resolvedStatus),
    JSON.stringify(previousValue ?? null),
    JSON.stringify(newValue ?? null),
    JSON.stringify(rawDiffs.slice(0, 80)),
    String(adminUser || 'admin'),
    String(approvedBy || ''),
    approvedAt || null,
    finalPublishedAt,
    String(queueId || ''),
    isLive ? 1 : 0,
    isFinalApproved && isLive && resolvedStatus === 'published' ? 1 : 0,
    now
  );

  return id;
}

export function recordPageChanges(
  db,
  {
    pageRow,
    prevSections = [],
    nextSections = [],
    prevSeo = {},
    nextSeo = {},
    action = 'publish',
    status = '',
    adminUser = 'admin',
    approvedBy = '',
    approvedAt = null,
    publishedAt = null,
    queueId = '',
    isLive = true,
    isFinalApproved = false,
  }
) {
  const pageSlug = pageRow.slug;
  const pageName = getPageDisplayName(pageSlug, pageRow.title);
  const prevMap = new Map(prevSections.map((s) => [s.id, s]));
  const nextMap = new Map(nextSections.map((s) => [s.id, s]));
  const recordedIds = [];

  for (const nextSec of nextSections) {
    const prevSec = prevMap.get(nextSec.id);
    if (!prevSec) {
      recordedIds.push(
        recordChangeHistory(db, {
          entityType: 'section',
          entityId: pageSlug,
          pageSlug,
          pageName,
          sectionId: nextSec.id,
          sectionName: nextSec.name || nextSec.id,
          elementName: 'Entire Section',
          changedField: 'Section Added',
          changeSummary: `Added section "${nextSec.name || nextSec.id}" on ${pageName}`,
          action: action === 'save_draft' || action === 'discard_unsaved' ? action : 'create',
          status: status || inferStatusFromAction(action, isLive),
          previousValue: null,
          newValue: nextSec,
          diff: [
            {
              field: `section:${nextSec.id}`,
              sectionId: nextSec.id,
              sectionName: nextSec.name || nextSec.id,
              elementName: 'Entire Section',
              fieldName: 'Section Added',
              label: 'Entire Section — Section Added',
              type: 'added',
              previous: null,
              current: nextSec.name || nextSec.id,
            },
          ],
          adminUser,
          approvedBy,
          approvedAt,
          publishedAt,
          queueId,
          isLive,
          isFinalApproved,
        })
      );
    } else if (JSON.stringify(prevSec) !== JSON.stringify(nextSec)) {
      const diffs = computeObjectDiff(prevSec, nextSec, '', [], {
        sectionId: nextSec.id,
        sectionName: nextSec.name || nextSec.id,
      });
      const summary = summarizeDiffFields(diffs);
      const topLabels = diffs.slice(0, 3).map((d) => d.label).join(', ');
      recordedIds.push(
        recordChangeHistory(db, {
          entityType: 'section',
          entityId: pageSlug,
          pageSlug,
          pageName,
          sectionId: nextSec.id,
          sectionName: nextSec.name || nextSec.id,
          elementName: summary.elementName,
          changedField: summary.changedField,
          changeSummary: topLabels
            ? `Updated ${nextSec.name || nextSec.id}: ${topLabels}${diffs.length > 3 ? ` (+${diffs.length - 3} more)` : ''}`
            : `Updated ${nextSec.name || nextSec.id}`,
          action,
          status,
          previousValue: prevSec,
          newValue: nextSec,
          diff: diffs,
          adminUser,
          approvedBy,
          approvedAt,
          publishedAt,
          queueId,
          isLive,
          isFinalApproved,
        })
      );
    }
  }

  for (const prevSec of prevSections) {
    if (!nextMap.has(prevSec.id)) {
      recordedIds.push(
        recordChangeHistory(db, {
          entityType: 'section',
          entityId: pageSlug,
          pageSlug,
          pageName,
          sectionId: prevSec.id,
          sectionName: prevSec.name || prevSec.id,
          elementName: 'Entire Section',
          changedField: 'Section Removed',
          changeSummary: `Removed section "${prevSec.name || prevSec.id}" from ${pageName}`,
          action: action === 'save_draft' || action === 'discard_unsaved' ? action : 'delete',
          status: status || inferStatusFromAction(action, isLive),
          previousValue: prevSec,
          newValue: null,
          diff: [
            {
              field: `section:${prevSec.id}`,
              sectionId: prevSec.id,
              sectionName: prevSec.name || prevSec.id,
              elementName: 'Entire Section',
              fieldName: 'Section Removed',
              label: 'Entire Section — Section Removed',
              type: 'removed',
              previous: prevSec.name || prevSec.id,
              current: null,
            },
          ],
          adminUser,
          approvedBy,
          approvedAt,
          publishedAt,
          queueId,
          isLive,
          isFinalApproved,
        })
      );
    }
  }

  if (JSON.stringify(prevSeo) !== JSON.stringify(nextSeo)) {
    const seoDiffs = computeObjectDiff(prevSeo, nextSeo, 'seo', [], {
      sectionId: 'seo',
      sectionName: 'Page SEO Settings',
    });
    const summary = summarizeDiffFields(seoDiffs, 'SEO Metadata', 'SEO Settings');
    const topFields = seoDiffs.slice(0, 3).map((d) => d.label).join(', ');
    recordedIds.push(
      recordChangeHistory(db, {
        entityType: 'seo',
        entityId: pageSlug,
        pageSlug,
        pageName,
        sectionId: 'seo',
        sectionName: 'Page SEO Settings',
        elementName: summary.elementName,
        changedField: summary.changedField,
        changeSummary: topFields ? `Updated ${pageName} SEO: ${topFields}` : `Updated ${pageName} SEO settings`,
        action,
        status,
        previousValue: prevSeo,
        newValue: nextSeo,
        diff: seoDiffs,
        adminUser,
        approvedBy,
        approvedAt,
        publishedAt,
        queueId,
        isLive,
        isFinalApproved,
      })
    );
  }

  return recordedIds;
}

export function recordSiteConfigChange(
  db,
  { key, pageName = 'Global Settings', sectionName, prevVal, nextVal, action = 'publish', status = '', adminUser = 'admin', approvedBy = '', approvedAt = null, publishedAt = null, queueId = '', isLive = true, isFinalApproved = false, customSummary = '' }
) {
  if (JSON.stringify(prevVal) === JSON.stringify(nextVal)) return null;
  const resolvedPageSlug = key === 'footer_config' ? 'footer' : key === 'social_media_config' ? 'global-footer' : 'global';
  const resolvedPageName = key === 'footer_config' && (!pageName || pageName === 'Global Settings') ? 'Footer' : pageName;
  const diffs = computeObjectDiff(prevVal, nextVal, key === 'social_media_config' ? 'social_media' : key, [], {
    sectionId: key,
    sectionName: sectionName || key,
  });
  const summary = summarizeDiffFields(diffs);
  const topFields = diffs.slice(0, 3).map((d) => d.label).join(', ');
  const entityType = key === 'social_media_config' ? 'social' : key.startsWith('design_') || key === 'header_config' || key === 'footer_config' ? 'design' : 'settings';

  return recordChangeHistory(db, {
    entityType,
    entityId: key,
    pageSlug: resolvedPageSlug,
    pageName: resolvedPageName,
    sectionId: key,
    sectionName: sectionName || key,
    elementName: summary.elementName,
    changedField: summary.changedField,
    changeSummary: customSummary || (topFields ? `Updated ${sectionName}: ${topFields}` : `Updated ${sectionName}`),
    action,
    status,
    previousValue: prevVal,
    newValue: nextVal,
    diff: diffs,
    adminUser,
    approvedBy,
    approvedAt,
    publishedAt,
    queueId,
    isLive,
    isFinalApproved,
  });
}

export function restoreChangeHistoryEntry(db, entry, { actorEmail = 'admin', ipAddress = '' } = {}) {
  const prevVal = JSON.parse(entry.previous_value);
  const currVal = JSON.parse(entry.new_value);
  const now = new Date().toISOString();

  // Safety requirement: Create automatic backup before every restoration
  createBackup(db, {
    label: `Auto Pre-Restore Change (${entry.page_name || entry.entity_type} - ${entry.section_name || entry.entity_id})`,
    backupType: 'automatic',
    createdBy: actorEmail,
  });

  if (entry.entity_type === 'section') {
    const pageRow = db.prepare('SELECT * FROM pages WHERE slug = ?').get(entry.page_slug || entry.entity_id);
    if (!pageRow) throw new Error(`Page "${entry.page_slug || entry.entity_id}" not found.`);

    const draftSections = JSON.parse(pageRow.draft_sections || '[]');
    const pubSections = JSON.parse(pageRow.published_sections || '[]');
    const targetSecId = entry.section_id;

    // Save pre-restore full page version snapshot so nothing is ever lost
    recordVersion(db, {
      id: `vh_${crypto.randomUUID().slice(0, 8)}`,
      entityType: 'page',
      entityId: pageRow.slug,
      entityLabel: pageRow.title,
      action: 'pre_restore',
      snapshot: { sections: pubSections, seo: JSON.parse(pageRow.published_seo || '{}') },
      summary: `Pre-restore snapshot before restoring "${entry.section_name}"`,
      createdBy: actorEmail,
    });

    const applyToList = (list) => {
      const idx = list.findIndex((s) => s.id === targetSecId);
      if (prevVal === null) {
        // Original change added this section -> restoring previous state removes only this section
        return list.filter((s) => s.id !== targetSecId);
      }
      if (idx >= 0) {
        const copy = [...list];
        copy[idx] = prevVal;
        return copy;
      }
      return [...list, prevVal].sort((a, b) => (a.order || 0) - (b.order || 0));
    };

    const nextDraftSections = applyToList(draftSections);
    const nextPubSections = applyToList(pubSections);
    const currentLiveBefore = pubSections.find((s) => s.id === targetSecId) || null;

    db.prepare(`
      UPDATE pages
      SET draft_sections = ?, published_sections = ?, has_unpublished_changes = 0, updated_at = ?, published_at = ?
      WHERE slug = ?
    `).run(JSON.stringify(nextDraftSections), JSON.stringify(nextPubSections), now, now, pageRow.slug);

    recordChangeHistory(db, {
      entityType: 'section',
      entityId: pageRow.slug,
      pageSlug: pageRow.slug,
      pageName: getPageDisplayName(pageRow.slug, pageRow.title),
      sectionId: targetSecId,
      sectionName: entry.section_name,
      changeSummary: `Restored "${entry.section_name}" on ${getPageDisplayName(pageRow.slug, pageRow.title)} (from ${new Date(entry.created_at).toLocaleString()})`,
      action: 'restore',
      previousValue: currentLiveBefore,
      newValue: prevVal,
      adminUser: actorEmail,
      isLive: true,
    });
  } else if (entry.entity_type === 'seo' && entry.page_slug && entry.page_slug !== 'global') {
    const pageRow = db.prepare('SELECT * FROM pages WHERE slug = ?').get(entry.page_slug);
    if (!pageRow) throw new Error(`Page "${entry.page_slug}" not found.`);
    if (!prevVal || typeof prevVal !== 'object') throw new Error('No previous SEO snapshot to restore.');

    const currentPubSeo = JSON.parse(pageRow.published_seo || '{}');
    recordVersion(db, {
      id: `vh_${crypto.randomUUID().slice(0, 8)}`,
      entityType: 'page',
      entityId: pageRow.slug,
      entityLabel: pageRow.title,
      action: 'pre_restore',
      snapshot: { sections: JSON.parse(pageRow.published_sections || '[]'), seo: currentPubSeo },
      summary: 'Pre-restore snapshot before restoring Page SEO',
      createdBy: actorEmail,
    });

    const seoStr = JSON.stringify(prevVal);
    db.prepare(`
      UPDATE pages
      SET draft_seo = ?, published_seo = ?, has_unpublished_changes = 0, updated_at = ?, published_at = ?
      WHERE slug = ?
    `).run(seoStr, seoStr, now, now, pageRow.slug);

    recordChangeHistory(db, {
      entityType: 'seo',
      entityId: pageRow.slug,
      pageSlug: pageRow.slug,
      pageName: getPageDisplayName(pageRow.slug, pageRow.title),
      sectionId: 'seo',
      sectionName: 'Page SEO Settings',
      changeSummary: `Restored SEO settings for ${getPageDisplayName(pageRow.slug, pageRow.title)}`,
      action: 'restore',
      previousValue: currentPubSeo,
      newValue: prevVal,
      adminUser: actorEmail,
      isLive: true,
    });
  } else if (entry.entity_type === 'social' || entry.entity_type === 'design' || entry.entity_type === 'settings' || entry.entity_type === 'seo' || entry.entity_type === 'site_configs') {
    const wrappedCfgKey = entry.entity_type === 'site_configs' && prevVal?.configs ? Object.keys(prevVal.configs)[0] : null;
    const cfgKey = wrappedCfgKey || entry.section_id || entry.entity_id;
    const restoredCfg = prevVal?.configs && cfgKey in prevVal.configs ? prevVal.configs[cfgKey] : prevVal;
    const row = db.prepare('SELECT * FROM site_configs WHERE key = ?').get(cfgKey);
    if (!row) throw new Error(`Configuration "${cfgKey}" not found.`);
    if (restoredCfg === null || restoredCfg === undefined) throw new Error('No previous configuration snapshot to restore.');

    const currentPubVal = JSON.parse(row.published_value);
    const valStr = JSON.stringify(restoredCfg);

    db.prepare(`
      UPDATE site_configs
      SET draft_value = ?, published_value = ?, has_unpublished_changes = 0, updated_at = ?, published_at = ?
      WHERE key = ?
    `).run(valStr, valStr, now, now, cfgKey);

    recordVersion(db, {
      id: `vh_${crypto.randomUUID().slice(0, 8)}`,
      entityType: entry.entity_type,
      entityId: cfgKey,
      entityLabel: entry.section_name || cfgKey,
      action: 'restore',
      snapshot: restoredCfg,
      summary: `Restored ${entry.section_name || cfgKey} to previous value`,
      createdBy: actorEmail,
    });

    recordChangeHistory(db, {
      entityType: entry.entity_type,
      entityId: cfgKey,
      pageSlug: entry.page_slug,
      pageName: entry.page_name,
      sectionId: entry.section_id || cfgKey,
      sectionName: entry.section_name,
      changeSummary: `Restored "${entry.section_name || cfgKey}" (from ${new Date(entry.created_at).toLocaleString()})`,
      action: 'restore',
      previousValue: currentPubVal,
      newValue: restoredCfg,
      adminUser: actorEmail,
      isLive: true,
    });
  } else if (entry.entity_type === 'product') {
    const prod = db.prepare('SELECT * FROM products WHERE id = ?').get(entry.entity_id);
    const restoredProd = prevVal?.product || prevVal;
    if (!prod || !restoredProd) throw new Error('Product snapshot not found.');
    const curPub = prod.published_data ? JSON.parse(prod.published_data) : JSON.parse(prod.draft_data);
    const valStr = JSON.stringify(restoredProd);
    db.prepare(`
      UPDATE products SET draft_data = ?, published_data = ?, has_unpublished_changes = 0, updated_at = ?, published_at = ?
      WHERE id = ?
    `).run(valStr, valStr, now, now, prod.id);
    recordChangeHistory(db, {
      entityType: 'product',
      entityId: prod.id,
      pageSlug: 'products',
      pageName: 'Product',
      sectionId: prod.id,
      sectionName: entry.section_name,
      changeSummary: `Restored product "${entry.section_name}"`,
      action: 'restore',
      previousValue: curPub,
      newValue: restoredProd,
      adminUser: actorEmail,
      isLive: true,
    });
  } else if (entry.entity_type === 'blog') {
    const blog = db.prepare('SELECT * FROM blogs WHERE id = ?').get(entry.entity_id);
    const restoredBlog = prevVal?.blog || prevVal;
    if (!blog || !restoredBlog) throw new Error('Blog snapshot not found.');
    const curPub = blog.published_data ? JSON.parse(blog.published_data) : JSON.parse(blog.draft_data);
    const valStr = JSON.stringify(restoredBlog);
    db.prepare(`
      UPDATE blogs SET draft_data = ?, published_data = ?, has_unpublished_changes = 0, updated_at = ?, published_at = ?
      WHERE id = ?
    `).run(valStr, valStr, now, now, blog.id);
    recordChangeHistory(db, {
      entityType: 'blog',
      entityId: blog.id,
      pageSlug: 'blog',
      pageName: 'Blog',
      sectionId: blog.id,
      sectionName: entry.section_name,
      changeSummary: `Restored blog post "${entry.section_name}"`,
      action: 'restore',
      previousValue: curPub,
      newValue: restoredBlog,
      adminUser: actorEmail,
      isLive: true,
    });
  } else if (entry.entity_type === 'product_order') {
    const catSlug = prevVal?.category || entry.entity_id;
    const orderedIds = Array.isArray(prevVal?.orderedIds) ? prevVal.orderedIds : [];
    if (!catSlug || orderedIds.length === 0) throw new Error('Previous product order snapshot not found.');

    const currRows = db.prepare('SELECT id, slug, draft_data, published_data, sort_order, published_sort_order FROM products WHERE category = ? ORDER BY COALESCE(published_sort_order, sort_order) ASC, id ASC').all(catSlug);
    const curLiveSnapshot = {
      category: catSlug,
      categoryName: prevVal.categoryName || catSlug,
      orderedIds: currRows.map((r) => r.id),
      items: currRows.map((r, i) => {
        const d = JSON.parse(r.published_data || r.draft_data);
        return { id: r.id, slug: r.slug, name: d.name || r.id, position: i + 1 };
      }),
    };

    const updStmt = db.prepare('UPDATE products SET sort_order = ?, published_sort_order = ?, draft_data = ?, published_data = ?, has_unpublished_changes = 0, updated_at = ?, published_at = ? WHERE id = ? AND category = ?');
    const rowMap = new Map(currRows.map((r) => [r.id, r]));
    orderedIds.forEach((pid, idx) => {
      const r = rowMap.get(pid);
      if (!r) return;
      const pos = idx + 1;
      const dd = JSON.parse(r.draft_data);
      dd.sortOrder = pos;
      const pd = r.published_data ? JSON.parse(r.published_data) : { ...dd };
      pd.sortOrder = pos;
      updStmt.run(pos, pos, JSON.stringify(dd), JSON.stringify(pd), now, now, pid, catSlug);
    });

    recordChangeHistory(db, {
      entityType: 'product_order',
      entityId: catSlug,
      pageSlug: 'products',
      pageName: 'Product',
      sectionId: `order:${catSlug}`,
      sectionName: entry.section_name || `${catSlug} Display Order`,
      changeSummary: `Restored "${entry.section_name || catSlug}" display positions`,
      action: 'restore',
      previousValue: curLiveSnapshot,
      newValue: prevVal,
      adminUser: actorEmail,
      isLive: true,
    });
  } else if (entry.entity_type === 'page') {
    const pageRow = db.prepare('SELECT * FROM pages WHERE slug = ?').get(entry.page_slug || entry.entity_id);
    if (!pageRow || !prevVal || !Array.isArray(prevVal.sections)) {
      throw new Error('Previous page snapshot not found.');
    }
    const curPub = {
      sections: JSON.parse(pageRow.published_sections || '[]'),
      seo: JSON.parse(pageRow.published_seo || '{}'),
    };
    const nextSecs = JSON.stringify(prevVal.sections);
    const nextSeo = JSON.stringify(prevVal.seo || curPub.seo);
    db.prepare(`
      UPDATE pages SET draft_sections = ?, published_sections = ?, draft_seo = ?, published_seo = ?, has_unpublished_changes = 0, updated_at = ?, published_at = ?
      WHERE slug = ?
    `).run(nextSecs, nextSecs, nextSeo, nextSeo, now, now, pageRow.slug);
    recordChangeHistory(db, {
      entityType: 'page',
      entityId: pageRow.slug,
      pageSlug: pageRow.slug,
      pageName: getPageDisplayName(pageRow.slug, pageRow.title),
      sectionId: 'full-page',
      sectionName: entry.section_name || 'Full Page Content',
      changeSummary: `Restored "${entry.section_name || pageRow.title}" (from ${new Date(entry.created_at).toLocaleString()})`,
      action: 'restore',
      previousValue: curPub,
      newValue: { sections: prevVal.sections, seo: prevVal.seo || curPub.seo },
      adminUser: actorEmail,
      isLive: true,
    });
  } else {
    throw new Error('This change type cannot be automatically restored.');
  }

  exportPublishedIntegrationBundle(db);

  logActivity(db, {
    userEmail: actorEmail,
    action: 'CHANGE_HISTORY_RESTORED',
    targetType: entry.entity_type,
    targetId: entry.entity_id,
    details: `Restored change "${entry.change_summary}" (${entry.id})`,
    ipAddress,
  });

  return { restoredAt: now, previousValue: prevVal, replacedValue: currVal };
}
