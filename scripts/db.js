import process from 'node:process';
import {
  openDatabase,
  sqlState,
} from '../src/repositories/postgres/database.js';
import { migrate, seed } from '../src/repositories/postgres/maintenance.js';
import { runProcess } from '../src/runtime/context.js';
import { createLogger } from '../src/runtime/logger.js';

const logger = createLogger();
const operation =
  process.argv[2] === 'migrate'
    ? migrate
    : process.argv[2] === 'seed'
      ? seed
      : null;
await runProcess(async () => {
  if (!operation) {
    logger.error('db.command.invalid');
    process.exitCode = 1;
    return;
  }
  const db = openDatabase(logger);
  try {
    await db.ready();
    await operation(db);
    logger.info('db.command.success', { operation: process.argv[2] });
  } catch (error) {
    logger.error('db.command.failed', {
      operation: process.argv[2],
      code: sqlState(error),
    });
    process.exitCode = 1;
  } finally {
    await db.close();
  }
});
