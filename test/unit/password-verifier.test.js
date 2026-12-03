import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { test } from 'node:test';
import { createPasswordVerifier } from '../../packages/password-verifier/dist/index.js';
import { createAccountService } from '../../src/modules/accounts/service.js';
import {
  hashPassword,
  passwordVerification,
} from '../../src/modules/accounts/passwords.js';

test('the library verifies a supplied key through its injected derivation', async () => {
  const calls = [];
  const salt = 'ab'.repeat(16);
  const hash = '42'.repeat(32);
  const verifier = createPasswordVerifier(async (...args) => {
    calls.push(args);
    return Buffer.from(hash, 'hex');
  });
  assert.equal(await verifier.verify('demo', salt + ':' + hash), true);
  assert.equal(await verifier.verify('demo', 'malformed'), false);
  assert.deepEqual(calls, [['demo', salt, 32]]);
});

test('the async Node adapter accepts the existing scrypt format', async () => {
  const encoded = hashPassword('previously-seeded-password');
  assert.equal(
    await passwordVerification.verifier.verify(
      'previously-seeded-password',
      encoded,
    ),
    true,
  );
  assert.equal(
    await passwordVerification.verifier.verify('different-password', encoded),
    false,
  );
});

test('an unknown account still verifies against the fallback without creating a session', async () => {
  const calls = [];
  const service = createAccountService(
    {
      findByEmail: async () => null,
      saveSession: async () =>
        assert.fail('An unknown account cannot create a session.'),
    },
    Date.now,
    {
      verifier: {
        verify: async (...args) => {
          calls.push(args);
          return true;
        },
      },
      fallbackHash: 'test-fallback',
    },
  );
  await assert.rejects(
    service.login({ email: 'absent@example.test', password: 'demo' }),
    { code: 'UNAUTHENTICATED' },
  );
  assert.deepEqual(calls, [['demo', 'test-fallback']]);
});
