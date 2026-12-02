import {
  getCachedThumbnail,
  saveCachedThumbnail,
  toAssetUrl,
} from "./tauriBridge";

interface QueueTask {
  cacheKey: string;
  filePath: string;
  sizeBytes: number;
  enableDiskCache: boolean;
  resolve: (result: { thumbUrl: string | null; durationSec?: number }) => void;
}

const MAX_CONCURRENT = 2;
const MAX_MEMORY_CACHE = 180;

const memoryThumbs = new Map<string, { thumbUrl: string | null; durationSec?: number }>();
const inFlight = new Map<
  string,
  Promise<{ thumbUrl: string | null; durationSec?: number }>
>();
const pendingQueue: QueueTask[] = [];
let activeWorkers = 0;

function rememberInMemory(
  key: string,
  val: { thumbUrl: string | null; durationSec?: number }
) {
  if (memoryThumbs.size >= MAX_MEMORY_CACHE) {
    const oldest = memoryThumbs.keys().next().value;
    if (oldest) memoryThumbs.delete(oldest);
  }
  memoryThumbs.set(key, val);
}

export function clearInMemoryThumbnails(): void {
  memoryThumbs.clear();
}

export function buildThumbCacheKey(
  filePath: string,
  sizeBytes: number,
  modifiedMs?: number | null
): string {
  return `${filePath}|${sizeBytes}|${modifiedMs ?? 0}`;
}

export function requestVideoThumbnail(
  filePath: string,
  sizeBytes: number,
  modifiedMs?: number | null,
  enableDiskCache = true
): Promise<{ thumbUrl: string | null; durationSec?: number }> {
  const cacheKey = buildThumbCacheKey(filePath, sizeBytes, modifiedMs);
  const mem = memoryThumbs.get(cacheKey);
  if (mem) {
    return Promise.resolve(mem);
  }

  const existingPromise = inFlight.get(cacheKey);
  if (existingPromise) {
    return existingPromise;
  }

  const promise = new Promise<{ thumbUrl: string | null; durationSec?: number }>((resolve) => {
    pendingQueue.push({
      cacheKey,
      filePath,
      sizeBytes,
      enableDiskCache,
      resolve,
    });
    pumpQueue();
  }).finally(() => {
    inFlight.delete(cacheKey);
  });

  inFlight.set(cacheKey, promise);
  return promise;
}

function pumpQueue() {
  while (activeWorkers < MAX_CONCURRENT && pendingQueue.length > 0) {
    const task = pendingQueue.shift()!;
    activeWorkers++;
    runThumbnailTask(task)
      .catch(() => ({ thumbUrl: null }))
      .then((res) => {
        rememberInMemory(task.cacheKey, res);
        task.resolve(res);
      })
      .finally(() => {
        activeWorkers--;
        pumpQueue();
      });
  }
}

async function runThumbnailTask(
  task: QueueTask
): Promise<{ thumbUrl: string | null; durationSec?: number }> {
  if (task.enableDiskCache) {
    try {
      const diskPath = await getCachedThumbnail(task.cacheKey);
      if (diskPath) {
        return { thumbUrl: toAssetUrl(diskPath) };
      }
    } catch {
      // Fall through to live capture
    }
  }

  return new Promise((resolve) => {
    const video = document.createElement("video");
    let settled = false;

    const cleanup = () => {
      video.pause();
      video.removeAttribute("src");
      video.load();
    };

    const finish = (res: { thumbUrl: string | null; durationSec?: number }) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeoutId);
      cleanup();
      resolve(res);
    };

    const timeoutId = window.setTimeout(() => {
      finish({ thumbUrl: null });
    }, 6500);

    video.preload = "metadata";
    video.muted = true;
    video.playsInline = true;
    video.crossOrigin = "anonymous";

    video.onerror = () => {
      finish({ thumbUrl: null });
    };

    video.onloadedmetadata = () => {
      const duration = Number.isFinite(video.duration) ? video.duration : undefined;
      // Seek to 12% of duration (clamped between 0.5s and 15s) to avoid black intro frames
      const targetTime = duration && duration > 1 ? Math.min(15, Math.max(0.5, duration * 0.12)) : 0.1;
      try {
        video.currentTime = targetTime;
      } catch {
        finish({ thumbUrl: null, durationSec: duration });
      }
    };

    video.onseeked = async () => {
      const duration = Number.isFinite(video.duration) ? video.duration : undefined;
      try {
        const vw = video.videoWidth || 320;
        const vh = video.videoHeight || 180;
        const targetW = 360;
        const targetH = Math.max(120, Math.round((vh / vw) * targetW));
        const canvas = document.createElement("canvas");
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          finish({ thumbUrl: null, durationSec: duration });
          return;
        }
        ctx.drawImage(video, 0, 0, targetW, targetH);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.76);

        if (task.enableDiskCache && dataUrl.length > 100) {
          try {
            const savedPath = await saveCachedThumbnail(task.cacheKey, dataUrl);
            if (savedPath) {
              finish({ thumbUrl: toAssetUrl(savedPath), durationSec: duration });
              return;
            }
          } catch {
            // Use dataUrl directly if disk cache save failed
          }
        }
        finish({ thumbUrl: dataUrl, durationSec: duration });
      } catch {
        finish({ thumbUrl: null, durationSec: duration });
      }
    };

    video.src = toAssetUrl(task.filePath);
  });
}
