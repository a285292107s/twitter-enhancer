import { enableTimelineWidth } from './timeline-width';
import { enableTheme } from './theme';
import { enableSidebar } from './sidebar';
import { enableNavTabs } from './nav-tabs';
import { enableMediaCap } from './media-cap';
import { enableContentColumn } from './content-column';
import { enableCarouselHover } from './carousel-hover';
import { enableSettingsPanel } from './settings-panel';

export interface Feature {
  name: string;
  enable: () => void;
}

export const features: Feature[] = [
  { name: 'timeline-width', enable: enableTimelineWidth },
  { name: 'theme', enable: enableTheme },
  { name: 'sidebar', enable: enableSidebar },
  { name: 'nav-tabs', enable: enableNavTabs },
  { name: 'media-cap', enable: enableMediaCap },
  { name: 'content-column', enable: enableContentColumn },
  { name: 'carousel-hover', enable: enableCarouselHover },
  { name: 'settings-panel', enable: enableSettingsPanel },
];
