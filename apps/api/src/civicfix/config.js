import { randomBytes } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const here = path.dirname(fileURLToPath(import.meta.url));
const LOOPBACK = ['127.0.0.1', 'localhost', '::1'];
const bool = z.enum(['true', 'false']).transform(v => v === 'true');
const optionalEnv = valueSchema => z.preprocess(value => value === '' ? undefined : value, valueSchema.optional());

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().default('127.0.0.1'),
  PORT: z.coerce.number().int().min(0).max(65535).default(3100),
  CIVICFIX_MONGODB_URI: z.string().default('mongodb://127.0.0.1:27017/civicfix'),
  JWT_SECRET: z.string().min(32).optional(),
  JWT_ISSUER: z.string().default('civicfix-api'),
  JWT_AUDIENCE: z.string().default('civicfix-web'),
  SESSION_TTL_HOURS: z.coerce.number().min(0.01).max(24 * 30).default(12),
  ALLOWED_ORIGINS: z.string().default('http://127.0.0.1:5173,http://localhost:5173'),
  COOKIE_SAMESITE: z.enum(['lax', 'strict', 'none']).default('lax'),
  COOKIE_SECURE: bool.optional(),
  TRUST_PROXY: z.coerce.number().int().min(0).max(5).default(0),
  MEDIA_PROVIDER: z.enum(['local', 'cloudinary']).default('local'),
  CIVICFIX_MEDIA_DIR: z.string().optional(),
  CIVICFIX_MEDIA_PREFIX: z.string().regex(/^[a-z0-9_-]+$/i).default('civicfix'),
  CLOUDINARY_URL: z.string().optional(),
  CLOUDINARY_CLOUD_NAME: z.string().optional(),
  CLOUDINARY_API_KEY: z.string().optional(),
  CLOUDINARY_API_SECRET: z.string().optional(),
  CIVICFIX_DEMO_MODE: bool.default(false),
  CIVICFIX_LOGIN_FAILURE_LIMIT: z.coerce.number().int().min(1).default(8),
  CIVICFIX_REGISTER_LIMIT_PER_HOUR: z.coerce.number().int().min(1).default(10),
  SERVE_WEB_DIST: bool.default(false),
  MAIL_PROVIDER: z.enum(['disabled', 'resend']).default('disabled'),
  RESEND_API_KEY: optionalEnv(z.string().min(10)),
  MAIL_FROM: optionalEnv(z.string().email()),
  APP_PUBLIC_URL: optionalEnv(z.string().url())
});

// Build a validated, frozen config. Throws with a readable message (never echoes secret values).
export function loadConfig(env = process.env) {
  const parsed = schema.safeParse(env);
  if (!parsed.success) {
    const names = parsed.error.issues.map(i => i.path.join('.')).join(', ');
    throw new Error(`Invalid CivicFix configuration: ${names}`);
  }
  const c = parsed.data;
  const production = c.NODE_ENV === 'production';
  const allowedOrigins = c.ALLOWED_ORIGINS.split(',').map(s => s.trim()).filter(Boolean);
  const secureCookie = c.COOKIE_SECURE ?? production;

  if (production) {
    if (!c.JWT_SECRET) throw new Error('JWT_SECRET (>=32 chars) is required in production.');
    if (!env.CIVICFIX_MONGODB_URI) throw new Error('CIVICFIX_MONGODB_URI is required in production.');
    if (!env.ALLOWED_ORIGINS) throw new Error('ALLOWED_ORIGINS is required in production.');
    if (c.MEDIA_PROVIDER !== 'cloudinary') throw new Error('MEDIA_PROVIDER=cloudinary is required in production (no local disk in hosted mode).');
    if (c.CIVICFIX_DEMO_MODE) throw new Error('CIVICFIX_DEMO_MODE must be false in production.');
  }
  if (c.COOKIE_SAMESITE === 'none' && !secureCookie) throw new Error('SameSite=None cookies require COOKIE_SECURE=true.');

  const cloudinary = {
    url: c.CLOUDINARY_URL,
    cloudName: c.CLOUDINARY_CLOUD_NAME,
    apiKey: c.CLOUDINARY_API_KEY,
    apiSecret: c.CLOUDINARY_API_SECRET
  };
  const cloudinaryConfigured = Boolean(cloudinary.url || (cloudinary.cloudName && cloudinary.apiKey && cloudinary.apiSecret));
  if (c.MEDIA_PROVIDER === 'cloudinary' && !cloudinaryConfigured) {
    throw new Error('MEDIA_PROVIDER=cloudinary requires CLOUDINARY_URL or CLOUDINARY_CLOUD_NAME/API_KEY/API_SECRET. Refusing to fall back to local storage silently.');
  }

  if (c.MAIL_PROVIDER === 'resend') {
    if (!c.RESEND_API_KEY || !c.MAIL_FROM || !c.APP_PUBLIC_URL) throw new Error('Email delivery requires RESEND_API_KEY, MAIL_FROM and APP_PUBLIC_URL.');
    const publicUrl = new URL(c.APP_PUBLIC_URL);
    if ((production && publicUrl.protocol !== 'https:') || publicUrl.username || publicUrl.password || publicUrl.search || publicUrl.hash || publicUrl.pathname !== '/' || !allowedOrigins.includes(publicUrl.origin)) throw new Error('APP_PUBLIC_URL must be an allowed app origin (HTTPS in production).');
  }

  // Development without JWT_SECRET gets an ephemeral secret: sessions end on restart. Never used in production.
  const jwtSecret = c.JWT_SECRET || randomBytes(48).toString('base64url');

  return Object.freeze({
    env: c.NODE_ENV,
    production,
    host: c.HOST,
    port: c.PORT,
    loopback: LOOPBACK.includes(c.HOST),
    mongoUri: c.CIVICFIX_MONGODB_URI,
    jwt: Object.freeze({ secret: jwtSecret, issuer: c.JWT_ISSUER, audience: c.JWT_AUDIENCE, ephemeral: !c.JWT_SECRET }),
    sessionTtlMs: Math.round(c.SESSION_TTL_HOURS * 3600 * 1000),
    allowedOrigins: Object.freeze(allowedOrigins),
    cookie: Object.freeze({ sameSite: c.COOKIE_SAMESITE, secure: secureCookie, name: 'civicfix.sid' }),
    trustProxy: production ? Math.max(1, c.TRUST_PROXY) : c.TRUST_PROXY,
    media: Object.freeze({
      provider: c.MEDIA_PROVIDER,
      dir: path.resolve(here, '../../../..', c.CIVICFIX_MEDIA_DIR || 'storage/civicfix-media'),
      prefix: c.CIVICFIX_MEDIA_PREFIX,
      cloudinary: Object.freeze(cloudinary)
    }),
    rateLimits: Object.freeze({ loginFailures: c.CIVICFIX_LOGIN_FAILURE_LIMIT, registerPerHour: c.CIVICFIX_REGISTER_LIMIT_PER_HOUR }),
    mail: Object.freeze({ provider: c.MAIL_PROVIDER, apiKey: c.RESEND_API_KEY, from: c.MAIL_FROM, publicUrl: c.APP_PUBLIC_URL }),
    demoMode: c.CIVICFIX_DEMO_MODE,
    serveWebDist: c.SERVE_WEB_DIST
  });
}
