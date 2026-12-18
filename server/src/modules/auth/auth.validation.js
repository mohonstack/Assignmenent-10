/**
 * Request validation schemas for the auth module.
 * Consumed by middleware/validate.middleware.js.
 */
const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

// ~1.1 MB image once base64-encoded; the JSON body limit for /api/v1/auth
// is sized to match (see app.js).
const MAX_AVATAR_CHARS = 1500000;

const registerSchema = {
  name: { required: true, type: 'string', minLength: 2, maxLength: 80 },
  email: { required: true, type: 'email', maxLength: 254 },
  password: { required: true, type: 'string', minLength: 8, maxLength: 128 },
  bloodGroup: { type: 'string', enum: BLOOD_GROUPS },
  district: { type: 'string', maxLength: 80 },
  upazila: { type: 'string', maxLength: 80 },
  phone: { type: 'string', maxLength: 20 },
  address: { type: 'string', maxLength: 250 },
  avatar: { type: 'string', maxLength: MAX_AVATAR_CHARS },
};

const loginSchema = {
  email: { required: true, type: 'email', maxLength: 254 },
  password: { required: true, type: 'string', minLength: 1, maxLength: 128 },
};

module.exports = { registerSchema, loginSchema, BLOOD_GROUPS, MAX_AVATAR_CHARS };
