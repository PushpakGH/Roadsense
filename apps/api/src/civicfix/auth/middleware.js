import { timingSafeEqual } from 'node:crypto';
import { forbidden, unauthenticated } from '../errors.js';
import { clearSessionCookie, csrfFor, verifyToken } from './tokens.js';

/**
 * Global middleware: authenticate the request if a valid session exists.
 * Sets req.auth = { user: {...}, jti } or null.
 * Also enforces Origin and CSRF for unsafe methods when authenticated.
 */
export function authenticate(ctx) {
  return (req, res, next) => {
    run(req, res, next).catch(next);
  };

  async function run(req, res, next) {
    req.auth = null;

    // Extract token from cookie
    const { config, models, now } = ctx;
    const cookies = parseCookies(req.headers.cookie || '');
    const token = cookies[config.cookie.name];

    if (token) {
      // Verify JWT
      const claims = verifyToken(ctx, token);
      if (claims) {
        // Check if session exists, is not revoked, is not expired, and user is active
        const session = typeof claims.jti === 'string' ? await models.Session.findOne({ jti: claims.jti }).lean() : null;
        if (session && !session.revokedAt && session.expiresAt > now() && String(session.userId) === String(claims.sub)) {
          const user = await models.User.findById(session.userId).lean();
          if (user && user.active && Number.isInteger(claims.sv ?? 0) && (claims.sv ?? 0) === (user.authVersion || 0)) {
            // Valid session: load role from DB, not token
            req.auth = {
              user: {
                id: String(user._id),
                email: user.email,
                displayName: user.displayName,
                role: user.role,
                phone: user.phone
              },
              jti: claims.jti
            };
          }
        }
      }
    }

    // Enforce Origin and CSRF for unsafe methods (POST/PUT/PATCH/DELETE)
    const unsafeMethods = ['POST', 'PUT', 'PATCH', 'DELETE'];
    if (unsafeMethods.includes(req.method)) {
      const origin = req.headers.origin || '';
      if (!config.allowedOrigins.includes(origin)) {
        return res.status(403).json({
          error: { code: 'ORIGIN_REJECTED', message: 'Request origin is not allowed.' }
        });
      }

      // If authenticated, enforce CSRF token
      if (req.auth) {
        const xcsrfToken = req.headers['x-csrf-token'] || '';
        const expectedCsrf = csrfFor(ctx, req.auth.jti);
        try {
          if (!timingSafeEqual(Buffer.from(xcsrfToken), Buffer.from(expectedCsrf))) {
            return res.status(403).json({
              error: { code: 'CSRF_FAILED', message: 'CSRF token mismatch.' }
            });
          }
        } catch {
          return res.status(403).json({
            error: { code: 'CSRF_FAILED', message: 'CSRF token mismatch.' }
          });
        }
      }
    }

    next();
  }
}

/**
 * Middleware: require authentication. Throw 401 if no session.
 */
export function requireAuth(req, res, next) {
  if (!req.auth) {
    throw unauthenticated('Sign in required.');
  }
  next();
}

/**
 * Middleware factory: require specific role(s). Throw 401 if signed out, 403 if role not allowed.
 */
export function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.auth) {
      throw unauthenticated('Sign in required.');
    }
    if (!roles.includes(req.auth.user.role)) {
      throw forbidden('You are not allowed to do this.');
    }
    next();
  };
}

/**
 * Parse cookie header into key=value map.
 */
function parseCookies(header) {
  const cookies = {};
  for (const part of header.split(';')) {
    const trimmed = part.trim();
    const index = trimmed.indexOf('=');
    if (index > 0) {
      const key = trimmed.slice(0, index).trim();
      try {
        const value = decodeURIComponent(trimmed.slice(index + 1));
        cookies[key] = value;
      } catch {
        // Invalid encoding; skip
      }
    }
  }
  return cookies;
}
