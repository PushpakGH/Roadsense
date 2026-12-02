import express from 'express';
import { createApp } from './src/civicfix/app.js';
import { loadConfig } from './src/civicfix/config.js';

const app = express();
app.disable('x-powered-by');
const allowedOrigins = [
  process.env.ALLOWED_ORIGINS,
  process.env.VERCEL_URL && `https://${process.env.VERCEL_URL}`,
].filter(Boolean).join(',');
app.use(await createApp(loadConfig({
  ...process.env,
  ALLOWED_ORIGINS: allowedOrigins,
  NODE_ENV: 'production',
})));

export default app;
