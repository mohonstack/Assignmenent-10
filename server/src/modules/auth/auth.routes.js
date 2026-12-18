/**
 * Auth routes — registration, login, logout and the current profile.
 *
 * Better Auth's own endpoints (sign-up/sign-in/sign-out/get-session/token/jwks)
 * are mounted separately at /api/auth — see app.js. These routes wrap them so
 * the API can upload the avatar through ImageBB and return a single JSON body.
 */
const router = require('express').Router();

const validate = require('../../middleware/validate.middleware');
const requireAuth = require('../../middleware/auth.middleware');
const controller = require('./auth.controller');
const { registerSchema, loginSchema } = require('./auth.validation');

router.post('/register', validate(registerSchema), controller.register);
router.post('/login', validate(loginSchema), controller.login);
router.post('/logout', controller.logout);
router.get('/me', requireAuth, controller.me);

module.exports = router;
