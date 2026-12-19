/**
 * Unit tests for the donation request rule modules — the pure, client-side
 * mirrors of the server behaviour:
 *   lib/request-validation.js   (rule 9 — form validation)
 *   lib/request-permissions.js (rules 3–7 — who sees which buttons)
 * No framework — plain Node assertions. Run: cd client && npm test
 */
import { createRequire } from 'module';

const require = createRequire(import.meta.url); // anchored here → client/lib
const {
  REQUEST_FIELDS,
  REQUEST_DEFAULTS,
  validateRequestForm,
  isRequestFormValid,
  splitServerErrors,
} = require('../lib/request-validation.js');
const {
  isOwner,
  isStaff,
  canManageRequest,
  canAcceptRequest,
  canMarkDone,
  canCancelRequest,
} = require('../lib/request-permissions.js');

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

function validPayload() {
  return {
    requesterName: 'Donor Name',
    requesterEmail: 'donor@test.dev',
    recipientName: 'Rahim Uddin',
    recipientDistrict: 'Dhaka',
    recipientUpazila: 'Mirpur',
    hospitalName: 'City Hospital',
    fullAddress: 'House 12, Road 5, Mirpur, Dhaka',
    bloodGroup: 'O+',
    donationDate: '2027-01-15',
    donationTime: '09:30',
    requestMessage: 'Urgent need',
  };
}

// ── Structure ────────────────────────────────────────────────────────────────
console.log('── request-validation structure ──');
check('REQUEST_FIELDS has all 11 form fields', REQUEST_FIELDS.length === 11, `got ${REQUEST_FIELDS.length}`);
check('REQUEST_DEFAULTS covers every field',
  REQUEST_FIELDS.every((f) => Object.hasOwn(REQUEST_DEFAULTS, f)));
check('defaults are empty strings',
  REQUEST_FIELDS.every((f) => REQUEST_DEFAULTS[f] === ''));

// ── Rule 9: valid payload passes ─────────────────────────────────────────────
console.log('\n── validateRequestForm — happy path ──');
const valid = validateRequestForm(validPayload());
check('valid payload → no errors', Object.keys(valid).length === 0, JSON.stringify(valid));
check('isRequestFormValid → true', isRequestFormValid(validPayload()) === true);

// ── Rule 9: required fields ──────────────────────────────────────────────────
console.log('\n── validateRequestForm — required fields ──');
const requiredFields = [
  'requesterName', 'recipientName', 'recipientDistrict', 'recipientUpazila',
  'hospitalName', 'fullAddress', 'bloodGroup', 'donationDate', 'donationTime',
];
for (const field of requiredFields) {
  const values = validPayload();
  values[field] = '';
  const errors = validateRequestForm(values);
  check(`missing ${field} → error`, Boolean(errors[field]), errors[field]);
}
const blankName = validPayload();
blankName.requesterName = '   ';
check('whitespace-only requesterName counts as missing',
  Boolean(validateRequestForm(blankName).requesterName));

// ── Rule 9: lengths ──────────────────────────────────────────────────────────
console.log('\n── validateRequestForm — lengths ──');
const shortName = validPayload();
shortName.recipientName = 'R';
check('recipientName < 2 chars → error', Boolean(validateRequestForm(shortName).recipientName));
const longHospital = validPayload();
longHospital.hospitalName = 'H'.repeat(121);
check('hospitalName > 120 chars → error', Boolean(validateRequestForm(longHospital).hospitalName));
const shortAddress = validPayload();
shortAddress.fullAddress = 'abc';
check('fullAddress < 5 chars → error', Boolean(validateRequestForm(shortAddress).fullAddress));
const longMessage = validPayload();
longMessage.requestMessage = 'x'.repeat(501);
check('requestMessage > 500 chars → error', Boolean(validateRequestForm(longMessage).requestMessage));
const noMessage = validPayload();
noMessage.requestMessage = '';
check('requestMessage optional (empty → ok)', !validateRequestForm(noMessage).requestMessage);

