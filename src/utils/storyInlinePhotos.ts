import story2019 from '../assets/story/2019.webp?inline';
import story2020 from '../assets/story/2020.webp?inline';
import story2021 from '../assets/story/2021.webp?inline';
import story2022 from '../assets/story/2022.webp?inline';
import story2023 from '../assets/story/2023.webp?inline';
import story2024 from '../assets/story/2024.webp?inline';
import story2025 from '../assets/story/2025.webp?inline';
import story2026 from '../assets/story/2026.webp?inline';

const INLINE_STORY_PHOTOS: Record<string, string> = {
  '/photos/2019.jpeg': story2019,
  '/photos/2020.jpeg': story2020,
  '/photos/2021.jpeg': story2021,
  '/photos/2022.jpeg': story2022,
  '/photos/2023.jpeg': story2023,
  '/photos/2024.jpeg': story2024,
  '/photos/2025.jpeg': story2025,
  '/photos/2026.jpeg': story2026,
};

// Retain decoded Image objects in memory so every Memory Lane year (2019–2026)
// renders instantaneously on slide changes with zero network wait or re-decoding.
const retainedStoryImages: HTMLImageElement[] = [];

if (typeof window !== 'undefined' && typeof window.Image === 'function') {
  for (const dataUri of Object.values(INLINE_STORY_PHOTOS)) {
    const img = new window.Image();
    img.decoding = 'async';
    img.src = dataUri;
    retainedStoryImages.push(img);
    if (typeof img.decode === 'function') {
      img.decode().catch(() => {});
    }
  }
}

/**
 * Resolves canonical `/photos/<Year>.jpeg` paths to their compact inline WebP data URIs
 * for instant 0ms rendering with zero network requests. Falls back to the original URL
 * for any custom or external slide source.
 */
export function resolveStoryPhotoDisplaySrc(src: string | null): string | null {
  if (!src) return null;
  const trimmed = src.trim();
  return INLINE_STORY_PHOTOS[trimmed] ?? trimmed;
}
