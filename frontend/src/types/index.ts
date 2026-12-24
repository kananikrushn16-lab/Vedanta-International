export interface AdminUser {
  id: string;
  name: string;
  loginId?: string;
  email: string;
  secondaryEmail?: string;
  role: string;
}

export interface ImageCropConfig {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface SectionImageSlot {
  slot: string;
  label: string;
  url: string;
  alt: string;
  title: string;
  width: number | null;
  height: number | null;
  customWidth?: string;
  customHeight?: string;
  position?: string;
  fit?: 'cover' | 'contain' | 'fill' | 'none';
  alignment?: 'left' | 'center' | 'right';
  borderRadius?: string;
  opacity?: string;
  linkUrl?: string;
  linkTarget?: '_self' | '_blank';
  crop?: ImageCropConfig | null;
}

export interface SectionButton {
  text: string;
  link: string;
  style?: string;
  target?: '_self' | '_blank';
  size?: 'sm' | 'md' | 'lg';
  bgColor?: string;
  textColor?: string;
  hoverBgColor?: string;
  hoverTextColor?: string;
  borderColor?: string;
  borderRadius?: string;
}

export interface ResponsiveOverride {
  fontSize: string;
  imageWidth: string;
  imageHeight: string;
  sectionHeight: string;
  sectionWidth: string;
  padding: string;
  margin: string;
  alignment: string;
  columns: string;
  visible: boolean;
  imagePosition: string;
  imageSize?: string;
}

export interface ElementStyleProps {
  // Background
  backgroundColor?: string;
  backgroundGradient?: string;
  backgroundImage?: string;
  backgroundPosition?: string;
  backgroundSize?: string;
  backgroundOpacity?: string;
  overlayColor?: string;
  overlayOpacity?: string;
  // Typography & Color
  color?: string;
  headingColor?: string;
  fontFamily?: string;
  fontSize?: string;
  fontWeight?: string;
  lineHeight?: string;
  letterSpacing?: string;
  textAlign?: string;
  textDecoration?: string;
  textTransform?: string;
  // Size
  width?: string;
  height?: string;
  minWidth?: string;
  maxWidth?: string;
  minHeight?: string;
  maxHeight?: string;
  // Spacing
  paddingTop?: string;
  paddingRight?: string;
  paddingBottom?: string;
  paddingLeft?: string;
  marginTop?: string;
  marginRight?: string;
  marginBottom?: string;
  marginLeft?: string;
  gap?: string;
  // Border
  borderWidth?: string;
  borderStyle?: string;
  borderColor?: string;
  borderRadius?: string;
  // Effects
  boxShadow?: string;
  opacity?: string;
  transition?: string;
  hoverBackgroundColor?: string;
  hoverColor?: string;
  hoverTransform?: string;
  hoverBoxShadow?: string;
  // Position & Alignment
  position?: string;
  top?: string;
  right?: string;
  bottom?: string;
  left?: string;
  zIndex?: string;
  display?: string;
  flexDirection?: string;
  justifyContent?: string;
  alignItems?: string;
  gridTemplateColumns?: string;
}

export interface ElementStyleEntry {
  desktop?: ElementStyleProps;
  tablet?: ElementStyleProps;
  mobile?: ElementStyleProps;
}

export interface PageSection {
  id: string;
  type: string;
  selector: string;
  name: string;
  visible: boolean;
  locked?: boolean;
  order: number;
  controls: {
    hasBadge?: boolean;
    hasHeading?: boolean;
    hasSubheading?: boolean;
    hasParagraphs?: boolean;
    hasButtons?: boolean;
    hasImages?: boolean;
    hasItems?: boolean;
    hasStats?: boolean;
    imageMode?: string;
  };
  content: {
    badge?: string;
    heading?: string;
    headingHtml?: string;
    subheading?: string;
    paragraphs?: string[];
    buttons?: SectionButton[];
    items?: any[];
    stats?: { number: string; label: string }[];
    labels?: Record<string, string>;
  };
  images: SectionImageSlot[];
  design: Record<string, string>;
  layout: Record<string, string>;
  elementStyles?: Record<string, ElementStyleEntry>;
  responsive: {
    desktop: ResponsiveOverride;
    tablet: ResponsiveOverride;
    mobile: ResponsiveOverride;
  };
}

export interface PageSeo {
  seoTitle: string;
  metaDescription: string;
  urlSlug: string;
  focusKeyword: string;
  additionalKeywords: string;
  countryKeywords?: string;
  countryTargets?: Record<string, string>;
  canonicalUrl: string;
  robotsIndex: 'index' | 'noindex';
  robotsFollow: 'follow' | 'nofollow';
  ogTitle: string;
  ogDescription: string;
  ogImage: string;
  twitterCard: string;
  twitterTitle: string;
  twitterDescription: string;
  twitterImage: string;
  h1Heading: string;
  h2Headings: string[];
  h3Headings: string[];
}

export interface PageSummary {
  id: string;
  slug: string;
  fileName: string;
  title: string;
  description: string;
  layoutTemplate: string;
  isCore: boolean;
  isPublished: boolean;
  showInNav: boolean;
  showInFooter: boolean;
  sortOrder: number;
  sectionCount: number;
  hasUnpublishedChanges: boolean;
  updatedAt: string;
  publishedAt: string | null;
}

export interface PageRecord extends PageSummary {
  draftSections: PageSection[];
  publishedSections: PageSection[];
  draftSeo: PageSeo;
  publishedSeo: PageSeo;
}

export interface ProductData {
  id: string;
  slug: string;
  name: string;
  category: string;
  subcategory: string;
  image: string;
  additionalImages?: string[];
  imageWidth: number | null;
  imageHeight: number | null;
  imageAlt: string;
  shortDesc: string;
  detailedDesc?: string;
  origin: string;
  varieties?: string;
  purity: string;
  moisture: string;
  admixture: string;
  packaging: string;
  moq: string;
  hsCode?: string;
  certifications?: string;
  incoterms: string;
  specs?: { label: string; value: string }[];
  isVisible: boolean;
  sortOrder: number;
  seo: {
    seoTitle: string;
    metaDescription: string;
    urlSlug: string;
    keywords: string;
    imageTitle?: string;
    countryKeywords?: string;
    countryTargets?: Record<string, string>;
    h1Heading?: string;
    focusKeyword?: string;
    additionalKeywords?: string;
    imageAlt: string;
    canonicalUrl: string;
    ogTitle: string;
    ogDescription: string;
    ogImage: string;
    schemaEnabled: boolean;
  };
}

export interface ProductCategoryRecord {
  id: string;
  slug: string;
  name: string;
  description: string;
  intro: string;
  image: string;
  bannerImage: string;
  imageAlt: string;
  sortOrder: number;
  isVisible: boolean;
  isPublished: boolean;
  hasUnpublishedChanges: boolean;
  updatedAt: string | null;
  publishedAt: string | null;
  productCount: number;
  seo: {
    seoTitle: string;
    metaDescription: string;
    urlSlug: string;
    h1Heading: string;
    focusKeyword: string;
    keywords: string;
    imageAlt: string;
    canonicalUrl: string;
    robotsIndex: 'index' | 'noindex';
    robotsFollow: 'follow' | 'nofollow';
    ogTitle: string;
    ogDescription: string;
    ogImage: string;
  };
}

export interface ExportInquiryRecord {
  id: string;
  product_id: string;
  product_name: string;
  category_slug: string;
  full_name: string;
  email: string;
  company_name: string;
  country: string;
  phone_code?: string;
  phone_number?: string;
  quantity: string;
  quantity_unit?: string;
  packaging_preference?: string;
  destination_port?: string;
  incoterm: string;
  message: string;
  source_url: string;
  source_type?: string;
  status: 'new' | 'reviewed' | 'quoted' | 'closed';
  email_status?: string;
  email_error?: string;
  whatsapp_status?: string;
  whatsapp_error?: string;
  created_at: string;
}

export interface ProductWrapper {
  id: string;
  slug: string;
  category: string;
  subcategory: string;
  sortOrder: number;
  publishedSortOrder?: number;
  position?: number;
  publishedPosition?: number;
  hasPendingOrderChange?: boolean;
  isVisible: boolean;
  hasUnpublishedChanges: boolean;
  isPublished: boolean;
  updatedAt: string;
  publishedAt: string | null;
  draft: ProductData;
  published: ProductData | null;
}

export interface BlogData {
  id: string;
  title: string;
  slug: string;
  category: string;
  date: string;
  dateFormatted: string;
  readTime: string;
  author: string;
  image: string;
  imageWidth: number | null;
  imageHeight: number | null;
  imageAlt: string;
  shortDesc: string;
  content: string;
  status: 'published' | 'draft' | 'scheduled';
  scheduledAt: string | null;
  seo: {
    seoTitle: string;
    metaDescription: string;
    urlSlug: string;
    focusKeyword: string;
    additionalKeywords: string;
  countryKeywords?: string;
  countryTargets?: Record<string, string>;
    imageAlt: string;
    canonicalUrl: string;
    ogTitle: string;
    ogDescription: string;
    ogImage: string;
    articleSchemaEnabled: boolean;
  };
}

export interface BlogWrapper {
  id: string;
  slug: string;
  category: string;
  status: 'published' | 'draft' | 'scheduled';
  scheduledAt: string | null;
  hasUnpublishedChanges: boolean;
  createdAt: string;
  updatedAt: string;
  publishedAt: string | null;
  draft: BlogData;
  published: BlogData | null;
}

export interface MediaFile {
  id: string;
  file_path: string;
  original_name: string;
  source: 'reference' | 'uploaded';
  folder: string;
  mime_type: string;
  format: string;
  file_size: number;
  width: number | null;
  height: number | null;
  alt_text: string;
  title: string;
  description: string;
  created_at: string;
  updated_at: string;
}
