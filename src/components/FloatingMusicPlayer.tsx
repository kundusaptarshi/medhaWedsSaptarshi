import React, { useEffect, useRef, useState } from 'react';
import {
  evaluateBackgroundPause,
  evaluateForegroundResume,
  evaluateManualMuteToggle,
} from '../utils/musicVisibility';
import { GramophoneIcon } from './InviteIllustrations';

/**
 * Drop the uploaded wedding soundtrack path here (e.g., '/assets/wedding-music.mp3')
 * once provided. While null, a gentle ambient acoustic chord progression plays via
 * Web Audio API so autoplay, mute, and unmute work seamlessly with zero 404 requests.
 */
const WEDDING_MUSIC_SRC: string | null =
  '/assets/aistudio/Website__1__7a6f43ef.mp3';

interface AmbientEngine {
  start: () => Promise<boolean>;
  pause: () => void;
  setMuted: (muted: boolean) => void;
  dispose: () => void;
}

function createAmbientAudioEngine(): AmbientEngine | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return null;

  let ctx: AudioContext | null = null;
  let masterGain: GainNode | null = null;
  let timerId: number | null = null;
  let step = 0;
  let isMuted = false;

  // Soft warm acoustic arpeggio chords (Cadd9 -> Fmaj7 -> Am7 -> G6)
  const chords = [
    [261.63, 329.63, 392.0, 587.33],
    [174.61, 261.63, 329.63, 440.0],
    [220.0, 261.63, 329.63, 392.0],
    [196.0, 293.66, 329.63, 392.0],
  ];

  const scheduleChord = () => {
    if (!ctx || !masterGain || ctx.state !== 'running') return;
    const notes = chords[step % chords.length];
    step += 1;
    const now = ctx.currentTime;

    notes.forEach((freq, idx) => {
      if (!ctx || !masterGain) return;
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = idx === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.16);

      const startAt = now + idx * 0.16;
      env.gain.setValueAtTime(0.0001, startAt);
      env.gain.linearRampToValueAtTime(0.032 / (idx * 0.35 + 1), startAt + 0.45);
      env.gain.exponentialRampToValueAtTime(0.0001, startAt + 3.4);

      osc.connect(env);
      env.connect(masterGain);
      osc.start(startAt);
      osc.stop(startAt + 3.5);
    });
  };

  const ensureContext = () => {
    if (ctx) return;
    ctx = new AudioCtx();
    masterGain = ctx.createGain();
    masterGain.gain.value = isMuted ? 0 : 0.7;
    masterGain.connect(ctx.destination);
  };

  return {
    async start() {
      try {
        ensureContext();
        if (!ctx) return false;
        if (ctx.state === 'suspended') {
          await ctx.resume();
        }
        if (ctx.state !== 'running') return false;

        if (timerId === null) {
          scheduleChord();
          timerId = window.setInterval(scheduleChord, 3400);
        }
        return true;
      } catch {
        return false;
      }
    },
    pause() {
      if (timerId !== null) {
        window.clearInterval(timerId);
        timerId = null;
      }
      if (ctx && ctx.state === 'running') {
        void ctx.suspend().catch(() => {});
      }
    },
    setMuted(muted: boolean) {
      isMuted = muted;
      if (masterGain && ctx) {
        masterGain.gain.setTargetAtTime(muted ? 0 : 0.7, ctx.currentTime, 0.08);
      }
    },
    dispose() {
      if (timerId !== null) {
        window.clearInterval(timerId);
        timerId = null;
      }
      if (ctx) {
        void ctx.close().catch(() => {});
        ctx = null;
        masterGain = null;
      }
    },
  };
}

export interface FloatingMusicPlayerHandle {
  startPlayback: () => Promise<boolean>;
}

interface FloatingMusicPlayerProps {
  /** Whether to display the floating Gramophone mute/unmute button (hidden on the curtain page). */
  visible?: boolean;
  /** Only attempt autoplay on mount when the curtain is bypassed (e.g., ?autostart=1). */
  autoStart?: boolean;
}

