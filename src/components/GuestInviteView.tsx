import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ClipboardCheck,
  Info,
  MapPinOff,
  Navigation,
  Phone,
} from 'lucide-react';
import { FAMILY_CONTACTS, type FamilyKey } from '../data/familyContacts';
import {
  INVITATION_PAGE_TITLE,
  InvalidInviteScreen,
} from './InvalidInviteScreen';
import {
  ALL_WEDDING_EVENT_DETAILS,
  resolveEventDetails,
} from '../data/weddingEventDetails';
import { formatFirestoreUserMessage } from '../firebase';
import {
  fetchPublicInvitationWithEvents,
  submitGenericInvitationRsvp,
  submitInvitationRsvp,
} from '../services/studioStore';
import type {
  EventRsvpEntry,
  InvitationRecord,
  InviteSideMode,
} from '../types';
import {
  generateGenericRsvpId,
  isMehendiCocktailEvent,
  MEHENDI_EVENT_ID,
  normalizeGuestNames,
  parseGenericInviteParams,
} from '../utils/invitationLogic';
import {
  collectInviteVideoUrls,
  eventVideoCache,
} from '../utils/eventVideoCache';
import {
  computeCountdownParts,
  detectBrowserMobileDevice,
  getEventDirectionsState,
  getEventSideHeaderLabel,
  pickNextCountdownEvent,
  resolveDeviceDirectionsUrl,
  resolveInviteSideMode,
} from '../utils/invitePresentation';
import {
  buildCinemaScenes,
  buildInviteCascadeSections,
  computeCelebrationsChromeState,
  computeDirectScenePairTransition,
  computeMobileRopeBottomOffsetPx,
  computeParallaxOffsetPx,
  createInitialWheelGestureState,
  evaluateTouchNavigation,
  evaluateWheelNavigation,
  getAdjacentSceneIndex,
  getEffectiveSceneScrollBoundary,
  getSceneScrollBoundary,
  getScrollRopeAnimationState,
  getScrollRopeVisibility,
  SCROLL_ROPE_CLICK_DURATION_MS,
  type WheelGestureState,
} from '../utils/cascadeDeck';
import {
  getCurtainLayerState,
  getCurtainSchedule,
  shouldAutostartInvite,
  shouldOpenCurtainOnKeyDown,
  shouldOpenCurtainOnTouchMove,
  shouldOpenCurtainOnWheel,
  type CurtainPhase,
} from '../utils/curtainTimeline';
import { AlpanaDivider, AlpanaMandala } from './AlpanaOrnaments';
import { CurtainOpeningStage } from './CurtainOpeningStage';
import { EventKnowMoreModal } from './EventKnowMoreModal';
import { EventVerticalMediaFrame } from './EventVerticalMediaFrame';
import { FamilyContactModal } from './FamilyContactModal';
import {
  FloatingMusicPlayer,
  type FloatingMusicPlayerHandle,
} from './FloatingMusicPlayer';
import {
  CornerBracket,
  CoupleSideFigure,
  DEFAULT_BRIDE_FIGURE_SRC,
  DEFAULT_GROOM_FIGURE_SRC,
  ensureSealLogoDecoded,
  FAMILY_PORTRAIT_SRC,
  FallingPetals,
  FamilyPortraitFigure,
  HeroWelcomeFigure,
  LotusEmblem,
  PIHU_WELCOME_FIGURE_SRC,
  RIYAN_WELCOME_FIGURE_SRC,
  SacredYagyaBonfire,
} from './InviteIllustrations';
import { preloadInviteImages } from '../utils/inviteImagePreloader';
import { STORY_CAROUSEL_SLIDES } from '../utils/storyCarousel';
import { MehendiRsvpModal } from './MehendiRsvpModal';
import { RevealFromSide } from './ScrollReveal';
import { StoryYearCarousel } from './StoryYearCarousel';
import { StudioFloatingSparkles } from './StudioFloatingSparkles';

const GROOM_PARENTAGE = (
  <>
    Son of <strong className="font-bold text-[#4D0A14]">Mrs. Piyali Kundu</strong> and{' '}
    <strong className="font-bold text-[#4D0A14]">Mr. Susanta Kundu</strong>
  </>
);
const BRIDE_PARENTAGE = (
  <>
    Daughter of <strong className="font-bold text-[#4D0A14]">Mrs. Sudipta Bhattacharya</strong> and{' '}
    <strong className="font-bold text-[#4D0A14]">Mr. Utpal Bhattacharya</strong>
  </>
);

interface GuestInviteViewProps {
  slug: string;
  searchOverride?: string;
  /** Optional already-loaded Studio record so in-window previews open instantaneously. */
  previewInvitation?: InvitationRecord | null;
  /** Provided ONLY when previewing inside Studio — never rendered on guest invite links. */
  onBackToStudio?: () => void;
}

/**
 * Full luxury wedding invitation experience:
 * 1. Interactive royal maroon velvet curtains with crimson wax seal ("TAP THE SEAL TO OPEN")
 * 2. Royal maroon hero with rotating gold Alpana mandala, couple lockup & 11 · 02 · 2027
 * 3. "Us Through The Years" horizontal 2019–2026 image carousel with year header flanked by Groom & Bride figures
 * 4. Editorial celebration showcase ("The Celebrations") with dedicated Mehendi/Cocktail RSVP modal
 * 5. Live Royal Maroon Countdown banner with invited-event selector
 * 6. Heartfelt closing blessing & family portrait + always-floating top-right Gramophone music toggle
 */
