import assert from 'node:assert/strict';
import test from 'node:test';
import type { InvitationRecord } from '../types';
import {
  buildBrandedDisplayPath,
  buildGenericInvitationUrl,
  buildGenericWhatsAppMessage,
  buildGenericWhatsAppShareUrl,
  buildInitialMehendiRsvpDraft,
  buildInvitationUrl,
  buildMehendiRsvpRows,
  buildStudioUrl,
  buildWhatsAppMessage,
  buildWhatsAppShareUrl,
  clampRsvpHeadcount,
  clampStudioEventHeadcount,
  filterAndSortInvitations,
  filterMehendiRsvpRows,
  formatEventAttendanceLabel,
  formatEventMehendiLabel,
  formatGenericAddressedName,
  formatGenericNickname,
  formatGenericNicknameDisplay,
  formatGuestDisplayName,
  formatGuestMehendiLabel,
  generateGenericRsvpId,
  generateUniqueSlug,
  GENERIC_NICKNAME_PREFIX,
  getCanonicalStudioTargetUrl,
  getCleanGenericNicknameValue,
  getConfigurableSelectedEventIds,
  isHeadcountConfigurableEvent,
  isMehendiCocktailEvent,
  isStudioPath,
  MEHENDI_EVENT_ID,
  normalizeGenericPublicDisplayName,
  normalizeGenericRsvpEntry,
  normalizeMehendiRsvpEntry,
  normalizeRsvpByEvent,
  parseGenericInviteParams,
  parseHeadcountInteger,
  parseInviteSlugFromPath,
  parseStoredEventHeadcounts,
  resizeGuestRsvpDrafts,
  resolveAddressedGuestName,
  resolveAppRoute,
  resolveInvitedEvents,
  resolveQrCaption,
  resolveRsvpHeadcountBounds,
  resolveRsvpMinHeadcount,
  resolveStudioEventHeadcountBounds,
  sanitizeEventHeadcounts,
  shouldShowEventHeadcountConfig,
  stripGenericNicknamePrefix,
  STUDIO_DISPLAY_PATH,
  STUDIO_PATH,
  summarizeMehendiRsvpRows,
  validateGenericInvitationDraft,
  validateInvitationDraft,
  validateMehendiRsvpDraft,
  WEDDING_EVENTS,
} from './invitationLogic';

const SAMPLE_INVITATIONS: InvitationRecord[] = [
  {
    slug: 'sourav-sen-and-family',
    side: 'bride',
    guestNames: ['Sourav Sen'],
    withFamily: true,
    displayGuestName: 'Sourav Sen & Family',
    eventIds: ['mehendi-cocktail', 'wedding'],
    rsvp: {
      byEvent: {
        'mehendi-cocktail': {
          attending: 'coming',
          headcount: 2,
          guests: [
            {
              attending: 'coming',
              mehendiPreference: 'wearing_mehendi',
            },
            {
              attending: 'coming',
              mehendiPreference: 'not_wearing_mehendi',
            },
          ],
        },
      },
      respondedAtMs: 1795071000000,
    },
    createdBy: 'studio-host',
    createdAtMs: 1795070400000,
    updatedAtMs: 1795070400000,
  },
  {
    slug: 'rahul-chatterjee-and-priya-chatterjee',
    side: 'groom',
    guestNames: ['Rahul Chatterjee', 'Priya Chatterjee'],
    withFamily: false,
    displayGuestName: 'Rahul Chatterjee & Priya Chatterjee',
    eventIds: ['wedding', 'reception'],
    rsvp: null,
    createdBy: 'studio-host',
    createdAtMs: 1795066800000,
    updatedAtMs: 1795066800000,
  },
  {
    slug: 'dr-anirban-mukherjee',
    side: 'groom',
    guestNames: ['Dr. Anirban Mukherjee'],
    withFamily: false,
    displayGuestName: 'Dr. Anirban Mukherjee',
    eventIds: ['mehendi-cocktail', 'reception'],
    rsvp: null,
    createdBy: 'studio-host',
    createdAtMs: 1795063200000,
    updatedAtMs: 1795063200000,
  },
];

test('WEDDING_EVENTS contains the exact 6 events in exact requested order', () => {
  assert.deepEqual(
    WEDDING_EVENTS.map((e) => e.title),
    ['Mehendi/Cocktail', 'Aiburobhat', 'Haldi', 'Wedding', 'Boubhat', 'Reception']
  );
});

test('formatGuestDisplayName preserves exact spelling and handles withFamily cleanly', () => {
  assert.equal(formatGuestDisplayName(['Mr. & Mrs. Sourav Sen'], false), 'Mr. & Mrs. Sourav Sen');
  assert.equal(formatGuestDisplayName(['Sourav Sen'], true), 'Sourav Sen & Family');
  assert.equal(
    formatGuestDisplayName(['Rahul', 'Priya'], true),
    'Rahul, Priya & Family'
  );
  // Avoids duplicate "& Family" when already written
  assert.equal(formatGuestDisplayName(['Sen Family'], true), 'Sen Family');
});

test('generateUniqueSlug creates guaranteed-unique numerical IDs and never overwrites duplicates', () => {
  const used: string[] = [];
  const first = generateUniqueSlug(['Rahul Sen'], used, true);
  assert.match(first, /^\d{8,}$/);
  used.push(first);

  const second = generateUniqueSlug(['Rahul Sen'], used, true);
  assert.match(second, /^\d{8,}$/);
  assert.notEqual(second, first);
  used.push(second);

  const accentedName = generateUniqueSlug(['José & Renée'], used, false);
  assert.match(accentedName, /^\d{8,}$/);
  assert.ok(!used.includes(accentedName));
});

test('buildInvitationUrl, buildBrandedDisplayPath, and parseInviteSlugFromPath resolve from root /invite/<guestCode>', () => {
  const url = buildInvitationUrl('96329917', 'https://medhawedssaptarshi.pages.dev');
  assert.equal(url, 'https://medhawedssaptarshi.pages.dev/invite/96329917');
  assert.equal(buildBrandedDisplayPath('96329917'), '/invite/96329917');

  assert.equal(parseInviteSlugFromPath('/invite/96329917'), '96329917');
  assert.equal(parseInviteSlugFromPath('/invite/96329917/'), '96329917');
  assert.equal(parseInviteSlugFromPath('/invite/rahul-family'), 'rahul-family');
  assert.equal(parseInviteSlugFromPath('/invite/reference'), 'reference');
  assert.equal(parseInviteSlugFromPath('/invite'), null);
  assert.equal(parseInviteSlugFromPath('/invite/'), null);
  assert.equal(parseInviteSlugFromPath('/'), null);
  assert.equal(parseInviteSlugFromPath('/studio'), null);
  assert.equal(parseInviteSlugFromPath('/MedhaWedsSaptarshi/invite/96329917'), null);
  assert.equal(parseInviteSlugFromPath('/MedhaWedsSaptarshi/studio'), null);
});

