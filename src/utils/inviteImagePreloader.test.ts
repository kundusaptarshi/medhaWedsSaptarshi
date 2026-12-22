import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildImagePreloadPlan,
  isImagePreloaded,
  preloadImageUrl,
  preloadInviteImages,
  resetImagePreloaderCache,
  type PreloadableImage,
} from './inviteImagePreloader';
import { getEventDetailForSide } from '../data/weddingEventDetails';

function makeFakeImageFactory(opts?: { failUrls?: Set<string> }) {
  const created: Array<{ img: PreloadableImage; url: string }> = [];
  const createImage = (): PreloadableImage => {
    const img: PreloadableImage = {
      src: '',
      complete: false,
      naturalWidth: 0,
      onload: null,
      onerror: null,
      decode: () => Promise.resolve(),
    };
    Object.defineProperty(img, 'src', {
      get() {
        return this._src ?? '';
      },
      set(val: string) {
        this._src = val;
        created.push({ img, url: val });
        queueMicrotask(() => {
          if (opts?.failUrls?.has(val)) {
            img.onerror?.();
          } else {
            img.complete = true;
            img.naturalWidth = 600;
            img.onload?.();
          }
        });
      },
      enumerable: true,
      configurable: true,
    });
    return img;
  };
  return { createImage, created };
}

test('buildImagePreloadPlan trims, deduplicates, and keeps priority URLs ahead of secondary URLs', () => {
  const plan = buildImagePreloadPlan(
    [' /a.webp ', '', null, '/b.webp', '/a.webp'],
    ['/b.webp', '/c.jpeg', undefined, '  /d.jpeg']
  );

  assert.deepEqual(plan.priorityUrls, ['/a.webp', '/b.webp']);
  assert.deepEqual(plan.secondaryUrls, ['/c.jpeg', '/d.jpeg']);
});

test('preloadImageUrl caches loaded images and handles failures without rejecting', async () => {
  resetImagePreloaderCache();
  const { createImage, created } = makeFakeImageFactory({
    failUrls: new Set(['/broken.webp']),
  });

  const ok = await preloadImageUrl('/hero.webp', {
    highPriority: true,
    createImage,
  });
  assert.equal(ok, true);
  assert.equal(isImagePreloaded('/hero.webp'), true);
  assert.equal(created.length, 1);

  // Subsequent preload hits cached instance
  const okAgain = await preloadImageUrl('/hero.webp', { createImage });
  assert.equal(okAgain, true);
  assert.equal(created.length, 1);

  // Failure resolves cleanly to false and is not cached as loaded
  const failed = await preloadImageUrl('/broken.webp', { createImage });
  assert.equal(failed, false);
  assert.equal(isImagePreloaded('/broken.webp'), false);
});

test('preloadInviteImages loads priority images before triggering secondary images', async () => {
  resetImagePreloaderCache();
  const { createImage, created } = makeFakeImageFactory();

  await preloadInviteImages(
    ['/p1.webp', '/p2.webp'],
    ['/s1.jpeg', '/s2.jpeg'],
    { createImage, maxWaitMs: 0 }
  );

  assert.deepEqual(
    created.slice(0, 2).map((c) => c.url),
    ['/p1.webp', '/p2.webp']
  );

  // Allow microtasks for secondary batch to start
  await new Promise((r) => setTimeout(r, 15));
  assert.deepEqual(
    created.map((c) => c.url),
    ['/p1.webp', '/p2.webp', '/s1.jpeg', '/s2.jpeg']
  );
  assert.equal(isImagePreloaded('/p1.webp'), true);
  assert.equal(isImagePreloaded('/s2.jpeg'), true);
});

test('mehendi-cocktail event uses the exact updated description copy', () => {
  const detail = getEventDetailForSide('mehendi-cocktail', 'generic');
  assert.ok(detail);
  assert.equal(
    detail.description,
    "Beautiful henna, clinking glasses, endless adda and laughter—let's celebrate tradition with a touch of festivity! Join us to kick off the biye celebrations in style!"
  );
});
