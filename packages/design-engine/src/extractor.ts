import type {
  BrandAttribute,
  ConstraintItem,
  ContentRequirementItem,
  EngagementMode,
  FunctionalRequirementItem,
  PlannedPage,
  ProductCategoryEnum,
  ProjectAnalysisResult,
  RequirementConfidence,
  RequirementIntelligenceContent,
  RequirementOrigin,
  RequirementPriority,
  RequirementProvenanceItem,
  TechnologyRestrictionItem,
  VisualPreferenceItem,
  WebsiteTypeEnum,
} from '@uiforge/contracts';
import type { NormalizedRequirementContext } from './types.js';
import {
  evaluatePatternIntent,
  findSegmentEvidence,
  hasPositiveMention,
  splitPolaritySegments,
  type PolaritySegment,
} from './polarity.js';

export interface ExtractedDimensions {
  productCategory: RequirementIntelligenceContent['productCategory'];
  targetAudience: RequirementIntelligenceContent['targetAudience'];
  businessGoals: RequirementIntelligenceContent['businessGoals'];
  websiteType: RequirementIntelligenceContent['websiteType'];
  pages: RequirementIntelligenceContent['pages'];
  functionalRequirements: FunctionalRequirementItem[];
  brandPersonality: RequirementIntelligenceContent['brandPersonality'];
  contentRequirements: RequirementIntelligenceContent['contentRequirements'];
  visualPreferences: RequirementIntelligenceContent['visualPreferences'];
  existingConstraints: RequirementIntelligenceContent['existingConstraints'];
  technologyRestrictions: RequirementIntelligenceContent['technologyRestrictions'];
}

const CATEGORY_PATTERNS: Array<{
  category: ProductCategoryEnum;
  regex: RegExp;
  label: string;
}> = [
  {
    category: 'ecommerce',
    regex:
      /\b(?:e-?commerce|online\s+store|clothing|apparel|fashion|retail|shop|boutique|checkout|cart|products?\s+catalog|storefront|kapde|duka+n)\b/i,
    label: 'e-commerce/retail cues',
  },
  {
    category: 'marketplace',
    regex:
      /\b(?:marketplace|multi-?vendor|buyers?\s+and\s+sellers?|listings?\s+platform|vendors?)\b/i,
    label: 'marketplace/multi-vendor cues',
  },
  {
    category: 'fintech',
    regex:
      /\b(?:fintech|banking|payments?\s+platform|ledger|invoice|invoicing|trading|wallet|accounting|financial|billing\s+platform|treasury)\b/i,
    label: 'fintech/financial cues',
  },
  {
    category: 'healthcare',
    regex:
      /\b(?:healthcare|clinic|hospital|patient|medical|telemedicine|ehr|emr|doctor|appointment\s+booking|clinical|pharmacy)\b/i,
    label: 'healthcare/clinical cues',
  },
  {
    category: 'education',
    regex:
      /\b(?:education|learning|lms|courses?|students?|teachers?|curriculum|training\s+platform|edtech|quiz|academy|classroom)\b/i,
    label: 'education/LMS cues',
  },
  {
    category: 'developer-tools',
    regex:
      /\b(?:developer\s+tools?|devtools?|cli|sdk|api\s+docs?|api\s+documentation|ide|code\s+editor|debugger|terminal|webhook|playground)\b/i,
    label: 'developer-tool cues',
  },
  {
    category: 'enterprise-saas',
    regex:
      /\b(?:saas|b2b\s+platform|enterprise\s+software|workspace|multi-?tenant|subscription\s+platform|crm|erp|project\s+management|workflow\s+automation)\b/i,
    label: 'enterprise-SaaS cues',
  },
  {
    category: 'dashboards',
    regex:
      /\b(?:dashboards?|analytics|metrics|kpi|monitoring|telemetry|reporting\s+view|bi\s+tool|data\s+visualization)\b/i,
    label: 'analytics/dashboard cues',
  },
  {
    category: 'administration',
    regex:
      /\b(?:admin\s+panel|administration|back-?office|internal\s+tool|rbac|audit\s+log|user\s+management|moderation\s+console|control\s+(?:console|panel|room)|scada|power[- ]plant\s+control)\b/i,
    label: 'administration/back-office cues',
  },
  {
    category: 'editorial',
    regex:
      /\b(?:editorial|magazine|journal|publication|journalism|newspaper|blog|articles?|long-?form\s+reading|newsletter)\b/i,
    label: 'editorial/publishing cues',
  },
  {
    category: 'portfolio',
    regex:
      /\b(?:portfolio|case\s+stud(?:y|ies)|personal\s+site|showcase\s+my\s+work|designer\s+site|photographer\s+site)\b/i,
    label: 'portfolio cues',
  },
  {
    category: 'community',
    regex:
      /\b(?:community|forum|social\s+network|discussion\s+board|members?\s+hub|comments?\s+feed|user\s+groups?)\b/i,
    label: 'community platform cues',
  },
  {
    category: 'consumer-applications',
    regex:
      /\b(?:consumer\s+app|fitness|recipe|travel\s+planner|habit\s+tracker|music\s+player|lifestyle\s+app|mobile-?first\s+app)\b/i,
    label: 'consumer-app cues',
  },
  {
    category: 'business-website',
    regex:
      /\b(?:company\s+website|agency|consulting|law\s+firm|restaurant|bakery|salon|local\s+business|service\s+business|corporate\s+website|website\s+for\s+my)\b/i,
    label: 'business-website cues',
  },
];

const PHASE_05_PATTERN_MAP: Record<ProductCategoryEnum, string[]> = {
  ecommerce: ['PATT-ECM-001'],
  marketplace: ['PATT-ECM-001'],
  fintech: ['PATT-FIN-001'],
  healthcare: ['PATT-HLT-001'],
  education: ['PATT-EDU-001'],
  'developer-tools': ['PATT-DEV-001'],
  'enterprise-saas': ['PATT-ENT-001'],
  dashboards: ['PATT-DSB-001'],
  administration: ['PATT-ADM-001'],
  editorial: ['PATT-EDT-001'],
  portfolio: ['PATT-MKT-001'],
  community: [],
  'consumer-applications': ['PATT-CON-001'],
  'business-website': ['PATT-MKT-001'],
  other: ['PATT-MKT-001'],
  unknown: [],
};

const BRAND_ATTRIBUTES_MAP: Array<{
  attribute: string;
  regex: RegExp;
  designIntentions: string[];
  avoidStereotypes: string[];
}> = [
  {
    attribute: 'premium',
    regex: /\b(?:premium|high-?end|upscale|elevated|refined)\b/i,
    designIntentions: [
      'Intentional typographic hierarchy and disciplined spacing scale',
      'Cohesive surface and imagery treatment backed by real product photography',
    ],
    avoidStereotypes: [
      'Do not default automatically to pure black backgrounds, gold accents, or sparse unreadable text',
    ],
  },
  {
    attribute: 'minimal',
    regex: /\b(?:minimal|minimalist|clean|uncluttered|saaf)\b/i,
    designIntentions: [
      'High signal-to-noise ratio removing decorative clutter',
      'Strong whitespace grouping and clear focal hierarchy',
    ],
    avoidStereotypes: [
      'Do not remove essential labels, focus indicators, or contrast in pursuit of minimalism',
    ],
  },
  {
    attribute: 'professional',
    regex: /\b(?:professional|polished|credible|corporate|serious)\b/i,
    designIntentions: [
      'Consistent alignment, predictable navigation, and sober tone matched to domain',
      'Balanced visual weight with reliable interaction feedback states',
    ],
    avoidStereotypes: ['Avoid generic repetitive icon-card decks or hyperbolic marketing claims'],
  },
  {
    attribute: 'friendly',
    regex: /\b(?:friendly|approachable|warm|welcoming|inviting)\b/i,
    designIntentions: [
      'Clear plain-language microcopy and supportive empty/error guidance',
      'Approachable rhythm with generous interactive comfort',
    ],
    avoidStereotypes: ['Avoid patronizing slang or excessive cartoon physics in utility workflows'],
  },
  {
    attribute: 'luxury',
    regex: /\b(?:luxury|boutique|bespoke|exclusive|atelier)\b/i,
    designIntentions: [
      'Editorial pacing, expressive display typography paired with legible body copy',
      'Restrained palette emphasizing product craftsmanship and detail',
    ],
    avoidStereotypes: ['Do not substitute slow animations or low-contrast thin type for luxury'],
  },
  {
    attribute: 'playful',
    regex: /\b(?:playful|fun|energetic|vibrant|lively)\b/i,
    designIntentions: [
      'Purposeful expressive accents anchored inside accessible neutral surfaces',
      'Delightful yet brief micro-interactions respecting prefers-reduced-motion',
    ],
    avoidStereotypes: ['Avoid neon rainbow gradients on functional text or controls'],
  },
  {
    attribute: 'bold',
    regex: /\b(?:bold|confident|striking|expressive|high-?impact)\b/i,
    designIntentions: [
      'Decisive typographic scale contrast and strong compositional asymmetry where suited',
      'Controlled focal emphasis so primary actions remain unambiguous',
    ],
    avoidStereotypes: ['Do not make every element visually loud at the same time'],
  },
  {
    attribute: 'editorial',
    regex: /\b(?:editorial|magazine-?like|literary|narrative|storytelling)\b/i,
    designIntentions: [
      'Optimal reading measure (45–75 characters per line) and structured vertical rhythm',
      'Clear heading hierarchy and calm content-first framing (PATT-EDT-001)',
    ],
    avoidStereotypes: ['Avoid forcing long prose into narrow card grids'],
  },
  {
    attribute: 'trustworthy',
    regex: /\b(?:trustworthy|reliable|secure|calm|reassuring|clinical|transparent)\b/i,
    designIntentions: [
      'Accessible contrast, explicit error recovery, and honest non-exaggerated copy',
      'Tabular numerals for financial/quantitative data and clear confirmation safeguards',
    ],
    avoidStereotypes: ['Never fabricate testimonials, badges, or security claims'],
  },
  {
    attribute: 'technical',
    regex: /\b(?:technical|developer-?focused|engineering|precision|data-?centric)\b/i,
    designIntentions: [
      'Structured density, monospace accents for code/IDs, and keyboard-first affordances',
      'Clear semantic hierarchy optimized for scanning (PATT-DEV-001)',
    ],
    avoidStereotypes: ['Avoid decorative floating blobs or muddy shadows in technical tools'],
  },
  {
    attribute: 'modern',
    regex: /\b(?:modern|contemporary|fresh|current|up-?to-?date)\b/i,
    designIntentions: [
      'Fluid intrinsic layouts, container-aware components, and clean token architecture',
      'Crisp hierarchy rather than transient trend imitation',
    ],
    avoidStereotypes: [
      'Avoid gratuitous glassmorphism, purple-to-orange text gradients, or excessive bento grids',
    ],
  },
  {
    attribute: 'traditional',
    regex: /\b(?:traditional|classic|heritage|timeless|conservative)\b/i,
    designIntentions: [
      'Conventional navigation patterns, balanced symmetry, and classic serif/sans pairing',
      'High legibility and familiar task flows',
    ],
    avoidStereotypes: ['Avoid outdated low-resolution visual artifacts or non-responsive layouts'],
  },
  {
    attribute: 'experimental',
    regex: /\b(?:experimental|avant-?garde|artistic|unconventional|creative)\b/i,
    designIntentions: [
      'Deliberate compositional novelty while preserving core navigation and WCAG 2.2 AA',
      'Clear distinction between expressive showcase zones and usable controls',
    ],
    avoidStereotypes: ['Do not break keyboard operability, contrast, or mobile usability'],
  },
];

