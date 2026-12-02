import express from 'express';
import { createApp } from './src/civicfix/app.js';
import { loadConfig } from './src/civicfix/config.js';

const app = express();
app.disable('x-powered-by');
app.use(await createApp(loadConfig({ ...process.env, NODE_ENV: 'production' })));

export default app;
