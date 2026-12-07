import React, { useEffect, useState } from 'react';
import { Minus, Plus, RotateCcw, Send } from 'lucide-react';
import type {
  EventRsvpEntry,
  MehendiRsvpDraft,
  RsvpAlcoholChoice,
  RsvpAlcoholPreference,
  RsvpAttendance,
  RsvpFoodPreference,
} from '../types';
import {
  BLUEPRINT_LIMITS,
  buildInitialMehendiRsvpDraft,
  clampRsvpHeadcount,
  createEmptyMehendiRsvpDraft,
  resizeGuestRsvpDrafts,
  resolveRsvpMinHeadcount,
  RSVP_ALCOHOL_CHOICES,
  validateMehendiRsvpDraft,
} from '../utils/invitationLogic';

interface MehendiRsvpModalProps {
  isOpen: boolean;
  isGeneric: boolean;
  withFamily: boolean;
  fixedGuestCount: number;
  invitedGuestNames?: string[];
  addressedName: string;
  eventTitle: string;
  eventDateLabel: string;
  eventTimeLabel: string;
  initialEntry?: EventRsvpEntry | null;
  submitting: boolean;
  externalErrors?: string[];
  onClose: () => void;
  onSubmit: (payload: {
    guestName: string;
    entry: EventRsvpEntry | null;
  }) => void | Promise<void>;
}

