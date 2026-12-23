import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, ClipboardCheck, Eye } from 'lucide-react';
import { AlpanaMandala } from './components/AlpanaOrnaments';
import { CheckRsvpModal } from './components/CheckRsvpModal';
import { ConfirmDeleteModal } from './components/ConfirmDeleteModal';
import { EditInvitationModal } from './components/EditInvitationModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { FeaturedReadyCard } from './components/FeaturedReadyCard';
import { GuestInviteView } from './components/GuestInviteView';
import { InvalidInviteScreen } from './components/InvalidInviteScreen';
import { InvitationForm } from './components/InvitationForm';
import { InvitationListPanel } from './components/InvitationListPanel';
import { StudioFloatingSparkles } from './components/StudioFloatingSparkles';
import { formatFirestoreUserMessage } from './firebase';
import {
  createGenericInvitation,
  createInvitation,
  deleteInvitation,
  submitInvitationRsvp,
  subscribeInvitations,
  updateGenericInvitation,
  updateGenericInvitationRsvps,
  updateInvitation,
} from './services/studioStore';
import type {
  EventRsvpEntry,
  GenericMehendiRsvpEntry,
  GuestSide,
  InvitationRecord,
} from './types';
import {
  clampStudioEventHeadcount,
  filterAndSortInvitations,
  formatGenericNicknameDisplay,
  formatGuestDisplayName,
  getCanonicalStudioTargetUrl,
  getConfigurableSelectedEventIds,
  normalizeGuestNames,
  parseHeadcountInteger,
  resolveAppRoute,
  resolveStudioEventHeadcountBounds,
  STUDIO_DISPLAY_PATH,
  STUDIO_PATH,
  validateGenericInvitationDraft,
  validateInvitationDraft,
  WEDDING_EVENTS,
} from './utils/invitationLogic';
import { ALL_WEDDING_EVENT_DETAILS } from './data/weddingEventDetails';
import {
  collectInviteVideoUrls,
  eventVideoCache,
} from './utils/eventVideoCache';
import { parseSideQueryParam } from './utils/invitePresentation';

