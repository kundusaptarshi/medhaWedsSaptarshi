import type {
  EventRsvpEntry,
  GenericMehendiRsvpEntry,
  GuestRsvpPreference,
  GuestRsvpPreferenceDraft,
  GuestSide,
  InvitationRecord,
  MehendiRsvpDraft,
  MehendiRsvpRow,
  MehendiRsvpStatusFilter,
  RsvpAttendance,
  RsvpMehendiPreference,
  ValidationResult,
  WeddingEvent,
} from '../types';

export const BRAND_PREFIX = 'MedhaWedsSaptarshi';
export const GENERIC_NICKNAME_PREFIX = 'TMP_';
export const CANONICAL_PRODUCTION_ORIGIN = 'https://medhawedssaptarshi.pages.dev';

export const BLUEPRINT_LIMITS = {
  SLUG_MIN: 2,
  SLUG_MAX: 100,
  GUEST_NAME_MAX: 120,
  GUEST_NAMES_MAX_ITEMS: 20,
  DISPLAY_GUEST_NAME_MAX: 300,
  EVENT_IDS_MAX_ITEMS: 20,
  NICKNAME_MAX: 120,
  PUBLIC_DISPLAY_NAME_MAX: 200,
  RSVP_HEADCOUNT_MIN: 1,
  RSVP_HEADCOUNT_MAX: 20,
  RSVP_HEADCOUNT_HARD_CAP: 500,
} as const;

export const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;
export const SLUG_PATTERN = /^[a-z0-9-]+$/;

/**
 * Fixed ordered list of wedding celebrations (names only, non-editable).
 */
export const WEDDING_EVENTS: WeddingEvent[] = [
  { id: 'mehendi-cocktail', title: 'Mehendi/Cocktail', sortOrder: 1 },
  { id: 'aiburobhat', title: 'Aiburobhat', sortOrder: 2 },
  { id: 'haldi', title: 'Haldi', sortOrder: 3 },
  { id: 'wedding', title: 'Wedding', sortOrder: 4 },
  { id: 'boubhat', title: 'Boubhat', sortOrder: 5 },
  { id: 'reception', title: 'Reception', sortOrder: 6 },
];

export function formatSideLabel(side: GuestSide): string {
  return side === 'groom' ? 'Groom Side' : 'Bride Side';
}

/**
 * Cleans an array of entered guest name strings while preserving exact spelling & capitalization.
 */
export function normalizeGuestNames(rawNames: string[]): string[] {
  return rawNames.map((name) => name.trim()).filter((name) => name.length > 0);
}

/**
 * Formats one or multiple invitee names into an elegant natural display string,
 * preserving exact spelling and appending "& Family" cleanly when withFamily is checked.
 */
export function formatGuestDisplayName(
  rawNames: string[],
  withFamily = false
): string {
  const names = normalizeGuestNames(rawNames);
  if (names.length === 0) return '';

  const alreadyHasFamily = /\bfamily\b/i.test(names[names.length - 1]);
  const parts = withFamily && !alreadyHasFamily ? [...names, 'Family'] : names;

  if (parts.length === 1) return parts[0];
  if (parts.length === 2) return `${parts[0]} & ${parts[1]}`;
  return `${parts.slice(0, -1).join(', ')} & ${parts[parts.length - 1]}`;
}

/**
 * Formats a Studio-only generic invite nickname with the canonical TMP_ prefix.
 * Returns empty string if no non-whitespace nickname content was provided.
 */
export function formatGenericNickname(rawNickname: string): string {
  const trimmed = rawNickname.trim();
  if (!trimmed) return '';
  const withoutPrefix = trimmed.replace(/^tmp_+/i, '').trim();
  if (!withoutPrefix) return '';
  return `${GENERIC_NICKNAME_PREFIX}${withoutPrefix}`;
}

/**
 * Strips the leading TMP_ prefix when pre-filling the edit nickname input in Studio.
 */
export function stripGenericNicknamePrefix(storedNickname: string): string {
  return storedNickname.trim().replace(/^tmp_+/i, '').trim();
}

/**
 * Returns the internal Studio tracking label (TMP_<nickname>) for a generic invitation.
 */
export function getGenericTrackingLabel(
  inv: Pick<InvitationRecord, 'nickname' | 'displayGuestName' | 'slug'>
): string {
  const candidate = inv.nickname?.trim() || inv.displayGuestName?.trim() || '';
  if (candidate) {
    return candidate.startsWith(GENERIC_NICKNAME_PREFIX)
      ? candidate
      : formatGenericNickname(candidate) || `${GENERIC_NICKNAME_PREFIX}${inv.slug}`;
  }
  return `${GENERIC_NICKNAME_PREFIX}${inv.slug}`;
}

/**
 * Returns the clean generic nickname value with any internal `TMP_` prefix stripped.
 */
export function getCleanGenericNicknameValue(
  rawOrInv:
    | string
    | Pick<InvitationRecord, 'nickname' | 'displayGuestName' | 'slug'>
    | null
    | undefined
): string {
  const raw =
    typeof rawOrInv === 'string'
      ? rawOrInv
      : rawOrInv
        ? getGenericTrackingLabel(rawOrInv)
        : '';
  const cleaned = stripGenericNicknamePrefix(raw);
  if (cleaned) {
    return cleaned;
  }
  if (rawOrInv && typeof rawOrInv !== 'string' && rawOrInv.slug) {
    return rawOrInv.slug;
  }
  return 'Generic';
}

/**
 * Formats a generic invitation's nickname for Studio UI display (Invitation History,
 * Check RSVP, Featured Ready card, Delete modal) by stripping the internal `TMP_`
 * database prefix and prepending `"Nickname: "`.
 */
export function formatGenericNicknameDisplay(
  rawOrInv:
    | string
    | Pick<InvitationRecord, 'nickname' | 'displayGuestName' | 'slug'>
    | null
    | undefined
): string {
  return `Nickname: ${getCleanGenericNicknameValue(rawOrInv)}`;
}

/**
 * Cleans an optional public display name entered for a generic invitation
 * by trimming leading and trailing whitespace while preserving exact wording.
 */
export function normalizeGenericPublicDisplayName(
  rawDisplayName?: string | null
): string {
  if (typeof rawDisplayName !== 'string') return '';
  return rawDisplayName.trim();
}

/**
 * Formats the public greeting rendered on a generic invitation curtain & hero:
 * - Empty display name + withFamily=true  -> "Our Dear Guest & Family"
 * - Empty display name + withFamily=false -> "Our Dear Guest"
 * - Custom display name + withFamily=false -> "<name>"
 * - Custom display name + withFamily=true  -> "<name> & Family" (no duplicate "& Family")
 */
export function formatGenericAddressedName(
  rawDisplayName?: string | null,
  withFamily = true
): string {
  const base = normalizeGenericPublicDisplayName(rawDisplayName);
  if (!base) {
    return withFamily ? 'Our Dear Guest & Family' : 'Our Dear Guest';
  }
  const alreadyHasFamily = /\bfamily\b/i.test(base);
  return withFamily && !alreadyHasFamily ? `${base} & Family` : base;
}

/**
 * Resolves the exact guest greeting displayed on the public invitation page.
 */
export function resolveAddressedGuestName(
  inv: Pick<
    InvitationRecord,
    'isGeneric' | 'displayGuestName' | 'publicDisplayName' | 'withFamily'
  >,
  isGenericOverride?: boolean
): string {
  const generic = isGenericOverride ?? Boolean(inv.isGeneric);
  if (generic) {
    return formatGenericAddressedName(inv.publicDisplayName, inv.withFamily);
  }
  if (inv.displayGuestName && inv.displayGuestName.trim().length > 0) {
    return inv.displayGuestName;
  }
  return inv.withFamily ? 'Our Dear Guest & Family' : 'Our Dear Guest';
}

/**
 * Resolves the label rendered underneath a QR code (preview thumbnail, modal,
 * printed PNG card, and bulk ZIP export):
 * - Generic invites WITH a custom `publicDisplayName`: formatted display name
 *   (honoring `withFamily`, never exposing the internal `TMP_` nickname).
 * - Generic invites WITHOUT a custom `publicDisplayName`: `null` (nameless QR).
 * - Personalized invites: `displayGuestName`.
 */
