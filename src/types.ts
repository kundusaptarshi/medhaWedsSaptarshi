export type GuestSide = 'bride' | 'groom';
export type InviteSideMode = GuestSide | 'generic';

export type RsvpAttendance = 'coming' | 'not_coming';
export type RsvpMehendiPreference = 'wearing_mehendi' | 'not_wearing_mehendi';

export interface GuestRsvpPreference {
  attending: RsvpAttendance;
  mehendiPreference: RsvpMehendiPreference | null;
}

export interface GuestRsvpPreferenceDraft {
  attending: RsvpAttendance | '';
  mehendiPreference: RsvpMehendiPreference | '';
}

export interface EventRsvpEntry {
  attending: RsvpAttendance;
  headcount: number | null;
  guests: GuestRsvpPreference[];
}

export interface MehendiRsvpDraft {
  guestName: string;
  headcount: number;
  guests: GuestRsvpPreferenceDraft[];
}

export interface GenericMehendiRsvpEntry {
  id: string;
  guestName: string;
  attending: RsvpAttendance;
  headcount: number | null;
  guests: GuestRsvpPreference[];
  respondedAtMs: number;
}

export interface InvitationRsvp {
  byEvent: Record<string, EventRsvpEntry>;
  respondedAtMs: number;
}

export interface WeddingEvent {
  id: string;
  title: string;
  sortOrder: number;
}

export interface InvitationRecord {
  slug: string;
  isGeneric?: boolean;
  /** Internal Studio tracking nickname formatted as TMP_<nickname> for generic invites (never displayed publicly). */
  nickname?: string;
  /** Optional public display name shown on generic invitations (e.g. "Manhattan Associates Colleagues"). */
  publicDisplayName?: string;
  side: GuestSide;
  guestNames: string[];
  withFamily: boolean;
  displayGuestName: string;
  eventIds: string[];
  /** Optional per-event maximum RSVP headcount configured in Studio (e.g. { 'mehendi-cocktail': 2 }). */
  eventHeadcounts?: Record<string, number>;
  rsvp: InvitationRsvp | null;
  /** Multi-guest RSVP array stored directly on persistent generic invitations. */
  rsvps?: GenericMehendiRsvpEntry[];
  /** Legacy field fallback for previously stored generic RSVP entries. */
  genericRsvps?: GenericMehendiRsvpEntry[];
  createdBy: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface MehendiRsvpRow {
  rowKey: string;
  source: 'personal' | 'generic';
  slug: string;
  genericEntryId?: string;
  genericNickname?: string;
  side: GuestSide;
  guestName: string;
  withFamily: boolean;
  fixedGuestCount: number;
  /** Optional Studio-configured maximum RSVP headcount for Mehendi/Cocktail. */
  configuredMaxHeadcount?: number;
  guestLabels: string[];
  entry: EventRsvpEntry | null;
  respondedAtMs: number;
  sortTimestamp: number;
}

export type MehendiRsvpStatusFilter = 'all' | 'coming' | 'not_coming' | 'pending';

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}
