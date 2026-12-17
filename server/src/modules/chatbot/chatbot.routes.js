/**
 * Chatbot module — SCAFFOLD ONLY (not implemented yet).
 *
 * Planned endpoints (see DEVELOPMENT_PLAN.md §7.8):
 *   POST /api/v1/chatbot/chat   → { messages: [{role, content}] } → { reply }
 *
 * Planned files: chatbot.controller.js, chatbot.service.js,
 *                ai.lib.js (provider + rule-based fallback)
 */
const router = require('express').Router();
const ApiError = require('../../utils/ApiError');

// Express 5 no longer supports '*' paths — router.use() matches everything.
router.use((req, res, next) => {
  next(ApiError.notImplemented('chatbot module: not implemented yet'));
});

module.exports = router;
