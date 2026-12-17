/**
 * Standard success response envelope.
 * Shape matches DEVELOPMENT_PLAN.md §7:
 *   { success: true, message, data, meta? }
 *
 * @param {import('express').Response} res
 * @param {*} data payload
 * @param {{statusCode?:number, message?:string, meta?:object}} [options]
 */
function sendSuccess(res, data, options = {}) {
  const { statusCode = 200, message = 'Success', meta } = options;
  const body = { success: true, message, data };
  if (meta !== undefined) body.meta = meta;
  return res.status(statusCode).json(body);
}

module.exports = { sendSuccess };
