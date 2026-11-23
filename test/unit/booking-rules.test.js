import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  deadlineFor,
  replayBooking,
  stayDates,
} from '../../src/modules/bookings/rules.js';

const checkIn = '2039-02-19';
const checkOut = '2039-02-21';
const booking = { id: 'booking-1', roomId: 'room-101', checkIn, checkOut };
const draft = { roomId: 'room-101', checkIn, checkOut };

test('preserves valid dates and rejects reversed dates', () => {
  assert.deepEqual(stayDates(checkIn, checkOut), { checkIn, checkOut });
  assert.throws(() => stayDates(checkOut, checkIn), { code: 'INVALID_INPUT' });
});

test('computes the deadline for a winter arrival in Kyiv', () => {
  const beforeArrival = Date.parse('2039-02-17T11:00:00Z');
  assert.equal(
    deadlineFor(checkIn, 48, beforeArrival),
    '2039-02-17T12:00:00.000Z',
  );
});

test('rejects a past check-in', () => {
  assert.throws(() => deadlineFor(checkIn, 48, Date.parse('2039-02-20')), {
    code: 'INVALID_INPUT',
  });
});

test('replays identical data and rejects a different room under the same key', () => {
  assert.deepEqual(replayBooking(booking, draft), { booking, created: false });
  assert.throws(
    () => replayBooking(booking, { ...draft, roomId: 'room-102' }),
    {
      code: 'KEY_REUSED',
    },
  );
});
