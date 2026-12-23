import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Copy, Printer, X } from 'lucide-react';
import type { InvitationRecord, WeddingEvent } from '../types';
import {
  buildInvitationUrl,
  formatGenericNicknameDisplay,
  formatSideLabel,
  resolveInvitedEvents,
  resolveQrCaption,
} from '../utils/invitationLogic';
import {
  downloadFile,
  generateGenericPrintCardPngDataUrl,
  generatePrintCardPngDataUrl,
  generateQrPngDataUrl,
} from '../utils/qrGenerator';

interface QrPreviewModalProps {
  invitation: InvitationRecord | null;
  events: WeddingEvent[];
  onClose: () => void;
  onNotify?: (message: string) => void;
}

export const QrPreviewModal: React.FC<QrPreviewModalProps> = ({
  invitation,
  events,
  onClose,
  onNotify,
}) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const isGeneric = Boolean(invitation?.isGeneric);
  const qrCaption = invitation ? resolveQrCaption(invitation) : null;
  const fullUrl = invitation ? buildInvitationUrl(invitation.slug) : '';
  const displayTitle = invitation
    ? isGeneric
      ? formatGenericNicknameDisplay(invitation)
      : invitation.displayGuestName
    : '';
  const invitedEvents = invitation
    ? resolveInvitedEvents(invitation.eventIds, events)
    : [];

  useEffect(() => {
    if (!invitation || !fullUrl) {
      setQrDataUrl('');
      return;
    }
    let active = true;
    generateQrPngDataUrl(fullUrl, 640)
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [invitation, fullUrl]);

  useEffect(() => {
    if (!invitation) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [invitation, onClose]);

  if (!invitation) return null;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(fullUrl);
    } catch {
      const el = document.createElement('textarea');
      el.value = fullUrl;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
    }
    setCopied(true);
    onNotify?.('Invitation link copied.');
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleDownloadPrintQrPng = async () => {
    setDownloading(true);
    try {
      const dataUrl = qrCaption
        ? await generatePrintCardPngDataUrl(fullUrl, qrCaption, { isGeneric })
        : await generateGenericPrintCardPngDataUrl(fullUrl);
      downloadFile(dataUrl, `${invitation.slug}-print-qr.png`);
      onNotify?.('Print QR PNG downloaded.');
    } finally {
      setDownloading(false);
    }
  };

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-modal-title"
      data-testid="history-qr-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#231618]/70 backdrop-blur-[2px] p-4"
    >
      <div className="relative w-full max-w-md max-h-[92vh] overflow-y-auto rounded-2xl bg-[#FFF9E2] border border-[#E6D194] shadow-2xl animate-modal-enter">
        {/* Royal Maroon Header */}
        <div className="bg-[#4D0A14] text-[#FAF5EC] px-5 py-4 flex items-start justify-between gap-3 border-b border-[#DFBE7B]/30">
          <div className="min-w-0">
            <p className="text-[10.5px] font-medium tracking-[0.22em] uppercase text-[#DFBE7B]">
              {isGeneric ? 'Generic Invite · Static QR' : 'Static Invitation QR'}
            </p>
            <h2
              id="qr-modal-title"
              className="mt-1 font-editorial text-2xl sm:text-[26px] font-medium text-[#FAF5EC] leading-tight break-words"
            >
              {displayTitle}
            </h2>
            <p className="mt-1 text-[11.5px] text-[#EAD29F]/85 leading-snug">
              {formatSideLabel(invitation.side)}
              {invitedEvents.length > 0 && (
                <>
                  {' · '}
                  {invitedEvents.map((ev) => ev.title).join(' · ')}
                </>
              )}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close QR code modal"
            data-testid="close-qr-modal-button"
            className="shrink-0 w-8 h-8 rounded-lg border border-[#DFBE7B]/35 bg-[#3A070E]/60 text-[#EAD29F] hover:bg-[#63111D] hover:text-[#FAF5EC] inline-flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* High-Resolution QR Preview Body */}
        <div className="p-5 sm:p-6 text-center">
          <div className="mx-auto w-56 sm:w-64 rounded-xl border border-[#E6D194] bg-[#FFFDF0] p-3.5 shadow-sm">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt={`Static QR code for ${displayTitle}`}
                className="w-full aspect-square object-contain"
              />
            ) : (
              <div className="w-full aspect-square rounded bg-[#F2E9DA] animate-pulse" />
            )}
            {qrCaption && (
              <p
                data-testid="modal-qr-caption"
                className="mt-2.5 font-editorial text-base font-semibold text-[#4D0A14] leading-snug break-words"
              >
                {qrCaption}
              </p>
            )}
          </div>

          <p className="mt-3.5 rounded-lg border border-[#E6D194]/80 bg-[#FFFDF0] px-3 py-2 font-mono text-[11px] text-[#4C373A] break-all select-all">
            {fullUrl}
          </p>

          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={handleDownloadPrintQrPng}
              disabled={downloading}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#4D0A14] px-4 py-2.5 text-xs font-semibold text-[#FAF5EC] hover:bg-[#63111D] disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5 text-[#DFBE7B]" aria-hidden="true" />
              {downloading ? 'Preparing PNG…' : 'Print QR (PNG)'}
            </button>

            <button
              type="button"
              onClick={handleCopyLink}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#DFBE7B] bg-[#FFFDF0] px-3.5 py-2.5 text-xs font-medium text-[#4D0A14] hover:border-[#9E2A2B]/60 hover:bg-[#F9E8AE] transition-colors cursor-pointer whitespace-nowrap"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#1E5E3E]" aria-hidden="true" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-[#7F1924]" aria-hidden="true" />
                  Copy Link
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center justify-center rounded-xl border border-[#E6D194] px-3.5 py-2.5 text-xs font-medium text-[#4C373A] hover:bg-[#F9E8AE] transition-colors cursor-pointer whitespace-nowrap"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );

  if (typeof document === 'undefined') return modalContent;
  return createPortal(modalContent, document.body);
};
