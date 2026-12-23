import React from 'react';
import { Plus, Sparkles, X } from 'lucide-react';
import type { GuestSide, WeddingEvent } from '../types';
import {
  BLUEPRINT_LIMITS,
  formatGenericAddressedName,
  formatGenericNickname,
  formatGuestDisplayName,
  GENERIC_NICKNAME_PREFIX,
} from '../utils/invitationLogic';

import { EventHeadcountConfigPanel } from './EventHeadcountConfigPanel';

interface InvitationFormProps {
  side: GuestSide;
  isGeneric: boolean;
  genericNickname: string;
  genericDisplayName: string;
  guestNames: string[];
  withFamily: boolean;
  selectedEventIds: string[];
  eventHeadcounts: Record<string, string>;
  events: WeddingEvent[];
  validationErrors: string[];
  isSubmitting: boolean;
  onSideChange: (side: GuestSide) => void;
  onGenericChange: (checked: boolean) => void;
  onGenericNicknameChange: (value: string) => void;
  onGenericDisplayNameChange: (value: string) => void;
  onGuestNameChange: (index: number, value: string) => void;
  onAddGuestName: () => void;
  onRemoveGuestName: (index: number) => void;
  onWithFamilyChange: (checked: boolean) => void;
  onToggleEvent: (eventId: string) => void;
  onToggleSelectAll: () => void;
  onEventHeadcountChange: (eventId: string, value: string) => void;
  onStepEventHeadcount: (eventId: string, delta: number) => void;
  onBlurEventHeadcount: (eventId: string) => void;
  onSubmit: (e: React.FormEvent) => void;
}

