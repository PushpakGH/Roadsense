#!/usr/bin/env node
/**
 * CivicFix demo reset script.
 * Usage: node scripts/civicfix-demo-reset.mjs [--env-file path]
 * 
 * Loads env from process.env only (not .env.civicfix by default).
 * Optional --env-file flag to load from a specific file.
 * Guards against non-loopback/non-demo configs.
 * Drops DB and media dir, then seeds 80 reports.
 */
import { readFileSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { assertDemoTarget } from '../src/civicfix/demo/guard.js';
import { seedDemo } from '../src/civicfix/demo/seed.js';
import { connectModels, disconnectModels } from '../src/civicfix/models.js';
import { createMediaStore } from '../src/civicfix/media/index.js';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const appDir = resolve(scriptDir, '..');

async function main() {
  try {
    // Parse command-line arguments
    let envFile = null;
    for (let i = 0; i < process.argv.length; i++) {
      if (process.argv[i] === '--env-file' && i + 1 < process.argv.length) {
        envFile = process.argv[i + 1];
      }
    }
    
    // Load env: process.env takes precedence
    let env = { ...process.env };
    if (envFile) {
      const envText = readFileSync(envFile, 'utf-8');
      const parsed = dotenv.parse(envText);
      // Merge: process.env wins
      env = { ...parsed, ...process.env };
      console.log(`[demo-reset] Loaded env from ${envFile}`);
    } else {
      console.log('[demo-reset] Using process.env (no --env-file provided)');
    }
    
    // Guard before any writes
    console.log('[demo-reset] Validating demo target...');
    const { dbName, mediaDir, mediaPrefix, demoMediaDir } = assertDemoTarget(env);
    console.log(`[demo-reset] ✓ Validated: db=${dbName}, mediaPrefix=${mediaPrefix}`);
    
    // Connect to MongoDB
    const uri = env.CIVICFIX_MONGODB_URI;
    console.log(`[demo-reset] Connecting to ${uri.replace(/:[^@]*@/, ':***@')}...`);
    const models = await connectModels(uri);
    console.log('[demo-reset] ✓ Connected');
    
    // Drop database (re-check name)
    if (!dbName.startsWith('civicfix_demo_')) {
      throw new Error(`Safety check failed: dbName '${dbName}' does not start with 'civicfix_demo_'.`);
    }
    console.log(`[demo-reset] Dropping database ${dbName}...`);
    await models.connection.dropDatabase();
    console.log('[demo-reset] ✓ Dropped');
    
    // Remove media dir (guard has already verified safe location and prefix)
    console.log(`[demo-reset] Removing demo media folder ${demoMediaDir}...`);
    try {
      await rm(demoMediaDir, { recursive: true, force: true }); // never the whole media dir
      console.log('[demo-reset] ✓ Removed');
    } catch (err) {
      console.warn(`[demo-reset] Warning: could not remove ${mediaDir}: ${err.message}`);
    }
    
    // Create media store
    const mediaStore = createMediaStore({ media: { provider: 'local', dir: mediaDir, prefix: mediaPrefix } });
    
    // Seed demo data
    console.log('[demo-reset] Seeding demo data...');
    const counts = await seedDemo({
      models,
      media: mediaStore,
      config: { media: { dir: mediaDir, prefix: mediaPrefix } },
      now: () => new Date(),
      password: env.CIVICFIX_DEMO_PASSWORD
    });
    console.log('[demo-reset] ✓ Seeded');
    
    // Print credentials (email only, never password)
    console.log('\n[demo-reset] Demo user credentials (use CIVICFIX_DEMO_PASSWORD env var):');
    console.log('  Residents:');
    console.log('    - resident1@demo.local');
    console.log('    - resident2@demo.local');
    console.log('  Officers:');
    console.log('    - officer1@demo.local');
    console.log('    - officer2@demo.local');
    
    // Print counts
    console.log('\n[demo-reset] Report counts:');
    console.log(`  Total: ${counts.total}`);
    console.log('  By status:');
    for (const [status, count] of Object.entries(counts.byStatus)) {
      console.log(`    - ${status}: ${count}`);
    }
    console.log('  By category:');
    for (const [cat, count] of Object.entries(counts.byCategory)) {
      console.log(`    - ${cat}: ${count}`);
    }
    
    // Disconnect
    console.log('\n[demo-reset] Disconnecting...');
    await disconnectModels(uri);
    console.log('[demo-reset] ✓ Done');
    process.exit(0);
  } catch (err) {
    console.error(`[demo-reset] Error: ${err.message}`);
    if (err.stack) {
      console.error(err.stack);
    }
    process.exit(1);
  }
}

main();
