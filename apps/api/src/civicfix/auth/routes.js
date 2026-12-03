import { z } from 'zod';
import { hashPassword, verifyPassword } from '../../auth.js';
import { parseOr400, throttled, asyncRoute, ApiError } from '../errors.js';
import { LIMITS } from '../constants.js';
import { issueSession, clearSessionCookie, csrfFor, revokeSession } from './tokens.js';
import { createRateLimiter } from './rate-limit.js';

// Helper: build SessionResponse
export function sessionResponse(user, csrfToken, expiresAt) {
  const response = {
    user: user ? {
      id: String(user._id),
      email: user.email,
      displayName: user.displayName,
      role: user.role,
      phone: user.phone,
      emailVerified: Boolean(user.emailVerifiedAt)
    } : null
  };
  if (csrfToken !== undefined) response.csrfToken = csrfToken;
  if (expiresAt !== undefined) response.expiresAt = expiresAt;
  return response;
}


export async function register(api, ctx) {
  const { config, models, now } = ctx;

  // Shared Mongo counters survive serverless cold starts; scopes cannot collide.
  const registerLimiter = createRateLimiter({ model: models.RateLimit, secret: config.jwt.secret, scope: 'register-ip', limit: config.rateLimits.registerPerHour, windowMs: 3600 * 1000 });
  const loginIpLimiter = createRateLimiter({ model: models.RateLimit, secret: config.jwt.secret, scope: 'login-ip', limit: config.rateLimits.loginFailures, windowMs: 15 * 60 * 1000 });
  const loginEmailLimiter = createRateLimiter({ model: models.RateLimit, secret: config.jwt.secret, scope: 'login-email', limit: config.rateLimits.loginFailures, windowMs: 15 * 60 * 1000 });
  // Real scrypt hash so unknown-email logins cost the same as wrong-password logins.
  const dummyHash = await hashPassword(`dummy-${Math.random()}`);

  // Registration schema: strict, no extra keys
  const registerSchema = z.object({
    displayName: z.string().trim()
      .min(LIMITS.displayNameMin, 'Display name is too short.')
      .max(LIMITS.displayNameMax),
    email: z.string().trim()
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
    email: z.string().trim()
      .max(LIMITS.emailMax)
      .email()
      .transform(e => e.toLowerCase().trim()),
    password: z.string().min(1).max(LIMITS.passwordMax)
  });

  // POST /auth/register
  api.post('/auth/register', asyncRoute(async (req, res) => {
    const clientIp = getClientIp(req, config);

    const nowMs = now().getTime();
    if (!await registerLimiter.consume(clientIp, nowMs)) {
      res.setHeader('Retry-After', registerLimiter.retryAfter(nowMs));
      throw throttled('Too many registration attempts. Try again later.');
    }

    const payload = parseOr400(registerSchema, req.body);

    // Check for duplicate email (case-insensitive)
    const existing = await models.User.findOne({ email: payload.email });
    if (existing) {
      throw new ApiError(409, 'EMAIL_TAKEN', 'This email is already registered.', { email: 'TAKEN' });
    }

    // Hash password and create user
    const passwordHash = await hashPassword(payload.password);
    let user;
    try {
      user = await models.User.create({
        email: payload.email,
        displayName: payload.displayName,
        phone: payload.phone || null,
        passwordHash,
        role: 'resident',
        active: true
      });
    } catch (error) {
      if (error?.code === 11000) throw new ApiError(409, 'EMAIL_TAKEN', 'This email is already registered.', { email: 'TAKEN' });
      throw error;
    }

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
    if (await loginIpLimiter.blocked(clientIp, nowMs) || await loginEmailLimiter.blocked(payload.email, nowMs)) {
      res.setHeader('Retry-After', loginIpLimiter.retryAfter(nowMs));
      throw throttled('Too many login attempts. Try again later.');
    }

    const user = await models.User.findOne({ email: payload.email });
    const passwordToVerify = user ? user.passwordHash : dummyHash;

    // Verify password (timing-safe comparison)
    const passwordValid = await verifyPassword(payload.password, passwordToVerify);

    // Check conditions: user must exist and be active
    if (!user || !passwordValid || !user.active) {
      await Promise.all([loginIpLimiter.consume(clientIp, nowMs), loginEmailLimiter.consume(payload.email, nowMs)]);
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