test('Strict route handling: Studio opens ONLY on /studio and never redirects root or unknown paths', () => {
  assert.equal(STUDIO_PATH, '/studio');
  assert.equal(STUDIO_DISPLAY_PATH, '/studio');
  assert.equal(
    buildStudioUrl('https://medhawedssaptarshi.pages.dev'),
    'https://medhawedssaptarshi.pages.dev/studio'
  );

  // Strict studio path check
  assert.equal(isStudioPath('/studio'), true);
  assert.equal(isStudioPath('/studio/'), true);
  assert.equal(isStudioPath('/'), false);
  assert.equal(isStudioPath('/studio/extra'), false);
  assert.equal(isStudioPath('/MedhaWedsSaptarshi/studio'), false);
  assert.equal(isStudioPath('/unknown'), false);

  // Strict route resolver
  assert.deepEqual(resolveAppRoute('/studio'), { kind: 'studio' });
  assert.deepEqual(resolveAppRoute('/studio/'), { kind: 'studio' });
  assert.deepEqual(resolveAppRoute('/invite/96329917'), {
    kind: 'invite',
    slug: '96329917',
  });
  assert.deepEqual(resolveAppRoute('/'), { kind: 'not-found', reason: 'root' });
  assert.deepEqual(resolveAppRoute('/invite'), {
    kind: 'not-found',
    reason: 'missing-slug',
  });
  assert.deepEqual(resolveAppRoute('/invite/'), {
    kind: 'not-found',
    reason: 'missing-slug',
  });
  assert.deepEqual(resolveAppRoute('/some/random/path'), {
    kind: 'not-found',
    reason: 'unknown',
  });
  assert.deepEqual(resolveAppRoute('/MedhaWedsSaptarshi/studio'), {
    kind: 'not-found',
    reason: 'unknown',
  });

  // getCanonicalStudioTargetUrl ONLY normalizes /studio/ or /studio#hash — NEVER root or invalid paths
  assert.equal(getCanonicalStudioTargetUrl('/studio/', '', '?foo=1'), '/studio?foo=1');
  assert.equal(getCanonicalStudioTargetUrl('/studio', '#section', ''), '/studio');
  assert.equal(getCanonicalStudioTargetUrl('/studio', '', ''), null);
  assert.equal(getCanonicalStudioTargetUrl('/', '', ''), null);
  assert.equal(getCanonicalStudioTargetUrl('/unknown', '', ''), null);
  assert.equal(getCanonicalStudioTargetUrl('/invite/96329917', '', ''), null);
});

test('filterAndSortInvitations sorts newest first and filters by guest name, TMP_ nickname, event, and side', () => {
  const genericWithNick: InvitationRecord = {
    slug: '51928374',
    isGeneric: true,
    nickname: 'TMP_OfficeTeam',
    side: 'bride',
    guestNames: ['Our Dear Guest'],
    withFamily: false,
    displayGuestName: 'Our Dear Guest',
    eventIds: ['mehendi-cocktail', 'wedding'],
    rsvp: null,
    rsvps: [],
    createdBy: 'studio-host',
    createdAtMs: 1795079000000,
    updatedAtMs: 1795079000000,
  };

  const all = [...SAMPLE_INVITATIONS, genericWithNick];
  const sorted = filterAndSortInvitations(all, '', 'all', 'all');
  assert.equal(sorted.length, 4);
  assert.ok(sorted[0].createdAtMs >= sorted[1].createdAtMs);

  const byNickname = filterAndSortInvitations(all, 'officeteam', 'all', 'all');
  assert.equal(byNickname.length, 1);
  assert.equal(byNickname[0].slug, '51928374');

  const brideOnly = filterAndSortInvitations(SAMPLE_INVITATIONS, '', 'all', 'bride');
  assert.equal(brideOnly.length, 1);
  assert.equal(brideOnly[0].slug, 'sourav-sen-and-family');

  const groomOnly = filterAndSortInvitations(SAMPLE_INVITATIONS, '', 'all', 'groom');
  assert.equal(groomOnly.length, 2);

  const groomWedding = filterAndSortInvitations(SAMPLE_INVITATIONS, '', 'wedding', 'groom');
  assert.equal(groomWedding.length, 1);
  assert.equal(groomWedding[0].slug, 'rahul-chatterjee-and-priya-chatterjee');

  const byName = filterAndSortInvitations(SAMPLE_INVITATIONS, 'anirban', 'all', 'groom');
  assert.equal(byName.length, 1);
  assert.equal(byName[0].slug, 'dr-anirban-mukherjee');
});

test('resolveInvitedEvents includes ONLY selected events in canonical order', () => {
  const subset = resolveInvitedEvents(['reception', 'mehendi-cocktail', 'wedding']);
  assert.deepEqual(
    subset.map((e) => e.title),
    ['Mehendi/Cocktail', 'Wedding', 'Reception']
  );
});

test('validateInvitationDraft enforces side, guest names, and selected events', () => {
  assert.equal(validateInvitationDraft('bride', [''], false, ['wedding']).valid, false);
  assert.equal(validateInvitationDraft('groom', ['Sourav Sen'], true, []).valid, false);
  assert.equal(validateInvitationDraft('groom', ['Sourav Sen'], true, ['wedding']).valid, true);
  assert.equal(validateInvitationDraft('bride', ['A'.repeat(121)], false, ['wedding']).valid, false);
});

test('buildWhatsAppMessage and buildWhatsAppShareUrl match exact updated copy with no QR code mention', () => {
  const inviteUrl = 'https://medhawedssaptarshi.pages.dev/invite/96329917';
  const expected = `❤️ *A WEDDING INVITATION* ❤️

As we begin a beautiful new chapter together, we are delighted to invite you to be a part of our wedding celebrations. Your presence, love, and blessings would make this occasion truly unforgettable.

✨ *OUR WEDDING INVITATION* 🔗 ${inviteUrl}

We sincerely hope you will join us as we celebrate love, togetherness, and the beginning of our forever!

With Love, 
_*Medha & Saptarshi*_ ❤️`;

  const msg = buildWhatsAppMessage('Sourav Sen & Family', inviteUrl);
  assert.equal(msg, expected);
  assert.equal(/QR/i.test(msg), false, 'WhatsApp message must not mention QR code');
  assert.equal(msg.includes('\uFFFD'), false, 'WhatsApp message must not contain replacement chars');
  assert.ok(msg.includes('\u{2764}\u{FE0F}'));
  assert.ok(msg.includes('\u{2728}'));
  assert.ok(msg.includes('\u{1F517}'));

  const waUrl = buildWhatsAppShareUrl('Sourav Sen & Family', inviteUrl);
  assert.ok(waUrl.startsWith('https://api.whatsapp.com/send?text='));
  assert.equal(waUrl.includes('%25'), false, 'Share URL must not double-encode UTF-8 bytes');
  const decoded = decodeURIComponent(
    waUrl.replace('https://api.whatsapp.com/send?text=', '')
  );
  assert.equal(decoded, expected);
  assert.equal(decoded.includes('\uFFFD'), false);

  // Preview (*.run.app) and localhost origins normalize cleanly to production domain
  const previewMsg = buildWhatsAppMessage(
    'Sourav Sen & Family',
    'https://ais-dev-example.asia-east1.run.app/invite/96329917'
  );
  assert.equal(previewMsg, expected);

  const localMsg = buildWhatsAppMessage(
    'Sourav Sen & Family',
    'http://localhost:3000/invite/96329917'
  );
  assert.equal(localMsg, expected);
});

test('filterAndSortInvitations prioritizes updatedAtMs over createdAtMs so edited invitations move to top', () => {
  const editedOldest: InvitationRecord = {
    ...SAMPLE_INVITATIONS[2],
    updatedAtMs: 1795090000000,
  };
  const sorted = filterAndSortInvitations(
    [SAMPLE_INVITATIONS[0], SAMPLE_INVITATIONS[1], editedOldest],
    '',
    'all',
    'all'
  );
  assert.deepEqual(
    sorted.map((i) => i.slug),
    [
      'dr-anirban-mukherjee',
      'sourav-sen-and-family',
      'rahul-chatterjee-and-priya-chatterjee',
    ]
  );
});