export const MehendiRsvpModal: React.FC<MehendiRsvpModalProps> = ({
  isOpen,
  isGeneric,
  withFamily,
  fixedGuestCount,
  invitedGuestNames = [],
  addressedName,
  eventTitle,
  eventDateLabel,
  eventTimeLabel,
  initialEntry,
  submitting,
  externalErrors = [],
  onClose,
  onSubmit,
}) => {
  const canEditHeadcount = isGeneric || withFamily;
  const minHeadcount = resolveRsvpMinHeadcount({
    isGeneric,
    guestCount: fixedGuestCount,
  });
  const resolvedDefaultHeadcount = minHeadcount;

  const buildFreshDraft = (): MehendiRsvpDraft =>
    isGeneric
      ? createEmptyMehendiRsvpDraft('', 1)
      : buildInitialMehendiRsvpDraft(
          initialEntry,
          '',
          resolvedDefaultHeadcount,
          minHeadcount
        );

  const [draft, setDraft] = useState<MehendiRsvpDraft>(buildFreshDraft);
  const [localErrors, setLocalErrors] = useState<string[]>([]);

  useEffect(() => {
    if (!isOpen) return;
    const base = buildFreshDraft();
    // For Without Family invites, ensure existing/initial rows match the fixed invited guest count
    if (!canEditHeadcount) {
      setDraft({
        ...base,
        headcount: minHeadcount,
        guests: resizeGuestRsvpDrafts(base.guests, minHeadcount),
      });
    } else {
      const safeCount = clampRsvpHeadcount(
        base.headcount,
        minHeadcount,
        minHeadcount
      );
      setDraft({
        ...base,
        headcount: safeCount,
        guests: resizeGuestRsvpDrafts(base.guests, safeCount),
      });
    }
    setLocalErrors([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, isGeneric, withFamily, fixedGuestCount, initialEntry]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, submitting, onClose]);

  if (!isOpen) return null;

  const displayedErrors =
    localErrors.length > 0 ? localErrors : externalErrors;

  // Generic invites keep all preference & attendance inputs disabled until Guest Name is entered
  const fieldsLocked = isGeneric && draft.guestName.trim().length === 0;

  const activeHeadcount = canEditHeadcount
    ? clampRsvpHeadcount(draft.headcount, minHeadcount, minHeadcount)
    : minHeadcount;

  const activeGuests = resizeGuestRsvpDrafts(draft.guests, activeHeadcount);

  const hasAnySelection = activeGuests.some((g) => g.attending !== '');

  const handleGuestAttendanceChange = (
    guestIndex: number,
    option: RsvpAttendance
  ) => {
    if (fieldsLocked) return;
    setLocalErrors([]);
    setDraft((cur) => {
      const nextGuests = resizeGuestRsvpDrafts(cur.guests, activeHeadcount).map(
        (g, idx) => {
          if (idx !== guestIndex) return g;
          if (!isGeneric && g.attending === option) {
            return {
              attending: '' as const,
              foodPreference: '' as const,
              alcoholPreference: '' as const,
              alcoholChoice: '' as const,
            };
          }
          if (option === 'not_coming') {
            return {
              attending: 'not_coming' as const,
              foodPreference: '' as const,
              alcoholPreference: '' as const,
              alcoholChoice: '' as const,
            };
          }
          return {
            ...g,
            attending: 'coming' as const,
          };
        }
      );
      return { ...cur, guests: nextGuests };
    });
  };

  const handleAdjustHeadcount = (delta: number) => {
    if (fieldsLocked || !canEditHeadcount) return;
    setLocalErrors([]);
    setDraft((cur) => {
      const nextCount = clampRsvpHeadcount(
        cur.headcount + delta,
        minHeadcount,
        minHeadcount
      );
      return {
        ...cur,
        headcount: nextCount,
        guests: resizeGuestRsvpDrafts(cur.guests, nextCount),
      };
    });
  };

  const handleGuestFoodChange = (
    guestIndex: number,
    option: RsvpFoodPreference
  ) => {
    if (fieldsLocked) return;
    setLocalErrors([]);
    setDraft((cur) => {
      const nextGuests = resizeGuestRsvpDrafts(cur.guests, activeHeadcount).map(
        (g, idx) =>
          idx === guestIndex ? { ...g, foodPreference: option } : g
      );
      return { ...cur, guests: nextGuests };
    });
  };

  const handleGuestAlcoholChange = (
    guestIndex: number,
    option: RsvpAlcoholPreference
  ) => {
    if (fieldsLocked) return;
    setLocalErrors([]);
    setDraft((cur) => {
      const nextGuests = resizeGuestRsvpDrafts(cur.guests, activeHeadcount).map(
        (g, idx) =>
          idx === guestIndex
            ? {
                ...g,
                alcoholPreference: option,
                alcoholChoice: option === 'alcohol' ? g.alcoholChoice : '',
              }
            : g
      );
      return { ...cur, guests: nextGuests };
    });
  };

  const handleGuestAlcoholChoiceChange = (
    guestIndex: number,
    choice: RsvpAlcoholChoice | ''
  ) => {
    if (fieldsLocked) return;
    setLocalErrors([]);
    setDraft((cur) => {
      const nextGuests = resizeGuestRsvpDrafts(cur.guests, activeHeadcount).map(
        (g, idx) =>
          idx === guestIndex ? { ...g, alcoholChoice: choice } : g
      );
      return { ...cur, guests: nextGuests };
    });
  };

  const handleClearSelections = () => {
    setLocalErrors([]);
    setDraft((cur) =>
      createEmptyMehendiRsvpDraft(cur.guestName, resolvedDefaultHeadcount)
    );
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (fieldsLocked) {
      setLocalErrors(['Please enter your name first.']);
      return;
    }
    const result = validateMehendiRsvpDraft(
      {
        ...draft,
        headcount: activeHeadcount,
        guests: activeGuests,
      },
      {
        requireGuestName: isGeneric,
        allowEmptyAttendance: !isGeneric,
        fixedHeadcount: canEditHeadcount ? undefined : activeHeadcount,
        minHeadcount: canEditHeadcount ? minHeadcount : undefined,
      }
    );
    if (!result.valid) {
      setLocalErrors(result.errors);
      return;
    }
    setLocalErrors([]);
    void onSubmit({
      guestName: result.guestName,
      entry: result.entry,
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="mehendi-rsvp-dialog-title"
      data-testid="mehendi-rsvp-dialog"
      className="fixed inset-0 z-[70] flex items-center justify-center bg-[#231618]/70 p-4"
      onClick={() => {
        if (!submitting) onClose();
      }}
    >
      <div
        className="w-full max-w-xl max-h-[90vh] flex flex-col rounded-2xl bg-[#FFF9E2] border border-[#DFBE7B]/85 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-[#4D0A14] text-[#FAF5EC] px-6 py-5 border-b border-[#DFBE7B]/25 shrink-0">
          <p className="text-[11px] font-semibold tracking-[0.24em] uppercase text-[#DFBE7B]">
            RSVP {!isGeneric && addressedName ? `· ${addressedName}` : ''}
          </p>
          <h2
            id="mehendi-rsvp-dialog-title"
            className="mt-1 font-editorial text-3xl leading-tight font-medium text-[#FAF5EC]"
          >
            {eventTitle}
          </h2>
          <p className="mt-1 text-xs text-[#EAD29F]/85 tabular-nums">
            {eventDateLabel} · {eventTimeLabel}
          </p>
        </div>

        {/* Form */}
        <form
          onSubmit={handleFormSubmit}
          className="flex-1 flex flex-col min-h-0"
          noValidate
        >
          <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-5 studio-scroll">
            {/* Guest Name (Generic Invites Only — Unlocks all other fields) */}
            {isGeneric && (
              <div>
                <label
                  htmlFor="mehendi-rsvp-guest-name"
                  className="block text-xs font-semibold text-[#4C373A] mb-1.5"
                >
                  Guest Name <span className="text-[#9E2A2B]">*</span>
                </label>
                <input
                  id="mehendi-rsvp-guest-name"
                  data-testid="mehendi-rsvp-guest-name"
                  type="text"
                  required
                  maxLength={BLUEPRINT_LIMITS.GUEST_NAME_MAX}
                  value={draft.guestName}
                  onChange={(e) => {
                    setLocalErrors([]);
                    setDraft((cur) => ({ ...cur, guestName: e.target.value }));
                  }}
                  placeholder="Enter your full name to continue"
                  autoComplete="name"
                  className="w-full rounded-xl border border-[#E6D194] bg-[#FFFDF0] px-3.5 py-2.5 text-sm text-[#231618] placeholder:text-[#9A8588] focus:outline-none focus:border-[#9E2A2B] focus:ring-2 focus:ring-[#9E2A2B]/15"
                />
                {fieldsLocked && (
                  <p
                    data-testid="mehendi-rsvp-name-lock-hint"
                    className="mt-1.5 text-[11px] text-[#7F1924]"
                  >
                    Enter your name above to unlock guest attendance and preference selections.
                  </p>
                )}
              </div>
            )}

            {/* Guest Count & Real-Time Per-Guest Attendance + Preferences */}
            <div
              className={`space-y-4 ${
                fieldsLocked ? 'opacity-50 select-none' : ''
              }`}
            >
              {/* Headcount Counter — ONLY shown when With Family or Generic Invite */}
              {canEditHeadcount ? (
                <div className="space-y-2">
                  <div
                    data-testid="mehendi-rsvp-headcount-controls"
                    data-min-headcount={minHeadcount}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[#E6D194] bg-[#FFFDF0] px-4 py-3"
                  >
                    <div>
                      <p className="text-xs font-semibold text-[#4C373A]">
                        Number of Guests
                      </p>
                      <p className="text-[11px] text-[#7A6265]">
                        {!isGeneric && withFamily && minHeadcount > 1
                          ? `Minimum ${minHeadcount} guests · mark Coming or Not Coming below`
                          : 'Mark Coming or Not Coming for each guest below'}
                      </p>
                    </div>
                    <div className="inline-flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={fieldsLocked || activeHeadcount <= minHeadcount}
                        onClick={() => handleAdjustHeadcount(-1)}
                        aria-label="Decrease guest count"
                        data-testid="mehendi-rsvp-headcount-dec"
                        className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-[#E6D194] bg-[#FFF9E2] text-[#4D0A14] hover:bg-[#F9E8AE] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                      >
                        <Minus className="w-4 h-4" aria-hidden="true" />
                      </button>
                      <span
                        data-testid="mehendi-rsvp-headcount-value"
                        className="min-w-[2.25rem] text-center font-editorial text-2xl font-semibold text-[#4D0A14] tabular-nums"
                      >
                        {activeHeadcount}
                      </span>
                      <button
                        type="button"
                        disabled={
                          fieldsLocked ||
                          activeHeadcount >= BLUEPRINT_LIMITS.RSVP_HEADCOUNT_MAX
                        }
                        onClick={() => handleAdjustHeadcount(1)}
                        aria-label="Increase guest count"
                        data-testid="mehendi-rsvp-headcount-inc"
                        className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-[#E6D194] bg-[#FFF9E2] text-[#4D0A14] hover:bg-[#F9E8AE] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                      >
                        <Plus className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                  {!isGeneric && hasAnySelection && (
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={handleClearSelections}
                        data-testid="mehendi-rsvp-clear"
                        className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium text-[#7F1924] hover:bg-[#F9E8AE] transition-colors cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" aria-hidden="true" />
                        Clear selections
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div
                  data-testid="mehendi-rsvp-fixed-headcount-note"
                  className="flex items-center justify-between gap-2 text-xs text-[#6B5457]"
                >
                  <div className="flex items-baseline gap-2">
                    <span className="font-semibold text-[#4C373A]">
                      Guest Attendance &amp; Preferences
                    </span>
                    <span className="tabular-nums text-[11px]">
                      ({activeHeadcount}{' '}
                      {activeHeadcount === 1 ? 'invited guest' : 'invited guests'})
                    </span>
                  </div>
                  {!isGeneric && hasAnySelection && (
                    <button
                      type="button"
                      onClick={handleClearSelections}
                      data-testid="mehendi-rsvp-clear"
                      className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium text-[#7F1924] hover:bg-[#F9E8AE] transition-colors cursor-pointer shrink-0"
                    >
                      <RotateCcw className="w-3 h-3" aria-hidden="true" />
                      Clear
                    </button>
                  )}
                </div>
              )}

              {/* Real-Time Per-Guest Attendance & Preference Rows */}
              <div
                data-testid="mehendi-rsvp-guest-rows"
                className="space-y-3"
              >
                {activeGuests.map((guest, idx) => {
                  const individualLabel =
                    !isGeneric && !withFamily && invitedGuestNames[idx]
                      ? invitedGuestNames[idx]
                      : null;
                  return (
                    <div
                      key={idx}
                      data-testid={`mehendi-rsvp-guest-row-${idx}`}
                      className="rounded-xl border border-[#E6D194] bg-[#FFFDF0] p-3.5 sm:p-4 space-y-3"
                    >
                      <div className="flex items-baseline justify-between gap-2 pb-2 border-b border-[#EDE0C4]">
                        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#4D0A14]">
                          Guest {idx + 1}
                        </p>
                        {individualLabel && (
                          <span className="text-xs text-[#6B5457] truncate">
                            {individualLabel}
                          </span>
                        )}
                      </div>

                      {/* Per-Guest Attendance: Coming / Not Coming */}
                      <fieldset disabled={fieldsLocked}>
                        <legend className="block text-[11px] font-semibold text-[#4C373A] mb-1.5">
                          Attendance
                        </legend>
                        <div className="grid grid-cols-2 gap-2">
                          {(['coming', 'not_coming'] as const).map((opt) => {
                            const isSelected = guest.attending === opt;
                            const activeStyle =
                              opt === 'coming'
                                ? 'border-[#1E5E3E] bg-[#E6F2EA] text-[#184E32] shadow-xs'
                                : 'border-[#9E2A2B] bg-[#F8E2E0] text-[#7F1924] shadow-xs';
                            return (
                              <button
                                key={opt}
                                type="button"
                                disabled={fieldsLocked}
                                onClick={() =>
                                  handleGuestAttendanceChange(idx, opt)
                                }
                                aria-pressed={isSelected}
                                data-testid={`mehendi-rsvp-guest-${idx}-attending-${opt}`}
                                className={`min-h-[42px] rounded-lg border px-3 py-2 text-xs font-semibold transition-colors select-none disabled:cursor-not-allowed ${
                                  isSelected
                                    ? activeStyle
                                    : 'border-[#E6D194] bg-[#FFF9E2]/60 text-[#4C373A] hover:border-[#C89D54]'
                                } ${fieldsLocked ? '' : 'cursor-pointer'}`}
                              >
                                {opt === 'coming' ? 'Coming' : 'Not Coming'}
                              </button>
                            );
                          })}
                        </div>
                      </fieldset>

                      {/* Conditional Food, Beverage & Alcohol Type (ONLY when this guest is Coming) */}
                      {guest.attending === 'coming' && (
                        <div className="space-y-3 pt-2 border-t border-[#EDE0C4]/80">
                          {/* Food Preference: Veg / Non-Veg */}
                          <fieldset disabled={fieldsLocked}>
                            <legend className="block text-[11px] font-semibold text-[#4C373A] mb-1.5">
                              Food
                            </legend>
                            <div className="grid grid-cols-2 gap-2">
                              {(['veg', 'non_veg'] as const).map((opt) => (
                                <button
                                  key={opt}
                                  type="button"
                                  disabled={fieldsLocked}
                                  onClick={() => handleGuestFoodChange(idx, opt)}
                                  aria-pressed={guest.foodPreference === opt}
                                  data-testid={`mehendi-rsvp-guest-${idx}-food-${opt}`}
                                  className={`min-h-[40px] rounded-lg border px-3 py-2 text-xs font-medium transition-colors select-none disabled:cursor-not-allowed ${
                                    guest.foodPreference === opt
                                      ? 'border-[#9E2A2B] bg-[#F9E8AE] text-[#4D0A14]'
                                      : 'border-[#E6D194] bg-[#FFF9E2]/60 text-[#4C373A] hover:border-[#C89D54]'
                                  } ${fieldsLocked ? '' : 'cursor-pointer'}`}
                                >
                                  {opt === 'veg' ? 'Veg' : 'Non-Veg'}
                                </button>
                              ))}
                            </div>
                          </fieldset>

                          {/* Beverage Preference: Alcohol / Non-Alcohol */}
                          <fieldset disabled={fieldsLocked}>
                            <legend className="block text-[11px] font-semibold text-[#4C373A] mb-1.5">
                              Beverage
                            </legend>
                            <div className="grid grid-cols-2 gap-2">
                              {(['alcohol', 'no_alcohol'] as const).map(
                                (opt) => (
                                  <button
                                    key={opt}
                                    type="button"
                                    disabled={fieldsLocked}
                                    onClick={() =>
                                      handleGuestAlcoholChange(idx, opt)
                                    }
                                    aria-pressed={
                                      guest.alcoholPreference === opt
                                    }
                                    data-testid={`mehendi-rsvp-guest-${idx}-alcohol-${opt}`}
                                    className={`min-h-[40px] rounded-lg border px-3 py-2 text-xs font-medium transition-colors select-none disabled:cursor-not-allowed ${
                                      guest.alcoholPreference === opt
                                        ? 'border-[#9E2A2B] bg-[#F9E8AE] text-[#4D0A14]'
                                        : 'border-[#E6D194] bg-[#FFF9E2]/60 text-[#4C373A] hover:border-[#C89D54]'
                                    } ${fieldsLocked ? '' : 'cursor-pointer'}`}
                                  >
                                    {opt === 'alcohol'
                                      ? 'Alcohol'
                                      : 'Non-Alcohol'}
                                  </button>
                                )
                              )}
                            </div>
                          </fieldset>

                          {/* Conditional Alcohol Type Dropdown (ONLY when Alcohol selected) */}
                          {guest.alcoholPreference === 'alcohol' && (
                            <div>
                              <label
                                htmlFor={`mehendi-rsvp-guest-${idx}-alcohol-choice`}
                                className="block text-[11px] font-semibold text-[#4C373A] mb-1.5"
                              >
                                Alcohol Type
                              </label>
                              <select
                                id={`mehendi-rsvp-guest-${idx}-alcohol-choice`}
                                data-testid={`mehendi-rsvp-guest-${idx}-alcohol-choice`}
                                disabled={fieldsLocked}
                                value={guest.alcoholChoice}
                                onChange={(e) =>
                                  handleGuestAlcoholChoiceChange(
                                    idx,
                                    e.target.value as RsvpAlcoholChoice | ''
                                  )
                                }
                                className="w-full min-h-[40px] rounded-lg border border-[#E6D194] bg-[#FFF9E2]/70 px-3 py-2 text-xs text-[#231618] focus:outline-none focus:border-[#9E2A2B] focus:ring-2 focus:ring-[#9E2A2B]/15 disabled:cursor-not-allowed cursor-pointer"
                              >
                                <option value="">Select alcohol type…</option>
                                {RSVP_ALCOHOL_CHOICES.map((choice) => (
                                  <option
                                    key={choice.value}
                                    value={choice.value}
                                  >
                                    {choice.label}
                                  </option>
                                ))}
                              </select>
                            </div>
                          )}
                        </div>
                      )}

                      {guest.attending === 'not_coming' && (
                        <p className="text-[11px] italic text-[#7A6265]">
                          Marked as not attending — no meal preferences needed.
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {displayedErrors.length > 0 && (
              <div
                role="alert"
                data-testid="mehendi-rsvp-errors"
                className="rounded-xl border border-[#9E2A2B]/35 bg-[#9E2A2B]/8 px-4 py-2.5 space-y-1"
              >
                {displayedErrors.map((err, i) => (
                  <p key={i} className="text-xs font-medium text-[#7F1924]">
                    {err}
                  </p>
                ))}
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="px-5 sm:px-6 py-4 bg-[#FDF3D0] border-t border-[#E6D194] flex items-center justify-end gap-3 shrink-0">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              data-testid="mehendi-rsvp-close"
              className="flex-1 inline-flex items-center justify-center min-h-[44px] rounded-xl border border-[#E6D194] bg-[#FFF9E2] px-5 py-2.5 text-sm font-medium text-[#4C373A] hover:bg-[#F9E8AE] disabled:opacity-60 transition-colors cursor-pointer"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={submitting || fieldsLocked}
              data-testid="mehendi-rsvp-submit"
              className="flex-1 inline-flex items-center justify-center gap-2 min-h-[44px] rounded-xl bg-[#4D0A14] px-5 py-2.5 text-sm font-medium text-[#FAF5EC] hover:bg-[#63111D] disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <Send className="w-4 h-4 text-[#DFBE7B]" aria-hidden="true" />
              {submitting ? 'Sending…' : 'Send RSVP'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
