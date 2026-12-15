import { Buffer } from 'node:buffer';
import { AppError } from '../runtime/errors.js';

/** @import { IncomingMessage, ServerResponse } from 'node:http' */

/** @type {Record<import('../contracts.js').ErrorCode, number>} */
const statuses = {
  INVALID_INPUT: 400,
  UNAUTHENTICATED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  ROOM_UNAVAILABLE: 409,
  KEY_REUSED: 409,
  CANCELLATION_CLOSED: 409,
  DATABASE_UNAVAILABLE: 503,
};

/** @param {ServerResponse} response @param {number} status @param {unknown} payload */
export function json(response, status, payload) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  response.end(JSON.stringify(payload));
}

/** @param {ServerResponse} response @param {unknown} error @param {import('../contracts.js').Logger} logger */
export function sendError(response, error, logger) {
  if (error instanceof AppError) {
    logger.info('http.error', {
      code: error.code,
      status: statuses[error.code],
    });
    json(response, statuses[error.code], {
      code: error.code,
      error: error.message,
    });
    return;
  }
  logger.error('http.error', { code: 'INTERNAL_ERROR', status: 500 });
  json(response, 500, {
    code: 'INTERNAL_ERROR',
    error: 'Internal server error.',
  });
}

/** @param {IncomingMessage} request @returns {Promise<Record<string, unknown>>} */
export async function readBody(request) {
  const parts = [];
  let bytes = 0;
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    bytes += chunk.length;
    if (bytes > 8192) {
      request.resume();
      throw new AppError('INVALID_INPUT', 'JSON body is too large.');
    }
    parts.push(chunk);
  }
  let data;
  try {
    data = JSON.parse(Buffer.concat(parts).toString('utf8'));
  } catch {
    throw new AppError('INVALID_INPUT', 'Provide a valid JSON body.');
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new AppError('INVALID_INPUT', 'Provide a JSON object.');
  }
  return data;
}