test('generic invitation TMP_ nickname formatting, validation, URL builder, and WhatsApp share', () => {
  assert.equal(GENERIC_NICKNAME_PREFIX, 'TMP_');
  assert.equal(formatGenericNickname('College Friends'), 'TMP_College Friends');
  assert.equal(formatGenericNickname('TMP_College Friends'), 'TMP_College Friends');
  assert.equal(formatGenericNickname('tmp_office'), 'TMP_office');
  assert.equal(formatGenericNickname('   '), '');
  assert.equal(stripGenericNicknamePrefix('TMP_College Friends'), 'College Friends');
  assert.equal(getCleanGenericNicknameValue('TMP_College Friends'), 'College Friends');
  assert.equal(getCleanGenericNicknameValue('Office Team'), 'Office Team');
  assert.equal(
    getCleanGenericNicknameValue({
      nickname: 'TMP_Office Team',
      displayGuestName: 'Our Dear Guest',
      slug: '51928374',
    }),
    'Office Team'
  );
  assert.equal(formatGenericNicknameDisplay('TMP_College Friends'), 'Nickname: College Friends');
  assert.equal(formatGenericNicknameDisplay('Office Team'), 'Nickname: Office Team');
  assert.equal(
    formatGenericNicknameDisplay({
      nickname: 'TMP_Office Team',
      displayGuestName: 'Our Dear Guest',
      slug: '51928374',
    }),
    'Nickname: Office Team'
  );
  assert.equal(
    formatGenericNicknameDisplay('TMP_College Friends').includes('TMP_'),
    false
  );

  // Validation requires non-empty nickname AND at least one event
  assert.equal(validateGenericInvitationDraft('groom', '', ['wedding']).valid, false);
  assert.equal(validateGenericInvitationDraft('groom', 'TMP_', ['wedding']).valid, false);
  assert.equal(validateGenericInvitationDraft('groom', 'Office Team', []).valid, false);
  const validGeneric = validateGenericInvitationDraft('groom', 'Office Team', [
    'wedding',
    'reception',
  ]);
  assert.equal(validGeneric.valid, true);
  assert.deepEqual(validGeneric.errors, []);

  const url = buildGenericInvitationUrl(
    'groom',
    ['reception', 'mehendi-cocktail', 'wedding'],
    'https://medhawedssaptarshi.pages.dev'
  );
  assert.equal(
    url,
    'https://medhawedssaptarshi.pages.dev/invite/generic?side=groom&events=mehendi-cocktail%2Cwedding%2Creception'
  );

  const parsed = parseGenericInviteParams(new URL(url).search);
  assert.equal(parsed.side, 'groom');
  assert.deepEqual(parsed.eventIds, ['mehendi-cocktail', 'wedding', 'reception']);

  const dbGenericUrl = buildInvitationUrl('51928374', 'https://medhawedssaptarshi.pages.dev');
  const msg = buildGenericWhatsAppMessage(dbGenericUrl);
  assert.ok(msg.includes(`✨ *OUR WEDDING INVITATION* 🔗 ${dbGenericUrl}`));
  assert.equal(/QR/i.test(msg), false);

  const waUrl = buildGenericWhatsAppShareUrl(dbGenericUrl);
  assert.ok(waUrl.startsWith('https://api.whatsapp.com/send?text='));
  assert.equal(
    decodeURIComponent(waUrl.replace('https://api.whatsapp.com/send?text=', '')),
    msg
  );
});

test('Mehendi/Cocktail per-guest RSVP validation handles Coming/Not Coming, conditional Mehendi preference, mixed parties, and fixed count', () => {
  assert.equal(isMehendiCocktailEvent(MEHENDI_EVENT_ID), true);
  assert.equal(isMehendiCocktailEvent('wedding'), false);

  // Initial draft hydrates multi-guest attendance and Mehendi preferences cleanly
  const initial = buildInitialMehendiRsvpDraft(
    SAMPLE_INVITATIONS[0].rsvp?.byEvent[MEHENDI_EVENT_ID]
  );
  assert.equal(initial.headcount, 2);
  assert.equal(initial.guests.length, 2);
  assert.equal(initial.guests[0].attending, 'coming');
  assert.equal(initial.guests[0].mehendiPreference, 'wearing_mehendi');
  assert.equal(initial.guests[1].attending, 'coming');
  assert.equal(initial.guests[1].mehendiPreference, 'not_wearing_mehendi');

  // Legacy not_coming (guests: []) hydrates all default guest rows as not_coming with empty Mehendi preference
  const legacyNotComingDraft = buildInitialMehendiRsvpDraft(
    { attending: 'not_coming', headcount: null, guests: [] },
    '',
    2
  );
  assert.equal(legacyNotComingDraft.headcount, 2);
  assert.deepEqual(
    legacyNotComingDraft.guests.map((g) => g.attending),
    ['not_coming', 'not_coming']
  );
  assert.deepEqual(
    legacyNotComingDraft.guests.map((g) => g.mehendiPreference),
    ['', '']
  );

  // Resizing preserves existing guest choices
  const expanded = resizeGuestRsvpDrafts(initial.guests, 3);
  assert.equal(expanded.length, 3);
  assert.equal(expanded[0].mehendiPreference, 'wearing_mehendi');
  assert.equal(expanded[2].attending, '');
  assert.equal(expanded[2].mehendiPreference, '');

  // Generic invite requires guest name
  const missingName = validateMehendiRsvpDraft(
    {
      guestName: '   ',
      headcount: 1,
      guests: [
        {
          attending: 'coming',
          mehendiPreference: 'wearing_mehendi',
        },
      ],
    },
    { requireGuestName: true }
  );
  assert.equal(missingName.valid, false);

  // Mixed party: Guest 1 Coming (Wearing Mehendi) + Guest 2 Not Coming (clears mehendiPreference to null)
  const mixedParty = validateMehendiRsvpDraft(
    {
      guestName: 'Riya Ghosh',
      headcount: 2,
      guests: [
        {
          attending: 'coming',
          mehendiPreference: 'wearing_mehendi',
        },
        {
          attending: 'not_coming',
          mehendiPreference: 'wearing_mehendi', // MUST be nulled for Not Coming guest
        },
      ],
    },
    { requireGuestName: true }
  );
  assert.equal(mixedParty.valid, true);
  assert.deepEqual(mixedParty.entry, {
    attending: 'coming',
    headcount: 1,
    guests: [
      {
        attending: 'coming',
        mehendiPreference: 'wearing_mehendi',
      },
      {
        attending: 'not_coming',
        mehendiPreference: null,
      },
    ],
  });

  // Without Family enforces fixedHeadcount even if draft.headcount differs
  const fixedWithoutFamily = validateMehendiRsvpDraft(
    {
      guestName: '',
      headcount: 5,
      guests: [
        {
          attending: 'coming',
          mehendiPreference: 'wearing_mehendi',
        },
        {
          attending: 'coming',
          mehendiPreference: 'not_wearing_mehendi',
        },
      ],
    },
    { requireGuestName: false, fixedHeadcount: 2 }
  );
  assert.equal(fixedWithoutFamily.valid, true);
  assert.equal(fixedWithoutFamily.entry?.headcount, 2);
  assert.equal(fixedWithoutFamily.entry?.guests.length, 2);
  assert.equal(fixedWithoutFamily.entry?.guests[1].mehendiPreference, 'not_wearing_mehendi');

  // Missing attendance on Guest 2 fails validation when Guest 1 is selected
  const partialSelection = validateMehendiRsvpDraft(
    {
      guestName: '',
      headcount: 2,
      guests: [
        {
          attending: 'coming',
          mehendiPreference: 'wearing_mehendi',
        },
        {
          attending: '',
          mehendiPreference: '',
        },
      ],
    },
    { requireGuestName: false, allowEmptyAttendance: true }
  );
  assert.equal(partialSelection.valid, false);

  // Missing mehendiPreference when Coming is selected fails validation
  const missingMehendi = validateMehendiRsvpDraft(
    {
      guestName: '',
      headcount: 1,
      guests: [
        {
          attending: 'coming',
          mehendiPreference: '',
        },
      ],
    },
    { requireGuestName: false }
  );
  assert.equal(missingMehendi.valid, false);
  assert.ok(missingMehendi.errors.some((e) => /Mehendi/i.test(e)));

  // Choosing Not Coming for all guests sets top-level not_coming, headcount null, and nulls mehendiPreference
  const allNotComing = validateMehendiRsvpDraft(
    {
      guestName: 'Arjun Bose',
      headcount: 2,
      guests: [
        {
          attending: 'not_coming',
          mehendiPreference: 'wearing_mehendi',
        },
        {
          attending: 'not_coming',
          mehendiPreference: '',
        },
      ],
    },
    { requireGuestName: true }
  );
  assert.equal(allNotComing.valid, true);
  assert.deepEqual(allNotComing.entry, {
    attending: 'not_coming',
    headcount: null,
    guests: [
      {
        attending: 'not_coming',
        mehendiPreference: null,
      },
      {
        attending: 'not_coming',
        mehendiPreference: null,
      },
    ],
  });

  // Personalized invite allows clearing all guest attendance -> entry: null
  const clearedPersonal = validateMehendiRsvpDraft(
    {
      guestName: '',
      headcount: 2,
      guests: [
        { attending: '', mehendiPreference: '' },
        { attending: '', mehendiPreference: '' },
      ],
    },
    { requireGuestName: false, allowEmptyAttendance: true }
  );
  assert.equal(clearedPersonal.valid, true);
  assert.equal(clearedPersonal.entry, null);
});

