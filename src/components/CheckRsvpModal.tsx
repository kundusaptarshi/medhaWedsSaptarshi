import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Download,
  Edit3,
  Minus,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import { formatFirestoreUserMessage } from '../firebase';
import type {
  EventRsvpEntry,
  GenericMehendiRsvpEntry,
  GuestSide,
  InvitationRecord,
  MehendiRsvpDraft,
  MehendiRsvpRow,
  MehendiRsvpStatusFilter,
  RsvpAlcoholChoice,
  RsvpAlcoholPreference,
  RsvpAttendance,
  RsvpFoodPreference,
} from '../types';
import { downloadMehendiRsvpCsv } from '../utils/csvExport';
import {
  BLUEPRINT_LIMITS,
  buildInitialMehendiRsvpDraft,
  buildMehendiRsvpRows,
  clampRsvpHeadcount,
  createEmptyMehendiRsvpDraft,
  filterMehendiRsvpRows,
  formatEventAttendanceLabel,
  formatGuestAlcoholChoiceLabel,
  formatGuestAlcoholLabel,
  formatGuestAttendanceLabel,
  formatGuestFoodLabel,
  formatSideLabel,
  formatTimestamp,
  getCleanGenericNicknameValue,
  getGenericInvitationRsvps,
  resizeGuestRsvpDrafts,
  resolveRsvpMinHeadcount,
  RSVP_ALCOHOL_CHOICES,
  summarizeMehendiRsvpRows,
  validateMehendiRsvpDraft,
} from '../utils/invitationLogic';

interface CheckRsvpModalProps {
  isOpen: boolean;
  invitations: InvitationRecord[];
  onClose: () => void;
  onUpdatePersonalRsvp: (
    slug: string,
    entry: EventRsvpEntry | null
  ) => Promise<void>;
  onUpdateGenericRsvps: (
    slug: string,
    nextEntries: GenericMehendiRsvpEntry[],
    toastMessage?: string,
    hasLegacyGenericRsvps?: boolean
  ) => Promise<void>;
}

