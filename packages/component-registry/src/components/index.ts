import type { ComponentDescriptor } from '@uiforge/contracts';
import { AUTHENTICATION_COMPONENTS } from './authentication/index.js';
import { CARDS_COMPONENTS } from './cards/index.js';
import { CHARTS_COMPONENTS } from './charts/index.js';
import { DASHBOARDS_COMPONENTS } from './dashboards/index.js';
import { DATA_DISPLAY_COMPONENTS } from './data-display/index.js';
import { ECOMMERCE_COMPONENTS } from './ecommerce/index.js';
import { FOOTERS_COMPONENTS } from './footers/index.js';
import { FORMS_COMPONENTS } from './forms/index.js';
import { HERO_COMPONENTS } from './hero/index.js';
import { INTERACTIVE_COMPONENTS } from './interactive/index.js';
import { MODALS_COMPONENTS } from './modals/index.js';
import { NAVIGATION_COMPONENTS } from './navigation/index.js';
import { OVERLAYS_COMPONENTS } from './overlays/index.js';
import { PRICING_COMPONENTS } from './pricing/index.js';
import { TABLES_COMPONENTS } from './tables/index.js';
import { TESTIMONIALS_COMPONENTS } from './testimonials/index.js';

export const ALL_CANONICAL_COMPONENTS: ReadonlyArray<ComponentDescriptor> = [
  ...NAVIGATION_COMPONENTS,
  ...HERO_COMPONENTS,
  ...FORMS_COMPONENTS,
  ...TABLES_COMPONENTS,
  ...CHARTS_COMPONENTS,
  ...CARDS_COMPONENTS,
  ...PRICING_COMPONENTS,
  ...TESTIMONIALS_COMPONENTS,
  ...DASHBOARDS_COMPONENTS,
  ...AUTHENTICATION_COMPONENTS,
  ...ECOMMERCE_COMPONENTS,
  ...FOOTERS_COMPONENTS,
  ...MODALS_COMPONENTS,
  ...OVERLAYS_COMPONENTS,
  ...DATA_DISPLAY_COMPONENTS,
  ...INTERACTIVE_COMPONENTS,
];

export {
  AUTHENTICATION_COMPONENTS,
  CARDS_COMPONENTS,
  CHARTS_COMPONENTS,
  DASHBOARDS_COMPONENTS,
  DATA_DISPLAY_COMPONENTS,
  ECOMMERCE_COMPONENTS,
  FOOTERS_COMPONENTS,
  FORMS_COMPONENTS,
  HERO_COMPONENTS,
  INTERACTIVE_COMPONENTS,
  MODALS_COMPONENTS,
  NAVIGATION_COMPONENTS,
  OVERLAYS_COMPONENTS,
  PRICING_COMPONENTS,
  TABLES_COMPONENTS,
  TESTIMONIALS_COMPONENTS,
};
