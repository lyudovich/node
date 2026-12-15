/* global AbortSignal */
import assert from 'node:assert/strict';
import process from 'node:process';
import { URL } from 'node:url';

const [baseUrl, expectedSha] = process.argv.slice(2);
assert.match(
  expectedSha ?? '',
  /^[0-9a-f]{40}$/,
  'Pass the full expected commit SHA.',
);

const signal = AbortSignal.timeout(10000);
const health = await fetch(new URL('/health', baseUrl), { signal });
assert.equal(health.status, 200);
assert.deepEqual(await health.json(), { status: 'ok' });

const version = await fetch(new URL('/version', baseUrl), { signal });
assert.equal(version.status, 200);
assert.equal(version.headers.get('cache-control'), 'no-store');
assert.deepEqual(await version.json(), { sha: expectedSha });
console.log('Healthy deployment: ' + expectedSha);
