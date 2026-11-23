import assert from 'node:assert/strict';
import process from 'node:process';
import { test } from 'node:test';
import {
  arrivalTime,
  deadlineFor,
  replayBooking,
  stayDates,
} from '../../src/modules/bookings/rules.js';

const checkIn = '2039-02-19';
const checkOut = '2039-02-21';
const booking = { id: 'booking-1', roomId: 'room-101', checkIn, checkOut };
const draft = { roomId: 'room-101', checkIn, checkOut };

test('preserves an ordinary stay and a valid leap day', () => {
  assert.deepEqual(stayDates(checkIn, checkOut), { checkIn, checkOut });
  assert.deepEqual(stayDates('2040-02-29', '2040-03-01'), {
    checkIn: '2040-02-29',
    checkOut: '2040-03-01',
  });
});

test('rejects reversed and zero-night stays', () => {
  for (const [from, to] of [
    [checkOut, checkIn],
    [checkIn, checkIn],
  ]) {
    assert.throws(() => stayDates(from, to), {
      code: 'INVALID_INPUT',
      message: /after check-in/,
    });
  }
});

test('rejects nonstrings and malformed date formats with the domain error', () => {
  const uncoercible = {
    toString() {
      throw new Error('A non-string should be rejected without coercion.');
    },
  };
  for (const value of [
    uncoercible,
    null,
    '1999-02-19',
    'x2039-02-19',
    '2039-02-19Z',
    '2039-2-19',
  ]) {
    assert.throws(() => stayDates(value, checkOut), {
      code: 'INVALID_INPUT',
      message: /date in .* format/,
    });
  }
  assert.throws(() => stayDates(checkIn, undefined), {
    code: 'INVALID_INPUT',
    message: /date in .* format/,
  });
});

test('rejects a month that cannot be parsed and an overflow that normalizes', () => {
  for (const invalid of ['2039-13-19', '2039-02-29']) {
    assert.throws(() => stayDates(invalid, checkOut), {
      code: 'INVALID_INPUT',
      message: /calendar date/,
    });
  }
});

test('uses Kyiv time even on a host in another zone and on a clock-change day', (context) => {
  const previousTimeZone = process.env.TZ;
  process.env.TZ = 'Pacific/Kiritimati';
  context.after(() => {
    if (previousTimeZone === undefined) delete process.env.TZ;
    else process.env.TZ = previousTimeZone;
  });

  assert.equal(arrivalTime(checkIn), Date.parse('2039-02-19T12:00:00Z'));
  assert.equal(arrivalTime('2025-03-30'), Date.parse('2025-03-30T11:00:00Z'));
  assert.equal(arrivalTime('2039-07-20'), Date.parse('2039-07-20T11:00:00Z'));
});

test('computes the UTC deadline with the selected cancellation window', () => {
  const beforeArrival = Date.parse('2039-02-17T11:00:00Z');
  assert.equal(
    deadlineFor(checkIn, 48, beforeArrival),
    '2039-02-17T12:00:00.000Z',
  );
  assert.equal(
    deadlineFor(checkIn, 0, beforeArrival),
    '2039-02-19T12:00:00.000Z',
  );
});

test('allows booking just before arrival and rejects equality and past arrivals', () => {
  const arrival = Date.parse('2039-02-19T12:00:00Z');
  assert.equal(
    deadlineFor(checkIn, 48, arrival - 1),
    '2039-02-17T12:00:00.000Z',
  );
  for (const now of [arrival, Date.parse('2039-02-20')]) {
    assert.throws(() => deadlineFor(checkIn, 48, now), {
      code: 'INVALID_INPUT',
      message: /in the future/,
    });
  }
});

test('returns the original booking for an identical retry', () => {
  assert.deepEqual(replayBooking(booking, draft), { booking, created: false });
});

test('rejects a changed room or either changed date under the same key', () => {
  for (const variant of [
    { ...draft, roomId: 'room-102' },
    { ...draft, checkIn: '2039-02-20' },
    { ...draft, checkOut: '2039-02-22' },
  ]) {
    assert.throws(() => replayBooking(booking, variant), {
      code: 'KEY_REUSED',
      message: /different request/,
    });
  }
});
