import process from 'node:process';
import { createApp } from './app.js';
import { openDatabase, sqlState } from './repositories/postgres/database.js';
import { postgresRepositories } from './repositories/postgres/repositories.js';
import { runProcess } from './runtime/context.js';
import { createLogger } from './runtime/logger.js';

const host = process.env.HOST ?? '127.0.0.1';
const port = Number(process.env.PORT ?? 3000);
const logger = createLogger();
const memory = process.argv.includes('--memory');

await runProcess(async () => {
  const db = memory ? null : openDatabase(logger);
  try {
    await db?.ready();
    const app = createApp({
      logger,
      repositories: db ? postgresRepositories(db) : undefined,
    });
    app.once('error', (error) => {
      logger.error('app.listen_failed', { code: sqlState(error) });
      void db?.close();
      process.exitCode = 1;
    });
    app.listen(port, host, () => {
      const address = /** @type {import('node:net').AddressInfo} */ (
        app.address()
      );
      logger.info('app.listening', {
        url: 'http://' + host + ':' + address.port,
        mode: memory ? 'memory' : 'postgres',
      });
    });
    if (db) {
      for (const signal of ['SIGTERM', 'SIGINT']) {
        process.once(signal, () => app.close(() => void db.close()));
      }
    }
  } catch (error) {
    logger.error('app.start_failed', { code: sqlState(error) });
    await db?.close();
    process.exitCode = 1;
  }
});
