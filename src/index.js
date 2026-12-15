import { readFile } from 'node:fs/promises';
import process from 'node:process';
import { URL } from 'node:url';
import { createApp } from './app.js';
import { openDatabase, sqlState } from './repositories/postgres/database.js';
import { migrate } from './repositories/postgres/maintenance.js';
import { postgresRepositories } from './repositories/postgres/repositories.js';
import { runProcess } from './runtime/context.js';
import { createLogger } from './runtime/logger.js';

const host = process.env.HOST ?? '127.0.0.1';
const usesDefaultPort = process.env.PORT === undefined;
let port = Number(process.env.PORT ?? 3000);
const logger = createLogger();
const memory = process.argv.includes('--memory');
const migrateOnStart = process.argv.includes('--migrate');

async function readRevision() {
  try {
    return (
      await readFile(new URL('../REVISION', import.meta.url), 'utf8')
    ).trim();
  } catch (error) {
    if (sqlState(error) !== 'ENOENT') throw error;
    return null;
  }
}

await runProcess(async () => {
  const db = memory ? null : openDatabase(logger);

  try {
    if (migrateOnStart && (!db || !process.env.DATABASE_URL)) {
      logger.error('app.start_configuration', {
        reason: 'DATABASE_URL required for migrations',
      });
      throw new Error('DATABASE_URL is required for startup migrations.');
    }

    await db?.ready();
    if (migrateOnStart && db) await migrate(db);

    const app = createApp({
      logger,
      commitSha: await readRevision(),
      checkReady: db?.ready,
      repositories: db ? postgresRepositories(db) : undefined,
    });

    app.on(
      'error',
      /** @param {NodeJS.ErrnoException} error */
      (error) => {
        if (error.code === 'EADDRINUSE' && usesDefaultPort && port < 65535) {
          const unavailablePort = port;
          port += 1;
          logger.info('app.port_in_use', {
            unavailablePort,
            retryPort: port,
          });
          app.listen(port, host);
          return;
        }

        logger.error('app.listen_failed', { code: sqlState(error) });
        void db?.close();
        process.exitCode = 1;
      },
    );

    app.on('listening', () => {
      const address = /** @type {import('node:net').AddressInfo} */ (
        app.address()
      );

      logger.info('app.listening', {
        url: `http://${host}:${address.port}`,
        mode: memory ? 'memory' : 'postgres',
      });
    });

    app.listen(port, host);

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
