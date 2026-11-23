import process from 'node:process';
import pg from 'pg';
import { setTimeout as pause } from 'node:timers/promises';
import { runProcess } from '../../runtime/context.js';
import { AppError } from '../../runtime/errors.js';

/** @import { Pool, PoolClient, QueryResult } from 'pg' */
/** @import { Logger } from '../../contracts.js' */

const { Pool } = pg;
const retryable = new Set(['40001', '40P01']);
const unavailable = new Set([
  'ECONNREFUSED',
  'ECONNRESET',
  'ETIMEDOUT',
  'EPIPE',
  'ENOTFOUND',
  'EAI_AGAIN',
  '57P01',
  '57P02',
  '57P03',
  '53300',
  '57014',
]);

/** @param {unknown} error */
export function sqlState(error) {
  return error && typeof error === 'object' && 'code' in error
    ? String(error.code)
    : '';
}

/** @param {unknown} error */
function translate(error) {
  const code = sqlState(error);
  const connectionMessage =
    error instanceof Error &&
    /connection terminated|timeout exceeded when trying to connect|query read timeout/i.test(
      error.message,
    );
  if (unavailable.has(code) || code.startsWith('08') || connectionMessage) {
    return new AppError(
      'DATABASE_UNAVAILABLE',
      'Database temporarily unavailable.',
    );
  }
  return error;
}

/** @param {Logger} logger @param {string} [connectionString] */
export function openDatabase(
  logger,
  connectionString = process.env.DATABASE_URL,
) {
  const port = process.env.HOTEL_DB_PORT ?? '55432';
  const pool = new Pool({
    connectionString:
      connectionString ??
      'postgresql://hotel_booking:hotel_booking_dev@127.0.0.1:' +
        port +
        '/hotel_booking_lab02',
    connectionTimeoutMillis: 1500,
    query_timeout: 5000,
    statement_timeout: 4000,
    max: 10,
  });
  pool.on('error', (error) =>
    runProcess(() => logger.error('db.pool.error', { code: sqlState(error) })),
  );

  /** @param {string} operation @param {string} text @param {unknown[]} [values] @param {Pool | PoolClient} [executor] @returns {Promise<QueryResult>} */
  async function query(operation, text, values = [], executor = pool) {
    logger.info('db.query.start', { operation });
    try {
      const result = await executor.query(text, values);
      logger.info('db.query.success', { operation, rows: result.rowCount });
      return result;
    } catch (error) {
      logger.error('db.query.error', { operation, code: sqlState(error) });
      throw translate(error);
    }
  }

  /** @param {string} operation @param {Pool | PoolClient} [executor] */
  function sql(operation, executor = pool) {
    /** @param {TemplateStringsArray} strings @param {unknown[]} values */
    return (strings, ...values) => {
      const text = strings.reduce(
        (statement, part, index) =>
          index === 0 ? part : statement + '$' + index + part,
        '',
      );
      return query(operation, text, values, executor);
    };
  }

  async function acquire() {
    logger.info('db.pool.acquire');
    try {
      const client = await pool.connect();
      logger.info('db.pool.acquired');
      return client;
    } catch (error) {
      logger.error('db.pool.acquire_failed', { code: sqlState(error) });
      throw translate(error);
    }
  }

  /** @template T @param {(client: PoolClient) => Promise<T>} operation @returns {Promise<T>} */
  async function transaction(operation) {
    for (let attempt = 1; ; attempt += 1) {
      const client = await acquire();
      let discardClient = false;
      try {
        await query('transaction.begin', 'BEGIN', [], client);
        const result = await operation(client);
        await query('transaction.commit', 'COMMIT', [], client);
        return result;
      } catch (error) {
        try {
          await query('transaction.rollback', 'ROLLBACK', [], client);
        } catch {
          discardClient = true;
        }
        const code = sqlState(error);
        if (!retryable.has(code)) throw error;
        if (attempt === 3)
          throw new AppError(
            'DATABASE_UNAVAILABLE',
            'Database contention. Retry the request.',
          );
        logger.info('db.transaction.retry', { attempt, code });
      } finally {
        client.release(discardClient);
      }
      await pause(attempt * 20);
    }
  }

  return {
    query,
    sql,
    transaction,
    ready: () => query('database.startup_check', 'SELECT now()'),
    close: () => pool.end(),
  };
}