export const GuestInviteView: React.FC<GuestInviteViewProps> = ({
  slug,
  searchOverride,
  previewInvitation,
  onBackToStudio,
}) => {
  const previewInvitationRef = useRef<InvitationRecord | null>(
    previewInvitation ?? null
  );
  previewInvitationRef.current = previewInvitation ?? null;

  const normalizedSlug = slug.toLowerCase();
  const isLegacyGenericRoute = normalizedSlug === 'generic';
  const isReferencePreview =
    normalizedSlug === 'reference' || normalizedSlug === 'preview-all';

  const resolvedSearch =
    searchOverride !== undefined
      ? searchOverride
      : typeof window !== 'undefined'
        ? window.location.search
        : '';

  const [status, setStatus] = useState<'loading' | 'ready' | 'not-found' | 'error'>(
    'loading'
  );
  const [invitation, setInvitation] = useState<InvitationRecord | null>(null);
  const [invitedEventIds, setInvitedEventIds] = useState<string[]>([]);
  const [activeSide, setActiveSide] = useState<InviteSideMode>(() =>
    resolveInviteSideMode({
      search: resolvedSearch,
      preferGenericWhenNoParam: true,
    })
  );
  const eventDetails = useMemo(
    () => resolveEventDetails(invitedEventIds, activeSide),
    [invitedEventIds, activeSide]
  );

  // Proactively preload & decode all invitation images FIRST (so hero figures,
  // couple portraits, family portrait, and carousel photos paint instantly),
  // then warm celebration videos into the shared RAM Blob cache once priority
  // images have settled (or safety timeout elapses).
  const imagePreloadPromiseRef = useRef<Promise<void> | null>(null);
  if (imagePreloadPromiseRef.current === null && typeof window !== 'undefined') {
    const carouselUrls = STORY_CAROUSEL_SLIDES.map((slide) => slide.imageSrc);
    imagePreloadPromiseRef.current = preloadInviteImages(
      [
        RIYAN_WELCOME_FIGURE_SRC,
        PIHU_WELCOME_FIGURE_SRC,
        DEFAULT_GROOM_FIGURE_SRC,
        DEFAULT_BRIDE_FIGURE_SRC,
        FAMILY_PORTRAIT_SRC,
        carouselUrls[0],
      ],
      carouselUrls.slice(1),
      { maxWaitMs: 2000 }
    );
  }

  useEffect(() => {
    if (eventDetails.length === 0) return;
    let cancelled = false;
    const allUrls = collectInviteVideoUrls(eventDetails);
    const gate = imagePreloadPromiseRef.current ?? Promise.resolve();
    void gate.then(() => {
      if (cancelled) return;
      eventVideoCache.preload(allUrls, { concurrency: 2 });
    });
    return () => {
      cancelled = true;
    };
  }, [eventDetails]);
  const [isMobileDevice, setIsMobileDevice] = useState<boolean>(() =>
    detectBrowserMobileDevice()
  );
  const [isCompactViewport, setIsCompactViewport] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );
  const [closingFooterHeight, setClosingFooterHeight] = useState<number>(60);
  const closingFooterRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const syncDevice = () => {
      setIsMobileDevice(detectBrowserMobileDevice());
      setIsCompactViewport(window.innerWidth < 768);
    };
    syncDevice();
    window.addEventListener('resize', syncDevice);
    const mq = window.matchMedia?.('(pointer: coarse)');
    mq?.addEventListener?.('change', syncDevice);
    return () => {
      window.removeEventListener('resize', syncDevice);
      mq?.removeEventListener?.('change', syncDevice);
    };
  }, []);

  useEffect(() => {
    const footerEl = closingFooterRef.current;
    if (!footerEl || typeof window === 'undefined') return;
    const measure = () => {
      const h = Math.ceil(footerEl.getBoundingClientRect().height);
      if (h > 0) setClosingFooterHeight(h);
    };
    measure();
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(measure);
      ro.observe(footerEl);
      return () => ro.disconnect();
    }
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [status, isCompactViewport]);
  const isGeneric = isLegacyGenericRoute || Boolean(invitation?.isGeneric);

  // Opening royal maroon velvet curtains state
  const autostart = shouldAutostartInvite(resolvedSearch);
  const [curtainPhase, setCurtainPhase] = useState<CurtainPhase>(
    autostart ? 'opened' : 'closed'
  );
  const curtainTimersRef = useRef<number[]>([]);
  const curtainPhaseRef = useRef<CurtainPhase>(curtainPhase);
  curtainPhaseRef.current = curtainPhase;
  const musicPlayerRef = useRef<FloatingMusicPlayerHandle | null>(null);
  const curtainLayers = getCurtainLayerState(curtainPhase);
  const heroEntered = curtainLayers.heroRevealed;
  const sealRemoved = !curtainLayers.overlayMounted;

  // Live countdown ticker & user-chosen invited event
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [selectedCountdownEventId, setSelectedCountdownEventId] = useState<
    string | null
  >(null);

  // Mehendi/Cocktail RSVP dialog, Event Details dialog, & Family Contact modal state
  const [rsvpDialogOpen, setRsvpDialogOpen] = useState(false);
  const [knowMoreEventId, setKnowMoreEventId] = useState<string | null>(null);
  const [activeContactFamily, setActiveContactFamily] =
    useState<FamilyKey | null>(null);
  const knowMoreEvent = useMemo(
    () => eventDetails.find((ev) => ev.id === knowMoreEventId) ?? null,
    [eventDetails, knowMoreEventId]
  );
  const [rsvpErrors, setRsvpErrors] = useState<string[]>([]);
  const [submittingRsvp, setSubmittingRsvp] = useState(false);
  const [rsvpSavedMessage, setRsvpSavedMessage] = useState<string | null>(null);

  // Active fixed-viewport cinema scene index + direct DOM refs for 60fps pure crossfade & per-scene page scroll
  const [activeSceneIndex, setActiveSceneIndex] = useState(0);
  const [displayedCelebrationIndex, setDisplayedCelebrationIndex] = useState(0);
  const stageContainerRef = useRef<HTMLDivElement | null>(null);
  const sheetRefs = useRef<Record<string, HTMLElement | null>>({});
  const scrollerRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const stageRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const celebrationsChromeRef = useRef<HTMLDivElement | null>(null);
  const celebrationsNumberlineRef = useRef<HTMLDivElement | null>(null);
  const activeSceneIndexRef = useRef(0);
  const wheelGestureStateRef = useRef<WheelGestureState>(
    createInitialWheelGestureState()
  );
  const touchLockUntilRef = useRef(0);
  const transitionFnRef = useRef<(targetIndex: number, immediate?: boolean) => void>(
    () => {}
  );
  // Per-rope click-pull token (0 = continuous 70% idle pull; >0 = full 100% click pull without idle interference)
  const [ropeClickPull, setRopeClickPull] = useState<{ up: number; down: number }>({
    up: 0,
    down: 0,
  });
  const ropePullTimersRef = useRef<{ up: number | null; down: number | null }>({
    up: null,
    down: null,
  });

  useEffect(() => {
    const timers = ropePullTimersRef.current;
    return () => {
      if (timers.up !== null) window.clearTimeout(timers.up);
      if (timers.down !== null) window.clearTimeout(timers.down);
    };
  }, []);

  useEffect(() => {
    setNowMs(Date.now());
    const interval = window.setInterval(() => {
      if (activeSceneIndexRef.current >= Math.max(0, eventDetails.length + 2)) {
        setNowMs(Date.now());
      }
    }, 1000);
    return () => window.clearInterval(interval);
  }, [eventDetails.length]);

  useEffect(() => {
    if (activeSceneIndex >= Math.max(0, eventDetails.length + 2)) {
      setNowMs(Date.now());
    }
  }, [activeSceneIndex, eventDetails.length]);



  // Lock outer document scroll while the full-viewport invitation stage is active
  // so scroll intensity never causes runaway document momentum or skips views
  useEffect(() => {
    if (status !== 'ready') return;
    const prevBodyOverflow = document.body.style.overflow;
    const prevBodyOverscroll = document.body.style.overscrollBehavior;
    const prevHtmlOverscroll = document.documentElement.style.overscrollBehavior;
    document.body.style.overflow = 'hidden';
    document.body.style.overscrollBehavior = 'none';
    document.documentElement.style.overscrollBehavior = 'none';
    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.body.style.overscrollBehavior = prevBodyOverscroll;
      document.documentElement.style.overscrollBehavior = prevHtmlOverscroll;
    };
  }, [status]);

  useEffect(() => {
    let active = true;
    setActiveSceneIndex(0);
    setDisplayedCelebrationIndex(0);
    activeSceneIndexRef.current = 0;
    wheelGestureStateRef.current = createInitialWheelGestureState();
    touchLockUntilRef.current = 0;
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    }
    curtainTimersRef.current.forEach((id) => window.clearTimeout(id));
    curtainTimersRef.current = [];
    setCurtainPhase(autostart ? 'opened' : 'closed');
    setSelectedCountdownEventId(null);
    setRsvpDialogOpen(false);
    setKnowMoreEventId(null);
    setActiveContactFamily(null);
    setRsvpErrors([]);
    setRsvpSavedMessage(null);

    const markReadyAfterSealLogo = () => {
      if (autostart) {
        if (active) setStatus('ready');
        return;
      }
      void ensureSealLogoDecoded().then(() => {
        if (active) setStatus('ready');
      });
    };

    if (isReferencePreview) {
      const resolvedMode = resolveInviteSideMode({
        search: resolvedSearch,
        preferGenericWhenNoParam: true,
      });
      const allIds = ALL_WEDDING_EVENT_DETAILS.map((ev) => ev.id);
      setActiveSide(resolvedMode);
      setInvitation({
        slug: 'reference',
        side: resolvedMode === 'groom' ? 'groom' : 'bride',
        guestNames: ['Our Dear Guest'],
        withFamily: true,
        displayGuestName: 'Our Dear Guest & Family',
        eventIds: allIds,
        rsvp: null,
        createdBy: 'studio-host',
        createdAtMs: Date.now(),
        updatedAtMs: Date.now(),
      });
      setInvitedEventIds(allIds);
      document.title = INVITATION_PAGE_TITLE;
      markReadyAfterSealLogo();
      return () => {
        active = false;
      };
    }

    if (isLegacyGenericRoute) {
      const { eventIds } = parseGenericInviteParams(resolvedSearch);
      const effectiveMode = resolveInviteSideMode({
        search: resolvedSearch,
        preferGenericWhenNoParam: true,
      });
      const effectiveEventIds =
        eventIds.length > 0
          ? eventIds
          : ALL_WEDDING_EVENT_DETAILS.map((ev) => ev.id);
      const resolved = resolveEventDetails(effectiveEventIds, effectiveMode);
      if (resolved.length === 0) {
        setStatus('not-found');
        return () => {
          active = false;
        };
      }
      setActiveSide(effectiveMode);
      setInvitation({
        slug: 'generic',
        isGeneric: true,
        side: effectiveMode === 'groom' ? 'groom' : 'bride',
        guestNames: [],
        withFamily: false,
        displayGuestName: '',
        eventIds: effectiveEventIds,
        rsvp: null,
        createdBy: 'studio-host',
        createdAtMs: Date.now(),
        updatedAtMs: Date.now(),
      });
      setInvitedEventIds(effectiveEventIds);
      document.title = INVITATION_PAGE_TITLE;
      markReadyAfterSealLogo();
      return () => {
        active = false;
      };
    }

    const initialStudioInvitation = previewInvitationRef.current;
    if (
      initialStudioInvitation &&
      initialStudioInvitation.slug.toLowerCase() === normalizedSlug
    ) {
      const effectiveMode = resolveInviteSideMode({
        search: resolvedSearch,
        invitationSide: initialStudioInvitation.side,
      });
      setActiveSide(effectiveMode);
      setInvitation(initialStudioInvitation);
      setInvitedEventIds(initialStudioInvitation.eventIds);
      document.title = INVITATION_PAGE_TITLE;
      markReadyAfterSealLogo();
      return () => {
        active = false;
      };
    }

    setStatus('loading');
    Promise.all([
      fetchPublicInvitationWithEvents(slug),
      autostart ? Promise.resolve() : ensureSealLogoDecoded(),
    ])
      .then(([result]) => {
        if (!active) return;
        if (!result) {
          setStatus('not-found');
          return;
        }
        const effectiveMode = resolveInviteSideMode({
          search: resolvedSearch,
          invitationSide: result.invitation.side,
        });
        setActiveSide(effectiveMode);
        setInvitation(result.invitation);
        setInvitedEventIds(result.invitation.eventIds);
        document.title = INVITATION_PAGE_TITLE;
        setStatus('ready');
      })
      .catch(() => {
        if (active) setStatus('error');
      });

    return () => {
      active = false;
    };
  }, [slug, normalizedSlug, isLegacyGenericRoute, isReferencePreview, resolvedSearch, autostart]);

  // Keep live Firestore updates from Studio synced while previewing without resetting curtain/scene
  useEffect(() => {
    if (!previewInvitation) return;
    if (previewInvitation.slug.toLowerCase() !== normalizedSlug) return;
    setInvitation(previewInvitation);
    setInvitedEventIds(previewInvitation.eventIds);
    setActiveSide(
      resolveInviteSideMode({
        search: resolvedSearch,
        invitationSide: previewInvitation.side,
      })
    );
  }, [previewInvitation, normalizedSlug, resolvedSearch]);

  useEffect(() => {
    return () => {
      curtainTimersRef.current.forEach((id) => window.clearTimeout(id));
      curtainTimersRef.current = [];
    };
  }, []);

  const handleOpenSeal = useCallback(() => {
    if (curtainPhase !== 'closed') return;
    curtainTimersRef.current.forEach((id) => window.clearTimeout(id));
    curtainTimersRef.current = [];

    // Start wedding music synchronously inside the opening gesture
    void musicPlayerRef.current?.startPlayback();

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);
    const schedule = getCurtainSchedule(prefersReducedMotion);

    // Absorb any momentum tail from a scroll-down gesture that opened the curtain
    // so the guest always lands cleanly on the Welcome/Hero scene.
    const now = performance.now();
    const lockUntil = now + schedule.completeMs + 120;
    wheelGestureStateRef.current = {
      ...wheelGestureStateRef.current,
      lockedUntilMs: lockUntil,
      awaitingGestureEnd: true,
      lastEventMs: now,
      lastDirection: 1,
    };
    touchLockUntilRef.current = lockUntil;

    setCurtainPhase('unsealing');
    curtainTimersRef.current = [
      window.setTimeout(() => setCurtainPhase('parting'), schedule.partMs),
      window.setTimeout(() => setCurtainPhase('revealing'), schedule.revealMs),
      window.setTimeout(() => setCurtainPhase('opened'), schedule.completeMs),
    ];
  }, [curtainPhase]);

  // Allow scrolling down (mouse wheel, trackpad, touch swipe-up, or ArrowDown/PageDown)
  // on the main seal screen to open the royal curtains just like tapping the seal,
  // and absorb trailing scroll momentum while the curtains are parting.
  useEffect(() => {
    if (status !== 'ready' || sealRemoved) return;

    let touchStartX = 0;
    let touchStartY = 0;
    let touchTracking = false;

    const onCurtainWheel = (e: WheelEvent) => {
      const currentPhase = curtainPhaseRef.current;
      e.preventDefault();

      if (currentPhase !== 'closed') {
        wheelGestureStateRef.current = {
          ...wheelGestureStateRef.current,
          awaitingGestureEnd: true,
          lastEventMs: performance.now(),
          lastDirection: 1,
        };
        return;
      }

      const vh = window.innerHeight || 900;
      const normalizedDeltaY =
        e.deltaMode === 1
          ? e.deltaY * 32
          : e.deltaMode === 2
            ? e.deltaY * vh
            : e.deltaY;
      const normalizedDeltaX =
        e.deltaMode === 1
          ? e.deltaX * 32
          : e.deltaMode === 2
            ? e.deltaX * (window.innerWidth || 1440)
            : e.deltaX;

      if (
        shouldOpenCurtainOnWheel({
          deltaY: normalizedDeltaY,
          deltaX: normalizedDeltaX,
          phase: currentPhase,
        })
      ) {
        handleOpenSeal();
      }
    };

    const onCurtainTouchStart = (e: TouchEvent) => {
      if (curtainPhaseRef.current !== 'closed' || e.touches.length !== 1) {
        touchTracking = false;
        return;
      }
      const touch = e.touches[0];
      touchStartX = touch.clientX;
      touchStartY = touch.clientY;
      touchTracking = true;
    };

    const onCurtainTouchMove = (e: TouchEvent) => {
      const currentPhase = curtainPhaseRef.current;
      if (currentPhase !== 'closed') {
        e.preventDefault();
        return;
      }
      if (!touchTracking || e.touches.length !== 1) return;
      const touch = e.touches[0];
      const deltaY = touchStartY - touch.clientY; // positive = finger dragging up (scroll down)
      const deltaX = touchStartX - touch.clientX;
      if (
        shouldOpenCurtainOnTouchMove({
          deltaY,
          deltaX,
          phase: currentPhase,
        })
      ) {
        e.preventDefault();
        touchTracking = false;
        handleOpenSeal();
      }
    };

    const onCurtainTouchEnd = () => {
      touchTracking = false;
    };

    const onCurtainKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLElement &&
        e.target.closest('[data-testid="back-to-studio-button"]')
      ) {
        return;
      }
      if (shouldOpenCurtainOnKeyDown(e.key, curtainPhaseRef.current)) {
        e.preventDefault();
        handleOpenSeal();
      }
    };

    window.addEventListener('wheel', onCurtainWheel, { passive: false });
    window.addEventListener('touchstart', onCurtainTouchStart, { passive: true });
    window.addEventListener('touchmove', onCurtainTouchMove, { passive: false });
    window.addEventListener('touchend', onCurtainTouchEnd, { passive: true });
    window.addEventListener('touchcancel', onCurtainTouchEnd, { passive: true });
    window.addEventListener('keydown', onCurtainKeyDown);

    return () => {
      window.removeEventListener('wheel', onCurtainWheel);
      window.removeEventListener('touchstart', onCurtainTouchStart);
      window.removeEventListener('touchmove', onCurtainTouchMove);
      window.removeEventListener('touchend', onCurtainTouchEnd);
      window.removeEventListener('touchcancel', onCurtainTouchEnd);
      window.removeEventListener('keydown', onCurtainKeyDown);
    };
  }, [status, sealRemoved, handleOpenSeal]);

  const defaultCountdownEvent = useMemo(
    () => pickNextCountdownEvent(eventDetails, nowMs),
    [eventDetails, nowMs]
  );

  const countdownTargetEvent = useMemo(() => {
    if (selectedCountdownEventId) {
      const chosen = eventDetails.find((ev) => ev.id === selectedCountdownEventId);
      if (chosen) return chosen;
    }
    return defaultCountdownEvent;
  }, [eventDetails, selectedCountdownEventId, defaultCountdownEvent]);

  const countdown = useMemo(() => {
    if (!countdownTargetEvent) {
      return { days: 0, hours: 0, minutes: 0, seconds: 0, isPast: false };
    }
    return computeCountdownParts(countdownTargetEvent.startIso, nowMs);
  }, [countdownTargetEvent, nowMs]);

  const hasCountdownScene = Boolean(countdownTargetEvent);

  const cascadeSections = useMemo(
    () => buildInviteCascadeSections(eventDetails.length, hasCountdownScene),
    [eventDetails.length, hasCountdownScene]
  );

  const eventTitlesKey = eventDetails.map((ev) => ev.title).join('\u0000');

  const cinemaScenes = useMemo(
    () =>
      buildCinemaScenes(
        eventTitlesKey ? eventTitlesKey.split('\u0000') : [],
        hasCountdownScene
      ),
    [eventTitlesKey, hasCountdownScene]
  );

  const jumpToSceneIndex = useCallback(
    (sceneIndex: number) => {
      const maxIdx = Math.max(0, cinemaScenes.length - 1);
      const clamped = Math.max(0, Math.min(maxIdx, sceneIndex));
      const now = performance.now();
      wheelGestureStateRef.current = {
        ...wheelGestureStateRef.current,
        lockedUntilMs: now + 440,
        awaitingGestureEnd: false,
      };
      touchLockUntilRef.current = now + 440;
      transitionFnRef.current(clamped, false);
    },
    [cinemaScenes.length]
  );

  const scrollToSection = useCallback(
    (chapterId: string) => {
      const idx = cinemaScenes.findIndex((s) => s.chapterId === chapterId);
      if (idx >= 0) {
        jumpToSceneIndex(idx);
      }
    },
    [cinemaScenes, jumpToSceneIndex]
  );

  const handleScrollRopeClick = useCallback(
    (direction: 'up' | 'down') => {
      const targetIndex = getAdjacentSceneIndex(
        activeSceneIndexRef.current,
        cinemaScenes.length,
        direction
      );
      if (ropePullTimersRef.current[direction] !== null) {
        window.clearTimeout(ropePullTimersRef.current[direction]);
      }
      setRopeClickPull((prev) => ({
        ...prev,
        [direction]: prev[direction] + 1,
      }));
      ropePullTimersRef.current[direction] = window.setTimeout(() => {
        ropePullTimersRef.current[direction] = null;
        setRopeClickPull((prev) => ({
          ...prev,
          [direction]: 0,
        }));
      }, SCROLL_ROPE_CLICK_DURATION_MS);
      jumpToSceneIndex(targetIndex);
    },
    [cinemaScenes.length, jumpToSceneIndex]
  );

  // 60fps Fixed-Viewport Discrete Scene Crossfade + Per-Scene Page-Like Scroll Engine
  useEffect(() => {
    if (status !== 'ready' || cinemaScenes.length === 0) return;

    const totalScenes = cinemaScenes.length;
    const maxIdx = Math.max(0, totalScenes - 1);
    const TRANSITION_DURATION_MS = 440;
    const GESTURE_LOCK_MS = 440;

    let rafId: number | null = null;
    let fromIdx = activeSceneIndexRef.current;
    let toIdx = activeSceneIndexRef.current;
    let animStartMs = 0;
    let isAnimating = false;

    // Pre-index parallax nodes by scene id once per layout for zero per-frame DOM queries
    const parallaxByScene = new Map<
      string,
      Array<{ el: HTMLElement; speed: number; maxShift: number }>
    >();
    const allParallax = Array.from(
      stageContainerRef.current?.querySelectorAll<HTMLElement>('[data-parallax-section]') ??
        []
    );
    for (const el of allParallax) {
      const secId = el.dataset.parallaxSection ?? '';
      if (!secId) continue;
      const list = parallaxByScene.get(secId) ?? [];
      list.push({
        el,
        speed: Number(el.dataset.parallaxSpeed ?? '0'),
        maxShift: Number(el.dataset.parallaxMax ?? '110'),
      });
      parallaxByScene.set(secId, list);
    }

    const applyPairFrame = (fromIndex: number, toIndex: number, t: number) => {
      const vh = window.innerHeight || 900;
      const prefersReducedMotion =
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

      if (progressBarRef.current) {
        const interp = fromIndex + (toIndex - fromIndex) * t;
        const ratio = maxIdx > 0 ? Math.max(0, Math.min(1, interp / maxIdx)) : 1;
        progressBarRef.current.style.transform = `scaleX(${ratio.toFixed(4)})`;
      }

      const fromIsCelebration = cinemaScenes[fromIndex]?.kind === 'celebrations';
      const toIsCelebration = cinemaScenes[toIndex]?.kind === 'celebrations';
      const chromeState = computeCelebrationsChromeState(
        fromIsCelebration,
        toIsCelebration,
        t
      );
      if (celebrationsChromeRef.current) {
        celebrationsChromeRef.current.style.visibility = chromeState.visible
          ? 'visible'
          : 'hidden';
        celebrationsChromeRef.current.style.opacity = String(chromeState.opacity);
      }
      if (celebrationsNumberlineRef.current) {
        celebrationsNumberlineRef.current.style.pointerEvents = chromeState.interactive
          ? 'auto'
          : 'none';
      }

      for (let idx = 0; idx < totalScenes; idx++) {
        const scene = cinemaScenes[idx];
        const state = computeDirectScenePairTransition(
          idx,
          fromIndex,
          toIndex,
          t,
          vh
        );
        const sheet = sheetRefs.current[scene.id];
        const scroller = scrollerRefs.current[scene.id];

        if (sheet) {
          sheet.style.visibility = state.visible ? 'visible' : 'hidden';
          sheet.style.opacity = String(state.sheetOpacity);
          sheet.style.pointerEvents = state.interactive ? 'auto' : 'none';
          sheet.style.zIndex = String(10 + state.zIndexOffset);
        }

        if (scroller) {
          scroller.style.opacity = String(state.contentOpacity);
          scroller.style.transform =
            prefersReducedMotion || state.contentScale === 1
              ? ''
              : `scale(${state.contentScale})`;
        }

        if (state.visible) {
          const layers = parallaxByScene.get(scene.id);
          if (layers) {
            for (const layer of layers) {
              if (prefersReducedMotion) {
                if (layer.el.style.transform) layer.el.style.transform = '';
                continue;
              }
              const shiftY = computeParallaxOffsetPx(
                state.parallaxInputPx,
                vh,
                layer.speed,
                layer.maxShift
              );
              layer.el.style.transform =
                shiftY === 0 ? '' : `translate3d(0, ${shiftY}px, 0)`;
            }
          }
        }
      }
    };

    const resetScrollerToTop = (sceneIndex: number) => {
      const scene = cinemaScenes[sceneIndex];
      if (!scene) return;
      const scroller = scrollerRefs.current[scene.id];
      if (scroller) {
        scroller.scrollTop = 0;
      }
    };

    const startTransition = (targetIndex: number, immediate = false) => {
      const clamped = Math.max(0, Math.min(maxIdx, targetIndex));
      const current = activeSceneIndexRef.current;

      // Always land cleanly at the very top of the destination view
      resetScrollerToTop(clamped);

      const destinationScene = cinemaScenes[clamped];
      if (destinationScene?.kind === 'celebrations') {
        setDisplayedCelebrationIndex(destinationScene.eventIndex ?? 0);
      }

      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
        rafId = null;
      }

      const prefersReducedMotion =
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

      if (immediate || prefersReducedMotion || clamped === current) {
        fromIdx = clamped;
        toIdx = clamped;
        isAnimating = false;
        activeSceneIndexRef.current = clamped;
        setActiveSceneIndex(clamped);
        applyPairFrame(clamped, clamped, 1);
        return;
      }

      fromIdx = current;
      toIdx = clamped;
      animStartMs = performance.now();
      isAnimating = true;
      activeSceneIndexRef.current = clamped;
      setActiveSceneIndex(clamped);
      applyPairFrame(fromIdx, toIdx, 0);

      const step = (now: number) => {
        rafId = null;
        const elapsed = now - animStartMs;
        const t = Math.max(0, Math.min(1, elapsed / TRANSITION_DURATION_MS));
        applyPairFrame(fromIdx, toIdx, t);

        if (t < 1) {
          rafId = window.requestAnimationFrame(step);
        } else {
          isAnimating = false;
          fromIdx = toIdx;
          resetScrollerToTop(toIdx);
        }
      };

      rafId = window.requestAnimationFrame(step);
    };

    transitionFnRef.current = startTransition;

    // Initial paint on current scene
    resetScrollerToTop(activeSceneIndexRef.current);
    applyPairFrame(activeSceneIndexRef.current, activeSceneIndexRef.current, 1);

    const getActiveScroller = (): HTMLDivElement | null => {
      const scene = cinemaScenes[activeSceneIndexRef.current];
      return scene ? scrollerRefs.current[scene.id] ?? null : null;
    };

    const getActiveBoundary = () => {
      const scene = cinemaScenes[activeSceneIndexRef.current];
      const scroller = scene ? scrollerRefs.current[scene.id] ?? null : null;
      if (!scroller) {
        return getSceneScrollBoundary(0, window.innerHeight || 900, window.innerHeight || 900);
      }
      return getEffectiveSceneScrollBoundary(
        scene?.kind,
        window.innerWidth || 1440,
        scroller.scrollTop,
        scroller.clientHeight,
        scroller.scrollHeight
      );
    };

    const isOverlayDialogOpen =
      rsvpDialogOpen || Boolean(knowMoreEvent) || Boolean(activeContactFamily);

    const onWheel = (e: WheelEvent) => {
      if (!sealRemoved || isOverlayDialogOpen) return;

      // Ignore horizontal wheel scrolls (e.g., trackpad horizontal swipe on carousels/tabs)
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;

      const vh = window.innerHeight || 900;
      const normalizedDeltaY =
        e.deltaMode === 1
          ? e.deltaY * 32
          : e.deltaMode === 2
            ? e.deltaY * vh
            : e.deltaY;

      const now = performance.now();
      const boundary = getActiveBoundary();
      const result = evaluateWheelNavigation(wheelGestureStateRef.current, {
        deltaY: normalizedDeltaY,
        nowMs: now,
        currentIndex: activeSceneIndexRef.current,
        totalScenes,
        boundary,
        isAnimating,
        transitionLockMs: GESTURE_LOCK_MS,
      });
      wheelGestureStateRef.current = result.nextState;

      if (result.action === 'scroll-inner') {
        const scroller = getActiveScroller();
        if (scroller && !(e.target instanceof Node && scroller.contains(e.target))) {
          e.preventDefault();
          scroller.scrollTop += normalizedDeltaY;
        }
        // Let the active scene's overflow-y container perform smooth native page-like scroll
        return;
      }

      e.preventDefault();

      if (result.action === 'advance-next') {
        touchLockUntilRef.current = now + GESTURE_LOCK_MS;
        startTransition(activeSceneIndexRef.current + 1, false);
      } else if (result.action === 'advance-prev') {
        touchLockUntilRef.current = now + GESTURE_LOCK_MS;
        startTransition(activeSceneIndexRef.current - 1, false);
      }
    };

    // Touch gesture tracking for phones/tablets
    let touchStartX = 0;
    let touchStartY = 0;
    let touchStartedAtTop = true;
    let touchStartedAtBottom = true;
    let touchTracking = false;
    let touchTriggered = false;

    const onTouchStart = (e: TouchEvent) => {
      if (!sealRemoved || isOverlayDialogOpen || e.touches.length !== 1) {
        touchTracking = false;
        return;
      }
      const touch = e.touches[0];
      touchStartX = touch.clientX;
      touchStartY = touch.clientY;
      const boundary = getActiveBoundary();
      touchStartedAtTop = boundary.atTop;
      touchStartedAtBottom = boundary.atBottom;
      touchTracking = true;
      touchTriggered = false;
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!touchTracking || !sealRemoved || isOverlayDialogOpen || e.touches.length !== 1) {
        return;
      }
      const touch = e.touches[0];
      const deltaY = touchStartY - touch.clientY; // positive = finger moving up (scroll down)
      const deltaX = touchStartX - touch.clientX;
      const now = performance.now();
      const isLocked = isAnimating || now < touchLockUntilRef.current;

      // Block overscroll bleed on incoming scene while a transition is still settling
      if (touchTriggered || (isLocked && Math.abs(deltaY) > Math.abs(deltaX))) {
        e.preventDefault();
        return;
      }

      const action = evaluateTouchNavigation({
        deltaY,
        deltaX,
        startedAtTop: touchStartedAtTop,
        startedAtBottom: touchStartedAtBottom,
        currentIndex: activeSceneIndexRef.current,
        totalScenes,
        isLocked,
      });

      if (action === 'advance-next') {
        e.preventDefault();
        touchTriggered = true;
        touchLockUntilRef.current = now + GESTURE_LOCK_MS;
        wheelGestureStateRef.current = {
          ...wheelGestureStateRef.current,
          lockedUntilMs: now + GESTURE_LOCK_MS,
          awaitingGestureEnd: false,
        };
        startTransition(activeSceneIndexRef.current + 1, false);
      } else if (action === 'advance-prev') {
        e.preventDefault();
        touchTriggered = true;
        touchLockUntilRef.current = now + GESTURE_LOCK_MS;
        wheelGestureStateRef.current = {
          ...wheelGestureStateRef.current,
          lockedUntilMs: now + GESTURE_LOCK_MS,
          awaitingGestureEnd: false,
        };
        startTransition(activeSceneIndexRef.current - 1, false);
      }
    };

    const onTouchEnd = () => {
      touchTracking = false;
      touchTriggered = false;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (!sealRemoved || isOverlayDialogOpen) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.closest('[data-testid="story-image-carousel"]'))
      ) {
        return;
      }

      const isDown = e.key === 'ArrowDown' || e.key === 'PageDown';
      const isUp = e.key === 'ArrowUp' || e.key === 'PageUp';
      if (!isDown && !isUp) return;

      e.preventDefault();
      const now = performance.now();
      if (isAnimating || now < touchLockUntilRef.current) return;

      const scroller = getActiveScroller();
      const boundary = getActiveBoundary();
      const stepPx =
        e.key === 'PageDown' || e.key === 'PageUp'
          ? Math.round((scroller?.clientHeight || 700) * 0.72)
          : 140;

      if (isDown) {
        if (boundary.canScrollDown && scroller) {
          scroller.scrollBy({ top: stepPx, behavior: 'smooth' });
        } else if (!e.repeat && activeSceneIndexRef.current < maxIdx) {
          touchLockUntilRef.current = now + GESTURE_LOCK_MS;
          startTransition(activeSceneIndexRef.current + 1, false);
        }
      } else if (isUp) {
        if (boundary.canScrollUp && scroller) {
          scroller.scrollBy({ top: -stepPx, behavior: 'smooth' });
        } else if (!e.repeat && activeSceneIndexRef.current > 0) {
          touchLockUntilRef.current = now + GESTURE_LOCK_MS;
          startTransition(activeSceneIndexRef.current - 1, false);
        }
      }
    };

    window.addEventListener('wheel', onWheel, { passive: false });
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    window.addEventListener('touchcancel', onTouchEnd, { passive: true });
    window.addEventListener('keydown', onKeyDown);

    return () => {
      if (rafId !== null) window.cancelAnimationFrame(rafId);
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('touchcancel', onTouchEnd);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [
    status,
    cinemaScenes,
    sealRemoved,
    rsvpDialogOpen,
    knowMoreEvent,
    activeContactFamily,
  ]);

  const handleOpenMehendiRsvp = () => {
    if (!invitation) return;
    setRsvpErrors([]);
    setRsvpDialogOpen(true);
  };

  const handleSubmitMehendiRsvp = async ({
    guestName,
    entry,
  }: {
    guestName: string;
    entry: EventRsvpEntry | null;
  }) => {
    if (!invitation) return;

    if (isReferencePreview) {
      setInvitation((prev) =>
        prev
          ? {
              ...prev,
              rsvp: entry
                ? {
                    byEvent: { [MEHENDI_EVENT_ID]: entry },
                    respondedAtMs: Date.now(),
                  }
                : null,
            }
          : prev
      );
      setRsvpSavedMessage(
        entry
          ? 'Preview mode: your Mehendi/Cocktail RSVP is ready. Live saving is active on guest links.'
          : 'Preview mode: your Mehendi/Cocktail RSVP has been cleared.'
      );
      setRsvpDialogOpen(false);
      return;
    }

    if (isLegacyGenericRoute) {
      if (entry) {
        const previewEntry = {
          id: generateGenericRsvpId(),
          guestName,
          ...entry,
          respondedAtMs: Math.floor(Date.now()),
        };
        setInvitation((prev) =>
          prev
            ? {
                ...prev,
                rsvps: [...(prev.rsvps ?? []), previewEntry],
              }
            : prev
        );
      }
      setRsvpSavedMessage(
        `Preview mode: thank you, ${guestName}! Live saving is active on generated generic invite links.`
      );
      setRsvpDialogOpen(false);
      return;
    }

    setRsvpErrors([]);
    setSubmittingRsvp(true);
    setRsvpSavedMessage(null);
    try {
      if (isGeneric) {
        if (!entry) {
          setRsvpErrors([
            'Please select whether you are Coming or Not Coming.',
          ]);
          return;
        }
        const savedEntry = await submitGenericInvitationRsvp(
          invitation.slug,
          guestName,
          entry
        );
        setInvitation((prev) =>
          prev
            ? {
                ...prev,
                rsvps: [...(prev.rsvps ?? []), savedEntry],
              }
            : prev
        );
        setRsvpSavedMessage(
          `Thank you, ${savedEntry.guestName}! Your Mehendi/Cocktail RSVP has been recorded.`
        );
        setRsvpDialogOpen(false);
      } else {
        const savedRsvp = await submitInvitationRsvp(invitation.slug, entry);
        setInvitation((prev) => (prev ? { ...prev, rsvp: savedRsvp } : prev));
        setRsvpSavedMessage(
          savedRsvp
            ? 'Thank you! Your Mehendi/Cocktail RSVP has been recorded.'
            : 'Your Mehendi/Cocktail RSVP has been cleared.'
        );
        setRsvpDialogOpen(false);
      }
    } catch (err) {
      setRsvpErrors([
        formatFirestoreUserMessage(
          err,
          'Unable to save your RSVP right now. Please try again.'
        ),
      ]);
    } finally {
      setSubmittingRsvp(false);
    }
  };

  const backToStudioButton = onBackToStudio ? (
    <button
      type="button"
      onClick={onBackToStudio}
      data-testid="back-to-studio-button"
      aria-label="Back to Invitation Studio"
      className="fixed top-7 left-7 sm:top-[52px] sm:left-[52px] z-[80] inline-flex items-center gap-1.5 rounded-full border border-[#DFBE7B]/65 bg-[#3A070E]/92 px-3.5 py-2 sm:px-4 sm:py-2.5 text-xs font-semibold tracking-wide text-[#FAF5EC] shadow-[0_8px_24px_rgba(24,3,7,0.42)] backdrop-blur-xs hover:bg-[#570D19] hover:border-[#F5DFAA] active:scale-95 transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#DFBE7B] focus-visible:ring-offset-2 focus-visible:ring-offset-[#4D0A14]"
    >
      <ArrowLeft className="w-3.5 h-3.5 text-[#DFBE7B]" aria-hidden="true" />
      <span>Back to Studio</span>
    </button>
  ) : null;

  if (status === 'loading') {
    return (
      <div className="min-h-screen bg-[#4D0A14] flex items-center justify-center p-6">
        {backToStudioButton}
        <div className="text-center space-y-4">
          <div className="w-9 h-9 mx-auto rounded-full border-2 border-[#DFBE7B]/30 border-t-[#DFBE7B] animate-spin" />
          <p className="font-editorial text-2xl text-[#FAF5EC]">
            Preparing your invitation…
          </p>
        </div>
      </div>
    );
  }

  if (status === 'not-found' || status === 'error' || !invitation) {
    return (
      <>
        {backToStudioButton}
        <InvalidInviteScreen
          reason={status === 'error' ? 'error' : 'not-found'}
        />
      </>
    );
  }

  const addressedName =
    !isGeneric && invitation.displayGuestName
      ? invitation.displayGuestName
      : 'Our Dear Guest';

  const mehendiEntry = invitation.rsvp?.byEvent?.[MEHENDI_EVENT_ID] ?? null;
  const hasSavedMehendiRsvp = !isGeneric && Boolean(mehendiEntry);
  const mehendiEventDetail =
    eventDetails.find((ev) => isMehendiCocktailEvent(ev.id)) ?? null;

  const activeSceneMeta = cinemaScenes[activeSceneIndex] ?? cinemaScenes[0];
  const activeSectionId = activeSceneMeta?.chapterId ?? 'hero';
  const isActiveMaroon = activeSceneMeta?.theme === 'maroon';
  const firstCelebrationSceneIndex = cinemaScenes.findIndex(
    (s) => s.kind === 'celebrations'
  );
  const countdownSceneIndex = cinemaScenes.findIndex((s) => s.id === 'countdown');
  const closingSceneIndex = cinemaScenes.findIndex((s) => s.id === 'closing');

  const showStoryAmbient = activeSectionId === 'us-through-the-years';
  const showCoupleAmbient = activeSectionId === 'bride-and-groom';
  const showCelebrationsAmbient = activeSectionId === 'the-celebrations';
  const showClosingAmbient = activeSectionId === 'closing';
  const heroRevealed = heroEntered;

  return (
    <div
      ref={stageContainerRef}
      data-testid="invite-cascade-stage"
      data-active-side={activeSide}
      data-active-section={activeSectionId}
      data-active-scene={activeSceneMeta?.id ?? 'hero'}
      data-active-scene-index={activeSceneIndex}
      data-total-scenes={cinemaScenes.length}
      className="fixed inset-0 overflow-hidden bg-[#4D0A14] text-[#231618]"
    >
      {backToStudioButton}

      {/* Whisper-Thin Top Antique-Gold Journey Hairline */}
      {sealRemoved && cinemaScenes.length > 1 && (
        <div
          aria-hidden="true"
          className="fixed top-0 inset-x-0 z-[58] h-[2px] bg-[#DFBE7B]/18 pointer-events-none"
        >
          <div
            ref={progressBarRef}
            className="h-full w-full origin-left bg-gradient-to-r from-[#C89D54] via-[#F3DA99] to-[#DFBE7B]"
            style={{ transform: 'scaleX(0)' }}
          />
        </div>
      )}

      {/* Floating Top-Right Gramophone Music Controller — hidden on the curtain page; starts on seal click */}
      <FloatingMusicPlayer
        ref={musicPlayerRef}
        visible={sealRemoved}
        autoStart={autostart}
      />

      {/* Discreet Left-Edge Section Progress Rail with Editorial Hover Labels */}
      {sealRemoved && cascadeSections.length > 1 && (
        <nav
          aria-label="Invitation sections"
          data-testid="cascade-progress-rail"
          className="fixed left-3 lg:left-5 top-1/2 -translate-y-1/2 z-[55] hidden md:flex flex-col items-start gap-2.5"
        >
          {cascadeSections.map((section) => {
            const isActive = section.id === activeSectionId;
            return (
              <button
                key={section.id}
                type="button"
                onClick={() => scrollToSection(section.id)}
                aria-label={`Go to ${section.label}`}
                aria-current={isActive ? 'step' : undefined}
                title={section.label}
                className="group relative flex items-center justify-start gap-2.5 h-6 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#DFBE7B] rounded-full"
              >
                <span className="flex items-center justify-center w-4">
                  <span
                    className={`block rounded-full transition-all duration-300 ${
                      isActive
                        ? isActiveMaroon
                          ? 'w-2 h-6 bg-[#DFBE7B] shadow-[0_0_10px_rgba(223,190,123,0.65)]'
                          : 'w-2 h-6 bg-[#7F1924] shadow-[0_0_10px_rgba(127,25,36,0.3)]'
                        : isActiveMaroon
                          ? 'w-2 h-2 bg-[#DFBE7B]/40 group-hover:bg-[#DFBE7B]/85'
                          : 'w-2 h-2 bg-[#7F1924]/30 group-hover:bg-[#7F1924]/75'
                    }`}
                  />
                </span>
                <span
                  className={`pointer-events-none select-none rounded-sm px-2 py-0.5 text-[10px] font-medium tracking-[0.18em] uppercase whitespace-nowrap opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-200 ${
                    isActiveMaroon
                      ? 'bg-[#2E050A]/85 text-[#FAF5EC] border border-[#DFBE7B]/35'
                      : 'bg-[#FFF9E2]/95 text-[#4D0A14] border border-[#E6D194]'
                  }`}
                >
                  {section.label}
                </span>
              </button>
            );
          })}
        </nav>
      )}

      {/* Responsive Non-Overlapping Scroll Ropes:
          - Mobile (< 768px): sleek bottom safe-area dock in a dedicated bottom channel (clears closing footer dynamically)
          - Desktop (>= 768px): sleek middle-right vertical rail inside a dedicated symmetric right gutter */}
      {(() => {
        const ropeVisibility = getScrollRopeVisibility(
          activeSceneIndex,
          cinemaScenes.length,
          sealRemoved
        );
        const upRopeAnim = getScrollRopeAnimationState(ropeClickPull.up);
        const downRopeAnim = getScrollRopeAnimationState(ropeClickPull.down);
        const renderUpRope =
          ropeVisibility.showUp || (sealRemoved && upRopeAnim.clickAnimationActive);
        const renderDownRope =
          ropeVisibility.showDown || (sealRemoved && downRopeAnim.clickAnimationActive);

        if (!renderUpRope && !renderDownRope) return null;

        const isFinalFooterScene = hasCountdownScene
          ? activeSectionId === 'countdown'
          : activeSectionId === 'closing';
        const mobileRopeBottomPx = computeMobileRopeBottomOffsetPx(
          isFinalFooterScene,
          closingFooterHeight,
          8,
          8
        );

        const upRopeMotionClass = upRopeAnim.clickAnimationActive
          ? 'animate-roll-rope-click'
          : 'animate-roll-rope-idle';
        const downRopeMotionClass = downRopeAnim.clickAnimationActive
          ? 'animate-pull-rope-click'
          : 'animate-pull-rope-idle';
        const upAnimKey = upRopeAnim.clickAnimationActive
          ? `up-click-${ropeClickPull.up}`
          : 'up-idle';
        const downAnimKey = downRopeAnim.clickAnimationActive
          ? `down-click-${ropeClickPull.down}`
          : 'down-idle';

        return (
          <div
            data-testid="section-scroll-ropes"
            style={
              isCompactViewport
                ? {
                    bottom: `max(${mobileRopeBottomPx}px, env(safe-area-inset-bottom))`,
                  }
                : undefined
            }
            className="fixed inset-x-0 z-[56] mx-auto w-full max-w-[336px] px-2 grid grid-cols-2 gap-2 justify-items-center items-center pointer-events-none md:left-auto md:right-2 lg:right-3 md:top-1/2 md:-translate-y-1/2 md:bottom-auto md:mx-0 md:px-0 md:max-w-none md:w-[92px] lg:w-[100px] md:grid-cols-1 md:grid-rows-[122px_138px] lg:grid-rows-[134px_152px] md:gap-2.5"
          >
            {/* Fixed Slot 1 (Mobile Left / Desktop Top): Scroll Up Coiled Roll Rope */}
            <div
              data-testid="section-scroll-up-slot"
              className="col-start-1 md:col-start-1 md:row-start-1 w-full h-full flex items-center justify-center"
            >
              {renderUpRope && (
                <button
                  type="button"
                  onClick={() => handleScrollRopeClick('up')}
                  disabled={!ropeVisibility.showUp}
                  data-testid="section-scroll-up-prompt"
                  data-rope-state={upRopeAnim.mode}
                  data-rope-pull-ratio={String(upRopeAnim.peakPullRatio)}
                  aria-label="Scroll Up to previous section"
                  title="Scroll Up to previous section"
                  className={`${
                    ropeVisibility.showUp
                      ? 'pointer-events-auto cursor-pointer'
                      : 'pointer-events-none'
                  } group flex flex-col items-center select-none md:px-1 md:py-1 rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[#DFBE7B]`}
                >
                  {/* Mobile Compact Lockup (< 768px): Larger Coiled Roll-Rope OUTSIDE the Label Box */}
                  <span
                    aria-hidden="true"
                    className="rope-metrics-mobile flex md:hidden items-center gap-1.5"
                  >
                    <svg
                      key={`mobile-${upAnimKey}`}
                      viewBox="0 0 44 64"
                      data-testid="mobile-scroll-up-rope-svg"
                      data-rope-state={upRopeAnim.mode}
                      className={`${upRopeMotionClass} w-7 h-9 shrink-0 overflow-visible drop-shadow-[0_3px_6px_rgba(35,10,14,0.28)]`}
                      fill="none"
                    >
                      <circle
                        cx="4.5"
                        cy="16"
                        r="3.2"
                        fill={isActiveMaroon ? '#F3DA99' : '#C89D54'}
                        stroke={isActiveMaroon ? '#5C101B' : '#4D0A14'}
                        strokeWidth="1.2"
                      />
                      <circle
                        cx="39.5"
                        cy="16"
                        r="3.2"
                        fill={isActiveMaroon ? '#F3DA99' : '#C89D54'}
                        stroke={isActiveMaroon ? '#5C101B' : '#4D0A14'}
                        strokeWidth="1.2"
                      />
                      <rect
                        x="6.5"
                        y="13.5"
                        width="31"
                        height="5"
                        rx="2.5"
                        fill={isActiveMaroon ? '#DFBE7B' : '#7F1924'}
                        stroke={isActiveMaroon ? '#5C101B' : '#DFBE7B'}
                        strokeWidth="1"
                      />
                      <rect
                        x="10"
                        y="7.5"
                        width="24"
                        height="17"
                        rx="6.5"
                        fill={isActiveMaroon ? '#C89D54' : '#8C1D28'}
                        stroke={isActiveMaroon ? '#FFF3D1' : '#DFBE7B'}
                        strokeWidth="1.4"
                      />
                      <path
                        d="M14.5 9 L13 23 M22 8.5 L20.5 23.5 M29.5 9 L28 23"
                        stroke={isActiveMaroon ? '#FFF3D1' : '#F3DA99'}
                        strokeWidth="1.6"
                        strokeLinecap="round"
                      />
                      <rect
                        x="17.5"
                        y="24.5"
                        width="9"
                        height="4.5"
                        rx="2"
                        fill={isActiveMaroon ? '#F3DA99' : '#C89D54'}
                        stroke={isActiveMaroon ? '#5C101B' : '#4D0A14'}
                        strokeWidth="1"
                      />
                      <path
                        d="M22 29 V54"
                        stroke={isActiveMaroon ? '#DFBE7B' : '#8C1D28'}
                        strokeWidth="3.8"
                        strokeLinecap="round"
                      />
                      <path
                        d="M19.2 35 L24.8 40 M19.2 43 L24.8 48"
                        stroke={isActiveMaroon ? '#FFF3D1' : '#DFBE7B'}
                        strokeWidth="1.35"
                        strokeLinecap="round"
                      />
                      <circle
                        cx="22"
                        cy="56.5"
                        r="4.2"
                        fill={isActiveMaroon ? '#F3DA99' : '#C89D54'}
                        stroke={isActiveMaroon ? '#5C101B' : '#4D0A14'}
                        strokeWidth="1.2"
                      />
                    </svg>
                    <span
                      data-testid="mobile-scroll-up-label-box"
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[9.5px] font-semibold tracking-[0.1em] uppercase whitespace-nowrap shadow-sm backdrop-blur-xs transition-colors ${
                        isActiveMaroon
                          ? 'bg-[#2E050A]/92 border-[#DFBE7B]/55 text-[#FAF5EC] active:bg-[#3A070E]'
                          : 'bg-[#FFF9E2]/96 border-[#C89D54]/80 text-[#4D0A14] active:bg-[#F9E8AE]'
                      }`}
                    >
                      <ChevronUp
                        className={`w-3 h-3 shrink-0 ${
                          isActiveMaroon ? 'text-[#DFBE7B]' : 'text-[#9E2A2B]'
                        }`}
                      />
                      <span>Scroll Up</span>
                    </span>
                  </span>

                  {/* Desktop Vertical Coiled Roll Rope (>= 768px) — Rope OUTSIDE Label Box */}
                  <span
                    aria-hidden="true"
                    className="rope-metrics-desktop hidden md:flex flex-col items-center"
                  >
                    <span
                      key={`desktop-${upAnimKey}`}
                      data-testid="desktop-scroll-up-rope-motion"
                      data-rope-state={upRopeAnim.mode}
                      className={`${upRopeMotionClass} flex flex-col items-center`}
                    >
                      <span
                        className={`mb-1.5 inline-flex items-center gap-0.5 rounded-md border px-1.5 py-0.5 text-[8.5px] lg:text-[9px] font-semibold tracking-[0.09em] lg:tracking-[0.11em] uppercase whitespace-nowrap shadow-sm backdrop-blur-xs transition-colors ${
                          isActiveMaroon
                            ? 'bg-[#2E050A]/88 border-[#DFBE7B]/55 text-[#FAF5EC] group-hover:bg-[#3A070E] group-hover:border-[#F3DA99]'
                            : 'bg-[#FFF9E2]/95 border-[#C89D54]/75 text-[#4D0A14] group-hover:bg-[#F9E8AE] group-hover:border-[#9E2A2B]/65'
                        }`}
                      >
                        <ChevronUp
                          className={`w-2.5 h-2.5 shrink-0 ${
                            isActiveMaroon ? 'text-[#DFBE7B]' : 'text-[#9E2A2B]'
                          }`}
                          aria-hidden="true"
                        />
                        <span>Scroll Up</span>
                      </span>

                      <svg
                        viewBox="0 0 44 80"
                        data-testid="desktop-scroll-up-rope-svg"
                        className="w-10 h-[76px] lg:w-11 lg:h-[86px] overflow-visible drop-shadow-[0_4px_8px_rgba(35,10,14,0.28)]"
                        fill="none"
                      >
                        <circle
                          cx="4.5"
                          cy="16"
                          r="3"
                          fill={isActiveMaroon ? '#F3DA99' : '#C89D54'}
                          stroke={isActiveMaroon ? '#5C101B' : '#4D0A14'}
                          strokeWidth="1.1"
                        />
                        <circle
                          cx="39.5"
                          cy="16"
                          r="3"
                          fill={isActiveMaroon ? '#F3DA99' : '#C89D54'}
                          stroke={isActiveMaroon ? '#5C101B' : '#4D0A14'}
                          strokeWidth="1.1"
                        />
                        <rect
                          x="6.5"
                          y="13.5"
                          width="31"
                          height="5"
                          rx="2.5"
                          fill={isActiveMaroon ? '#DFBE7B' : '#7F1924'}
                          stroke={isActiveMaroon ? '#5C101B' : '#DFBE7B'}
                          strokeWidth="1"
                        />
                        <rect
                          x="10"
                          y="7.5"
                          width="24"
                          height="17"
                          rx="6.5"
                          fill={isActiveMaroon ? '#C89D54' : '#8C1D28'}
                          stroke={isActiveMaroon ? '#FFF3D1' : '#DFBE7B'}
                          strokeWidth="1.35"
                        />
                        <path
                          d="M14 8.5 L12.5 23.5 M18 8 L16.5 24 M22 8 L20.5 24 M26 8 L24.5 24 M30 8.5 L28.5 23.5"
                          stroke={isActiveMaroon ? '#FFF3D1' : '#F3DA99'}
                          strokeWidth="1.5"
                          strokeLinecap="round"
                        />
                        <path
                          d="M16 9 L14.8 23 M20 8.5 L18.8 23.5 M24 8.5 L22.8 23.5 M28 9 L26.8 23"
                          stroke={isActiveMaroon ? '#5C101B' : '#4D0A14'}
                          strokeWidth="0.9"
                          strokeLinecap="round"
                          opacity="0.55"
                        />
                        <rect
                          x="17.5"
                          y="24.5"
                          width="9"
                          height="4.5"
                          rx="2"
                          fill={isActiveMaroon ? '#F3DA99' : '#C89D54'}
                          stroke={isActiveMaroon ? '#5C101B' : '#4D0A14'}
                          strokeWidth="1"
                        />
                        <path
                          d="M22 29 V68"
                          stroke={isActiveMaroon ? '#DFBE7B' : '#8C1D28'}
                          strokeWidth="3.5"
                          strokeLinecap="round"
                        />
                        <path
                          d="M19.2 35 L24.8 41 M19.2 44 L24.8 50 M19.2 53 L24.8 59"
                          stroke={isActiveMaroon ? '#FFF3D1' : '#DFBE7B'}
                          strokeWidth="1.35"
                          strokeLinecap="round"
                        />
                        <circle
                          cx="22"
                          cy="70.5"
                          r="4"
                          fill={isActiveMaroon ? '#F3DA99' : '#C89D54'}
                          stroke={isActiveMaroon ? '#5C101B' : '#4D0A14'}
                          strokeWidth="1.15"
                        />
                      </svg>
                    </span>
                  </span>
                </button>
              )}
            </div>

            {/* Fixed Slot 2 (Mobile Right / Desktop Bottom): Scroll Down Pull Rope */}
            <div
              data-testid="section-scroll-down-slot"
              className="col-start-2 md:col-start-1 md:row-start-2 w-full h-full flex items-center justify-center"
            >
              {renderDownRope && (
                <button
                  type="button"
                  onClick={() => handleScrollRopeClick('down')}
                  disabled={!ropeVisibility.showDown}
                  data-testid="section-scroll-prompt"
                  data-rope-state={downRopeAnim.mode}
                  data-rope-pull-ratio={String(downRopeAnim.peakPullRatio)}
                  aria-label="Scroll Down to next section"
                  title="Scroll Down to next section"
                  className={`${
                    ropeVisibility.showDown
                      ? 'pointer-events-auto cursor-pointer'
                      : 'pointer-events-none'
                  } group flex flex-col items-center select-none md:px-1 md:py-1 rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[#DFBE7B]`}
                >
                  {/* Mobile Compact Lockup (< 768px): Larger Braided Pull-Rope OUTSIDE the Label Box */}
                  <span
                    aria-hidden="true"
                    className="rope-metrics-mobile flex md:hidden items-center gap-1.5"
                  >
                    <span
                      data-testid="mobile-scroll-down-label-box"
                      className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[9.5px] font-semibold tracking-[0.1em] uppercase whitespace-nowrap shadow-sm backdrop-blur-xs transition-colors ${
                        isActiveMaroon
                          ? 'bg-[#2E050A]/92 border-[#DFBE7B]/55 text-[#FAF5EC] active:bg-[#3A070E]'
                          : 'bg-[#FFF9E2]/96 border-[#C89D54]/80 text-[#4D0A14] active:bg-[#F9E8AE]'
                      }`}
                    >
                      <span>Scroll Down</span>
                      <ChevronDown
                        className={`w-3 h-3 shrink-0 ${
                          isActiveMaroon ? 'text-[#DFBE7B]' : 'text-[#9E2A2B]'
                        }`}
                      />
                    </span>
                    <svg
                      key={`mobile-${downAnimKey}`}
                      viewBox="0 0 36 96"
                      data-testid="mobile-scroll-down-rope-svg"
                      data-rope-state={downRopeAnim.mode}
                      className={`${downRopeMotionClass} w-6 h-10 shrink-0 overflow-visible drop-shadow-[0_3px_6px_rgba(35,10,14,0.28)]`}
                      fill="none"
                    >
                      <circle
                        cx="18"
                        cy="8"
                        r="5.2"
                        fill={isActiveMaroon ? '#3A070E' : '#FFF9E2'}
                        stroke={isActiveMaroon ? '#F3DA99' : '#9E2A2B'}
                        strokeWidth="2.4"
                      />
                      <path
                        d="M18 14 V54"
                        stroke={isActiveMaroon ? '#DFBE7B' : '#8C1D28'}
                        strokeWidth="4.2"
                        strokeLinecap="round"
                      />
                      <path
                        d="M15.2 20 L20.8 26 M15.2 30 L20.8 36 M15.2 40 L20.8 46"
                        stroke={isActiveMaroon ? '#FFF3D1' : '#DFBE7B'}
                        strokeWidth="1.45"
                        strokeLinecap="round"
                      />
                      <rect
                        x="13.5"
                        y="52.5"
                        width="9"
                        height="5.5"
                        rx="2.5"
                        fill={isActiveMaroon ? '#F3DA99' : '#C89D54'}
                        stroke={isActiveMaroon ? '#5C101B' : '#4D0A14'}
                        strokeWidth="1"
                      />
                      <ellipse
                        cx="18"
                        cy="62.5"
                        rx="6.5"
                        ry="5.2"
                        fill={isActiveMaroon ? '#DFBE7B' : '#7F1924'}
                        stroke={isActiveMaroon ? '#FFF3D1' : '#DFBE7B'}
                        strokeWidth="1.3"
                      />
                      <path
                        d="M12.5 68 L9 91 C12.5 93.5 15.2 94.5 18 94.5 C20.8 94.5 23.5 93.5 27 91 L23.5 68 Z"
                        fill={isActiveMaroon ? '#C89D54' : '#9E2A2B'}
                        stroke={isActiveMaroon ? '#F3DA99' : '#DFBE7B'}
                        strokeWidth="1.25"
                        strokeLinejoin="round"
                      />
                      <path
                        d="M14.5 70 L12.5 91.5 M16.8 70 L16.2 93.5 M19.2 70 L19.8 93.5 M21.5 70 L23.5 91.5"
                        stroke={isActiveMaroon ? '#5C101B' : '#F3DA99'}
                        strokeWidth="0.95"
                        strokeLinecap="round"
                        opacity="0.7"
                      />
                    </svg>
                  </span>

                  {/* Desktop Vertical Braided Pull Rope + Royal Tassel (>= 768px) — Rope OUTSIDE Label Box */}
                  <span
                    aria-hidden="true"
                    className="rope-metrics-desktop hidden md:flex flex-col items-center"
                  >
                    <span
                      className={`relative z-10 w-3.5 h-3.5 rounded-full border-2 shadow-sm transition-colors ${
                        isActiveMaroon
                          ? 'border-[#F3DA99] bg-[#3A070E]'
                          : 'border-[#9E2A2B] bg-[#FFF9E2]'
                      }`}
                    />
                    <span
                      className="-mt-1.5 flex flex-col items-center"
                      style={{ clipPath: 'inset(0px -48px -48px -48px)' }}
                    >
                      <span
                        key={`desktop-${downAnimKey}`}
                        data-testid="desktop-scroll-down-rope-motion"
                        data-rope-state={downRopeAnim.mode}
                        className={`${downRopeMotionClass} flex flex-col items-center`}
                      >
                        <svg
                          viewBox="0 0 36 108"
                          data-testid="desktop-scroll-down-rope-svg"
                          className="w-9 h-[84px] lg:w-10 lg:h-[96px] overflow-visible drop-shadow-[0_4px_8px_rgba(35,10,14,0.28)]"
                          fill="none"
                        >
                          <path
                            d="M18 -24 V62"
                            stroke={isActiveMaroon ? '#DFBE7B' : '#8C1D28'}
                            strokeWidth="3.5"
                            strokeLinecap="round"
                          />
                          <path
                            d="M15.2 -22 L20.8 -16 M15.2 -12 L20.8 -6 M15.2 -2 L20.8 4 M15.2 8 L20.8 14 M15.2 18 L20.8 24 M15.2 28 L20.8 34 M15.2 38 L20.8 44 M15.2 48 L20.8 54"
                            stroke={isActiveMaroon ? '#FFF3D1' : '#DFBE7B'}
                            strokeWidth="1.35"
                            strokeLinecap="round"
                          />
                          <rect
                            x="13.5"
                            y="60"
                            width="9"
                            height="5.5"
                            rx="2.5"
                            fill={isActiveMaroon ? '#F3DA99' : '#C89D54'}
                            stroke={isActiveMaroon ? '#5C101B' : '#4D0A14'}
                            strokeWidth="1"
                          />
                          <ellipse
                            cx="18"
                            cy="70"
                            rx="6.2"
                            ry="5.2"
                            fill={isActiveMaroon ? '#DFBE7B' : '#7F1924'}
                            stroke={isActiveMaroon ? '#FFF3D1' : '#DFBE7B'}
                            strokeWidth="1.2"
                          />
                          <rect
                            x="12.5"
                            y="74.5"
                            width="11"
                            height="3"
                            rx="1.5"
                            fill={isActiveMaroon ? '#FFF3D1' : '#DFBE7B'}
                          />
                          <path
                            d="M13 77.5 L9.5 101 C12.5 103.5 15.2 104.5 18 104.5 C20.8 104.5 23.5 103.5 26.5 101 L23 77.5 Z"
                            fill={isActiveMaroon ? '#C89D54' : '#9E2A2B'}
                            stroke={isActiveMaroon ? '#F3DA99' : '#DFBE7B'}
                            strokeWidth="1.1"
                            strokeLinejoin="round"
                          />
                          <path
                            d="M14.5 79 L12.5 101.5 M16.8 79 L16.2 103.5 M19.2 79 L19.8 103.5 M21.5 79 L23.5 101.5"
                            stroke={isActiveMaroon ? '#5C101B' : '#F3DA99'}
                            strokeWidth="0.95"
                            strokeLinecap="round"
                            opacity="0.7"
                          />
                        </svg>

                        <span
                          className={`mt-1.5 inline-flex items-center gap-0.5 rounded-md border px-1.5 py-0.5 text-[8.5px] lg:text-[9px] font-semibold tracking-[0.09em] lg:tracking-[0.11em] uppercase whitespace-nowrap shadow-sm backdrop-blur-xs transition-colors ${
                            isActiveMaroon
                              ? 'bg-[#2E050A]/88 border-[#DFBE7B]/55 text-[#FAF5EC] group-hover:bg-[#3A070E] group-hover:border-[#F3DA99]'
                              : 'bg-[#FFF9E2]/95 border-[#C89D54]/75 text-[#4D0A14] group-hover:bg-[#F9E8AE] group-hover:border-[#9E2A2B]/65'
                          }`}
                        >
                          <span>Scroll Down</span>
                          <ChevronDown
                            className={`w-2.5 h-2.5 shrink-0 ${
                              isActiveMaroon ? 'text-[#DFBE7B]' : 'text-[#9E2A2B]'
                            }`}
                            aria-hidden="true"
                          />
                        </span>
                      </span>
                    </span>
                  </span>
                </button>
              )}
            </div>
          </div>
        );
      })()}

      {/* Permanent Falling Leaves & Petals Overlay across the entire website */}
      <FallingPetals variant={!sealRemoved || isActiveMaroon ? 'dark' : 'light'} />

      {/* 1. OPENING ROYAL MAROON VELVET CURTAINS WITH CRIMSON WAX SEAL */}
      {!sealRemoved && (
        <CurtainOpeningStage
          addressedName={addressedName}
          phase={curtainPhase}
          onOpen={handleOpenSeal}
        />
      )}

      {/* FIXED FULL-VIEWPORT CINEMA STAGE — ZERO PAGE SCROLLING, PURE IN-PLACE CROSSFADES */}
      <div
        data-testid="cinema-viewport-stage"
        className="fixed inset-0 z-10 overflow-hidden"
      >
        {/* SCENE 0 — FULL-SCREEN ROYAL MAROON HERO */}
        <header
          id="hero"
          ref={(el) => {
            sheetRefs.current.hero = el;
          }}
          data-cinema-scene="hero"
          data-cascade-section="hero"
          data-testid="cascade-slide-hero"
          style={{ zIndex: 12, opacity: 1, visibility: 'visible' }}
          className="absolute inset-0 overflow-hidden bg-[radial-gradient(circle_at_center,#74111D_0%,#4D0A14_60%,#34060D_100%)] text-[#FAF5EC] text-center"
        >
          {/* Ornate golden corner brackets (subtle background parallax plane) */}
          <div
            data-parallax-section="hero"
            data-parallax-speed="-0.14"
            data-parallax-max="44"
            className="pointer-events-none absolute inset-3 sm:inset-7 border border-[#DFBE7B]/20"
          >
            <CornerBracket position="tl" className="w-10 h-10 sm:w-14 sm:h-14 text-[#DFBE7B] absolute -top-1 -left-1" />
            <CornerBracket position="tr" className="w-10 h-10 sm:w-14 sm:h-14 text-[#DFBE7B] absolute -top-1 -right-1" />
            <CornerBracket position="bl" className="w-10 h-10 sm:w-14 sm:h-14 text-[#DFBE7B] absolute -bottom-1 -left-1" />
            <CornerBracket position="br" className="w-10 h-10 sm:w-14 sm:h-14 text-[#DFBE7B] absolute -bottom-1 -right-1" />
          </div>

          {/* Centered rotating golden Alpana mandala (deep background parallax plane) */}
          <div
            data-parallax-section="hero"
            data-parallax-speed="-0.34"
            data-parallax-max="100"
            className="pointer-events-none absolute inset-0 flex items-center justify-center"
          >
            <AlpanaMandala
              className={`w-[500px] h-[500px] sm:w-[760px] sm:h-[760px] text-[#DFBE7B]/16 ${
                activeSectionId === 'hero' ? 'animate-chakra-slow' : ''
              }`}
            />
          </div>

          <div
            ref={(el) => {
              scrollerRefs.current.hero = el;
            }}
            data-scene-scroller="hero"
            className="relative z-10 w-full h-full overflow-y-auto [@media(min-width:768px)_and_(min-height:580px)]:overflow-y-hidden overflow-x-hidden overscroll-y-none"
          >
            <div
              ref={(el) => {
                stageRefs.current.hero = el;
              }}
              className="w-full max-w-6xl mx-auto min-h-full [@media(min-width:768px)_and_(min-height:580px)]:h-full overflow-x-hidden overflow-y-clip flex flex-col items-center justify-between gap-1 sm:gap-2 px-4 sm:px-6 md:px-[116px] lg:px-[132px] pt-12 sm:pt-[64px] [@media(max-width:767px)_and_(max-height:700px)]:pt-10 [@media(min-width:768px)_and_(max-height:720px)]:pt-6 pb-[68px] md:pb-3.5"
            >
              {/* Upper/Center Editorial Lockup */}
              <div
                data-parallax-section="hero"
                data-parallax-speed="0.14"
                data-parallax-max="48"
                className="w-full max-w-3xl mx-auto flex-1 flex flex-col items-center justify-center py-0"
              >
                <RevealFromSide from="down" delayMs={40} forceVisible={heroRevealed && activeSectionId === 'hero'}>
                  <LotusEmblem className="w-10 h-5 sm:w-13 sm:h-7 text-[#DFBE7B] mx-auto" />
                </RevealFromSide>

                <RevealFromSide from="left" delayMs={120} forceVisible={heroRevealed && activeSectionId === 'hero'}>
                  <p className="mt-2 sm:mt-3 text-[10px] sm:text-[11px] font-medium tracking-[0.28em] uppercase text-[#DFBE7B]/90">
                    Together with their families
                  </p>
                </RevealFromSide>

                <h2
                  data-testid="hero-couple-names"
                  className="mt-2 sm:mt-3 font-editorial font-normal text-[#FAF5EC] tracking-tight flex flex-col sm:flex-row sm:flex-nowrap items-center sm:items-baseline justify-center gap-y-0.5 sm:gap-y-0 sm:gap-x-3.5"
                >
                  <RevealFromSide
                    from="left"
                    delayMs={210}
                    forceVisible={heroRevealed && activeSectionId === 'hero'}
                    className="inline-block"
                  >
                    <span className="block sm:inline text-[42px] sm:text-7xl md:text-[82px] leading-[0.96]">
                      Medha
                    </span>
                  </RevealFromSide>
                  <RevealFromSide
                    from="down"
                    delayMs={310}
                    forceVisible={heroRevealed && activeSectionId === 'hero'}
                    className="inline-block"
                  >
                    <span className="block sm:inline italic text-[#DFBE7B] font-normal text-[26px] sm:text-6xl md:text-[74px] leading-none my-0.5 sm:my-0">
                      &amp;
                    </span>
                  </RevealFromSide>
                  <RevealFromSide
                    from="right"
                    delayMs={210}
                    forceVisible={heroRevealed && activeSectionId === 'hero'}
                    className="inline-block"
                  >
                    <span className="block sm:inline text-[42px] sm:text-7xl md:text-[82px] leading-[0.96]">
                      Saptarshi
                    </span>
                  </RevealFromSide>
                </h2>

                <RevealFromSide
                  from="right"
                  delayMs={350}
                  forceVisible={heroRevealed && activeSectionId === 'hero'}
                >
                  <p className="mt-2 sm:mt-3 text-[10px] sm:text-[13px] font-medium tracking-[0.22em] sm:tracking-[0.26em] uppercase text-[#EAD29F]/85 max-w-[290px] sm:max-w-none leading-relaxed">
                    Cordially invite you to celebrate their wedding.
                  </p>
                </RevealFromSide>

                <RevealFromSide
                  from="up"
                  delayMs={410}
                  forceVisible={heroRevealed && activeSectionId === 'hero'}
                >
                  <AlpanaDivider className="w-36 sm:w-52 my-2 sm:my-3 text-[#DFBE7B]" />
                </RevealFromSide>

                <RevealFromSide
                  from="right"
                  delayMs={515}
                  forceVisible={heroRevealed && activeSectionId === 'hero'}
                >
                  <div className="inline-flex items-center justify-center gap-2.5 sm:gap-3.5">
                    <span
                      aria-hidden="true"
                      className="w-6 sm:w-9 h-px bg-gradient-to-r from-transparent to-[#DFBE7B]/70"
                    />
                    <p
                      data-testid="hero-location"
                      className="text-[11px] sm:text-[13px] font-semibold tracking-[0.38em] uppercase text-[#DFBE7B] pl-[0.38em]"
                    >
                      Kolkata
                    </p>
                    <span
                      aria-hidden="true"
                      className="w-6 sm:w-9 h-px bg-gradient-to-l from-transparent to-[#DFBE7B]/70"
                    />
                  </div>
                </RevealFromSide>
              </div>

              {/* Bottom Flanking Welcoming Figures (Riyan & Pihu) with Unison Quote centered EXACTLY between them on both Mobile & Desktop */}
              <div
                data-parallax-section="hero"
                data-parallax-speed="0.24"
                data-parallax-max="70"
                className="w-full max-w-6xl mx-auto px-1.5 sm:px-4 md:px-0 py-0 shrink-0"
              >
                <div className="grid grid-cols-[minmax(98px,114px)_minmax(0,1fr)_minmax(98px,114px)] sm:grid-cols-[minmax(136px,164px)_minmax(0,1fr)_minmax(136px,164px)] md:grid-cols-[minmax(144px,178px)_minmax(0,1fr)_minmax(144px,178px)] lg:grid-cols-[minmax(180px,214px)_minmax(0,1fr)_minmax(180px,214px)] items-center gap-x-1 sm:gap-x-5 md:gap-x-6 lg:gap-x-8">
                  <div className="justify-self-center sm:justify-self-start">
                    <RevealFromSide
                      from="bottom-left"
                      delayMs={550}
                      forceVisible={heroRevealed && activeSectionId === 'hero'}
                    >
                      <HeroWelcomeFigure
                        side="left"
                        name="Riyan"
                        roleLabel="Nitbor/Groomsman"
                        imageSrc={RIYAN_WELCOME_FIGURE_SRC}
                        animate={activeSectionId === 'hero'}
                        imageScale={1.12}
                      />
                    </RevealFromSide>
                  </div>

                  {/* Center Unison Quote placed directly between Riyan (Nitbor) & Pihu (Nitkone) on BOTH mobile and desktop */}
                  <div className="flex flex-col items-center justify-center self-center text-center px-0.5 sm:px-3 md:px-5 -mt-5 sm:-mt-8 md:-mt-10">
                    <RevealFromSide
                      from="up"
                      delayMs={590}
                      forceVisible={heroRevealed && activeSectionId === 'hero'}
                    >
                      <div className="flex flex-col items-center">
                        <span
                          aria-hidden="true"
                          className="hidden sm:block w-12 md:w-16 h-px bg-gradient-to-r from-transparent via-[#DFBE7B]/65 to-transparent mb-3 md:mb-4"
                        />
                        <blockquote
                          data-testid="hero-kids-quote"
                          className="m-0 max-w-[152px] min-[390px]:max-w-[162px] sm:max-w-[360px] md:max-w-[460px] lg:max-w-[560px] text-center text-balance font-editorial italic text-[13px] min-[390px]:text-[13.5px] leading-[1.32] sm:text-[23px] md:text-[28px] lg:text-[32px] sm:leading-[1.28] text-[#FAF0D4] tracking-[0.01em] drop-shadow-[0_2px_12px_rgba(24,3,7,0.58)]"
                        >
                          &ldquo;We&rsquo;re on official wedding duty &mdash; let&rsquo;s get Mamai and Pipi married!&rdquo;
                        </blockquote>
                        <span
                          aria-hidden="true"
                          className="hidden sm:block w-12 md:w-16 h-px bg-gradient-to-r from-transparent via-[#DFBE7B]/65 to-transparent mt-3 md:mt-4"
                        />
                      </div>
                    </RevealFromSide>
                  </div>

                  <div className="justify-self-center sm:justify-self-end">
                    <RevealFromSide
                      from="bottom-right"
                      delayMs={550}
                      forceVisible={heroRevealed && activeSectionId === 'hero'}
                    >
                      <HeroWelcomeFigure
                        side="right"
                        name="Pihu"
                        roleLabel="Nitkone/Bridesmaid"
                        imageSrc={PIHU_WELCOME_FIGURE_SRC}
                        animate={activeSectionId === 'hero'}
                      />
                    </RevealFromSide>
                  </div>
                </div>

                {/* Centered Scroll Cue cleanly below the flanking characters row on desktop */}
                <div className="mt-1 sm:mt-2 pb-0.5 sm:pb-1 hidden md:flex justify-center">
                  <RevealFromSide
                    from="up"
                    delayMs={640}
                    forceVisible={heroRevealed && activeSectionId === 'hero'}
                  >
                    <button
                      type="button"
                      onClick={() => scrollToSection('bride-and-groom')}
                      className="inline-flex flex-col items-center gap-0.5 sm:gap-1 text-[10px] font-medium tracking-[0.26em] uppercase text-[#EAD29F]/85 hover:text-[#FAF5EC] transition-colors cursor-pointer"
                    >
                      <span>Scroll to explore</span>
                      <ChevronDown
                        className={`w-4 h-4 ${activeSectionId === 'hero' ? 'animate-bounce' : ''}`}
                        aria-hidden="true"
                      />
                    </button>
                  </RevealFromSide>
                </div>
              </div>
            </div>
          </div>
        </header>

        {/* SCENE 1 — BRIDE & GROOM WITH SEAL MONOGRAM CREST & SACRED YAGYA BONFIRE */}
        <section
          id="bride-and-groom"
          ref={(el) => {
            sheetRefs.current['bride-and-groom'] = el;
          }}
          data-cinema-scene="bride-and-groom"
          data-cascade-section="bride-and-groom"
          data-testid="bride-and-groom-section"
          aria-label="Bride and Groom"
          style={{ zIndex: 11, opacity: 0, visibility: 'hidden', pointerEvents: 'none' }}
          className="absolute inset-0 overflow-hidden bg-[radial-gradient(circle_at_center,#FFF8DE_0%,#FDF3D0_60%,#F7E7B8_100%)]"
        >
          {/* Delicate antique-gold hairline museum frame */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-3 sm:inset-6 border border-[#DFBE7B]/35"
          >
            <CornerBracket position="tl" className="w-8 h-8 sm:w-11 sm:h-11 text-[#C89D54]/70 absolute -top-1 -left-1" />
            <CornerBracket position="tr" className="w-8 h-8 sm:w-11 sm:h-11 text-[#C89D54]/70 absolute -top-1 -right-1" />
            <CornerBracket position="bl" className="w-8 h-8 sm:w-11 sm:h-11 text-[#C89D54]/70 absolute -bottom-1 -left-1" />
            <CornerBracket position="br" className="w-8 h-8 sm:w-11 sm:h-11 text-[#C89D54]/70 absolute -bottom-1 -right-1" />
          </div>

          <div
            data-parallax-section="bride-and-groom"
            data-parallax-speed="-0.28"
            data-parallax-max="84"
            className="pointer-events-none absolute inset-0"
          >
            {showCoupleAmbient && <StudioFloatingSparkles contained subtle />}
          </div>

          <div
            ref={(el) => {
              scrollerRefs.current['bride-and-groom'] = el;
            }}
            data-scene-scroller="bride-and-groom"
            className="relative z-10 w-full h-full overflow-hidden overscroll-y-none"
          >
            <div
              ref={(el) => {
                stageRefs.current['bride-and-groom'] = el;
              }}
              className="w-full max-w-[1280px] mx-auto h-full overflow-hidden px-2.5 sm:px-6 md:px-[116px] lg:px-[132px] pt-12 sm:pt-12 md:pt-[58px] [@media(max-height:760px)]:pt-8 [@media(max-height:680px)]:pt-6 pb-[64px] md:pb-7 [@media(max-height:760px)]:md:pb-4 [@media(max-height:680px)]:md:pb-3 flex flex-col items-center"
            >
              <div
                data-parallax-section="bride-and-groom"
                data-parallax-speed="0.12"
                data-parallax-max="36"
                className="w-full max-w-[920px] mx-auto text-center mt-5 sm:mt-8 md:mt-[44px] lg:mt-[52px] [@media(max-height:760px)]:mt-5 [@media(max-height:680px)]:mt-6 mb-1 sm:mb-2 lg:mb-2 shrink-0 px-2"
              >
                <RevealFromSide
                  from="down"
                  delayMs={40}
                  durationMs={760}
                  forceVisible={showCoupleAmbient}
                >
                  <div className="flex flex-col items-center">
                    <div
                      aria-hidden="true"
                      className="inline-flex items-center justify-center gap-3 sm:gap-4 mb-1.5 sm:mb-2"
                    >
                      <span className="w-10 sm:w-14 h-px bg-gradient-to-r from-transparent to-[#C89D54]/75" />
                      <LotusEmblem className="w-7 h-4 sm:w-8 sm:h-4.5 text-[#C89D54]/90 shrink-0" />
                      <span className="w-10 sm:w-14 h-px bg-gradient-to-l from-transparent to-[#C89D54]/75" />
                    </div>
                    <h2
                      data-testid="bride-and-groom-heading"
                      className="font-editorial font-medium text-[24px] sm:text-[36px] lg:text-[42px] leading-[1.14] tracking-[-0.01em] text-[#4D0A14] text-balance max-w-[330px] sm:max-w-[660px] mx-auto"
                    >
                      But first, an introduction to{' '}
                      <span className="italic font-normal text-[#8E1D28]">Us</span>
                    </h2>
                    <AlpanaDivider className="w-28 sm:w-40 mx-auto mt-1.5 sm:mt-2 text-[#C89D54]/85" />
                  </div>
                </RevealFromSide>
              </div>

              <div className="flex-1 min-h-0 w-full flex items-center justify-center">
                {/* Desktop: Commanding Groom (LEFT), Scaled Sacred Yagya Bonfire (CENTER), Commanding Bride (RIGHT) */}
                <div className="hidden md:grid grid-cols-[minmax(145px,270px)_minmax(110px,195px)_minmax(145px,270px)] lg:grid-cols-[minmax(190px,310px)_minmax(150px,230px)_minmax(190px,310px)] xl:grid-cols-[minmax(270px,380px)_minmax(210px,290px)_minmax(270px,380px)] justify-center items-end gap-2 lg:gap-4 xl:gap-6 w-full max-h-full">
                  <div
                    data-parallax-section="bride-and-groom"
                    data-parallax-speed="0.22"
                    data-parallax-max="64"
                    className="flex justify-center"
                  >
                    <RevealFromSide
                      from="left"
                      delayMs={140}
                      durationMs={860}
                      forceVisible={showCoupleAmbient}
                      className="w-full"
                    >
                      <CoupleSideFigure
                        side="groom"
                        name="Saptarshi"
                        parentage={GROOM_PARENTAGE}
                        animate={showCoupleAmbient}
                      />
                    </RevealFromSide>
                  </div>

                  <div
                    data-parallax-section="bride-and-groom"
                    data-parallax-speed="0.12"
                    data-parallax-max="40"
                    className="flex flex-col items-center justify-end pb-[96px] lg:pb-[104px]"
                  >
                    <RevealFromSide
                      from="up"
                      delayMs={230}
                      durationMs={820}
                      forceVisible={showCoupleAmbient}
                    >
                      <SacredYagyaBonfire
                        animate={showCoupleAmbient}
                        testId="desktop-yagya-bonfire"
                        className="h-[clamp(170px,28dvh,275px)] w-auto aspect-[110/148]"
                      />
                    </RevealFromSide>
                  </div>

                  <div
                    data-parallax-section="bride-and-groom"
                    data-parallax-speed="0.22"
                    data-parallax-max="64"
                    className="flex justify-center"
                  >
                    <RevealFromSide
                      from="right"
                      delayMs={140}
                      durationMs={860}
                      forceVisible={showCoupleAmbient}
                      className="w-full"
                    >
                      <CoupleSideFigure
                        side="bride"
                        name="Medha"
                        parentage={BRIDE_PARENTAGE}
                        animate={showCoupleAmbient}
                      />
                    </RevealFromSide>
                  </div>
                </div>

                {/* Mobile: Sacred Yagya Bonfire grounded between scaled Groom & Bride without overflow */}
                <div className="flex md:hidden items-center justify-center w-full max-w-[440px] mx-auto max-h-full">
                  <div
                    data-parallax-section="bride-and-groom"
                    data-parallax-speed="0.18"
                    data-parallax-max="48"
                    className="grid grid-cols-[minmax(0,1fr)_96px_minmax(0,1fr)] sm:grid-cols-[minmax(0,1fr)_124px_minmax(0,1fr)] items-start gap-0 sm:gap-1.5 w-full"
                  >
                    <RevealFromSide
                      from="left"
                      delayMs={140}
                      durationMs={820}
                      forceVisible={showCoupleAmbient}
                      className="w-full min-w-0"
                    >
                      <CoupleSideFigure
                        side="groom"
                        name="Saptarshi"
                        parentage={GROOM_PARENTAGE}
                        animate={showCoupleAmbient}
                      />
                    </RevealFromSide>

                    <div className="h-[clamp(184px,min(39dvh,88vw),340px)] sm:h-[clamp(225px,44dvh,390px)] flex items-end justify-center pb-1.5 overflow-visible">
                      <RevealFromSide
                        from="up"
                        delayMs={220}
                        durationMs={780}
                        forceVisible={showCoupleAmbient}
                      >
                        <SacredYagyaBonfire
                          animate={showCoupleAmbient}
                          testId="mobile-yagya-bonfire"
                          className="h-[clamp(112px,17.5dvh,172px)] w-auto aspect-[110/148]"
                        />
                      </RevealFromSide>
                    </div>

                    <RevealFromSide
                      from="right"
                      delayMs={140}
                      durationMs={820}
                      forceVisible={showCoupleAmbient}
                      className="w-full min-w-0"
                    >
                      <CoupleSideFigure
                        side="bride"
                        name="Medha"
                        parentage={BRIDE_PARENTAGE}
                        animate={showCoupleAmbient}
                      />
                    </RevealFromSide>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* SCENE 2 — MEMORY LANE (DEDICATED CAROUSEL SHOWCASE) */}
        <section
          id="us-through-the-years"
          ref={(el) => {
            sheetRefs.current['us-through-the-years'] = el;
          }}
          data-cinema-scene="us-through-the-years"
          data-cascade-section="us-through-the-years"
          data-testid="us-through-the-years-section"
          aria-label="And a minor detour down the memory lane"
          style={{ zIndex: 12, opacity: 0, visibility: 'hidden', pointerEvents: 'none' }}
          className="absolute inset-0 overflow-hidden bg-[radial-gradient(circle_at_center,#FFF8DE_0%,#FDF3D0_60%,#F7E7B8_100%)]"
        >
          {/* Delicate antique-gold hairline museum frame */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-3 sm:inset-6 border border-[#DFBE7B]/35"
          >
            <CornerBracket position="tl" className="w-8 h-8 sm:w-11 sm:h-11 text-[#C89D54]/70 absolute -top-1 -left-1" />
            <CornerBracket position="tr" className="w-8 h-8 sm:w-11 sm:h-11 text-[#C89D54]/70 absolute -top-1 -right-1" />
            <CornerBracket position="bl" className="w-8 h-8 sm:w-11 sm:h-11 text-[#C89D54]/70 absolute -bottom-1 -left-1" />
            <CornerBracket position="br" className="w-8 h-8 sm:w-11 sm:h-11 text-[#C89D54]/70 absolute -bottom-1 -right-1" />
          </div>

          <div
            data-parallax-section="us-through-the-years"
            data-parallax-speed="-0.28"
            data-parallax-max="84"
            className="pointer-events-none absolute inset-0"
          >
            {showStoryAmbient && <StudioFloatingSparkles contained subtle />}
          </div>

          <div
            ref={(el) => {
              scrollerRefs.current['us-through-the-years'] = el;
            }}
            data-scene-scroller="us-through-the-years"
            className="relative z-10 w-full h-full overflow-y-auto [@media(min-width:768px)_and_(min-height:580px)]:overflow-y-hidden overflow-x-hidden overscroll-y-none"
          >
            <div
              ref={(el) => {
                stageRefs.current['us-through-the-years'] = el;
              }}
              className="w-full max-w-[920px] mx-auto min-h-full [@media(min-width:768px)_and_(min-height:580px)]:h-full overflow-x-hidden overflow-y-clip px-4 sm:px-6 md:px-[104px] lg:px-[118px] pt-12 sm:pt-12 md:pt-[58px] [@media(max-height:760px)]:pt-8 [@media(max-height:680px)]:pt-6 pb-[64px] md:pb-7 [@media(max-height:760px)]:md:pb-4 [@media(max-height:680px)]:md:pb-3 flex flex-col items-center"
            >
              <div
                data-parallax-section="us-through-the-years"
                data-parallax-speed="0.12"
                data-parallax-max="36"
                className="w-full max-w-[920px] mx-auto text-center mb-2 sm:mb-3 lg:mb-4 shrink-0 px-2"
              >
                <RevealFromSide
                  from="left"
                  delayMs={40}
                  durationMs={760}
                  forceVisible={showStoryAmbient}
                >
                  <div className="flex flex-col items-center">
                    <div
                      aria-hidden="true"
                      className="inline-flex items-center justify-center gap-3 sm:gap-4 mb-1.5 sm:mb-2"
                    >
                      <span className="w-10 sm:w-14 h-px bg-gradient-to-r from-transparent to-[#C89D54]/75" />
                      <LotusEmblem className="w-7 h-4 sm:w-8 sm:h-4.5 text-[#C89D54]/90 shrink-0" />
                      <span className="w-10 sm:w-14 h-px bg-gradient-to-l from-transparent to-[#C89D54]/75" />
                    </div>
                    <h2
                      data-testid="memory-lane-heading"
                      className="font-editorial font-medium text-[24px] sm:text-[36px] lg:text-[42px] leading-[1.14] tracking-[-0.01em] text-[#4D0A14] text-balance max-w-[330px] sm:max-w-[660px] mx-auto"
                    >
                      And a minor detour down{' '}
                      <span className="italic font-normal text-[#8E1D28]">The Memory Lane</span>
                    </h2>
                    <AlpanaDivider className="w-28 sm:w-40 mx-auto mt-1.5 sm:mt-2 text-[#C89D54]/85" />
                  </div>
                </RevealFromSide>
              </div>

              <div
                data-parallax-section="us-through-the-years"
                data-parallax-speed="0.06"
                data-parallax-max="24"
                className="flex-1 min-h-0 w-full flex items-center justify-center"
              >
                <RevealFromSide
                  from="right"
                  delayMs={140}
                  durationMs={840}
                  forceVisible={showStoryAmbient}
                  className="w-full"
                  innerClassName="w-full flex justify-center"
                >
                  <StoryYearCarousel autoPlay={showStoryAmbient} />
                </RevealFromSide>
              </div>
            </div>
          </div>
        </section>

        {/* SCENES 3..(3+K-1) — THE CELEBRATIONS: VERTICAL PORTRAIT SHOWCASE PER EVENT */}
        {eventDetails.map((ev, index) => {
          const sceneId = `celebration-${index}`;
          const sceneIdx = firstCelebrationSceneIndex + index;
          const directionsState = getEventDirectionsState(ev, isMobileDevice);
          const isThisEventActive = activeSceneIndex === sceneIdx;
          const watermarkOnLeft = index % 2 === 0;

          return (
            <section
              key={ev.id}
              id={index === 0 ? 'the-celebrations' : sceneId}
              ref={(el) => {
                sheetRefs.current[sceneId] = el;
              }}
              data-cinema-scene={sceneId}
              data-cascade-section="the-celebrations"
              data-testid={index === 0 ? 'celebrations-section' : `celebration-scene-${ev.id}`}
              aria-label={`Celebration: ${ev.title}`}
              style={{
                zIndex: 10 + sceneIdx,
                opacity: 0,
                visibility: 'hidden',
                pointerEvents: 'none',
              }}
              className="absolute inset-0 overflow-hidden bg-[radial-gradient(circle_at_center,#FFF8DE_0%,#FDF3D0_60%,#F7E7B8_100%)]"
            >
              {/* Museum hairline border & corner accents */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-3 sm:inset-6 border border-[#DFBE7B]/35"
              >
                <CornerBracket position="tl" className="w-8 h-8 sm:w-11 sm:h-11 text-[#C89D54]/75 absolute -top-1 -left-1" />
                <CornerBracket position="tr" className="w-8 h-8 sm:w-11 sm:h-11 text-[#C89D54]/75 absolute -top-1 -right-1" />
                <CornerBracket position="bl" className="w-8 h-8 sm:w-11 sm:h-11 text-[#C89D54]/75 absolute -bottom-1 -left-1" />
                <CornerBracket position="br" className="w-8 h-8 sm:w-11 sm:h-11 text-[#C89D54]/75 absolute -bottom-1 -right-1" />
              </div>

              {/* Ambient golden sparkles only while active */}
              {showCelebrationsAmbient && isThisEventActive && (
                <StudioFloatingSparkles contained subtle />
              )}

              {/* Subtle background Alpana watermark moving at deep parallax */}
              <div
                data-parallax-section={sceneId}
                data-parallax-speed="-0.32"
                data-parallax-max="100"
                aria-hidden="true"
                className={`pointer-events-none absolute top-1/2 -mt-[230px] w-[460px] h-[460px] ${
                  watermarkOnLeft ? '-left-32' : '-right-32'
                }`}
              >
                <AlpanaMandala className="w-full h-full text-[#C89D54]/14" />
              </div>

              <div
                ref={(el) => {
                  scrollerRefs.current[sceneId] = el;
                }}
                data-scene-scroller={sceneId}
                className="relative z-10 w-full h-full overflow-hidden overscroll-y-none"
              >
                <div
                  ref={(el) => {
                    stageRefs.current[sceneId] = el;
                  }}
                  className={`w-full ${
                    ev.combinedSides ? 'max-w-4xl' : 'max-w-2xl'
                  } mx-auto h-full overflow-hidden flex flex-col justify-center px-3 sm:px-6 md:px-[116px] lg:px-[132px] pt-[34px] sm:pt-[44px] pb-[106px] md:pb-[58px]`}
                >
                  <div
                    data-parallax-section={sceneId}
                    data-parallax-speed="0.14"
                    data-parallax-max="42"
                    className="w-full h-full min-h-0 flex items-center justify-center"
                  >
                    <RevealFromSide
                      from={index % 2 === 0 ? 'left' : 'right'}
                      delayMs={60}
                      durationMs={740}
                      forceVisible={isThisEventActive}
                      className="w-full h-full min-h-0"
                      innerClassName="w-full h-full min-h-0 flex items-center justify-center"
                    >
                      <article
                        data-testid={`timeline-event-${ev.id}`}
                        data-event-side={ev.resolvedSide}
                        className={`w-full h-full max-h-[780px] min-h-0 ${
                          ev.combinedSides
                            ? 'max-w-[440px] sm:max-w-[660px] lg:max-w-[680px] xl:max-w-[740px] px-3 py-2.5 sm:px-6 sm:py-4'
                            : 'max-w-[420px] sm:max-w-[480px] px-4 py-3 sm:px-6 sm:py-4'
                        } rounded-2xl border border-[#DFBE7B]/85 bg-[#FFF9E2]/96 shadow-[0_18px_48px_rgba(127,25,36,0.10)] text-center select-text flex flex-col items-center`}
                      >
                      {/* 1. Event Title & Date/Time Header */}
                      <div className="shrink-0 w-full">
                        <h3
                          data-testid={`event-title-${ev.id}`}
                          className="font-editorial text-[24px] sm:text-[32px] lg:text-[34px] font-medium text-[#4D0A14] leading-[1.06] tracking-tight text-balance"
                        >
                          {ev.title}
                        </h3>
                        {(() => {
                          const sideBadgeLabel = getEventSideHeaderLabel(ev);
                          return (
                            <p
                              data-testid={`event-datetime-${ev.id}`}
                              className="mt-1 text-[11.5px] sm:text-[13px] text-[#4C373A] leading-snug tabular-nums"
                            >
                              <span
                                data-testid={`event-date-${ev.id}`}
                                className="font-semibold text-[#7F1924]"
                              >
                                {ev.dateLabel}
                              </span>
                              <span
                                aria-hidden="true"
                                className="mx-1.5 text-[#C89D54]"
                              >
                                |
                              </span>
                              <span className="text-[#4C373A]">{ev.timeLabel}</span>
                              {sideBadgeLabel && (
                                <>
                                  <span
                                    aria-hidden="true"
                                    className="mx-1.5 text-[#C89D54]"
                                  >
                                    |
                                  </span>
                                  <span
                                    data-testid={`event-header-side-${ev.id}`}
                                    className="font-medium text-[#7F1924]"
                                  >
                                    {sideBadgeLabel}
                                  </span>
                                </>
                              )}
                            </p>
                          );
                        })()}
                      </div>

                      {ev.combinedSides ? (
                        <>
                          {/* 2. Generic/Combined Mode: Both Bride's & Groom's Videos, Locations & Directions aligned identically across rows */}
                          <div
                            data-testid={`event-combined-sides-${ev.id}`}
                            className="mt-2 sm:mt-3 flex-1 min-h-0 w-full grid grid-cols-2 grid-rows-[auto_minmax(0,1fr)_auto_auto] gap-x-2 sm:gap-x-5"
                          >
                            {(
                              [ev.combinedSides.bride, ev.combinedSides.groom] as const
                            ).map((sideData) => (
                              <div
                                key={sideData.side}
                                data-testid={`event-side-panel-${ev.id}-${sideData.side}`}
                                className="row-span-4 grid grid-rows-subgrid items-center justify-items-center rounded-xl border border-[#E6D194]/80 bg-[#FFFDF0]/90 px-2 py-2 sm:px-3.5 sm:py-3 min-h-0"
                              >
                                <p className="text-[10px] sm:text-[11px] font-semibold tracking-[0.14em] uppercase text-[#9E2A2B] pb-1.5">
                                  {sideData.sideLabel}
                                </p>

                                <div className="w-full h-full min-h-0">
                                  <EventVerticalMediaFrame
                                    event={ev}
                                    isActive={isThisEventActive}
                                    videoSrcOverride={sideData.videoSrc}
                                    sideLabel={sideData.sideLabel}
                                    testId={`event-video-frame-${ev.id}-${sideData.side}`}
                                    compact
                                  />
                                </div>

                                <div
                                  data-testid={`event-location-${ev.id}-${sideData.side}`}
                                  className="w-full min-h-[42px] sm:min-h-[38px] pt-1.5 sm:pt-2 flex flex-col justify-center text-center leading-tight"
                                >
                                  <p className="text-[11px] sm:text-[13px] font-semibold text-[#7F1924] leading-tight">
                                    {sideData.venueName}
                                  </p>
                                  <p className="mt-0.5 text-[10px] sm:text-xs text-[#6B5457] leading-tight">
                                    {sideData.venueAddress}
                                  </p>
                                </div>

                                <a
                                  href={
                                    resolveDeviceDirectionsUrl(
                                      sideData,
                                      isMobileDevice
                                    ) ?? sideData.directionsUrl
                                  }
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  aria-label={`Get Directions for ${ev.title} (${sideData.sideLabel})`}
                                  data-testid={`event-directions-${ev.id}-${sideData.side}`}
                                  className="mt-1.5 sm:mt-2 w-full inline-flex items-center justify-center gap-1 min-h-[34px] sm:min-h-[38px] rounded-md bg-[#9E2A2B] px-2 sm:px-3 py-1.5 text-[9.5px] sm:text-[11px] font-semibold tracking-[0.06em] sm:tracking-[0.12em] uppercase text-[#FAF5EC] hover:bg-[#7F1924] transition-colors whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-[#DFBE7B]"
                                >
                                  <Navigation
                                    className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0"
                                    aria-hidden="true"
                                  />
                                  Directions
                                </a>
                              </div>
                            ))}
                          </div>

                          {/* 3. Centered Event/Dresscode details Button */}
                          <div className="shrink-0 mt-2 sm:mt-3 w-full max-w-[300px]">
                            <button
                              type="button"
                              onClick={() => setKnowMoreEventId(ev.id)}
                              data-testid={`event-details-${ev.id}`}
                              aria-label={`Event/Dresscode details for ${ev.title}`}
                              className="w-full inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-[44px] rounded-md border border-[#DFBE7B] bg-[#FDF3D0] px-3.5 py-2 text-[10px] sm:text-[11px] font-semibold tracking-[0.06em] sm:tracking-[0.08em] uppercase text-[#4C373A] hover:border-[#9E2A2B]/50 hover:bg-[#F9E8AE] hover:text-[#4D0A14] transition-colors cursor-pointer whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-[#9E2A2B]"
                            >
                              <Info
                                className="w-3.5 h-3.5 text-[#9E2A2B] shrink-0"
                                aria-hidden="true"
                              />
                              Event/Dresscode details
                            </button>
                          </div>
                        </>
                      ) : (
                        <>
                          {/* 2. Maximized Vertical 9:16 Video Frame (fills remaining viewport height) */}
                          <div className="mt-2 sm:mt-2.5 flex-1 min-h-0 w-full">
                            <EventVerticalMediaFrame
                              event={ev}
                              isActive={isThisEventActive}
                            />
                          </div>

                          {/* 3. Location */}
                          <div
                            data-testid={`event-location-${ev.id}`}
                            className="shrink-0 mt-2 sm:mt-2.5 pt-2 w-full border-t border-[#E6D194]/70 text-center leading-snug"
                          >
                            <p
                              data-testid={`event-venue-name-${ev.id}`}
                              className="text-[13px] sm:text-sm font-semibold text-[#7F1924]"
                            >
                              {ev.venueName}
                            </p>
                            {ev.venueAddress && (
                              <p
                                data-testid={`event-venue-address-${ev.id}`}
                                className="text-[11.5px] sm:text-xs text-[#6B5457]"
                              >
                                {ev.venueAddress}
                              </p>
                            )}
                          </div>

                          {/* 4. Get Directions (or Disabled Location TBD) + Event/Dresscode details */}
                          <div className="shrink-0 mt-2 sm:mt-2.5 w-full max-w-[400px] grid grid-cols-[minmax(0,0.88fr)_minmax(0,1.12fr)] sm:grid-cols-2 gap-2 sm:gap-2.5">
                            {directionsState.disabled ? (
                              <button
                                type="button"
                                disabled
                                aria-disabled="true"
                                title={directionsState.tooltip}
                                aria-label="Get Directions — Location TBD"
                                data-testid={`event-directions-${ev.id}`}
                                className="inline-flex items-center justify-center gap-1.5 min-h-[42px] sm:min-h-[44px] rounded-md border border-[#D4CBB3] bg-[#E8E1CC] px-2.5 sm:px-3 py-2 text-[10px] sm:text-[10.5px] font-semibold tracking-[0.06em] sm:tracking-[0.1em] uppercase text-[#8A7C72] opacity-80 cursor-not-allowed whitespace-nowrap"
                              >
                                <MapPinOff
                                  className="w-3.5 h-3.5 shrink-0"
                                  aria-hidden="true"
                                />
                                {directionsState.label}
                              </button>
                            ) : (
                              <a
                                href={directionsState.href!}
                                target="_blank"
                                rel="noopener noreferrer"
                                data-testid={`event-directions-${ev.id}`}
                                className="inline-flex items-center justify-center gap-1.5 min-h-[42px] sm:min-h-[44px] rounded-md bg-[#9E2A2B] px-2.5 sm:px-3 py-2 text-[10px] sm:text-[10.5px] font-semibold tracking-[0.06em] sm:tracking-[0.1em] uppercase text-[#FAF5EC] hover:bg-[#7F1924] transition-colors whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-[#DFBE7B]"
                              >
                                <Navigation
                                  className="w-3.5 h-3.5 shrink-0"
                                  aria-hidden="true"
                                />
                                {directionsState.label}
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => setKnowMoreEventId(ev.id)}
                              data-testid={`event-details-${ev.id}`}
                              aria-label={`Event/Dresscode details for ${ev.title}`}
                              className="inline-flex items-center justify-center gap-1.5 min-h-[42px] sm:min-h-[44px] rounded-md border border-[#DFBE7B] bg-[#FDF3D0] px-2.5 sm:px-3 py-1.5 text-[9.5px] sm:text-[10.5px] font-semibold tracking-[0.04em] sm:tracking-[0.06em] leading-[1.2] uppercase text-[#4C373A] hover:border-[#9E2A2B]/50 hover:bg-[#F9E8AE] hover:text-[#4D0A14] transition-colors cursor-pointer text-center focus:outline-none focus-visible:ring-2 focus-visible:ring-[#9E2A2B]"
                            >
                              <Info
                                className="w-3.5 h-3.5 text-[#9E2A2B] shrink-0"
                                aria-hidden="true"
                              />
                              <span>Event/Dresscode details</span>
                            </button>
                          </div>

                          {/* 5. Dedicated RSVP CTA — EXCLUSIVELY on Mehendi / Cocktail */}
                          {isMehendiCocktailEvent(ev.id) && (
                            <div className="shrink-0 mt-2 w-full max-w-[400px]">
                              <button
                                type="button"
                                onClick={handleOpenMehendiRsvp}
                                data-testid="mehendi-rsvp-button"
                                className="w-full inline-flex items-center justify-center gap-2 min-h-[42px] sm:min-h-[44px] rounded-md bg-[#4D0A14] border border-[#DFBE7B]/80 px-3.5 py-2 text-[10.5px] sm:text-[11px] font-semibold tracking-[0.14em] uppercase text-[#FAF5EC] shadow-[0_8px_20px_rgba(77,10,20,0.18)] hover:bg-[#63111D] transition-colors cursor-pointer whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-[#DFBE7B]"
                              >
                                <ClipboardCheck
                                  className="w-3.5 h-3.5 text-[#DFBE7B] shrink-0"
                                  aria-hidden="true"
                                />
                                <span>
                                  {hasSavedMehendiRsvp
                                    ? 'Update RSVP'
                                    : 'RSVP for Mehendi / Cocktail'}
                                </span>
                              </button>

                              {rsvpSavedMessage && (
                                <div
                                  role="status"
                                  data-testid="mehendi-rsvp-saved-banner"
                                  className="mt-1.5 flex items-center justify-center gap-1.5 rounded-md border border-[#1E5E3E]/30 bg-[#1E5E3E]/10 px-2.5 py-1 text-[11px] font-medium text-[#1E5E3E]"
                                >
                                  <CheckCircle2
                                    className="w-3.5 h-3.5 shrink-0"
                                    aria-hidden="true"
                                  />
                                  <span>{rsvpSavedMessage}</span>
                                </div>
                              )}
                            </div>
                          )}
                        </>
                      )}
                      </article>
                    </RevealFromSide>
                  </div>
                </div>
              </div>
            </section>
          );
        })}

        {/* SHARED FIXED CELEBRATIONS CHROME — stays locked across all celebrations while cards change */}
        {eventDetails.length > 0 && firstCelebrationSceneIndex >= 0 && (
          <div
            ref={celebrationsChromeRef}
            data-testid="celebrations-fixed-chrome"
            style={{
              zIndex: 25,
              opacity: 0,
              visibility: 'hidden',
            }}
            className="pointer-events-none absolute inset-0 flex flex-col justify-between"
          >
            {/* Fixed Top Editorial Chapter Header */}
            <div
              data-testid="celebrations-fixed-header"
              className="shrink-0 mx-4 sm:mx-16 md:mx-[108px] lg:mx-[122px] pt-2.5 sm:pt-3.5 pb-1 px-2 flex items-center justify-center bg-gradient-to-b from-[#FDF3D0]/95 via-[#FDF3D0]/80 to-transparent"
            >
              <h2 className="text-[11px] sm:text-xs font-semibold tracking-[0.28em] uppercase text-[#9E2A2B] whitespace-nowrap shrink-0">
                The Celebrations
              </h2>
            </div>

            {/* Fixed Bottom Centered Event Numberline / Chapter Switcher */}
            {eventDetails.length > 1 ? (
              <div className="shrink-0 flex justify-center mx-4 sm:mx-12 md:mx-[108px] lg:mx-[122px] px-2 mb-[58px] md:mb-3.5 pt-1 pb-0.5 bg-gradient-to-t from-[#FDF3D0]/90 via-[#FDF3D0]/65 to-transparent">
                <div
                  ref={celebrationsNumberlineRef}
                  data-testid="celebrations-fixed-numberline"
                  data-active-celebration-index={displayedCelebrationIndex}
                  style={{ pointerEvents: 'none' }}
                  className="inline-flex items-center justify-center gap-1 sm:gap-3 max-w-full"
                >
                  <button
                    type="button"
                    onClick={() =>
                      jumpToSceneIndex(
                        displayedCelebrationIndex > 0
                          ? firstCelebrationSceneIndex + displayedCelebrationIndex - 1
                          : firstCelebrationSceneIndex + eventDetails.length - 1
                      )
                    }
                    aria-label="Previous celebration"
                    className="inline-flex items-center justify-center w-8 h-8 rounded-full border border-[#DFBE7B] bg-[#FFF9E2]/95 text-[#4D0A14] hover:bg-[#4D0A14] hover:text-[#FAF5EC] transition-colors cursor-pointer shrink-0 shadow-xs"
                  >
                    <ChevronLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
                  </button>

                  <div
                    role="tablist"
                    aria-label="Celebration schedule"
                    className="flex items-center gap-0.5 sm:gap-1.5 rounded-full border border-[#DFBE7B]/80 bg-[#FFF9E2]/95 px-1 sm:px-2 py-1 shadow-xs overflow-x-auto max-w-full"
                  >
                    {eventDetails.map((tabEv, tabIdx) => {
                      const selected = tabIdx === displayedCelebrationIndex;
                      return (
                        <button
                          key={tabEv.id}
                          type="button"
                          role="tab"
                          aria-selected={selected}
                          onClick={() =>
                            jumpToSceneIndex(firstCelebrationSceneIndex + tabIdx)
                          }
                          className={`rounded-full px-2 sm:px-3 py-1 text-[10px] sm:text-[11px] font-medium tracking-[0.06em] whitespace-nowrap transition-colors cursor-pointer shrink-0 ${
                            selected
                              ? 'bg-[#4D0A14] text-[#FAF5EC] shadow-xs'
                              : 'text-[#6B5457] hover:text-[#4D0A14] hover:bg-[#FDF3D0]'
                          }`}
                        >
                          <span className="hidden md:inline">{tabEv.tabTitle}</span>
                          <span className="md:hidden tabular-nums">
                            {String(tabIdx + 1).padStart(2, '0')}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      jumpToSceneIndex(
                        displayedCelebrationIndex < eventDetails.length - 1
                          ? firstCelebrationSceneIndex + displayedCelebrationIndex + 1
                          : firstCelebrationSceneIndex
                      )
                    }
                    aria-label="Next celebration"
                    className="inline-flex items-center justify-center w-8 h-8 rounded-full border border-[#DFBE7B] bg-[#FFF9E2]/95 text-[#4D0A14] hover:bg-[#4D0A14] hover:text-[#FAF5EC] transition-colors cursor-pointer shrink-0 shadow-xs"
                  >
                    <ChevronRight className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ) : (
              <div className="h-2 shrink-0" aria-hidden="true" />
            )}
          </div>
        )}

        {/* SCENE N-2 — CLOSING BLESSING & FAMILY PORTRAIT (FINAL SCENE ONLY IF NO COUNTDOWN) */}
        <div
          id="closing"
          ref={(el) => {
            sheetRefs.current.closing = el;
          }}
          data-cinema-scene="closing"
          data-cascade-section="closing"
          data-testid="closing-blessing-slide"
          aria-label="Closing Blessings"
          style={{
            zIndex: 10 + Math.max(0, closingSceneIndex),
            opacity: 0,
            visibility: 'hidden',
            pointerEvents: 'none',
          }}
          className="absolute inset-0 overflow-hidden bg-[radial-gradient(circle_at_center,#FFF8DE_0%,#FDF3D0_60%,#F7E7B8_100%)]"
        >
          {showClosingAmbient && <StudioFloatingSparkles contained subtle />}

          <div
            data-parallax-section="closing"
            data-parallax-speed="-0.32"
            data-parallax-max="96"
            className="pointer-events-none absolute inset-0 flex items-center justify-center"
          >
            <AlpanaMandala className="w-[460px] h-[460px] sm:w-[620px] sm:h-[620px] text-[#C89D54]/14" />
          </div>

          <div
            ref={(el) => {
              scrollerRefs.current.closing = el;
            }}
            data-scene-scroller="closing"
            className="relative z-10 w-full h-full overflow-hidden overscroll-y-none"
          >
            <div
              ref={(el) => {
                stageRefs.current.closing = el;
              }}
              className={`w-full h-full overflow-hidden ${
                hasCountdownScene
                  ? 'flex flex-col'
                  : 'grid grid-rows-[minmax(0,1fr)_auto]'
              }`}
            >
              <div className="relative flex-1 min-h-0 overflow-y-auto overflow-x-hidden flex flex-col px-4 sm:px-8 md:px-[116px] lg:px-[132px] pt-12 pb-[68px] md:pt-7 md:pb-6 [@media(max-height:830px)]:md:pt-5 [@media(max-height:830px)]:md:pb-4 [@media(max-height:740px)]:md:pt-4 [@media(max-height:740px)]:md:pb-3 [@media(max-width:767px)_and_(max-height:700px)]:pt-7 [@media(max-width:767px)_and_(max-height:700px)]:pb-[58px] text-center">
                {/* Delicate antique-gold hairline museum frame */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-3 sm:inset-5 border border-[#DFBE7B]/35"
                />
                <div className="relative z-10 w-full max-w-3xl mx-auto my-auto">
                  {/* Heartfelt Closing Blessing */}
                  <div
                    data-parallax-section="closing"
                    data-parallax-speed="0.22"
                    data-parallax-max="60"
                  >
                    <RevealFromSide
                      from="right"
                      delayMs={100}
                      durationMs={840}
                      forceVisible={showClosingAmbient}
                    >
                      <LotusEmblem className="w-12 h-8 sm:w-15 sm:h-9 [@media(max-height:830px)]:sm:w-12 [@media(max-height:830px)]:sm:h-7 [@media(max-height:740px)]:w-10 [@media(max-height:740px)]:h-6 [@media(max-height:700px)]:w-8 [@media(max-height:700px)]:h-5 mx-auto text-[#C89D54]" />
                      <p className="mt-2 sm:mt-2.5 [@media(max-height:740px)]:mt-1.5 [@media(max-height:700px)]:mt-1 font-editorial italic text-[23px] sm:text-[31px] lg:text-[36px] [@media(max-height:830px)]:lg:text-[32px] [@media(max-height:740px)]:text-[22px] [@media(max-height:700px)]:text-[16.5px] text-[#4C373A] leading-snug text-balance">
                        Please grace us with your presence at the celebrations.
                      </p>
                      <p className="mt-1 sm:mt-1.5 [@media(max-height:740px)]:mt-0.5 font-editorial italic text-[23px] sm:text-[31px] lg:text-[36px] [@media(max-height:830px)]:lg:text-[32px] [@media(max-height:740px)]:text-[22px] [@media(max-height:700px)]:text-[16.5px] text-[#4C373A] leading-snug text-balance">
                        Your presence is the greatest blessing.
                      </p>

                      <AlpanaDivider className="w-44 sm:w-60 mx-auto my-2.5 sm:my-3.5 [@media(max-height:830px)]:sm:my-2.5 [@media(max-height:740px)]:my-2 [@media(max-height:700px)]:my-1 text-[#C89D54]" />

                      <p className="text-[11px] sm:text-[13px] [@media(max-height:700px)]:text-[9.5px] font-medium tracking-[0.28em] uppercase text-[#8E7679]">
                        With love &amp; regards
                      </p>

                      <FamilyPortraitFigure animate={showClosingAmbient} />

                      <p
                        data-testid="closing-family-signature"
                        className="mt-2.5 sm:mt-3 [@media(max-height:830px)]:sm:mt-2 [@media(max-height:740px)]:mt-1.5 [@media(max-height:700px)]:mt-1 font-editorial text-[26px] sm:text-[36px] lg:text-[42px] [@media(max-height:830px)]:lg:text-[36px] [@media(max-height:740px)]:text-[26px] [@media(max-height:700px)]:text-[20px] font-medium text-[#4D0A14] leading-tight"
                      >
                        The Bhattacharya and Kundu Family
                      </p>

                      <p className="mt-1 [@media(max-height:700px)]:mt-0.5 text-xs [@media(max-height:700px)]:text-[10.5px] sm:text-[14px] font-medium tracking-[0.2em] text-[#8E7679]">
                        #MedhaWedsSaptarshi
                      </p>
                    </RevealFromSide>

                    <RevealFromSide
                      from="up"
                      delayMs={200}
                      durationMs={780}
                      forceVisible={showClosingAmbient}
                    >
                      {/* Side-by-Side Family Contact Buttons: Bhattacharya Family (Left) & Kundu Family (Right) */}
                      <div
                        data-testid="family-contact-buttons"
                        className="mt-3.5 sm:mt-4 [@media(max-height:830px)]:sm:mt-3 [@media(max-height:740px)]:mt-2.5 [@media(max-height:700px)]:mt-1.5 grid grid-cols-2 gap-2 sm:gap-4 max-w-xl mx-auto"
                      >
                        <button
                          type="button"
                          onClick={() => setActiveContactFamily('bhattacharya')}
                          data-testid="contact-bhattacharya-button"
                          className="inline-flex items-center justify-center gap-1.5 sm:gap-2 min-h-[46px] sm:min-h-[48px] [@media(max-height:830px)]:sm:min-h-[44px] [@media(max-height:700px)]:min-h-[34px] [@media(max-height:700px)]:py-1 rounded-xl border border-[#DFBE7B] bg-[#FFF9E2] px-2 sm:px-5 py-2 text-[11px] sm:text-[13px] font-semibold text-[#4D0A14] shadow-xs hover:border-[#9E2A2B]/60 hover:bg-[#F9E8AE] transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#9E2A2B]"
                        >
                          <Phone
                            className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#9E2A2B] shrink-0"
                            aria-hidden="true"
                          />
                          <span className="leading-tight">
                            Contact Bhattacharya Family
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setActiveContactFamily('kundu')}
                          data-testid="contact-kundu-button"
                          className="inline-flex items-center justify-center gap-1.5 sm:gap-2 min-h-[46px] sm:min-h-[48px] [@media(max-height:830px)]:sm:min-h-[44px] [@media(max-height:700px)]:min-h-[34px] [@media(max-height:700px)]:py-1 rounded-xl border border-[#DFBE7B] bg-[#FFF9E2] px-2 sm:px-5 py-2 text-[11px] sm:text-[13px] font-semibold text-[#4D0A14] shadow-xs hover:border-[#9E2A2B]/60 hover:bg-[#F9E8AE] transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#9E2A2B]"
                        >
                          <Phone
                            className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#9E2A2B] shrink-0"
                            aria-hidden="true"
                          />
                          <span className="leading-tight">Contact Kundu Family</span>
                        </button>
                      </div>

                      {!hasCountdownScene && (
                        <div className="mt-4 sm:mt-4.5 [@media(max-height:830px)]:sm:mt-2.5 [@media(max-height:700px)]:mt-1.5 flex justify-center">
                          <button
                            type="button"
                            onClick={() => scrollToSection('hero')}
                            data-testid="back-to-welcome-button"
                            className="inline-flex items-center gap-1.5 rounded-full border border-[#E6D194] bg-[#FFF9E2]/90 px-4 py-1.5 [@media(max-height:700px)]:py-1 sm:px-5 sm:py-1.5 text-[10px] sm:text-[11px] font-semibold tracking-[0.22em] uppercase text-[#6B4A23] hover:border-[#9E2A2B]/45 hover:text-[#4D0A14] transition-colors cursor-pointer"
                          >
                            <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                            Back to the Top
                          </button>
                        </div>
                      )}
                    </RevealFromSide>
                  </div>
                </div>
              </div>

              {/* Thin Royal Maroon Closing Colophon Footer (only on Closing when no Countdown scene) */}
              {!hasCountdownScene && (
                <footer
                  ref={closingFooterRef}
                  data-testid="ai-colophon-footer"
                  className="relative z-30 w-full bg-[radial-gradient(circle_at_center,#74111D_0%,#4D0A14_60%,#34060D_100%)] border-t border-[#DFBE7B]/40 px-3 sm:px-5 pt-1.5 sm:pt-2 pb-[max(0.45rem,env(safe-area-inset-bottom))] text-center text-[10px] sm:text-[11px] leading-[1.35] text-[#FAF5EC]/95"
                >
                  <p className="w-full mx-auto">
                    We both are engineers, yet vibecoded this entire website—even our piano cover got an AI-assisted refinement. And in case you were wondering, this footer was written by AI too. Consistency is key; laziness is a feature.
                  </p>
                </footer>
              )}
            </div>
          </div>
        </div>

        {/* FINAL SCENE — LIVE ROYAL MAROON COUNTDOWN & THIN COLOPHON FOOTER */}
        {countdownTargetEvent && countdownSceneIndex >= 0 && (
          <section
            id="countdown"
            ref={(el) => {
              sheetRefs.current.countdown = el;
            }}
            data-cinema-scene="countdown"
            data-cascade-section="countdown"
            aria-label="Wedding Countdown"
            data-testid="countdown-section"
            style={{
              zIndex: 10 + countdownSceneIndex,
              opacity: 0,
              visibility: 'hidden',
              pointerEvents: 'none',
            }}
            className="absolute inset-0 overflow-hidden bg-[radial-gradient(circle_at_center,#74111D_0%,#4D0A14_65%,#34060D_100%)] text-[#FAF5EC] text-center"
          >
            <div
              data-parallax-section="countdown"
              data-parallax-speed="-0.34"
              data-parallax-max="100"
              className="pointer-events-none absolute -left-24 top-1/2 -mt-36"
            >
              <AlpanaMandala
                className={`w-72 h-72 text-[#DFBE7B]/14 ${
                  activeSectionId === 'countdown' ? 'animate-chakra-cw' : ''
                }`}
              />
            </div>
            <div
              data-parallax-section="countdown"
              data-parallax-speed="-0.22"
              data-parallax-max="80"
              className="pointer-events-none absolute -right-24 top-1/2 -mt-36"
            >
              <AlpanaMandala
                className={`w-72 h-72 text-[#DFBE7B]/14 ${
                  activeSectionId === 'countdown' ? 'animate-chakra-ccw' : ''
                }`}
              />
            </div>

            <div
              ref={(el) => {
                scrollerRefs.current.countdown = el;
              }}
              data-scene-scroller="countdown"
              className="relative z-10 w-full h-full overflow-hidden overscroll-y-none"
            >
              <div
                ref={(el) => {
                  stageRefs.current.countdown = el;
                }}
                className="w-full h-full grid grid-rows-[minmax(0,1fr)_auto] overflow-hidden"
              >
                <div className="relative min-h-0 overflow-y-auto overflow-x-hidden flex flex-col px-5 sm:px-6 md:px-[104px] lg:px-[118px] pt-7 pb-[110px] sm:pt-10 sm:pb-[104px] md:pt-12 md:pb-6 [@media(min-width:768px)_and_(max-height:720px)]:pt-7 [@media(min-width:768px)_and_(max-height:720px)]:pb-4">
                  {/* Delicate antique-gold inset framing above the footer */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-3 sm:inset-6 border border-[#DFBE7B]/20"
                  >
                    <CornerBracket position="tl" className="w-10 h-10 sm:w-14 sm:h-14 text-[#DFBE7B]/85 absolute -top-1 -left-1" />
                    <CornerBracket position="tr" className="w-10 h-10 sm:w-14 sm:h-14 text-[#DFBE7B]/85 absolute -top-1 -right-1" />
                    <CornerBracket position="bl" className="w-10 h-10 sm:w-14 sm:h-14 text-[#DFBE7B]/85 absolute -bottom-1 -left-1" />
                    <CornerBracket position="br" className="w-10 h-10 sm:w-14 sm:h-14 text-[#DFBE7B]/85 absolute -bottom-1 -right-1" />
                  </div>

                  <div className="relative z-10 my-auto w-full max-w-3xl mx-auto">
                    <div
                      data-parallax-section="countdown"
                      data-parallax-speed="0.12"
                      data-parallax-max="36"
                    >
                      <RevealFromSide
                        from="left"
                        delayMs={60}
                        durationMs={780}
                        forceVisible={activeSectionId === 'countdown'}
                      >
                        <p className="text-[10.5px] sm:text-[11px] font-medium tracking-[0.28em] uppercase text-[#DFBE7B]/85">
                          Counting down to
                        </p>
                        <h2
                          data-testid="countdown-target-title"
                          className="mt-1.5 sm:mt-2 font-editorial text-3xl sm:text-5xl font-medium text-[#FAF5EC]"
                        >
                          {countdownTargetEvent.title}
                        </h2>
                        <p
                          data-testid="countdown-target-schedule"
                          className="mt-1 sm:mt-1.5 text-[11px] sm:text-sm tracking-[0.16em] uppercase text-[#EAD29F]/85 tabular-nums"
                        >
                          {countdownTargetEvent.dateLabel} · {countdownTargetEvent.timeLabel} (IST)
                        </p>
                      </RevealFromSide>
                    </div>

                    <div
                      data-parallax-section="countdown"
                      data-parallax-speed="0.22"
                      data-parallax-max="64"
                      className="mt-4 sm:mt-8"
                    >
                      <RevealFromSide
                        from="right"
                        delayMs={150}
                        durationMs={820}
                        forceVisible={activeSectionId === 'countdown'}
                      >
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-6 max-w-xl mx-auto">
                          {[
                            { label: 'Days', value: String(countdown.days) },
                            { label: 'Hours', value: String(countdown.hours).padStart(2, '0') },
                            { label: 'Minutes', value: String(countdown.minutes).padStart(2, '0') },
                            { label: 'Seconds', value: String(countdown.seconds).padStart(2, '0') },
                          ].map((unit) => (
                            <div
                              key={unit.label}
                              className="rounded-xl border border-[#DFBE7B]/35 bg-[#3A070E]/60 px-3 py-3 sm:px-4 sm:py-5 shadow-[0_12px_28px_rgba(16,2,5,0.28)]"
                            >
                              <p className="font-editorial text-3xl sm:text-5xl font-medium text-[#FAF5EC] tabular-nums leading-none">
                                {unit.value}
                              </p>
                              <p className="mt-1.5 sm:mt-2 text-[9.5px] sm:text-[10px] font-medium tracking-[0.24em] uppercase text-[#DFBE7B]/85">
                                {unit.label}
                              </p>
                            </div>
                          ))}
                        </div>
                      </RevealFromSide>
                    </div>

                    {/* Event Selector — strictly scoped to the events this guest is invited to */}
                    {eventDetails.length > 1 && (
                      <div
                        data-parallax-section="countdown"
                        data-parallax-speed="0.14"
                        data-parallax-max="42"
                        className="mt-4 sm:mt-8"
                      >
                        <RevealFromSide
                          from="up"
                          delayMs={240}
                          durationMs={780}
                          forceVisible={activeSectionId === 'countdown'}
                        >
                          <p className="text-[10px] font-medium tracking-[0.26em] uppercase text-[#EAD29F]/75 mb-2 sm:mb-3">
                            Choose celebration
                          </p>
                          <div
                            role="group"
                            aria-label="Choose event to count down to"
                            data-testid="countdown-event-selector"
                            className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2"
                          >
                            {eventDetails.map((ev) => {
                              const isSelected = countdownTargetEvent.id === ev.id;
                              return (
                                <button
                                  key={ev.id}
                                  type="button"
                                  onClick={() => setSelectedCountdownEventId(ev.id)}
                                  aria-pressed={isSelected}
                                  data-testid={`countdown-select-${ev.id}`}
                                  className={`rounded-lg border px-2.5 py-1.5 sm:px-3.5 sm:py-2 text-[11px] sm:text-xs font-medium tracking-wide transition-colors cursor-pointer ${
                                    isSelected
                                      ? 'border-[#DFBE7B] bg-[#DFBE7B] text-[#3A070E] shadow-sm'
                                      : 'border-[#DFBE7B]/40 bg-[#3A070E]/50 text-[#FAF5EC] hover:bg-[#63111D]/80'
                                  }`}
                                >
                                  {ev.title}
                                </button>
                              );
                            })}
                          </div>
                        </RevealFromSide>
                      </div>
                    )}

                    {/* Back to the Top action on the final Countdown scene */}
                    <RevealFromSide
                      from="up"
                      delayMs={300}
                      durationMs={780}
                      forceVisible={activeSectionId === 'countdown'}
                    >
                      <div className="mt-4 sm:mt-7 flex justify-center">
                        <button
                          type="button"
                          onClick={() => scrollToSection('hero')}
                          data-testid="back-to-welcome-button"
                          className="inline-flex items-center gap-1.5 rounded-full border border-[#DFBE7B]/45 bg-[#3A070E]/75 px-4 py-1.5 sm:px-5 text-[10px] sm:text-[11px] font-semibold tracking-[0.22em] uppercase text-[#EAD29F] hover:border-[#DFBE7B] hover:bg-[#5E101B]/85 hover:text-[#FAF5EC] transition-colors cursor-pointer"
                        >
                          <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                          Back to the Top
                        </button>
                      </div>
                    </RevealFromSide>
                  </div>
                </div>

                {/* Thin Royal Maroon Closing Colophon Footer on the final scene */}
                <footer
                  ref={closingFooterRef}
                  data-testid="ai-colophon-footer"
                  className="relative z-30 w-full bg-[#2B040A]/92 border-t border-[#DFBE7B]/35 px-3 sm:px-5 pt-1.5 sm:pt-2 pb-[max(0.45rem,env(safe-area-inset-bottom))] text-center text-[10px] sm:text-[11px] leading-[1.35] text-[#FAF5EC]/95"
                >
                  <p className="w-full mx-auto">
                    We both are engineers, yet vibecoded this entire website—even our piano cover got an AI-assisted refinement. And in case you were wondering, this footer was written by AI too. Consistency is key; laziness is a feature.
                  </p>
                </footer>
              </div>
            </div>
          </section>
        )}
      </div>

      {/* DEDICATED MEHENDI / COCKTAIL RSVP MODAL DIALOG */}
      {mehendiEventDetail && (
        <MehendiRsvpModal
          isOpen={rsvpDialogOpen}
          isGeneric={isGeneric}
          withFamily={invitation.withFamily}
          fixedGuestCount={Math.max(
            1,
            normalizeGuestNames(invitation.guestNames).length
          )}
          configuredMaxHeadcount={invitation.eventHeadcounts?.[MEHENDI_EVENT_ID]}
          invitedGuestNames={normalizeGuestNames(invitation.guestNames)}
          addressedName={addressedName}
          eventTitle={mehendiEventDetail.title}
          eventDateLabel={mehendiEventDetail.dateLabel}
          eventTimeLabel={mehendiEventDetail.timeLabel}
          initialEntry={mehendiEntry}
          submitting={submittingRsvp}
          externalErrors={rsvpErrors}
          onClose={() => setRsvpDialogOpen(false)}
          onSubmit={handleSubmitMehendiRsvp}
        />
      )}
      {/* EVENT DETAILS DIALOG (DESCRIPTION + DRESS CODE) */}
      <EventKnowMoreModal
        event={knowMoreEvent}
        onClose={() => setKnowMoreEventId(null)}
      />

      {/* FAMILY CONTACT DIALOG (KUNDU / BHATTACHARYA) */}
      <FamilyContactModal
        family={activeContactFamily ? FAMILY_CONTACTS[activeContactFamily] : null}
        onClose={() => setActiveContactFamily(null)}
      />
    </div>
  );
};
