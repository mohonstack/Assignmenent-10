/**
 * Chatbot validation — request envelope + per-message normalisation.
 *
 * The flat schema validator covers the array shape; the per-item rules live
 * here so a hostile client can never:
 *   - smuggle a `system` role (the system prompt is built server-side only),
 *   - push oversized payloads (20 messages × 2000 chars hard cap),
 *   - send non-string/empty content or unknown roles.
 */
const ApiError = require('../../utils/ApiError');

/** Hard caps — mirrored in the client's message slicing. */
const MAX_MESSAGES = 20;
const MAX_CONTENT_LENGTH = 2000;
/** Roles a client may send. `system` is deliberately absent. */
const MESSAGE_ROLES = ['user', 'assistant'];

/** POST /api/v1/chatbot/chat body schema. */
const chatSchema = {
  messages: { required: true, type: 'array', minItems: 1, maxItems: MAX_MESSAGES },
};

/**
 * Validate + trim the client's message history.
 * @param {Array<{role?: string, content?: string}>} raw
 * @returns {Array<{role: 'user'|'assistant', content: string}>}
 * @throws {ApiError} 400 with field-level errors when anything is off
 */
function normalizeMessages(raw) {
  const errors = [];

  raw.forEach((item, i) => {
    const field = `messages[${i}]`;
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      errors.push({ field, message: 'must be an object with role and content' });
      return;
    }
    if (!MESSAGE_ROLES.includes(item.role)) {
      errors.push({ field: `${field}.role`, message: "must be 'user' or 'assistant'" });
    }
    if (typeof item.content !== 'string') {
      errors.push({ field: `${field}.content`, message: 'must be a string' });
    } else if (item.content.trim() === '') {
      errors.push({ field: `${field}.content`, message: 'cannot be empty' });
    } else if (item.content.length > MAX_CONTENT_LENGTH) {
      errors.push({
        field: `${field}.content`,
        message: `must be at most ${MAX_CONTENT_LENGTH} characters`,
      });
    }
  });

  if (errors.length > 0) throw new ApiError(400, 'Validation failed', errors);

  return raw.map((item) => ({ role: item.role, content: item.content.trim() }));
}

module.exports = { MAX_MESSAGES, MAX_CONTENT_LENGTH, MESSAGE_ROLES, chatSchema, normalizeMessages };
