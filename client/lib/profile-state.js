/**
 * Pure state machine for the profile form — no React, no I/O, so every
 * transition (view → edit → saving → success/error → view) is unit-testable
 * with plain Node (tests/profile-state.test.mjs).
 *
 * state = {
 *   mode:   'view' | 'edit',      // view = every field disabled
 *   saved:  object,               // last persisted values (server truth)
 *   draft:  object,               // what the user is editing right now
 *   status: 'idle' | 'saving' | 'success' | 'error',
 *   error:  string | null,        // failure message (save/error)
 * }
 */
export const initialProfileState = {
  mode: 'view',
  saved: {},
  draft: {},
  status: 'idle',
  error: null,
};

export function profileReducer(state, action) {
  switch (action.type) {
    case 'load':
      return {
        mode: 'view',
        saved: action.values,
        draft: { ...action.values },
        status: 'idle',
        error: null,
      };

    case 'edit':
      // Start the draft from the last saved values so Cancel can revert.
      return { ...state, mode: 'edit', draft: { ...state.saved }, status: 'idle', error: null };

    case 'change':
      return { ...state, draft: { ...state.draft, [action.field]: action.value } };

    case 'cancel':
      return { mode: 'view', saved: state.saved, draft: { ...state.saved }, status: 'idle', error: null };

    case 'save/start':
      return { ...state, status: 'saving', error: null };

    case 'save/success':
      // Server response is the new truth (it may have normalised fields,
      // e.g. the uploaded avatar URL replacing the base64 draft).
      return {
        mode: 'view',
        saved: action.values,
        draft: { ...action.values },
        status: 'success',
        error: null,
      };

    case 'save/error':
      // Stay in edit mode so the user does not lose their input.
      return { ...state, status: 'error', error: action.error };

    case 'dismiss':
      return { ...state, status: state.status === 'saving' ? state.status : 'idle', error: null };

    default:
      return state;
  }
}
