#!/usr/bin/env node
import { config } from 'dotenv';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { connectModels, disconnectModels } from '../src/civicfix/models.js';
import { loadConfig } from '../src/civicfix/config.js';
import { provisionOfficer } from '../src/civicfix/auth/provision.js';

const here = path.dirname(fileURLToPath(import.meta.url));

async function main() {
  // Load .env.civicfix from apps/api directory
  const envPath = path.resolve(here, '../.env.civicfix');
  config({ path: envPath });

  // Parse args
  let email = null;
  let name = null;
  let phone = null;

  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--email') {
      email = args[i + 1];
      i++;
    } else if (args[i] === '--name') {
      name = args[i + 1];
      i++;
    } else if (args[i] === '--phone') {
      phone = args[i + 1];
      i++;
    }
  }

  // Validate required args
  if (!email || !name) {
    console.error('Usage: node civicfix-provision-officer.mjs --email E --name N [--phone P]');
    console.error('Password must be in CIVICFIX_OFFICER_PASSWORD env var.');
    process.exit(1);
  }

  // Get password from env
  const password = process.env.CIVICFIX_OFFICER_PASSWORD;
  if (!password) {
    console.error('Error: CIVICFIX_OFFICER_PASSWORD env var not set.');
    process.exit(1);
  }

  try {
    // Load config and connect
    const cfg = loadConfig(process.env);
    const models = await connectModels(cfg.mongoUri);

    // Provision officer
    const { user, created } = await provisionOfficer(models, {
      email,
      displayName: name,
      password,
      phone
    });

    console.log(created ? 'Created' : 'Updated', 'officer:', user.email);
    if (phone) console.log('  Phone:', user.phone);

    await disconnectModels(cfg.mongoUri);
  } catch (err) {
    console.error('Error:', err.message);
    process.exit(1);
  }
}

main();
