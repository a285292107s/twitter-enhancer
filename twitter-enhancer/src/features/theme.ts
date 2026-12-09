import { createFrameQueue } from '../lib/frame-work';
import './theme.css';

type Theme = 'light' | 'dim' | 'dark';

function parseRgb(bg: string): [number, number, number] | null {
  if (!bg || bg === 'transparent') return null;
  const parts = bg.match(/[\d.]+/g)?.map(Number);
  if (!parts || parts.length < 3) return null;
  if (parts.length >= 4 && parts[3] === 0) return null;
  return [parts[0], parts[1], parts[2]];
}

function detectTheme(): Theme {
  try {
    const colorScheme = getComputedStyle(document.documentElement).colorScheme;
    if (colorScheme === 'dark') return 'dark';
    if (colorScheme === 'light') return 'light';
  } catch {
  }

  if (!document.body) {
    return systemPrefersDark() ? 'dark' : 'light';
  }

  const rgb = parseRgb(getComputedStyle(document.body).backgroundColor);
  if (!rgb) {
    return systemPrefersDark() ? 'dark' : 'light';
  }
  const [r, g, b] = rgb;
  const luminance = 0.299 * r + 0.587 * g + 0.114 * b;
  if (luminance > 200) return 'light';
  if (luminance > 24) return 'dim';
  return 'dark';
}

function systemPrefersDark(): boolean {
  try {
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  } catch {
    return false;
  }
}

function applyTheme(): void {
  document.documentElement.dataset.teTheme = detectTheme();
}

export function enableTheme(): void {
  applyTheme();

  const frameQueue = createFrameQueue('theme');
  const scheduleThemeSync = (): void => {
    frameQueue.schedule('theme', applyTheme);
  };

  frameQueue.schedule('theme', applyTheme);
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', applyTheme, { once: true });
  }

  const rootObserver = new MutationObserver(scheduleThemeSync);
  rootObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['style', 'class', 'data-theme', 'data-color-scheme'],
  });
  const startBodyObserve = (): void => {
    if (!document.body) return;
    const bodyObserver = new MutationObserver(scheduleThemeSync);
    bodyObserver.observe(document.body, { attributes: true, attributeFilter: ['style', 'class'] });
  };
  if (document.body) startBodyObserve();
  else document.addEventListener('DOMContentLoaded', startBodyObserve, { once: true });
}
