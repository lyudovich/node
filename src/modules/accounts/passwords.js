import { randomBytes, scrypt, scryptSync } from 'node:crypto';
import {
  createPasswordVerifier,
  passwordKeyBytes,
} from '../../../packages/password-verifier/dist/index.js';

/** @param {string} password */
export function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  return (
    salt + ':' + scryptSync(password, salt, passwordKeyBytes).toString('hex')
  );
}

// Keep one memory-intensive derivation active while the event loop serves other requests.
let nextDerivation = Promise.resolve();

/** @type {import('../../../packages/password-verifier/dist/index.js').DeriveKey} */
function deriveKey(password, salt, bytes) {
  const job = nextDerivation.then(
    () =>
      new Promise((resolve, reject) => {
        scrypt(password, salt, bytes, (error, key) => {
          if (error) reject(error);
          else resolve(key);
        });
      }),
  );
  nextDerivation = job.then(
    () => undefined,
    () => undefined,
  );
  return job;
}

export const passwordVerification = {
  verifier: createPasswordVerifier(deriveKey),
  fallbackHash: hashPassword('invalid-account-password'),
};
