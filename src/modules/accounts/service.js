import { createHash, randomBytes } from 'node:crypto';
import { AppError } from '../../runtime/errors.js';
import { currentContext } from '../../runtime/context.js';
import { checkPassword, hashPassword } from './passwords.js';

/** @import { Repositories, Role } from '../../contracts.js' */

const fallbackHash = hashPassword('invalid-account-password');
const sessionHours = 12;

/** @param {string} token */
function digest(token) {
  return createHash('sha256').update(token).digest('hex');
}

/** @param {Role} [role] */
export function requireActor(role) {
  const { actor } = currentContext();
  if (!actor) throw new AppError('UNAUTHENTICATED', 'Sign in to continue.');
  if (role && actor.role !== role)
    throw new AppError(
      'FORBIDDEN',
      'This action is unavailable for your role.',
    );
  return actor;
}

/** @param {Repositories['accounts']} accounts @param {() => number} clock */
export function createAccountService(accounts, clock) {
  return {
    /** @param {Record<string, unknown>} body */
    async login({ email, password }) {
      if (
        typeof email !== 'string' ||
        !email.trim() ||
        email.length > 254 ||
        typeof password !== 'string' ||
        !password ||
        password.length > 128
      ) {
        throw new AppError('INVALID_INPUT', 'Provide an email and password.');
      }
      const account = await accounts.findByEmail(email.trim().toLowerCase());
      const matches = checkPassword(
        password,
        account?.passwordHash ?? fallbackHash,
      );
      if (!account || !matches)
        throw new AppError('UNAUTHENTICATED', 'Invalid email or password.');
      const token = randomBytes(32).toString('base64url');
      const expiresAt = new Date(
        clock() + sessionHours * 3_600_000,
      ).toISOString();
      await accounts.saveSession(digest(token), account.id, expiresAt);
      return {
        token,
        user: { id: account.id, email: account.email, role: account.role },
      };
    },
    /** @param {string | undefined} authorization */
    async authenticate(authorization) {
      const token = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(
        authorization ?? '',
      )?.[1];
      if (!token) throw new AppError('UNAUTHENTICATED', 'Sign in to continue.');
      const actor = await accounts.findActor(
        digest(token),
        new Date(clock()).toISOString(),
      );
      if (!actor) throw new AppError('UNAUTHENTICATED', 'Sign in to continue.');
      return actor;
    },
  };
}