test('normalizeMehendiRsvpEntry gracefully handles legacy food/alcohol records and strips removed fields', () => {
  // Legacy single-guest payload upgrades cleanly to 1-guest array with mehendiPreference: null
  const upgraded = normalizeRsvpByEvent({
    'mehendi-cocktail': {
      attending: 'coming',
      foodPreference: 'veg',
      alcoholPreference: 'alcohol',
      alcoholChoice: 'vodka',
    },
    wedding: {
      attending: 'coming',
      foodPreference: 'non_veg',
    },
  });

  assert.deepEqual(Object.keys(upgraded), ['mehendi-cocktail']);
  assert.deepEqual(upgraded['mehendi-cocktail'], {
    attending: 'coming',
    headcount: 1,
    guests: [
      {
        attending: 'coming',
        mehendiPreference: null,
      },
    ],
  });

  // Legacy 4-field food/alcohol multi-guest array normalizes without error and strips removed fields
  assert.deepEqual(
    normalizeMehendiRsvpEntry({
      attending: 'coming',
      headcount: 1,
      guests: [
        {
          attending: 'coming',
          foodPreference: 'non_veg',
          alcoholPreference: 'alcohol',
          alcoholChoice: 'whiskey',
        },
        {
          attending: 'not_coming',
          foodPreference: null,
          alcoholPreference: null,
          alcoholChoice: null,
        },
      ],
    }),
    {
      attending: 'coming',
      headcount: 1,
      guests: [
        {
          attending: 'coming',
          mehendiPreference: null,
        },
        {
          attending: 'not_coming',
          mehendiPreference: null,
        },
      ],
    }
  );

  // Legacy 3-field guest array without per-guest attending defaults each guest to 'coming' and mehendiPreference: null
  assert.deepEqual(
    normalizeMehendiRsvpEntry({
      attending: 'coming',
      headcount: 1,
      guests: [
        {
          foodPreference: 'non_veg',
          alcoholPreference: 'alcohol',
          alcoholChoice: 'tequila',
        },
      ],
    }),
    {
      attending: 'coming',
      headcount: 1,
      guests: [
        {
          attending: 'coming',
          mehendiPreference: null,
        },
      ],
    }
  );

  // Generic RSVP ID and mixed multi-guest entry normalization (also forces null for not_coming)
  const generatedId = generateGenericRsvpId();
  assert.match(generatedId, /^[a-zA-Z0-9_-]+$/);
  const genericEntry = normalizeGenericRsvpEntry({
    id: generatedId,
    guestName: '  Ananya Das  ',
    attending: 'coming',
    headcount: 1,
    guests: [
      {
        attending: 'coming',
        mehendiPreference: 'wearing_mehendi',
      },
      {
        attending: 'not_coming',
        mehendiPreference: 'wearing_mehendi',
      },
    ],
    respondedAtMs: 1795072000000,
  });
  assert.deepEqual(genericEntry, {
    id: generatedId,
    guestName: 'Ananya Das',
    attending: 'coming',
    headcount: 1,
    guests: [
      {
        attending: 'coming',
        mehendiPreference: 'wearing_mehendi',
      },
      {
        attending: 'not_coming',
        mehendiPreference: null,
      },
    ],
    respondedAtMs: 1795072000000,
  });
});

test('buildMehendiRsvpRows expands generic rsvps with TMP_ nickname and summarizes per-guest Attendance & Mehendi totals including legacy records', () => {
  const genericInvite: InvitationRecord = {
    slug: '51928374',
    isGeneric: true,
    nickname: 'TMP_CollegeFriends',
    side: 'bride',
    guestNames: ['Our Dear Guest'],
    withFamily: false,
    displayGuestName: 'Our Dear Guest',
    eventIds: ['mehendi-cocktail', 'wedding'],
    rsvp: null,
    rsvps: [
      {
        id: 'gr_1',
        guestName: 'Riya Ghosh',
        attending: 'coming',
        headcount: 2,
        guests: [
          {
            attending: 'coming',
            mehendiPreference: 'wearing_mehendi',
          },
          {
            attending: 'coming',
            mehendiPreference: null, // Legacy coming guest before Mehendi question
          },
          {
            attending: 'not_coming',
            mehendiPreference: null,
          },
        ],
        respondedAtMs: 1795075000000,
      },
      {
        id: 'gr_2',
        guestName: 'Arjun Bose',
        attending: 'not_coming',
        headcount: null,
        guests: [
          {
            attending: 'not_coming',
            mehendiPreference: null,
          },
        ],
        respondedAtMs: 1795074000000,
      },
    ],
    createdBy: 'studio-host',
    createdAtMs: 1795073000000,
    updatedAtMs: 1795075000000,
  };

  // SAMPLE_INVITATIONS[1] (Rahul & Priya) is NOT invited to mehendi-cocktail -> must be excluded
  const rows = buildMehendiRsvpRows([...SAMPLE_INVITATIONS, genericInvite]);
  assert.equal(rows.length, 4);
  assert.deepEqual(
    rows.map((r) => `${r.source}:${r.guestName}:${r.genericNickname ?? ''}`),
    [
      'generic:Riya Ghosh:TMP_CollegeFriends',
      'generic:Arjun Bose:TMP_CollegeFriends',
      'personal:Sourav Sen & Family:',
      'personal:Dr. Anirban Mukherjee:',
    ]
  );

  // Filter by status, side, and TMP_ nickname (Riya's mixed party matches both coming and not_coming)
  assert.equal(filterMehendiRsvpRows(rows, '', 'all', 'coming').length, 2);
  assert.equal(filterMehendiRsvpRows(rows, '', 'all', 'not_coming').length, 2);
  assert.equal(filterMehendiRsvpRows(rows, '', 'all', 'pending').length, 1);
  assert.equal(filterMehendiRsvpRows(rows, 'collegefriends', 'bride', 'all').length, 2);

  // Summary counts individual guests across all rows:
  // Riya Ghosh (2 coming: 1 Wearing Mehendi, 1 legacy unspecified; 1 not_coming)
  // Sourav Sen & Family (2 coming: 1 Wearing Mehendi, 1 Not Wearing Mehendi)
  // Arjun Bose (1 not_coming), Dr. Anirban Mukherjee (Pending)
  const summary = summarizeMehendiRsvpRows(rows);
  assert.deepEqual(summary, {
    total: 4,
    coming: 4,
    comingResponses: 2,
    notComing: 2,
    pending: 1,
    wearingMehendi: 2,
    notWearingMehendi: 1,
    mehendiUnspecified: 1,
  });

  // Formatters
  assert.equal(formatEventAttendanceLabel(rows[0].entry), '2 Coming · 1 Not Coming');
  assert.equal(
    formatEventMehendiLabel(rows[0].entry),
    '1 Wearing Mehendi, 1 Not specified'
  );
  assert.equal(
    formatGuestMehendiLabel({ attending: 'coming', mehendiPreference: 'wearing_mehendi' }),
    'Wearing Mehendi'
  );
  assert.equal(
    formatGuestMehendiLabel({ attending: 'coming', mehendiPreference: 'not_wearing_mehendi' }),
    'Not Wearing Mehendi'
  );
  assert.equal(
    formatGuestMehendiLabel({ attending: 'coming', mehendiPreference: null }),
    'Not specified'
  );
  assert.equal(
    formatGuestMehendiLabel({ attending: 'not_coming', mehendiPreference: null }),
    '—'
  );

  assert.equal(formatEventAttendanceLabel(rows[1].entry), 'Not Coming');
  assert.equal(formatEventMehendiLabel(rows[1].entry), '—');

  assert.equal(formatEventAttendanceLabel(rows[2].entry), 'Coming');
  assert.equal(
    formatEventMehendiLabel(rows[2].entry),
    '1 Wearing Mehendi, 1 Not Wearing Mehendi'
  );
  assert.equal(formatEventAttendanceLabel(rows[3].entry), 'Pending');
  assert.equal(formatEventMehendiLabel(rows[3].entry), '—');
});

