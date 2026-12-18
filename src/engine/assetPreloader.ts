import { RESIDENTS } from '../data/residents';
import type { ResidentId } from './types';

const decodedUrls = new Set<string>();
const inflightDecodes = new Map<string, Promise<void>>();

export const APARTMENT_BACKDROP_URLS = [
  '/assets/scene-corridor-terminal.jpg',
  '/assets/scene-warm-room.jpg',
  '/assets/scene-audit-101.jpg',
  '/assets/scene-studio-302.jpg',
  '/assets/scene-study-404.jpg',
  '/assets/scene-server-503.jpg',
  '/assets/cover-bldg7.jpg',
] as const;

export function getRoomBackdropUrl(
  residentId?: ResidentId,
  sceneId?: string
): string {
  if (sceneId === 'c6_final_hearing') return '/assets/cover-bldg7.jpg';
  if (residentId === 'zhoumingcheng') return '/assets/scene-audit-101.jpg';
  if (residentId === 'chenzhou') return '/assets/scene-server-503.jpg';
  if (residentId === 'suwan') return '/assets/scene-studio-302.jpg';
  if (residentId === 'guzhixia') return '/assets/scene-study-404.jpg';
  if (residentId === 'shenyan') return '/assets/scene-warm-room.jpg';
  return '/assets/scene-corridor-terminal.jpg';
}

export function isImageDecoded(url: string): boolean {
  return decodedUrls.has(url);
}

/**
 * Fetches and decodes an image off the main rendering path so switching rooms
 * never triggers a synchronous JPEG decode stall.
 */
export function preloadAndDecodeImage(
  url: string,
  timeoutMs = 1600
): Promise<void> {
  if (!url || typeof window === 'undefined' || typeof Image === 'undefined') {
    return Promise.resolve();
  }
  if (decodedUrls.has(url)) {
    return Promise.resolve();
  }
  const existing = inflightDecodes.get(url);
  if (existing) return existing;

  const task = new Promise<void>((resolve) => {
    let finished = false;
    const done = () => {
      if (finished) return;
      finished = true;
      decodedUrls.add(url);
      inflightDecodes.delete(url);
      resolve();
    };

    const timer = window.setTimeout(done, timeoutMs);
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      if (typeof img.decode === 'function') {
        img
          .decode()
          .catch(() => undefined)
          .finally(() => {
            window.clearTimeout(timer);
            done();
          });
      } else {
        window.clearTimeout(timer);
        done();
      }
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      inflightDecodes.delete(url);
      if (!finished) {
        finished = true;
        resolve();
      }
    };
    img.src = url;
  });

  inflightDecodes.set(url, task);
  return task;
}

let warmStarted = false;

/**
 * Gently pre-decodes apartment backdrops and resident portraits during idle time
 * so subsequent door switches hit already-decoded GPU bitmaps.
 */
export function warmApartmentAssets(): void {
  if (warmStarted || typeof window === 'undefined') return;
  warmStarted = true;

  const portraitUrls = Object.values(RESIDENTS).map((r) => r.avatarPath);
  const queue = [...APARTMENT_BACKDROP_URLS, ...portraitUrls];
  let idx = 0;

  const step = () => {
    if (idx >= queue.length) return;
    const url = queue[idx++]!;
    void preloadAndDecodeImage(url, 2500).finally(() => {
      const win = window as Window & {
        requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      };
      if (typeof win.requestIdleCallback === 'function') {
        win.requestIdleCallback(step, { timeout: 900 });
      } else {
        window.setTimeout(step, 180);
      }
    });
  };

  window.setTimeout(step, 350);
}
