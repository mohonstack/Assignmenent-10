/**
 * Chatbot service — orchestrates provider call + educational fallback.
 *
 * Flow (requirement: never fail when the AI provider is unavailable):
 *   1. normalise/validate the client's history (system role is rejected —
 *      the system prompt is built server-side and cannot be overridden).
 *   2. if AI_API_KEY is configured, call the provider with a timeout;
 *      on ANY provider problem log a warning and fall through.
 *   3. answer from the deterministic rule-based fallback and label the
 *      result `mode: 'fallback'` so the UI identifies it honestly.
 */
const env = require('../../config/env');
const logger = require('../../utils/logger');
const { SYSTEM_PROMPT, askAi, fallbackReply } = require('./ai.lib');
const { normalizeMessages } = require('./chatbot.validation');

/** How much conversation history is sent to the provider (newest last). */
const HISTORY_LIMIT = 12;

/**
 * Answer one chat request.
 * @param {Array<{role: string, content: string}>} rawMessages client history
 * @returns {Promise<{reply: string, mode: 'ai'|'fallback'}>}
 */
async function chat(rawMessages) {
  const messages = normalizeMessages(rawMessages);
  const history = messages.slice(-HISTORY_LIMIT);
  const lastUser = [...history].reverse().find((m) => m.role === 'user')?.content || '';

  if (env.AI_API_KEY) {
    try {
      const reply = await askAi(history);
      return { reply, mode: 'ai' };
    } catch (err) {
      // Unavailable/broken provider → graceful degradation, never a 500.
      logger.warn('chatbot: AI provider unavailable, using educational fallback', {
        reason: err?.message,
      });
    }
  }

  return { reply: fallbackReply(lastUser), mode: 'fallback' };
}

module.exports = { SYSTEM_PROMPT, HISTORY_LIMIT, chat };