test('With Family invitations lock RSVP minimum headcount to the number of invited names', () => {
  // Minimum headcount resolution
  assert.equal(resolveRsvpMinHeadcount({ isGeneric: true, guestCount: 3 }), 1);
  assert.equal(resolveRsvpMinHeadcount({ isGeneric: false, guestCount: 1 }), 1);
  assert.equal(resolveRsvpMinHeadcount({ isGeneric: false, guestCount: 3 }), 3);
  assert.equal(resolveRsvpMinHeadcount({ isGeneric: false, guestCount: 0 }), 1);
  assert.equal(resolveRsvpMinHeadcount({ isGeneric: false, guestCount: 25 }), 20);

  // Clamping enforces the minimum headcount floor
  assert.equal(clampRsvpHeadcount(1, 3, 3), 3);
  assert.equal(clampRsvpHeadcount(2, 3, 3), 3);
  assert.equal(clampRsvpHeadcount(3, 3, 3), 3);
  assert.equal(clampRsvpHeadcount(5, 3, 3), 5);
  assert.equal(clampRsvpHeadcount(25, 3, 3), 20);

  // Initial draft with no existing entry starts at minHeadcount (x names)
  const freshThreeNames = buildInitialMehendiRsvpDraft(null, '', 3, 3);
  assert.equal(freshThreeNames.headcount, 3);
  assert.equal(freshThreeNames.guests.length, 3);

  // Existing entry with fewer guests than x names is padded up to minHeadcount while preserving saved data
  const hydratedUp = buildInitialMehendiRsvpDraft(
    {
      attending: 'coming',
      headcount: 1,
      guests: [
        {
          attending: 'coming',
          mehendiPreference: 'wearing_mehendi',
        },
      ],
    },
    '',
    3,
    3
  );
  assert.equal(hydratedUp.headcount, 3);
  assert.equal(hydratedUp.guests.length, 3);
  assert.equal(hydratedUp.guests[0].attending, 'coming');
  assert.equal(hydratedUp.guests[0].mehendiPreference, 'wearing_mehendi');
  assert.equal(hydratedUp.guests[1].attending, '');
  assert.equal(hydratedUp.guests[2].attending, '');

  // Existing entry with more guests than x names keeps all extra family members
  const hydratedExpanded = buildInitialMehendiRsvpDraft(
    {
      attending: 'coming',
      headcount: 4,
      guests: Array.from({ length: 4 }, () => ({
        attending: 'coming' as const,
        mehendiPreference: 'not_wearing_mehendi' as const,
      })),
    },
    '',
    2,
    2
  );
  assert.equal(hydratedExpanded.headcount, 4);
  assert.equal(hydratedExpanded.guests.length, 4);

  // Validation enforces minHeadcount floor when draft.headcount is below minHeadcount
  const belowMinValidation = validateMehendiRsvpDraft(
    {
      guestName: '',
      headcount: 1,
      guests: [
        {
          attending: 'coming',
          mehendiPreference: 'wearing_mehendi',
        },
      ],
    },
    { requireGuestName: false, allowEmptyAttendance: true, minHeadcount: 3 }
  );
  assert.equal(belowMinValidation.valid, false);
  assert.ok(belowMinValidation.errors.some((e) => e.includes('Guest 2')));
  assert.ok(belowMinValidation.errors.some((e) => e.includes('Guest 3')));

  // Validation succeeds when >= minHeadcount guests are completed (e.g., 3 named + 1 family = 4)
  const aboveMinValidation = validateMehendiRsvpDraft(
    {
      guestName: '',
      headcount: 4,
      guests: [
        { attending: 'coming', mehendiPreference: 'wearing_mehendi' },
        { attending: 'not_coming', mehendiPreference: '' },
        { attending: 'coming', mehendiPreference: 'not_wearing_mehendi' },
        { attending: 'coming', mehendiPreference: 'wearing_mehendi' },
      ],
    },
    { requireGuestName: false, allowEmptyAttendance: true, minHeadcount: 3 }
  );
  assert.equal(aboveMinValidation.valid, true);
  assert.equal(aboveMinValidation.entry?.headcount, 3);
  assert.equal(aboveMinValidation.entry?.guests.length, 4);
});

test('Studio event headcount visibility is shown ONLY when With Family is checked and Mehendi/Cocktail is selected', () => {
  // Single name without family + Mehendi/Cocktail -> HIDDEN
  assert.equal(
    shouldShowEventHeadcountConfig({
      isGeneric: false,
      guestNames: ['Ananya Roy'],
      withFamily: false,
      selectedEventIds: ['mehendi-cocktail', 'wedding'],
    }),
    false
  );

  // Multiple names with only non-Mehendi/Cocktail events -> NOT shown
  assert.equal(
    shouldShowEventHeadcountConfig({
      isGeneric: false,
      guestNames: ['Rahul Sen', 'Priya Sen'],
      withFamily: true,
      selectedEventIds: ['wedding', 'reception'],
    }),
    false
  );

  // Generic invite without family + Mehendi/Cocktail -> HIDDEN (fixed to 1)
  assert.equal(
    shouldShowEventHeadcountConfig({
      isGeneric: true,
      guestNames: [],
      withFamily: false,
      selectedEventIds: ['mehendi-cocktail'],
    }),
    false
  );

  // Generic invite WITH family + Mehendi/Cocktail -> SHOWN
  assert.equal(
    shouldShowEventHeadcountConfig({
      isGeneric: true,
      guestNames: [],
      withFamily: true,
      selectedEventIds: ['mehendi-cocktail'],
    }),
    true
  );

  // Multiple individual names without family + Mehendi/Cocktail -> HIDDEN (fixed to name count)
  assert.equal(
    shouldShowEventHeadcountConfig({
      isGeneric: false,
      guestNames: ['Rahul Sen', 'Priya Sen', 'Aarav Sen'],
      withFamily: false,
      selectedEventIds: ['mehendi-cocktail', 'wedding'],
    }),
    false
  );

  // Single name + With Family + Mehendi/Cocktail -> SHOWN
  assert.equal(
    shouldShowEventHeadcountConfig({
      isGeneric: false,
      guestNames: ['Sourav Sen'],
      withFamily: true,
      selectedEventIds: ['mehendi-cocktail'],
    }),
    true
  );

  // Independent Mehendi and Cocktail event IDs are also recognized
  assert.equal(isHeadcountConfigurableEvent('mehendi'), true);
  assert.equal(isHeadcountConfigurableEvent('cocktail'), true);
  assert.equal(isHeadcountConfigurableEvent('mehendi-cocktail'), true);
  assert.equal(isHeadcountConfigurableEvent('wedding'), false);
  assert.deepEqual(
    getConfigurableSelectedEventIds(['mehendi', 'wedding', 'cocktail']),
    ['mehendi', 'cocktail']
  );
});

