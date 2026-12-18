import React from 'react';
import { Minus, Plus, Users } from 'lucide-react';
import type { WeddingEvent } from '../types';
import {
  BLUEPRINT_LIMITS,
  getConfigurableSelectedEventIds,
  parseHeadcountInteger,
  resolveStudioEventHeadcountBounds,
  shouldShowEventHeadcountConfig,
} from '../utils/invitationLogic';

interface EventHeadcountConfigPanelProps {
  isGeneric: boolean;
  guestNames: string[];
  withFamily: boolean;
  selectedEventIds: string[];
  events: WeddingEvent[];
  eventHeadcounts: Record<string, string>;
  idPrefix: string;
  onChangeHeadcount: (eventId: string, nextValue: string) => void;
  onStepHeadcount: (eventId: string, delta: number) => void;
  onBlurHeadcount: (eventId: string) => void;
}

export const EventHeadcountConfigPanel: React.FC<
  EventHeadcountConfigPanelProps
> = ({
  isGeneric,
  guestNames,
  withFamily,
  selectedEventIds,
  events,
  eventHeadcounts,
  idPrefix,
  onChangeHeadcount,
  onStepHeadcount,
  onBlurHeadcount,
}) => {
  const visible = shouldShowEventHeadcountConfig({
    isGeneric,
    guestNames,
    withFamily,
    selectedEventIds,
  });

  if (!visible) return null;

  const bounds = resolveStudioEventHeadcountBounds({
    isGeneric,
    guestNames,
    withFamily,
  });
  const configurableIds = getConfigurableSelectedEventIds(selectedEventIds);

  return (
    <div
      data-testid={`${idPrefix}-event-headcount-config`}
      data-with-family={withFamily ? 'true' : 'false'}
      data-generic={isGeneric ? 'true' : 'false'}
      data-max-headcount={bounds.max === null ? 'unlimited' : String(bounds.max)}
      className="mt-3 rounded-xl border border-[#DFBE7B] bg-[#FDF3D0]/75 p-3.5 space-y-3"
    >
      <div className="flex items-start gap-2">
        <Users
          className="w-4 h-4 text-[#7F1924] mt-0.5 shrink-0"
          aria-hidden="true"
        />
        <div className="min-w-0">
          <p className="text-xs font-semibold text-[#4D0A14]">
            Event RSVP headcount
          </p>
          <p className="text-[11px] text-[#6B5457] leading-snug mt-0.5">
            {isGeneric
              ? 'Set the fixed number of guests shown on the RSVP form (Min 1 · Defaults to 1 for generic invites).'
              : `Set the fixed number of guests shown on the RSVP form (Min 1 · Defaults to ${bounds.defaultValue} from entered ${bounds.defaultValue === 1 ? 'name' : 'names'}).`}
          </p>
        </div>
      </div>

      <div className="space-y-2.5">
        {configurableIds.map((eventId) => {
          const eventTitle =
            events.find((ev) => ev.id === eventId)?.title ?? eventId;
          const rawValue =
            eventHeadcounts[eventId] ?? String(bounds.defaultValue);
          const parsed = parseHeadcountInteger(rawValue);
          const upperCap =
            bounds.max ?? BLUEPRINT_LIMITS.RSVP_HEADCOUNT_HARD_CAP;
          const canDecrease = parsed !== null ? parsed > bounds.min : false;
          const canIncrease = parsed !== null ? parsed < upperCap : true;
          const inputId = `${idPrefix}-headcount-${eventId}`;

          return (
            <div
              key={eventId}
              data-testid={`${idPrefix}-headcount-row-${eventId}`}
              className="flex items-center justify-between gap-3 rounded-lg border border-[#E6D194] bg-[#FFFDF0] px-3 py-2.5"
            >
              <div className="min-w-0">
                <label
                  htmlFor={inputId}
                  className="block font-editorial text-[16px] leading-snug font-medium text-[#231618] truncate"
                >
                  {eventTitle}
                </label>
                <p
                  data-testid={`${idPrefix}-headcount-${eventId}-hint`}
                  className="text-[11px] text-[#7A6265] tabular-nums"
                >
                  {parsed !== null && parsed >= bounds.min
                    ? `Fixed RSVP headcount: ${parsed} ${parsed === 1 ? 'guest' : 'guests'}`
                    : `Enter ${bounds.min} or more`}
                </p>
              </div>

              <div className="inline-flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={!canDecrease}
                  onClick={() => onStepHeadcount(eventId, -1)}
                  aria-label={`Decrease ${eventTitle} headcount`}
                  data-testid={`${idPrefix}-headcount-${eventId}-dec`}
                  className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-[#E6D194] bg-[#FFF9E2] text-[#4D0A14] hover:bg-[#F9E8AE] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
                <input
                  id={inputId}
                  data-testid={`${idPrefix}-headcount-${eventId}-input`}
                  type="number"
                  inputMode="numeric"
                  min={bounds.min}
                  max={upperCap}
                  step={1}
                  value={rawValue}
                  onChange={(e) => onChangeHeadcount(eventId, e.target.value)}
                  onBlur={() => onBlurHeadcount(eventId)}
                  aria-label={`${eventTitle} RSVP headcount`}
                  className="w-16 rounded-lg border border-[#E6D194] bg-[#FFF9E2]/60 px-2 py-1 text-center text-sm font-semibold text-[#4D0A14] tabular-nums focus:outline-none focus:border-[#9E2A2B] focus:ring-2 focus:ring-[#9E2A2B]/15"
                />
                <button
                  type="button"
                  disabled={!canIncrease}
                  onClick={() => onStepHeadcount(eventId, 1)}
                  aria-label={`Increase ${eventTitle} headcount`}
                  data-testid={`${idPrefix}-headcount-${eventId}-inc`}
                  className="inline-flex items-center justify-center w-8 h-8 rounded-lg border border-[#E6D194] bg-[#FFF9E2] text-[#4D0A14] hover:bg-[#F9E8AE] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
