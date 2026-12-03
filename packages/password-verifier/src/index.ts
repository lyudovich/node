import { Buffer } from 'node:buffer';
import { timingSafeEqual } from 'node:crypto';

export const passwordKeyBytes = 32;

export type DeriveKey = (
  password: string,
  salt: string,
  bytes: number,
) => Promise<Buffer>;

export interface PasswordVerifier {
  verify(password: string, encoded: string): Promise<boolean>;
}

const storedHash = /^([a-f0-9]{32}):([a-f0-9]{64})$/i;

export function createPasswordVerifier(deriveKey: DeriveKey): PasswordVerifier {
  return {
    async verify(password, encoded) {
      const fields = storedHash.exec(encoded);
      if (!fields) return false;
      const [, salt, hash] = fields;
      const expected = Buffer.from(hash, 'hex');
      const actual = await deriveKey(password, salt, passwordKeyBytes);
      return (
        actual.length === expected.length && timingSafeEqual(expected, actual)
      );
    },
  };
}