test('Studio event headcount fixes to name count (1 for generic) without family, and allows 1-500 with family', () => {
  // Single name without family: disabled (not asked), fixed to 1
  const singleBounds = resolveStudioEventHeadcountBounds({
    isGeneric: false,
    guestNames: ['Ananya Roy'],
    withFamily: false,
  });
  assert.equal(singleBounds.enabled, false);
  assert.equal(singleBounds.min, 1);
  assert.equal(singleBounds.max, 1);
  assert.equal(singleBounds.defaultValue, 1);

  // 3 names without family: disabled (not asked), fixed to 3
  const multiBounds = resolveStudioEventHeadcountBounds({
    isGeneric: false,
    guestNames: ['Rahul Sen', 'Priya Sen', 'Aarav Sen'],
    withFamily: false,
  });
  assert.equal(multiBounds.enabled, false);
  assert.equal(multiBounds.min, 3);
  assert.equal(multiBounds.max, 3);
  assert.equal(multiBounds.defaultValue, 3);

  // 3 names WITH family: enabled, min 1, max null, default 3
  const multiFamilyBounds = resolveStudioEventHeadcountBounds({
    isGeneric: false,
    guestNames: ['Rahul Sen', 'Priya Sen', 'Aarav Sen'],
    withFamily: true,
  });
  assert.equal(multiFamilyBounds.enabled, true);
  assert.equal(multiFamilyBounds.min, 1);
  assert.equal(multiFamilyBounds.max, null);
  assert.equal(multiFamilyBounds.defaultValue, 3);
  assert.equal(clampStudioEventHeadcount(0, multiFamilyBounds), 1);
  assert.equal(clampStudioEventHeadcount(5, multiFamilyBounds), 5);
  assert.equal(clampStudioEventHeadcount(2, multiFamilyBounds), 2);
  assert.equal(clampStudioEventHeadcount(900, multiFamilyBounds), 500);

  // Generic invite without family: disabled (not asked), always fixed to 1
  const genericNoFamilyBounds = resolveStudioEventHeadcountBounds({
    isGeneric: true,
    guestNames: ['Ignored One', 'Ignored Two'],
    withFamily: false,
  });
  assert.equal(genericNoFamilyBounds.enabled, false);
  assert.equal(genericNoFamilyBounds.min, 1);
  assert.equal(genericNoFamilyBounds.max, 1);
  assert.equal(genericNoFamilyBounds.defaultValue, 1);

  // Generic invite WITH family: min 1, max null, default 1 (ignoring any draft guestNames)
  const genericBounds = resolveStudioEventHeadcountBounds({
    isGeneric: true,
    guestNames: ['Ignored One', 'Ignored Two'],
    withFamily: true,
  });
  assert.equal(genericBounds.enabled, true);
  assert.equal(genericBounds.min, 1);
  assert.equal(genericBounds.max, null);
  assert.equal(genericBounds.defaultValue, 1);

  // 1 name with family: min 1, max null, default 1
  const familyBounds = resolveStudioEventHeadcountBounds({
    isGeneric: false,
    guestNames: ['Sourav Sen'],
    withFamily: true,
  });
  assert.equal(familyBounds.enabled, true);
  assert.equal(familyBounds.min, 1);
  assert.equal(familyBounds.max, null);
  assert.equal(familyBounds.defaultValue, 1);
  assert.equal(clampStudioEventHeadcount(45, familyBounds), 45);
  assert.equal(clampStudioEventHeadcount(150, familyBounds), 150);

  // Normal invite WITHOUT family ignores stale draft values and fixes to entered name count
  assert.deepEqual(
    sanitizeEventHeadcounts(
      { 'mehendi-cocktail': '5' },
      {
        isGeneric: false,
        guestNames: ['Ananya Roy'],
        withFamily: false,
        selectedEventIds: ['mehendi-cocktail'],
      }
    ),
    { 'mehendi-cocktail': 1 }
  );
  assert.deepEqual(
    sanitizeEventHeadcounts(
      { 'mehendi-cocktail': '7' },
      {
        isGeneric: false,
        guestNames: ['Rahul Sen', 'Priya Sen'],
        withFamily: false,
        selectedEventIds: ['mehendi-cocktail'],
      }
    ),
    { 'mehendi-cocktail': 2 }
  );

  // Normal invite WITH family persists configured headcount (e.g. 4)
  assert.deepEqual(
    sanitizeEventHeadcounts(
      { 'mehendi-cocktail': '4' },
      {
        isGeneric: false,
        guestNames: ['Ananya Roy'],
        withFamily: true,
        selectedEventIds: ['mehendi-cocktail'],
      }
    ),
    { 'mehendi-cocktail': 4 }
  );

  // Generic invite without family always forces persisted headcount to 1 (ignoring stale draft values)
  assert.deepEqual(
    sanitizeEventHeadcounts(
      { 'mehendi-cocktail': '5' },
      {
        isGeneric: true,
        guestNames: [],
        withFamily: false,
        selectedEventIds: ['mehendi-cocktail'],
      }
    ),
    { 'mehendi-cocktail': 1 }
  );
  assert.deepEqual(
    sanitizeEventHeadcounts(undefined, {
      isGeneric: true,
      guestNames: [],
      withFamily: false,
      selectedEventIds: ['mehendi-cocktail'],
    }),
    { 'mehendi-cocktail': 1 }
  );

  // Generic invite WITH family persists configured headcount (e.g. 3) and defaults to 1 when omitted
  assert.deepEqual(
    sanitizeEventHeadcounts(
      { 'mehendi-cocktail': '3' },
      {
        isGeneric: true,
        guestNames: [],
        withFamily: true,
        selectedEventIds: ['mehendi-cocktail'],
      }
    ),
    { 'mehendi-cocktail': 3 }
  );
  assert.deepEqual(
    sanitizeEventHeadcounts(undefined, {
      isGeneric: true,
      guestNames: [],
      withFamily: true,
      selectedEventIds: ['mehendi-cocktail'],
    }),
    { 'mehendi-cocktail': 1 }
  );

  // Non-configurable events only -> returns undefined
  assert.equal(
    sanitizeEventHeadcounts(
      { 'mehendi-cocktail': '2' },
      {
        isGeneric: true,
        guestNames: [],
        withFamily: false,
        selectedEventIds: ['wedding'],
      }
    ),
    undefined
  );

  // Independent Mehendi and Cocktail limits can differ on the same invitation when withFamily=true
  const independentSanitized = sanitizeEventHeadcounts(
    { mehendi: '2', cocktail: '4', wedding: '5' },
    {
      isGeneric: false,
      guestNames: ['Rahul Sen', 'Priya Sen', 'Aarav Sen'],
      withFamily: true,
      selectedEventIds: ['mehendi', 'cocktail', 'wedding'],
    }
  );
  assert.deepEqual(independentSanitized, { mehendi: 2, cocktail: 4 });

  // Without family, validateInvitationDraft ignores stale/invalid draft headcounts (fixed to name count)
  const noFamilyIgnoresStale = validateInvitationDraft(
    'bride',
    ['Rahul Sen', 'Priya Sen'],
    false,
    ['mehendi-cocktail'],
    { 'mehendi-cocktail': '0' }
  );
  assert.equal(noFamilyIgnoresStale.valid, true);

  // With family, validateInvitationDraft allows setting headcounts above name count (up to 500) and rejects 0 or > 500
  const higherThanNamesDraft = validateInvitationDraft(
    'bride',
    ['Rahul Sen', 'Priya Sen'],
    true,
    ['mehendi-cocktail'],
    { 'mehendi-cocktail': '3' }
  );
  assert.equal(higherThanNamesDraft.valid, true);

  const zeroDraft = validateInvitationDraft(
    'bride',
    ['Rahul Sen', 'Priya Sen'],
    true,
    ['mehendi-cocktail'],
    { 'mehendi-cocktail': '0' }
  );
  assert.equal(zeroDraft.valid, false);
  assert.ok(zeroDraft.errors.some((e) => e.includes('at least 1')));

  const overCapDraft = validateInvitationDraft(
    'groom',
    ['Sourav Sen'],
    true,
    ['mehendi-cocktail'],
    { 'mehendi-cocktail': '501' }
  );
  assert.equal(overCapDraft.valid, false);
  assert.ok(overCapDraft.errors.some((e) => e.includes('cannot exceed 500')));

  // validateGenericInvitationDraft validates generic headcounts when withFamily=true,
  // and ignores stale/invalid draft headcounts when withFamily=false (fixed to 1)
  const validGeneric = validateGenericInvitationDraft(
    'bride',
    'CollegeFriends',
    ['mehendi-cocktail'],
    { 'mehendi-cocktail': '4' },
    '',
    true
  );
  assert.equal(validGeneric.valid, true);

  const invalidGeneric = validateGenericInvitationDraft(
    'bride',
    'CollegeFriends',
    ['mehendi-cocktail'],
    { 'mehendi-cocktail': '0' },
    '',
    true
  );
  assert.equal(invalidGeneric.valid, false);
  assert.ok(invalidGeneric.errors.some((e) => e.includes('at least 1')));

  const genericWithoutFamilyIgnoresStale = validateGenericInvitationDraft(
    'bride',
    'CollegeFriends',
    ['mehendi-cocktail'],
    { 'mehendi-cocktail': '0' },
    '',
    false
  );
  assert.equal(genericWithoutFamilyIgnoresStale.valid, true);

  assert.equal(parseHeadcountInteger('25'), 25);
  assert.equal(parseHeadcountInteger('-3'), null);
  assert.deepEqual(
    parseStoredEventHeadcounts({ 'mehendi-cocktail': 2, wedding: 9, bad: 'x' }),
    { 'mehendi-cocktail': 2 }
  );
});

