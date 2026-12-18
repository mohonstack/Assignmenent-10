'use client';

/**
 * Shared create/edit form for donation requests.
 *
 * - Client-side validation mirrors the server rules (lib/request-validation)
 *   for instant feedback; server field errors are mapped back onto inputs.
 * - requesterEmail is disabled: the server owns it (rule 10 — ownership and
 *   identity always come from the token).
 * - Create mode shows that the request starts as Pending (rule 1).
 * - Loading / error states are handled; success navigation belongs to the
 *   parent page via the onSubmit prop.
 */
import { useState } from 'react';
import { BLOOD_GROUPS } from '@/lib/constants';
import {
  REQUEST_DEFAULTS,
  REQUEST_FIELDS,
  splitServerErrors,
  validateRequestForm,
} from '@/lib/request-validation';
import Alert from '@/components/ui/Alert';
import Button from '@/components/ui/Button';
import FormField from '@/components/ui/FormField';

/** Stable input ids (also used by the E2E suite). */
export const FIELD_IDS = {
  requesterName: 'req-requester-name',
  requesterEmail: 'req-requester-email',
  recipientName: 'req-recipient-name',
  bloodGroup: 'req-blood-group',
  recipientDistrict: 'req-recipient-district',
  recipientUpazila: 'req-recipient-upazila',
  hospitalName: 'req-hospital-name',
  fullAddress: 'req-full-address',
  donationDate: 'req-donation-date',
  donationTime: 'req-donation-time',
  requestMessage: 'req-request-message',
};

function initialValues(initial, user) {
  const base = { ...REQUEST_DEFAULTS };
  for (const field of REQUEST_FIELDS) {
    if (initial && initial[field] != null) base[field] = String(initial[field]);
  }
  if (!base.requesterName) base.requesterName = user?.name || '';
  if (!base.requesterEmail) base.requesterEmail = user?.email || '';
  return base;
}

