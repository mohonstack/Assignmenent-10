/**
 * Chatbot controller — thin HTTP layer over chatbot.service.
 * Public endpoint for the website's floating assistant; the response always
 * carries the reply plus its `mode` so the client can label AI vs the
 * clearly-identified educational fallback.
 */
const asyncHandler = require('../../utils/asyncHandler');
const { sendSuccess } = require('../../utils/response');
const service = require('./chatbot.service');

/** POST /api/v1/chatbot/chat — { messages } → { reply, mode }. */
const chat = asyncHandler(async (req, res) => {
  const { reply, mode } = await service.chat(req.body.messages);
  return sendSuccess(res, { reply, mode }, {
    message: mode === 'ai' ? 'Reply generated' : 'Educational fallback reply generated',
  });
});

module.exports = { chat };