test('RSVP strictly locks headcount as fixed across ALL invitation types and reflects Studio-configured headcount', () => {
  // Single-name without configured limit: fixed to 1 guest
  const singleBounds = resolveRsvpHeadcountBounds({
    isGeneric: false,
    withFamily: false,
    guestCount: 1,
  });
  assert.equal(singleBounds.canEditHeadcount, false);
  assert.equal(singleBounds.minHeadcount, 1);
  assert.equal(singleBounds.maxHeadcount, 1);
  assert.equal(singleBounds.defaultHeadcount, 1);
  assert.equal(singleBounds.isConfiguredLimit, false);

  // Legacy multi-name without configured limit: fixed to guestCount (3)
  const legacyMultiBounds = resolveRsvpHeadcountBounds({
    isGeneric: false,
    withFamily: false,
    guestCount: 3,
  });
  assert.equal(legacyMultiBounds.canEditHeadcount, false);
  assert.equal(legacyMultiBounds.minHeadcount, 3);
  assert.equal(legacyMultiBounds.maxHeadcount, 3);
  assert.equal(legacyMultiBounds.defaultHeadcount, 3);

  // Configured multi-name invite (3 names, Studio headcount = 2): fixed to 2 (cannot edit)
  const configuredMultiBounds = resolveRsvpHeadcountBounds({
    isGeneric: false,
    withFamily: false,
    guestCount: 3,
    configuredMaxHeadcount: 2,
  });
  assert.equal(configuredMultiBounds.canEditHeadcount, false);
  assert.equal(configuredMultiBounds.minHeadcount, 2);
  assert.equal(configuredMultiBounds.maxHeadcount, 2);
  assert.equal(configuredMultiBounds.defaultHeadcount, 2);
  assert.equal(configuredMultiBounds.isConfiguredLimit, true);

  // Configured With Family invite with headcount 25: fixed to 25 (cannot edit)
  const configuredFamilyBounds = resolveRsvpHeadcountBounds({
    isGeneric: false,
    withFamily: true,
    guestCount: 1,
    configuredMaxHeadcount: 25,
  });
  assert.equal(configuredFamilyBounds.canEditHeadcount, false);
  assert.equal(configuredFamilyBounds.minHeadcount, 25);
  assert.equal(configuredFamilyBounds.maxHeadcount, 25);
  assert.equal(configuredFamilyBounds.defaultHeadcount, 25);
  assert.equal(configuredFamilyBounds.isConfiguredLimit, true);

  // Generic invite without configured headcount -> fixed to 1; with configured headcount 3 -> fixed to 3
  const defaultGenericBounds = resolveRsvpHeadcountBounds({
    isGeneric: true,
    withFamily: false,
    guestCount: 1,
  });
  assert.equal(defaultGenericBounds.canEditHeadcount, false);
  assert.equal(defaultGenericBounds.minHeadcount, 1);
  assert.equal(defaultGenericBounds.maxHeadcount, 1);
  assert.equal(defaultGenericBounds.defaultHeadcount, 1);
  assert.equal(defaultGenericBounds.isConfiguredLimit, false);

  const configuredGenericBounds = resolveRsvpHeadcountBounds({
    isGeneric: true,
    withFamily: false,
    guestCount: 1,
    configuredMaxHeadcount: 3,
  });
  assert.equal(configuredGenericBounds.canEditHeadcount, false);
  assert.equal(configuredGenericBounds.minHeadcount, 3);
  assert.equal(configuredGenericBounds.maxHeadcount, 3);
  assert.equal(configuredGenericBounds.defaultHeadcount, 3);
  assert.equal(configuredGenericBounds.isConfiguredLimit, true);

  // Validation rejects RSVP with wrong guest count when fixedHeadcount is enforced
  const wrongCountDraft = validateMehendiRsvpDraft(
    {
      guestName: '',
      headcount: 1,
      guests: [{ attending: 'coming', mehendiPreference: 'wearing_mehendi' }],
    },
    {
      requireGuestName: false,
      allowEmptyAttendance: true,
      fixedHeadcount: 2,
    }
  );
  assert.equal(wrongCountDraft.valid, false);
  assert.ok(wrongCountDraft.errors.some((e) => e.includes('Guest 2')));

  // Validation succeeds with exact fixed headcount (e.g. 25 guests)
  const twentyFiveGuests = Array.from({ length: 25 }, () => ({
    attending: 'coming' as const,
    mehendiPreference: 'not_wearing_mehendi' as const,
  }));
  const largeFamilyRsvp = validateMehendiRsvpDraft(
    {
      guestName: '',
      headcount: 25,
      guests: twentyFiveGuests,
    },
    {
      requireGuestName: false,
      allowEmptyAttendance: true,
      fixedHeadcount: 25,
    }
  );
  assert.equal(largeFamilyRsvp.valid, true);
  assert.equal(largeFamilyRsvp.entry?.guests.length, 25);
  assert.equal(normalizeMehendiRsvpEntry(largeFamilyRsvp.entry)?.guests.length, 25);

  // buildMehendiRsvpRows carries configuredMaxHeadcount onto both personal & generic rows
  const rows = buildMehendiRsvpRows([
    {
      slug: '48291736',
      side: 'bride',
      guestNames: ['Rahul Sen', 'Priya Sen', 'Aarav Sen'],
      withFamily: false,
      displayGuestName: 'Rahul Sen, Priya Sen & Aarav Sen',
      eventIds: ['mehendi-cocktail', 'wedding'],
      eventHeadcounts: { 'mehendi-cocktail': 2 },
      rsvp: null,
      createdBy: 'studio-host',
      createdAtMs: 1795070400000,
      updatedAtMs: 1795070400000,
    },
    {
      slug: 'college-generic-99',
      isGeneric: true,
      nickname: 'TMP_CollegeFriends',
      side: 'groom',
      guestNames: ['TMP_CollegeFriends'],
      withFamily: false,
      displayGuestName: 'TMP_CollegeFriends',
      eventIds: ['mehendi-cocktail'],
      eventHeadcounts: { 'mehendi-cocktail': 3 },
      rsvp: null,
      rsvps: [
        {
          id: 'gr_cfg_1',
          guestName: 'Riya Ghosh',
          attending: 'coming',
          headcount: 3,
          guests: [
            { attending: 'coming', mehendiPreference: 'wearing_mehendi' },
            { attending: 'coming', mehendiPreference: 'not_wearing_mehendi' },
            { attending: 'not_coming', mehendiPreference: null },
          ],
          respondedAtMs: 1795075000000,
        },
      ],
      createdBy: 'studio-host',
      createdAtMs: 1795073000000,
      updatedAtMs: 1795075000000,
    },
  ]);
  assert.equal(rows.length, 2);
  const personalRow = rows.find((r) => r.source === 'personal');
  const genericRow = rows.find((r) => r.source === 'generic');
  assert.equal(personalRow?.configuredMaxHeadcount, 2);
  assert.equal(genericRow?.configuredMaxHeadcount, 3);
  assert.equal(genericRow?.fixedGuestCount, 3);
});

