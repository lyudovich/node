import { createServer } from 'node:http';
import { createRoutes } from './http/routes.js';
import { sendError } from './http/response.js';
import { passwordVerification } from './modules/accounts/passwords.js';
import { createMemoryRepositories } from './repositories/memory.js';
import { currentContext, runProcess } from './runtime/context.js';
import { createLogger } from './runtime/logger.js';

/**
 * @param {{
 *   repositories?: import('./contracts.js').Repositories;
 *   clock?: () => number;
 *   logger?: import('./contracts.js').Logger;
 *   commitSha?: string | null;
 *   checkReady?: () => Promise<unknown>;
 *   passwords?: import('./contracts.js').PasswordVerification;
 * }} [options]
 */
export function createApp({
  repositories = createMemoryRepositories(),
  clock = Date.now,
  logger = createLogger(),
  commitSha = null,
  checkReady,
  passwords = passwordVerification,
} = {}) {
  const route = createRoutes(repositories, clock, {
    commitSha,
    checkReady,
    passwords,
  });
  return createServer((request, response) => {
    void runProcess(async () => {
      const context = currentContext();
      response.setHeader('X-Business-Process-Id', context.id);
      logger.info('http.request', { method: request.method });
      try {
        await route(request, response);
      } catch (error) {
        sendError(response, error, logger);
      }
      logger.info('http.response', {
        status: response.statusCode,
        actorId: context.actor?.id,
      });
    });
  });
}
