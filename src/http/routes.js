import { URL } from 'node:url';
import { currentContext } from '../runtime/context.js';
import { AppError } from '../runtime/errors.js';
import { createAccountService } from '../modules/accounts/service.js';
import { createBookingService } from '../modules/bookings/service.js';
import { createSettingsService } from '../modules/settings/service.js';
import { json, readBody } from './response.js';

/** @import { IncomingMessage, ServerResponse } from 'node:http' */
/** @typedef {(req: IncomingMessage, res: ServerResponse, url: URL) => Promise<void>} Route */

/**
 * @param {import('../contracts.js').Repositories} repositories
 * @param {() => number} clock
 * @param {{ commitSha: string | null; checkReady?: () => Promise<unknown>; passwords: import('../contracts.js').PasswordVerification }} options
 */
export function createRoutes(
  repositories,
  clock,
  { commitSha, checkReady, passwords },
) {
  const accounts = createAccountService(
    repositories.accounts,
    clock,
    passwords,
  );
  const bookings = createBookingService(repositories.bookings, clock);
  const settings = createSettingsService(repositories.settings);

  /** @type {Map<string, Route>} */
  const protectedRoutes = new Map([
    [
      'GET /api/rooms',
      async (_req, res, url) =>
        json(res, 200, { rooms: await bookings.available(url.searchParams) }),
    ],
    [
      'GET /api/bookings',
      async (_req, res) => json(res, 200, { bookings: await bookings.list() }),
    ],
    [
      'POST /api/bookings',
      async (req, res) => {
        const { booking, created } = await bookings.create(
          await readBody(req),
          req.headers['idempotency-key'],
        );
        json(res, created ? 201 : 200, { booking });
      },
    ],
    [
      'GET /api/settings/cancellation',
      async (_req, res) => json(res, 200, await settings.get()),
    ],
    [
      'PUT /api/settings/cancellation',
      async (req, res) =>
        json(res, 200, await settings.update(await readBody(req))),
    ],
  ]);

  /** @param {IncomingMessage} req @param {ServerResponse} res */
  return async function route(req, res) {
    const url = new URL(req.url ?? '/', 'http://localhost');
    const key = req.method + ' ' + url.pathname;
    if (key === 'GET /') {
      res.writeHead(302, { Location: '/health' }).end();
      return;
    }
    if (key === 'GET /health') {
      await checkReady?.();
      json(res, 200, { status: 'ok' });
      return;
    }
    if (key === 'GET /version') {
      res.setHeader('Cache-Control', 'no-store');
      json(res, 200, { sha: commitSha });
      return;
    }
    if (key === 'POST /api/session') {
      const result = await accounts.login(await readBody(req));
      currentContext().actor = result.user;
      json(res, 200, result);
      return;
    }

    const match =
      /^POST \/api\/bookings\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/cancel$/.exec(
        key,
      );
    const handler = protectedRoutes.get(key);
    if (!handler && !match) throw new AppError('NOT_FOUND', 'Not found');
    currentContext().actor = await accounts.authenticate(
      req.headers.authorization,
    );
    if (handler) {
      await handler(req, res, url);
    } else if (match) {
      json(res, 200, { booking: await bookings.cancel(match[1]) });
    }
  };
}
