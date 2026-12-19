/**
 * Unit tests for the public website's pure modules:
 *   data/bd-geo.js         (bangladesh-geocode dataset + dependent lookup)
 *   lib/public-rules.js    (donor search / contact validation, date & time)
 * No framework — plain Node assertions. Run: cd client && npm test
 */
import { createRequire } from 'module';

const require = createRequire(import.meta.url); // anchored here → client/
const { DISTRICTS, UPAZILAS, upazilasForDistrict } = require('../data/bd-geo.js');
const {
  validateDonorSearch,
  validateContactForm,
  formatDonationDate,
  formatDonationTime,
} = require('../lib/public-rules.js');

let passed = 0;
let failed = 0;

function check(name, condition, detail = '') {
  if (condition) {
    passed += 1;
    console.log(`PASS  ${name}${detail ? ` — ${detail}` : ''}`);
  } else {
    failed += 1;
    console.log(`FAIL  ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

// ── data/bd-geo.js — dataset integrity ───────────────────────────────────────
console.log('\n── bd-geo: districts ──');
check('DISTRICTS is a non-empty array', Array.isArray(DISTRICTS) && DISTRICTS.length > 0);
check('Bangladesh has exactly 64 districts', DISTRICTS.length === 64, `got ${DISTRICTS.length}`);
check(
  'every district has a string id and name',
  DISTRICTS.every((d) => typeof d.id === 'string' && d.id && typeof d.name === 'string' && d.name)
);
const districtNames = DISTRICTS.map((d) => d.name);
check('district names are unique', new Set(districtNames).size === districtNames.length);
check(
  'districts are sorted alphabetically',
  districtNames.every((name, index) => index === 0 || districtNames[index - 1].localeCompare(name, 'en') <= 0)
);
for (const expected of ['Dhaka', 'Chattogram', 'Khulna', 'Sylhet', 'Rajshahi']) {
  check(`includes the ${expected} district`, districtNames.includes(expected));
}

console.log('\n── bd-geo: upazilas ──');
check('UPAZILAS is a non-empty array', Array.isArray(UPAZILAS) && UPAZILAS.length > 0);
check('has 450+ upazilas', UPAZILAS.length >= 450, `got ${UPAZILAS.length}`);
const districtIdSet = new Set(DISTRICTS.map((d) => d.id));
check(
  'every upazila references a known district id',
  UPAZILAS.every((u) => districtIdSet.has(u.districtId))
);
check(
  'every upazila has a string id and name',
  UPAZILAS.every((u) => typeof u.id === 'string' && u.id && typeof u.name === 'string' && u.name)
);

const dhaka = DISTRICTS.find((d) => d.name === 'Dhaka');
check('Dhaka district exists', Boolean(dhaka));
const dhakaUpazilas = upazilasForDistrict(dhaka.id);
check('Dhaka has upazilas', dhakaUpazilas.length > 0, `${dhakaUpazilas.length} upazilas`);
check(
  'Dhaka upazilas include Savar and Dhamrai',
  dhakaUpazilas.some((u) => u.name === 'Savar') && dhakaUpazilas.some((u) => u.name === 'Dhamrai')
);
check(
  'every upazila returned belongs to the requested district',
  dhakaUpazilas.every((u) => u.districtId === dhaka.id)
);

console.log('\n── bd-geo: upazilasForDistrict edge cases ──');
check('unknown district id → []', upazilasForDistrict('no-such-id').length === 0);
check('null → []', upazilasForDistrict(null).length === 0);
check('undefined → []', upazilasForDistrict(undefined).length === 0);
check('empty string → []', upazilasForDistrict('').length === 0);
check('numeric id (as number) still matches', upazilasForDistrict(Number(dhaka.id)).length > 0);
const bagerhat = DISTRICTS.find((d) => d.name === 'Bagerhat');
check(
  'different districts return different sets',
  upazilasForDistrict(bagerhat.id).length > 0 &&
    upazilasForDistrict(bagerhat.id)[0].districtId === bagerhat.id
);

// ── lib/public-rules.js — donor search validation ────────────────────────────
console.log('\n── validateDonorSearch ──');
check('no input → blood group error', Boolean(validateDonorSearch().bloodGroup));
check('empty form → blood group error', Boolean(validateDonorSearch({}).bloodGroup));
check('blood group only → valid', Object.keys(validateDonorSearch({ bloodGroup: 'O+' })).length === 0);
check(
  'blood group + district → valid',
  Object.keys(validateDonorSearch({ bloodGroup: 'A-', district: 'Dhaka' })).length === 0
);
check(
  'all three fields → valid',
  Object.keys(validateDonorSearch({ bloodGroup: 'B+', district: 'Dhaka', upazila: 'Savar' })).length === 0
);
check(
  'whitespace blood group → error',
  Boolean(validateDonorSearch({ bloodGroup: '   ' }).bloodGroup)
);
check(
  'upazila without district → upazila error',
  Boolean(validateDonorSearch({ bloodGroup: 'O-', upazila: 'Savar' }).upazila)
);
check(
  'district without upazila → valid (upazila optional)',
  Object.keys(validateDonorSearch({ bloodGroup: 'O-', district: 'Khulna' })).length === 0
);
check(
  'invalid blood group value still only fails presence check',
  validateDonorSearch({ bloodGroup: 'X' }).bloodGroup === undefined
);

// ── lib/public-rules.js — contact form validation ────────────────────────────
console.log('\n── validateContactForm ──');
const emptyContact = validateContactForm({});
check('empty form → name, email and message errors', Boolean(emptyContact.name && emptyContact.email && emptyContact.message));
check('no subject requirement', validateContactForm({ name: 'Ab', email: 'a@b.co', message: 'Hello there!' }).subject === undefined);
check('fully valid form → no errors', Object.keys(validateContactForm({ name: 'Nusrat Jahan', email: 'nusrat@example.com', message: 'I would like to volunteer at a blood camp.' })).length === 0);
check('one-char name → error', Boolean(validateContactForm({ name: 'A', email: 'a@b.co', message: 'Long enough message' }).name));
check('name with only spaces → error', Boolean(validateContactForm({ name: '   ', email: 'a@b.co', message: 'Long enough message' }).name));
check('missing @ in email → error', Boolean(validateContactForm({ name: 'Abc Def', email: 'nodomain', message: 'Long enough message' }).email));
check('short message → error', Boolean(validateContactForm({ name: 'Abc Def', email: 'a@b.co', message: 'hi' }).message));
check('9-char message → error', Boolean(validateContactForm({ name: 'Abc Def', email: 'a@b.co', message: '123456789' }).message));
check('10-char message → valid', !validateContactForm({ name: 'Abc Def', email: 'a@b.co', message: '1234567890' }).message);
check('valid contact values are trimmed', !validateContactForm({ name: '  Abc Def  ', email: '  a@b.co  ', message: '  Long enough message  ' }).email);

// ── lib/public-rules.js — date & time formatting ─────────────────────────────
console.log('\n── formatDonationDate ──');
check("'2027-06-01' → '1 Jun 2027'", formatDonationDate('2027-06-01') === '1 Jun 2027', formatDonationDate('2027-06-01'));
check("'2026-12-05' → '5 Dec 2026'", formatDonationDate('2026-12-05') === '5 Dec 2026', formatDonationDate('2026-12-05'));
check("'2026-01-31' → '31 Jan 2026'", formatDonationDate('2026-01-31') === '31 Jan 2026', formatDonationDate('2026-01-31'));
check('trims surrounding whitespace', formatDonationDate('  2027-06-01  ') === '1 Jun 2027');
check('month 13 rejected', formatDonationDate('2027-13-01') === '');
check('day 32 rejected', formatDonationDate('2027-06-32') === '');
check('day 00 rejected', formatDonationDate('2027-06-00') === '');
check('malformed string rejected', formatDonationDate('tomorrow') === '');
check('empty string rejected', formatDonationDate('') === '');
check('null rejected', formatDonationDate(null) === '');
check('undefined rejected', formatDonationDate(undefined) === '');
check('slash format rejected', formatDonationDate('01/06/2027') === '');

console.log('\n── formatDonationTime ──');
check("'09:00' → '9:00 AM'", formatDonationTime('09:00') === '9:00 AM', formatDonationTime('09:00'));
check("'13:05' → '1:05 PM'", formatDonationTime('13:05') === '1:05 PM', formatDonationTime('13:05'));
check("'00:30' → '12:30 AM'", formatDonationTime('00:30') === '12:30 AM', formatDonationTime('00:30'));
check("'12:00' → '12:00 PM'", formatDonationTime('12:00') === '12:00 PM', formatDonationTime('12:00'));
check("'23:59' → '11:59 PM'", formatDonationTime('23:59') === '11:59 PM', formatDonationTime('23:59'));
check('trims surrounding whitespace', formatDonationTime('  09:00  ') === '9:00 AM');
check('24:00 rejected', formatDonationTime('24:00') === '');
check('minute 60 rejected', formatDonationTime('09:60') === '');
check('malformed value rejected', formatDonationTime('9 AM') === '');
check('empty value rejected', formatDonationTime('') === '');
check('non-string rejected', formatDonationTime(900) === '');

// ── Summary ──────────────────────────────────────────────────────────────────
console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
