import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { createApp } from '../src/app.js';

test(
  'start address opens the health check',
  { timeout: 5000 },
  async (context) => {
    const commitSha = '0123456789abcdef0123456789abcdef01234567';
    const server = createApp({ commitSha });
    context.after(
      () =>
        new Promise((resolve, reject) => {
          server.close((error) => {
            if (error) reject(error);
            else resolve();
          });
        }),
    );

    server.listen(0, '127.0.0.1');
    await once(server, 'listening');

    const address = server.address();
    assert.ok(address && typeof address !== 'string');

    const baseUrl = `http://127.0.0.1:${address.port}`;
    const response = await fetch(`${baseUrl}/`);

    assert.equal(response.status, 200);
    assert.equal(response.url, `${baseUrl}/health`);
    assert.deepEqual(await response.json(), { status: 'ok' });
    const version = await fetch(`${baseUrl}/version`);
    assert.equal(version.status, 200);
    assert.equal(version.headers.get('cache-control'), 'no-store');
    assert.deepEqual(await version.json(), { sha: commitSha });
  },
);
