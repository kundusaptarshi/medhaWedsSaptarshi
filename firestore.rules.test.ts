import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { BLUEPRINT_LIMITS, ID_PATTERN, SLUG_PATTERN } from './src/utils/invitationLogic';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const rulesSource = fs.readFileSync(rulesPath, 'utf8');

test('firestore.rules includes default-deny global safety net, rules_version 2, and no standalone RSVP collection', () => {
  assert.match(rulesSource, /rules_version\s*=\s*'2'/);
  assert.match(rulesSource, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
  assert.equal(/match \/rsvps\b/.test(rulesSource), false);
});

test('firestore.rules enforces per-guest Mehendi/Cocktail-only RSVP schema with conditional mehendiPreference and server timestamps', () => {
  assert.match(
    rulesSource,
    /data\.side is string && data\.side\.size\(\) >= 1 && data\.side\.size\(\) <= 20 && data\.side in \['bride', 'groom'\]/
  );
  assert.match(rulesSource, /function isValidMehendiPreference\(pref\)/);
  assert.match(
    rulesSource,
    /pref in \['wearing_mehendi', 'not_wearing_mehendi'\]/
  );
  assert.match(rulesSource, /function isValidGuestPreference\(guest\)/);
  assert.match(
    rulesSource,
    /guest\.size\(\) == 2 &&[\s\S]*guest\.keys\(\)\.hasOnly\(\['attending', 'mehendiPreference'\]\)/
  );
  assert.match(
    rulesSource,
    /guest\.attending == 'coming' &&[\s\S]*isValidMehendiPreference\(guest\.mehendiPreference\)/
  );
  assert.match(
    rulesSource,
    /guest\.attending == 'not_coming' &&[\s\S]*guest\.mehendiPreference == null/
  );
  assert.match(rulesSource, /function isValidNotComingGuestPreference\(guest\)/);
  assert.match(rulesSource, /function isValidLegacyFourKeyMehendiEntry\(entry\)/);
  assert.match(rulesSource, /function isValidLegacyFourKeyGenericRsvpEntry\(entry\)/);
  assert.match(rulesSource, /function isValidGuestPreferenceList\(guests, comingHeadcount\)/);
  assert.match(rulesSource, /function isValidNotComingGuestList\(guests\)/);
  assert.match(rulesSource, /function isValidMehendiRsvpEntry\(entry\)/);
  assert.match(
    rulesSource,
    /entry\.size\(\) == 3 &&[\s\S]*entry\.keys\(\)\.hasOnly\(\['attending', 'headcount', 'guests'\]\)/
  );
  assert.match(rulesSource, /rsvp\.byEvent\.keys\(\)\.hasOnly\(\['mehendi-cocktail'\]\)/);
  assert.match(rulesSource, /'mehendi-cocktail' in existing\(\)\.eventIds/);
  assert.match(rulesSource, /incoming\(\)\.rsvp\.respondedAt == request\.time/);
  assert.match(rulesSource, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rulesSource, /incoming\(\)\.updatedAt == request\.time/);
});

test('firestore.rules validates TMP_ generic nickname, rsvps array, and protects against shadow fields and tampering', () => {
  assert.match(rulesSource, /function isValidGenericNickname\(nickname\)/);
  assert.match(rulesSource, /nickname\.matches\('\^TMP_\.\+\$'\)/);
  assert.match(rulesSource, /function isValidGenericRsvpEntry\(entry\)/);
  assert.match(
    rulesSource,
    /entry\.keys\(\)\.hasOnly\(\[\s*'id', 'guestName', 'attending', 'headcount', 'guests', 'respondedAtMs'\s*\]\)/
  );
  assert.match(
    rulesSource,
    /entry\.guestName is string &&[\s\S]*entry\.guestName\.size\(\) >= 1 &&[\s\S]*entry\.guestName\.size\(\) <= 120/
  );
  assert.match(rulesSource, /function isValidGenericRsvpList\(entries\)/);
  assert.match(rulesSource, /entries\.size\(\) <= 200/);
  assert.match(rulesSource, /function isValidGenericRsvpUpdate\(\)/);
  assert.match(rulesSource, /existing\(\)\.isGeneric == true/);
  assert.match(rulesSource, /affectedKeys\(\)\.hasOnly\(\['rsvps', 'updatedAt'\]\)/);
  assert.match(rulesSource, /function isValidInvitation\(data, slug\)/);
  assert.match(rulesSource, /incoming\(\)\.slug == existing\(\)\.slug/);
  assert.match(rulesSource, /incoming\(\)\.createdAt == existing\(\)\.createdAt/);
  assert.match(rulesSource, /incoming\(\)\.createdBy == existing\(\)\.createdBy/);
  assert.match(rulesSource, /function isGenericImmutable\(\)/);
  assert.match(rulesSource, /function isValidPublicDisplayName\(data\)/);
  assert.match(
    rulesSource,
    /data\.publicDisplayName\.size\(\) <= 200/
  );
  assert.match(
    rulesSource,
    /affectedKeys\(\)\.hasOnly\(\[\s*'side', 'guestNames', 'withFamily', 'displayGuestName', 'eventIds', 'nickname', 'publicDisplayName', 'eventHeadcounts', 'updatedAt'\s*\]\)/
  );
  assert.match(rulesSource, /function isValidEventHeadcountValue\(val\)/);
  assert.match(rulesSource, /val >= 1 &&[\s\S]*val <= 500/);
  assert.match(rulesSource, /function isValidEventHeadcounts\(data\)/);
  assert.match(
    rulesSource,
    /data\.eventHeadcounts\.keys\(\)\.hasOnly\(\['mehendi-cocktail', 'mehendi', 'cocktail'\]\)/
  );
  assert.match(rulesSource, /function respectsConfiguredMehendiHeadcount\(rsvp\)/);
  assert.match(
    rulesSource,
    /rsvp\.byEvent\['mehendi-cocktail'\]\.guests\.size\(\) == existing\(\)\.eventHeadcounts\['mehendi-cocktail'\]/
  );
  assert.match(rulesSource, /function respectsConfiguredGenericHeadcount\(entry\)/);
  assert.match(
    rulesSource,
    /entry\.guests\.size\(\) == existing\(\)\.eventHeadcounts\['mehendi-cocktail'\]/
  );
  assert.match(rulesSource, /affectedKeys\(\)\.hasOnly\(\['rsvp', 'updatedAt'\]\)/);
  const listMatches = rulesSource.match(/allow list:[^;]+;/g) ?? [];
  assert.ok(listMatches.length >= 1, 'Expected list rule for invitations');
  for (const listRule of listMatches) {
    assert.equal(
      listRule.includes('exists('),
      false,
      `List rule must not use exists(): ${listRule}`
    );
    assert.equal(
      listRule.includes('get('),
      false,
      `List rule must not use get(): ${listRule}`
    );
  }
});

test('Dirty Dozen payload constraints reject malformed slugs and oversized fields', () => {
  assert.equal(SLUG_PATTERN.test('INVALID SLUG!!'), false);
  assert.equal(SLUG_PATTERN.test('rahul-family-2'), true);
  assert.equal(ID_PATTERN.test('bad/id/with/slashes'), false);
  assert.equal('a'.repeat(200).length <= BLUEPRINT_LIMITS.SLUG_MAX, false);
});
