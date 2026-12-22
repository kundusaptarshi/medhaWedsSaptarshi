import aiburobhatBridePoster from '../assets/posters/Aiburobhat_Bride.webp?inline';
import aiburobhatGroomPoster from '../assets/posters/Aiburobhat_Groom.webp?inline';
import boubhatPoster from '../assets/posters/Boubhat.webp?inline';
import haldiBridePoster from '../assets/posters/Haldi_Bride.webp?inline';
import haldiGroomPoster from '../assets/posters/Haldi_Groom.webp?inline';
import mehendiCocktailPoster from '../assets/posters/Mehendi_Cocktail.webp?inline';
import receptionPoster from '../assets/posters/Reception.webp?inline';
import weddingPoster from '../assets/posters/Wedding.webp?inline';

const EVENT_VIDEO_POSTERS: Record<string, string> = {
  '/videos/Mehendi_Cocktail.mp4': mehendiCocktailPoster,
  '/videos/Aiburobhat_Bride.mp4': aiburobhatBridePoster,
  '/videos/Aiburobhat_Groom.mp4': aiburobhatGroomPoster,
  '/videos/Haldi_Bride.mp4': haldiBridePoster,
  '/videos/Haldi_Groom.mp4': haldiGroomPoster,
  '/videos/Wedding.mp4': weddingPoster,
  '/videos/Boubhat.mp4': boubhatPoster,
  '/videos/Reception.mp4': receptionPoster,
};

// Retain decoded Image objects in memory so poster artwork stays warm across scene changes
const retainedPosters: HTMLImageElement[] = [];

if (typeof window !== 'undefined' && typeof window.Image === 'function') {
  for (const dataUri of Object.values(EVENT_VIDEO_POSTERS)) {
    const img = new window.Image();
    img.decoding = 'async';
    img.src = dataUri;
    retainedPosters.push(img);
    if (typeof img.decode === 'function') {
      img.decode().catch(() => {});
    }
  }
}

/**
 * Returns the inline WebP artwork poster matching the given canonical event video URL,
 * allowing event cards to paint the exact scene instantly with zero placeholder flash
 * while the looping MP4 finishes decoding.
 */
export function getEventVideoPoster(videoSrc?: string | null): string | null {
  if (!videoSrc) return null;
  const clean = videoSrc.trim().split('?')[0];
  return EVENT_VIDEO_POSTERS[clean] ?? null;
}
