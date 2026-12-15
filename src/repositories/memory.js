import { randomUUID } from 'node:crypto';
import {
  defaultCancellationHours,
  demoRooms,
  hashedDemoAccounts,
} from '../fixtures.js';
import { replayBooking } from '../modules/bookings/rules.js';
import { AppError } from '../runtime/errors.js';

/** @import { Actor, Booking, Repositories, Stay } from '../contracts.js' */

/** @param {Booking} booking @param {Stay} stay */
function overlaps(booking, stay) {
  return (
    booking.status === 'confirmed' &&
    booking.checkIn < stay.checkOut &&
    stay.checkIn < booking.checkOut
  );
}

/** @returns {Repositories} */
export function createMemoryRepositories() {
  const accounts = hashedDemoAccounts();
  /** @type {Map<string, { actor: Actor; expiresAt: string }>} */
  const sessions = new Map();
  /** @type {Map<string, Booking>} */
  const bookings = new Map();
  /** @type {Map<string, Booking['id']>} */
  const keys = new Map();
  let hours = defaultCancellationHours;

  return {
    accounts: {
      async findByEmail(email) {
        return accounts.find((account) => account.email === email) ?? null;
      },
      async saveSession(digest, accountId, expiresAt) {
        const account = accounts.find(({ id }) => id === accountId);
        if (!account) throw new Error('Account missing while saving session');
        const { id, email, role } = account;
        sessions.set(digest, { actor: { id, email, role }, expiresAt });
      },
      async findActor(digest, now) {
        const session = sessions.get(digest);
        if (!session || session.expiresAt <= now) return null;
        return session.actor;
      },
    },
    bookings: {
      async available(stay) {
        const occupied = new Set();
        for (const booking of bookings.values()) {
          if (overlaps(booking, stay)) occupied.add(booking.roomId);
        }
        return demoRooms.filter((room) => !occupied.has(room.id));
      },
      async create(draft, deadline) {
        const key = JSON.stringify([draft.guestId, draft.key]);
        const oldId = keys.get(key);
        const existing = oldId && bookings.get(oldId);
        if (existing) return replayBooking(existing, draft);
        const { guestId, roomId, checkIn, checkOut } = draft;
        const room = demoRooms.find(({ id }) => id === roomId);
        if (!room) throw new AppError('NOT_FOUND', 'Room not found.');
        const cancellationDeadlineAt = deadline(hours);
        for (const booking of bookings.values()) {
          if (booking.roomId === roomId && overlaps(booking, draft)) {
            throw new AppError(
              'ROOM_UNAVAILABLE',
              'The room is already booked for these nights.',
            );
          }
        }
        /** @type {Booking} */
        const booking = {
          id: randomUUID(),
          guestId,
          roomId,
          roomNumber: room.number,
          checkIn,
          checkOut,
          cancellationDeadlineAt,
          status: 'confirmed',
        };
        bookings.set(booking.id, booking);
        keys.set(key, booking.id);
        return { booking, created: true };
      },
      async list(guestId) {
        return Array.from(bookings.values())
          .reverse()
          .filter((booking) => guestId === null || booking.guestId === guestId);
      },
      async cancel(id, shouldCancel) {
        const booking = bookings.get(id) ?? null;
        const change = shouldCancel(booking);
        if (!booking) throw new AppError('NOT_FOUND', 'Booking not found.');
        if (change) booking.status = 'cancelled';
        return booking;
      },
    },
    settings: {
      async get() {
        return hours;
      },
      async update(value) {
        hours = value;
        return hours;
      },
    },
  };
}
