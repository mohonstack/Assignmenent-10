/**
 * Unit tests for the pure profile form reducer (lib/profile-state.js).
 * No framework — plain Node assertions. Run: cd client && npm test
 */
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const { profileReducer, initialProfileState } = require('../lib/profile-state.js');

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

const USER = {
  id: 'u1',
  name: 'Donor Name',
  email: 'donor@test.dev',
  bloodGroup: 'O+',
  district: 'Dhaka',
  upazila: 'Mirpur',
  role: 'donor',
  status: 'active',
  image: null,
};

// 1. Initial state is view mode (fields disabled by default).
check('initial mode is view', initialProfileState.mode === 'view');
check('initial status idle', initialProfileState.status === 'idle');

// 2. load → view mode with saved + draft copies.
let s = profileReducer(initialProfileState, { type: 'load', values: USER });
check('load sets view mode', s.mode === 'view');
check('load stores saved values', s.saved.name === 'Donor Name');
check('load creates an independent draft copy', s.draft !== s.saved && s.draft.name === 'Donor Name');

// 3. edit → enabled, draft seeded from saved (Cancel can revert).
s = profileReducer(s, { type: 'edit' });
check('edit switches to edit mode', s.mode === 'edit');
s = profileReducer(s, { type: 'change', field: 'name', value: 'Changed' });
check('change updates draft only', s.draft.name === 'Changed' && s.saved.name === 'Donor Name');
s = profileReducer(s, { type: 'cancel' });
check('cancel reverts to saved values', s.draft.name === 'Donor Name' && s.mode === 'view');

// 4. Save lifecycle (the app only ever saves from edit mode).
s = profileReducer(s, { type: 'edit' });
s = profileReducer(s, { type: 'save/start' });
check('save/start marks saving', s.status === 'saving');
s = profileReducer(s, { type: 'save/error', error: 'Image upload is not configured' });
check('save/error keeps edit mode (input not lost)', s.status === 'error' && s.mode === 'edit');
check('save/error keeps the message', s.error === 'Image upload is not configured');
check('save/error keeps the user draft', s.draft.name === 'Donor Name');

s = profileReducer(s, { type: 'save/start' });
check('save/start clears the previous error', s.status === 'saving' && s.error === null);
const SERVER_USER = { ...USER, name: 'Server Name', image: 'https://i.ibb.co/x.png' };
s = profileReducer(s, { type: 'save/success', values: SERVER_USER });
check('save/success returns to view mode', s.mode === 'view');
check('save/success shows the success state', s.status === 'success' && s.error === null);
check('save/success adopts server values (avatar URL)', s.saved.image === 'https://i.ibb.co/x.png');
check('save/success draft matches saved', s.draft.name === 'Server Name');

// 5. dismiss clears the banner but not the data.
s = profileReducer(s, { type: 'dismiss' });
check('dismiss clears the banner', s.status === 'idle');
check('dismiss keeps saved data', s.saved.name === 'Server Name');

// 6. edit after success starts from the latest saved values.
s = profileReducer(s, { type: 'edit' });
check('edit after save starts from saved values', s.draft.name === 'Server Name');

// 7. Unknown actions are ignored (no accidental state loss).
const before = JSON.stringify(s);
const after = JSON.stringify(profileReducer(s, { type: 'nonsense' }));
check('unknown action returns state unchanged', before === after);

console.log(`\nTOTAL: ${passed + failed}  PASS: ${passed}  FAIL: ${failed}`);
if (failed > 0) process.exit(1);
console.log('All profile state tests passed.');