// ── Rule 9: blood group ──────────────────────────────────────────────────────
console.log('\n── validateRequestForm — blood group ──');
const badGroup = validPayload();
badGroup.bloodGroup = 'Z+';
check('invalid bloodGroup → error', Boolean(validateRequestForm(badGroup).bloodGroup));
const missingGroup = validPayload();
missingGroup.bloodGroup = '';
check('missing bloodGroup → error', Boolean(validateRequestForm(missingGroup).bloodGroup));

// ── Rule 9: email (optional but validated) ───────────────────────────────────
console.log('\n── validateRequestForm — email ──');
const badEmail = validPayload();
badEmail.requesterEmail = 'not-an-email';
check('malformed requesterEmail → error', Boolean(validateRequestForm(badEmail).requesterEmail));
const noEmail = validPayload();
noEmail.requesterEmail = '';
check('empty requesterEmail → ok (server fills it)', !validateRequestForm(noEmail).requesterEmail);

// ── Rule 9: date & time ──────────────────────────────────────────────────────
console.log('\n── validateRequestForm — date & time ──');
const missingDate = validPayload();
missingDate.donationDate = '';
check('missing donationDate → error', Boolean(validateRequestForm(missingDate).donationDate));
const badShape = validPayload();
badShape.donationDate = '15/01/2027';
check('non-ISO date shape → error', Boolean(validateRequestForm(badShape).donationDate));
const impossible = validPayload();
impossible.donationDate = '2026-02-30';
check('non-calendar date (2026-02-30) → error', Boolean(validateRequestForm(impossible).donationDate));
const futureLeap = validPayload();
futureLeap.donationDate = '2028-02-29';
check('real leap date (2028-02-29) → ok', !validateRequestForm(futureLeap).donationDate);
const badTime = validPayload();
badTime.donationTime = '25:00';
check('invalid time (25:00) → error', Boolean(validateRequestForm(badTime).donationTime));
const missingTime = validPayload();
missingTime.donationTime = '';
check('missing donationTime → error', Boolean(validateRequestForm(missingTime).donationTime));
const goodTime = validPayload();
goodTime.donationTime = '23:59';
check('valid edge time (23:59) → ok', !validateRequestForm(goodTime).donationTime);

// ── splitServerErrors (maps API errors back onto fields) ─────────────────────
console.log('\n── splitServerErrors ──');
const split = splitServerErrors([
  'bloodGroup must be one of: A+, A-, B+, B-, AB+, AB-, O+, O-',
  'donationDate must be a valid calendar date',
  'Something unrelated happened',
]);
check('field errors mapped', split.fieldErrors.bloodGroup?.startsWith('must be one of')
  && split.fieldErrors.donationDate?.startsWith('must be a valid calendar date'), JSON.stringify(split.fieldErrors));
check('unrelated messages become the general message',
  split.general.includes('Something unrelated happened'), split.general);
check('empty input → empty result',
  Object.keys(splitServerErrors([]).fieldErrors).length === 0 && splitServerErrors([]).general === '');

// ── Rules 3–7: permissions matrix ────────────────────────────────────────────
console.log('\n── request-permissions matrix ──');
const owner = { id: 'u-owner', role: 'donor' };
const otherDonor = { id: 'u-other', role: 'donor' };
const volunteer = { id: 'u-vol', role: 'volunteer' };
const admin = { id: 'u-adm', role: 'admin' };
const pendingReq = { requesterId: 'u-owner', donationStatus: 'pending', acceptedBy: null };
const inprogressReq = { requesterId: 'u-owner', donationStatus: 'inprogress', acceptedBy: 'u-other' };
const doneReq = { requesterId: 'u-owner', donationStatus: 'done', acceptedBy: 'u-other' };
const canceledReq = { requesterId: 'u-owner', donationStatus: 'canceled', acceptedBy: null };

check('isOwner: owner → true', isOwner(owner, pendingReq) === true);
check('isOwner: other donor → false', isOwner(otherDonor, pendingReq) === false);
check('isOwner: no user → false', isOwner(null, pendingReq) === false);
check('isStaff: volunteer/admin → true', isStaff(volunteer) && isStaff(admin));
check('isStaff: donor → false', isStaff(owner) === false);