export const CheckRsvpModal: React.FC<CheckRsvpModalProps> = ({
  isOpen,
  invitations,
  onClose,
  onUpdatePersonalRsvp,
  onUpdateGenericRsvps,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [sideFilter, setSideFilter] = useState<'all' | GuestSide>('all');
  const [statusFilter, setStatusFilter] =
    useState<MehendiRsvpStatusFilter>('all');

  // Inline host editing state (works for both personalized and generic rows)
  const [editingRowKey, setEditingRowKey] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<MehendiRsvpDraft>(
    createEmptyMehendiRsvpDraft()
  );
  const [savingRowKey, setSavingRowKey] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setEditingRowKey(null);
    setEditDraft(createEmptyMehendiRsvpDraft());
    setSaveError(null);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !savingRowKey) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, savingRowKey, onClose]);

  // Prevent background Studio page scrolling while Check RSVP dialog is open
  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [isOpen]);

  const allRows = useMemo(
    () => buildMehendiRsvpRows(invitations),
    [invitations]
  );

  const filteredRows = useMemo(
    () =>
      filterMehendiRsvpRows(allRows, searchQuery, sideFilter, statusFilter),
    [allRows, searchQuery, sideFilter, statusFilter]
  );

  const summary = useMemo(
    () => summarizeMehendiRsvpRows(filteredRows),
    [filteredRows]
  );

  if (!isOpen) return null;

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    sideFilter !== 'all' ||
    statusFilter !== 'all';

  const startInlineEdit = (row: MehendiRsvpRow) => {
    const isGenericRow = row.source === 'generic';
    const canEditHeadcount = isGenericRow || row.withFamily;
    const minHeadcount = resolveRsvpMinHeadcount({
      isGeneric: isGenericRow,
      guestCount: row.fixedGuestCount,
    });
    const initial = buildInitialMehendiRsvpDraft(
      row.entry,
      row.guestName,
      minHeadcount,
      minHeadcount
    );
    setEditingRowKey(row.rowKey);
    const resolvedCount = canEditHeadcount
      ? clampRsvpHeadcount(initial.headcount, minHeadcount, minHeadcount)
      : minHeadcount;
    setEditDraft({
      ...initial,
      headcount: resolvedCount,
      guests: resizeGuestRsvpDrafts(initial.guests, resolvedCount),
    });
    setSaveError(null);
  };

  const handleEditGuestAttendance = (
    row: MehendiRsvpRow,
    idx: number,
    opt: RsvpAttendance
  ) => {
    const isGenericRow = row.source === 'generic';
    const canEditHeadcount = isGenericRow || row.withFamily;
    const minHeadcount = resolveRsvpMinHeadcount({
      isGeneric: isGenericRow,
      guestCount: row.fixedGuestCount,
    });
    setSaveError(null);
    setEditDraft((cur) => {
      const targetCount = canEditHeadcount
        ? clampRsvpHeadcount(cur.headcount, minHeadcount, minHeadcount)
        : minHeadcount;
      const next = resizeGuestRsvpDrafts(cur.guests, targetCount).map(
        (g, i) => {
          if (i !== idx) return g;
          if (!isGenericRow && g.attending === opt) {
            return {
              attending: '' as const,
              foodPreference: '' as const,
              alcoholPreference: '' as const,
              alcoholChoice: '' as const,
            };
          }
          if (opt === 'not_coming') {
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
      return { ...cur, headcount: targetCount, guests: next };
    });
  };

  const handleAdjustEditHeadcount = (row: MehendiRsvpRow, delta: number) => {
    const minHeadcount = resolveRsvpMinHeadcount({
      isGeneric: row.source === 'generic',
      guestCount: row.fixedGuestCount,
    });
    setSaveError(null);
    setEditDraft((cur) => {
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

  const handleEditGuestFood = (idx: number, opt: RsvpFoodPreference) => {
    setSaveError(null);
    setEditDraft((cur) => {
      const next = resizeGuestRsvpDrafts(cur.guests, cur.headcount).map((g, i) =>
        i === idx ? { ...g, foodPreference: opt } : g
      );
      return { ...cur, guests: next };
    });
  };

  const handleEditGuestAlcohol = (idx: number, opt: RsvpAlcoholPreference) => {
    setSaveError(null);
    setEditDraft((cur) => {
      const next = resizeGuestRsvpDrafts(cur.guests, cur.headcount).map((g, i) =>
        i === idx
          ? {
              ...g,
              alcoholPreference: opt,
              alcoholChoice: opt === 'alcohol' ? g.alcoholChoice : '',
            }
          : g
      );
      return { ...cur, guests: next };
    });
  };

  const handleEditGuestAlcoholChoice = (
    idx: number,
    choice: RsvpAlcoholChoice | ''
  ) => {
    setSaveError(null);
    setEditDraft((cur) => {
      const next = resizeGuestRsvpDrafts(cur.guests, cur.headcount).map((g, i) =>
        i === idx ? { ...g, alcoholChoice: choice } : g
      );
      return { ...cur, guests: next };
    });
  };

  const handleSaveRow = async (row: MehendiRsvpRow) => {
    const isGenericRow = row.source === 'generic';
    const canEditHeadcount = isGenericRow || row.withFamily;
    const minHeadcount = resolveRsvpMinHeadcount({
      isGeneric: isGenericRow,
      guestCount: row.fixedGuestCount,
    });
    const validation = validateMehendiRsvpDraft(editDraft, {
      requireGuestName: isGenericRow,
      allowEmptyAttendance: !isGenericRow,
      fixedHeadcount: canEditHeadcount ? undefined : minHeadcount,
      minHeadcount: canEditHeadcount ? minHeadcount : undefined,
    });
    if (!validation.valid) {
      setSaveError(validation.errors[0]);
      return;
    }

    setSavingRowKey(row.rowKey);
    setSaveError(null);
    try {
      if (!isGenericRow) {
        await onUpdatePersonalRsvp(row.slug, validation.entry);
      } else {
        const parentDoc = invitations.find((inv) => inv.slug === row.slug);
        if (!parentDoc || !row.genericEntryId || !validation.entry) {
          throw new Error('Could not find the generic invitation record.');
        }
        const currentAll = getGenericInvitationRsvps(parentDoc);
        const remaining = currentAll.filter(
          (item) => item.id !== row.genericEntryId
        );
        const updatedEntry: GenericMehendiRsvpEntry = {
          id: row.genericEntryId,
          guestName: validation.guestName,
          attending: validation.entry.attending,
          headcount: validation.entry.headcount,
          guests: validation.entry.guests,
          respondedAtMs: Math.floor(Date.now()),
        };
        const hasLegacy = (parentDoc.genericRsvps?.length ?? 0) > 0;
        await onUpdateGenericRsvps(
          row.slug,
          [...remaining, updatedEntry],
          `Updated Mehendi/Cocktail RSVP for ${validation.guestName}`,
          hasLegacy
        );
      }
      setEditingRowKey(null);
      setEditDraft(createEmptyMehendiRsvpDraft());
    } catch (err) {
      setSaveError(
        formatFirestoreUserMessage(err, 'Unable to save RSVP right now.')
      );
    } finally {
      setSavingRowKey(null);
    }
  };

  const handleRemoveGenericRow = async (row: MehendiRsvpRow) => {
    if (row.source !== 'generic' || !row.genericEntryId) return;
    const parentDoc = invitations.find((inv) => inv.slug === row.slug);
    if (!parentDoc) return;

    setSavingRowKey(row.rowKey);
    setSaveError(null);
    try {
      const remaining = getGenericInvitationRsvps(parentDoc).filter(
        (item) => item.id !== row.genericEntryId
      );
      const hasLegacy = (parentDoc.genericRsvps?.length ?? 0) > 0;
      await onUpdateGenericRsvps(
        row.slug,
        remaining,
        `Removed RSVP entry for ${row.guestName}`,
        hasLegacy
      );
      setEditingRowKey(null);
      setEditDraft(createEmptyMehendiRsvpDraft());
    } catch (err) {
      setSaveError(
        formatFirestoreUserMessage(err, 'Unable to remove RSVP entry.')
      );
    } finally {
      setSavingRowKey(null);
    }
  };

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="check-rsvp-title"
      data-testid="check-rsvp-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#231618]/65 p-3 sm:p-4 overflow-hidden"
      onClick={() => {
        if (!savingRowKey) onClose();
      }}
    >
      <div
        className="w-full max-w-5xl max-h-[90dvh] flex flex-col rounded-2xl bg-[#FFF9E2] border border-[#E6D194] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Pinned Header */}
        <div className="bg-[#4D0A14] text-[#FAF5EC] px-5 sm:px-6 py-4 sm:py-5 border-b border-[#DFBE7B]/25 flex flex-wrap items-end justify-between gap-4 shrink-0">
          <div>
            <p className="text-[11px] font-medium tracking-[0.2em] uppercase text-[#DFBE7B]">
              Mehendi / Cocktail Only
            </p>
            <h2
              id="check-rsvp-title"
              className="mt-1 font-editorial text-3xl leading-tight font-medium text-[#FAF5EC]"
            >
              Check RSVP
            </h2>
            <p className="mt-1 text-xs text-[#EAD29F]/85 tabular-nums">
              Showing {filteredRows.length} of {allRows.length}{' '}
              {allRows.length === 1 ? 'invitation response' : 'invitation responses'}
            </p>
          </div>

          <button
            type="button"
            onClick={() => downloadMehendiRsvpCsv(filteredRows)}
            disabled={filteredRows.length === 0}
            data-testid="export-mehendi-rsvp-csv"
            className="inline-flex items-center gap-2 rounded-xl border border-[#DFBE7B]/50 bg-[#3A070E]/70 px-3.5 py-2 text-xs font-medium text-[#FAF5EC] hover:bg-[#63111D] disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-[#DFBE7B]" aria-hidden="true" />
            Export CSV
          </button>
        </div>

        {/* Scrollable Modal Body (Summary + Filters + Per-Guest RSVP Table) */}
        <div
          data-testid="check-rsvp-scroll-body"
          className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain studio-scroll"
          style={{ WebkitOverflowScrolling: 'touch' }}
        >
          {/* Aggregated Summary Header Block */}
          <div
            data-testid="mehendi-rsvp-summary"
            className="px-5 sm:px-6 py-3.5 border-b border-[#E6D194]/80 bg-[#FDF3D0]/85 text-xs text-[#4C373A] tabular-nums space-y-2"
          >
          {/* Row 1: Attendance + Food + Beverage Totals */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="rounded-lg border border-[#E6D194]/80 bg-[#FFFDF0] px-3 py-2">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8E7679]">
                Attendance
              </p>
              <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span data-testid="summary-coming-count">
                  <strong className="font-semibold text-[#1E5E3E]">
                    {summary.coming}
                  </strong>{' '}
                  Coming
                </span>
                <span aria-hidden="true" className="text-[#C89D54]">·</span>
                <span data-testid="summary-not-coming-count">
                  <strong className="font-semibold text-[#9E2A2B]">
                    {summary.notComing}
                  </strong>{' '}
                  Not Coming
                </span>
                <span aria-hidden="true" className="text-[#C89D54]">·</span>
                <span data-testid="summary-pending-count">
                  <strong className="font-semibold text-[#4D0A14]">
                    {summary.pending}
                  </strong>{' '}
                  Pending
                </span>
              </p>
            </div>

            <div className="rounded-lg border border-[#E6D194]/80 bg-[#FFFDF0] px-3 py-2">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8E7679]">
                Food
              </p>
              <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span data-testid="summary-veg-count">
                  Veg <strong className="font-semibold text-[#231618]">{summary.veg}</strong>
                </span>
                <span aria-hidden="true" className="text-[#C89D54]">·</span>
                <span data-testid="summary-nonveg-count">
                  Non-Veg{' '}
                  <strong className="font-semibold text-[#231618]">
                    {summary.nonVeg}
                  </strong>
                </span>
              </p>
            </div>

            <div className="rounded-lg border border-[#E6D194]/80 bg-[#FFFDF0] px-3 py-2">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#8E7679]">
                Beverage
              </p>
              <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span data-testid="summary-alcohol-count">
                  Alcohol{' '}
                  <strong className="font-semibold text-[#231618]">
                    {summary.alcohol}
                  </strong>
                </span>
                <span aria-hidden="true" className="text-[#C89D54]">·</span>
                <span data-testid="summary-noalcohol-count">
                  Non-Alcohol{' '}
                  <strong className="font-semibold text-[#231618]">
                    {summary.noAlcohol}
                  </strong>
                </span>
              </p>
            </div>
          </div>

          {/* Row 2: Complete Breakdown Across All 6 Alcohol Types */}
          <div
            data-testid="summary-alcohol-breakdown"
            className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#6B5457]"
          >
            <span className="font-semibold uppercase tracking-[0.12em] text-[#8E7679] text-[10px]">
              Alcohol Breakdown:
            </span>
            {RSVP_ALCOHOL_CHOICES.map((opt) => (
              <span
                key={opt.value}
                data-testid={`summary-alcohol-${opt.value}`}
                className="whitespace-nowrap"
              >
                {opt.label}{' '}
                <strong className="font-semibold text-[#4D0A14]">
                  {summary.alcoholChoices[opt.value]}
                </strong>
              </span>
            ))}
          </div>
        </div>

          {/* Search + Side Filter + Attendance Filter */}
          <div className="px-5 sm:px-6 py-3.5 border-b border-[#E6D194] bg-[#FFF9E2] grid grid-cols-1 sm:grid-cols-12 gap-2.5">
          <div className="relative sm:col-span-6">
            <Search
              className="w-4 h-4 text-[#8E7679] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search guest name or nickname…"
              aria-label="Search Mehendi and Cocktail RSVPs by guest name or nickname"
              className="w-full rounded-lg border border-[#E6D194] bg-[#FFFDF0] pl-9 pr-3 py-2 text-sm text-[#231618] placeholder:text-[#9A8588] focus:outline-none focus:border-[#9E2A2B] focus:ring-2 focus:ring-[#9E2A2B]/15"
            />
          </div>

          <div className="sm:col-span-3">
            <select
              value={sideFilter}
              onChange={(e) =>
                setSideFilter(e.target.value as 'all' | GuestSide)
              }
              aria-label="Filter RSVPs by bride side or groom side"
              className="w-full rounded-lg border border-[#E6D194] bg-[#FFFDF0] px-3 py-2 text-sm text-[#231618] focus:outline-none focus:border-[#9E2A2B] focus:ring-2 focus:ring-[#9E2A2B]/15 cursor-pointer"
            >
              <option value="all">All sides</option>
              <option value="bride">Bride Side</option>
              <option value="groom">Groom Side</option>
            </select>
          </div>

          <div className="sm:col-span-3">
            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as MehendiRsvpStatusFilter)
              }
              aria-label="Filter RSVPs by attendance status"
              className="w-full rounded-lg border border-[#E6D194] bg-[#FFFDF0] px-3 py-2 text-sm text-[#231618] focus:outline-none focus:border-[#9E2A2B] focus:ring-2 focus:ring-[#9E2A2B]/15 cursor-pointer"
            >
              <option value="all">All responses</option>
              <option value="coming">Coming</option>
              <option value="not_coming">Not Coming</option>
              <option value="pending">Pending</option>
            </select>
          </div>
        </div>

          {/* Per-Guest Expanded Mehendi / Cocktail RSVP Table */}
          <div
            data-testid="rsvp-overview-list"
            className="px-5 sm:px-6 py-4"
          >
          {filteredRows.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#DECDB6] py-12 px-6 text-center">
              <p className="font-editorial text-2xl text-[#4D0A14]">
                {allRows.length === 0
                  ? 'No Mehendi / Cocktail RSVPs yet'
                  : 'No matching RSVPs'}
              </p>
              <p className="mt-1.5 text-xs text-[#7A6265] max-w-sm mx-auto">
                {allRows.length === 0
                  ? 'Only invitations with the Mehendi/Cocktail event selected (including submissions from generic invites) appear here.'
                  : 'Try clearing your search term or changing the side and attendance filters.'}
              </p>
              {allRows.length > 0 && hasActiveFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSideFilter('all');
                    setStatusFilter('all');
                  }}
                  className="mt-4 px-3.5 py-1.5 rounded-lg border border-[#DECDB6] text-xs font-medium text-[#7F1924] hover:bg-[#FAF1E4] transition-colors cursor-pointer"
                >
                  Reset filters
                </button>
              )}
            </div>
          ) : (
            <div className="rounded-xl border border-[#E6D194] bg-[#FFFDF0] overflow-hidden">
              {/* Desktop Column Header */}
              <div className="hidden md:grid md:grid-cols-12 gap-3 px-4 py-2.5 bg-[#FDF3D0] border-b border-[#E6D194] text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#7A6265]">
                <div className="col-span-4">Invitation / Respondent</div>
                <div className="col-span-2">Attendance</div>
                <div className="col-span-5">Per-Guest Preferences</div>
                <div className="col-span-1 text-right">Edit</div>
              </div>

              <div className="divide-y divide-[#EDE0C4]">
                {filteredRows.map((row) => {
                  const isEditing = editingRowKey === row.rowKey;
                  const isGenericRow = row.source === 'generic';
                  const canEditHeadcount = isGenericRow || row.withFamily;
                  const rowMinHeadcount = resolveRsvpMinHeadcount({
                    isGeneric: isGenericRow,
                    guestCount: row.fixedGuestCount,
                  });
                  const statusLabel = formatEventAttendanceLabel(row.entry);
                  const guestsList = row.entry?.guests ?? [];
                  const comingCount = guestsList.filter(
                    (g) => g.attending === 'coming'
                  ).length;
                  const notComingCount = guestsList.filter(
                    (g) => g.attending === 'not_coming'
                  ).length;
                  const isMixedParty = comingCount > 0 && notComingCount > 0;

                  const statusColorClass = !row.entry
                    ? 'text-[#6B5457]'
                    : isMixedParty
                      ? 'text-[#7F1924] font-semibold'
                      : comingCount > 0
                        ? 'text-[#1E5E3E] font-semibold'
                        : 'text-[#9E2A2B] font-semibold';

                  return (
                    <div
                      key={row.rowKey}
                      data-testid="rsvp-row"
                      data-rsvp-source={row.source}
                    >
                      <div className="px-4 py-3.5 grid grid-cols-1 md:grid-cols-12 items-start gap-x-3 gap-y-2.5 text-xs">
                        {/* Guest Name & Metadata */}
                        <div className="md:col-span-4 min-w-0">
                          <p
                            data-testid="rsvp-row-guest-name"
                            className="font-editorial text-xl font-medium text-[#231618] leading-snug truncate"
                          >
                            {row.guestName}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#7A6265] leading-snug">
                            <span className="font-semibold text-[#4D0A14]">
                              {formatSideLabel(row.side)}
                            </span>
                            {isGenericRow && (
                              <>
                                {' · '}
                                <span
                                  data-testid="rsvp-row-generic-nickname"
                                  className="inline-flex items-baseline gap-1"
                                >
                                  <span
                                    data-testid="rsvp-nickname-label"
                                    className="italic text-[10.5px] font-normal text-[#7A6265]"
                                  >
                                    Nickname:
                                  </span>{' '}
                                  <span
                                    data-testid="rsvp-nickname-value"
                                    className="text-[12px] font-medium text-[#7F1924]"
                                  >
                                    {getCleanGenericNicknameValue(
                                      row.genericNickname ?? row.slug
                                    )}
                                  </span>
                                </span>
                              </>
                            )}
                            {row.respondedAtMs > 0 ? (
                              <span className="tabular-nums">
                                {' · '}
                                {formatTimestamp(row.respondedAtMs)}
                              </span>
                            ) : null}
                          </p>
                        </div>

                        {/* Attendance + Headcount */}
                        <div className="md:col-span-2">
                          <span className="text-[10px] uppercase tracking-wider text-[#8E7679] block md:hidden">
                            Attendance
                          </span>
                          <span
                            data-testid="rsvp-row-attendance"
                            className={statusColorClass}
                          >
                            {statusLabel}
                          </span>
                          {guestsList.length > 0 && !isMixedParty && (
                            <p className="mt-0.5 text-[11px] text-[#6B5457] tabular-nums">
                              {guestsList.length}{' '}
                              {guestsList.length === 1 ? 'guest' : 'guests'}
                            </p>
                          )}
                        </div>

                        {/* Per-Guest Attendance & Preference Rows */}
                        <div className="md:col-span-5">
                          {guestsList.length > 0 ? (
                            <div className="space-y-1.5">
                              {guestsList.map((guest, gIdx) => {
                                const isGuestComing =
                                  guest.attending === 'coming';
                                const foodText = formatGuestFoodLabel(guest);
                                const alcoholText =
                                  formatGuestAlcoholLabel(guest);
                                const choiceText =
                                  formatGuestAlcoholChoiceLabel(guest);
                                return (
                                  <div
                                    key={gIdx}
                                    data-testid="rsvp-guest-preference-entry"
                                    className="flex flex-wrap items-center gap-x-2 gap-y-0.5 rounded-lg border border-[#EDE0C4] bg-[#FFF9E2]/65 px-2.5 py-1.5 text-[11.5px]"
                                  >
                                    <span className="font-semibold text-[#4D0A14] min-w-[54px]">
                                      Guest {gIdx + 1}:
                                    </span>
                                    <span
                                      className={`font-semibold ${
                                        isGuestComing
                                          ? 'text-[#1E5E3E]'
                                          : 'text-[#9E2A2B]'
                                      }`}
                                    >
                                      {formatGuestAttendanceLabel(guest)}
                                    </span>
                                    {isGuestComing && (
                                      <>
                                        <span
                                          aria-hidden="true"
                                          className="text-[#C89D54]"
                                        >
                                          ·
                                        </span>
                                        <span className="text-[#231618] font-medium">
                                          {foodText}
                                        </span>
                                        <span
                                          aria-hidden="true"
                                          className="text-[#C89D54]"
                                        >
                                          ·
                                        </span>
                                        <span className="text-[#231618]">
                                          {alcoholText}
                                        </span>
                                        {guest.alcoholPreference ===
                                          'alcohol' && (
                                          <>
                                            <span
                                              aria-hidden="true"
                                              className="text-[#C89D54]"
                                            >
                                              ·
                                            </span>
                                            <span className="font-medium text-[#7F1924]">
                                              {choiceText}
                                            </span>
                                          </>
                                        )}
                                      </>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          ) : (
                            <span className="text-[#8E7679]">—</span>
                          )}
                        </div>

                        {/* Edit Toggle */}
                        <div className="md:col-span-1 flex md:justify-end">
                          <button
                            type="button"
                            onClick={() =>
                              isEditing
                                ? setEditingRowKey(null)
                                : startInlineEdit(row)
                            }
                            aria-label={`Edit Mehendi RSVP for ${row.guestName}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#E6D194] bg-[#FFF9E2] px-2.5 py-1.5 text-[11px] font-medium text-[#4C373A] hover:border-[#9E2A2B]/50 hover:bg-[#F9E8AE] hover:text-[#4D0A14] transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <Edit3 className="w-3 h-3" aria-hidden="true" />
                            {isEditing ? 'Close' : 'Edit'}
                          </button>
                        </div>
                      </div>

                      {/* Inline Multi-Guest Mehendi/Cocktail Editor */}
                      {isEditing && (
                        <div
                          data-testid="rsvp-inline-editor"
                          className="px-4 py-4 bg-[#FFF9E2] border-t border-[#E6D194]/70 space-y-3.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-[11px] text-[#7A6265]">
                              Editing Mehendi / Cocktail RSVP for{' '}
                              <strong className="text-[#4D0A14]">
                                {row.guestName}
                              </strong>
                            </p>
                            {!isGenericRow && (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditDraft(
                                    createEmptyMehendiRsvpDraft(
                                      editDraft.guestName,
                                      rowMinHeadcount
                                    )
                                  );
                                  setSaveError(null);
                                }}
                                className="inline-flex items-center gap-1 rounded-md border border-[#E6D194] bg-[#FFFDF0] px-2.5 py-1 text-[11px] font-medium text-[#7F1924] hover:bg-[#F9E8AE] transition-colors cursor-pointer"
                              >
                                <RotateCcw
                                  className="w-3 h-3"
                                  aria-hidden="true"
                                />
                                Clear
                              </button>
                            )}
                          </div>

                          {(isGenericRow || canEditHeadcount) && (
                            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                              {isGenericRow && (
                                <div className="sm:col-span-6">
                                  <label
                                    htmlFor={`edit-generic-name-${row.rowKey}`}
                                    className="block text-[11px] font-semibold text-[#4C373A] mb-1"
                                  >
                                    Guest Name
                                  </label>
                                  <input
                                    id={`edit-generic-name-${row.rowKey}`}
                                    type="text"
                                    maxLength={BLUEPRINT_LIMITS.GUEST_NAME_MAX}
                                    value={editDraft.guestName}
                                    onChange={(e) => {
                                      setSaveError(null);
                                      setEditDraft((cur) => ({
                                        ...cur,
                                        guestName: e.target.value,
                                      }));
                                    }}
                                    className="w-full rounded-lg border border-[#E6D194] bg-[#FFFDF0] px-2.5 py-1.5 text-xs text-[#231618] focus:outline-none focus:border-[#9E2A2B]"
                                  />
                                </div>
                              )}

                              {/* Headcount Controls (With Family or Generic) */}
                              {canEditHeadcount && (
                                <div
                                  className={
                                    isGenericRow
                                      ? 'sm:col-span-6'
                                      : 'sm:col-span-12'
                                  }
                                >
                                  <span className="block text-[11px] font-semibold text-[#4C373A] mb-1">
                                    Guests
                                  </span>
                                  <div className="inline-flex items-center gap-2">
                                      <button
                                        type="button"
                                        disabled={
                                          editDraft.headcount <= rowMinHeadcount
                                        }
                                        onClick={() =>
                                          handleAdjustEditHeadcount(row, -1)
                                        }
                                        aria-label="Decrease headcount"
                                        className="inline-flex items-center justify-center w-7 h-7 rounded-md border border-[#E6D194] bg-[#FFFDF0] text-[#4D0A14] hover:bg-[#F9E8AE] disabled:opacity-40 cursor-pointer"
                                      >
                                        <Minus className="w-3.5 h-3.5" />
                                      </button>
                                      <span className="min-w-[1.5rem] text-center font-semibold text-sm text-[#4D0A14] tabular-nums">
                                        {editDraft.headcount}
                                      </span>
                                      <button
                                        type="button"
                                        disabled={
                                          editDraft.headcount >=
                                          BLUEPRINT_LIMITS.RSVP_HEADCOUNT_MAX
                                        }
                                        onClick={() =>
                                          handleAdjustEditHeadcount(row, 1)
                                        }
                                        aria-label="Increase headcount"
                                        className="inline-flex items-center justify-center w-7 h-7 rounded-md border border-[#E6D194] bg-[#FFFDF0] text-[#4D0A14] hover:bg-[#F9E8AE] disabled:opacity-40 cursor-pointer"
                                      >
                                      <Plus className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          )}

                          {/* Per-Guest Attendance & Preference Rows inside Editor */}
                          <div className="space-y-2">
                            {resizeGuestRsvpDrafts(
                              editDraft.guests,
                              canEditHeadcount
                                ? editDraft.headcount
                                : row.fixedGuestCount
                            ).map((guest, gIdx) => {
                              const individualLabel =
                                !isGenericRow &&
                                !row.withFamily &&
                                row.guestLabels[gIdx]
                                  ? row.guestLabels[gIdx]
                                  : null;
                              return (
                                <div
                                  key={gIdx}
                                  data-testid={`edit-guest-row-${gIdx}`}
                                  className="rounded-lg border border-[#E6D194] bg-[#FFFDF0] px-3 py-2.5 space-y-2"
                                >
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex items-baseline gap-2 min-w-0">
                                      <span className="text-xs font-semibold text-[#4D0A14]">
                                        Guest {gIdx + 1}
                                      </span>
                                      {individualLabel && (
                                        <span className="text-[11px] text-[#7A6265] truncate">
                                          {individualLabel}
                                        </span>
                                      )}
                                    </div>

                                    {/* Per-Guest Coming / Not Coming */}
                                    <div className="inline-flex gap-1.5 shrink-0">
                                      {(['coming', 'not_coming'] as const).map(
                                        (opt) => {
                                          const isSelected =
                                            guest.attending === opt;
                                          const activeStyle =
                                            opt === 'coming'
                                              ? 'border-[#1E5E3E] bg-[#E6F2EA] text-[#184E32]'
                                              : 'border-[#9E2A2B] bg-[#F8E2E0] text-[#7F1924]';
                                          return (
                                            <button
                                              key={opt}
                                              type="button"
                                              onClick={() =>
                                                handleEditGuestAttendance(
                                                  row,
                                                  gIdx,
                                                  opt
                                                )
                                              }
                                              aria-pressed={isSelected}
                                              data-testid={`edit-guest-${gIdx}-attending-${opt}`}
                                              className={`rounded-md border px-2.5 py-1 text-[11px] font-semibold cursor-pointer select-none whitespace-nowrap ${
                                                isSelected
                                                  ? activeStyle
                                                  : 'border-[#E6D194] bg-[#FFF9E2]/60 text-[#4C373A] hover:border-[#C89D54]'
                                              }`}
                                            >
                                              {opt === 'coming'
                                                ? 'Coming'
                                                : 'Not Coming'}
                                            </button>
                                          );
                                        }
                                      )}
                                    </div>
                                  </div>

                                  {guest.attending === 'coming' ? (
                                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center pt-2 border-t border-[#EDE0C4]/80">
                                      {/* Food */}
                                      <div className="sm:col-span-4 flex gap-1.5">
                                        {(['veg', 'non_veg'] as const).map(
                                          (opt) => (
                                            <button
                                              key={opt}
                                              type="button"
                                              onClick={() =>
                                                handleEditGuestFood(gIdx, opt)
                                              }
                                              className={`flex-1 rounded-md border px-2 py-1 text-[11px] font-medium cursor-pointer ${
                                                guest.foodPreference === opt
                                                  ? 'border-[#9E2A2B] bg-[#F9E8AE] text-[#4D0A14]'
                                                  : 'border-[#E6D194] bg-[#FFF9E2]/60 text-[#4C373A]'
                                              }`}
                                            >
                                              {opt === 'veg'
                                                ? 'Veg'
                                                : 'Non-Veg'}
                                            </button>
                                          )
                                        )}
                                      </div>

                                      {/* Beverage */}
                                      <div className="sm:col-span-4 flex gap-1.5">
                                        {(['alcohol', 'no_alcohol'] as const).map(
                                          (opt) => (
                                            <button
                                              key={opt}
                                              type="button"
                                              onClick={() =>
                                                handleEditGuestAlcohol(
                                                  gIdx,
                                                  opt
                                                )
                                              }
                                              className={`flex-1 rounded-md border px-2 py-1 text-[11px] font-medium cursor-pointer whitespace-nowrap ${
                                                guest.alcoholPreference === opt
                                                  ? 'border-[#9E2A2B] bg-[#F9E8AE] text-[#4D0A14]'
                                                  : 'border-[#E6D194] bg-[#FFF9E2]/60 text-[#4C373A]'
                                              }`}
                                            >
                                              {opt === 'alcohol'
                                                ? 'Alcohol'
                                                : 'Non-Alcohol'}
                                            </button>
                                          )
                                        )}
                                      </div>

                                      {/* Conditional Alcohol Type */}
                                      <div className="sm:col-span-4">
                                        {guest.alcoholPreference ===
                                        'alcohol' ? (
                                          <select
                                            aria-label={`Guest ${gIdx + 1} alcohol type`}
                                            value={guest.alcoholChoice}
                                            onChange={(e) =>
                                              handleEditGuestAlcoholChoice(
                                                gIdx,
                                                e.target.value as
                                                  | RsvpAlcoholChoice
                                                  | ''
                                              )
                                            }
                                            className="w-full rounded-md border border-[#E6D194] bg-[#FFF9E2]/80 px-2 py-1 text-[11px] text-[#231618] focus:outline-none focus:border-[#9E2A2B] cursor-pointer"
                                          >
                                            <option value="">
                                              Select drink…
                                            </option>
                                            {RSVP_ALCOHOL_CHOICES.map((opt) => (
                                              <option
                                                key={opt.value}
                                                value={opt.value}
                                              >
                                                {opt.label}
                                              </option>
                                            ))}
                                          </select>
                                        ) : (
                                          <span className="text-[11px] text-[#8E7679]">
                                            —
                                          </span>
                                        )}
                                      </div>
                                    </div>
                                  ) : (
                                    <p className="text-[11px] italic text-[#8E7679]">
                                      {guest.attending === 'not_coming'
                                        ? 'Marked as not attending'
                                        : 'Select Coming or Not Coming above'}
                                    </p>
                                  )}
                                </div>
                              );
                            })}
                          </div>

                          {saveError && (
                            <p
                              role="alert"
                              className="text-xs font-medium text-[#9E2A2B]"
                            >
                              {saveError}
                            </p>
                          )}

                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                            <div>
                              {isGenericRow && (
                                <button
                                  type="button"
                                  onClick={() => handleRemoveGenericRow(row)}
                                  disabled={savingRowKey === row.rowKey}
                                  className="inline-flex items-center gap-1 rounded-lg border border-[#9E2A2B]/30 px-2.5 py-1.5 text-xs font-medium text-[#9E2A2B] hover:bg-[#9E2A2B]/10 disabled:opacity-50 cursor-pointer"
                                >
                                  <Trash2
                                    className="w-3.5 h-3.5"
                                    aria-hidden="true"
                                  />
                                  Remove entry
                                </button>
                              )}
                            </div>

                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingRowKey(null);
                                  setEditDraft(createEmptyMehendiRsvpDraft());
                                }}
                                disabled={savingRowKey === row.rowKey}
                                className="px-3 py-1.5 rounded-lg border border-[#E6D194] text-xs font-medium text-[#4C373A] hover:bg-[#F9E8AE] cursor-pointer"
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSaveRow(row)}
                                disabled={savingRowKey === row.rowKey}
                                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#A13030] text-xs font-semibold text-[#FAF5EC] hover:bg-[#842222] disabled:opacity-60 cursor-pointer"
                              >
                                <Check
                                  className="w-3.5 h-3.5"
                                  aria-hidden="true"
                                />
                                {savingRowKey === row.rowKey
                                  ? 'Saving…'
                                  : 'Save RSVP'}
                              </button>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
          </div>
        </div>

        {/* Pinned Footer Action */}
        <div className="px-5 sm:px-6 py-3.5 bg-[#FDF3D0] border-t border-[#E6D194] flex justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            disabled={Boolean(savingRowKey)}
            data-testid="check-rsvp-modal-close"
            className="min-h-[40px] rounded-lg bg-[#4D0A14] px-5 py-2 text-xs font-semibold tracking-[0.14em] uppercase text-[#FAF5EC] hover:bg-[#63111D] disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#DFBE7B]"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );

  if (typeof document === 'undefined') return modalContent;
  return createPortal(modalContent, document.body);
};
