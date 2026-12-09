import { startDomWatch } from './lib/dom-watch';
import { startRouteWatch } from './lib/spa-route';
import { startPageWatch, classifyPath, currentPageKind, isTimelinePage } from './lib/page';
import { startTimelineWatch, getTimelineRoot } from './lib/timeline';
import { waitFor, waitForElement } from './lib/wait-for';
import { getSettings } from './lib/settings';
import { features } from './features';

function exposeDebugSurface(): void {
  try {
    Object.defineProperty(window, '__twitterEnhancer', {
      configurable: true,
      value: Object.freeze({
        classifyPath,
        currentPageKind,
        isTimelinePage,
        getTimelineRoot,
        settings: (): { id: string; group: string; kind: string }[] =>
          getSettings().map(({ id, group, kind }) => ({ id, group, kind })),
        waitFor,
        waitForElement,
      }),
    });
  } catch (error) {
    console.error('[twitter-enhancer] 无法挂载验证出口', error);
  }
}

startDomWatch();
startRouteWatch();
startPageWatch();
startTimelineWatch();
exposeDebugSurface();

for (const feature of features) {
  try {
    feature.enable();
  } catch (error) {
    console.error(`[twitter-enhancer] 功能 ${feature.name} 启用失败`, error);
  }
}