const KNOWN_TECHNOLOGIES: Array<{
  tech: string;
  area: TechnologyRestrictionItem['area'];
  regex: RegExp;
}> = [
  { tech: 'Next.js', area: 'framework', regex: /\bnext(?:\.js|js)?\b/i },
  { tech: 'React', area: 'framework', regex: /\breact(?:\.js)?\b/i },
  { tech: 'Vue', area: 'framework', regex: /\bvue(?:\.js)?\b/i },
  { tech: 'Svelte', area: 'framework', regex: /\bsvelte(?:kit)?\b/i },
  { tech: 'Angular', area: 'framework', regex: /\bangular\b/i },
  { tech: 'Vite', area: 'framework', regex: /\bvite\b/i },
  { tech: 'TypeScript', area: 'language', regex: /\btypescript\b/i },
  { tech: 'JavaScript', area: 'language', regex: /\bjavascript\b/i },
  { tech: 'Tailwind CSS', area: 'styling', regex: /\btailwind(?:\s*css)?\b/i },
  { tech: 'CSS Modules', area: 'styling', regex: /\bcss\s+modules?\b/i },
  { tech: 'Sass/SCSS', area: 'styling', regex: /\b(?:sass|scss)\b/i },
  { tech: 'Styled Components', area: 'styling', regex: /\bstyled-?components\b/i },
  { tech: 'GraphQL', area: 'backend', regex: /\bgraphql\b/i },
  { tech: 'REST API', area: 'backend', regex: /\brest\s+api\b/i },
  { tech: 'PostgreSQL', area: 'database', regex: /\bpostgres(?:ql)?\b/i },
  { tech: 'MongoDB', area: 'database', regex: /\bmongodb\b/i },
  { tech: 'Firebase', area: 'third-party-service', regex: /\bfirebase\b/i },
  { tech: 'Stripe', area: 'third-party-service', regex: /\bstripe\b/i },
  { tech: 'Vercel', area: 'hosting', regex: /\bvercel\b/i },
  { tech: 'Netlify', area: 'hosting', regex: /\bnetlify\b/i },
  { tech: 'jQuery', area: 'dependency', regex: /\bjquery\b/i },
  { tech: 'Bootstrap', area: 'styling', regex: /\bbootstrap\b/i },
  { tech: 'Material UI', area: 'dependency', regex: /\b(?:material\s*ui|mui)\b/i },
  { tech: 'shadcn/ui', area: 'dependency', regex: /\bshadcn(?:\/ui)?\b/i },
  {
    tech: 'external dependencies',
    area: 'package-installation',
    regex: /\bexternal\s+(?:dependencies|packages|libraries)\b/i,
  },
];

const FEATURE_SPECS: Array<{
  id: string;
  title: string;
  category: string;
  regex: RegExp;
  actor: string;
  expectedBehavior: string;
  acceptance: string[];
}> = [
  {
    id: 'REQ-AUTH',
    title: 'User authentication and access flow',
    category: 'authentication',
    regex:
      /\b(?:auth(?:entication)?|login|sign[\s-]?in|sign[\s-]?up(?!\s+(?:for\s+(?:the|our)\s+)?newsletter)|register|user\s+accounts?|private\s+(?:user\s+)?accounts?|sso|oauth)\b/i,
    actor: 'Registered user',
    expectedBehavior: 'Users can authenticate and access protected views securely.',
    acceptance: [
      'Login and sign-out flows include validation, loading, and error states.',
      'Protected views enforce authorized access before exposing private content.',
    ],
  },
  {
    id: 'REQ-SEARCH',
    title: 'Search interface',
    category: 'discovery',
    regex: /\b(?:search|search\s+bar|lookup|find\s+products?)\b/i,
    actor: 'End user',
    expectedBehavior:
      'Users can query available records and see matching results or clear zero-result feedback.',
    acceptance: [
      'Search input has an explicit accessible label.',
      'Zero-result queries render an actionable empty state with reset guidance.',
    ],
  },
  {
    id: 'REQ-FILTER',
    title: 'Filtering and faceting',
    category: 'discovery',
    regex: /\b(?:filter(?:s|ing)?|faceted|categories?\s+filter|price\s+range|size\s+filter)\b/i,
    actor: 'End user',
    expectedBehavior: 'Users can narrow displayed items using clearly labeled filter controls.',
    acceptance: [
      'Active filters are clearly shown and individually or globally clearable.',
      'Empty filtered states provide a Clear Filters action.',
    ],
  },
  {
    id: 'REQ-SORT',
    title: 'Sorting controls',
    category: 'discovery',
    regex: /\b(?:sort(?:ing)?|order\s+by)\b/i,
    actor: 'End user',
    expectedBehavior: 'Users can reorder lists or tables deterministically.',
    acceptance: ['Selected sort criterion and direction are visible and keyboard accessible.'],
  },
  {
    id: 'REQ-FORMS',
    title: 'Forms and validation',
    category: 'forms',
    regex:
      /\b(?:forms?|contact\s+form|checkout\s+form|intake\s+form|data\s+entry|submission|booking\s+form)\b/i,
    actor: 'End user',
    expectedBehavior:
      'Forms collect user input with clear labels, inline validation, and error recovery.',
    acceptance: [
      'Every input has a persistent visible label (never placeholder-only).',
      'Validation errors explain what failed and how to fix it.',
    ],
  },
  {
    id: 'REQ-CRUD',
    title: 'Create, edit, and delete workflows',
    category: 'data-management',
    regex:
      /\b(?:crud|create|delete|manage\s+records|manage\s+users|manage\s+products|add\s+and\s+remove|(?:edit|update)(?!\s+(?:(?:the|our|my|a)\s+)?(?:footer|header|copyright|spacing|colou?rs?|fonts?|copy|text|labels?|margins?|padding|alignment|typo|heading|logo)\b))\b/i,
    actor: 'Authorized user',
    expectedBehavior:
      'Users can manage records with clear success feedback and safeguards on deletion.',
    acceptance: [
      'Destructive actions require confirmation or reliable undo.',
      'Empty collections show an actionable onboarding state.',
    ],
  },
  {
    id: 'REQ-PAY',
    title: 'Payment and checkout flow',
    category: 'payments',
    regex:
      /\b(?:payment|pay\s+online|checkout|stripe|billing|subscription\s+checkout|razorpay|upi)\b/i,
    actor: 'Customer',
    expectedBehavior: 'Customers can review order totals and complete payment safely.',
    acceptance: [
      'Order summary displays itemized totals with tabular numerals.',
      'Pending, failure, and confirmation states prevent duplicate submissions.',
    ],
  },
  {
    id: 'REQ-CART',
    title: 'Shopping cart management',
    category: 'ecommerce',
    regex: /\b(?:cart|shopping\s+bag|add\s+to\s+cart|basket)\b/i,
    actor: 'Shopper',
    expectedBehavior: 'Shoppers can add, update quantity, and remove items before checkout.',
    acceptance: ['Cart updates reflect accurate quantities and subtotal states.'],
  },
  {
    id: 'REQ-RBAC',
    title: 'Role-based permissions',
    category: 'permissions',
    regex: /\b(?:roles?|permissions?|rbac|access\s+control|admin\s+only|staff\s+only)\b/i,
    actor: 'Administrator / User',
    expectedBehavior: 'Navigation and actions respect explicit role boundaries.',
    acceptance: ['Restricted actions are clearly gated or communicated to unauthorized roles.'],
  },
  {
    id: 'REQ-NOTIF',
    title: 'Notifications and status feedback',
    category: 'feedback',
    regex: /\b(?:notifications?|alerts?|toasts?|email\s+alerts?|reminders?)\b/i,
    actor: 'End user',
    expectedBehavior:
      'System events provide clear, accessible status feedback without relying on color alone.',
    acceptance: ['Alerts pair semantic styling with text labels and/or icons.'],
  },
  {
    id: 'REQ-RESP',
    title: 'Responsive multi-viewport behavior',
    category: 'responsive',
    regex: /\b(?:responsive|mobile|tablet|desktop|multi-?device|all\s+screens?)\b/i,
    actor: 'End user',
    expectedBehavior:
      'Layouts adapt cleanly across mobile, tablet, and desktop without horizontal overflow.',
    acceptance: [
      'Interactive targets meet WCAG 2.2 AA 24x24 CSS px minimum (44x44px recommended on coarse touch).',
      'Navigation adapts cleanly to narrow viewports.',
    ],
  },
  {
    id: 'REQ-NAV',
    title: 'Clear primary navigation',
    category: 'navigation',
    regex: /\b(?:navigation|navbar|sidebar|menu|breadcrumbs?|multi-?page)\b/i,
    actor: 'End user',
    expectedBehavior: 'Users can orient themselves and move predictably between primary sections.',
    acceptance: ['Navigation supports keyboard traversal and indicates current location.'],
  },
];

const PAGE_DICTIONARY: Array<{
  name: string;
  routeHint: string;
  regex: RegExp;
  purpose: string;
  pageMode: PlannedPage['pageMode'];
  nav: PlannedPage['navigationPlacement'];
  actions: string[];
}> = [
  {
    name: 'Home',
    routeHint: '/',
    regex: /\b(?:home(?:\s+page)?|homepage|landing\s+page)\b/i,
    purpose: 'Introduce core value proposition and route users to primary journeys.',
    pageMode: 'static',
    nav: 'primary',
    actions: ['Explore offerings', 'Trigger primary CTA'],
  },
  {
    name: 'Products / Catalog',
    routeHint: '/products',
    regex: /\b(?:products?(?:\s+page)?|catalog|shop\s+page|collections?|store\s+page)\b/i,
    purpose: 'Browse, search, and filter available items.',
    pageMode: 'dynamic',
    nav: 'primary',
    actions: ['Filter/sort items', 'Open product detail'],
  },
  {
    name: 'Product Detail',
    routeHint: '/products/[id]',
    regex: /\b(?:product\s+detail|pdp|item\s+detail)\b/i,
    purpose: 'Present item details, variants, availability, and purchase actions.',
    pageMode: 'dynamic',
    nav: 'contextual',
    actions: ['Select variant', 'Add to cart'],
  },
  {
    name: 'Cart',
    routeHint: '/cart',
    regex: /\b(?:cart(?:\s+page)?|shopping\s+bag)\b/i,
    purpose: 'Review selected items, quantities, and subtotal before checkout.',
    pageMode: 'dynamic',
    nav: 'primary',
    actions: ['Update quantities', 'Proceed to checkout'],
  },
  {
    name: 'Checkout',
    routeHint: '/checkout',
    regex: /\b(?:checkout(?:\s+page)?)\b/i,
    purpose: 'Complete shipping/billing information and confirm purchase.',
    pageMode: 'dynamic',
    nav: 'contextual',
    actions: ['Submit order'],
  },
  {
    name: 'About',
    routeHint: '/about',
    regex: /\b(?:about(?:\s+us|\s+page)?|our\s+story)\b/i,
    purpose: 'Explain organization background, mission, and credibility.',
    pageMode: 'static',
    nav: 'primary',
    actions: ['Read background', 'Contact organization'],
  },
  {
    name: 'Contact',
    routeHint: '/contact',
    regex: /\b(?:contact(?:\s+us|\s+page)?|inquiry\s+page)\b/i,
    purpose: 'Provide contact channels and an inquiry form if requested.',
    pageMode: 'static',
    nav: 'primary',
    actions: ['Submit inquiry'],
  },
  {
    name: 'Pricing',
    routeHint: '/pricing',
    regex: /\b(?:pricing(?:\s+page)?|plans?)\b/i,
    purpose: 'Compare plans, features, and terms clearly.',
    pageMode: 'static',
    nav: 'primary',
    actions: ['Compare tiers', 'Select plan'],
  },
  {
    name: 'Dashboard',
    routeHint: '/dashboard',
    regex: /\b(?:dashboard(?:\s+page)?|overview\s+page)\b/i,
    purpose: 'Display key operational metrics, status, and prioritized actions.',
    pageMode: 'dynamic',
    nav: 'authenticated',
    actions: ['Inspect metrics', 'Drill into records'],
  },
  {
    name: 'Settings',
    routeHint: '/settings',
    regex: /\b(?:settings?(?:\s+page)?|preferences?\s+page|profile\s+page)\b/i,
    purpose: 'Configure account, notification, or workspace preferences.',
    pageMode: 'dynamic',
    nav: 'authenticated',
    actions: ['Update preferences'],
  },
  {
    name: 'Login / Sign In',
    routeHint: '/login',
    regex: /\b(?:login\s+page|sign[\s-]?in\s+page|auth\s+page)\b/i,
    purpose: 'Authenticate returning users.',
    pageMode: 'static',
    nav: 'secondary',
    actions: ['Sign in'],
  },
  {
    name: 'Documentation',
    routeHint: '/docs',
    regex: /\b(?:docs?(?:\s+page)?|documentation(?:\s+page)?|api\s+reference)\b/i,
    purpose: 'Deliver structured technical guides and references.',
    pageMode: 'static',
    nav: 'primary',
    actions: ['Search docs', 'Navigate sections'],
  },
  {
    name: 'Blog / Articles',
    routeHint: '/blog',
    regex: /\b(?:blog(?:\s+page)?|articles?\s+page|news\s+page|lookbook)\b/i,
    purpose: 'Publish editorial articles, updates, or seasonal content.',
    pageMode: 'dynamic',
    nav: 'primary',
    actions: ['Read article'],
  },
  {
    name: 'Projects / Portfolio',
    routeHint: '/projects',
    regex: /\b(?:projects?\s+page|work\s+page|case\s+studies(?:\s+page)?)\b/i,
    purpose: 'Showcase selected works and detailed case studies.',
    pageMode: 'dynamic',
    nav: 'primary',
    actions: ['Inspect case study'],
  },
  {
    name: 'Admin Panel',
    routeHint: '/admin',
    regex: /\b(?:admin(?:\s+panel|\s+page)?|back-?office)\b/i,
    purpose: 'Provide authorized internal administration workflows.',
    pageMode: 'dynamic',
    nav: 'authenticated',
    actions: ['Manage records', 'Review audit status'],
  },
  {
    name: 'Appointments / Booking',
    routeHint: '/appointments',
    regex: /\b(?:appointments?|booking\s+page|schedule\s+page)\b/i,
    purpose: 'Schedule, review, or reschedule appointments.',
    pageMode: 'dynamic',
    nav: 'primary',
    actions: ['Select time slot', 'Confirm booking'],
  },
  {
    name: 'Courses',
    routeHint: '/courses',
    regex: /\b(?:courses?\s+page|curriculum\s+page|lessons?\s+page)\b/i,
    purpose: 'Browse courses, track lesson progress, and launch learning modules.',
    pageMode: 'dynamic',
    nav: 'primary',
    actions: ['Browse courses', 'Open lesson'],
  },
];