function StudioDashboard() {
  // Live Firestore Invitations (both personalized & persistent TMP_<nickname> generic invites)
  const [invitations, setInvitations] = useState<InvitationRecord[]>([]);
  const [loadingData, setLoadingData] = useState(true);

  // New Invitation Generator Form State
  const [side, setSide] = useState<GuestSide>(() => {
    if (typeof window === 'undefined') return 'bride';
    const parsed = parseSideQueryParam(window.location.search);
    return parsed === 'groom' ? 'groom' : 'bride';
  });
  const [isGeneric, setIsGeneric] = useState(false);
  const [genericNickname, setGenericNickname] = useState('');
  const [genericDisplayName, setGenericDisplayName] = useState('');
  const [guestNames, setGuestNames] = useState<string[]>(['']);
  const [withFamily, setWithFamily] = useState(false);
  const [selectedEventIds, setSelectedEventIds] = useState<string[]>([]);
  const [eventHeadcounts, setEventHeadcounts] = useState<Record<string, string>>(
    {}
  );
  const touchedHeadcountEventsRef = useRef<Record<string, boolean>>({});
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Right-side Management Panel State
  // Only set right after generating a new invitation (never on reload)
  const [newlyGeneratedInvitation, setNewlyGeneratedInvitation] =
    useState<InvitationRecord | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [eventFilterId, setEventFilterId] = useState('all');
  const [sideFilter, setSideFilter] = useState<'all' | GuestSide>('all');

  // In-window Invitation Preview State (preserves Studio state & warm RAM video cache)
  const [previewSlug, setPreviewSlug] = useState<string | null>(null);
  const savedScrollYRef = useRef<number>(0);

  // Edit Dialog, Check RSVP Modal, Delete Confirmation & Toast
  const [editTarget, setEditTarget] = useState<InvitationRecord | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [checkRsvpOpen, setCheckRsvpOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<InvitationRecord | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [runtimeError, setRuntimeError] = useState<Error | null>(null);

  const handleOpenPreview = useCallback((slug: string) => {
    if (typeof window !== 'undefined') {
      savedScrollYRef.current = window.scrollY;
    }
    setPreviewSlug(slug);
  }, []);

  const handleClosePreview = useCallback(() => {
    setPreviewSlug(null);
    if (typeof window !== 'undefined') {
      const targetY = savedScrollYRef.current;
      window.requestAnimationFrame(() => {
        window.scrollTo({ top: targetY, behavior: 'instant' as ScrollBehavior });
      });
    }
  }, []);

  const showToast = (msg: string) => {
    setToastMessage(msg);
  };

  useEffect(() => {
    if (!toastMessage) return;
    const timer = setTimeout(() => setToastMessage(null), 3200);
    return () => clearTimeout(timer);
  }, [toastMessage]);

  // Live Firestore subscription on mount (no authentication required)
  useEffect(() => {
    const unsubscribe = subscribeInvitations(
      (nextInvites) => {
        setInvitations(nextInvites);
        setLoadingData(false);
      },
      (err) => setRuntimeError(err)
    );
    return unsubscribe;
  }, []);

  // Gently warm all celebration videos into the shared RAM Blob cache while in Studio
  useEffect(() => {
    const timer = window.setTimeout(() => {
      eventVideoCache.preload(
        collectInviteVideoUrls(ALL_WEDDING_EVENT_DETAILS),
        { concurrency: 6 }
      );
    }, 500);
    return () => window.clearTimeout(timer);
  }, []);

  if (runtimeError) {
    throw runtimeError;
  }

  const filteredInvitations = useMemo(
    () =>
      filterAndSortInvitations(
        invitations,
        searchQuery,
        eventFilterId,
        sideFilter
      ),
    [invitations, searchQuery, eventFilterId, sideFilter]
  );

  // Only show the Invitation Ready card right after an invitation is newly generated
  const featuredInvitation = useMemo(() => {
    if (!newlyGeneratedInvitation) return null;
    return (
      invitations.find((i) => i.slug === newlyGeneratedInvitation.slug) ??
      newlyGeneratedInvitation
    );
  }, [invitations, newlyGeneratedInvitation]);

  const activePreviewInvitation = useMemo(() => {
    if (!previewSlug || previewSlug === 'reference') return null;
    return (
      invitations.find((i) => i.slug === previewSlug) ??
      (newlyGeneratedInvitation?.slug === previewSlug
        ? newlyGeneratedInvitation
        : null)
    );
  }, [invitations, newlyGeneratedInvitation, previewSlug]);

  // Form Handlers
  const handleGuestNameChange = (index: number, value: string) => {
    setGuestNames((prev) => prev.map((n, i) => (i === index ? value : n)));
    if (validationErrors.length > 0) setValidationErrors([]);
  };

  const handleAddGuestName = () => {
    setGuestNames((prev) => (prev.length < 20 ? [...prev, ''] : prev));
  };

  const handleRemoveGuestName = (index: number) => {
    setGuestNames((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== index) : prev));
  };

  const handleToggleEvent = (eventId: string) => {
    setSelectedEventIds((prev) =>
      prev.includes(eventId) ? prev.filter((id) => id !== eventId) : [...prev, eventId]
    );
    if (validationErrors.length > 0) setValidationErrors([]);
  };

  const handleToggleSelectAll = () => {
    const allSelected = WEDDING_EVENTS.every((ev) => selectedEventIds.includes(ev.id));
    setSelectedEventIds(allSelected ? [] : WEDDING_EVENTS.map((ev) => ev.id));
    if (validationErrors.length > 0) setValidationErrors([]);
  };

  useEffect(() => {
    const bounds = resolveStudioEventHeadcountBounds({
      isGeneric,
      guestNames,
      withFamily,
    });
    const configurableIds = getConfigurableSelectedEventIds(selectedEventIds);
    const activeSet = new Set(configurableIds);
    for (const key of Object.keys(touchedHeadcountEventsRef.current)) {
      if (!activeSet.has(key)) {
        delete touchedHeadcountEventsRef.current[key];
      }
    }
    if (configurableIds.length === 0) return;

    if (!bounds.enabled) {
      touchedHeadcountEventsRef.current = {};
    }

    setEventHeadcounts((prev) => {
      let changed = false;
      const next = { ...prev };
      for (const eventId of configurableIds) {
        const isTouched =
          bounds.enabled && Boolean(touchedHeadcountEventsRef.current[eventId]);
        const currentRaw = prev[eventId];
        if (!isTouched || currentRaw === undefined) {
          const target = String(bounds.defaultValue);
          if (currentRaw !== target) {
            next[eventId] = target;
            changed = true;
          }
        }
      }
      return changed ? next : prev;
    });
  }, [isGeneric, guestNames, withFamily, selectedEventIds]);

  const handleEventHeadcountChange = (eventId: string, nextValue: string) => {
    touchedHeadcountEventsRef.current[eventId] = true;
    setEventHeadcounts((prev) => ({ ...prev, [eventId]: nextValue }));
    if (validationErrors.length > 0) setValidationErrors([]);
  };

  const handleStepEventHeadcount = (eventId: string, delta: number) => {
    const bounds = resolveStudioEventHeadcountBounds({
      isGeneric,
      guestNames,
      withFamily,
    });
    if (!bounds.enabled) return;
    touchedHeadcountEventsRef.current[eventId] = true;
    setEventHeadcounts((prev) => {
      const current = parseHeadcountInteger(prev[eventId]) ?? bounds.defaultValue;
      const next = clampStudioEventHeadcount(
        current + delta,
        bounds,
        bounds.defaultValue
      );
      return { ...prev, [eventId]: String(next) };
    });
    if (validationErrors.length > 0) setValidationErrors([]);
  };

  const handleBlurEventHeadcount = (eventId: string) => {
    const bounds = resolveStudioEventHeadcountBounds({
      isGeneric,
      guestNames,
      withFamily,
    });
    if (!bounds.enabled) return;
    setEventHeadcounts((prev) => {
      const clamped = clampStudioEventHeadcount(
        prev[eventId],
        bounds,
        bounds.defaultValue
      );
      return { ...prev, [eventId]: String(clamped) };
    });
  };

  const resetForm = () => {
    setIsGeneric(false);
    setGenericNickname('');
    setGenericDisplayName('');
    setGuestNames(['']);
    setWithFamily(false);
    setSelectedEventIds([]);
    setEventHeadcounts({});
    touchedHeadcountEventsRef.current = {};
    setValidationErrors([]);
  };

  const handleGenericChange = (checked: boolean) => {
    touchedHeadcountEventsRef.current = {};
    setIsGeneric(checked);
    setWithFamily(checked);
    setValidationErrors([]);
  };

  const handleGenericNicknameChange = (value: string) => {
    setGenericNickname(value);
    if (validationErrors.length > 0) setValidationErrors([]);
  };

  const handleGenericDisplayNameChange = (value: string) => {
    setGenericDisplayName(value);
    if (validationErrors.length > 0) setValidationErrors([]);
  };

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (isGeneric) {
      const validation = validateGenericInvitationDraft(
        side,
        genericNickname,
        selectedEventIds,
        eventHeadcounts,
        genericDisplayName,
        withFamily
      );
      if (!validation.valid) {
        setValidationErrors(validation.errors);
        return;
      }
      setValidationErrors([]);
      setIsSubmitting(true);
      try {
        const validEventIds = selectedEventIds.filter((id) =>
          WEDDING_EVENTS.some((ev) => ev.id === id)
        );
        const created = await createGenericInvitation(
          side,
          genericNickname,
          validEventIds,
          invitations.map((i) => i.slug),
          eventHeadcounts,
          genericDisplayName,
          withFamily
        );
        setNewlyGeneratedInvitation(created);
        showToast(
          `Generic invitation generated (${formatGenericNicknameDisplay(created)})`
        );
        resetForm();
      } catch (err) {
        setValidationErrors([
          formatFirestoreUserMessage(err, 'Unable to generate generic invitation.'),
        ]);
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    const validation = validateInvitationDraft(
      side,
      guestNames,
      withFamily,
      selectedEventIds,
      eventHeadcounts
    );
    if (!validation.valid) {
      setValidationErrors(validation.errors);
      return;
    }

    setValidationErrors([]);
    setIsSubmitting(true);
    try {
      const cleanNames = normalizeGuestNames(guestNames);
      const displayGuestName = formatGuestDisplayName(cleanNames, withFamily);
      const validEventIds = selectedEventIds.filter((id) =>
        WEDDING_EVENTS.some((ev) => ev.id === id)
      );

      const created = await createInvitation(
        side,
        cleanNames,
        withFamily,
        validEventIds,
        invitations.map((i) => i.slug),
        eventHeadcounts
      );
      setNewlyGeneratedInvitation(created);
      showToast(`Invitation generated for ${displayGuestName}`);
      resetForm();
    } catch (err) {
      setValidationErrors([
        formatFirestoreUserMessage(err, 'Unable to save invitation.'),
      ]);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleStartEdit = (inv: InvitationRecord) => {
    setEditTarget(inv);
  };

  const handleSaveEdit = async (
    slug: string,
    nextSide: GuestSide,
    cleanNames: string[],
    nextWithFamily: boolean,
    validEventIds: string[],
    nextGenericNickname?: string,
    nextEventHeadcounts?: Record<string, string>,
    nextGenericDisplayName?: string
  ) => {
    setSavingEdit(true);
    try {
      if (editTarget?.isGeneric && nextGenericNickname !== undefined) {
        await updateGenericInvitation(
          slug,
          nextSide,
          nextGenericNickname,
          validEventIds,
          nextEventHeadcounts,
          nextGenericDisplayName ?? '',
          nextWithFamily
        );
        const label = formatGenericNicknameDisplay(nextGenericNickname);
        setEditTarget(null);
        showToast(`Updated generic invitation (${label}) — URL unchanged`);
      } else {
        await updateInvitation(
          slug,
          nextSide,
          cleanNames,
          nextWithFamily,
          validEventIds,
          nextEventHeadcounts
        );
        const displayGuestName = formatGuestDisplayName(cleanNames, nextWithFamily);
        setEditTarget(null);
        showToast(`Updated invitation for ${displayGuestName} (URL unchanged)`);
      }
    } finally {
      setSavingEdit(false);
    }
  };

  const handleUpdatePersonalRsvp = async (
    slug: string,
    entry: EventRsvpEntry | null
  ) => {
    await submitInvitationRsvp(slug, entry);
    showToast(entry ? 'Mehendi / Cocktail RSVP updated' : 'RSVP cleared');
  };

  const handleUpdateGenericRsvps = async (
    slug: string,
    nextEntries: GenericMehendiRsvpEntry[],
    toastMsg = 'Mehendi / Cocktail RSVP updated',
    hasLegacyGenericRsvps = false
  ) => {
    await updateGenericInvitationRsvps(slug, nextEntries, hasLegacyGenericRsvps);
    showToast(toastMsg);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const slugToRemove = deleteTarget.slug;
      const guestLabel = deleteTarget.isGeneric
        ? formatGenericNicknameDisplay(deleteTarget)
        : deleteTarget.displayGuestName;
      await deleteInvitation(slugToRemove);
      if (editTarget?.slug === slugToRemove) {
        setEditTarget(null);
      }
      if (newlyGeneratedInvitation?.slug === slugToRemove) {
        setNewlyGeneratedInvitation(null);
      }
      setDeleteTarget(null);
      showToast(`Deleted invitation for ${guestLabel}`);
    } finally {
      setDeleting(false);
    }
  };

  if (previewSlug) {
    return (
      <GuestInviteView
        key={previewSlug}
        slug={previewSlug}
        searchOverride=""
        previewInvitation={activePreviewInvitation}
        onBackToStudio={handleClosePreview}
      />
    );
  }

  return (
    <div
      data-testid="studio-dashboard"
      className="relative min-h-screen bg-[#FDF3D0] text-[#231618] flex flex-col overflow-x-clip"
    >
      {/* Live Animated Pastel-Yellow Ambient Background */}
      <StudioFloatingSparkles />

      {/* Royal Bengali Maroon Header Banner with Live Rotating Chakras & Subtle Gold Shimmer */}
      <header className="relative z-10 overflow-hidden bg-[#4D0A14] text-[#FAF5EC] border-b border-[#DFBE7B]/30">
        <AlpanaMandala className="pointer-events-none absolute -left-24 -bottom-24 w-72 h-72 text-[#DFBE7B]/20 animate-chakra-cw" />
        <AlpanaMandala className="pointer-events-none absolute -right-16 -top-24 w-80 h-80 text-[#DFBE7B]/22 animate-chakra-ccw" />
        <AlpanaMandala className="pointer-events-none absolute right-56 -bottom-32 w-48 h-48 text-[#DFBE7B]/10 animate-chakra-slow" />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] overflow-hidden"
        >
          <div className="h-full w-1/2 bg-gradient-to-r from-transparent via-[#EAD29F]/80 to-transparent animate-gold-shimmer" />
        </div>

        <div className="relative z-10 max-w-6xl mx-auto px-5 sm:px-8 py-9 sm:py-11 flex flex-col sm:flex-row sm:items-end justify-between gap-6">
          <div className="max-w-xl">
            <div className="flex flex-wrap items-center gap-2.5 mb-2">
              <p className="text-[11px] font-medium tracking-[0.26em] uppercase text-[#DFBE7B]">
                Medha &amp; Saptarshi
              </p>
              <span className="text-[11px] font-mono px-2 py-0.5 rounded-md border border-[#DFBE7B]/35 bg-[#3A070E]/70 text-[#EAD29F]/90 select-all">
                {STUDIO_DISPLAY_PATH}
              </span>
            </div>
            <h1 className="font-editorial text-4xl sm:text-[52px] leading-[1.06] font-medium tracking-tight text-[#FAF5EC]">
              Invitation{' '}
              <span className="italic font-normal text-[#DFBE7B]">Studio</span>
            </h1>
            <p className="mt-3 text-sm sm:text-[15px] text-[#EAD29F]/85 leading-relaxed">
              Create personalized or reusable generic invitations for Medha &amp; Saptarshi’s wedding.
              Every page shares the same heirloom design — only the guest names and chosen celebrations change.
            </p>
          </div>

          <div className="shrink-0 flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => handleOpenPreview('reference')}
              data-testid="preview-full-invite-button"
              className="inline-flex items-center gap-2 rounded-xl border border-[#DFBE7B]/50 bg-[#3A070E]/60 px-4 py-2.5 text-sm font-medium text-[#FAF5EC] hover:bg-[#63111D] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Eye className="w-4 h-4 text-[#DFBE7B]" aria-hidden="true" />
              Preview Full Invite
            </button>
            <button
              type="button"
              onClick={() => setCheckRsvpOpen(true)}
              data-testid="open-check-rsvp-button"
              className="inline-flex items-center gap-2 rounded-xl bg-[#DFBE7B] px-4 py-2.5 text-sm font-semibold text-[#3A070E] hover:bg-[#EAD29F] transition-colors cursor-pointer whitespace-nowrap shadow-sm"
            >
              <ClipboardCheck className="w-4 h-4" aria-hidden="true" />
              Check RSVP
            </button>
          </div>
        </div>
      </header>

      {/* Main Two-Column Studio Workspace */}
      <main className="relative z-10 flex-1 max-w-6xl w-full mx-auto px-5 sm:px-8 py-8 sm:py-10 animate-studio-enter">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
          {/* Left Column: New Invitation Generator Form */}
          <div className="lg:col-span-5 lg:sticky lg:top-6">
            <InvitationForm
              side={side}
              isGeneric={isGeneric}
              genericNickname={genericNickname}
              genericDisplayName={genericDisplayName}
              guestNames={guestNames}
              withFamily={withFamily}
              selectedEventIds={selectedEventIds}
              eventHeadcounts={eventHeadcounts}
              events={WEDDING_EVENTS}
              validationErrors={validationErrors}
              isSubmitting={isSubmitting}
              onSideChange={setSide}
              onGenericChange={handleGenericChange}
              onGenericNicknameChange={handleGenericNicknameChange}
              onGenericDisplayNameChange={handleGenericDisplayNameChange}
              onGuestNameChange={handleGuestNameChange}
              onAddGuestName={handleAddGuestName}
              onRemoveGuestName={handleRemoveGuestName}
              onWithFamilyChange={setWithFamily}
              onToggleEvent={handleToggleEvent}
              onToggleSelectAll={handleToggleSelectAll}
              onEventHeadcountChange={handleEventHeadcountChange}
              onStepEventHeadcount={handleStepEventHeadcount}
              onBlurEventHeadcount={handleBlurEventHeadcount}
              onSubmit={handleFormSubmit}
            />
          </div>

          {/* Right Column: Newly Generated Invitation Ready Card + Generated Invitations History */}
          <div className="lg:col-span-7 space-y-6">
            {featuredInvitation && (
              <FeaturedReadyCard
                invitation={featuredInvitation}
                events={WEDDING_EVENTS}
                onPreview={(inv) => handleOpenPreview(inv.slug)}
                onNotify={showToast}
              />
            )}

            <InvitationListPanel
              invitations={filteredInvitations}
              totalCount={invitations.length}
              events={WEDDING_EVENTS}
              searchQuery={searchQuery}
              eventFilterId={eventFilterId}
              sideFilter={sideFilter}
              selectedSlug={featuredInvitation?.slug ?? null}
              editingSlug={editTarget?.slug ?? null}
              loading={loadingData}
              onSearchChange={setSearchQuery}
              onEventFilterChange={setEventFilterId}
              onSideFilterChange={setSideFilter}
              onPreview={(inv) => handleOpenPreview(inv.slug)}
              onEdit={handleStartEdit}
              onRequestDelete={(inv) => setDeleteTarget(inv)}
              onNotify={showToast}
            />
          </div>
        </div>
      </main>

      {/* Edit Invitation Dialog */}
      <EditInvitationModal
        invitation={editTarget}
        events={WEDDING_EVENTS}
        saving={savingEdit}
        onDiscard={() => setEditTarget(null)}
        onSave={handleSaveEdit}
      />

      {/* Check RSVP Overview Modal (Mehendi / Cocktail Only, including expanded Generic RSVPs) */}
      <CheckRsvpModal
        isOpen={checkRsvpOpen}
        invitations={invitations}
        onClose={() => setCheckRsvpOpen(false)}
        onUpdatePersonalRsvp={handleUpdatePersonalRsvp}
        onUpdateGenericRsvps={handleUpdateGenericRsvps}
      />

      {/* Delete Confirmation Modal */}
      <ConfirmDeleteModal
        invitation={deleteTarget}
        deleting={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />

      {/* Quiet Feedback Toast */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 inline-flex items-center gap-2 rounded-xl bg-[#3A070E] text-[#FAF5EC] border border-[#DFBE7B]/40 px-4 py-3 text-xs font-medium shadow-lg"
        >
          <CheckCircle2 className="w-4 h-4 text-[#DFBE7B] shrink-0" aria-hidden="true" />
          <span>{toastMessage}</span>
        </div>
      )}
    </div>
  );
}



function readCurrentLocation(): { pathname: string; search: string } {
  if (typeof window === 'undefined') return { pathname: '/', search: '' };
  return {
    pathname: window.location.pathname,
    search: window.location.search,
  };
}

export default function App() {
  const [route, setRoute] = useState(readCurrentLocation);

  useEffect(() => {
    const syncStudioCanonicalUrl = () => {
      const targetUrl = getCanonicalStudioTargetUrl(
        window.location.pathname,
        window.location.hash,
        window.location.search
      );
      if (targetUrl) {
        try {
          window.history.replaceState({ studio: true }, '', targetUrl);
        } catch {
          // Ignore history API restrictions in sandboxed iframes
        }
        setRoute({ pathname: STUDIO_PATH, search: window.location.search });
        return true;
      }
      return false;
    };

    const handlePopState = () => {
      if (!syncStudioCanonicalUrl()) {
        setRoute(readCurrentLocation());
      }
    };

    const handleHashChange = () => {
      syncStudioCanonicalUrl();
    };

    window.addEventListener('popstate', handlePopState);
    window.addEventListener('hashchange', handleHashChange);
    return () => {
      window.removeEventListener('popstate', handlePopState);
      window.removeEventListener('hashchange', handleHashChange);
    };
  }, []);

  const resolvedRoute = useMemo(
    () => resolveAppRoute(route.pathname, route.search),
    [route.pathname, route.search]
  );

  // Normalize ONLY `/studio/` or `/studio#hash` -> `/studio`; never redirect `/` or unknown paths to `/studio`
  useEffect(() => {
    if (resolvedRoute.kind === 'studio' && typeof window !== 'undefined') {
      const targetUrl = getCanonicalStudioTargetUrl(
        window.location.pathname,
        window.location.hash,
        window.location.search
      );
      if (targetUrl) {
        try {
          window.history.replaceState({ studio: true }, '', targetUrl);
        } catch {
          // Ignore history API restrictions in sandboxed iframes
        }
        setRoute((prev) =>
          prev.pathname === STUDIO_PATH && prev.search === window.location.search
            ? prev
            : { pathname: STUDIO_PATH, search: window.location.search }
        );
      }
    }
  }, [resolvedRoute.kind]);

  return (
    <ErrorBoundary>
      {resolvedRoute.kind === 'studio' ? (
        <StudioDashboard />
      ) : resolvedRoute.kind === 'invite' ? (
        <GuestInviteView
          key={resolvedRoute.slug}
          slug={resolvedRoute.slug}
          searchOverride={route.search}
        />
      ) : (
        <InvalidInviteScreen reason={resolvedRoute.reason} />
      )}
    </ErrorBoundary>
  );
}
