'use client';

/**
 * Reusable profile form.
 *
 * Behaviour (stage requirements):
 *   - Every field is DISABLED by default (view mode) and shows saved data.
 *   - "Edit" enables the editable fields; "Save" persists, "Cancel" reverts.
 *   - The email field is NEVER editable (disabled in both modes).
 *   - Loading (saving), success and error states are all displayed.
 *   - Avatar: file → base64 data URL, previewed locally, uploaded by the
 *     server through ImageBB (the key never reaches the browser).
 *
 * State lives in the pure reducer (lib/profile-state.js) so transitions are
 * unit-testable; persistence is delegated to the `onSave` prop so the
 * component stays reusable anywhere a profile is edited.
 */
import { useEffect, useReducer, useState } from 'react';
import { BLOOD_GROUPS } from '@/lib/constants';
import { initialProfileState, profileReducer } from '@/lib/profile-state';
import Alert from '@/components/ui/Alert';
import Avatar from '@/components/ui/Avatar';
import Button from '@/components/ui/Button';
import FormField from '@/components/ui/FormField';

const EDITABLE_FIELDS = ['name', 'bloodGroup', 'district', 'upazila'];

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error('Could not read the selected file'));
    reader.readAsDataURL(file);
  });
}

export default function ProfileForm({ profile, onSave }) {
  const [state, dispatch] = useReducer(profileReducer, initialProfileState);
  const [fieldErrors, setFieldErrors] = useState({});
  const [avatarError, setAvatarError] = useState(null);

  // Sync when the profile is first loaded (or a different user arrives).
  // Keyed on id so a successful save (same id) keeps its success message.
  useEffect(() => {
    if (profile?.id) dispatch({ type: 'load', values: profile });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.id]);

  const { mode, draft, status, error } = state;
  const editing = mode === 'edit';
  const saving = status === 'saving';

  // ── Validation ─────────────────────────────────────────────────────────────
  function validate() {
    const errs = {};
    const name = (draft.name || '').trim();
    if (name.length < 2) errs.name = 'Name must be at least 2 characters';
    if (draft.bloodGroup && !BLOOD_GROUPS.includes(draft.bloodGroup)) {
      errs.bloodGroup = 'Choose a valid blood group';
    }
    setFieldErrors(errs);
    return Object.keys(errs).length === 0;
  }

  // ── Save ───────────────────────────────────────────────────────────────────
  async function handleSave(event) {
    event.preventDefault();
    if (!validate()) return;

    const payload = {};
    for (const field of EDITABLE_FIELDS) {
      if (draft[field] !== undefined) payload[field] = draft[field];
    }
    // New avatar chosen → send it as base64 (server uploads to ImageBB).
    if (draft.avatar && draft.avatar !== profile?.image) payload.avatar = draft.avatar;

    dispatch({ type: 'save/start' });
    try {
      const updated = await onSave(payload);
      dispatch({ type: 'save/success', values: updated });
    } catch (err) {
      const message = err?.message || 'Could not save your profile';
      const details = Array.isArray(err?.errors) && err.errors.length > 0 ? err.errors : null;
      dispatch({
        type: 'save/error',
        error: details ? `${message}: ${details.join(', ')}` : message,
      });
    }
  }

  async function handleAvatarChange(event) {
    const file = event.target.files?.[0];
    setAvatarError(null);
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setAvatarError('Please choose an image file');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setAvatarError('Image must be 2 MB or smaller');
      return;
    }
    try {
      const dataUrl = await fileToDataUrl(file);
      dispatch({ type: 'change', field: 'avatar', value: dataUrl });
    } catch (err) {
      setAvatarError(err.message);
    }
  }

  // ── Render ─────────────────────────────────────────────────────────────────
  const inputClass = 'input input-bordered w-full';
  const avatarPreview = draft.avatar || profile?.image;

  return (
    <form onSubmit={handleSave} className="flex flex-col gap-4" noValidate>
      {/* Success / error banners (auto-styled by tone, dismissible). */}
      {status === 'success' && (
        <Alert tone="success" title="Profile updated" onDismiss={() => dispatch({ type: 'dismiss' })}>
          Your changes have been saved.
        </Alert>
      )}
      {status === 'error' && (
        <Alert tone="error" title="Could not save" onDismiss={() => dispatch({ type: 'dismiss' })}>
          {error}
        </Alert>
      )}

      {/* Avatar */}
      <div className="flex items-center gap-4">
        <Avatar src={avatarPreview} name={draft.name || profile?.name} size="lg" />
        <div className="flex flex-col gap-2">
          <input
            type="file"
            accept="image/*"
            className="file-input file-input-bordered file-input-sm"
            onChange={handleAvatarChange}
            disabled={!editing || saving}
            aria-label="Choose a new avatar"
          />
          <span className="text-xs text-base-content/60">
            {editing ? 'JPG or PNG, up to 2 MB. Uploaded via ImageBB.' : 'Click Edit to change your photo.'}
          </span>
          {avatarError && (
            <span className="text-xs text-error" role="alert">
              {avatarError}
            </span>
          )}
        </div>
      </div>

      {/* All inputs are disabled while viewing — the whole fieldset flips. */}
      <fieldset disabled={!editing || saving} className="flex flex-col gap-3 border-0 p-0 m-0">
        <FormField label="Full name" htmlFor="profile-name" required error={fieldErrors.name}>
          {(p) => (
            <input
              {...p}
              type="text"
              className={inputClass}
              value={draft.name || ''}
              disabled={!editing || saving}
              onChange={(e) => dispatch({ type: 'change', field: 'name', value: e.target.value })}
              placeholder="Your full name"
              autoComplete="name"
            />
          )}
        </FormField>

        {/* Email is read-only: disabled in BOTH modes, with an explicit hint. */}
        <FormField
          label="Email"
          htmlFor="profile-email"
          hint="Email is read-only and cannot be changed."
        >
          {(p) => (
            <input
              {...p}
              type="email"
              className={`${inputClass} opacity-70 cursor-not-allowed`}
              value={draft.email || profile?.email || ''}
              disabled
              readOnly
              autoComplete="email"
            />
          )}
        </FormField>

        <FormField label="Blood group" htmlFor="profile-blood-group" error={fieldErrors.bloodGroup}>
          {(p) => (
            <select
              {...p}
              className={`${inputClass} select`}
              value={draft.bloodGroup || ''}
              disabled={!editing || saving}
              onChange={(e) => dispatch({ type: 'change', field: 'bloodGroup', value: e.target.value })}
            >
              <option value="">Not specified</option>
              {BLOOD_GROUPS.map((group) => (
                <option key={group} value={group}>
                  {group}
                </option>
              ))}
            </select>
          )}
        </FormField>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <FormField label="District" htmlFor="profile-district">
            {(p) => (
              <input
                {...p}
                type="text"
                className={inputClass}
                value={draft.district || ''}
                disabled={!editing || saving}
                onChange={(e) => dispatch({ type: 'change', field: 'district', value: e.target.value })}
                placeholder="e.g. Dhaka"
              />
            )}
          </FormField>

          <FormField label="Upazila" htmlFor="profile-upazila">
            {(p) => (
              <input
                {...p}
                type="text"
                className={inputClass}
                value={draft.upazila || ''}
                disabled={!editing || saving}
                onChange={(e) => dispatch({ type: 'change', field: 'upazila', value: e.target.value })}
                placeholder="e.g. Mirpur"
              />
            )}
          </FormField>
        </div>
      </fieldset>

      {/* Actions live outside the fieldset so they stay clickable while viewing. */}
      <div className="flex flex-wrap gap-3 justify-end">
        {!editing ? (
          <Button variant="primary" onClick={() => dispatch({ type: 'edit' })} data-testid="edit-button">
            Edit profile
          </Button>
        ) : (
          <>
            <Button
              variant="ghost"
              onClick={() => {
                setFieldErrors({});
                setAvatarError(null);
                dispatch({ type: 'cancel' });
              }}
              disabled={saving}
              data-testid="cancel-button"
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={saving} data-testid="save-button">
              {saving ? 'Saving…' : 'Save changes'}
            </Button>
          </>
        )}
      </div>
    </form>
  );
}