const RECOMMENDED_PAGES_BY_CATEGORY: Partial<
  Record<ProductCategoryEnum, Array<{ name: string; routeHint: string; purpose: string }>>
> = {
  ecommerce: [
    { name: 'Home', routeHint: '/', purpose: 'Highlight featured collections and entry points.' },
    {
      name: 'Products / Catalog',
      routeHint: '/products',
      purpose: 'Browse and filter catalog items.',
    },
    {
      name: 'Product Detail',
      routeHint: '/products/[id]',
      purpose: 'Inspect item details and variants.',
    },
    { name: 'Cart', routeHint: '/cart', purpose: 'Review items before purchase.' },
    {
      name: 'Contact & Policies',
      routeHint: '/contact',
      purpose: 'Customer support, shipping, and return info.',
    },
  ],
  'enterprise-saas': [
    { name: 'Dashboard', routeHint: '/dashboard', purpose: 'Primary operational overview.' },
    { name: 'Settings', routeHint: '/settings', purpose: 'Workspace and team preferences.' },
  ],
  healthcare: [
    {
      name: 'Services',
      routeHint: '/services',
      purpose: 'Clarify clinical care offerings and triage guidance.',
    },
    {
      name: 'Appointments',
      routeHint: '/appointments',
      purpose: 'Enable clear scheduling workflows.',
    },
  ],
  education: [
    {
      name: 'Courses',
      routeHint: '/courses',
      purpose: 'Organize curriculum and enrollment paths.',
    },
  ],
  portfolio: [
    { name: 'Home', routeHint: '/', purpose: 'Position capabilities and featured work.' },
    {
      name: 'Projects / Case Studies',
      routeHint: '/projects',
      purpose: 'Document outcomes and process.',
    },
    { name: 'Contact', routeHint: '/contact', purpose: 'Enable project inquiries.' },
  ],
};

function findEvidence(ctx: NormalizedRequirementContext, regex: RegExp, fallback: string): string {
  for (const clause of ctx.clauses) {
    if (regex.test(clause)) return clause.slice(0, 220);
  }
  return fallback;
}

function inferProvidedAssetType(asset: string): ContentRequirementItem['type'] {
  if (/\b(?:photos?|images?|photography|gallery|videos?|banners?|media|lookbook)\b/i.test(asset)) {
    return 'images-and-media';
  }
  if (/\b(?:logo|brand\s+assets?|brand\s+guidelines?|brand\s+kit|svg|icon\s+pack)\b/i.test(asset)) {
    return 'brand-assets';
  }
  if (/\b(?:testimonials?|reviews?|customer\s+quotes?|social\s+proof)\b/i.test(asset)) {
    return 'testimonials';
  }
  if (
    /\b(?:privacy\s+policy|terms\s+of\s+service|legal|gdpr|hipaa|compliance|disclaimer)\b/i.test(
      asset,
    )
  ) {
    return 'legal-content';
  }
  if (/\b(?:charts?|graphs?|tables?|datasets?|csv|spreadsheet|reports?)\b/i.test(asset)) {
    return 'tables-and-charts';
  }
  if (
    /\b(?:product\s+(?:info|descriptions?|catalog|pricing|skus?|inventory)|menu\s+items?)\b/i.test(
      asset,
    )
  ) {
    return 'product-information';
  }
  if (/\b(?:translations?|localization|i18n|locales?)\b/i.test(asset)) {
    return 'localization';
  }
  return 'headings-and-copy';
}

function assetMatchesCue(
  asset: ContentRequirementItem,
  cueType: ContentRequirementItem['type'],
  cueRegex: RegExp,
): boolean {
  return asset.type === cueType || cueRegex.test(asset.description);
}

/**
 * Splits a free-text audience candidate before infinitive purpose clauses
 * (e.g. "hospital pharmacy staff to manage inventory SKUs" -> "hospital pharmacy staff")
 * and trailing modifiers ("for free", "for now").
 */
function cleanAudienceCandidate(raw: string): string {
  return raw
    .trim()
    .replace(
      /\s+to\s+(?:manage|track|browse|buy|sell|view|review|create|edit|filter|search|monitor|book|access|submit|handle|help|build|run|use|organize|schedule|process|audit|update|delete|store|share|publish|explore|compare|pay|shop)\b.*$/i,
      '',
    )
    .replace(/\s+for\s+(?:free|now|testing|demo|example)$/i, '')
    .replace(/[\s,;:-]+$/g, '')
    .trim();
}

function isNonAudiencePhrase(candidate: string): boolean {
  if (candidate.length < 3) return true;
  if (
    /^(?:(?:a|an|the|my|our|their|your|this|better|easy|fast|simple|quick|more|less)\s+)?(?:tracking|managing|building|creating|viewing|booking|shopping|running|handling|editing|filtering|searching|monitoring|scheduling|organizing|storing|selling|buying|publishing|showing|making|improving|learning|testing|debugging|deploying|sending|receiving|using|keeping|protecting|preventing|supporting|finding|displaying|analyzing|reviewing|ordering|submitting|uploading|downloading|logging|auditing|exploring|comparing|browsing)\b/i.test(
      candidate,
    )
  ) {
    return true;
  }
  const nonAudienceHeadNoun =
    /^(?:(?:my|the|a|an|this|our|your|their)\s+)?(?:[a-z0-9-]+\s+){0,3}(?:clothing|business|website|web\s+app|app|application|project|store|shop|company|startup|site|platform|tool|product|service|brand|portal|dashboard|page|blog|portfolio|system|storefront|marketplace|saas|clinic|agency|restaurant|firm|now|free|testing|example|demo|mobile|desktop|inventory|stock|orders|tasks|data|records|logs|files|metrics|reports|settings|emails|messages|content|launch|release|all|everything|nothing)$/i;
  return nonAudienceHeadNoun.test(candidate);
}

/**
 * Extracts all 11 mandatory Phase 7.1 input-understanding dimensions deterministically.
 */
