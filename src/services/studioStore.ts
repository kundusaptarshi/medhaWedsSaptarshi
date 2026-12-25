import {
  arrayUnion,
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import type {
  EventRsvpEntry,
  GenericMehendiRsvpEntry,
  GuestSide,
  InvitationRecord,
  InvitationRsvp,
  WeddingEvent,
} from '../types';
import {
  BLUEPRINT_LIMITS,
  formatGenericNickname,
  formatGuestDisplayName,
  generateGenericRsvpId,
  generateUniqueSlug,
  getGenericInvitationRsvps,
  getGenericTrackingLabel,
  getInvitationSortTimestamp,
  MEHENDI_EVENT_ID,
  normalizeGenericRsvpEntry,
  normalizeGenericRsvps,
  normalizeGenericPublicDisplayName,
  normalizeGuestNames,
  normalizeMehendiRsvpEntry,
  normalizeRsvpByEvent,
  parseStoredEventHeadcounts,
  resolveInvitedEvents,
  sanitizeEventHeadcounts,
} from '../utils/invitationLogic';

const STUDIO_AUTHOR_ID = 'studio-host';

function toMillis(value: unknown, fallback = Date.now()): number {
  if (value instanceof Timestamp) return value.toMillis();
  if (typeof value === 'number') return value;
  if (value && typeof value === 'object' && 'toMillis' in value) {
    const fn = (value as { toMillis: () => number }).toMillis;
    if (typeof fn === 'function') return fn();
  }
  return fallback;
}

function parseFirestoreRsvp(raw: unknown): InvitationRsvp | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const rawByEvent = obj.byEvent;
  if (!rawByEvent || typeof rawByEvent !== 'object') return null;

  const byEvent = normalizeRsvpByEvent(rawByEvent as Record<string, unknown>);
  if (Object.keys(byEvent).length === 0) return null;

  return {
    byEvent,
    respondedAtMs: toMillis(obj.respondedAt, 0),
  };
}

function mapDocToInvitation(
  slugFallback: string,
  data: Record<string, unknown>
): InvitationRecord {
  const isGeneric = Boolean(data.isGeneric);
  const slug = String(data.slug ?? slugFallback);
  const guestNames = Array.isArray(data.guestNames)
    ? data.guestNames.map((n: unknown) => String(n))
    : [];
  const withFamily = Boolean(data.withFamily);
  const side: GuestSide = data.side === 'groom' ? 'groom' : 'bride';
  const eventIds = Array.isArray(data.eventIds)
    ? data.eventIds.map((e: unknown) => String(e))
    : [];

  const rawNickname =
    typeof data.nickname === 'string' && data.nickname.trim().length > 0
      ? data.nickname.trim()
      : undefined;

  const rawDisplayGuestName = String(
    data.displayGuestName ?? formatGuestDisplayName(guestNames, withFamily)
  );

  const nickname = isGeneric
    ? rawNickname ??
      getGenericTrackingLabel({
        nickname: rawNickname,
        displayGuestName: rawDisplayGuestName,
        slug,
      })
    : undefined;

  const mergedGenericRsvps = isGeneric
    ? getGenericInvitationRsvps({
        rsvps: normalizeGenericRsvps(data.rsvps),
        genericRsvps: normalizeGenericRsvps(data.genericRsvps),
      })
    : [];

  const rawPublicDisplayName =
    isGeneric && typeof data.publicDisplayName === 'string'
      ? normalizeGenericPublicDisplayName(data.publicDisplayName).slice(
          0,
          BLUEPRINT_LIMITS.PUBLIC_DISPLAY_NAME_MAX
        )
      : '';

  const eventHeadcounts = parseStoredEventHeadcounts(data.eventHeadcounts);

  return {
    slug,
    isGeneric,
    nickname,
    ...(rawPublicDisplayName ? { publicDisplayName: rawPublicDisplayName } : {}),
    side,
    guestNames,
    withFamily,
    displayGuestName: isGeneric && nickname ? nickname : rawDisplayGuestName,
    eventIds,
    ...(eventHeadcounts ? { eventHeadcounts } : {}),
    rsvp: parseFirestoreRsvp(data.rsvp),
    rsvps: mergedGenericRsvps,
    genericRsvps: isGeneric ? normalizeGenericRsvps(data.genericRsvps) : [],
    createdBy: String(data.createdBy ?? STUDIO_AUTHOR_ID),
    createdAtMs: toMillis(data.createdAt),
    updatedAtMs: toMillis(data.updatedAt),
  };
}

