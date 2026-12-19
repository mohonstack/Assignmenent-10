/**
 * Chatbot module routes — AI-powered blood-donation assistant (plan §7.8).
 * Mounted in app.js at /api/v1/chatbot.
 *
 * Access: PUBLIC (visitors ask questions before they ever sign up).
 *
 * Security model (requirements: secure server-side API, rate limiting,
 * input validation, keys never in the frontend):
 *   - per-IP rate limit runs FIRST (20 requests/minute — people type far
 *     slower; blocks scripted abuse before any work happens),
 *   - then schema validation (array envelope) + per-message normalisation
 *     in chatbot.validation.js (roles, sizes, no client `system` role),
 *   - the provider key stays in env and is only ever sent to the provider,
 *     never into a response.
 */
const router = require('express').Router();

const env = require('../../config/env');
const createRateLimit = require('../../middleware/rateLimit.middleware');
const validate = require('../../middleware/validate.middleware');
const controller = require('./chatbot.controller');
const { chatSchema } = require('./chatbot.validation');

const chatLimit = createRateLimit({
  windowMs: 60_000,
  max: Number(env.CHAT_RATE_MAX) || 20,
  message: 'Too many messages — please pause for a moment before sending more.',
});

router.post('/chat', chatLimit, validate(chatSchema), controller.chat);

module.exports = router;
