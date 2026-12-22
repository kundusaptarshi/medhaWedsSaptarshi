import React, { useEffect } from 'react';
import { AlpanaDivider, AlpanaMandala } from './AlpanaOrnaments';
import {
  CornerBracket,
  LotusEmblem,
  sealLogoInlineSrc,
} from './InviteIllustrations';

export const INVITATION_PAGE_TITLE = 'Wedding Invitation - Medha Weds Saptarshi';

export interface InvalidInviteScreenProps {
  reason?: 'root' | 'missing-slug' | 'unknown' | 'not-found' | 'error';
}

/**
 * Unified heirloom not-found / invalid invitation screen rendered for the base URL ("/"),
 * incomplete or unknown paths, and invalid/non-existent invitation slugs.
 */
export const InvalidInviteScreen: React.FC<InvalidInviteScreenProps> = ({
  reason = 'not-found',
}) => {
  useEffect(() => {
    document.title = INVITATION_PAGE_TITLE;
  }, []);

  const message =
    reason === 'error'
      ? 'We could not load this invitation right now. Please refresh or try again shortly.'
      : 'We could not find an invitation at this address. Please check the link shared with you and try again.';

  return (
    <main
      data-testid="invite-landing-not-found"
      data-not-found-reason={reason}
      className="relative min-h-screen overflow-hidden bg-[radial-gradient(circle_at_center,#74111D_0%,#4D0A14_62%,#34060D_100%)] text-[#FAF5EC] flex items-center justify-center p-6"
    >
      {/* Delicate gold border frame */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-3 sm:inset-7 border border-[#DFBE7B]/22"
      >
        <CornerBracket
          position="tl"
          className="w-10 h-10 sm:w-14 sm:h-14 text-[#DFBE7B]/85 absolute -top-1 -left-1"
        />
        <CornerBracket
          position="tr"
          className="w-10 h-10 sm:w-14 sm:h-14 text-[#DFBE7B]/85 absolute -top-1 -right-1"
        />
        <CornerBracket
          position="bl"
          className="w-10 h-10 sm:w-14 sm:h-14 text-[#DFBE7B]/85 absolute -bottom-1 -left-1"
        />
        <CornerBracket
          position="br"
          className="w-10 h-10 sm:w-14 sm:h-14 text-[#DFBE7B]/85 absolute -bottom-1 -right-1"
        />
      </div>

      <AlpanaMandala className="pointer-events-none fixed w-[460px] h-[460px] sm:w-[640px] sm:h-[640px] text-[#DFBE7B]/12 animate-chakra-slow" />

      <div className="relative z-10 max-w-md w-full rounded-2xl border border-[#DFBE7B]/35 bg-[#3A070E]/75 backdrop-blur-xs px-7 py-9 sm:px-9 sm:py-11 text-center shadow-[0_24px_60px_rgba(16,2,5,0.45)]">
        <img
          src={sealLogoInlineSrc}
          alt="Medha & Saptarshi Wedding Monogram"
          width={340}
          height={340}
          loading="eager"
          decoding="sync"
          fetchPriority="high"
          className="w-24 h-24 sm:w-28 sm:h-28 mx-auto rounded-full object-contain bg-[#4D0A14] p-2 shadow-[0_10px_28px_rgba(16,2,5,0.45)]"
        />
        <LotusEmblem className="w-10 h-6 mx-auto mt-5 text-[#DFBE7B]" />
        <p className="mt-3 text-[11px] font-medium tracking-[0.28em] uppercase text-[#DFBE7B]">
          Wedding Invitation
        </p>
        <h1 className="mt-2 font-editorial text-4xl sm:text-[44px] font-medium text-[#FAF5EC] leading-[1.08]">
          Medha &amp; Saptarshi
        </h1>
        <p className="mt-1.5 text-xs tracking-[0.22em] uppercase text-[#EAD29F]/85">
          February 2027 · Kolkata
        </p>

        <AlpanaDivider className="w-40 mx-auto my-5 text-[#DFBE7B]/75" />

        <p
          data-testid="invalid-invite-message"
          className="text-sm text-[#FAF5EC]/90 leading-relaxed"
        >
          {message}
        </p>

        <div
          data-testid="invalid-invite-signature"
          className="mt-5 font-editorial italic text-lg text-[#EAD29F] leading-snug"
        >
          <p>With Love,</p>
          <p>The Bhattacharya and Kundu family</p>
        </div>
      </div>
    </main>
  );
};
