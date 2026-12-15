import assert from 'node:assert/strict';
import process from 'node:process';
import { once } from 'node:events';
import { test } from 'node:test';
import { createApp } from '../src/app.js';
import { openDatabase } from '../src/repositories/postgres/database.js';
import { postgresRepositories } from '../src/repositories/postgres/repositories.js';
import { runProcess } from '../src/runtime/context.js';
import { createLogger } from '../src/runtime/logger.js';

const databaseUrl = process.env.LAB02_TEST_DATABASE_URL;

test(
  'parallel requests, replay and the inclusive cancellation deadline on ' +
    (databaseUrl ? 'PostgreSQL' : 'static data'),
  { timeout: 15000 },
  async (context) => {
    let now = Date.parse('2039-02-17T11:00:00Z');
    const lines = [];
    const logger = createLogger((line) => lines.push(JSON.parse(line)));
    const database = databaseUrl ? openDatabase(logger, databaseUrl) : null;
    if (database) context.after(() => database.close());
    await runProcess(async () => database?.ready());
    const app = createApp({
      clock: () => now,
      logger,
      repositories: database ? postgresRepositories(database) : undefined,
    });
    context.after(() => new Promise((resolve) => app.close(resolve)));
    app.listen(0, '127.0.0.1');
    await once(app, 'listening');
    const base = 'http://127.0.0.1:' + app.address().port;

    async function request(path, method, token, body, key) {
      const headers = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = 'Bearer ' + token;
      if (key) headers['Idempotency-Key'] = key;
      const response = await fetch(base + path, {
        method,
        headers,
        body: JSON.stringify(body),
      });
      return {
        status: response.status,
        processId: response.headers.get('X-Business-Process-Id'),
        data: await response.json(),
      };
    }

    const [guest, other] = await Promise.all([
      request('/api/session', 'POST', undefined, {
        email: 'guest@example.test',
        password: 'Guest-demo-2026!',
      }),
      request('/api/session', 'POST', undefined, {
        email: 'guest2@example.test',
        password: 'Guest2-demo-2026!',
      }),
    ]);
    assert.equal(guest.status, 200);
    assert.equal(other.status, 200);

    const stay = {
      roomId: 'room-101',
      checkIn: '2039-02-19',
      checkOut: '2039-02-21',
    };
    const tokens = [guest.data.token, other.data.token];
    const competing = await Promise.all(
      tokens.map((token) =>
        request('/api/bookings', 'POST', token, stay, 'competing'),
      ),
    );
    assert.deepEqual(competing.map(({ status }) => status).sort(), [201, 409]);
    const winner = competing.findIndex(({ status }) => status === 201);
    const first = competing[winner];
    const winnerToken = tokens[winner];
    assert.notEqual(competing[0].processId, competing[1].processId);

    const listWithOne = await request('/api/bookings', 'GET', winnerToken);
    assert.equal(listWithOne.data.bookings.length, 1);

    const secondStay = { ...stay, roomId: 'room-102' };
    const duplicates = await Promise.all(
      [1, 2].map(() =>
        request('/api/bookings', 'POST', winnerToken, secondStay, 'same-key'),
      ),
    );
    assert.deepEqual(duplicates.map(({ status }) => status).sort(), [200, 201]);
    assert.equal(duplicates[0].data.booking.id, duplicates[1].data.booking.id);

    const listWithTwo = await request('/api/bookings', 'GET', winnerToken);
    assert.equal(listWithTwo.data.bookings.length, 2);
    if (database) {
      const operations = (id) =>
        lines
          .filter(
            (line) =>
              line.businessProcessId === id && line.event === 'db.query.start',
          )
          .map((line) => line.operation);
      for (const list of [listWithOne, listWithTwo]) {
        assert.deepEqual(operations(list.processId), [
          'sessions.actor',
          'bookings.list',
        ]);
      }
      assert.ok(
        lines.some(
          (line) =>
            line.businessProcessId === first.processId &&
            line.operation === 'bookings.insert' &&
            line.event === 'db.query.success',
        ),
      );
      const loser = competing.find(({ status }) => status === 409);
      assert.ok(
        lines.some(
          (line) =>
            line.businessProcessId === loser.processId &&
            line.operation === 'transaction.rollback' &&
            line.event === 'db.query.success',
        ),
      );
    }

    const deadline = first.data.booking.cancellationDeadlineAt;
    assert.equal(deadline, '2039-02-17T12:00:00.000Z');
    now = Date.parse(deadline);
    const cancellation = await request(
      '/api/bookings/' + first.data.booking.id + '/cancel',
      'POST',
      winnerToken,
    );
    assert.equal(cancellation.status, 200);
    assert.equal(cancellation.data.booking.status, 'cancelled');
    now += 1;
    const late = await request(
      '/api/bookings/' + duplicates[0].data.booking.id + '/cancel',
      'POST',
      winnerToken,
    );
    assert.equal(late.status, 409);
    assert.equal(late.data.code, 'CANCELLATION_CLOSED');
    assert.ok(lines.every((line) => line.businessProcessId));
    assert.ok(
      lines.some(
        (line) =>
          line.businessProcessId === first.processId &&
          line.event === 'http.response',
      ),
    );
  },
);
