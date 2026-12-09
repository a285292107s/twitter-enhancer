const FALLBACK_FRAME_MS = 16;

export interface FrameQueue {
  schedule(key: unknown, work: () => void): void;
}

export function createFrameQueue(label: string): FrameQueue {
  const jobs = new Map<unknown, () => void>();
  let frameQueued = false;

  const run = (): void => {
    frameQueued = false;
    const batch = [...jobs.values()];
    jobs.clear();
    for (const work of batch) {
      try {
        work();
      } catch (error) {
        console.error(`[twitter-enhancer] ${label} 帧任务执行失败`, error);
      }
    }
  };

  return {
    schedule(key: unknown, work: () => void): void {
      jobs.set(key, work);
      if (frameQueued) return;
      frameQueued = true;
      if (typeof requestAnimationFrame === 'function') requestAnimationFrame(run);
      else setTimeout(run, FALLBACK_FRAME_MS);
    },
  };
}
