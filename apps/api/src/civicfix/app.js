// CivicFix Express app factory. Independent of the legacy RoadSense server.js.
// Usable by a long-running Node host (index.js) or a serverless adapter (export createApp).
import { randomUUID } from 'node:crypto';
import cors from 'cors';
import express from 'express';
import { ApiError, errorHandler } from './errors.js';
import { connectModels } from './models.js';
import { createMailer } from './auth/mail.js';

/**
 * @param {object} config  from loadConfig()
 * @param {object} [deps]  { models, media, now } overrides for tests
 */
export async function createApp(config, deps = {}) {
  const models = deps.models || await connectModels(config.mongoUri);
  const { createMediaStore } = await import('./media/index.js');
  const media = deps.media || createMediaStore(config);
  const now = deps.now || (() => new Date());
  const ctx = { config, models, media, now, mail: deps.mail || createMailer(config.mail), recoveryWait: deps.recoveryWait };

  const app = express();
  app.disable('x-powered-by');
  if (config.trustProxy) app.set('trust proxy', config.trustProxy);
  app.use(cors({ origin: (origin, cb) => cb(null, !origin || config.allowedOrigins.includes(origin)), credentials: true }));
  app.use((req, res, next) => {
    req.requestId = randomUUID();
    res.setHeader('X-Request-ID', req.requestId);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'same-origin');
    next();
  });
  app.use(express.json({ limit: '100kb' }));

  const api = express.Router();
  // Default: API responses are not cacheable. Individual public routes may relax this explicitly.
  api.use((req, res, next) => { res.setHeader('Cache-Control', 'no-store'); next(); });

  const { authenticate } = await import('./auth/middleware.js');
  api.use(authenticate(ctx));

  api.get('/health', async (req, res) => {
    const dbOk = models.connection.readyState === 1;
    let storageOk = false;
    try { storageOk = await media.health(); } catch { storageOk = false; }
    res.status(dbOk && storageOk ? 200 : 503).json({ ok: dbOk && storageOk, db: dbOk ? 'ok' : 'down', storage: storageOk ? 'ok' : 'down', mediaProvider: media.provider });
  });

  // Feature routers. Each module exports `register(api, ctx)`. Order matters:
  // engagement (GET /me/reports/nearby) must precede reports/me-routes (GET /me/reports/:id).
  const modules = await Promise.all([
    import('./auth/routes.js'),
    import('./auth/account-routes.js'),
    import('./engagement/routes.js'),
    import('./reports/me-routes.js'),
    import('./officer/routes.js'),
    import('./public/routes.js'),
    import('./insights/routes.js'),
    import('./notifications/routes.js')
  ]);
  for (const mod of modules) {
    await mod.register(api, ctx);
  }

  // Retired RoadSense routes and unknown API paths: controlled JSON 404 (never index.html).
  api.use((req, res, next) => next(new ApiError(404, 'NOT_FOUND', 'Not found.')));
  app.use('/api', api);
  app.use('/api', errorHandler());
  app.use(errorHandler());
  app.locals.ctx = ctx;
  return app;
}