export function resolveQrCaption(
  inv: Pick<
    InvitationRecord,
    'isGeneric' | 'displayGuestName' | 'publicDisplayName' | 'withFamily'
  >
): string | null {
  if (inv.isGeneric) {
    const custom = normalizeGenericPublicDisplayName(inv.publicDisplayName);
    if (!custom) return null;
    return formatGenericAddressedName(custom, inv.withFamily);
  }
  const personal = inv.displayGuestName?.trim();
  return personal ? personal : null;
}

/**
 * Converts text into a safe lowercase URL slug matching ^[a-z0-9-]+$.
 */
export function slugifyText(input: string): string {
  return input
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-+|-+$/g, '');
}

function generateRandomNumericCode(digits = 8): string {
  const min = Math.pow(10, digits - 1);
  const range = 9 * min;

  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    const value = min + (arr[0] % range);
    return String(value);
  }

  const value = min + Math.floor(Math.random() * range);
  return String(value);
}

/**
 * Generates a guaranteed-unique numerical invitation ID (e.g. "48291736").
 * Never overwrites an existing ID even when the same guest name is entered again.
 */
export function generateUniqueSlug(
  _guestNames: string[],
  existingSlugs: Iterable<string>,
  _withFamily = false
): string {
  const used = new Set<string>();
  for (const s of existingSlugs) {
    used.add(s.toLowerCase());
  }

  for (let attempt = 0; attempt < 1000; attempt++) {
    const candidate = generateRandomNumericCode(8);
    if (!used.has(candidate)) {
      return candidate;
    }
  }

  // Deterministic numeric fallback guaranteed not to collide
  let fallback = Date.now();
  while (used.has(String(fallback))) {
    fallback += 1;
  }
  return String(fallback);
}

export const STUDIO_PATH = '/studio';
export const STUDIO_DISPLAY_PATH = '/studio';

export type ResolvedAppRoute =
  | { kind: 'studio' }
  | { kind: 'invite'; slug: string }
  | { kind: 'not-found'; reason: 'root' | 'missing-slug' | 'unknown' };

/**
 * Returns true ONLY when the pathname explicitly targets /studio (with optional trailing slash).
 * Root ("/"), "/invite", and arbitrary unknown paths must NEVER resolve to Studio.
 */
export function isStudioPath(pathname: string): boolean {
  return /^\/studio\/?$/i.test(pathname.trim());
}

/**
 * Strict route resolver:
 * - `/studio` or `/studio/` -> Studio page
 * - `/invite/<slug>` (or legacy `?invite=<slug>` on `/invite`) -> Invitation view
 * - `/`, `/invite`, `/invite/`, or any other path -> clean Not-Found / Landing state (never Studio)
 */
export function resolveAppRoute(
  pathname: string,
  search = ''
): ResolvedAppRoute {
  if (isStudioPath(pathname)) {
    return { kind: 'studio' };
  }

  const slugFromPath = parseInviteSlugFromPath(pathname);
  if (slugFromPath) {
    return { kind: 'invite', slug: slugFromPath };
  }

  // Optional legacy query support only when an explicit valid ?invite=<slug> parameter is provided
  const params = new URLSearchParams(search);
  const queryInvite = params.get('invite')?.trim().toLowerCase() ?? '';
  if (queryInvite && SLUG_PATTERN.test(queryInvite)) {
    return { kind: 'invite', slug: queryInvite };
  }

  const cleaned = pathname.replace(/\/+$/, '');
  if (cleaned === '' || cleaned === '/') {
    return { kind: 'not-found', reason: 'root' };
  }
  if (cleaned.toLowerCase() === '/invite') {
    return { kind: 'not-found', reason: 'missing-slug' };
  }
  return { kind: 'not-found', reason: 'unknown' };
}

/**
 * Resolves the public origin for invitation links.
 * Automatically swaps AI Studio preview (*.run.app) or localhost origins
 * for the canonical production domain so shared links always work publicly.
 */
export function resolveCanonicalOrigin(origin?: string): string {
  if (origin !== undefined && origin.trim().length > 0) {
    return origin.trim().replace(/\/+$/, '');
  }
  if (typeof window !== 'undefined' && window.location?.origin) {
    const currentOrigin = window.location.origin.replace(/\/+$/, '');
    const isPreviewOrLocal =
      /\.run\.app$/i.test(window.location.hostname) ||
      window.location.hostname === 'localhost' ||
      window.location.hostname === '127.0.0.1';
    return isPreviewOrLocal ? CANONICAL_PRODUCTION_ORIGIN : currentOrigin;
  }
  return CANONICAL_PRODUCTION_ORIGIN;
}

/**
 * Builds the canonical invitation URL for a guest code (/invite/<guestCode>).
 */
export function buildInvitationUrl(slug: string, origin?: string): string {
  const resolvedOrigin = resolveCanonicalOrigin(origin);
  return `${resolvedOrigin}/invite/${slug}`;
}

/**
 * Builds the canonical URL for the Invitation Studio (/studio).
 */
export function buildStudioUrl(origin?: string): string {
  const resolvedOrigin = resolveCanonicalOrigin(origin);
  return `${resolvedOrigin}${STUDIO_PATH}`;
}

/**
 * Normalizes trailing slash or stray hash ONLY when already on /studio.
 * Never rewrites root ("/") or unknown paths to /studio.
 */
export function getCanonicalStudioTargetUrl(
  pathname: string,
  hash = '',
  search = ''
): string | null {
  if (!isStudioPath(pathname)) {
    return null;
  }
  const hasTrailingSlash = pathname !== STUDIO_PATH;
  const hasHash = hash.length > 0;
  if (hasTrailingSlash || hasHash) {
    return `${STUDIO_PATH}${search}`;
  }
  return null;
}

/**
 * Short display path shown in compact cards (/invite/<guestCode>).
 */
export function buildBrandedDisplayPath(slug: string): string {
  return `/invite/${slug}`;
}

/**
 * Extracts a valid invitation slug from /invite/:slug.
 */
export function parseInviteSlugFromPath(pathname: string): string | null {
  const cleaned = pathname.replace(/\/+$/, '');
  const match = cleaned.match(/^\/invite\/([a-z0-9-]+)$/i);
  if (match) return match[1].toLowerCase();

  return null;
}

/**
 * Builds a permanent self-contained URL for a legacy query-encoded generic invitation.
 */
export function buildGenericInvitationUrl(
  side: GuestSide,
  eventIds: string[],
  origin?: string
): string {
  const baseUrl = buildInvitationUrl('generic', origin);
  const canonicalIds = resolveInvitedEvents(eventIds).map((ev) => ev.id);
  const params = new URLSearchParams();
  params.set('side', side);
  if (canonicalIds.length > 0) {
    params.set('events', canonicalIds.join(','));
  }
  return `${baseUrl}?${params.toString()}`;
}

/**
 * Parses side and valid canonical event IDs from a generic invitation URL query string.
 */
export function parseGenericInviteParams(search: string): {
  side: GuestSide;
  eventIds: string[];
} {
  const params = new URLSearchParams(search);
  const rawSide = params.get('side');
  const side: GuestSide = rawSide === 'groom' ? 'groom' : 'bride';
  const rawEvents = (params.get('events') ?? '')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean);
  const validEventIds = resolveInvitedEvents(rawEvents).map((ev) => ev.id);
  return { side, eventIds: validEventIds };
}

/**
 * Validates persistent generic invitation draft inputs (requires side, internal nickname, at least one event,
 * and valid optional event-specific headcounts).
 */
