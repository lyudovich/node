import { randomUUID } from 'node:crypto';
import { AppError } from '../../runtime/errors.js';
import { replayBooking } from '../../modules/bookings/rules.js';
import { sqlState } from './database.js';

/** @import { Booking, Repositories } from '../../contracts.js' */
/** @typedef {ReturnType<import('./database.js').openDatabase>} Database */

/** @param {Omit<Booking, 'cancellationDeadlineAt'> & { cancellationDeadlineAt: Date }} row @returns {Booking} */
function asBooking(row) {
  return {
    ...row,
    cancellationDeadlineAt: row.cancellationDeadlineAt.toISOString(),
  };
}

/** @param {Database} db @returns {Repositories} */
export function postgresRepositories(db) {
  return {
    accounts: {
      async findByEmail(email) {
        const { rows } = await db.sql('accounts.by_email')`
          SELECT id, email, role, password_hash AS "passwordHash" FROM accounts WHERE email = ${email}`;
        return rows[0] ?? null;
      },
      async saveSession(digest, accountId, expiresAt) {
        await db.sql('sessions.insert')`
          INSERT INTO sessions (token_digest, account_id, expires_at) VALUES (${digest}, ${accountId}, ${expiresAt})`;
      },
      async findActor(digest, now) {
        const { rows } = await db.sql('sessions.actor')`
          SELECT a.id, a.email, a.role FROM sessions s JOIN accounts a ON a.id = s.account_id
          WHERE s.token_digest = ${digest} AND s.expires_at > ${now}`;
        return rows[0] ?? null;
      },
    },
    bookings: {
      async available({ checkIn, checkOut }) {
        const { rows } = await db.sql('bookings.available_rooms')`
          SELECT id, number FROM rooms r
          WHERE NOT EXISTS (
            SELECT 1 FROM bookings b
            WHERE b.room_id = r.id AND b.status = 'confirmed'
              AND daterange(b.check_in, b.check_out, '[)') && daterange(${checkIn}::date, ${checkOut}::date, '[)')
          )
          ORDER BY number`;
        return rows;
      },
      async create(draft, deadline) {
        const { guestId, roomId, checkIn, checkOut, key } = draft;
        try {
          return await db.transaction(async (client) => {
            // Serialize retries by the same guest. PostgreSQL arbitrates overlaps across guests.
            await db.sql(
              'bookings.lock_guest',
              client,
            )`SELECT id FROM accounts WHERE id = ${guestId} FOR UPDATE`;
            const existing = await db.sql('bookings.find_key', client)`
              SELECT b.id, b.guest_id AS "guestId", b.room_id AS "roomId", r.number AS "roomNumber",
                to_char(b.check_in, 'YYYY-MM-DD') AS "checkIn", to_char(b.check_out, 'YYYY-MM-DD') AS "checkOut",
                b.cancellation_deadline_at AS "cancellationDeadlineAt", b.status
              FROM bookings b JOIN rooms r ON r.id = b.room_id
              WHERE b.guest_id = ${guestId} AND b.idempotency_key = ${key}`;
            if (existing.rows[0])
              return replayBooking(asBooking(existing.rows[0]), draft);

            const { rows: rooms } = await db.sql(
              'rooms.by_id',
              client,
            )`SELECT number FROM rooms WHERE id = ${roomId}`;
            if (!rooms[0]) throw new AppError('NOT_FOUND', 'Room not found.');

            const { rows: settings } = await db.sql(
              'settings.for_booking',
              client,
            )`
              SELECT minimum_cancellation_hours AS hours FROM hotel_settings WHERE singleton FOR SHARE`;
            if (!settings[0])
              throw new AppError(
                'DATABASE_UNAVAILABLE',
                'Hotel settings are unavailable.',
              );
            const cancellationDeadlineAt = deadline(settings[0].hours);
            const id = randomUUID();
            await db.sql('bookings.insert', client)`
              INSERT INTO bookings (id, guest_id, room_id, check_in, check_out, cancellation_deadline_at, idempotency_key)
              VALUES (${id}, ${guestId}, ${roomId}, ${checkIn}, ${checkOut}, ${cancellationDeadlineAt}, ${key})`;
            return {
              booking: {
                id,
                guestId,
                roomId,
                roomNumber: rooms[0].number,
                checkIn,
                checkOut,
                cancellationDeadlineAt,
                status: 'confirmed',
              },
              created: true,
            };
          });
        } catch (error) {
          if (sqlState(error) === '23P01')
            throw new AppError(
              'ROOM_UNAVAILABLE',
              'The room is already booked for these nights.',
            );
          throw error;
        }
      },
      async list(guestId) {
        const { rows } = await db.sql('bookings.list')`
          SELECT b.id, b.guest_id AS "guestId", b.room_id AS "roomId", r.number AS "roomNumber",
            to_char(b.check_in, 'YYYY-MM-DD') AS "checkIn", to_char(b.check_out, 'YYYY-MM-DD') AS "checkOut",
            b.cancellation_deadline_at AS "cancellationDeadlineAt", b.status
          FROM bookings b JOIN rooms r ON r.id = b.room_id
          WHERE (${guestId}::text IS NULL OR b.guest_id = ${guestId})
          ORDER BY b.created_at DESC, b.id`;
        return rows.map(asBooking);
      },
      async cancel(id, shouldCancel) {
        return db.transaction(async (client) => {
          const { rows } = await db.sql('bookings.lock_booking', client)`
            SELECT b.id, b.guest_id AS "guestId", b.room_id AS "roomId", r.number AS "roomNumber",
              to_char(b.check_in, 'YYYY-MM-DD') AS "checkIn", to_char(b.check_out, 'YYYY-MM-DD') AS "checkOut",
              b.cancellation_deadline_at AS "cancellationDeadlineAt", b.status
            FROM bookings b JOIN rooms r ON r.id = b.room_id
            WHERE b.id = ${id} FOR UPDATE OF b`;
          const booking = rows[0] ? asBooking(rows[0]) : null;
          const change = shouldCancel(booking);
          if (!booking) throw new AppError('NOT_FOUND', 'Booking not found.');
          if (!change) return booking;
          await db.sql(
            'bookings.cancel',
            client,
          )`UPDATE bookings SET status = 'cancelled' WHERE id = ${id}`;
          return { ...booking, status: 'cancelled' };
        });
      },
    },
    settings: {
      async get() {
        const { rows } = await db.sql('settings.get')`
          SELECT minimum_cancellation_hours AS hours FROM hotel_settings WHERE singleton`;
        if (!rows[0])
          throw new AppError(
            'DATABASE_UNAVAILABLE',
            'Hotel settings are unavailable.',
          );
        return rows[0].hours;
      },
      async update(hours) {
        const { rows } = await db.sql('settings.update')`
          UPDATE hotel_settings SET minimum_cancellation_hours = ${hours} WHERE singleton
          RETURNING minimum_cancellation_hours AS hours`;
        if (!rows[0])
          throw new AppError(
            'DATABASE_UNAVAILABLE',
            'Hotel settings are unavailable.',
          );
        return rows[0].hours;
      },
    },
  };
}
