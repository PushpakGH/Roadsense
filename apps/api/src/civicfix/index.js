// CivicFix API process entry. No vision service, video queue or Socket.IO dependency.
import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadConfig } from './config.js';
import { createApp } from './app.js';

const here = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(here, '../../.env.civicfix') });
const config = loadConfig();
if (!config.loopback && !config.production && config.jwt.ephemeral) {
  throw new Error('Set JWT_SECRET before binding CivicFix to a non-loopback host.');
}
if (config.jwt.ephemeral) console.warn('[civicfix] JWT_SECRET not set: using an ephemeral development secret (sessions end on restart).');
const app = await createApp(config);
app.listen(config.port, config.host, () => console.log(`[civicfix] API listening on http://${config.host}:${config.port}/api (media: ${config.media.provider})`));
