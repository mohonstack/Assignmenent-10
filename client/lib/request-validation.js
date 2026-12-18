/**
 * Client-side validation for donation request forms — a pure mirror of the
 * server rules (server/src/modules/donations/donations.validation.js +
 * donations.service.js). The server is always the authority; this module
 * only gives instant feedback before a request is sent.
 *
 * Every function is pure (no React, no I/O) so it is unit-testable with
 * plain Node — tests/request-rules.test.mjs.
 */
import { BLOOD_GROUPS } from './constants.js';

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Field order used for server-error mapping and form layout. */
export const REQUEST_FIELDS = [
  'requesterName',
  'requesterEmail',
  'recipientName',
  'recipientDistrict',
  'recipientUpazila',
  'hospitalName',
  'fullAddress',
  'bloodGroup',
  'donationDate',
  'donationTime',
  'requestMessage',
];

/** Empty form values for the create page. */
export const REQUEST_DEFAULTS = Object.fromEntries(REQUEST_FIELDS.map((f) => [f, '']));

/** Length limits — must match the server schemas. */
const LIMITS = {
  requesterName: [2, 80],
  recipientName: [2, 80],
  recipientDistrict: [2, 80],
  recipientUpazila: [2, 80],
  hospitalName: [2, 120],
  fullAddress: [5, 200],
  requestMessage: [0, 500],
};

function checkText(values, field, errors) {
  const raw = values[field] ?? '';
  const value = typeof raw === 'string' ? raw.trim() : '';
  const [min, max] = LIMITS[field] || [0, Infinity];
  const optional = min === 0;

  if (!value) {
    if (!optional) errors[field] = `${labelFor(field)} is required`;
    return;
  }
  if (value.length < min) {
    errors[field] = `${labelFor(field)} must be at least ${min} characters`;
  } else if (value.length > max) {
    errors[field] = `${labelFor(field)} may be at most ${max} characters`;
  }
}

function labelFor(field) {
  const labels = {
    requesterName: 'Requester name',
    recipientName: 'Recipient name',
    recipientDistrict: 'Recipient district',
    recipientUpazila: 'Recipient upazila',
    hospitalName: 'Hospital name',
    fullAddress: 'Full address',
    requestMessage: 'Request message',
    bloodGroup: 'Blood group',
    donationDate: 'Donation date',
    donationTime: 'Donation time',
    requesterEmail: 'Requester email',
  };
  return labels[field] || field;
}

/** 2026-02-30 passes the regex but V8 rolls it over — check the parts too. */
function isRealDate(value) {
  if (!DATE_PATTERN.test(value) || Number.isNaN(Date.parse(value))) return false;
  const [y, m, d] = value.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/**
 * Validate a donation request form payload.
 * @param {object} values form state (string values)
 * @returns {Record<string,string>} field → message (empty object when valid)
 */
export function validateRequestForm(values = {}) {
  const errors = {};

  checkText(values, 'requesterName', errors);
  checkText(values, 'recipientName', errors);
  checkText(values, 'recipientDistrict', errors);
  checkText(values, 'recipientUpazila', errors);
  checkText(values, 'hospitalName', errors);
  checkText(values, 'fullAddress', errors);
  checkText(values, 'requestMessage', errors);

  // Email is optional (the server fills it from the account) but must be
  // well-formed when the user typed something.
  const email = (values.requesterEmail || '').trim();
  if (email && !EMAIL_PATTERN.test(email)) {
    errors.requesterEmail = 'Requester email must be a valid email address';
  }

  if (!values.bloodGroup) {
    errors.bloodGroup = 'Blood group is required';
  } else if (!BLOOD_GROUPS.includes(values.bloodGroup)) {
    errors.bloodGroup = 'Blood group must be one of the eight valid groups';
  }

  if (!values.donationDate) {
    errors.donationDate = 'Donation date is required';
  } else if (!isRealDate(values.donationDate)) {
    errors.donationDate = 'Donation date must be a valid calendar date (YYYY-MM-DD)';
  }

  if (!values.donationTime) {
    errors.donationTime = 'Donation time is required';
  } else if (!TIME_PATTERN.test(values.donationTime)) {
    errors.donationTime = 'Donation time must be a valid 24-hour time (HH:MM)';
  }

  return errors;
}

/** @returns {boolean} true when validateRequestForm() found no errors */
export function isRequestFormValid(values) {
  return Object.keys(validateRequestForm(values)).length === 0;
}

/**
 * Map the server's field-level error strings ("bloodGroup must be one of …")
 * back onto form fields; anything else becomes a general message.
 *
 * @param {string[]} serverErrors errors array from an ApiError
 * @returns {{fieldErrors: Record<string,string>, general: string}}
 */
export function splitServerErrors(serverErrors = [], fields = REQUEST_FIELDS) {
  const fieldErrors = {};
  const general = [];

  for (const message of serverErrors) {
    if (typeof message !== 'string') continue;
    const field = fields.find((f) => message.startsWith(f));
    if (field) fieldErrors[field] = message.slice(field.length).trim();
    else general.push(message);
  }

  return { fieldErrors, general: general.join(' · ') };
}