export default function RequestForm({
  mode = 'create',
  initial = null,
  user = null,
  onSubmit,
  onCancel,
}) {
  const [values, setValues] = useState(() => initialValues(initial, user));
  const [errors, setErrors] = useState({});
  const [alert, setAlert] = useState(null);
  const [saving, setSaving] = useState(false);

  function setField(field, value) {
    setValues((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  }

  const on = (field) => (event) => setField(field, event.target.value);

  async function handleSubmit(event) {
    event.preventDefault();
    setAlert(null);

    const found = validateRequestForm(values);
    setErrors(found);
    if (Object.keys(found).length > 0) {
      const first = REQUEST_FIELDS.find((f) => found[f]);
      if (first) document.getElementById(FIELD_IDS[first])?.focus();
      return;
    }

    setSaving(true);
    try {
      await onSubmit(values);
      setSaving(false);
    } catch (err) {
      const { fieldErrors, general } = splitServerErrors(err?.errors || []);
      setErrors((prev) => ({ ...prev, ...fieldErrors }));
      setAlert({ message: general || err?.message || 'Could not save the request' });
      setSaving(false);
    }
  }

  const full = 'md:col-span-2';

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4" data-testid="request-form">
      {alert && (
        <Alert tone="error" onDismiss={() => setAlert(null)}>
          {alert.message}
        </Alert>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <FormField label="Requester name" htmlFor={FIELD_IDS.requesterName} required error={errors.requesterName}>
          {(p) => (
            <input
              {...p}
              type="text"
              className="input input-bordered w-full"
              value={values.requesterName}
              onChange={on('requesterName')}
              placeholder="Your name"
              maxLength={80}
            />
          )}
        </FormField>

        <FormField
          label="Requester email"
          htmlFor={FIELD_IDS.requesterEmail}
          hint="Read-only — taken from your account"
          error={errors.requesterEmail}
        >
          {(p) => (
            <input
              {...p}
              type="email"
              className="input input-bordered w-full"
              value={values.requesterEmail}
              disabled
              readOnly
            />
          )}
        </FormField>

        <FormField label="Recipient name" htmlFor={FIELD_IDS.recipientName} required error={errors.recipientName}>
          {(p) => (
            <input
              {...p}
              type="text"
              className="input input-bordered w-full"
              value={values.recipientName}
              onChange={on('recipientName')}
              placeholder="Person who needs blood"
              maxLength={80}
            />
          )}
        </FormField>

        <FormField label="Blood group" htmlFor={FIELD_IDS.bloodGroup} required error={errors.bloodGroup}>
          {(p) => (
            <select {...p} className="select select-bordered w-full" value={values.bloodGroup} onChange={on('bloodGroup')}>
              <option value="">Select blood group</option>
              {BLOOD_GROUPS.map((group) => (
                <option key={group} value={group}>
                  {group}
                </option>
              ))}
            </select>
          )}
        </FormField>

        <FormField
          label="Recipient district"
          htmlFor={FIELD_IDS.recipientDistrict}
          required
          error={errors.recipientDistrict}
        >
          {(p) => (
            <input
              {...p}
              type="text"
              className="input input-bordered w-full"
              value={values.recipientDistrict}
              onChange={on('recipientDistrict')}
              placeholder="e.g. Dhaka"
              maxLength={80}
            />
          )}
        </FormField>

        <FormField
          label="Recipient upazila"
          htmlFor={FIELD_IDS.recipientUpazila}
          required
          error={errors.recipientUpazila}
        >
          {(p) => (
            <input
              {...p}
              type="text"
              className="input input-bordered w-full"
              value={values.recipientUpazila}
              onChange={on('recipientUpazila')}
              placeholder="e.g. Mirpur"
              maxLength={80}
            />
          )}
        </FormField>

        <FormField label="Hospital name" htmlFor={FIELD_IDS.hospitalName} required error={errors.hospitalName}>
          {(p) => (
            <input
              {...p}
              type="text"
              className="input input-bordered w-full"
              value={values.hospitalName}
              onChange={on('hospitalName')}
              placeholder="Hospital name"
              maxLength={120}
            />
          )}
        </FormField>

        <FormField label="Donation date" htmlFor={FIELD_IDS.donationDate} required error={errors.donationDate}>
          {(p) => (
            <input
              {...p}
              type="date"
              className="input input-bordered w-full"
              value={values.donationDate}
              onChange={on('donationDate')}
            />
          )}
        </FormField>

        <FormField
          label="Full address"
          htmlFor={FIELD_IDS.fullAddress}
          required
          error={errors.fullAddress}
          className={full}
        >
          {(p) => (
            <textarea
              {...p}
              className="textarea textarea-bordered w-full"
              rows={2}
              value={values.fullAddress}
              onChange={on('fullAddress')}
              placeholder="House, road, area, district"
              maxLength={200}
            />
          )}
        </FormField>

        <FormField label="Donation time" htmlFor={FIELD_IDS.donationTime} required error={errors.donationTime}>
          {(p) => (
            <input
              {...p}
              type="time"
              className="input input-bordered w-full"
              value={values.donationTime}
              onChange={on('donationTime')}
            />
          )}
        </FormField>

        <FormField
          label="Request message"
          htmlFor={FIELD_IDS.requestMessage}
          hint="Optional — up to 500 characters"
          error={errors.requestMessage}
          className={full}
        >
          {(p) => (
            <textarea
              {...p}
              className="textarea textarea-bordered w-full"
              rows={3}
              value={values.requestMessage}
              onChange={on('requestMessage')}
              placeholder="Why is this donation needed?"
              maxLength={500}
            />
          )}
        </FormField>
      </div>

      {mode === 'create' && (
        <p className="text-xs text-base-content/70" data-testid="create-status-hint">
          New requests start as <span className="badge badge-warning badge-sm">Pending</span> until a donor accepts
          them.
        </p>
      )}

      <div className="flex flex-wrap gap-3 justify-end">
        {onCancel && (
          <Button variant="ghost" onClick={onCancel} disabled={saving}>
            Cancel
          </Button>
        )}
        <Button type="submit" loading={saving} data-testid="request-submit">
          {mode === 'edit' ? 'Save changes' : 'Create request'}
        </Button>
      </div>
    </form>
  );
}
