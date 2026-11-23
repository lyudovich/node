import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { Buffer } from 'node:buffer';

/** @param {string} password */
export function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  return salt + ':' + scryptSync(password, salt, 32).toString('hex');
}

/** @param {string} password @param {string} encoded */
export function checkPassword(password, encoded) {
  const [salt, hash] = encoded.split(':');
  const expected = Buffer.from(hash, 'hex');
  return (
    expected.length === 32 &&
    timingSafeEqual(expected, scryptSync(password, salt, 32))
  );
}
