export interface ImagePreloadPlan {
  priorityUrls: string[];
  secondaryUrls: string[];
}

export interface ImagePreloaderOptions {
  /** Optional safety timeout (ms) before resolving even if a slow image is still downloading. */
  maxWaitMs?: number;
  /** Optional factory override for unit testing without a DOM. */
  createImage?: () => PreloadableImage;
}

export interface PreloadableImage {
  src: string;
  complete?: boolean;
  naturalWidth?: number;
  decoding?: string;
  fetchPriority?: string;
  onload: ((ev?: unknown) => void) | null;
  onerror: ((ev?: unknown) => void) | null;
  decode?: () => Promise<void>;
}

/**
 * Retains references to preloaded HTMLImageElement instances so the browser
 * never evicts decoded bitmaps between scene crossfades or carousel slides.
 */
const retainedImages = new Map<string, PreloadableImage>();
const inFlightPromises = new Map<string, Promise<boolean>>();

/**
 * Deduplicates and trims image URLs while putting priority URLs first and
 * excluding any duplicate from the secondary list.
 */
export function buildImagePreloadPlan(
  priorityUrls: ReadonlyArray<string | null | undefined>,
  secondaryUrls: ReadonlyArray<string | null | undefined> = []
): ImagePreloadPlan {
  const seen = new Set<string>();
  const normalize = (raw: string | null | undefined): string | null => {
    if (typeof raw !== 'string') return null;
    const trimmed = raw.trim();
    return trimmed.length > 0 ? trimmed : null;
  };

  const priority: string[] = [];
  for (const raw of priorityUrls) {
    const url = normalize(raw);
    if (!url || seen.has(url)) continue;
    seen.add(url);
    priority.push(url);
  }

  const secondary: string[] = [];
  for (const raw of secondaryUrls) {
    const url = normalize(raw);
    if (!url || seen.has(url)) continue;
    seen.add(url);
    secondary.push(url);
  }

  return { priorityUrls: priority, secondaryUrls: secondary };
}

/**
 * Returns true if the given image URL has already finished loading with valid pixel data.
 */
export function isImagePreloaded(url?: string | null): boolean {
  if (!url) return false;
  const img = retainedImages.get(url.trim());
  return Boolean(img?.complete && (img.naturalWidth ?? 0) > 0);
}

/**
 * Preloads and decodes a single image URL, retaining it in module memory for
 * zero-delay painting when the element mounts or becomes visible.
 */
export function preloadImageUrl(
  rawUrl: string | null | undefined,
  options?: { highPriority?: boolean; createImage?: () => PreloadableImage }
): Promise<boolean> {
  const url = typeof rawUrl === 'string' ? rawUrl.trim() : '';
  if (!url) return Promise.resolve(false);

  const existing = retainedImages.get(url);
  if (existing?.complete && (existing.naturalWidth ?? 0) > 0) {
    return Promise.resolve(true);
  }

  const inFlight = inFlightPromises.get(url);
  if (inFlight) return inFlight;

  const factory =
    options?.createImage ??
    (typeof window !== 'undefined' && typeof window.Image === 'function'
      ? () => new window.Image() as unknown as PreloadableImage
      : null);

  if (!factory) {
    return Promise.resolve(false);
  }

  const img = factory();
  img.decoding = 'sync';
  if ('fetchPriority' in img) {
    img.fetchPriority = options?.highPriority ? 'high' : 'auto';
  }
  retainedImages.set(url, img);

  const promise = new Promise<boolean>((resolve) => {
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      inFlightPromises.delete(url);
      if (!ok) {
        retainedImages.delete(url);
      }
      resolve(ok);
    };

    const tryDecode = () => {
      if (typeof img.decode === 'function') {
        img
          .decode()
          .then(() => finish(true))
          .catch(() => finish(Boolean((img.naturalWidth ?? 0) > 0)));
      } else {
        finish(true);
      }
    };

    img.onload = () => tryDecode();
    img.onerror = () => finish(false);
    img.src = url;

    if (img.complete && (img.naturalWidth ?? 0) > 0) {
      tryDecode();
    }
  });

  inFlightPromises.set(url, promise);
  return promise;
}

/**
 * Preloads invitation images in two phases so critical visible artwork paints
 * instantaneously and never fights heavy video downloads for bandwidth:
 * 1. Priority images (hero welcome figures, couple figures, family portrait, first carousel photo)
 * 2. Secondary images (remaining carousel photos)
 *
 * Resolves once all priority images settle (or maxWaitMs elapses), while
 * secondary images continue warming right after.
 */
export function preloadInviteImages(
  priorityUrls: ReadonlyArray<string | null | undefined>,
  secondaryUrls: ReadonlyArray<string | null | undefined> = [],
  options?: ImagePreloaderOptions
): Promise<void> {
  const plan = buildImagePreloadPlan(priorityUrls, secondaryUrls);
  const createImage = options?.createImage;
  const maxWaitMs = options?.maxWaitMs ?? 2000;

  if (plan.priorityUrls.length === 0 && plan.secondaryUrls.length === 0) {
    return Promise.resolve();
  }

  const priorityBatch = Promise.all(
    plan.priorityUrls.map((url) =>
      preloadImageUrl(url, { highPriority: true, createImage })
    )
  ).then(() => undefined);

  const boundedPriority =
    typeof window !== 'undefined' && maxWaitMs > 0
      ? Promise.race([
          priorityBatch,
          new Promise<void>((resolve) => {
            window.setTimeout(resolve, maxWaitMs);
          }),
        ])
      : priorityBatch;

  void boundedPriority.then(() => {
    for (const url of plan.secondaryUrls) {
      void preloadImageUrl(url, { highPriority: false, createImage });
    }
  });

  return boundedPriority;
}

/**
 * Clears retained image references (intended for isolated unit tests).
 */
export function resetImagePreloaderCache(): void {
  retainedImages.clear();
  inFlightPromises.clear();
}
