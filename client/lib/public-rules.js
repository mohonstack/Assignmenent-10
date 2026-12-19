/**
 * Pure rules for the public website — donor-search validation, contact-form
 * validation and the date/time formatting used by the open-request cards.
 * No React, no fetch → unit-tested in tests/public-rules.test.mjs.
 */

/** Email shape (same spirit as the server's validator). */
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * Donor search form rules.
 *   - blood group is required (the page's whole purpose)
 *   - upazila requires a district (the dropdown is district-dependent)
 * @param {{bloodGroup?: string, district?: string, upazila?: string}} form
 * @returns {Record<string, string>} field → error (empty object = valid)
 */
export function validateDonorSearch(form = {}) {
  const errors = {};
  const bloodGroup = (form.bloodGroup || '').trim();
  const district = (form.district || '').trim();
  const upazila = (form.upazila || '').trim();

  if (!bloodGroup) errors.bloodGroup = 'Choose a blood group to search for';
  if (upazila && !district) {
    errors.upazila = 'Choose a district before picking an upazila';
  }
  return errors;
}

/**
 * Contact form rules (client-side only — the contact inbox lands in a
 * later stage; the form validates and confirms locally today).
 * @param {{name?: string, email?: string, message?: string}} form
 * @returns {Record<string, string>} field → error (empty object = valid)
 */
export function validateContactForm(form = {}) {
  const errors = {};
  const name = (form.name || '').trim();
  const email = (form.email || '').trim();
  const message = (form.message || '').trim();

  if (name.length < 2) errors.name = 'Please enter your name (at least 2 characters)';
  if (!EMAIL_PATTERN.test(email)) errors.email = 'Enter a valid email address';
  if (message.length < 10) errors.message = 'Tell us a little more (at least 10 characters)';
  return errors;
}

/**
 * '2027-06-01' → '1 Jun 2027'. Parsed from the parts (never via Date
 * parsing) so a date-only string can never shift a day across timezones.
 * @param {string} iso
 * @returns {string} '' when the value is not a real calendar date
 */
export function formatDonationDate(iso) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(typeof iso === 'string' ? iso.trim() : '');
  if (!match) return '';
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return '';
  return `${day} ${MONTHS[month - 1]} ${year}`;
}

/**
 * '09:00' → '9:00 AM', '13:05' → '1:05 PM'.
 * @param {string} value
 * @returns {string} '' when the value is not a 24-hour time
 */
export function formatDonationTime(value) {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(typeof value === 'string' ? value.trim() : '');
  if (!match) return '';
  const hours = Number(match[1]);
  const minutes = match[2];
  const suffix = hours >= 12 ? 'PM' : 'AM';
  const hours12 = hours % 12 === 0 ? 12 : hours % 12;
  return `${hours12}:${minutes} ${suffix}`;
}
