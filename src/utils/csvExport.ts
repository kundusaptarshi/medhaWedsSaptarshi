import type { InvitationRecord, MehendiRsvpRow } from '../types';
import {
  buildInvitationUrl,
  formatEventAttendanceLabel,
  formatGuestAlcoholChoiceLabel,
  formatGuestAlcoholLabel,
  formatGuestAttendanceLabel,
  formatGuestFoodLabel,
  formatSideLabel,
} from './invitationLogic';
import { downloadBlob } from './zipBuilder';

export const UTF8_BOM = '\uFEFF';
export const DEFAULT_INVITE_LINKS_CSV_FILENAME = 'filtered-invite-links.csv';
export const DEFAULT_MEHENDI_RSVP_CSV_FILENAME = 'mehendi-cocktail-rsvps.csv';

export type CsvInvitationLike = Pick<
  InvitationRecord,
  'slug' | 'displayGuestName' | 'guestNames'
>;

/**
 * Escapes a single CSV field per RFC 4180:
 * wraps in double quotes and doubles internal quotes whenever the value
 * contains a comma, double quote, carriage return, or newline.
 */
export function escapeCsvCell(value: string): string {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Resolves the guest display name for CSV export, preferring the formatted
 * displayGuestName and falling back to comma-joined guestNames.
 */
export function getCsvGuestDisplayName(inv: CsvInvitationLike): string {
  const formatted = inv.displayGuestName?.trim();
  if (formatted) return formatted;
  return (inv.guestNames ?? [])
    .map((name) => name.trim())
    .filter(Boolean)
    .join(', ');
}

/**
 * Builds a UTF-8 BOM-prefixed CSV string containing `Guest Name,Invite Link`
 * for the given (filtered) invitations in their current display order.
 */
export function buildFilteredInviteLinksCsv(
  invitations: ReadonlyArray<CsvInvitationLike>,
  origin?: string
): string {
  const rows: string[] = ['Guest Name,Invite Link'];

  for (const inv of invitations) {
    const guestName = getCsvGuestDisplayName(inv);
    const inviteLink = buildInvitationUrl(inv.slug, origin);
    rows.push(`${escapeCsvCell(guestName)},${escapeCsvCell(inviteLink)}`);
  }

  return `${UTF8_BOM}${rows.join('\r\n')}\r\n`;
}

/**
 * Triggers a browser CSV file download for the currently filtered invitations.
 * Returns false if there are no invitations to export.
 */
export function downloadFilteredInviteLinksCsv(
  invitations: ReadonlyArray<CsvInvitationLike>,
  filename = DEFAULT_INVITE_LINKS_CSV_FILENAME,
  origin?: string
): boolean {
  if (invitations.length === 0) return false;
  const csvContent = buildFilteredInviteLinksCsv(invitations, origin);
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  downloadBlob(blob, filename);
  return true;
}

/**
 * Builds a UTF-8 BOM-prefixed CSV string for Mehendi/Cocktail RSVP rows,
 * expanding each individual guest into its own row with per-guest Coming / Not Coming status.
 */
export function buildMehendiRsvpCsv(
  rsvpRows: ReadonlyArray<MehendiRsvpRow>
): string {
  const lines: string[] = [
    'Guest Name,Side,Invite Type,Tracking Nickname,Attendance,Headcount,Guest Row,Food Preference,Beverage Preference,Alcohol Type',
  ];

  for (const row of rsvpRows) {
    const inviteType =
      row.source === 'generic' ? 'Generic Invite' : 'Personalized Invite';
    const tracking = row.genericNickname ?? '—';

    if (row.entry && row.entry.guests.length > 0) {
      const comingCount = row.entry.guests.filter((g) => g.attending === 'coming').length;
      const headcountStr = String(comingCount);
      row.entry.guests.forEach((guest, idx) => {
        const guestSlot = `Guest ${idx + 1}`;
        const cells = [
          row.guestName,
          formatSideLabel(row.side),
          inviteType,
          tracking,
          formatGuestAttendanceLabel(guest),
          headcountStr,
          guestSlot,
          formatGuestFoodLabel(guest),
          formatGuestAlcoholLabel(guest),
          formatGuestAlcoholChoiceLabel(guest),
        ];
        lines.push(cells.map((cell) => escapeCsvCell(cell)).join(','));
      });
    } else {
      const cells = [
        row.guestName,
        formatSideLabel(row.side),
        inviteType,
        tracking,
        formatEventAttendanceLabel(row.entry),
        '0',
        '—',
        '—',
        '—',
        '—',
      ];
      lines.push(cells.map((cell) => escapeCsvCell(cell)).join(','));
    }
  }

  return `${UTF8_BOM}${lines.join('\r\n')}\r\n`;
}

/**
 * Triggers a browser CSV file download for the currently filtered Mehendi/Cocktail RSVPs.
 */
export function downloadMehendiRsvpCsv(
  rsvpRows: ReadonlyArray<MehendiRsvpRow>,
  filename = DEFAULT_MEHENDI_RSVP_CSV_FILENAME
): boolean {
  if (rsvpRows.length === 0) return false;
  const csvContent = buildMehendiRsvpCsv(rsvpRows);
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  downloadBlob(blob, filename);
  return true;
}