/**
 * Background wedding music controller with a floating vintage Gramophone button.
 * Music stays silent on the curtain stage, begins cleanly when startPlayback()
 * is invoked upon clicking the wax seal, and automatically pauses/resumes on
 * tab switches, browser minimizes, or mobile lock/app switches while respecting
 * manual mute/pause.
 */
export const FloatingMusicPlayer = React.forwardRef<
  FloatingMusicPlayerHandle,
  FloatingMusicPlayerProps
>(({ visible = true, autoStart = false }, ref) => {
  const [isMuted, setIsMuted] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackTriggered, setPlaybackTriggered] = useState(false);
  const [showVolumeHint, setShowVolumeHint] = useState(false);
  const mutedRef = useRef(false);
  const playingRef = useRef(false);
  const wasPlayingBeforeHideRef = useRef(false);
  const pendingResumeGestureRef = useRef(false);
  const disposedRef = useRef(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const engineRef = useRef<AmbientEngine | null>(null);

  useEffect(() => {
    mutedRef.current = isMuted;
  }, [isMuted]);

  useEffect(() => {
    if (!visible || isMuted) {
      setShowVolumeHint(false);
      return;
    }
    setShowVolumeHint(true);
    const timer = window.setTimeout(() => {
      setShowVolumeHint(false);
    }, 5500);
    return () => window.clearTimeout(timer);
  }, [visible, isMuted]);

  const setPlayingState = React.useCallback((nextPlaying: boolean) => {
    playingRef.current = nextPlaying;
    setIsPlaying(nextPlaying);
  }, []);

  const startPlaybackInternal = React.useCallback(async (): Promise<boolean> => {
    if (disposedRef.current || mutedRef.current) return false;
    setPlaybackTriggered(true);

    if (WEDDING_MUSIC_SRC && audioRef.current) {
      try {
        audioRef.current.muted = false;
        await audioRef.current.play();
        if (!disposedRef.current) {
          pendingResumeGestureRef.current = false;
          setPlayingState(true);
        }
        return true;
      } catch {
        if (!disposedRef.current && !mutedRef.current) {
          pendingResumeGestureRef.current = true;
        }
        return false;
      }
    }

    if (!engineRef.current) {
      engineRef.current = createAmbientAudioEngine();
    }
    const started = await engineRef.current?.start();
    if (started && !disposedRef.current) {
      pendingResumeGestureRef.current = false;
      setPlayingState(true);
      return true;
    }
    if (!disposedRef.current && !mutedRef.current) {
      pendingResumeGestureRef.current = true;
    }
    return false;
  }, [setPlayingState]);

  React.useImperativeHandle(
    ref,
    () => ({
      startPlayback: () => startPlaybackInternal(),
    }),
    [startPlaybackInternal]
  );

  // Auto-pause on tab switch / minimize / mobile lock or close, and auto-resume on return
  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;

    const getCurrentPlaybackActive = (): boolean => {
      if (WEDDING_MUSIC_SRC && audioRef.current) {
        return !audioRef.current.paused && !audioRef.current.muted;
      }
      return playingRef.current && !mutedRef.current;
    };

    const pauseForBackground = () => {
      if (disposedRef.current) return;
      const result = evaluateBackgroundPause({
        isMuted: mutedRef.current,
        isPlaying: getCurrentPlaybackActive(),
        wasPlayingBeforeHide: wasPlayingBeforeHideRef.current,
      });
      wasPlayingBeforeHideRef.current = result.nextState.wasPlayingBeforeHide;
      pendingResumeGestureRef.current = false;

      if (WEDDING_MUSIC_SRC && audioRef.current && !audioRef.current.paused) {
        audioRef.current.pause();
      }
      if (!WEDDING_MUSIC_SRC) {
        engineRef.current?.pause();
      }
      setPlayingState(false);
    };

    const resumeFromBackground = () => {
      if (disposedRef.current) return;
      const isHidden =
        document.hidden || document.visibilityState === 'hidden';
      const result = evaluateForegroundResume(
        {
          isMuted: mutedRef.current,
          isPlaying: getCurrentPlaybackActive(),
          wasPlayingBeforeHide: wasPlayingBeforeHideRef.current,
        },
        isHidden
      );
      if (result.action !== 'resume') return;

      wasPlayingBeforeHideRef.current = result.nextState.wasPlayingBeforeHide;
      void startPlaybackInternal().then((started) => {
        if (!started && !disposedRef.current && !mutedRef.current) {
          // Some mobile browsers require a user gesture to resume audio after unlocking
          pendingResumeGestureRef.current = true;
        }
      });
    };

    const handleVisibilityChange = () => {
      if (document.hidden || document.visibilityState === 'hidden') {
        pauseForBackground();
      } else {
        resumeFromBackground();
      }
    };

    const handlePageHide = () => {
      pauseForBackground();
    };

    const handlePageShow = () => {
      resumeFromBackground();
    };

    const handleWindowBlur = () => {
      pauseForBackground();
    };

    const handleWindowFocus = () => {
      resumeFromBackground();
    };

    const handleResumeGestureFallback = (e: Event) => {
      if (
        !pendingResumeGestureRef.current ||
        mutedRef.current ||
        document.hidden ||
        disposedRef.current
      ) {
        return;
      }
      const target = e.target as HTMLElement | null;
      if (target?.closest?.('[data-testid="music-toggle-button"]')) {
        return;
      }
      pendingResumeGestureRef.current = false;
      void startPlaybackInternal();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);
    window.addEventListener('pageshow', handlePageShow);
    window.addEventListener('blur', handleWindowBlur);
    window.addEventListener('focus', handleWindowFocus);
    window.addEventListener('pointerdown', handleResumeGestureFallback, {
      passive: true,
    });
    window.addEventListener('keydown', handleResumeGestureFallback);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
      window.removeEventListener('pageshow', handlePageShow);
      window.removeEventListener('blur', handleWindowBlur);
      window.removeEventListener('focus', handleWindowFocus);
      window.removeEventListener('pointerdown', handleResumeGestureFallback);
      window.removeEventListener('keydown', handleResumeGestureFallback);
    };
  }, [startPlaybackInternal, setPlayingState]);

  useEffect(() => {
    disposedRef.current = false;

    if (!autoStart) {
      return () => {
        disposedRef.current = true;
        if (audioRef.current) {
          audioRef.current.pause();
        }
        engineRef.current?.dispose();
        engineRef.current = null;
      };
    }

    void startPlaybackInternal();

    const handleFirstGesture = () => {
      if (mutedRef.current) return;
      void startPlaybackInternal().then((started) => {
        if (started) {
          window.removeEventListener('pointerdown', handleFirstGesture);
          window.removeEventListener('keydown', handleFirstGesture);
        }
      });
    };

    window.addEventListener('pointerdown', handleFirstGesture, { passive: true });
    window.addEventListener('keydown', handleFirstGesture);

    return () => {
      disposedRef.current = true;
      window.removeEventListener('pointerdown', handleFirstGesture);
      window.removeEventListener('keydown', handleFirstGesture);
      if (audioRef.current) {
        audioRef.current.pause();
      }
      engineRef.current?.dispose();
      engineRef.current = null;
    };
  }, [autoStart, startPlaybackInternal]);

  const handleToggleMute = async () => {
    const nextMuted = !isMuted;
    const manualState = evaluateManualMuteToggle(
      {
        isMuted,
        isPlaying: playingRef.current,
        wasPlayingBeforeHide: wasPlayingBeforeHideRef.current,
      },
      nextMuted
    );

    setIsMuted(manualState.isMuted);
    mutedRef.current = manualState.isMuted;
    wasPlayingBeforeHideRef.current = manualState.wasPlayingBeforeHide;
    pendingResumeGestureRef.current = false;

    if (WEDDING_MUSIC_SRC && audioRef.current) {
      audioRef.current.muted = nextMuted;
      if (nextMuted) {
        audioRef.current.pause();
        setPlayingState(false);
      } else {
        try {
          await audioRef.current.play();
          setPlayingState(true);
        } catch {
          setPlayingState(false);
        }
      }
      return;
    }

    if (!engineRef.current) {
      engineRef.current = createAmbientAudioEngine();
    }
    engineRef.current?.setMuted(nextMuted);

    if (nextMuted) {
      engineRef.current?.pause();
      setPlayingState(false);
    } else {
      const started = await engineRef.current?.start();
      setPlayingState(Boolean(started));
    }
  };

  return (
    <>
      {WEDDING_MUSIC_SRC && (
        <audio
          ref={audioRef}
          data-testid="wedding-music-audio"
          data-playing={isPlaying ? 'true' : 'false'}
          data-playback-triggered={playbackTriggered ? 'true' : 'false'}
          src={WEDDING_MUSIC_SRC}
          loop
          playsInline
          preload="metadata"
          aria-hidden="true"
        />
      )}

      {visible && (
        <div className="fixed top-7 right-7 sm:top-[52px] sm:right-[52px] z-[75] flex items-center gap-2.5 animate-studio-enter">
          <div
            data-testid="music-volume-hint"
            aria-hidden={!showVolumeHint}
            className={`hidden md:inline-flex items-center gap-2 rounded-lg border border-[#DFBE7B]/45 bg-[#3A070E]/90 px-3 py-1.5 text-[#F4D99B] shadow-[0_8px_22px_rgba(35,6,11,0.3)] backdrop-blur-xs pointer-events-none transition-all duration-500 ease-out ${
              showVolumeHint && !isMuted
                ? 'opacity-100 translate-x-0'
                : 'opacity-0 translate-x-2'
            }`}
          >
            <span
              aria-hidden="true"
              className="inline-flex items-end gap-[2px] h-3"
            >
              <span className="w-[2px] h-2 rounded-full bg-[#DFBE7B] animate-soundbar-1" />
              <span className="w-[2px] h-3 rounded-full bg-[#F3DA99] animate-soundbar-2" />
              <span className="w-[2px] h-2.5 rounded-full bg-[#DFBE7B] animate-soundbar-3" />
              <span className="w-[2px] h-1.5 rounded-full bg-[#F3DA99] animate-soundbar-4" />
            </span>
            <span className="font-editorial italic text-[13.5px] tracking-[0.02em] text-[#FAF0D7] whitespace-nowrap">
              Turn up your volume
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              setShowVolumeHint(false);
              void handleToggleMute();
            }}
            data-testid="music-toggle-button"
            data-muted={isMuted ? 'true' : 'false'}
            aria-label={isMuted ? 'Unmute wedding music' : 'Mute wedding music'}
            aria-pressed={!isMuted}
            title={isMuted ? 'Unmute music' : 'Mute music'}
            className="relative group inline-flex items-center justify-center w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-[#63111D] border-[1.5px] border-[#DFBE7B] text-[#F4D99B] hover:bg-[#4D0A14] hover:border-[#F5DFAA] shadow-[0_8px_22px_rgba(35,6,11,0.36)] hover:scale-105 active:scale-95 transition-transform transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#DFBE7B] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FAF5EC]"
          >
            {!isMuted && isPlaying && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-full border border-[#DFBE7B]/50 invite-seal-pulse"
              />
            )}
            <GramophoneIcon muted={isMuted} className="w-[20px] h-[20px] sm:w-[22px] sm:h-[22px] relative z-10" />
          </button>
        </div>
      )}
    </>
  );
});

FloatingMusicPlayer.displayName = 'FloatingMusicPlayer';
