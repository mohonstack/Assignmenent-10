/**
 * Request validation middleware.
 *
 * Usage:
 *   router.post('/', validate({ name: { required: true, type: 'string' } }), controller)
 *   router.get('/', validate({ page: { type: 'number', min: 1 } }, 'query'), controller)
 *
 * On failure it forwards a 400 ApiError to the centralized error handler.
 */
const ApiError = require('../utils/ApiError');
const { validateFields } = require('../utils/validator');

/**
 * @param {Record<string, object>} schema
 * @param {'body'|'query'|'params'} [source] where to read the data from
 * @returns {import('express').RequestHandler}
 */
function validate(schema, source = 'body') {
  return (req, res, next) => {
    const errors = validateFields(req[source], schema);
    if (errors.length > 0) {
      return next(new ApiError(400, 'Validation failed', errors));
    }
    return next();
  };
}

module.exports = validate;