export function validateGenericInvitationDraft(
  side: GuestSide,
  rawNickname: string,
  selectedEventIds: string[],
  eventHeadcountsDraft?: Record<string, number | string | null | undefined>,
  rawDisplayName?: string,
  withFamily = true
): ValidationResult {
  const errors: string[] = [];
  if (side !== 'bride' && side !== 'groom') {
    errors.push('Please select Bride Side or Groom Side.');
  }
  const formattedNickname = formatGenericNickname(rawNickname);
  if (!formattedNickname) {
    errors.push('Please enter a tracking nickname for this generic invitation.');
  } else if (formattedNickname.length > BLUEPRINT_LIMITS.NICKNAME_MAX) {
    errors.push(
      `Nickname must stay under ${BLUEPRINT_LIMITS.NICKNAME_MAX - GENERIC_NICKNAME_PREFIX.length} characters.`
    );
  }
  if (rawDisplayName !== undefined) {
    const cleanedDisplayName = normalizeGenericPublicDisplayName(rawDisplayName);
    if (cleanedDisplayName.length > BLUEPRINT_LIMITS.PUBLIC_DISPLAY_NAME_MAX) {
      errors.push(
        `Display name must stay under ${BLUEPRINT_LIMITS.PUBLIC_DISPLAY_NAME_MAX} characters.`
      );
    }
  }
  const uniqueEvents = Array.from(new Set(selectedEventIds.filter(Boolean)));
  if (uniqueEvents.length === 0) {
    errors.push('Please select at least one wedding event for this invitation.');
  } else if (uniqueEvents.length > BLUEPRINT_LIMITS.EVENT_IDS_MAX_ITEMS) {
    errors.push(`A maximum of ${BLUEPRINT_LIMITS.EVENT_IDS_MAX_ITEMS} events can be selected.`);
  }

  if (withFamily && eventHeadcountsDraft) {
    const configurableIds = getConfigurableSelectedEventIds(uniqueEvents);
    for (const eventId of configurableIds) {
      if (!Object.prototype.hasOwnProperty.call(eventHeadcountsDraft, eventId)) {
        continue;
      }
      const rawVal = eventHeadcountsDraft[eventId];
      const eventTitle =
        WEDDING_EVENTS.find((ev) => ev.id === eventId)?.title ??
        (eventId === 'mehendi'
          ? 'Mehendi'
          : eventId === 'cocktail'
            ? 'Cocktail'
            : eventId);
      const parsed = parseHeadcountInteger(rawVal);
      if (parsed === null || parsed < BLUEPRINT_LIMITS.RSVP_HEADCOUNT_MIN) {
        errors.push(
          `${eventTitle} headcount must be a whole number of at least ${BLUEPRINT_LIMITS.RSVP_HEADCOUNT_MIN}.`
        );
      } else if (parsed > BLUEPRINT_LIMITS.RSVP_HEADCOUNT_HARD_CAP) {
        errors.push(
          `${eventTitle} headcount cannot exceed ${BLUEPRINT_LIMITS.RSVP_HEADCOUNT_HARD_CAP}.`
        );
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * Builds the exact WhatsApp wedding invitation message with encoding-safe
 * Unicode escapes and the canonical invitation URL (no QR code attachment or QR wording).
 */
export function buildWhatsAppMessage(_displayGuestName: string, inviteUrl: string): string {
  const heart = '\u{2764}\u{FE0F}';
  const sparkles = '\u{2728}';
  const linkIcon = '\u{1F517}';

  // Ensure any preview/local origin passed into inviteUrl is normalized to production
  const normalizedUrl = inviteUrl.replace(
    /^https?:\/\/([^/]*\.run\.app|localhost(?::\d+)?|127\.0\.0\.1(?::\d+)?)/i,
    CANONICAL_PRODUCTION_ORIGIN
  );

  return [
    `${heart} *A WEDDING INVITATION* ${heart}`,
    '',
    'As we begin a beautiful new chapter together, we are delighted to invite you to be a part of our wedding celebrations. Your presence, love, and blessings would make this occasion truly unforgettable.',
    '',
    `${sparkles} *OUR WEDDING INVITATION* ${linkIcon} ${normalizedUrl}`,
    '',
    'We sincerely hope you will join us as we celebrate love, togetherness, and the beginning of our forever!',
    '',
    'With Love, ',
    `_*Medha & Saptarshi*_ ${heart}`,
  ].join('\n');
}

/**
 * Builds a pre-filled WhatsApp share URL using api.whatsapp.com/send directly
 * (avoiding wa.me's 302 redirect which can corrupt 4-byte UTF-8 emojis like 🔗 into ).
 */
export function buildWhatsAppShareUrl(displayGuestName: string, inviteUrl: string): string {
  const message = buildWhatsAppMessage(displayGuestName, inviteUrl);
  return `https://api.whatsapp.com/send?text=${encodeURIComponent(message)}`;
}

/**
 * Builds the exact WhatsApp message for a generic invitation link.
 */
export function buildGenericWhatsAppMessage(inviteUrl: string): string {
  return buildWhatsAppMessage('', inviteUrl);
}

/**
 * Builds a pre-filled WhatsApp share URL for a generic invitation using api.whatsapp.com/send
 * so UTF-8 emojis (❤️, ✨, 🔗) render cleanly without redirect corruption.
 */
export function buildGenericWhatsAppShareUrl(inviteUrl: string): string {
  const message = buildGenericWhatsAppMessage(inviteUrl);
  return `https://api.whatsapp.com/send?text=${encodeURIComponent(message)}`;
}

export interface StudioEventHeadcountBounds {
  enabled: boolean;
  min: number;
  max: number | null;
  defaultValue: number;
}

export const HEADCOUNT_CONFIGURABLE_EVENT_IDS = [
  'mehendi-cocktail',
  'mehendi',
  'cocktail',
] as const;

/**
 * Returns true if the event ID supports event-specific headcount configuration in Studio
 * (Mehendi/Cocktail combined event, or independent Mehendi / Cocktail event IDs).
 */
export function isHeadcountConfigurableEvent(eventId: string): boolean {
  return (
    eventId === 'mehendi-cocktail' ||
    eventId === 'mehendi' ||
    eventId === 'cocktail'
  );
}

/**
 * Returns the deduplicated selected event IDs that support headcount configuration.
 */
export function getConfigurableSelectedEventIds(
  selectedEventIds: ReadonlyArray<string>
): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const id of selectedEventIds) {
    if (id && isHeadcountConfigurableEvent(id) && !seen.has(id)) {
      seen.add(id);
      result.push(id);
    }
  }
  return result;
}

/**
 * Computes Studio headcount configuration bounds for Mehendi/Cocktail:
 * - Whenever `withFamily` is FALSE (both generic and personalized invites), headcount is NOT asked
 *   (`enabled: false`) and is automatically fixed to `1` (generic) or the entered guest name count (min 1).
 * - Whenever `withFamily` is TRUE, headcount is editable from 1 up to 500 whenever a configurable event is selected.
 * - Default value equals 1 for generic invites, or the count of non-empty guest names (min 1) for personalized invites.
 */
export function resolveStudioEventHeadcountBounds(options: {
  isGeneric?: boolean;
  guestNames: ReadonlyArray<string>;
  withFamily: boolean;
}): StudioEventHeadcountBounds {
  const min = BLUEPRINT_LIMITS.RSVP_HEADCOUNT_MIN;
  const defaultValue = options.isGeneric
    ? min
    : Math.max(min, normalizeGuestNames([...options.guestNames]).length);
  if (!options.withFamily) {
    return {
      enabled: false,
      min: defaultValue,
      max: defaultValue,
      defaultValue,
    };
  }
  return {
    enabled: true,
    min,
    max: null,
    defaultValue,
  };
}

/**
 * Determines whether Studio should display the event-specific headcount configuration UI:
 * hidden whenever `withFamily` is false (both generic and personalized invites); shown only
 * when `withFamily` is true and a configurable event (e.g., Mehendi/Cocktail) is selected.
 */
export function shouldShowEventHeadcountConfig(options: {
  isGeneric: boolean;
  guestNames: ReadonlyArray<string>;
  withFamily: boolean;
  selectedEventIds: ReadonlyArray<string>;
}): boolean {
  if (!options.withFamily) {
    return false;
  }
  return getConfigurableSelectedEventIds(options.selectedEventIds).length > 0;
}

/**
 * Parses a raw integer input (number or numeric string) for event headcount.
 */
export function parseHeadcountInteger(raw: unknown): number | null {
  if (typeof raw === 'number') {
    if (!Number.isFinite(raw) || !Number.isInteger(raw)) return null;
    return raw;
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!/^\d+$/.test(trimmed)) return null;
    const parsed = Number.parseInt(trimmed, 10);
    return Number.isSafeInteger(parsed) ? parsed : null;
  }
  return null;
}

/**
 * Clamps a Studio headcount value within the resolved bounds (and Firestore's 500 hard cap).
 */
export function clampStudioEventHeadcount(
  raw: unknown,
  bounds: Pick<StudioEventHeadcountBounds, 'min' | 'max'>,
  fallback = bounds.min
): number {
  const parsed = parseHeadcountInteger(raw);
  const candidate = parsed !== null ? parsed : fallback;
  const floored = Math.max(bounds.min, candidate);
  const upper =
    bounds.max === null
      ? BLUEPRINT_LIMITS.RSVP_HEADCOUNT_HARD_CAP
      : Math.min(bounds.max, BLUEPRINT_LIMITS.RSVP_HEADCOUNT_HARD_CAP);
  return Math.min(upper, floored);
}

/**
 * Sanitizes Studio-configured event headcounts for persistence on any Invitation document
 * (personalized or generic) whenever a configurable event (e.g. Mehendi/Cocktail) is selected.
 * When `withFamily` is false, always persists `1` (generic) or the entered guest name count
 * (personalized, min 1) regardless of any stale draft value.
 */
export function sanitizeEventHeadcounts(
  rawHeadcounts: Record<string, unknown> | null | undefined,
  options: {
    isGeneric?: boolean;
    guestNames: ReadonlyArray<string>;
    withFamily: boolean;
    selectedEventIds: ReadonlyArray<string>;
  }
): Record<string, number> | undefined {
  const configurableIds = getConfigurableSelectedEventIds(options.selectedEventIds);
  if (configurableIds.length === 0) return undefined;

  const bounds = resolveStudioEventHeadcountBounds({
    isGeneric: options.isGeneric,
    guestNames: options.guestNames,
    withFamily: options.withFamily,
  });

  if (!options.withFamily) {
    const fixed: Record<string, number> = {};
    for (const eventId of configurableIds) {
      fixed[eventId] = bounds.defaultValue;
    }
    return fixed;
  }

  if (!bounds.enabled) return undefined;

  const result: Record<string, number> = {};
  for (const eventId of configurableIds) {
    const rawVal = rawHeadcounts ? rawHeadcounts[eventId] : undefined;
    const parsed = parseHeadcountInteger(rawVal);
    if (parsed !== null) {
      result[eventId] = clampStudioEventHeadcount(parsed, bounds, bounds.defaultValue);
    } else {
      result[eventId] = bounds.defaultValue;
    }
  }

  return Object.keys(result).length > 0 ? result : undefined;
}

/**
 * Parses a persisted Firestore `eventHeadcounts` map into a clean Record<string, number> | undefined.
 */
export function parseStoredEventHeadcounts(
  raw: unknown
): Record<string, number> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const obj = raw as Record<string, unknown>;
  const parsedMap: Record<string, number> = {};
  for (const [key, val] of Object.entries(obj)) {
    if (!isHeadcountConfigurableEvent(key)) continue;
    const num = parseHeadcountInteger(val);
    if (num !== null && num >= BLUEPRINT_LIMITS.RSVP_HEADCOUNT_MIN) {
      parsedMap[key] = num;
    }
  }
  return Object.keys(parsedMap).length > 0 ? parsedMap : undefined;
}