export function subscribeInvitations(
  onData: (invitations: InvitationRecord[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const path = 'invitations';
  return onSnapshot(
    query(collection(db, path), where('createdBy', '==', STUDIO_AUTHOR_ID)),
    (snapshot) => {
      const items: InvitationRecord[] = snapshot.docs.map((d) =>
        mapDocToInvitation(d.id, d.data() as Record<string, unknown>)
      );
      items.sort((a, b) => {
        const diff = getInvitationSortTimestamp(b) - getInvitationSortTimestamp(a);
        return diff !== 0 ? diff : b.createdAtMs - a.createdAtMs;
      });
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) onError(wrapped);
      }
    }
  );
}

export async function createInvitation(
  side: GuestSide,
  rawGuestNames: string[],
  withFamily: boolean,
  selectedEventIds: string[],
  existingSlugs: string[],
  rawEventHeadcounts?: Record<string, number | string | null | undefined>
): Promise<InvitationRecord> {
  const guestNames = normalizeGuestNames(rawGuestNames)
    .slice(0, BLUEPRINT_LIMITS.GUEST_NAMES_MAX_ITEMS)
    .map((n) => n.slice(0, BLUEPRINT_LIMITS.GUEST_NAME_MAX));

  const displayGuestName = formatGuestDisplayName(guestNames, withFamily).slice(
    0,
    BLUEPRINT_LIMITS.DISPLAY_GUEST_NAME_MAX
  );
  const eventIds = Array.from(new Set(selectedEventIds.filter(Boolean))).slice(
    0,
    BLUEPRINT_LIMITS.EVENT_IDS_MAX_ITEMS
  );
  const eventHeadcounts = sanitizeEventHeadcounts(rawEventHeadcounts, {
    isGeneric: false,
    guestNames,
    withFamily,
    selectedEventIds: eventIds,
  });

  const used = new Set(existingSlugs);
  let slug = generateUniqueSlug(guestNames, used, withFamily);
  let guard = 0;
  while (guard < 10) {
    const existingDoc = await getDoc(doc(db, 'invitations', slug));
    if (!existingDoc.exists()) break;
    used.add(slug);
    slug = generateUniqueSlug(guestNames, used, withFamily);
    guard += 1;
  }

  const path = `invitations/${slug}`;
  try {
    const payload: Record<string, unknown> = {
      slug,
      side,
      guestNames,
      withFamily,
      displayGuestName,
      eventIds,
      rsvp: null,
      createdBy: STUDIO_AUTHOR_ID,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (eventHeadcounts) {
      payload.eventHeadcounts = eventHeadcounts;
    }
    await setDoc(doc(db, 'invitations', slug), payload);
    const now = Date.now();
    return {
      slug,
      isGeneric: false,
      side,
      guestNames,
      withFamily,
      displayGuestName,
      eventIds,
      ...(eventHeadcounts ? { eventHeadcounts } : {}),
      rsvp: null,
      rsvps: [],
      genericRsvps: [],
      createdBy: STUDIO_AUTHOR_ID,
      createdAtMs: now,
      updatedAtMs: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

/**
 * Persists a generic invitation in Firestore with an internal Studio tracking identifier
 * formatted as `TMP_<nickname>`, while keeping the public URL clean (`/invite/<8-digit-code>`)
 * and never exposing the nickname to visitors.
 */
export async function createGenericInvitation(
  side: GuestSide,
  rawNickname: string,
  selectedEventIds: string[],
  existingSlugs: string[],
  rawEventHeadcounts?: Record<string, number | string | null | undefined>,
  rawDisplayName = '',
  withFamily = false
): Promise<InvitationRecord> {
  const nickname = formatGenericNickname(rawNickname).slice(
    0,
    BLUEPRINT_LIMITS.NICKNAME_MAX
  );
  if (!nickname) {
    throw new Error('A tracking nickname is required for generic invitations.');
  }
  const publicDisplayName = normalizeGenericPublicDisplayName(
    rawDisplayName
  ).slice(0, BLUEPRINT_LIMITS.PUBLIC_DISPLAY_NAME_MAX);
  const resolvedWithFamily = Boolean(withFamily);

  const eventIds = Array.from(new Set(selectedEventIds.filter(Boolean))).slice(
    0,
    BLUEPRINT_LIMITS.EVENT_IDS_MAX_ITEMS
  );
  const eventHeadcounts = sanitizeEventHeadcounts(rawEventHeadcounts, {
    isGeneric: true,
    guestNames: [nickname],
    withFamily: resolvedWithFamily,
    selectedEventIds: eventIds,
  });

  const used = new Set(existingSlugs);
  let slug = generateUniqueSlug([nickname], used, false);
  let guard = 0;
  while (guard < 10) {
    const existingDoc = await getDoc(doc(db, 'invitations', slug));
    if (!existingDoc.exists()) break;
    used.add(slug);
    slug = generateUniqueSlug([nickname], used, false);
    guard += 1;
  }

  const path = `invitations/${slug}`;
  try {
    const payload: Record<string, unknown> = {
      slug,
      isGeneric: true,
      nickname,
      side,
      guestNames: [nickname],
      withFamily: resolvedWithFamily,
      displayGuestName: nickname,
      eventIds,
      rsvp: null,
      rsvps: [],
      createdBy: STUDIO_AUTHOR_ID,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (publicDisplayName) {
      payload.publicDisplayName = publicDisplayName;
    }
    if (eventHeadcounts) {
      payload.eventHeadcounts = eventHeadcounts;
    }
    await setDoc(doc(db, 'invitations', slug), payload);
    const now = Date.now();
    return {
      slug,
      isGeneric: true,
      nickname,
      ...(publicDisplayName ? { publicDisplayName } : {}),
      side,
      guestNames: [nickname],
      withFamily: resolvedWithFamily,
      displayGuestName: nickname,
      eventIds,
      ...(eventHeadcounts ? { eventHeadcounts } : {}),
      rsvp: null,
      rsvps: [],
      genericRsvps: [],
      createdBy: STUDIO_AUTHOR_ID,
      createdAtMs: now,
      updatedAtMs: now,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateInvitation(
  slug: string,
  side: GuestSide,
  rawGuestNames: string[],
  withFamily: boolean,
  selectedEventIds: string[],
  rawEventHeadcounts?: Record<string, number | string | null | undefined>
): Promise<void> {
  const guestNames = normalizeGuestNames(rawGuestNames)
    .slice(0, BLUEPRINT_LIMITS.GUEST_NAMES_MAX_ITEMS)
    .map((n) => n.slice(0, BLUEPRINT_LIMITS.GUEST_NAME_MAX));

  const displayGuestName = formatGuestDisplayName(guestNames, withFamily).slice(
    0,
    BLUEPRINT_LIMITS.DISPLAY_GUEST_NAME_MAX
  );
  const eventIds = Array.from(new Set(selectedEventIds.filter(Boolean))).slice(
    0,
    BLUEPRINT_LIMITS.EVENT_IDS_MAX_ITEMS
  );
  const eventHeadcounts = sanitizeEventHeadcounts(rawEventHeadcounts, {
    isGeneric: false,
    guestNames,
    withFamily,
    selectedEventIds: eventIds,
  });

  const path = `invitations/${slug}`;
  try {
    await updateDoc(doc(db, 'invitations', slug), {
      side,
      guestNames,
      withFamily,
      displayGuestName,
      eventIds,
      eventHeadcounts: eventHeadcounts ?? null,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateGenericInvitation(
  slug: string,
  side: GuestSide,
  rawNickname: string,
  selectedEventIds: string[],
  rawEventHeadcounts?: Record<string, number | string | null | undefined>,
  rawDisplayName = '',
  withFamily = false
): Promise<void> {
  const nickname = formatGenericNickname(rawNickname).slice(
    0,
    BLUEPRINT_LIMITS.NICKNAME_MAX
  );
  if (!nickname) {
    throw new Error('A tracking nickname is required for generic invitations.');
  }
  const publicDisplayName = normalizeGenericPublicDisplayName(
    rawDisplayName
  ).slice(0, BLUEPRINT_LIMITS.PUBLIC_DISPLAY_NAME_MAX);
  const resolvedWithFamily = Boolean(withFamily);

  const eventIds = Array.from(new Set(selectedEventIds.filter(Boolean))).slice(
    0,
    BLUEPRINT_LIMITS.EVENT_IDS_MAX_ITEMS
  );
  const eventHeadcounts = sanitizeEventHeadcounts(rawEventHeadcounts, {
    isGeneric: true,
    guestNames: [nickname],
    withFamily: resolvedWithFamily,
    selectedEventIds: eventIds,
  });

  const path = `invitations/${slug}`;
  try {
    await updateDoc(doc(db, 'invitations', slug), {
      side,
      nickname,
      publicDisplayName: publicDisplayName || null,
      guestNames: [nickname],
      withFamily: resolvedWithFamily,
      displayGuestName: nickname,
      eventIds,
      eventHeadcounts: eventHeadcounts ?? null,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Records, updates, or clears a personalized guest's per-guest Mehendi/Cocktail RSVP response
 * directly inside the invitation document (no standalone RSVP collection).
 */
export async function submitInvitationRsvp(
  slug: string,
  rawEntry: EventRsvpEntry | null
): Promise<InvitationRsvp | null> {
  const sanitized = rawEntry ? normalizeMehendiRsvpEntry(rawEntry) : null;
  const rsvpPayload = sanitized
    ? {
        byEvent: { [MEHENDI_EVENT_ID]: sanitized },
        respondedAt: serverTimestamp(),
      }
    : null;

  const path = `invitations/${slug}`;
  try {
    await updateDoc(doc(db, 'invitations', slug), {
      rsvp: rsvpPayload,
      updatedAt: serverTimestamp(),
    });

    if (!sanitized) return null;

    return {
      byEvent: { [MEHENDI_EVENT_ID]: sanitized },
      respondedAtMs: Date.now(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Appends a named multi-guest Mehendi/Cocktail RSVP submission onto a generic
 * invitation document's `rsvps` array using atomic arrayUnion.
 */
export async function submitGenericInvitationRsvp(
  slug: string,
  guestName: string,
  rawEntry: EventRsvpEntry
): Promise<GenericMehendiRsvpEntry> {
  const normalized = normalizeGenericRsvpEntry({
    id: generateGenericRsvpId(),
    guestName,
    ...rawEntry,
    respondedAtMs: Math.floor(Date.now()),
  });

  if (!normalized) {
    throw new Error('Invalid Mehendi/Cocktail RSVP submission.');
  }

  const path = `invitations/${slug}`;
  try {
    await updateDoc(doc(db, 'invitations', slug), {
      rsvps: arrayUnion(normalized),
      updatedAt: serverTimestamp(),
    });
    return normalized;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Updates or removes named multi-guest Mehendi/Cocktail RSVP entries stored on a generic
 * invitation document's `rsvps` array (used from Studio Check RSVP).
 * Also clears legacy `genericRsvps` if present so edited/deleted legacy rows never reappear.
 */
export async function updateGenericInvitationRsvps(
  slug: string,
  nextEntries: GenericMehendiRsvpEntry[],
  hasLegacyGenericRsvps = false
): Promise<GenericMehendiRsvpEntry[]> {
  const sanitized = normalizeGenericRsvps(nextEntries);
  const path = `invitations/${slug}`;
  try {
    const payload: Record<string, unknown> = {
      rsvps: sanitized,
      updatedAt: serverTimestamp(),
    };
    if (hasLegacyGenericRsvps) {
      payload.genericRsvps = [];
    }
    await updateDoc(doc(db, 'invitations', slug), payload);
    return sanitized;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteInvitation(slug: string): Promise<void> {
  const path = `invitations/${slug}`;
  try {
    await deleteDoc(doc(db, 'invitations', slug));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Fetches a single invitation by its exact slug and resolves ONLY its invited fixed events.
 */
export async function fetchPublicInvitationWithEvents(slug: string): Promise<{
  invitation: InvitationRecord;
  events: WeddingEvent[];
} | null> {
  const invPath = `invitations/${slug}`;
  try {
    const invSnap = await getDoc(doc(db, 'invitations', slug));
    if (!invSnap.exists()) return null;

    const data = invSnap.data() as Record<string, unknown>;
    const invitation = mapDocToInvitation(slug, data);
    const events = resolveInvitedEvents(invitation.eventIds);
    return { invitation, events };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, invPath);
  }
}
