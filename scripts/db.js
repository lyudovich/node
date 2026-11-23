import process from 'node:process';
import { hashedDemoAccounts } from '../src/fixtures.js';
import {
  openDatabase,
  sqlState,
} from '../src/repositories/postgres/database.js';
import { migrate, seed } from '../src/repositories/postgres/maintenance.js';
import { runProcess } from '../src/runtime/context.js';
import { createLogger } from '../src/runtime/logger.js';

const logger = createLogger();
const command = process.argv[2];
const operations = new Map([
  ['migrate', migrate],
  ['seed', seed],
  ['seed:staging', seedStaging],
]);
const operation = operations.get(command);

async function seedStaging(db) {
  const passwords = [
    process.env.STAGING_GUEST_PASSWORD,
    process.env.STAGING_GUEST2_PASSWORD,
    process.env.STAGING_ADMIN_PASSWORD,
  ];
  if (
    passwords.some((password) => !password || password.length < 16) ||
    new Set(passwords).size !== passwords.length
  ) {
    logger.error('db.stage_seed.configuration', {
      reason: 'Set three distinct staging passwords of at least 16 characters.',
    });
    throw new Error('Invalid staging seed configuration.');
  }
  await seed(db, hashedDemoAccounts(passwords));
}
await runProcess(async () => {
  if (!operation) {
    logger.error('db.command.invalid');
    process.exitCode = 1;
    return;
  }
  if (command === 'seed' && process.env.NODE_ENV === 'production') {
    logger.error('db.demo_seed.disabled');
    process.exitCode = 1;
    return;
  }
  if (command === 'seed:staging' && !process.env.DATABASE_URL) {
    logger.error('db.stage_seed.configuration', {
      reason: 'DATABASE_URL is required.',
    });
    process.exitCode = 1;
    return;
  }
  const db = openDatabase(logger);
  try {
    await db.ready();
    await operation(db);
    logger.info('db.command.success', { operation: command });
  } catch (error) {
    logger.error('db.command.failed', {
      operation: command,
      code: sqlState(error),
    });
    process.exitCode = 1;
  } finally {
    await db.close();
  }
});