/**
 * Validates personalized invitation form inputs against firebase-blueprint.json boundaries
 * and optional event-specific headcount limits.
 */
export function validateInvitationDraft(
  side: GuestSide,
  rawGuestNames: string[],
  withFamily: boolean,
  selectedEventIds: string[],
  eventHeadcountsDraft?: Record<string, number | string | null | undefined>
): ValidationResult {
  const errors: string[] = [];
  const names = normalizeGuestNames(rawGuestNames);

  if (side !== 'bride' && side !== 'groom') {
    errors.push('Please select Bride Side or Groom Side.');
  }

  if (names.length === 0) {
    errors.push('Please enter at least one guest name.');
  } else if (names.length > BLUEPRINT_LIMITS.GUEST_NAMES_MAX_ITEMS) {
    errors.push(`You can add up to ${BLUEPRINT_LIMITS.GUEST_NAMES_MAX_ITEMS} guest names per invitation.`);
  }

  for (const name of names) {
    if (name.length > BLUEPRINT_LIMITS.GUEST_NAME_MAX) {
      errors.push(`Guest name "${name.slice(0, 24)}..." exceeds ${BLUEPRINT_LIMITS.GUEST_NAME_MAX} characters.`);
    }
  }

  const displayGuestName = formatGuestDisplayName(names, withFamily);
  if (displayGuestName.length > BLUEPRINT_LIMITS.DISPLAY_GUEST_NAME_MAX) {
    errors.push(`Combined guest names must stay under ${BLUEPRINT_LIMITS.DISPLAY_GUEST_NAME_MAX} characters.`);
  }

  const uniqueEvents = Array.from(new Set(selectedEventIds.filter(Boolean)));
  if (uniqueEvents.length === 0) {
    errors.push('Please select at least one wedding event for this guest.');
  } else if (uniqueEvents.length > BLUEPRINT_LIMITS.EVENT_IDS_MAX_ITEMS) {
    errors.push(`A maximum of ${BLUEPRINT_LIMITS.EVENT_IDS_MAX_ITEMS} events can be selected.`);
  }

  // Validate event-specific headcount configuration when active & provided
  if (eventHeadcountsDraft) {
    const bounds = resolveStudioEventHeadcountBounds({
      isGeneric: false,
      guestNames: names,
      withFamily,
    });
    if (bounds.enabled) {
      const configurableIds = getConfigurableSelectedEventIds(uniqueEvents);
      for (const eventId of configurableIds) {
        if (!Object.prototype.hasOwnProperty.call(eventHeadcountsDraft, eventId)) {
          continue;
        }
        const rawVal = eventHeadcountsDraft[eventId];
        const eventTitle =
          WEDDING_EVENTS.find((ev) => ev.id === eventId)?.title ??
          (eventId === 'mehendi'
            ? 'Mehendi'
            : eventId === 'cocktail'
              ? 'Cocktail'
              : eventId);
        const parsed = parseHeadcountInteger(rawVal);
        if (parsed === null || parsed < bounds.min) {
          errors.push(
            `${eventTitle} headcount must be a whole number of at least ${bounds.min}.`
          );
        } else if (parsed > BLUEPRINT_LIMITS.RSVP_HEADCOUNT_HARD_CAP) {
          errors.push(
            `${eventTitle} headcount cannot exceed ${BLUEPRINT_LIMITS.RSVP_HEADCOUNT_HARD_CAP}.`
          );
        }
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * Returns the effective recency timestamp for sorting newest first,
 * prioritizing updatedAtMs (edits) over createdAtMs.
 */
export function getInvitationSortTimestamp(
  inv: Pick<InvitationRecord, 'createdAtMs' | 'updatedAtMs'>
): number {
  const updated = Number.isFinite(inv.updatedAtMs) ? inv.updatedAtMs : 0;
  const created = Number.isFinite(inv.createdAtMs) ? inv.createdAtMs : 0;
  return updated > 0 ? Math.max(updated, created) : created;
}

/**
 * Filters invitations by guest name / nickname query, optional event ID, and optional side ('all' | 'bride' | 'groom'),
 * always sorted strictly newest first (prioritizing updatedAtMs over createdAtMs).
 */
export function filterAndSortInvitations(
  invitations: InvitationRecord[],
  searchQuery: string,
  eventFilterId: string,
  sideFilter: 'all' | GuestSide = 'all'
): InvitationRecord[] {
  const q = searchQuery.trim().toLowerCase();

  return invitations
    .filter((inv) => {
      if (sideFilter !== 'all' && inv.side !== sideFilter) {
        return false;
      }
      if (eventFilterId && eventFilterId !== 'all' && !inv.eventIds.includes(eventFilterId)) {
        return false;
      }
      if (!q) return true;
      if (inv.displayGuestName.toLowerCase().includes(q)) return true;
      if (inv.nickname && inv.nickname.toLowerCase().includes(q)) return true;
      if (inv.publicDisplayName && inv.publicDisplayName.toLowerCase().includes(q)) {
        return true;
      }
      if (inv.isGeneric && formatGenericNicknameDisplay(inv).toLowerCase().includes(q)) {
        return true;
      }
      if (
        inv.isGeneric &&
        formatGenericAddressedName(inv.publicDisplayName, inv.withFamily)
          .toLowerCase()
          .includes(q)
      ) {
        return true;
      }
      if (inv.slug.toLowerCase().includes(q)) return true;
      return inv.guestNames.some((name) => name.toLowerCase().includes(q));
    })
    .sort((a, b) => {
      const diff = getInvitationSortTimestamp(b) - getInvitationSortTimestamp(a);
      return diff !== 0 ? diff : b.createdAtMs - a.createdAtMs;
    });
}

/**
 * Returns only the fixed WeddingEvent objects selected for an invitation, in canonical order.
 */
export function resolveInvitedEvents(
  eventIds: string[],
  allEvents: WeddingEvent[] = WEDDING_EVENTS
): WeddingEvent[] {
  const selectedSet = new Set(eventIds);
  return allEvents
    .filter((ev) => selectedSet.has(ev.id))
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

/**
 * Formats an epoch timestamp for tabular display in invitation cards.
 */
export function formatTimestamp(ms: number): string {
  const date = new Date(ms);
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(date);
}

export const MEHENDI_EVENT_ID = 'mehendi-cocktail';
export const GENERIC_RSVPS_MAX_ITEMS = 200;

/**
 * RSVP applies exclusively to the Mehendi/Cocktail celebration.
 */
export function isMehendiCocktailEvent(eventId: string): boolean {
  return eventId === MEHENDI_EVENT_ID;
}

/**
 * Generates a Firestore-safe ID matching ^[a-zA-Z0-9_-]+$ for a generic RSVP entry.
 */
export function generateGenericRsvpId(): string {
  const ts = Date.now().toString(36);
  let rand = '';
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(6);
    crypto.getRandomValues(bytes);
    rand = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  } else {
    rand = Math.random().toString(36).slice(2, 10);
  }
  return `gr_${ts}_${rand}`;
}

export function normalizeMehendiPreference(
  raw: unknown
): RsvpMehendiPreference | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().toLowerCase();
  if (cleaned === 'wearing_mehendi' || cleaned === 'not_wearing_mehendi') {
    return cleaned;
  }
  return null;
}

export function clampRsvpHeadcount(
  raw: unknown,
  fallback = 1,
  minHeadcount: number = BLUEPRINT_LIMITS.RSVP_HEADCOUNT_MIN,
  maxHeadcount?: number
): number {
  const effectiveMax =
    typeof maxHeadcount === 'number' && Number.isFinite(maxHeadcount)
      ? Math.max(
          BLUEPRINT_LIMITS.RSVP_HEADCOUNT_MIN,
          Math.min(BLUEPRINT_LIMITS.RSVP_HEADCOUNT_HARD_CAP, Math.trunc(maxHeadcount))
        )
      : BLUEPRINT_LIMITS.RSVP_HEADCOUNT_MAX;
  const safeMin = Math.max(
    BLUEPRINT_LIMITS.RSVP_HEADCOUNT_MIN,
    Math.min(
      effectiveMax,
      typeof minHeadcount === 'number' && Number.isFinite(minHeadcount)
        ? Math.trunc(minHeadcount)
        : BLUEPRINT_LIMITS.RSVP_HEADCOUNT_MIN
    )
  );
  const num =
    typeof raw === 'number' && Number.isFinite(raw) ? Math.trunc(raw) : fallback;
  return Math.max(safeMin, Math.min(effectiveMax, num));
}

/**
 * Resolves the minimum headcount allowed on the Mehendi/Cocktail RSVP form.
 * - Generic invitations always start at 1 guest.
 * - Legacy personalized invitations without an event-specific configured headcount
 *   lock the minimum headcount to the number of invited names on the invitation (at least 1).
 */
export function resolveRsvpMinHeadcount(options: {
  isGeneric: boolean;
  guestCount: number;
}): number {
  if (options.isGeneric) {
    return BLUEPRINT_LIMITS.RSVP_HEADCOUNT_MIN;
  }
  return clampRsvpHeadcount(
    options.guestCount,
    BLUEPRINT_LIMITS.RSVP_HEADCOUNT_MIN
  );
}

export interface ResolvedRsvpHeadcountBounds {
  canEditHeadcount: boolean;
  minHeadcount: number;
  maxHeadcount: number;
  defaultHeadcount: number;
  isConfiguredLimit: boolean;
}

/**
 * Resolves the effective fixed RSVP headcount rules for an invitation:
 * - Guests CANNOT manipulate headcounts on the RSVP form (`canEditHeadcount` is ALWAYS false).
 * - Uses Studio-configured `eventHeadcounts['mehendi-cocktail']` when set (for both personalized & generic invites).
 * - Falls back to 1 for legacy generic invites, or `guestCount` (min 1) for legacy personalized invites.
 */
export function resolveRsvpHeadcountBounds(options: {
  isGeneric: boolean;
  withFamily: boolean;
  guestCount: number;
  configuredMaxHeadcount?: number | null;
}): ResolvedRsvpHeadcountBounds {
  const parsedConfigured =
    options.configuredMaxHeadcount !== null &&
    options.configuredMaxHeadcount !== undefined
      ? parseHeadcountInteger(options.configuredMaxHeadcount)
      : null;

  const isConfiguredLimit =
    parsedConfigured !== null &&
    parsedConfigured >= BLUEPRINT_LIMITS.RSVP_HEADCOUNT_MIN;

  const fallbackCount = options.isGeneric
    ? BLUEPRINT_LIMITS.RSVP_HEADCOUNT_MIN
    : Math.max(
        BLUEPRINT_LIMITS.RSVP_HEADCOUNT_MIN,
        Number.isFinite(options.guestCount)
          ? Math.trunc(options.guestCount)
          : BLUEPRINT_LIMITS.RSVP_HEADCOUNT_MIN
      );

  const fixedHeadcount = Math.min(
    BLUEPRINT_LIMITS.RSVP_HEADCOUNT_HARD_CAP,
    isConfiguredLimit ? parsedConfigured : fallbackCount
  );

  return {
    canEditHeadcount: false,
    minHeadcount: fixedHeadcount,
    maxHeadcount: fixedHeadcount,
    defaultHeadcount: fixedHeadcount,
    isConfiguredLimit,
  };
}

/**
 * Normalizes a single guest's attendance and conditional Mehendi preference.
 * When `attending === 'not_coming'`, `mehendiPreference` is always forced to `null`.
 * Gracefully ignores legacy dining/beverage fields from older RSVP records.
 */
export function normalizeGuestRsvpPreference(
  raw: unknown,
  defaultAttending: RsvpAttendance = 'coming'
): GuestRsvpPreference {
  if (!raw || typeof raw !== 'object') {
    return {
      attending: defaultAttending,
      mehendiPreference: null,
    };
  }
  const obj = raw as Record<string, unknown>;
  const attending: RsvpAttendance =
    obj.attending === 'coming' || obj.attending === 'not_coming'
      ? obj.attending
      : defaultAttending;

  if (attending === 'not_coming') {
    return {
      attending: 'not_coming',
      mehendiPreference: null,
    };
  }

  return {
    attending: 'coming',
    mehendiPreference: normalizeMehendiPreference(obj.mehendiPreference),
  };
}

/**
 * Strictly normalizes a Mehendi/Cocktail RSVP entry into the canonical per-guest format:
 * - Always returns `{ attending, headcount, guests }`.
 * - Each guest entry holds its own `attending` (`'coming' | 'not_coming'`) and conditional
 *   `mehendiPreference` (`'wearing_mehendi' | 'not_wearing_mehendi' | null`, forced to `null`
 *   whenever that guest is `'not_coming'`).
 * - Top-level `attending` is `'coming'` if at least one guest is coming (with `headcount`
 *   equal to the count of coming guests), or `'not_coming'` with `headcount: null` if all
 *   guests are not coming.
 * - Backward compatible: upgrades legacy entries (previous 4-key food/alcohol guests, 3-key
 *   guests without `attending`, single-guest top-level docs, and legacy `not_coming` docs with
 *   `guests: []`) cleanly without errors.
 * - Returns `null` for unanswered or invalid entries.
 */
export function normalizeMehendiRsvpEntry(raw: unknown): EventRsvpEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const entry = raw as Record<string, unknown>;
  const topAttending = entry.attending;

  if (Array.isArray(entry.guests) && entry.guests.length > 0) {
    const fallbackAttending: RsvpAttendance =
      topAttending === 'not_coming' ? 'not_coming' : 'coming';
    const guests = entry.guests
      .slice(0, BLUEPRINT_LIMITS.RSVP_HEADCOUNT_HARD_CAP)
      .map((g) => normalizeGuestRsvpPreference(g, fallbackAttending));

    const comingCount = guests.filter((g) => g.attending === 'coming').length;
    if (comingCount > 0) {
      return {
        attending: 'coming',
        headcount: comingCount,
        guests,
      };
    }

    return {
      attending: 'not_coming',
      headcount: null,
      guests,
    };
  }

  if (topAttending === 'not_coming') {
    return {
      attending: 'not_coming',
      headcount: null,
      guests: [],
    };
  }

  if (topAttending === 'coming') {
    // Legacy single-guest fallback
    const legacyGuest = normalizeGuestRsvpPreference(entry, 'coming');
    const targetCount = clampRsvpHeadcount(entry.headcount, 1);
    const guests: GuestRsvpPreference[] = [legacyGuest];
    while (guests.length < targetCount) {
      guests.push({
        attending: 'coming',
        mehendiPreference: null,
      });
    }

    return {
      attending: 'coming',
      headcount: guests.length,
      guests,
    };
  }

  return null;
}

/**
 * Strictly normalizes a stored rsvp.byEvent map to contain ONLY the Mehendi/Cocktail entry.
 */
export function normalizeRsvpByEvent(
  rawByEvent: Record<string, unknown> | null | undefined
): Record<string, EventRsvpEntry> {
  const normalized: Record<string, EventRsvpEntry> = {};
  if (!rawByEvent || typeof rawByEvent !== 'object') {
    return normalized;
  }
  if (Object.prototype.hasOwnProperty.call(rawByEvent, MEHENDI_EVENT_ID)) {
    const entry = normalizeMehendiRsvpEntry(rawByEvent[MEHENDI_EVENT_ID]);
    if (entry) {
      normalized[MEHENDI_EVENT_ID] = entry;
    }
  }
  return normalized;
}

/**
 * Normalizes a single generic invite Mehendi/Cocktail RSVP submission stored
 * inside `rsvps` (or legacy `genericRsvps`) on a generic invitation document.
 */
export function normalizeGenericRsvpEntry(
  raw: unknown
): GenericMehendiRsvpEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const id = typeof obj.id === 'string' ? obj.id.trim() : '';
  const guestName = typeof obj.guestName === 'string' ? obj.guestName.trim() : '';
  if (!id || !ID_PATTERN.test(id) || id.length > 128) return null;
  if (!guestName || guestName.length > BLUEPRINT_LIMITS.GUEST_NAME_MAX) return null;

  const normalized = normalizeMehendiRsvpEntry(obj);
  if (!normalized) return null;

  const rawMs = typeof obj.respondedAtMs === 'number' ? Math.trunc(obj.respondedAtMs) : 0;
  const respondedAtMs = Number.isFinite(rawMs) && rawMs > 0 ? rawMs : Date.now();

  return {
    id,
    guestName,
    attending: normalized.attending,
    headcount: normalized.headcount,
    guests: normalized.guests,
    respondedAtMs,
  };
}

export function normalizeGenericRsvps(raw: unknown): GenericMehendiRsvpEntry[] {
  if (!Array.isArray(raw)) return [];
  const results: GenericMehendiRsvpEntry[] = [];
  for (const item of raw) {
    const normalized = normalizeGenericRsvpEntry(item);
    if (normalized) {
      results.push(normalized);
    }
    if (results.length >= GENERIC_RSVPS_MAX_ITEMS) break;
  }
  return results;
}

/**
 * Reads generic RSVP entries from an invitation record, supporting the canonical `rsvps`
 * array as well as any legacy `genericRsvps` entries (deduplicated by `id`).
 */
export function getGenericInvitationRsvps(
  inv: Pick<InvitationRecord, 'rsvps' | 'genericRsvps'>
): GenericMehendiRsvpEntry[] {
  const primary = normalizeGenericRsvps(inv.rsvps);
  const legacy = normalizeGenericRsvps(inv.genericRsvps);
  if (legacy.length === 0) return primary;
  if (primary.length === 0) return legacy;

  const seen = new Set(primary.map((item) => item.id));
  const merged = [...primary];
  for (const item of legacy) {
    if (!seen.has(item.id) && merged.length < GENERIC_RSVPS_MAX_ITEMS) {
      seen.add(item.id);
      merged.push(item);
    }
  }
  return merged;
}

export function createEmptyGuestRsvpDraft(): GuestRsvpPreferenceDraft {
  return {
    attending: '',
    mehendiPreference: '',
  };
}

/**
 * Resizes the per-guest draft array to `targetCount`, preserving existing
 * guest choices when incrementing or decrementing.
 */
export function resizeGuestRsvpDrafts(
  current: ReadonlyArray<GuestRsvpPreferenceDraft>,
  targetCount: number,
  maxHeadcount?: number
): GuestRsvpPreferenceDraft[] {
  const effectiveMax =
    maxHeadcount ??
    Math.max(
      BLUEPRINT_LIMITS.RSVP_HEADCOUNT_MAX,
      Number.isFinite(targetCount) ? Math.trunc(targetCount) : 1
    );
  const count = clampRsvpHeadcount(
    targetCount,
    1,
    BLUEPRINT_LIMITS.RSVP_HEADCOUNT_MIN,
    effectiveMax
  );
  const next: GuestRsvpPreferenceDraft[] = [];
  for (let i = 0; i < count; i++) {
    if (i < current.length) {
      const existing = current[i];
      if (existing.attending === 'coming') {
        next.push({
          attending: 'coming',
          mehendiPreference: existing.mehendiPreference,
        });
      } else {
        next.push({
          attending: existing.attending,
          mehendiPreference: '',
        });
      }
    } else {
      next.push(createEmptyGuestRsvpDraft());
    }
  }
  return next;
}

export function createEmptyMehendiRsvpDraft(
  guestName = '',
  initialHeadcount = 1,
  maxHeadcount?: number
): MehendiRsvpDraft {
  const effectiveMax =
    maxHeadcount ??
    Math.max(
      BLUEPRINT_LIMITS.RSVP_HEADCOUNT_MAX,
      Number.isFinite(initialHeadcount) ? Math.trunc(initialHeadcount) : 1
    );
  const count = clampRsvpHeadcount(
    initialHeadcount,
    1,
    BLUEPRINT_LIMITS.RSVP_HEADCOUNT_MIN,
    effectiveMax
  );
  return {
    guestName,
    headcount: count,
    guests: resizeGuestRsvpDrafts([], count, effectiveMax),
  };
}

/**
 * Builds an initial Mehendi/Cocktail RSVP form draft from an optional existing entry.
 */
export function buildInitialMehendiRsvpDraft(
  existingEntry?: EventRsvpEntry | null,
  guestName = '',
  defaultHeadcount = 1,
  minHeadcount: number = BLUEPRINT_LIMITS.RSVP_HEADCOUNT_MIN,
  maxHeadcount?: number
): MehendiRsvpDraft {
  const effectiveMax =
    maxHeadcount ??
    Math.max(
      BLUEPRINT_LIMITS.RSVP_HEADCOUNT_MAX,
      Number.isFinite(defaultHeadcount) ? Math.trunc(defaultHeadcount) : 1,
      existingEntry?.guests?.length ?? 0
    );
  const safeMin = clampRsvpHeadcount(
    minHeadcount,
    BLUEPRINT_LIMITS.RSVP_HEADCOUNT_MIN,
    BLUEPRINT_LIMITS.RSVP_HEADCOUNT_MIN,
    effectiveMax
  );
  const safeDefault = clampRsvpHeadcount(
    defaultHeadcount,
    safeMin,
    safeMin,
    effectiveMax
  );
  if (!existingEntry) {
    return createEmptyMehendiRsvpDraft(guestName, safeDefault, effectiveMax);
  }

  const normalized = normalizeMehendiRsvpEntry(existingEntry);
  if (!normalized) {
    return createEmptyMehendiRsvpDraft(guestName, safeDefault, effectiveMax);
  }

  // Legacy `not_coming` entries stored `guests: []` — hydrate all default guest rows as `not_coming`.
  if (normalized.attending === 'not_coming' && normalized.guests.length === 0) {
    return {
      guestName,
      headcount: safeDefault,
      guests: Array.from({ length: safeDefault }, () => ({
        attending: 'not_coming',
        mehendiPreference: '',
      })),
    };
  }

  const savedGuests = normalized.guests;
  const totalCount = clampRsvpHeadcount(
    savedGuests.length,
    safeDefault,
    safeMin,
    effectiveMax
  );
  const guestDrafts: GuestRsvpPreferenceDraft[] = resizeGuestRsvpDrafts(
    savedGuests.map((g) => ({
      attending: g.attending,
      mehendiPreference:
        g.attending === 'coming' ? g.mehendiPreference ?? '' : '',
    })),
    totalCount,
    effectiveMax
  );

  return {
    guestName,
    headcount: totalCount,
    guests: guestDrafts,
  };
}

export interface ValidateMehendiRsvpOptions {
  requireGuestName: boolean;
  allowEmptyAttendance?: boolean;
  /** When provided (Without Family legacy invitations), forces the exact fixed guest count. */
  fixedHeadcount?: number;
  /** Enforces a minimum headcount floor (1 when configured in Studio). */
  minHeadcount?: number;
  /** Enforces an event-specific maximum headcount configured in Studio. */
  maxHeadcount?: number;
}

/**
 * Validates and normalizes a multi-guest Mehendi/Cocktail RSVP draft with per-guest Coming/Not Coming
 * and conditional Wearing Mehendi / Not Wearing Mehendi selection.
 * - Enforces required Guest Name when `requireGuestName` is true (generic invites).
 * - Resolves total guest rows (fixedHeadcount when fixed, else draft.headcount within minHeadcount..maxHeadcount).
 * - Rejects headcounts exceeding `maxHeadcount` when an event-specific maximum is configured.
 * - If all guest rows have empty attendance (`''`): returns `entry: null` when `allowEmptyAttendance`
 *   is true, otherwise returns a validation error.
 * - Each guest must choose `'coming'` or `'not_coming'`. Coming guests must select `'wearing_mehendi'`
 *   or `'not_wearing_mehendi'`; Not Coming guests always store `mehendiPreference: null`.
 * - Top-level `attending` is `'coming'` if >= 1 guest is coming (with `headcount` = coming guest count),
 *   or `'not_coming'` with `headcount: null` when every guest is `'not_coming'`.
 */
export function validateMehendiRsvpDraft(
  draft: MehendiRsvpDraft,
  options: ValidateMehendiRsvpOptions
): {
  valid: boolean;
  errors: string[];
  entry: EventRsvpEntry | null;
  guestName: string;
} {
  const errors: string[] = [];
  const trimmedName = draft.guestName.trim();

  if (options.requireGuestName) {
    if (!trimmedName) {
      errors.push('Please enter your name.');
    } else if (trimmedName.length > BLUEPRINT_LIMITS.GUEST_NAME_MAX) {
      errors.push(
        `Guest name must be ${BLUEPRINT_LIMITS.GUEST_NAME_MAX} characters or fewer.`
      );
    }
  }

  const effectiveMax =
    options.maxHeadcount !== undefined
      ? clampRsvpHeadcount(
          options.maxHeadcount,
          BLUEPRINT_LIMITS.RSVP_HEADCOUNT_MAX,
          BLUEPRINT_LIMITS.RSVP_HEADCOUNT_MIN,
          BLUEPRINT_LIMITS.RSVP_HEADCOUNT_HARD_CAP
        )
      : options.fixedHeadcount !== undefined &&
          Number.isFinite(options.fixedHeadcount)
        ? Math.min(
            BLUEPRINT_LIMITS.RSVP_HEADCOUNT_HARD_CAP,
            Math.max(
              BLUEPRINT_LIMITS.RSVP_HEADCOUNT_MAX,
              Math.trunc(options.fixedHeadcount)
            )
          )
        : BLUEPRINT_LIMITS.RSVP_HEADCOUNT_MAX;

  const effectiveMin = clampRsvpHeadcount(
    options.minHeadcount ?? BLUEPRINT_LIMITS.RSVP_HEADCOUNT_MIN,
    BLUEPRINT_LIMITS.RSVP_HEADCOUNT_MIN,
    BLUEPRINT_LIMITS.RSVP_HEADCOUNT_MIN,
    effectiveMax
  );

  if (
    options.fixedHeadcount === undefined &&
    options.maxHeadcount !== undefined &&
    draft.headcount > effectiveMax
  ) {
    errors.push(
      `Guest count cannot exceed the maximum of ${effectiveMax} for this event.`
    );
  }

  const targetCount =
    options.fixedHeadcount !== undefined
      ? clampRsvpHeadcount(
          options.fixedHeadcount,
          1,
          BLUEPRINT_LIMITS.RSVP_HEADCOUNT_MIN,
          effectiveMax
        )
      : clampRsvpHeadcount(draft.headcount, effectiveMin, effectiveMin, effectiveMax);
  const resized = resizeGuestRsvpDrafts(draft.guests, targetCount, effectiveMax);

  const allUnselected = resized.every((g) => g.attending === '');
  if (allUnselected) {
    if (options.allowEmptyAttendance) {
      return {
        valid: errors.length === 0,
        errors,
        entry: null,
        guestName: trimmedName,
      };
    }
    errors.push(
      targetCount === 1
        ? 'Please select Coming or Not Coming.'
        : 'Please select Coming or Not Coming for each guest.'
    );
    return {
      valid: false,
      errors,
      entry: null,
      guestName: trimmedName,
    };
  }

  const normalizedGuests: GuestRsvpPreference[] = resized.map((g, idx) => {
    const guestLabel = `Guest ${idx + 1}`;
    const prefix = targetCount > 1 ? `${guestLabel}: ` : '';
    if (g.attending !== 'coming' && g.attending !== 'not_coming') {
      errors.push(`${prefix}Please select Coming or Not Coming.`);
      return {
        attending: 'not_coming',
        mehendiPreference: null,
      };
    }

    if (g.attending === 'not_coming') {
      return {
        attending: 'not_coming',
        mehendiPreference: null,
      };
    }

    if (
      g.mehendiPreference !== 'wearing_mehendi' &&
      g.mehendiPreference !== 'not_wearing_mehendi'
    ) {
      errors.push(
        `${prefix}Please select Wearing Mehendi or Not Wearing Mehendi.`
      );
    }

    return normalizeGuestRsvpPreference(
      {
        attending: 'coming',
        mehendiPreference: g.mehendiPreference || null,
      },
      'coming'
    );
  });

  if (errors.length > 0) {
    return {
      valid: false,
      errors,
      entry: null,
      guestName: trimmedName,
    };
  }

  const comingCount = normalizedGuests.filter((g) => g.attending === 'coming').length;
  const normalized = normalizeMehendiRsvpEntry({
    attending: comingCount > 0 ? 'coming' : 'not_coming',
    headcount: comingCount > 0 ? comingCount : null,
    guests: normalizedGuests,
  });

  if (!normalized) {
    errors.push('Please select a valid attendance response.');
  }

  return {
    valid: errors.length === 0,
    errors,
    entry: normalized,
    guestName: trimmedName,
  };
}

/**
 * Expands all invitations invited to Mehendi/Cocktail into rows for the Studio
 * Check RSVP view:
 * - Strictly filters to invitations where `'mehendi-cocktail'` is in `eventIds`.
 * - Each personalized invite produces 1 row (with its per-guest `entry.guests` list).
 * - Each persistent generic invite expands every named submission in `rsvps` (or legacy `genericRsvps`)
 *   into its own row tagged with `genericNickname` (`TMP_<nickname>`).
 */
export function buildMehendiRsvpRows(
  invitations: InvitationRecord[]
): MehendiRsvpRow[] {
  const rows: MehendiRsvpRow[] = [];

  for (const inv of invitations) {
    if (!inv.eventIds.includes(MEHENDI_EVENT_ID)) continue;

    if (inv.isGeneric) {
      const trackingNickname = getGenericTrackingLabel(inv);
      const genericEntries = getGenericInvitationRsvps(inv);
      const configuredGenericHeadcount = inv.eventHeadcounts?.[MEHENDI_EVENT_ID];
      for (const item of genericEntries) {
        rows.push({
          rowKey: `${inv.slug}::${item.id}`,
          source: 'generic',
          slug: inv.slug,
          genericEntryId: item.id,
          genericNickname: trackingNickname,
          side: inv.side,
          guestName: item.guestName,
          withFamily: false,
          fixedGuestCount:
            configuredGenericHeadcount ?? Math.max(1, item.guests.length),
          configuredMaxHeadcount: configuredGenericHeadcount,
          guestLabels: [],
          entry: {
            attending: item.attending,
            headcount: item.headcount,
            guests: item.guests,
          },
          respondedAtMs: item.respondedAtMs,
          sortTimestamp: item.respondedAtMs,
        });
      }
      continue;
    }

    const mehendiEntry = normalizeMehendiRsvpEntry(
      inv.rsvp?.byEvent?.[MEHENDI_EVENT_ID]
    );
    const respondedAtMs = mehendiEntry ? inv.rsvp?.respondedAtMs ?? 0 : 0;
    const sortTimestamp =
      respondedAtMs > 0 ? respondedAtMs : getInvitationSortTimestamp(inv);
    const cleanedNames = normalizeGuestNames(inv.guestNames);

    rows.push({
      rowKey: inv.slug,
      source: 'personal',
      slug: inv.slug,
      side: inv.side,
      guestName: inv.displayGuestName,
      withFamily: inv.withFamily,
      fixedGuestCount: Math.max(1, cleanedNames.length),
      configuredMaxHeadcount: inv.eventHeadcounts?.[MEHENDI_EVENT_ID],
      guestLabels: cleanedNames,
      entry: mehendiEntry,
      respondedAtMs,
      sortTimestamp,
    });
  }

  rows.sort((a, b) => {
    const aResponded = a.entry !== null ? 1 : 0;
    const bResponded = b.entry !== null ? 1 : 0;
    if (aResponded !== bResponded) return bResponded - aResponded;
    const diff = b.sortTimestamp - a.sortTimestamp;
    if (diff !== 0) return diff;
    return a.guestName.localeCompare(b.guestName);
  });

  return rows;
}

export function filterMehendiRsvpRows(
  rows: MehendiRsvpRow[],
  searchQuery: string,
  sideFilter: 'all' | GuestSide = 'all',
  statusFilter: MehendiRsvpStatusFilter = 'all'
): MehendiRsvpRow[] {
  const q = searchQuery.trim().toLowerCase();

  return rows.filter((row) => {
    if (sideFilter !== 'all' && row.side !== sideFilter) {
      return false;
    }
    if (statusFilter === 'coming') {
      const hasComing =
        row.entry !== null &&
        (row.entry.attending === 'coming' ||
          row.entry.guests.some((g) => g.attending === 'coming'));
      if (!hasComing) return false;
    }
    if (statusFilter === 'not_coming') {
      const hasNotComing =
        row.entry !== null &&
        (row.entry.attending === 'not_coming' ||
          row.entry.guests.some((g) => g.attending === 'not_coming'));
      if (!hasNotComing) return false;
    }
    if (statusFilter === 'pending' && row.entry !== null) {
      return false;
    }
    if (!q) return true;
    return (
      row.guestName.toLowerCase().includes(q) ||
      row.slug.toLowerCase().includes(q) ||
      (row.genericNickname?.toLowerCase().includes(q) ?? false) ||
      (row.genericNickname
        ? formatGenericNicknameDisplay(row.genericNickname).toLowerCase().includes(q)
        : false)
    );
  });
}

export interface MehendiRsvpSummaryCounts {
  total: number;
  /** Total individual guests confirmed coming across all per-guest entries. */
  coming: number;
  /** Number of invitations/submissions with at least one guest marked Coming. */
  comingResponses: number;
  /** Total individual guests marked Not Coming (or legacy not_coming responses). */
  notComing: number;
  pending: number;
  wearingMehendi: number;
  notWearingMehendi: number;
  /** Coming guests from legacy records where Mehendi preference was not recorded. */
  mehendiUnspecified: number;
}

/**
 * Computes Mehendi/Cocktail RSVP summary counts across every individual guest row
 * inside personalized and generic RSVP submissions.
 */
export function summarizeMehendiRsvpRows(
  rows: ReadonlyArray<MehendiRsvpRow>
): MehendiRsvpSummaryCounts {
  const summary: MehendiRsvpSummaryCounts = {
    total: rows.length,
    coming: 0,
    comingResponses: 0,
    notComing: 0,
    pending: 0,
    wearingMehendi: 0,
    notWearingMehendi: 0,
    mehendiUnspecified: 0,
  };

  for (const row of rows) {
    const entry = row.entry;
    if (!entry) {
      summary.pending += 1;
      continue;
    }

    if (entry.guests.length > 0) {
      let rowHasComing = false;
      for (const guest of entry.guests) {
        if (guest.attending === 'coming') {
          rowHasComing = true;
          summary.coming += 1;
          if (guest.mehendiPreference === 'wearing_mehendi') {
            summary.wearingMehendi += 1;
          } else if (guest.mehendiPreference === 'not_wearing_mehendi') {
            summary.notWearingMehendi += 1;
          } else {
            summary.mehendiUnspecified += 1;
          }
        } else if (guest.attending === 'not_coming') {
          summary.notComing += 1;
        }
      }
      if (rowHasComing) {
        summary.comingResponses += 1;
      }
    } else if (entry.attending === 'coming') {
      const count = clampRsvpHeadcount(entry.headcount, 1);
      summary.comingResponses += 1;
      summary.coming += count;
      summary.mehendiUnspecified += count;
    } else if (entry.attending === 'not_coming') {
      summary.notComing += 1;
    } else {
      summary.pending += 1;
    }
  }

  return summary;
}

export function formatGuestAttendanceLabel(
  guest?: Pick<GuestRsvpPreference, 'attending'> | null
): string {
  if (!guest) return '—';
  return guest.attending === 'coming' ? 'Coming' : 'Not Coming';
}

export function formatEventAttendanceLabel(entry?: EventRsvpEntry | null): string {
  if (!entry) return 'Pending';
  if (entry.guests.length > 0) {
    let coming = 0;
    let notComing = 0;
    for (const g of entry.guests) {
      if (g.attending === 'coming') coming += 1;
      else if (g.attending === 'not_coming') notComing += 1;
    }
    if (coming > 0 && notComing > 0) {
      return `${coming} Coming · ${notComing} Not Coming`;
    }
    if (coming > 0) return 'Coming';
    return 'Not Coming';
  }
  return entry.attending === 'coming' ? 'Coming' : 'Not Coming';
}

export function formatGuestMehendiLabel(
  guest?: GuestRsvpPreference | null
): string {
  if (!guest || guest.attending !== 'coming') return '—';
  if (guest.mehendiPreference === 'wearing_mehendi') return 'Wearing Mehendi';
  if (guest.mehendiPreference === 'not_wearing_mehendi') {
    return 'Not Wearing Mehendi';
  }
  return 'Not specified';
}

export function formatEventMehendiLabel(entry?: EventRsvpEntry | null): string {
  if (!entry || entry.attending !== 'coming') return '—';
  const comingGuests = entry.guests.filter((g) => g.attending === 'coming');
  if (comingGuests.length === 0) return '—';
  if (comingGuests.length === 1) {
    return formatGuestMehendiLabel(comingGuests[0]);
  }
  let wearing = 0;
  let notWearing = 0;
  let unspecified = 0;
  for (const g of comingGuests) {
    if (g.mehendiPreference === 'wearing_mehendi') wearing += 1;
    else if (g.mehendiPreference === 'not_wearing_mehendi') notWearing += 1;
    else unspecified += 1;
  }
  const parts: string[] = [];
  if (wearing > 0) parts.push(`${wearing} Wearing Mehendi`);
  if (notWearing > 0) parts.push(`${notWearing} Not Wearing Mehendi`);
  if (unspecified > 0) parts.push(`${unspecified} Not specified`);
  return parts.length > 0 ? parts.join(', ') : '—';
}