export function extractAllDimensions(
  ctx: NormalizedRequirementContext,
  projectAnalysis?: ProjectAnalysisResult,
): ExtractedDimensions {
  const s = ctx.structured;
  const text = ctx.lowerText;
  const brownfield = projectAnalysis?.analysis;
  const segments: PolaritySegment[] = splitPolaritySegments(ctx.clauses);
  const positiveText = segments
    .filter((seg) => seg.polarity === 'POSITIVE')
    .map((seg) => seg.text)
    .join('\n');

  // ------------------------------------------------------------------
  // 7.1.1 PRODUCT CATEGORY
  // ------------------------------------------------------------------
  const matchedCategories: ProductCategoryEnum[] = [];
  const categoryEvidence: string[] = [];
  let categoryOrigin: RequirementOrigin = 'UNRESOLVED';
  let categoryConfidence: RequirementConfidence = 'UNKNOWN';

  if (s?.productCategory) {
    const arr = Array.isArray(s.productCategory) ? s.productCategory : [s.productCategory];
    for (const c of arr) {
      if (!matchedCategories.includes(c)) matchedCategories.push(c);
    }
    categoryEvidence.push(`structured:productCategory=${arr.join(',')}`);
    categoryOrigin = 'EXPLICIT_USER_REQUIREMENT';
    categoryConfidence = 'HIGH';
  }

  for (const rule of CATEGORY_PATTERNS) {
    if (hasPositiveMention(segments, rule.regex) && !matchedCategories.includes(rule.category)) {
      matchedCategories.push(rule.category);
      categoryEvidence.push(
        `cue:${rule.label} ("${findSegmentEvidence(segments, rule.regex, ctx.sanitizedText.slice(0, 120), 'POSITIVE')}")`,
      );
    }
  }

  if (matchedCategories.length === 0) {
    matchedCategories.push('unknown');
    categoryEvidence.push('No product category cues matched supported patterns.');
  } else if (categoryOrigin === 'UNRESOLVED') {
    categoryOrigin = 'INFERRED_REQUIREMENT';
    categoryConfidence = 'MEDIUM';
  }

  // Broaden transactional-vs-showcase ambiguity check across retail/shop categories
  const businessCueMatch =
    /\b(clothing|apparel|fashion|retail|business|shop|store|bakery|furniture|shoe|boutique|jewelry|merchandise|goods)\b/i.exec(
      positiveText,
    );
  const explicitNegatedCheckout = evaluatePatternIntent(
    segments,
    /\b(?:checkout|cart|payments?)\b/i,
  ).intents.includes('PROHIBITED');
  let categoryAmbiguity: string | undefined;
  if (
    matchedCategories.includes('ecommerce') &&
    businessCueMatch &&
    !explicitNegatedCheckout &&
    !/\b(?:checkout|cart|buy\s+online|sell\s+online|catalog\s+only|wholesale|lookbook)\b/i.test(
      positiveText,
    )
  ) {
    categoryAmbiguity = `Unclear whether this ${businessCueMatch[1]!.toLowerCase()} business needs transactional online checkout or a showcase/catalog website.`;
  } else if (matchedCategories[0] === 'unknown') {
    categoryAmbiguity = 'Product domain/category could not be determined from supplied input.';
  }

  const primaryCategory = matchedCategories[0]!;
  const secondaryCategories = matchedCategories.slice(1).filter((c) => c !== 'unknown');
  const patternSet = new Set<string>();
  for (const cat of [primaryCategory, ...secondaryCategories]) {
    for (const p of PHASE_05_PATTERN_MAP[cat] ?? []) patternSet.add(p);
  }

  const productCategory: RequirementIntelligenceContent['productCategory'] = {
    primary: primaryCategory,
    secondary: secondaryCategories,
    evidence: categoryEvidence,
    confidence: categoryConfidence,
    unresolvedAmbiguity: categoryAmbiguity,
    origin: categoryOrigin,
    phase05Patterns: Array.from(patternSet).sort(),
  };

  // ------------------------------------------------------------------
  // 7.1.2 TARGET AUDIENCE (Never fabricate demographics!)
  // ------------------------------------------------------------------
  const primaryUsers: RequirementProvenanceItem[] = [];
  const secondaryUsers: RequirementProvenanceItem[] = [];
  const audienceGoals: RequirementProvenanceItem[] = [];
  const audienceNeeds: RequirementProvenanceItem[] = [];
  const a11yNeeds: RequirementProvenanceItem[] = [];
  const deviceContext: RequirementProvenanceItem[] = [];
  const geoLanguage: RequirementProvenanceItem[] = [];

  if (s?.targetAudience?.length) {
    s.targetAudience.forEach((aud, i) => {
      primaryUsers.push({
        id: `AUD-${i + 1}`,
        value: aud,
        origin: 'EXPLICIT_USER_REQUIREMENT',
        priority: 'PREFERRED',
        confidence: 'HIGH',
        approvalStatus: 'USER_STATED',
        sourceEvidence: `structured:targetAudience[${i}]`,
      });
    });
  }

  const audienceRegexes: Array<{ regex: RegExp; label: string }> = [
    {
      regex:
        /\b(?:for|targeting|aimed\s+at|serving)\s+([a-z0-9\s,&/-]{3,80}?)(?=[.,;\n]|\bwho\b|\bthat\b|\bwith\b|\band\s+(?:we|i|it|needs?)\b|$)/gi,
      label: 'explicit-audience',
    },
  ];
  for (const rule of audienceRegexes) {
    let m: RegExpExecArray | null;
    while ((m = rule.regex.exec(positiveText)) !== null) {
      const candidate = cleanAudienceCandidate(m[1] ?? '');
      if (
        !isNonAudiencePhrase(candidate) &&
        !primaryUsers.some((u) => u.value.toLowerCase() === candidate.toLowerCase())
      ) {
        primaryUsers.push({
          id: `AUD-${primaryUsers.length + 1}`,
          value: candidate,
          origin: 'EXPLICIT_USER_REQUIREMENT',
          priority: 'PREFERRED',
          confidence: 'MEDIUM',
          approvalStatus: 'USER_STATED',
          sourceEvidence: m[0].slice(0, 180),
        });
      }
    }
  }

  if (
    /\b(?:wcag|accessibility|screen\s+reader|a11y|color[\s-]?blind|keyboard\s+only|elderly|low[\s-]?vision)\b/i.test(
      text,
    )
  ) {
    a11yNeeds.push({
      id: 'AUD-A11Y-1',
      value: 'Explicit accessibility requirements noted (target WCAG 2.2 AA baseline)',
      origin: 'EXPLICIT_USER_REQUIREMENT',
      priority: 'MANDATORY',
      confidence: 'HIGH',
      approvalStatus: 'USER_STATED',
      sourceEvidence: findEvidence(
        ctx,
        /\b(?:wcag|accessibility|screen\s+reader|a11y|color[\s-]?blind|keyboard\s+only|elderly|low[\s-]?vision)\b/i,
        ctx.sanitizedText.slice(0, 120),
      ),
    });
  }

  if (
    /\b(?:mobile|smartphone|phone|tablet|desktop|on[\s-]the[\s-]go|field\s+workers?)\b/i.test(text)
  ) {
    deviceContext.push({
      id: 'AUD-DEV-1',
      value: findEvidence(
        ctx,
        /\b(?:mobile|smartphone|phone|tablet|desktop|on[\s-]the[\s-]go|field\s+workers?)\b/i,
        'multi-device context mentioned',
      ),
      origin: 'EXPLICIT_USER_REQUIREMENT',
      priority: 'PREFERRED',
      confidence: 'MEDIUM',
      approvalStatus: 'USER_STATED',
      sourceEvidence: 'Device context cue in input',
    });
  }

  if (
    /\b(?:hindi|hinglish|spanish|french|german|arabic|rtl|multilingual|india|europe|us\s+market|uk\s+market|global\s+audience|i18n|localization)\b/i.test(
      text,
    )
  ) {
    geoLanguage.push({
      id: 'AUD-GEO-1',
      value: findEvidence(
        ctx,
        /\b(?:hindi|hinglish|spanish|french|german|arabic|rtl|multilingual|india|europe|us\s+market|uk\s+market|global\s+audience|i18n|localization)\b/i,
        'language/region cue',
      ),
      origin: 'EXPLICIT_USER_REQUIREMENT',
      priority: 'PREFERRED',
      confidence: 'HIGH',
      approvalStatus: 'USER_STATED',
      sourceEvidence: 'Explicit geographic/language mention',
    });
  }

  if (/\b(?:so\s+(?:they|users|customers)\s+can|help\s+users\s+to)\b/i.test(text)) {
    audienceGoals.push({
      id: 'AUD-GOAL-1',
      value: findEvidence(
        ctx,
        /\b(?:so\s+(?:they|users|customers)\s+can|help\s+users\s+to)\b/i,
        '',
      ),
      origin: 'EXPLICIT_USER_REQUIREMENT',
      priority: 'PREFERRED',
      confidence: 'MEDIUM',
      approvalStatus: 'USER_STATED',
      sourceEvidence: 'User goal clause in input',
    });
  }

  if (/\b(?:non-?technical|beginners?|first-?time\s+users?)\b/i.test(text)) {
    audienceNeeds.push({
      id: 'AUD-NEED-1',
      value: 'Low learning curve with clear onboarding and plain-language guidance',
      origin: 'INFERRED_REQUIREMENT',
      priority: 'PREFERRED',
      confidence: 'MEDIUM',
      approvalStatus: 'PROPOSED',
      sourceEvidence: 'Non-technical/beginner audience cue',
    });
  }

  const hasB2B =
    /\b(?:b2b|enterprise|business(?:es|\s+customers?)|teams?|organizations?|companies|clinicians?|doctors?|engineers?|developers?|admins?|staff)\b/i.test(
      positiveText,
    );
  const hasB2C =
    /\b(?:b2c|consumers?|shoppers?|patients?|students?|customers?|individuals?|readers?)\b/i.test(
      positiveText,
    );
  const hasExplicitExternalConsumers =
    /\b(?:b2c|consumers?|shoppers?|external\s+customers?|general\s+public)\b/i.test(positiveText);
  const hasInternal =
    /\b(?:internal\s+(?:team|staff|tool|admins?|admin\s+panel|employees?|portal|dashboard)|back-?office)\b/i.test(
      positiveText,
    );
  let segmentType: RequirementIntelligenceContent['targetAudience']['segmentType'] = 'UNKNOWN';
  if (hasInternal && !hasExplicitExternalConsumers) segmentType = 'INTERNAL';
  else if (hasB2B && hasB2C) segmentType = 'B2B_AND_B2C';
  else if (hasB2B) segmentType = 'B2B';
  else if (hasB2C) segmentType = 'B2C';

  let technicalFamiliarity: RequirementIntelligenceContent['targetAudience']['technicalFamiliarity'] =
    'UNKNOWN';
  if (/\b(?:developers?|engineers?|devops|programmers?|technical\s+users?)\b/i.test(text)) {
    technicalFamiliarity = 'TECHNICAL';
  } else if (/\b(?:non-?technical|beginners?|general\s+public|everyday\s+users?)\b/i.test(text)) {
    technicalFamiliarity = 'BEGINNER';
  } else if (/\b(?:mixed\s+skill|both\s+beginners?\s+and\s+experts?)\b/i.test(text)) {
    technicalFamiliarity = 'MIXED';
  }

  const targetAudience: RequirementIntelligenceContent['targetAudience'] = {
    status:
      primaryUsers.length > 0 && s?.targetAudience?.length
        ? 'STATED'
        : primaryUsers.length > 0 || segmentType !== 'UNKNOWN'
          ? 'PARTIALLY_INFERRED'
          : 'UNRESOLVED',
    segmentType,
    primaryUsers,
    secondaryUsers,
    goals: audienceGoals,
    needs: audienceNeeds,
    technicalFamiliarity,
    experienceLevel: technicalFamiliarity === 'UNKNOWN' ? 'UNRESOLVED' : technicalFamiliarity,
    accessibilityNeeds: a11yNeeds,
    deviceContext,
    geographicOrLanguage: geoLanguage,
  };

  // ------------------------------------------------------------------
  // 7.1.3 BUSINESS GOALS (Never fabricate KPIs or conversion targets!)
  // ------------------------------------------------------------------
  const goals: RequirementIntelligenceContent['businessGoals']['goals'] = [];
  const proposedMetrics: RequirementProvenanceItem[] = [];

  if (s?.businessGoals?.length) {
    s.businessGoals.forEach((g, i) => {
      const measurable = /\d+%|\$\d+|\b\d+\s*(?:users?|leads?|orders?|ms|seconds?)\b/i.test(g);
      goals.push({
        id: `GOAL-${i + 1}`,
        value: g,
        goalType: 'user-defined',
        measurable,
        origin: 'EXPLICIT_USER_REQUIREMENT',
        priority: 'MANDATORY',
        confidence: 'HIGH',
        approvalStatus: 'USER_STATED',
        sourceEvidence: `structured:businessGoals[${i}]`,
      });
    });
  }

  const goalCues: Array<{ type: string; regex: RegExp; desc: string }> = [
    {
      type: 'sales-conversion',
      regex: /\b(?:sell|sales|increase\s+revenue|orders?|conversions?|checkout)\b/i,
      desc: 'Drive sales and completed orders',
    },
    {
      type: 'lead-generation',
      regex: /\b(?:leads?|inquiries|book\s+a\s+demo|quote\s+requests?|sign[\s-]?ups?)\b/i,
      desc: 'Capture qualified leads or inquiries',
    },
    {
      type: 'brand-awareness',
      regex: /\b(?:brand\s+awareness|showcase\s+brand|build\s+credibility|online\s+presence)\b/i,
      desc: 'Establish brand awareness and credibility',
    },
    {
      type: 'user-acquisition',
      regex: /\b(?:user\s+acquisition|grow\s+users?|onboarding|attract\s+customers?)\b/i,
      desc: 'Acquire and onboard new users',
    },
    {
      type: 'retention',
      regex: /\b(?:retention|repeat\s+customers?|loyalty|churn)\b/i,
      desc: 'Improve customer retention',
    },
    {
      type: 'operational-efficiency',
      regex:
        /\b(?:efficiency|streamline|save\s+time|reduce\s+errors?|automate|workflow\s+automation)\b/i,
      desc: 'Improve operational efficiency and reduce friction',
    },
    {
      type: 'information-delivery',
      regex: /\b(?:documentation|inform|educate|publish|knowledge\s+base|share\s+guides?)\b/i,
      desc: 'Deliver clear, scannable information',
    },
    {
      type: 'data-monitoring',
      regex: /\b(?:monitor(?:ing)?|track\s+(?:metrics|kpis?|health)|visibility|analytics)\b/i,
      desc: 'Monitor key operational metrics',
    },
    {
      type: 'community-engagement',
      regex: /\b(?:community\s+engagement|discussions?|collaboration)\b/i,
      desc: 'Support community engagement',
    },
    {
      type: 'customer-support',
      regex: /\b(?:support|help\s+center|self-?service|faq)\b/i,
      desc: 'Support customers and reduce support friction',
    },
  ];
  for (const cue of goalCues) {
    if (cue.regex.test(text) && !goals.some((g) => g.goalType === cue.type)) {
      const ev = findEvidence(ctx, cue.regex, cue.desc);
      const measurable = /\d+%|\$\d+|\b\d+\s*(?:users?|leads?|orders?|ms|seconds?)\b/i.test(ev);
      goals.push({
        id: `GOAL-${goals.length + 1}`,
        value: cue.desc,
        goalType: cue.type,
        measurable,
        origin: 'INFERRED_REQUIREMENT',
        priority: 'PREFERRED',
        confidence: 'MEDIUM',
        approvalStatus: 'PROPOSED',
        sourceEvidence: ev,
      });
    }
  }

  if (goals.length > 0 && !goals.some((g) => g.measurable)) {
    proposedMetrics.push({
      id: 'KPI-PROP-1',
      value:
        'Proposal only: agree on target outcome metrics (e.g., task completion rate, inquiry/order count, WCAG 2.2 AA automated/manual audit pass) before launch — no numeric targets assumed.',
      origin: 'RECOMMENDATION',
      priority: 'OPTIONAL',
      confidence: 'LOW',
      approvalStatus: 'PROPOSED',
      sourceEvidence: 'No measurable numeric KPIs supplied in requirements.',
    });
  }

  const businessGoals: RequirementIntelligenceContent['businessGoals'] = {
    status: s?.businessGoals?.length
      ? 'STATED'
      : goals.length > 0
        ? 'PARTIALLY_INFERRED'
        : 'UNRESOLVED',
    goals,
    proposedMetrics,
  };

  // ------------------------------------------------------------------
  // 7.1.4 WEBSITE / APPLICATION TYPE & ENGAGEMENT MODE
  // ------------------------------------------------------------------
  const websiteTypes: WebsiteTypeEnum[] = [];
  const typeEvidence: string[] = [];
  let typeOrigin: RequirementOrigin = 'UNRESOLVED';

  if (s?.websiteType) {
    const arr = Array.isArray(s.websiteType) ? s.websiteType : [s.websiteType];
    websiteTypes.push(...arr);
    typeEvidence.push(`structured:websiteType=${arr.join(',')}`);
    typeOrigin = 'EXPLICIT_USER_REQUIREMENT';
  }

  const typeRules: Array<{ type: WebsiteTypeEnum; regex: RegExp }> = [
    { type: 'landing-page', regex: /\blanding\s+page\b/i },
    {
      type: 'ecommerce-store',
      regex:
        /\b(?:e-?commerce(?:\s+store|\s+site)?|online\s+store|clothing\s+store|shop|boutique|storefront)\b/i,
    },
    { type: 'marketplace', regex: /\bmarketplace\b/i },
    { type: 'dashboard', regex: /\bdashboard\b/i },
    { type: 'admin-panel', regex: /\b(?:admin\s+panel|back-?office|moderation\s+console)\b/i },
    { type: 'documentation-website', regex: /\b(?:documentation|docs\s+site|api\s+docs?)\b/i },
    { type: 'portfolio', regex: /\bportfolio\b/i },
    { type: 'blog', regex: /\b(?:blog|magazine|publication)\b/i },
    { type: 'corporate-website', regex: /\b(?:corporate\s+website|company\s+website)\b/i },
    { type: 'marketing-website', regex: /\b(?:marketing\s+website|promo\s+site)\b/i },
    { type: 'web-application', regex: /\b(?:web\s+app(?:lication)?|saas|platform|portal|tool)\b/i },
  ];
  for (const r of typeRules) {
    if (hasPositiveMention(segments, r.regex) && !websiteTypes.includes(r.type)) {
      websiteTypes.push(r.type);
      typeEvidence.push(`cue:${r.type}`);
    }
  }

  if (websiteTypes.length === 0) {
    if (primaryCategory === 'ecommerce') websiteTypes.push('ecommerce-store');
    else if (primaryCategory === 'business-website') websiteTypes.push('marketing-website');
    else websiteTypes.push('unknown');
  } else if (typeOrigin === 'UNRESOLVED') {
    typeOrigin = 'INFERRED_REQUIREMENT';
  }

  let engagementMode: EngagementMode = s?.engagementMode ?? 'UNKNOWN';
  if (engagementMode === 'UNKNOWN') {
    if (/\b(?:redesign|overhaul|rebrand|revamp\s+every\s+page)\b/i.test(text)) {
      engagementMode = 'REDESIGN';
    } else if (
      /\b(?:add\s+(?:a|new)\s+feature|add\s+a\s+[a-z]+\s+page|integrate\s+)\b/i.test(text)
    ) {
      engagementMode = 'FEATURE_ADDITION';
    } else if (
      /\b(?:fix|tweak|adjust|update\s+the\s+(?:header|footer|button|form|color))\b/i.test(text) &&
      brownfield
    ) {
      engagementMode = 'TARGETED_MODIFICATION';
    } else if (
      brownfield ||
      /\b(?:existing\s+(?:project|app|codebase|site)|improve\s+my|refactor)\b/i.test(text)
    ) {
      engagementMode = 'EXISTING_IMPROVEMENT';
    } else if (
      /\b(?:build|create|new\s+(?:website|app|project)|banao|banana|from\s+scratch)\b/i.test(text)
    ) {
      engagementMode = 'NEW_PROJECT';
    }
  }

  const websiteType: RequirementIntelligenceContent['websiteType'] = {
    primary: websiteTypes[0]!,
    secondary: websiteTypes.slice(1).filter((t) => t !== 'unknown'),
    engagementMode,
    evidence:
      typeEvidence.length > 0 ? typeEvidence : ['Insufficient cues to classify website type.'],
    confidence:
      typeOrigin === 'EXPLICIT_USER_REQUIREMENT'
        ? 'HIGH'
        : websiteTypes[0] === 'unknown'
          ? 'UNKNOWN'
          : 'MEDIUM',
    origin: typeOrigin,
  };

  // ------------------------------------------------------------------
  // 7.1.5 REQUIRED PAGES (Explicit vs Recommended — never auto-approved!)
  // ------------------------------------------------------------------
  const slugifyRoute = (name: string): string => {
    const slug = name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    return !slug || slug === 'home' || slug === 'landing' ? '/' : `/${slug}`;
  };
  const pageItems: PlannedPage[] = [];
  const addPage = (item: PlannedPage): void => {
    const dupByName = pageItems.some((p) => p.name.toLowerCase() === item.name.toLowerCase());
    const dupByRoute =
      item.routeHint !== undefined &&
      item.classification !== 'OUT_OF_SCOPE' &&
      pageItems.some((p) => p.classification !== 'OUT_OF_SCOPE' && p.routeHint === item.routeHint);
    if (!dupByName && !dupByRoute) {
      pageItems.push(item);
    }
  };

  if (s?.requiredPages?.length) {
    s.requiredPages.forEach((pName, i) => {
      addPage({
        id: `PAGE-${i + 1}`,
        name: pName,
        routeHint: slugifyRoute(pName),
        purpose: `Explicitly requested page: ${pName}`,
        classification: 'REQUIRED',
        pageMode: 'unknown',
        requiredContent: [],
        keyActions: [],
        dependencies: [],
        navigationPlacement: 'primary',
        roles: [],
        origin: 'EXPLICIT_USER_REQUIREMENT',
        confidence: 'HIGH',
        approvalStatus: 'USER_STATED',
        sourceEvidence: `structured:requiredPages[${i}]`,
      });
    });
  }

  if (s?.excludedPages?.length) {
    s.excludedPages.forEach((pName, i) => {
      addPage({
        id: `PAGE-OUT-${i + 1}`,
        name: pName,
        purpose: `Explicitly excluded from scope: ${pName}`,
        classification: 'OUT_OF_SCOPE',
        pageMode: 'unknown',
        requiredContent: [],
        keyActions: [],
        dependencies: [],
        navigationPlacement: 'unknown',
        roles: [],
        origin: 'EXPLICIT_USER_REQUIREMENT',
        confidence: 'HIGH',
        approvalStatus: 'USER_STATED',
        sourceEvidence: `structured:excludedPages[${i}]`,
      });
    });
  }

  if (!s?.requiredPages?.length) {
    for (const pd of PAGE_DICTIONARY) {
      const evaluated = evaluatePatternIntent(segments, pd.regex);
      if (evaluated.intent === 'ABSENT') continue;

      if (evaluated.intents.includes('PROHIBITED')) {
        addPage({
          id: `PAGE-OUT-${pageItems.length + 1}`,
          name: pd.name,
          purpose: `Explicitly excluded from scope: ${pd.name}`,
          classification: 'OUT_OF_SCOPE',
          pageMode: pd.pageMode,
          requiredContent: [],
          keyActions: [],
          dependencies: [],
          navigationPlacement: 'unknown',
          roles: [],
          origin: 'EXPLICIT_USER_REQUIREMENT',
          confidence: 'HIGH',
          approvalStatus: 'USER_STATED',
          sourceEvidence: evaluated.evidenceByIntent['PROHIBITED'] ?? pd.name,
        });
      }
      if (evaluated.intents.includes('REQUIRED')) {
        addPage({
          id: `PAGE-${pageItems.length + 1}`,
          name: pd.name,
          routeHint: pd.routeHint,
          purpose: pd.purpose,
          classification: 'REQUIRED',
          pageMode: pd.pageMode,
          requiredContent: [],
          keyActions: pd.actions,
          dependencies: [],
          navigationPlacement: pd.nav,
          roles: pd.nav === 'authenticated' ? ['authenticated-user'] : ['visitor'],
          origin: 'EXPLICIT_USER_REQUIREMENT',
          confidence: 'HIGH',
          approvalStatus: 'USER_STATED',
          sourceEvidence: evaluated.evidenceByIntent['REQUIRED'] ?? pd.name,
        });
        continue;
      }
      if (
        !evaluated.intents.includes('PROHIBITED') &&
        (evaluated.intents.includes('OPTIONAL') ||
          evaluated.intents.includes('PERMITTED') ||
          evaluated.intents.includes('CONDITIONAL') ||
          evaluated.intents.includes('UNRESOLVED'))
      ) {
        const isUnresolved =
          evaluated.intents.includes('UNRESOLVED') || evaluated.intents.includes('CONDITIONAL');
        const label = evaluated.intents.includes('UNRESOLVED')
          ? 'Unresolved'
          : evaluated.intents.includes('CONDITIONAL')
            ? 'Conditional'
            : evaluated.intents.includes('PERMITTED')
              ? 'Permitted (not required)'
              : 'Optional (not needed)';
        addPage({
          id: `PAGE-${pageItems.length + 1}`,
          name: pd.name,
          routeHint: pd.routeHint,
          purpose: `${label}: ${pd.purpose}`,
          classification: isUnresolved ? 'UNRESOLVED' : 'OPTIONAL',
          pageMode: pd.pageMode,
          requiredContent: [],
          keyActions: pd.actions,
          dependencies: [],
          navigationPlacement: 'unknown',
          roles: [],
          origin: 'EXPLICIT_USER_REQUIREMENT',
          confidence: isUnresolved ? 'LOW' : 'MEDIUM',
          approvalStatus: isUnresolved ? 'PENDING_CLARIFICATION' : 'USER_STATED',
          sourceEvidence: evaluated.evidence ?? pd.name,
        });
      }
    }
  }

  // Brownfield existing routes preserved as EXISTING_PROJECT_FACT (not auto-replaced)
  if (brownfield) {
    brownfield.architecture.routes.slice(0, 15).forEach((r, i) => {
      addPage({
        id: `PAGE-EX-${i + 1}`,
        name: `Existing: ${r.routePath}`,
        routeHint: r.routePath,
        purpose: `Existing ${r.routerType} ${r.type} detected by Phase 06 analyzer`,
        classification: engagementMode === 'REDESIGN' ? 'UNRESOLVED' : 'OPTIONAL',
        pageMode: r.hasDynamicSegments ? 'dynamic' : 'static',
        requiredContent: [],
        keyActions: [],
        dependencies: [],
        navigationPlacement: 'unknown',
        roles: [],
        origin: 'EXISTING_PROJECT_FACT',
        confidence: 'HIGH',
        approvalStatus: 'CONFIRMED',
        sourceEvidence: `phase06:route:${r.filePath}`,
      });
    });
  }

  const hasExplicitPage = pageItems.some(
    (p) => p.origin === 'EXPLICIT_USER_REQUIREMENT' && p.classification === 'REQUIRED',
  );
  if (!hasExplicitPage) {
    for (const rec of RECOMMENDED_PAGES_BY_CATEGORY[primaryCategory] ?? []) {
      addPage({
        id: `PAGE-REC-${pageItems.length + 1}`,
        name: rec.name,
        routeHint: rec.routeHint,
        purpose: rec.purpose,
        classification: 'RECOMMENDED',
        pageMode: rec.routeHint.includes('[') ? 'dynamic' : 'static',
        requiredContent: [],
        keyActions: [],
        dependencies: [],
        navigationPlacement: 'primary',
        roles: [],
        origin: 'RECOMMENDATION',
        confidence: 'LOW',
        approvalStatus: 'PROPOSED',
        sourceEvidence: `Suggested from category '${primaryCategory}'; not explicitly requested by user.`,
      });
    }
  }

  const pages: RequirementIntelligenceContent['pages'] = {
    status: hasExplicitPage
      ? 'STATED'
      : pageItems.some((p) => p.classification === 'RECOMMENDED')
        ? 'PARTIALLY_PROPOSED'
        : 'UNRESOLVED',
    items: pageItems,
  };

  // ------------------------------------------------------------------
  // 7.1.6 FUNCTIONAL REQUIREMENTS (Zero invented backend features!)
  // ------------------------------------------------------------------
  const functionalRequirements: FunctionalRequirementItem[] = [];
  if (s?.functionalRequirements?.length) {
    s.functionalRequirements.forEach((req, i) => {
      const id = `REQ-USR-${String(i + 1).padStart(2, '0')}`;
      if (typeof req === 'string') {
        functionalRequirements.push({
          id,
          title: req.slice(0, 120),
          description: req,
          actor: 'End user',
          expectedBehavior: req,
          category: 'user-defined',
          priority: 'MANDATORY',
          dependencies: [],
          constraints: [],
          acceptanceCriteria: [`Satisfy explicitly stated requirement: ${req}`],
          origin: 'EXPLICIT_USER_REQUIREMENT',
          confidence: 'HIGH',
          approvalStatus: 'USER_STATED',
          sourceEvidence: `structured:functionalRequirements[${i}]`,
        });
      } else {
        functionalRequirements.push({
          id,
          title: req.title,
          description: req.description ?? req.title,
          actor: req.actor ?? 'End user',
          expectedBehavior: req.description ?? req.title,
          category: 'user-defined',
          priority: req.priority ?? 'MANDATORY',
          dependencies: [],
          constraints: [],
          acceptanceCriteria: req.acceptanceCriteria?.length
            ? req.acceptanceCriteria
            : [`Satisfy explicitly stated requirement: ${req.title}`],
          origin: 'EXPLICIT_USER_REQUIREMENT',
          confidence: 'HIGH',
          approvalStatus: 'USER_STATED',
          sourceEvidence: `structured:functionalRequirements[${i}]`,
        });
      }
    });
  }

  for (const feat of FEATURE_SPECS) {
    if (functionalRequirements.some((r) => r.id === feat.id)) continue;
    const evaluated = evaluatePatternIntent(segments, feat.regex);
    if (evaluated.intent === 'ABSENT') continue;

    // Explicit prohibitions remain traceable as REQ-*-OFF (priority: PROHIBITED) across revisions & spec
    if (evaluated.intents.includes('PROHIBITED')) {
      const offId = `${feat.id}-OFF`;
      if (!functionalRequirements.some((r) => r.id === offId)) {
        functionalRequirements.push({
          id: offId,
          title:
            feat.id === 'REQ-AUTH'
              ? 'No authentication / public access only'
              : `Exclude: ${feat.title}`,
          description:
            feat.id === 'REQ-AUTH'
              ? 'User explicitly excluded authentication or login flows.'
              : `User explicitly excluded '${feat.title}' from scope.`,
          actor: 'System',
          expectedBehavior:
            feat.id === 'REQ-AUTH'
              ? 'Do not include authentication, login, or account creation flows.'
              : `Do not implement or expose '${feat.title}'.`,
          category: feat.category,
          priority: 'PROHIBITED',
          dependencies: [],
          constraints: [`Excluded: ${feat.title}`],
          acceptanceCriteria: [
            feat.id === 'REQ-AUTH'
              ? 'No auth routes, login forms, or session gates are generated.'
              : `Verify '${feat.title}' is NOT implemented or exposed.`,
          ],
          origin: 'EXPLICIT_USER_REQUIREMENT',
          confidence: 'HIGH',
          approvalStatus: 'USER_STATED',
          sourceEvidence:
            evaluated.evidenceByIntent['PROHIBITED'] ??
            findSegmentEvidence(segments, feat.regex, feat.title, 'PROHIBITED'),
        });
      }
    }

    if (evaluated.intents.includes('REQUIRED')) {
      functionalRequirements.push({
        id: feat.id,
        title: feat.title,
        description: feat.expectedBehavior,
        actor: feat.actor,
        expectedBehavior: feat.expectedBehavior,
        category: feat.category,
        priority: feat.id === 'REQ-RESP' || feat.id === 'REQ-NAV' ? 'PREFERRED' : 'MANDATORY',
        dependencies: [],
        constraints: [],
        acceptanceCriteria: feat.acceptance,
        origin: 'EXPLICIT_USER_REQUIREMENT',
        confidence: 'HIGH',
        approvalStatus: 'USER_STATED',
        sourceEvidence:
          evaluated.evidenceByIntent['REQUIRED'] ??
          findSegmentEvidence(segments, feat.regex, feat.title, 'REQUIRED'),
      });
      continue;
    }

    // Absence of necessity, permission, conditional, or unresolved mention NEVER becomes MANDATORY or PROHIBITED
    if (
      !evaluated.intents.includes('PROHIBITED') &&
      (evaluated.intents.includes('OPTIONAL') ||
        evaluated.intents.includes('PERMITTED') ||
        evaluated.intents.includes('CONDITIONAL') ||
        evaluated.intents.includes('UNRESOLVED'))
    ) {
      const nonMandatoryIntent = evaluated.intents.includes('UNRESOLVED')
        ? 'UNRESOLVED'
        : evaluated.intents.includes('CONDITIONAL')
          ? 'CONDITIONAL'
          : evaluated.intents.includes('PERMITTED')
            ? 'PERMITTED'
            : 'OPTIONAL';
      functionalRequirements.push({
        id: feat.id,
        title: `${nonMandatoryIntent}: ${feat.title}`,
        description: `Mentioned with ${nonMandatoryIntent} intent (not mandatory and not prohibited): ${feat.expectedBehavior}`,
        actor: feat.actor,
        expectedBehavior: feat.expectedBehavior,
        category: feat.category,
        priority: 'OPTIONAL',
        dependencies: [],
        constraints: [`Intent: ${nonMandatoryIntent}`],
        acceptanceCriteria: feat.acceptance,
        origin: 'EXPLICIT_USER_REQUIREMENT',
        confidence:
          nonMandatoryIntent === 'UNRESOLVED' || nonMandatoryIntent === 'CONDITIONAL'
            ? 'LOW'
            : 'MEDIUM',
        approvalStatus:
          nonMandatoryIntent === 'UNRESOLVED' || nonMandatoryIntent === 'CONDITIONAL'
            ? 'PENDING_CLARIFICATION'
            : 'USER_STATED',
        sourceEvidence:
          evaluated.evidenceByIntent[nonMandatoryIntent] ?? evaluated.evidence ?? feat.title,
      });
    }
  }

  // Always include UI states baseline as an explicit RECOMMENDATION (never fabricated as user-stated)
  if (functionalRequirements.length > 0) {
    functionalRequirements.push({
      id: 'REQ-STATES',
      title: 'Standard UI feedback states (loading, empty, success, error)',
      description:
        'Interactive workflows should explicitly define loading, empty, success, and error states.',
      actor: 'End user',
      expectedBehavior: 'Avoid blank dead-end canvases or ambiguous async feedback.',
      category: 'ux-states',
      priority: 'PREFERRED',
      dependencies: [],
      constraints: [],
      acceptanceCriteria: [
        'Each data-driven view defines empty, loading, success, and error recovery states.',
      ],
      origin: 'RECOMMENDATION',
      confidence: 'HIGH',
      approvalStatus: 'PROPOSED',
      sourceEvidence: 'Phase 05 UX baseline recommendation (ANTI-INT-003).',
    });
  }

  // ------------------------------------------------------------------
  // 7.1.7 BRAND PERSONALITY (Contextual intentions, no stereotypes!)
  // ------------------------------------------------------------------
  const brandAttrs: BrandAttribute[] = [];
  const addBrand = (attr: BrandAttribute): void => {
    if (!brandAttrs.some((b) => b.attribute.toLowerCase() === attr.attribute.toLowerCase())) {
      brandAttrs.push(attr);
    }
  };

  if (s?.brandPersonality?.length) {
    for (const rawAttr of s.brandPersonality) {
      const matched = BRAND_ATTRIBUTES_MAP.find((b) => b.regex.test(rawAttr));
      addBrand({
        attribute: rawAttr.toLowerCase(),
        designIntentions: matched?.designIntentions ?? [
          `Translate '${rawAttr}' into deliberate typography, palette, and layout choices rather than generic defaults.`,
        ],
        avoidStereotypes: matched?.avoidStereotypes ?? [
          'Avoid rigid style cliches disconnected from product domain and audience.',
        ],
        origin: 'USER_PREFERENCE',
        confidence: 'HIGH',
        sourceEvidence: `structured:brandPersonality:${rawAttr}`,
      });
    }
  }

  const avoidedBrandTraits: Array<{ attribute: string; evidence: string }> = [];
  for (const b of BRAND_ATTRIBUTES_MAP) {
    const evaluated = evaluatePatternIntent(segments, b.regex);
    if (evaluated.intent === 'ABSENT') continue;
    if (evaluated.intents.includes('PROHIBITED')) {
      avoidedBrandTraits.push({
        attribute: b.attribute,
        evidence: evaluated.evidenceByIntent['PROHIBITED'] ?? `avoid ${b.attribute}`,
      });
    }
    if (evaluated.intents.includes('REQUIRED')) {
      addBrand({
        attribute: b.attribute,
        designIntentions: b.designIntentions,
        avoidStereotypes: b.avoidStereotypes,
        origin: 'USER_PREFERENCE',
        confidence: 'HIGH',
        sourceEvidence:
          evaluated.evidenceByIntent['REQUIRED'] ??
          findSegmentEvidence(segments, b.regex, b.attribute, 'REQUIRED'),
      });
    }
  }

  const brandPersonality: RequirementIntelligenceContent['brandPersonality'] = {
    status: brandAttrs.length > 0 ? 'STATED' : 'UNRESOLVED',
    attributes: brandAttrs,
    avoidPrescriptionsNote:
      'Brand attributes represent contextual design intentions, not rigid color or layout prescriptions (e.g., "premium" does not automatically mandate black/gold styling).',
  };

  // ------------------------------------------------------------------
  // 7.1.8 CONTENT REQUIREMENTS (Never fabricate testimonials/stats!)
  // ------------------------------------------------------------------
  const contentItems: ContentRequirementItem[] = [];
  const providedJoined = (s?.providedAssets ?? []).join(' ').toLowerCase();

  const contentCues: Array<{
    type: ContentRequirementItem['type'];
    regex: RegExp;
    desc: string;
    criticalWhenMissing: boolean;
  }> = [
    {
      type: 'product-information',
      regex:
        /\b(?:product\s+(?:info|descriptions?|catalog|photos?|pricing|inventory)|garments?|skus?|menu\s+items?)\b/i,
      desc: 'Real product catalog details, pricing, and variants',
      criticalWhenMissing: true,
    },
    {
      type: 'images-and-media',
      regex: /\b(?:photos?|images?|photography|gallery|videos?|banners?|media|lookbook)\b/i,
      desc: 'Authentic photos, product imagery, or media assets',
      criticalWhenMissing: true,
    },
    {
      type: 'brand-assets',
      regex: /\b(?:logo|brand\s+assets?|brand\s+guidelines?|brand\s+kit)\b/i,
      desc: 'Logo files and brand guidelines',
      criticalWhenMissing: true,
    },
    {
      type: 'testimonials',
      regex: /\b(?:testimonials?|reviews?|customer\s+quotes?|social\s+proof)\b/i,
      desc: 'Verified customer testimonials or reviews (never fabricate)',
      criticalWhenMissing: true,
    },
    {
      type: 'tables-and-charts',
      regex: /\b(?:charts?|graphs?|tables?|reports?|kpis?|analytics)\b/i,
      desc: 'Real or schema-accurate dataset definitions for charts and tables',
      criticalWhenMissing: true,
    },
    {
      type: 'legal-content',
      regex:
        /\b(?:privacy\s+policy|terms\s+of\s+service|legal|gdpr|hipaa|compliance\s+notice|disclaimer)\b/i,
      desc: 'Approved legal, privacy, or compliance copy',
      criticalWhenMissing: true,
    },
    {
      type: 'forms-and-labels',
      regex: /\b(?:forms?|contact\s+form|checkout\s+form|labels?|inputs?)\b/i,
      desc: 'Form field labels, helper copy, and validation messages',
      criticalWhenMissing: false,
    },
    {
      type: 'calls-to-action',
      regex: /\b(?:cta|call\s+to\s+action|buy\s+now|book\s+now|get\s+started)\b/i,
      desc: 'Primary and secondary call-to-action labels',
      criticalWhenMissing: false,
    },
    {
      type: 'localization',
      regex: /\b(?:multilingual|translations?|localization|i18n|hindi|spanish|french|rtl)\b/i,
      desc: 'Translated copy and locale formatting requirements',
      criticalWhenMissing: true,
    },
    {
      type: 'user-generated-content',
      regex: /\b(?:user[\s-]generated|comments?|posts?|uploads?|ugc)\b/i,
      desc: 'User-generated content moderation and empty-state rules',
      criticalWhenMissing: false,
    },
  ];

  if (s?.providedAssets?.length) {
    s.providedAssets.forEach((asset, i) => {
      contentItems.push({
        id: `CNT-PROV-${i + 1}`,
        type: inferProvidedAssetType(asset),
        description: asset,
        classification: 'PROVIDED',
        origin: 'EXPLICIT_USER_REQUIREMENT',
        confidence: 'HIGH',
        sourceEvidence: `structured:providedAssets[${i}]`,
      });
    });
  }

  if (s?.contentRequirements?.length) {
    s.contentRequirements.forEach((item, i) => {
      const provided = providedJoined.includes(item.toLowerCase());
      contentItems.push({
        id: `CNT-USR-${i + 1}`,
        type: inferProvidedAssetType(item),
        description: item,
        classification: provided ? 'PROVIDED' : 'REQUIRED_BUT_MISSING',
        origin: 'EXPLICIT_USER_REQUIREMENT',
        confidence: 'HIGH',
        sourceEvidence: `structured:contentRequirements[${i}]`,
      });
    });
  }

  const providedItems = contentItems.filter((c) => c.classification === 'PROVIDED');
  for (const cue of contentCues) {
    if (hasPositiveMention(segments, cue.regex) && !contentItems.some((c) => c.type === cue.type)) {
      const ev = findSegmentEvidence(segments, cue.regex, cue.desc, 'POSITIVE');
      const provided =
        /\b(?:provided|attached|ready|supplied|we\s+have\s+(?:the\s+)?(?:logo|photos|images|copy|assets))\b/i.test(
          ev,
        ) || providedItems.some((asset) => assetMatchesCue(asset, cue.type, cue.regex));
      contentItems.push({
        id: `CNT-${contentItems.length + 1}`,
        type: cue.type,
        description: cue.desc,
        classification: provided
          ? 'PROVIDED'
          : cue.criticalWhenMissing
            ? 'REQUIRED_BUT_MISSING'
            : 'RECOMMENDED',
        origin: 'INFERRED_REQUIREMENT',
        confidence: 'MEDIUM',
        sourceEvidence: ev,
      });
    }
  }

  // Flag missing product media/logo for e-commerce / portfolio if none provided
  if (
    (primaryCategory === 'ecommerce' || primaryCategory === 'portfolio') &&
    !contentItems.some((c) => c.type === 'images-and-media') &&
    !s?.providedAssets?.length
  ) {
    contentItems.push({
      id: `CNT-MISS-${contentItems.length + 1}`,
      type: 'images-and-media',
      description:
        'Authentic product or portfolio photography not yet supplied (do not use fake stock claims).',
      classification: 'REQUIRED_BUT_MISSING',
      origin: 'INFERRED_REQUIREMENT',
      confidence: 'HIGH',
      sourceEvidence: `Inferred from product category '${primaryCategory}' with zero provided assets.`,
    });
  }

  const contentRequirements: RequirementIntelligenceContent['contentRequirements'] = {
    status: contentItems.some((c) => c.classification === 'REQUIRED_BUT_MISSING')
      ? 'MISSING_CRITICAL_ASSETS'
      : contentItems.length > 0
        ? 'STATED'
        : 'UNRESOLVED',
    items: contentItems,
  };

  // ------------------------------------------------------------------
  // 7.1.9 VISUAL PREFERENCES (Preserve brownfield identity by default!)
  // ------------------------------------------------------------------
  const visualItems: VisualPreferenceItem[] = [];
  const darkEval = evaluatePatternIntent(segments, /\b(?:dark\s+(?:mode|theme)|dark-?only)\b/i);
  const darkOnlyEval = evaluatePatternIntent(
    segments,
    /\b(?:dark-?only|only\s+dark(?:\s+mode|\s+theme)?)\b/i,
  );
  const lightEval = evaluatePatternIntent(
    segments,
    /\b(?:light\s+(?:mode|theme)|bright\s+(?:theme|ui))\b/i,
  );
  const dualEval = evaluatePatternIntent(
    segments,
    /\b(?:light\s+and\s+dark|dark\s+and\s+light|theme\s+toggle|both\s+themes|dual\s+theme)\b/i,
  );

  // Only unconditional REQUIRED intent sets themeMode; OPTIONAL/PERMITTED/CONDITIONAL/UNRESOLVED stay unresolved
  const wantsDark = darkEval.intents.includes('REQUIRED');
  const wantsDarkOnly =
    darkOnlyEval.intents.includes('REQUIRED') && !darkEval.intents.includes('PROHIBITED');
  const wantsLight = lightEval.intents.includes('REQUIRED');
  const wantsDual = dualEval.intents.includes('REQUIRED');

  let themeMode: RequirementIntelligenceContent['visualPreferences']['themeMode'] = 'UNRESOLVED';
  if (wantsDual || (wantsDark && wantsLight && !wantsDarkOnly)) {
    themeMode = 'DUAL';
  } else if (wantsDarkOnly || wantsDark) {
    themeMode = 'DARK';
  } else if (wantsLight) {
    themeMode = 'LIGHT';
  } else if (hasPositiveMention(segments, /\bsystem\s+theme\b/i)) {
    themeMode = 'SYSTEM';
  }

  // Record explicit negated brand traits (e.g. "Do not make it playful") as avoided visual preferences
  for (const avoided of avoidedBrandTraits) {
    visualItems.push({
      id: `VIS-AVOID-BRAND-${visualItems.length + 1}`,
      dimension: 'style',
      statement: `Avoid: ${avoided.attribute}`,
      bindingLevel: 'MANDATORY',
      origin: 'USER_PREFERENCE',
      confidence: 'HIGH',
      sourceEvidence: avoided.evidence,
    });
  }

  const preserveExistingIdentity = Boolean(brownfield) && engagementMode !== 'REDESIGN';

  if (s?.visualPreferences?.length) {
    s.visualPreferences.forEach((pref, i) => {
      visualItems.push({
        id: `VIS-USR-${i + 1}`,
        dimension: inferVisualDimension(pref),
        statement: pref,
        bindingLevel: /\b(?:must|required|strictly)\b/i.test(pref) ? 'MANDATORY' : 'FLEXIBLE',
        origin: 'USER_PREFERENCE',
        confidence: 'HIGH',
        sourceEvidence: `structured:visualPreferences[${i}]`,
      });
    });
  }

  if (s?.dislikedStyles?.length) {
    s.dislikedStyles.forEach((style, i) => {
      visualItems.push({
        id: `VIS-AVOID-${i + 1}`,
        dimension: 'style',
        statement: `Avoid: ${style}`,
        bindingLevel: 'MANDATORY',
        origin: 'USER_PREFERENCE',
        confidence: 'HIGH',
        sourceEvidence: `structured:dislikedStyles[${i}]`,
      });
    });
  }

  const visualRules: Array<{
    dim: VisualPreferenceItem['dimension'];
    regex: RegExp;
    binding: VisualPreferenceItem['bindingLevel'];
  }> = [
    {
      dim: 'color',
      regex:
        /\b(?:pastel|neutral|earth\s+tones?|monochrome|warm\s+palette|cool\s+palette|muted|neon|blue|green|red|beige|cream|navy|purple|sage|colors?|color\s+palette)\b/i,
      binding: 'FLEXIBLE',
    },
    {
      dim: 'style',
      regex: /\b(?:glassmorphism|neumorphism|gradients?|drop\s+shadows?|bento\s+grids?|clutter)\b/i,
      binding: 'FLEXIBLE',
    },
    {
      dim: 'typography',
      regex:
        /\b(?:serif|sans-?serif|monospace|inter|playfair|roboto|typography|large\s+headings?)\b/i,
      binding: 'FLEXIBLE',
    },
    {
      dim: 'density',
      regex:
        /\b(?:compact|dense|information[\s-]dense|spacious|airy|high\s+density|all\s+data\s+(?:at\s+once|on\s+one\s+screen))\b/i,
      binding: 'FLEXIBLE',
    },
    {
      dim: 'motion',
      regex:
        /\b(?:animations?|motion|reduced\s+motion|prefers[\s-]reduced[\s-]motion|subtle\s+transitions?|no\s+animations?)\b/i,
      binding: 'FLEXIBLE',
    },
    {
      dim: 'reference',
      regex:
        /\b(?:like|similar\s+to|inspired\s+by)\s+(?:apple|stripe|linear|notion|amazon|zara|airbnb|vercel|figma|a\s+popular\s+app(?:lication)?)\b/i,
      binding: 'SUGGESTED',
    },
    {
      dim: 'theme',
      regex: /\b(?:dark-?only|dark\s+(?:mode|theme)|light\s+(?:mode|theme)|theme\s+toggle)\b/i,
      binding: wantsDarkOnly ? 'MANDATORY' : 'FLEXIBLE',
    },
    {
      dim: 'responsiveness',
      regex: /\b(?:fully\s+responsive|mobile[\s-]first|responsive)\b/i,
      binding: 'MANDATORY',
    },
  ];
  // Capture explicit PROHIBITED mentions of any of the 12 canonical visual direction names
  // verbatim (without adding extra positive visualItems on ordinary brand adjectives).
  const directionAvoidRegex =
    /\b(?:editorial|minimal(?:ist|ism)?|swiss(?:[\s-]inspired)?|brutal(?:ist|ism)?|corporate|luxury|technical|playful|data[\s-]dense|experimental|consumer[\s-]friendly|industrial)\b/i;
  const dirAvoidEval = evaluatePatternIntent(segments, directionAvoidRegex);
  if (dirAvoidEval.intents.includes('PROHIBITED')) {
    const ev =
      dirAvoidEval.evidenceByIntent['PROHIBITED'] ??
      findSegmentEvidence(segments, directionAvoidRegex, 'style', 'PROHIBITED');
    const statement = /^(?:avoid|no|never|neither|without|do\s+not|don'?t)\b/i.test(ev)
      ? ev
      : `Avoid: ${ev}`;
    visualItems.push({
      id: `VIS-AVOID-DIR-${visualItems.length + 1}`,
      dimension: 'style',
      statement,
      bindingLevel: 'MANDATORY',
      origin: 'USER_PREFERENCE',
      confidence: 'HIGH',
      sourceEvidence: ev,
    });
  }
  for (const r of visualRules) {
    const evaluated = evaluatePatternIntent(segments, r.regex);
    if (evaluated.intent === 'ABSENT') continue;

    for (const intent of evaluated.intents) {
      const ev =
        evaluated.evidenceByIntent[intent] ?? findSegmentEvidence(segments, r.regex, r.dim, intent);
      const isAvoid = intent === 'PROHIBITED';
      const statement = isAvoid
        ? /^(?:avoid|no|never|without|do\s+not|don'?t)\b/i.test(ev)
          ? ev
          : `Avoid: ${ev}`
        : intent === 'REQUIRED'
          ? ev
          : `${intent.charAt(0)}${intent.slice(1).toLowerCase()}: ${ev}`;
      const normalizedEv = statement
        .replace(
          /^(?:visual\s+preferences?|avoid\s+styles?|avoid|permitted|optional|conditional|unresolved):\s*/i,
          '',
        )
        .trim()
        .toLowerCase();
      if (
        visualItems.some((v) => {
          const vNorm = v.statement
            .replace(/^(?:avoid|permitted|optional|conditional|unresolved):\s*/i, '')
            .trim()
            .toLowerCase();
          return v.statement.toLowerCase() === statement.toLowerCase() || vNorm === normalizedEv;
        })
      ) {
        continue;
      }
      visualItems.push({
        id: isAvoid ? `VIS-AVOID-${visualItems.length + 1}` : `VIS-${visualItems.length + 1}`,
        dimension: r.dim,
        statement,
        bindingLevel: isAvoid
          ? 'MANDATORY'
          : intent === 'REQUIRED'
            ? r.binding
            : intent === 'UNRESOLVED'
              ? 'SUGGESTED'
              : 'FLEXIBLE',
        origin: intent === 'UNRESOLVED' ? 'UNRESOLVED' : 'USER_PREFERENCE',
        confidence: isAvoid
          ? 'HIGH'
          : intent === 'UNRESOLVED' || intent === 'CONDITIONAL'
            ? 'LOW'
            : 'MEDIUM',
        sourceEvidence: ev,
      });
    }
  }

  if (preserveExistingIdentity && brownfield) {
    visualItems.push({
      id: `VIS-EX-${visualItems.length + 1}`,
      dimension: 'style',
      statement: `Preserve existing project identity (styling engine: ${brownfield.architecture.styling.primaryEngine}, CSS variables: ${brownfield.architecture.styling.cssVariablesCount}).`,
      bindingLevel: 'MANDATORY',
      origin: 'EXISTING_PROJECT_FACT',
      confidence: 'HIGH',
      sourceEvidence: `phase06:styling:${brownfield.architecture.styling.primaryEngine}`,
    });
  }

  const visualPreferences: RequirementIntelligenceContent['visualPreferences'] = {
    status: visualItems.some((v) => v.origin === 'USER_PREFERENCE')
      ? 'STATED'
      : preserveExistingIdentity
        ? 'PARTIALLY_INFERRED'
        : 'UNRESOLVED',
    themeMode,
    preserveExistingIdentity,
    items: visualItems,
  };

  // ------------------------------------------------------------------
  // 7.1.10 EXISTING CONSTRAINTS (Never invent budget or timeline!)
  // ------------------------------------------------------------------
  const constraintItems: ConstraintItem[] = [];
  if (s?.constraints?.length) {
    s.constraints.forEach((c, i) => {
      constraintItems.push({
        id: `CON-USR-${i + 1}`,
        category: inferConstraintCategory(c),
        statement: c,
        binding: true,
        origin: 'EXPLICIT_USER_REQUIREMENT',
        confidence: 'HIGH',
        sourceEvidence: `structured:constraints[${i}]`,
      });
    });
  }

  const constraintRules: Array<{
    cat: ConstraintItem['category'];
    regex: RegExp;
  }> = [
    { cat: 'budget', regex: /\b(?:budget|free\s+tier|no\s+paid\s+services?|low\s+cost|\$\d+)\b/i },
    {
      cat: 'timeline',
      regex:
        /\b(?:deadline|launch\s+by|within\s+\d+\s+(?:days?|weeks?|months?)|mvp\s+this\s+week)\b/i,
    },
    {
      cat: 'accessibility',
      regex:
        /\b(?:wcag(?:\s*2\.[012])?(?:\s*(?:aa|aaa))?|ada|section\s+508|accessible|accessibility)\b/i,
    },
    {
      cat: 'performance',
      regex: /\b(?:fast|lightweight|core\s+web\s+vitals|performance|low\s+bundle)\b/i,
    },
    {
      cat: 'browser-compatibility',
      regex: /\b(?:safari|firefox|chrome|edge|legacy\s+browsers?|ie11)\b/i,
    },
    {
      cat: 'security',
      regex:
        /\b(?:gdpr|hipaa|pci|soc\s*2|csp|security|zero\s+external\s+data|pii|personally\s+identifiable|patient\s+(?:data|records?|pii|info(?:rmation)?)|sensitive\s+data|privacy(?!\s+policy)|never\s+log|do\s+not\s+(?:log|expose)|don'?t\s+(?:log|expose)|encryption|secrets?|api\s+keys?|auth\s+tokens?)\b/i,
    },
    {
      cat: 'business-logic',
      regex:
        /\b(?:preserve\s+(?:existing\s+)?(?:business\s+logic|api|routes?|layout)|do\s+not\s+break)\b/i,
    },
    {
      cat: 'licensing',
      regex: /\b(?:mit\s+only|apache-?2\.0|no\s+gpl|open[\s-]source\s+license)\b/i,
    },
    {
      cat: 'hosting',
      regex: /\b(?:static\s+export|serverless|self-?hosted|on-?prem|vercel|netlify|cloudflare)\b/i,
    },
  ];
  // Preserve every distinct explicit constraint — including negative security, privacy,
  // compliance, accessibility, and licensing rules verbatim (never collapse to 1 per category).
  const seenConstraintStatements = new Set<string>(
    constraintItems.map((c) => c.statement.trim().toLowerCase()),
  );
  for (const seg of segments) {
    const segNorm = seg.text.trim().toLowerCase();
    for (const r of constraintRules) {
      if (!r.regex.test(seg.text)) continue;
      if (seenConstraintStatements.has(segNorm)) continue;
      seenConstraintStatements.add(segNorm);
      constraintItems.push({
        id: `CON-${constraintItems.length + 1}`,
        category: r.cat,
        statement: seg.text.slice(0, 220),
        binding: true,
        origin: 'EXPLICIT_USER_REQUIREMENT',
        confidence: 'HIGH',
        sourceEvidence: seg.text.slice(0, 220),
      });
    }
  }

  if (brownfield) {
    constraintItems.push({
      id: `CON-EX-1`,
      category: 'existing-codebase',
      statement: `Existing ${brownfield.projectIdentity.framework.name} (${brownfield.projectIdentity.framework.router}) codebase using ${brownfield.projectIdentity.language.primary} and ${brownfield.architecture.styling.primaryEngine}.`,
      binding: true,
      origin: 'EXISTING_PROJECT_FACT',
      confidence: 'HIGH',
      sourceEvidence: `phase06:project:${brownfield.projectIdentity.name}`,
    });
    if (brownfield.status === 'PARTIAL') {
      constraintItems.push({
        id: `CON-EX-2`,
        category: 'existing-codebase',
        statement: `Phase 06 analysis status is PARTIAL (limits: ${brownfield.coverage.limitsHit.join(', ') || 'unspecified'}); treat codebase facts as incomplete evidence.`,
        binding: false,
        origin: 'EXISTING_PROJECT_FACT',
        confidence: 'LOW',
        sourceEvidence: 'phase06:coverage:PARTIAL',
      });
    }
  }

  const existingConstraints: RequirementIntelligenceContent['existingConstraints'] = {
    status: constraintItems.some((c) => c.origin === 'EXPLICIT_USER_REQUIREMENT')
      ? 'STATED'
      : constraintItems.length > 0
        ? 'PROJECT_DERIVED'
        : 'UNKNOWN',
    items: constraintItems,
  };

  // ------------------------------------------------------------------
  // 7.1.11 TECHNOLOGY RESTRICTIONS (Phase 06 as brownfield ground truth!)
  // ------------------------------------------------------------------
  const techItems: TechnologyRestrictionItem[] = [];
  const addTech = (item: TechnologyRestrictionItem): void => {
    if (
      !techItems.some(
        (t) =>
          t.technology.toLowerCase() === item.technology.toLowerCase() && t.status === item.status,
      )
    ) {
      techItems.push(item);
    }
  };

  if (s?.requiredTechnologies?.length) {
    s.requiredTechnologies.forEach((tech, i) => {
      addTech({
        id: `TECH-REQ-${i + 1}`,
        area: inferTechArea(tech),
        technology: tech,
        status: 'USER_REQUIRED',
        rationale: 'Explicitly required in structured input.',
        origin: 'EXPLICIT_USER_REQUIREMENT',
        confidence: 'HIGH',
        sourceEvidence: `structured:requiredTechnologies[${i}]`,
      });
    });
  }

  if (s?.prohibitedTechnologies?.length) {
    s.prohibitedTechnologies.forEach((tech, i) => {
      addTech({
        id: `TECH-BAN-${i + 1}`,
        area: inferTechArea(tech),
        technology: tech,
        status: 'USER_PROHIBITED',
        rationale: 'Explicitly prohibited in structured input.',
        origin: 'EXPLICIT_USER_REQUIREMENT',
        confidence: 'HIGH',
        sourceEvidence: `structured:prohibitedTechnologies[${i}]`,
      });
    });
  }

  // Extract inline technology intent clauses using the 6-state intent analyzer
  for (const known of KNOWN_TECHNOLOGIES) {
    const evaluated = evaluatePatternIntent(segments, known.regex);
    if (evaluated.intent === 'ABSENT') continue;

    for (const intent of evaluated.intents) {
      const ev =
        evaluated.evidenceByIntent[intent] ??
        findSegmentEvidence(segments, known.regex, known.tech, intent);
      const statusMap: Record<
        Exclude<typeof intent, 'ABSENT' | 'MIXED'>,
        TechnologyRestrictionItem['status']
      > = {
        REQUIRED: 'USER_REQUIRED',
        PROHIBITED: 'USER_PROHIBITED',
        PERMITTED: 'USER_PERMITTED',
        OPTIONAL: 'USER_OPTIONAL',
        CONDITIONAL: 'USER_CONDITIONAL',
        UNRESOLVED: 'USER_UNRESOLVED',
      };
      const rationaleMap: Record<Exclude<typeof intent, 'ABSENT' | 'MIXED'>, string> = {
        REQUIRED: `Referenced as required/preferred in clause: "${ev.slice(0, 120)}"`,
        PROHIBITED: `Prohibited by clause: "${ev.slice(0, 120)}"`,
        PERMITTED: `Explicitly permitted/allowlisted (not required): "${ev.slice(0, 120)}"`,
        OPTIONAL: `Optional / not required (not prohibited): "${ev.slice(0, 120)}"`,
        CONDITIONAL: `Conditional on predicate/exception: "${ev.slice(0, 120)}"`,
        UNRESOLVED: `Hedged or unresolved intent requiring clarification: "${ev.slice(0, 120)}"`,
      };
      addTech({
        id: `TECH-${techItems.length + 1}`,
        area: known.area,
        technology: known.tech,
        status: statusMap[intent],
        rationale: rationaleMap[intent],
        origin: intent === 'UNRESOLVED' ? 'UNRESOLVED' : 'EXPLICIT_USER_REQUIREMENT',
        confidence:
          intent === 'PROHIBITED'
            ? 'HIGH'
            : intent === 'UNRESOLVED' || intent === 'CONDITIONAL'
              ? 'LOW'
              : 'MEDIUM',
        sourceEvidence: ev.slice(0, 180),
      });
    }
  }

  // Ground truth from Phase 06 analysis for brownfield projects
  if (brownfield) {
    const fw = brownfield.projectIdentity.framework;
    if (fw.name !== 'unknown') {
      addTech({
        id: `TECH-EX-FW`,
        area: 'framework',
        technology:
          fw.name === 'next' ? 'Next.js' : fw.name === 'react-vite' ? 'React + Vite' : fw.name,
        status: 'PROJECT_EXISTING',
        rationale: `Detected by Phase 06 analyzer (confidence: ${fw.confidence}). Preserve unless user explicitly approves migration.`,
        origin: 'EXISTING_PROJECT_FACT',
        confidence: fw.confidence === 'CONFIRMED' ? 'HIGH' : 'MEDIUM',
        sourceEvidence: `phase06:framework:${fw.name}@${fw.version}`,
      });
    }
    addTech({
      id: `TECH-EX-LANG`,
      area: 'language',
      technology: brownfield.projectIdentity.language.primary,
      status: 'PROJECT_EXISTING',
      rationale: 'Primary language detected by Phase 06 analyzer.',
      origin: 'EXISTING_PROJECT_FACT',
      confidence: 'HIGH',
      sourceEvidence: `phase06:language:${brownfield.projectIdentity.language.primary}`,
    });
    if (brownfield.architecture.styling.primaryEngine !== 'unknown') {
      addTech({
        id: `TECH-EX-STYLE`,
        area: 'styling',
        technology:
          brownfield.architecture.styling.primaryEngine === 'tailwind'
            ? `Tailwind CSS ${brownfield.architecture.styling.tailwindVersion ?? ''}`.trim()
            : brownfield.architecture.styling.primaryEngine,
        status: 'PROJECT_EXISTING',
        rationale:
          'Styling engine detected by Phase 06 analyzer. Do not replace without justification.',
        origin: 'EXISTING_PROJECT_FACT',
        confidence: 'HIGH',
        sourceEvidence: `phase06:styling:${brownfield.architecture.styling.primaryEngine}`,
      });
    }
  }

  const technologyRestrictions: RequirementIntelligenceContent['technologyRestrictions'] = {
    status: techItems.some((t) => t.origin === 'EXPLICIT_USER_REQUIREMENT')
      ? 'STATED'
      : techItems.some((t) => t.origin === 'EXISTING_PROJECT_FACT')
        ? 'PROJECT_DERIVED'
        : 'UNKNOWN',
    items: techItems,
  };

  return {
    productCategory,
    targetAudience,
    businessGoals,
    websiteType,
    pages,
    functionalRequirements,
    brandPersonality,
    contentRequirements,
    visualPreferences,
    existingConstraints,
    technologyRestrictions,
  };
}

function inferVisualDimension(statement: string): VisualPreferenceItem['dimension'] {
  if (/\b(?:color|palette|hue|accent|blue|red|green|warm|cool|neutral)\b/i.test(statement))
    return 'color';
  if (/\b(?:font|typography|serif|sans|monospace)\b/i.test(statement)) return 'typography';
  if (/\b(?:dark|light|theme)\b/i.test(statement)) return 'theme';
  if (/\b(?:dense|compact|spacious|whitespace|airy)\b/i.test(statement)) return 'density';
  if (/\b(?:motion|animation|transition)\b/i.test(statement)) return 'motion';
  if (/\b(?:responsive|mobile|tablet)\b/i.test(statement)) return 'responsiveness';
  if (/\b(?:layout|grid|sidebar|split)\b/i.test(statement)) return 'layout';
  return 'style';
}

function inferConstraintCategory(statement: string): ConstraintItem['category'] {
  if (/\b(?:budget|cost|\$)\b/i.test(statement)) return 'budget';
  if (/\b(?:deadline|week|month|timeline|launch)\b/i.test(statement)) return 'timeline';
  if (/\b(?:wcag|ada|accessib)\b/i.test(statement)) return 'accessibility';
  if (/\b(?:fast|performance|bundle|vitals)\b/i.test(statement)) return 'performance';
  if (
    /\b(?:security|gdpr|hipaa|pci|soc\s*2?|pii|privacy(?!\s+policy)|encrypt|api\s+keys?|secrets?|never\s+log)\b/i.test(
      statement,
    )
  )
    return 'security';
  if (/\b(?:browser|safari|firefox|chrome)\b/i.test(statement)) return 'browser-compatibility';
  if (/\b(?:host|vercel|netlify|self-?host)\b/i.test(statement)) return 'hosting';
  if (/\b(?:license|mit|apache|gpl)\b/i.test(statement)) return 'licensing';
  if (/\b(?:existing|preserve|codebase|legacy)\b/i.test(statement)) return 'existing-codebase';
  return 'other';
}

function inferTechArea(tech: string): TechnologyRestrictionItem['area'] {
  const lower = tech.toLowerCase();
  if (/next|react|vue|svelte|angular|remix|vite/.test(lower)) return 'framework';
  if (/typescript|javascript|python|go|rust/.test(lower)) return 'language';
  if (/tailwind|css|sass|scss|styled|emotion|bootstrap/.test(lower)) return 'styling';
  if (/postgres|mysql|mongo|sqlite|redis/.test(lower)) return 'database';
  if (/graphql|rest|node|express/.test(lower)) return 'backend';
  if (/vercel|netlify|aws|cloudflare/.test(lower)) return 'hosting';
  if (/external\s+depend/.test(lower)) return 'package-installation';
  return 'dependency';
}

export function buildPriorityBuckets(
  dims: ExtractedDimensions,
): RequirementIntelligenceContent['priorities'] {
  const buckets: RequirementIntelligenceContent['priorities'] = {
    mandatory: [],
    preferred: [],
    optional: [],
    prohibited: [],
  };

  const pushPriority = (priority: RequirementPriority, label: string): void => {
    buckets[priority.toLowerCase() as keyof typeof buckets].push(label);
  };

  for (const r of dims.functionalRequirements) pushPriority(r.priority, `${r.id}: ${r.title}`);
  for (const p of dims.pages.items) {
    if (p.classification === 'REQUIRED') pushPriority('MANDATORY', `${p.id}: ${p.name}`);
    else if (p.classification === 'RECOMMENDED') pushPriority('OPTIONAL', `${p.id}: ${p.name}`);
    else if (p.classification === 'OUT_OF_SCOPE') pushPriority('PROHIBITED', `${p.id}: ${p.name}`);
  }
  for (const t of dims.technologyRestrictions.items) {
    if (t.status === 'USER_REQUIRED' || t.status === 'PROJECT_EXISTING') {
      pushPriority('MANDATORY', `${t.id}: ${t.technology}`);
    } else if (t.status === 'USER_PROHIBITED') {
      pushPriority('PROHIBITED', `${t.id}: ${t.technology}`);
    } else if (
      t.status === 'USER_PERMITTED' ||
      t.status === 'USER_OPTIONAL' ||
      t.status === 'USER_CONDITIONAL'
    ) {
      pushPriority('OPTIONAL', `${t.id}: ${t.technology} (${t.status})`);
    }
  }
  for (const c of dims.existingConstraints.items) {
    if (c.binding) pushPriority('MANDATORY', `${c.id}: ${c.statement.slice(0, 80)}`);
  }

  return buckets;
}
