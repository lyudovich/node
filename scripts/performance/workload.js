/* global AbortSignal */
import { Buffer } from 'node:buffer';
import { performance } from 'node:perf_hooks';
import process from 'node:process';

export const guestPassword = 'Local-perf-guest-2026!';
export const otherPassword = 'Local-perf-alt-2026!';
export const adminPassword = 'Local-perf-admin-2026!';

const round = (value) => Math.round(value * 100) / 100;

function percentile(sorted, position) {
  return round(sorted[Math.ceil(sorted.length * position) - 1] ?? 0);
}

export async function runWorkload(url, users, iterations, phase, signal) {
  const samples = new Map();
  const errors = new Map();
  const responseBytes = new Map();
  async function request(
    operation,
    path,
    { token, body, key, status = 200 } = {},
  ) {
    const start = performance.now();
    try {
      const response = await fetch(url + path, {
        method: body === undefined ? 'GET' : 'POST',
        headers: {
          ...(token ? { Authorization: 'Bearer ' + token } : {}),
          ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
          ...(key ? { 'Idempotency-Key': key } : {}),
        },
        body: JSON.stringify(body),
        signal: AbortSignal.any([signal, AbortSignal.timeout(15000)]),
      });
      const text = await response.text();
      responseBytes.set(
        operation,
        (responseBytes.get(operation) ?? 0) + Buffer.byteLength(text),
      );
      if (response.status !== status)
        throw new Error(operation + ': HTTP ' + response.status);
      return JSON.parse(text);
    } catch (error) {
      errors.set(error.message, (errors.get(error.message) ?? 0) + 1);
      throw error;
    } finally {
      if (!samples.has(operation)) samples.set(operation, []);
      samples.get(operation).push(performance.now() - start);
    }
  }

  function login(operation, email, password) {
    return request(operation, '/api/session', { body: { email, password } });
  }

  const admin = await login('setup', 'admin@example.test', adminPassword);
  samples.clear();
  responseBytes.clear();
  const startEpoch = Date.now();
  const start = performance.now();
  const cpuStart = process.cpuUsage();
  const tasks = Array.from({ length: users }, async (_, index) => {
    const guest = index + 1;
    const roomId = 'room-101';
    const checkIn = new Date(Date.UTC(2091, 0, 1 + index * 2))
      .toISOString()
      .slice(0, 10);
    const checkOut = new Date(Date.UTC(2091, 0, 2 + index * 2))
      .toISOString()
      .slice(0, 10);
    const availability = '/api/rooms?checkIn=2090-01-01&checkOut=2090-01-02';
    for (let iter = 0; iter < iterations; iter += 1) {
      try {
        const { token } = await login(
          'login',
          'perf-' + guest + '@example.test',
          guestPassword,
        );
        for (let search = 0; search < 5; search += 1)
          await request('availability', availability, { token });
        await request('guestList', '/api/bookings', { token });
        const { booking } = await request('create', '/api/bookings', {
          token,
          body: { roomId, checkIn, checkOut },
          key: `perf-run-${phase}-${guest}-${iter}`,
          status: 201,
        });
        await request('cancel', '/api/bookings/' + booking.id + '/cancel', {
          token,
          body: {},
        });
        if (iter % 8 === 0 && guest % 3 === 0)
          await request('adminList', '/api/bookings', { token: admin.token });
      } catch {
        signal.throwIfAborted();
        // Record the failed request, then let other virtual users finish.
      }
    }
  });
  await Promise.all(tasks);
  const endEpoch = Date.now();
  const elapsedMs = performance.now() - start;
  const generator = process.cpuUsage(cpuStart);
  const all = [...samples.values()].flat();
  const rows = [['all', all], ...samples];
  return {
    startEpoch,
    endEpoch,
    seconds: round(elapsedMs / 1000),
    requests: all.length,
    requestsPerSecond: round((all.length * 1000) / elapsedMs),
    generatorCpuPercentOfOneCore: round(
      (generator.user + generator.system) / (10 * elapsedMs),
    ),
    errors: Object.fromEntries(errors),
    latency: Object.fromEntries(
      rows.map(([name, values]) => {
        values.sort((left, right) => left - right);
        return [
          name,
          {
            count: values.length,
            p50: percentile(values, 0.5),
            p95: percentile(values, 0.95),
            p99: percentile(values, 0.99),
            averageResponseBytes: Math.round(
              (name === 'all'
                ? [...responseBytes.values()].reduce(
                    (sum, value) => sum + value,
                    0,
                  )
                : (responseBytes.get(name) ?? 0)) / values.length,
            ),
          },
        ];
      }),
    ),
  };
}
