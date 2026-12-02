import { z } from 'zod';
import { hashPassword, verifyPassword } from '../../auth.js';
import { badRequest, parseOr400, throttled, unauthenticated, asyncRoute, ApiError } from '../errors.js';
import { LIMITS } from '../constants.js';
import { issueSession, clearSessionCookie, csrfFor, revokeSession } from './tokens.js';
import { createRateLimiter } from './rate-limit.js';

export async function register(api, ctx) {
  const { config, models, now } = ctx;

  // Rate limiters are isolated per app instance. Limits come from config (same code path in every env).
  const registerLimiter = createRateLimiter({ limit: config.rateLimits.registerPerHour, windowMs: 3600 * 1000 });
  const loginIpLimiter = createRateLimiter({ limit: config.rateLimits.loginFailures, windowMs: 15 * 60 * 1000 });
  const loginEmailLimiter = createRateLimiter({ limit: config.rateLimits.loginFailures, windowMs: 15 * 60 * 1000 });
  // Real scrypt hash so unknown-email logins cost the same as wrong-password logins.
  const dummyHash = await hashPassword(`dummy-${Math.random()}`);

  // Registration schema: strict, no extra keys
  const registerSchema = z.object({
    displayName: z.string()
      .min(LIMITS.displayNameMin, 'Display name is too short.')
      .max(LIMITS.displayNameMax)
      .trim(),
    email: z.string()
      .max(LIMITS.emailMax)
      .email('Invalid email.')
      .transform(e => e.toLowerCase().trim()),
    password: z.string()
      .min(LIMITS.passwordMin, 'Password is too short.')
      .max(LIMITS.passwordMax),
    phone: z.string()
      .max(LIMITS.phoneMax)
      .regex(/^[\d\s+\-()]*$/, 'Phone must contain only digits, spaces, +, -, or ().')
      .optional()
      .nullable()
  }).strict();

  // Login schema
  const loginSchema = z.object({
    email: z.string()
      .max(LIMITS.emailMax)
      .email()
      .transform(e => e.toLowerCase().trim()),
    password: z.string().min(1)
  });

  // Helper: build SessionResponse
  function sessionResponse(user, csrfToken, expiresAt) {
    const response = {
      user: user ? {
        id: String(user._id),
        email: user.email,
        displayName: user.displayName,
        role: user.role,
        phone: user.phone
      } : null
    };
    if (csrfToken !== undefined) response.csrfToken = csrfToken;
    if (expiresAt !== undefined) response.expiresAt = expiresAt;
    return response;
  }

  // POST /auth/register
  api.post('/auth/register', asyncRoute(async (req, res) => {
    const clientIp = getClientIp(req, config);

    const nowMs = now().getTime();
    if (registerLimiter.blocked(clientIp, nowMs)) {
      throw throttled('Too many registration attempts. Try again later.');
    }
    registerLimiter.hit(clientIp, nowMs);

    // Parse and validate, with strict mode to reject extra keys
    let payload;
    try {
      payload = registerSchema.parse(req.body);
    } catch (err) {
      // Map zod errors to field codes, handling extra keys
      const fields = {};
      for (const issue of err.issues) {
        const key = issue.path.join('.') || '_';
        if (issue.code === 'unrecognized_keys') {
          // Extra keys like 'role' become 'NOT_ALLOWED'
          for (const extraKey of issue.keys) {
            fields[extraKey] = 'NOT_ALLOWED';
          }
        } else if (issue.code === 'too_small') {
          fields[key] = issue.type === 'string' && issue.minimum > 1 ? 'TOO_SHORT' : 'REQUIRED';
        } else if (issue.code === 'too_big') {
          fields[key] = 'TOO_LONG';
        } else if (issue.code === 'invalid_type') {
          fields[key] = issue.received === 'undefined' ? 'REQUIRED' : 'INVALID';
        } else if (issue.code === 'invalid_string') {
          fields[key] = issue.validation === 'email' ? 'INVALID_EMAIL' : 'INVALID';
        } else {
          fields[key] = 'INVALID';
        }
      }
      throw badRequest('Check the highlighted fields.', fields);
    }

    // Check for duplicate email (case-insensitive)
    const existing = await models.User.findOne({ email: payload.email });
    if (existing) {
      throw new ApiError(409, 'EMAIL_TAKEN', 'This email is already registered.', { email: 'TAKEN' });
    }

    // Hash password and create user
    const passwordHash = await hashPassword(payload.password);
    const user = await models.User.create({
      email: payload.email,
      displayName: payload.displayName,
      phone: payload.phone || null,
      passwordHash,
      role: 'resident',
      active: true
    });

    // Issue session and return 201
    const { csrfToken, expiresAt } = await issueSession(ctx, user, res);
    res.status(201).json(sessionResponse(user, csrfToken, expiresAt));
  }));

  // POST /auth/login
  api.post('/auth/login', asyncRoute(async (req, res) => {
    const clientIp = getClientIp(req, config);

    // Parse and validate
    const payload = parseOr400(loginSchema, req.body);

    // Throttle FAILED attempts: N per 15 min per IP and per email.
    const nowMs = now().getTime();
    if (loginIpLimiter.blocked(clientIp, nowMs) || loginEmailLimiter.blocked(payload.email, nowMs)) {
      throw throttled('Too many login attempts. Try again later.');
    }

    const user = await models.User.findOne({ email: payload.email });
    const passwordToVerify = user ? user.passwordHash : dummyHash;

    // Verify password (timing-safe comparison)
    const passwordValid = await verifyPassword(payload.password, passwordToVerify);

    // Check conditions: user must exist and be active
    if (!user || !passwordValid || !user.active) {
      loginIpLimiter.hit(clientIp, nowMs);
      loginEmailLimiter.hit(payload.email, nowMs);
      throw new ApiError(401, 'INVALID_CREDENTIALS', 'Invalid email or password.');
    }

    // Issue session and return 200
    const { csrfToken, expiresAt } = await issueSession(ctx, user, res);
    res.status(200).json(sessionResponse(user, csrfToken, expiresAt));
  }));

  // GET /auth/session
  api.get('/auth/session', asyncRoute(async (req, res) => {
    if (!req.auth) {
      return res.status(200).json({ user: null, csrfToken: null });
    }

    // Refresh user data from DB
    const user = await models.User.findById(req.auth.user.id);
    if (!user) {
      clearSessionCookie(ctx, res);
      return res.status(200).json({ user: null, csrfToken: null });
    }

    // Get expiry from session
    const session = await models.Session.findOne({ jti: req.auth.jti });
    const expiresAt = session?.expiresAt?.toISOString() || null;

    // Return the CSRF token so a reloaded client can keep making authenticated mutations.
    res.status(200).json(sessionResponse(user, csrfFor(ctx, req.auth.jti), expiresAt));
  }));

  // POST /auth/logout
  api.post('/auth/logout', asyncRoute(async (req, res) => {
    if (req.auth) {
      await revokeSession(ctx, req.auth.jti);
    }
    clearSessionCookie(ctx, res);
    res.status(204).send();
  }));
}

/**
 * Get client IP, respecting trust proxy config.
 */
function getClientIp(req, config) {
  if (config.trustProxy > 0 && req.ip) return req.ip;
  return req.socket.remoteAddress || 'unknown';
}