// Rule 3 — donors manage only their own; rule 4 — admin manages all;
// rule 5 — volunteers manage nothing (status only).
check('rule 3: owner can manage own', canManageRequest(owner, pendingReq) === true);
check('rule 3: other donor cannot manage', canManageRequest(otherDonor, pendingReq) === false);
check('rule 4: admin can manage any', canManageRequest(admin, pendingReq) === true);
check('rule 5: volunteer cannot manage fields', canManageRequest(volunteer, pendingReq) === false);
check('no user → cannot manage', canManageRequest(null, pendingReq) === false);

// Rule 6 — accept: any signed-in user on a pending request, except the requester.
check('rule 6: other donor sees Accept on pending', canAcceptRequest(otherDonor, pendingReq) === true);
check('rule 6: volunteer sees Accept on pending', canAcceptRequest(volunteer, pendingReq) === true);
check('rule 6: admin sees Accept on pending', canAcceptRequest(admin, pendingReq) === true);
check('requester never accepts own request', canAcceptRequest(owner, pendingReq) === false);
check('no Accept once inprogress', canAcceptRequest(otherDonor, inprogressReq) === false);
check('no Accept when done', canAcceptRequest(otherDonor, doneReq) === false);
check('signed-out user sees no Accept', canAcceptRequest(null, pendingReq) === false);

// Rule 6 (display) — Done/Cancel on inprogress: the ASSIGNED donor only.
check('assigned donor sees Done', canMarkDone(otherDonor, inprogressReq) === true);
check('non-assigned donor no Done', canMarkDone(owner, inprogressReq) === false);
check('requester (not assigned) no Done', canMarkDone(owner, inprogressReq) === false);
check('rule 6: volunteer (not assigned) no Done on inprogress', canMarkDone(volunteer, inprogressReq) === false);
check('rule 6: admin (not assigned) no Done on inprogress', canMarkDone(admin, inprogressReq) === false);
const volAssignedReq = { requesterId: 'u-owner', donationStatus: 'inprogress', acceptedBy: 'u-vol' };
check('an assigned volunteer DOES see Done (assignment decides, not role)', canMarkDone(volunteer, volAssignedReq) === true);
check('no Done while pending', canMarkDone(otherDonor, pendingReq) === false);
check('no Done when done (req 7: hidden after done)', canMarkDone(otherDonor, doneReq) === false);
check('no Done when canceled (req 7: hidden after cancel)', canMarkDone(otherDonor, canceledReq) === false);

// Cancel — pending: requester/staff · inprogress: ASSIGNED donor only · terminal: nobody.
check('pending: requester sees Cancel', canCancelRequest(owner, pendingReq) === true);
check('pending: other donor no Cancel', canCancelRequest(otherDonor, pendingReq) === false);
check('pending: volunteer status action', canCancelRequest(volunteer, pendingReq) === true);
check('pending: admin status action', canCancelRequest(admin, pendingReq) === true);
check('inprogress: assigned donor sees Cancel', canCancelRequest(otherDonor, inprogressReq) === true);
check('inprogress: non-assigned donor no Cancel', canCancelRequest(owner, inprogressReq) === false);
check('inprogress: requester (not assigned) no Cancel', canCancelRequest(owner, inprogressReq) === false);
check('rule 6: volunteer (not assigned) no Cancel on inprogress', canCancelRequest(volunteer, inprogressReq) === false);
check('rule 6: admin (not assigned) no Cancel on inprogress', canCancelRequest(admin, inprogressReq) === false);
check('an assigned volunteer DOES see Cancel', canCancelRequest(volunteer, volAssignedReq) === true);
check('done: nobody cancels (req 7)', !canCancelRequest(owner, doneReq) && !canCancelRequest(admin, doneReq));
check('canceled: nobody cancels (req 7)', !canCancelRequest(owner, canceledReq) && !canCancelRequest(admin, canceledReq));
check('signed-out user sees nothing', !canCancelRequest(null, pendingReq) && !canMarkDone(null, inprogressReq));

// ── Summary ──────────────────────────────────────────────────────────────────
console.log(`\n${'='.repeat(60)}`);
console.log(`TOTAL: ${passed + failed}  PASS: ${passed}  FAIL: ${failed}`);
if (failed > 0) {
  process.exit(1);
}
console.log('All request rule tests passed.');
