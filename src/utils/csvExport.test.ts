import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildFilteredInviteLinksCsv,
  buildMehendiRsvpCsv,
  escapeCsvCell,
  getCsvGuestDisplayName,
  UTF8_BOM,
} from './csvExport';

test('escapeCsvCell properly escapes commas, quotes, and newlines per RFC 4180', () => {
  assert.equal(escapeCsvCell('Sourav Sen & Family'), 'Sourav Sen & Family');
  assert.equal(escapeCsvCell('Sen, Sourav'), '"Sen, Sourav"');
  assert.equal(escapeCsvCell('Dr. "Raju" Bose'), '"Dr. ""Raju"" Bose"');
  assert.equal(escapeCsvCell('Line 1\nLine 2'), '"Line 1\nLine 2"');
  assert.equal(escapeCsvCell('Line 1\r\nLine 2'), '"Line 1\r\nLine 2"');
  assert.equal(escapeCsvCell(''), '');
});

test('getCsvGuestDisplayName prefers displayGuestName and falls back to joined guestNames', () => {
  assert.equal(
    getCsvGuestDisplayName({
      slug: '12345678',
      displayGuestName: 'Sourav Sen & Family',
      guestNames: ['Sourav Sen'],
    }),
    'Sourav Sen & Family'
  );
  assert.equal(
    getCsvGuestDisplayName({
      slug: '87654321',
      displayGuestName: '   ',
      guestNames: ['Rahul Chatterjee', 'Priya Chatterjee'],
    }),
    'Rahul Chatterjee, Priya Chatterjee'
  );
});

test('buildFilteredInviteLinksCsv prepends UTF-8 BOM, includes header, formats clean links, and escapes special characters', () => {
  const csv = buildFilteredInviteLinksCsv(
    [
      {
        slug: '48291736',
        displayGuestName: 'Sourav Sen & Family',
        guestNames: ['Sourav Sen'],
      },
      {
        slug: '91827364',
        displayGuestName: 'Mr. A. Roy, Mrs. B. "Mitu" Roy',
        guestNames: ['Mr. A. Roy', 'Mrs. B. "Mitu" Roy'],
      },
      {
        slug: '11223344',
        displayGuestName: '',
        guestNames: ['Ananya Das', 'Rohan Das'],
      },
    ],
    'https://medhawedssaptarshi.com'
  );

  assert.ok(csv.startsWith(UTF8_BOM), 'CSV must start with UTF-8 BOM for Excel');
  const withoutBom = csv.slice(1);
  assert.equal(
    withoutBom,
    [
      'Guest Name,Invite Link',
      'Sourav Sen & Family,https://medhawedssaptarshi.com/invite/48291736',
      '"Mr. A. Roy, Mrs. B. ""Mitu"" Roy",https://medhawedssaptarshi.com/invite/91827364',
      '"Ananya Das, Rohan Das",https://medhawedssaptarshi.com/invite/11223344',
      '',
    ].join('\r\n')
  );
});

test('buildFilteredInviteLinksCsv handles empty filtered results cleanly', () => {
  const csv = buildFilteredInviteLinksCsv([], 'https://medhawedssaptarshi.com');
  assert.equal(csv, `${UTF8_BOM}Guest Name,Invite Link\r\n`);
});

test('buildMehendiRsvpCsv exports expanded per-guest Mehendi/Cocktail rows with Attendance, Tracking Nickname, and Mehendi preference', () => {
  const csv = buildMehendiRsvpCsv([
    {
      rowKey: '51928374::gr_1',
      source: 'generic',
      slug: '51928374',
      genericEntryId: 'gr_1',
      genericNickname: 'TMP_Friends',
      side: 'bride',
      guestName: 'Riya Ghosh',
      withFamily: true,
      fixedGuestCount: 1,
      guestLabels: [],
      entry: {
        attending: 'coming',
        headcount: 2,
        guests: [
          {
            attending: 'coming',
            mehendiPreference: 'wearing_mehendi',
          },
          {
            attending: 'coming',
            mehendiPreference: null, // Legacy coming guest without Mehendi preference
          },
          {
            attending: 'not_coming',
            mehendiPreference: null,
          },
        ],
      },
      respondedAtMs: 1795075000000,
      sortTimestamp: 1795075000000,
    },
    {
      rowKey: '48291736',
      source: 'personal',
      slug: '48291736',
      side: 'groom',
      guestName: 'Sen, Sourav',
      withFamily: false,
      fixedGuestCount: 1,
      guestLabels: ['Sen, Sourav'],
      entry: {
        attending: 'not_coming',
        headcount: null,
        guests: [],
      },
      respondedAtMs: 1795074000000,
      sortTimestamp: 1795074000000,
    },
  ]);

  assert.ok(csv.startsWith(UTF8_BOM));
  assert.equal(
    csv.slice(1),
    [
      'Guest Name,Side,Invite Type,Tracking Nickname,Attendance,Headcount,Guest Row,Mehendi',
      'Riya Ghosh,Bride Side,Generic Invite,TMP_Friends,Coming,2,Guest 1,Wearing Mehendi',
      'Riya Ghosh,Bride Side,Generic Invite,TMP_Friends,Coming,2,Guest 2,Not specified',
      'Riya Ghosh,Bride Side,Generic Invite,TMP_Friends,Not Coming,2,Guest 3,—',
      '"Sen, Sourav",Groom Side,Personalized Invite,—,Not Coming,0,—,—',
      '',
    ].join('\r\n')
  );
});
