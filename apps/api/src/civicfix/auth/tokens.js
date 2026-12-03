import jwt from 'jsonwebtoken';
import { createHmac, randomUUID } from 'node:crypto';

/**
 * Issue a session JWT and create a Session record. Set the HttpOnly cookie.
 * @param {object} ctx - {config, models, now}
 * @param {object} user - User record with id, email, displayName, role, phone
 * @param {object} res - Express response (for setting cookie)
 * @returns {Promise<{csrfToken: string, expiresAt: string}>}
 */
export async function issueSession(ctx, user, res) {
  const { config, models, now } = ctx;
  const jti = generateJti();
  const expiresAt = new Date(now().getTime() + config.sessionTtlMs);

  // Store session in DB
  const session = await models.Session.create({
    jti,
    userId: user._id,
    expiresAt
  });

  // Sign JWT with HS256
  const claims = {
    sub: String(user._id),
    role: user.role,
    sv: user.authVersion || 0,
    jti
  };
  const token = jwt.sign(claims, config.jwt.secret, {
    algorithm: 'HS256',
    issuer: config.jwt.issuer,
    audience: config.jwt.audience,
    expiresIn: Math.floor(config.sessionTtlMs / 1000)
  });

  // Set HttpOnly cookie
  res.cookie(config.cookie.name, token, {
    httpOnly: true,
    path: '/',
    sameSite: config.cookie.sameSite,
    secure: config.cookie.secure,
    maxAge: config.sessionTtlMs
  });

  const csrf = csrfFor(ctx, jti);
  return { csrfToken: csrf, expiresAt: expiresAt.toISOString() };
}

/**
 * Generate a stable CSRF token: HMAC-SHA256(secret, `csrf:${jti}`) base64url.
 */
export function csrfFor(ctx, jti) {
  const hmac = createHmac('sha256', ctx.config.jwt.secret);
  hmac.update(`csrf:${jti}`);
  return hmac.digest('base64url');
}

/**
 * Verify a JWT token and return claims if valid, null otherwise.
 * Never throws; treats malformed/expired tokens as null.
 */
export function verifyToken(ctx, token) {
  try {
    const decoded = jwt.verify(token, ctx.config.jwt.secret, {
      algorithms: ['HS256'],
      issuer: ctx.config.jwt.issuer,
      audience: ctx.config.jwt.audience
    });
    return decoded;
  } catch {
    return null;
  }
}

/**
 * Revoke a session by marking it revoked.
 */
export async function revokeSession(ctx, jti) {
  const { models, now } = ctx;
  await models.Session.updateOne({ jti }, { revokedAt: now() });
}

/**
 * Clear the session cookie.
 */
export function clearSessionCookie(ctx, res) {
  res.clearCookie(ctx.config.cookie.name, {
    httpOnly: true,
    path: '/',
    sameSite: ctx.config.cookie.sameSite,
    secure: ctx.config.cookie.secure
  });
}

/**
 * Generate a random JWT ID (jti).
 */
function generateJti() {
  return randomUUID();
}
