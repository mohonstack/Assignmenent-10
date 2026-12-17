/**
 * Tiny dependency-free request validator.
 *
 * Schema format (per field):
 *   {
 *     email:    { required: true, type: 'email' },
 *     age:      { type: 'number', min: 18, max: 65 },
 *     bloodGroup: { type: 'string', enum: ['A+', 'O-'] },
 *     tags:     { type: 'array', minItems: 1 }
 *   }
 *
 * Supported rules: required, type, enum, min, max, minLength, maxLength,
 * pattern, minItems, maxItems.
 * Supported types: string, number, boolean, email, array, object, date.
 *
 * If schemas grow beyond this, swap in zod — the middleware API stays the same.
 */

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function checkType(value, type) {
  switch (type) {
    case 'number': {
      if (typeof value === 'number') return Number.isFinite(value);
      return typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value));
    }
    case 'boolean':
      return typeof value === 'boolean' || value === 'true' || value === 'false';
    case 'email':
      return typeof value === 'string' && EMAIL_PATTERN.test(value.trim());
    case 'array':
      return Array.isArray(value);
    case 'object':
      return typeof value === 'object' && value !== null && !Array.isArray(value);
    case 'date':
      return !Number.isNaN(Date.parse(value));
    case 'string':
      return typeof value === 'string';
    default:
      return true;
  }
}

function isMissing(value) {
  return (
    value === undefined ||
    value === null ||
    (typeof value === 'string' && value.trim() === '')
  );
}

/**
 * Validate a payload against a schema.
 * @param {object} data request body / query / params
 * @param {Record<string, object>} schema
 * @returns {string[]} list of error messages (empty when valid)
 */
function validateFields(data, schema) {
  const errors = [];

  if (!data || typeof data !== 'object') {
    return ['Payload must be an object'];
  }

  for (const [field, rules = {}] of Object.entries(schema)) {
    const value = data[field];

    if (isMissing(value)) {
      if (rules.required) errors.push(`${field} is required`);
      continue;
    }

    const type = rules.type || 'string';
    if (!checkType(value, type)) {
      errors.push(`${field} must be a valid ${type}`);
      continue;
    }

    if (Array.isArray(value)) {
      if (rules.minItems && value.length < rules.minItems) {
        errors.push(`${field} must contain at least ${rules.minItems} item(s)`);
      }
      if (rules.maxItems && value.length > rules.maxItems) {
        errors.push(`${field} may contain at most ${rules.maxItems} item(s)`);
      }
    }

    if (rules.enum && !rules.enum.includes(value)) {
      errors.push(`${field} must be one of: ${rules.enum.join(', ')}`);
    }

    if (typeof value === 'string') {
      if (rules.minLength && value.length < rules.minLength) {
        errors.push(`${field} must be at least ${rules.minLength} characters`);
      }
      if (rules.maxLength && value.length > rules.maxLength) {
        errors.push(`${field} may be at most ${rules.maxLength} characters`);
      }
      if (rules.pattern && !rules.pattern.test(value)) {
        errors.push(`${field} has an invalid format`);
      }
    }

    if (type === 'number') {
      const numeric = Number(value);
      if (rules.min !== undefined && numeric < rules.min) {
        errors.push(`${field} must be >= ${rules.min}`);
      }
      if (rules.max !== undefined && numeric > rules.max) {
        errors.push(`${field} must be <= ${rules.max}`);
      }
    }
  }

  return errors;
}

module.exports = { validateFields, EMAIL_PATTERN };
