# Security Specification — Medha Weds Saptarshi Invitation Studio

## 1. Data Invariants
1. **Default-Deny Baseline & No Standalone RSVP Collection**: Every path outside `/invitations/{slug}` is strictly denied for read and write. All RSVP data is stored directly on each invitation document (no separate RSVP collection).
2. **Schema-Hardened No-Auth Studio**: Per explicit user architecture (no sign-in studio), `/invitations/{slug}` validates document IDs (`isValidSlug(slug)`), `createdBy == 'studio-host'`, strict field allowlists (`hasAll` + `hasOnly`), string `.size()` limits, bounded arrays (`guestNames` 1..20, `eventIds` 1..20, `rsvps` 0..200, `guests` 1..20), and server timestamps (`request.time`).
3. **Immutable Slug, Generic Flag & Audit Trail**: An invitation's `slug`, `createdBy`, `createdAt`, and `isGeneric` flag cannot be modified after creation.
4. **Persistent Generic Invites with `TMP_<nickname>`**:
   - Generic invitations (`isGeneric == true`) carry an optional internal Studio tracking field `nickname` matching `^TMP_.+$` (`5..120` chars) and store multi-guest RSVP submissions inside `rsvps` (`0..200` items). `nickname` is disallowed on non-generic invitations.
5. **Action-Based Updates**:
   - **Action 1 — Host Edit Details**: May ONLY mutate `['side', 'guestNames', 'withFamily', 'displayGuestName', 'eventIds', 'nickname', 'updatedAt']` while keeping `slug`, `createdBy`, `createdAt`, `isGeneric` immutable and setting `updatedAt == request.time`.
   - **Action 2 — Personalized Per-Guest Mehendi/Cocktail RSVP**: Allowed only when `isGeneric` is absent or `false` and `'mehendi-cocktail' in existing().eventIds`. May ONLY mutate `['rsvp', 'updatedAt']`. `rsvp` may be `null` (cleared) or `{ byEvent: { 'mehendi-cocktail': MehendiRsvpEntry }, respondedAt: request.time }`. `MehendiRsvpEntry` enforces exact 3 keys `['attending', 'headcount', 'guests']`, where each guest in `guests` (`1..20` items) enforces exact 4 keys `['attending', 'foodPreference', 'alcoholPreference', 'alcoholChoice']`:
     - For any guest with `attending == 'coming'`: `foodPreference` is `null | 'veg' | 'non_veg'`, `alcoholPreference` is `null | 'alcohol' | 'no_alcohol'`, and `alcoholChoice` is allowed ONLY when `alcoholPreference == 'alcohol'` (enum `beer | whiskey | rum | wine | vodka | cocktails`) and strictly `null` otherwise.
     - For any guest with `attending == 'not_coming'`: `foodPreference`, `alcoholPreference`, and `alcoholChoice` are strictly `null`.
     - When entry `attending == 'coming'`: `guests` has `1..20` items and `headcount` is an `int` in `1..guests.size()` representing coming guests.
     - When entry `attending == 'not_coming'`: `headcount == null` and `guests` is a list of `0..20` items where every validated guest has `attending == 'not_coming'` and null preferences.
   - **Action 3 — Generic Invite Multi-Guest Mehendi/Cocktail RSVP**: Allowed only when `existing().isGeneric == true` and `'mehendi-cocktail' in existing().eventIds`. May ONLY mutate `['rsvps', 'updatedAt']` (or clear legacy `genericRsvps` to `[]` alongside `['rsvps', 'genericRsvps', 'updatedAt']`) with `updatedAt == request.time`. Each new entry in `rsvps` enforces exact 6 keys `['id', 'guestName', 'attending', 'headcount', 'guests', 'respondedAtMs']` with required non-empty `guestName` (1..120 chars), bounded `headcount` (`1..guests.size()` when coming, `null` when all not coming), and per-guest `guests` array (`1..20` items, or `0..20` when not coming) enforcing the 4-key per-guest attendance schema.
6. **Strict Volumetric & Schema Validation**: Every string enforces `.size()` limits matching `firebase-blueprint.json`; every array enforces explicit upper bounds; shadow fields are blocked via `keys().hasOnly(...)` and `affectedKeys().hasOnly(...)`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Shadow Field Injection on Create**: Client attempts to create `/invitations/12345678` with extra ghost field `isVip: true`.
2. **Shadow Field Injection inside Personalized RSVP Map**: Client submits `rsvp` containing extra ghost field `extraNote: "hack"`.
3. **Non-Mehendi Event Key on New RSVP Write**: Client submits `rsvp.byEvent['wedding']` or `rsvp.byEvent['reception']`.
4. **Invalid Headcount Exceeding Guests Array Length**: Client submits `attending: "coming"`, `headcount: 3`, with only 1 element in `guests` (or `headcount: 0` / `headcount: 25`).
5. **Invalid RSVP Attendance Enum**: Client submits `attending: "maybe"` at entry or guest level.
6. **Alcohol Choice Set Without Alcohol Selected**: Client submits a guest row with `alcoholPreference: "no_alcohol"` (or `null`) and `alcoholChoice: "cocktails"`.
7. **Invalid Alcohol Choice Enum**: Client submits `alcoholPreference: "alcohol"` with `alcoholChoice: "tequila"`.
8. **Preferences or Non-Null Headcount When Not Coming**: Client submits `attending: "not_coming"` with `headcount: 1`, or a guest row with `attending: "not_coming"` and non-null `foodPreference` / `alcoholPreference` / `alcoholChoice`.
9. **Generic RSVP Without Guest Name or On Non-Generic Doc**: Client submits `rsvps` with empty `guestName: ""`, oversized `guestName` (>120 chars), or tries to write `rsvps` onto a personalized invitation (`isGeneric == false`).
10. **Invalid Generic Nickname Prefix or Nickname on Personalized Doc**: Client sets `nickname: "OfficeFriends"` (missing `TMP_`) or writes `nickname` on a non-generic invitation.
11. **Forged Timestamps, Mixed Action Update, or Immutability Breach**: Client submits `updatedAt != request.time`, mutates `eventIds` alongside `rsvp`/`rsvps`, or tries to change `slug`, `createdAt`, `createdBy`, or `isGeneric`.
12. **ID Poisoning, Standalone Collection Access, or Array Overflow**: Client writes to `/rsvps/123` (default deny), creates `/invitations/INVALID SLUG!!`, or exceeds 200 items in `rsvps` or 20 items in `guestNames`.