test('Generic invite public display name and withFamily formatting, resolution, validation, and search', () => {
  // Normalization trims whitespace while preserving exact custom wording
  assert.equal(
    normalizeGenericPublicDisplayName('  Manhattan Associates Colleagues  '),
    'Manhattan Associates Colleagues'
  );
  assert.equal(
    normalizeGenericPublicDisplayName('  Our Dear Friends  '),
    'Our Dear Friends'
  );
  assert.equal(normalizeGenericPublicDisplayName('   '), '');
  assert.equal(normalizeGenericPublicDisplayName(undefined), '');

  // Greeting matrix for generic invites
  assert.equal(
    formatGenericAddressedName('Manhattan Associates Colleagues', false),
    'Manhattan Associates Colleagues'
  );
  assert.equal(
    formatGenericAddressedName('Manhattan Associates Colleagues', true),
    'Manhattan Associates Colleagues & Family'
  );
  assert.equal(
    formatGenericAddressedName('Our Dear Friends', false),
    'Our Dear Friends'
  );
  assert.equal(
    formatGenericAddressedName('Sen Family', true),
    'Sen Family'
  );
  assert.equal(
    formatGenericAddressedName('', true),
    'Our Dear Guest & Family'
  );
  assert.equal(
    formatGenericAddressedName('', false),
    'Our Dear Guest'
  );

  // resolveAddressedGuestName honors generic custom display name without "Our Dear" and never leaks TMP_ nickname
  assert.equal(
    resolveAddressedGuestName({
      isGeneric: true,
      displayGuestName: 'TMP_Manhattan',
      publicDisplayName: 'Manhattan Associates Colleagues',
      withFamily: false,
    }),
    'Manhattan Associates Colleagues'
  );
  assert.equal(
    resolveAddressedGuestName({
      isGeneric: true,
      displayGuestName: 'TMP_Manhattan',
      publicDisplayName: undefined,
      withFamily: true,
    }),
    'Our Dear Guest & Family'
  );
  assert.equal(
    resolveAddressedGuestName({
      isGeneric: true,
      displayGuestName: 'TMP_Manhattan',
      publicDisplayName: undefined,
      withFamily: false,
    }),
    'Our Dear Guest'
  );
  assert.equal(
    resolveAddressedGuestName({
      isGeneric: false,
      displayGuestName: 'Sourav Sen & Family',
      withFamily: true,
    }),
    'Sourav Sen & Family'
  );

  // Validation accepts empty or valid display name, rejects oversized display name (> 200 chars)
  assert.equal(
    validateGenericInvitationDraft('bride', 'Office', ['wedding'], {}, '').valid,
    true
  );
  assert.equal(
    validateGenericInvitationDraft(
      'bride',
      'Office',
      ['wedding'],
      {},
      'Manhattan Associates Colleagues'
    ).valid,
    true
  );
  const oversized = validateGenericInvitationDraft(
    'bride',
    'Office',
    ['wedding'],
    {},
    'A'.repeat(201)
  );
  assert.equal(oversized.valid, false);
  assert.match(oversized.errors[0] ?? '', /Display name/i);

  // filterAndSortInvitations matches generic publicDisplayName
  const genericCustom: InvitationRecord = {
    slug: '88776655',
    isGeneric: true,
    nickname: 'TMP_OfficeTeam',
    publicDisplayName: 'Manhattan Associates Colleagues',
    side: 'bride',
    guestNames: ['TMP_OfficeTeam'],
    withFamily: false,
    displayGuestName: 'TMP_OfficeTeam',
    eventIds: ['wedding'],
    rsvp: null,
    rsvps: [],
    createdBy: 'studio-host',
    createdAtMs: 1795080000000,
    updatedAtMs: 1795080000000,
  };
  assert.equal(
    filterAndSortInvitations([genericCustom], 'manhattan associates', 'all', 'all').length,
    1
  );

  // resolveQrCaption shows display name on generic QR codes only when provided, never leaking TMP_ nickname
  assert.equal(
    resolveQrCaption({
      isGeneric: true,
      displayGuestName: 'TMP_OfficeTeam',
      publicDisplayName: 'Manhattan Associates Colleagues',
      withFamily: false,
    }),
    'Manhattan Associates Colleagues'
  );
  assert.equal(
    resolveQrCaption({
      isGeneric: true,
      displayGuestName: 'TMP_OfficeTeam',
      publicDisplayName: 'Manhattan Associates Colleagues',
      withFamily: true,
    }),
    'Manhattan Associates Colleagues & Family'
  );
  assert.equal(
    resolveQrCaption({
      isGeneric: true,
      displayGuestName: 'TMP_OfficeTeam',
      publicDisplayName: undefined,
      withFamily: true,
    }),
    null
  );
  assert.equal(
    resolveQrCaption({
      isGeneric: true,
      displayGuestName: 'TMP_OfficeTeam',
      publicDisplayName: '   ',
      withFamily: false,
    }),
    null
  );
  assert.equal(
    resolveQrCaption({
      isGeneric: false,
      displayGuestName: 'Sourav Sen & Family',
      withFamily: true,
    }),
    'Sourav Sen & Family'
  );
});
