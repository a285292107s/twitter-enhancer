export const CONFIG: {
  timelineWidth: number;
  timelineWide: boolean;
  timelineBreakpoint: number;
  lockedWidthRange: [number, number];
  sidebar: {
    hiddenByDefault: boolean;
    anchorSidebar: boolean;
    gap: number;
  };
  media: {
    cap: boolean;
    fit: boolean;
    lockWidth: number;
    maxHeight: number;
    chromeAllowance: number;
    minHeight: number;
    minActiveColumnWidth: number;
  };
  column: {
    enabledByDefault: boolean;
    actionGap: number;
    carouselIndex: boolean;
  };
  carousel: {
    hoverScroll: boolean;
    hoverSpeed: number;
    speedRange: [number, number];
    speedStep: number;
  };
  nav: {
    hideEnabledByDefault: boolean;
  };
  settings: {
    right: number;
    gap: number;
    fallbackBottom: number;
    fab: {
      size: number;
      radius: number;
      iconSize: number;
    };
  };
} = {
  timelineWidth: 800,
  timelineWide: true,
  timelineBreakpoint: 1095,
  lockedWidthRange: [560, 660],
  sidebar: {
    hiddenByDefault: true,
    anchorSidebar: true,
    gap: 30,
  },
  media: {
    cap: true,
    fit: true,
    lockWidth: 566,
    maxHeight: 700,
    chromeAllowance: 320,
    minHeight: 320,
    minActiveColumnWidth: 640,
  },
  column: {
    enabledByDefault: true,
    actionGap: 32,
    carouselIndex: true,
  },
  carousel: {
    hoverScroll: true,
    hoverSpeed: 120,
    speedRange: [40, 400],
    speedStep: 20,
  },
  nav: {
    hideEnabledByDefault: true,
  },
  settings: {
    right: 20,
    gap: 12,
    fallbackBottom: 146,
    fab: {
      size: 55,
      radius: 16,
      iconSize: 32,
    },
  },
};
