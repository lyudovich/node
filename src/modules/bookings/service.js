import { requireActor } from '../accounts/service.js';
import { AppError } from '../../runtime/errors.js';
import { deadlineFor, stayDates } from './rules.js';

/** @param {import('../../contracts.js').Repositories['bookings']} bookings @param {() => number} clock */
export function createBookingService(bookings, clock) {
  return {
    /** @param {URLSearchParams} query */
    available(query) {
      requireActor('guest');
      return bookings.available(
        stayDates(query.get('checkIn'), query.get('checkOut')),
      );
    },
    /** @param {Record<string, unknown>} body @param {unknown} key */
    create(body, key) {
      const guest = requireActor('guest');
      const { roomId, checkIn, checkOut } = body;
      if (typeof roomId !== 'string' || !/^[a-z0-9-]{1,32}$/.test(roomId)) {
        throw new AppError('INVALID_INPUT', 'Provide a valid roomId.');
      }
      if (typeof key !== 'string' || !/^[A-Za-z0-9._:-]{1,128}$/.test(key)) {
        throw new AppError('INVALID_INPUT', 'Provide an Idempotency-Key.');
      }
      const dates = stayDates(checkIn, checkOut);
      return bookings.create(
        { ...dates, roomId, guestId: guest.id, key },
        (hours) => deadlineFor(dates.checkIn, hours, clock()),
      );
    },
    list() {
      const actor = requireActor();
      return bookings.list(actor.role === 'admin' ? null : actor.id);
    },
    /** @param {string} id */
    cancel(id) {
      const actor = requireActor('guest');
      return bookings.cancel(id, (booking) => {
        if (booking?.guestId !== actor.id)
          throw new AppError('NOT_FOUND', 'Booking not found.');
        if (booking.status === 'cancelled') return false;
        if (clock() > Date.parse(booking.cancellationDeadlineAt)) {
          throw new AppError(
            'CANCELLATION_CLOSED',
            'The cancellation deadline has passed.',
          );
        }
        return true;
      });
    },
  };
}