export const InvitationForm: React.FC<InvitationFormProps> = ({
  side,
  isGeneric,
  genericNickname,
  genericDisplayName,
  guestNames,
  withFamily,
  selectedEventIds,
  eventHeadcounts,
  events,
  validationErrors,
  isSubmitting,
  onSideChange,
  onGenericChange,
  onGenericNicknameChange,
  onGenericDisplayNameChange,
  onGuestNameChange,
  onAddGuestName,
  onRemoveGuestName,
  onWithFamilyChange,
  onToggleEvent,
  onToggleSelectAll,
  onEventHeadcountChange,
  onStepEventHeadcount,
  onBlurEventHeadcount,
  onSubmit,
}) => {
  const allSelected =
    events.length > 0 && events.every((ev) => selectedEventIds.includes(ev.id));
  const formattedPreview = !isGeneric
    ? formatGuestDisplayName(guestNames, withFamily)
    : '';
  const formattedGenericPreview = isGeneric
    ? formatGenericAddressedName(genericDisplayName, withFamily)
    : '';
  const formattedTrackingNickname = isGeneric
    ? formatGenericNickname(genericNickname)
    : '';

  return (
    <section
      aria-label="New invitation"
      className="bg-[#FFF9E2]/95 border border-[#E6D194] shadow-[0_12px_32px_rgba(180,136,56,0.12)] rounded-2xl p-5 sm:p-6 transition-shadow duration-200 hover:shadow-[0_16px_38px_rgba(180,136,56,0.16)]"
    >
      <div>
        <h2 className="font-editorial text-[30px] leading-tight font-medium text-[#231618]">
          New invitation
        </h2>
        <p className="mt-0.5 text-sm text-[#6B5457]">
          {isGeneric
            ? 'Create a reusable generic invitation tracked internally by nickname.'
            : 'Add everyone this invitation is addressed to.'}
        </p>
      </div>

      <form onSubmit={onSubmit} className="mt-5 space-y-5" noValidate>
        {/* 1. Bride Side / Groom Side Radio Selection */}
        <fieldset>
          <legend className="block text-sm font-semibold text-[#231618] mb-2">
            Guest side
          </legend>
          <div className="grid grid-cols-2 gap-2.5">
            <label
              className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 transition-colors cursor-pointer select-none ${
                side === 'bride'
                  ? 'border-[#9E2A2B] bg-[#F9E8AE] text-[#4D0A14]'
                  : 'border-[#E6D194] bg-[#FFFDF0] text-[#4C373A] hover:border-[#C89D54]'
              }`}
            >
              <input
                type="radio"
                name="guestSide"
                value="bride"
                checked={side === 'bride'}
                onChange={() => onSideChange('bride')}
                className="h-4 w-4 accent-[#9E2A2B] cursor-pointer shrink-0"
              />
              <span className="text-sm font-medium whitespace-nowrap">Bride Side</span>
            </label>

            <label
              className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 transition-colors cursor-pointer select-none ${
                side === 'groom'
                  ? 'border-[#9E2A2B] bg-[#F9E8AE] text-[#4D0A14]'
                  : 'border-[#E6D194] bg-[#FFFDF0] text-[#4C373A] hover:border-[#C89D54]'
              }`}
            >
              <input
                type="radio"
                name="guestSide"
                value="groom"
                checked={side === 'groom'}
                onChange={() => onSideChange('groom')}
                className="h-4 w-4 accent-[#9E2A2B] cursor-pointer shrink-0"
              />
              <span className="text-sm font-medium whitespace-nowrap">Groom Side</span>
            </label>
          </div>
        </fieldset>

        {/* 2. Generic Toggle */}
        <div>
          <label
            className={`inline-flex items-center gap-2.5 rounded-xl border px-3.5 py-2 text-sm font-medium transition-colors cursor-pointer select-none ${
              isGeneric
                ? 'border-[#9E2A2B] bg-[#F9E8AE] text-[#4D0A14]'
                : 'border-[#E6D194] bg-[#FFFDF0] text-[#231618] hover:border-[#C89D54]'
            }`}
          >
            <input
              type="checkbox"
              data-testid="generic-invite-toggle"
              checked={isGeneric}
              onChange={(e) => onGenericChange(e.target.checked)}
              className="h-4 w-4 rounded border-[#CBB79C] accent-[#9E2A2B] cursor-pointer shrink-0"
            />
            <span>Generic Invite</span>
          </label>
        </div>

        {/* 2b. Required Internal Tracking Nickname & Optional Public Display Name (Generic Invite Only) */}
        {isGeneric && (
          <div className="rounded-xl border border-[#DFBE7B] bg-[#FDF3D0]/65 p-3.5 space-y-3.5">
            <div>
              <label
                htmlFor="generic-invite-nickname"
                className="block text-sm font-semibold text-[#4D0A14] mb-1.5"
              >
                Nickname <span className="text-[#9E2A2B]">*</span>
              </label>
              <input
                id="generic-invite-nickname"
                data-testid="generic-nickname-input"
                type="text"
                required
                value={genericNickname}
                onChange={(e) => onGenericNicknameChange(e.target.value)}
                placeholder="e.g. OfficeFriends or CollegeGroup"
                maxLength={BLUEPRINT_LIMITS.NICKNAME_MAX - GENERIC_NICKNAME_PREFIX.length}
                className="w-full rounded-lg border border-[#E6D194] bg-[#FFFDF0] px-3.5 py-2 text-sm text-[#231618] placeholder:text-[#9A8588] focus:outline-none focus:border-[#9E2A2B] focus:ring-2 focus:ring-[#9E2A2B]/15 transition-colors"
              />
              <p className="mt-1.5 text-[11px] text-[#6B5457] leading-relaxed">
                Tracked internally in Studio &amp; Check RSVP as{' '}
                <span className="font-mono font-medium text-[#4D0A14]">
                  {formattedTrackingNickname || '<nickname>'}
                </span>
                . Never shown on the public guest invitation.
              </p>
            </div>

            <div className="pt-3 border-t border-[#E6D194]/80">
              <label
                htmlFor="generic-invite-display-name"
                className="block text-sm font-semibold text-[#4D0A14] mb-1.5"
              >
                Display name{' '}
                <span className="text-xs font-normal text-[#7A6265]">(optional)</span>
              </label>
              <input
                id="generic-invite-display-name"
                data-testid="generic-display-name-input"
                type="text"
                value={genericDisplayName}
                onChange={(e) => onGenericDisplayNameChange(e.target.value)}
                placeholder="e.g. Manhattan Associates Colleagues"
                maxLength={BLUEPRINT_LIMITS.PUBLIC_DISPLAY_NAME_MAX}
                className="w-full rounded-lg border border-[#E6D194] bg-[#FFFDF0] px-3.5 py-2 text-sm text-[#231618] placeholder:text-[#9A8588] focus:outline-none focus:border-[#9E2A2B] focus:ring-2 focus:ring-[#9E2A2B]/15 transition-colors"
              />

              <div className="mt-2.5 flex flex-wrap items-center gap-3">
                <label className="inline-flex items-center gap-2 rounded-lg border border-[#E6D194] bg-[#FFFDF0] px-3 py-1.5 text-xs font-medium text-[#231618] hover:border-[#9E2A2B]/50 hover:bg-[#F9E8AE] transition-colors cursor-pointer select-none whitespace-nowrap">
                  <input
                    type="checkbox"
                    data-testid="generic-with-family-toggle"
                    checked={withFamily}
                    onChange={(e) => onWithFamilyChange(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-[#CBB79C] accent-[#9E2A2B] cursor-pointer"
                  />
                  <span>With family</span>
                </label>
              </div>

              <p
                data-testid="generic-display-preview"
                className="mt-2 text-xs text-[#6B5457] leading-relaxed"
              >
                Displays on invitation as:{' '}
                <span className="font-medium text-[#4D0A14]">
                  {formattedGenericPreview}
                </span>
              </p>
            </div>
          </div>
        )}

        {/* 3. Guest Names Input List + Add another name + With family (disabled when Generic) */}
        <div
          aria-disabled={isGeneric}
          className={isGeneric ? 'opacity-50 select-none' : undefined}
        >
          <label
            htmlFor="guest-name-0"
            className="block text-sm font-semibold text-[#231618] mb-2"
          >
            Guest names
          </label>
          <div className="space-y-2">
            {guestNames.map((name, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  id={`guest-name-${idx}`}
                  type="text"
                  value={name}
                  disabled={isGeneric}
                  onChange={(e) => onGuestNameChange(idx, e.target.value)}
                  placeholder={
                    idx === 0
                      ? 'e.g. Sourav Sen'
                      : 'e.g. Priya Sen'
                  }
                  maxLength={120}
                  aria-label={`Guest name ${idx + 1}`}
                  className="w-full rounded-lg border border-[#E6D194] bg-[#FFFDF0] px-3.5 py-2 text-sm text-[#231618] placeholder:text-[#9A8588] focus:outline-none focus:border-[#9E2A2B] focus:ring-2 focus:ring-[#9E2A2B]/15 disabled:bg-[#FAF4DF] disabled:cursor-not-allowed transition-colors"
                />
                {guestNames.length > 1 && (
                  <button
                    type="button"
                    disabled={isGeneric}
                    onClick={() => onRemoveGuestName(idx)}
                    aria-label={`Remove guest name ${idx + 1}`}
                    className="p-2 rounded-lg border border-[#E6D194] text-[#7A6265] hover:text-[#9E2A2B] hover:border-[#9E2A2B]/40 disabled:cursor-not-allowed transition-colors cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="mt-2.5 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onAddGuestName}
              disabled={isGeneric || guestNames.length >= 20}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E6D194] bg-[#FFFDF0] px-3 py-1.5 text-xs font-medium text-[#231618] hover:border-[#9E2A2B]/50 hover:bg-[#F9E8AE] disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5 text-[#7F1924]" aria-hidden="true" />
              Add another name
            </button>

            <label
              className={`inline-flex items-center gap-2 rounded-lg border border-[#E6D194] bg-[#FFFDF0] px-3 py-1.5 text-xs font-medium text-[#231618] transition-colors select-none whitespace-nowrap ${
                isGeneric ? 'cursor-not-allowed' : 'hover:border-[#9E2A2B]/50 cursor-pointer'
              }`}
            >
              <input
                type="checkbox"
                checked={withFamily}
                disabled={isGeneric}
                onChange={(e) => onWithFamilyChange(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-[#CBB79C] accent-[#9E2A2B] cursor-pointer disabled:cursor-not-allowed"
              />
              <span>With family</span>
            </label>
          </div>

          {formattedPreview && (
            <p className="mt-2 text-xs text-[#7A6265] truncate">
              Displays as:{' '}
              <span className="font-medium text-[#4D0A14]">{formattedPreview}</span>
            </p>
          )}
        </div>

        {/* 4. Fixed Ordered Wedding Events (Names Only) */}
        <div>
          <div className="flex items-center justify-between gap-2 mb-2.5">
            <span className="text-sm font-semibold text-[#231618]">Invited to</span>
            <span className="text-xs text-[#7A6265] tabular-nums">
              {selectedEventIds.length} of {events.length} selected
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {events.map((event) => {
              const checked = selectedEventIds.includes(event.id);
              return (
                <label
                  key={event.id}
                  className={`flex items-center gap-2 rounded-xl border px-3 py-2.5 min-w-0 transition-colors cursor-pointer select-none ${
                    checked
                      ? 'border-[#9E2A2B] bg-[#F9E8AE]'
                      : 'border-[#E6D194] bg-[#FFFDF0] hover:border-[#C89D54]'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => onToggleEvent(event.id)}
                    className="h-4 w-4 rounded border-[#CBB79C] accent-[#9E2A2B] focus:ring-[#9E2A2B] cursor-pointer shrink-0"
                  />
                  <span className="font-editorial text-[16.5px] leading-snug font-medium text-[#231618] whitespace-nowrap truncate">
                    {event.title}
                  </span>
                </label>
              );
            })}
          </div>

          <div className="mt-2.5">
            <button
              type="button"
              onClick={onToggleSelectAll}
              className="text-xs font-medium text-[#9E2A2B] hover:text-[#4D0A14] transition-colors cursor-pointer"
            >
              {allSelected ? 'Clear selection' : 'Select all'}
            </button>
          </div>

          <EventHeadcountConfigPanel
            isGeneric={isGeneric}
            guestNames={guestNames}
            withFamily={withFamily}
            selectedEventIds={selectedEventIds}
            events={events}
            eventHeadcounts={eventHeadcounts}
            idPrefix="studio"
            onChangeHeadcount={onEventHeadcountChange}
            onStepHeadcount={onStepEventHeadcount}
            onBlurHeadcount={onBlurEventHeadcount}
          />
        </div>

        {/* Validation Feedback */}
        {validationErrors.length > 0 && (
          <div
            role="alert"
            className="rounded-xl border border-[#9E2A2B]/35 bg-[#9E2A2B]/8 px-4 py-2.5 space-y-1"
          >
            {validationErrors.map((err, i) => (
              <p key={i} className="text-xs font-medium text-[#7F1924]">
                {err}
              </p>
            ))}
          </div>
        )}

        {/* Primary Action */}
        <div className="pt-0.5">
          <button
            type="submit"
            disabled={isSubmitting}
            data-testid="generate-invitation-button"
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#A13030] px-5 py-3 text-sm font-medium text-[#FAF5EC] hover:bg-[#842222] disabled:opacity-60 transition-colors cursor-pointer"
          >
            <Sparkles className="w-4 h-4" aria-hidden="true" />
            {isSubmitting
              ? 'Generating invitation…'
              : isGeneric
                ? 'Generate generic invitation'
                : 'Generate invitation page'}
          </button>
        </div>
      </form>
    </section>
  );
};
