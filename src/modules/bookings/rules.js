import { AppError } from '../../runtime/errors.js';

const kyivOffset = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Kyiv',
  timeZoneName: 'longOffset',
});
const oneHour = 3_600_000;

/** @param {unknown} value */
function date(value) {
  if (typeof value !== 'string' || !/^20\d{2}-\d{2}-\d{2}$/.test(value)) {
    throw new AppError(
      'INVALID_INPUT',
      'Use a date in YYYY-MM-DD format (2000–2099).',
    );
  }
  const timestamp = Date.parse(value);
  if (
    !Number.isFinite(timestamp) ||
    new Date(timestamp).toISOString().slice(0, 10) !== value
  ) {
    throw new AppError('INVALID_INPUT', 'Use a calendar date.');
  }
  return value;
}

/** @param {unknown} checkIn @param {unknown} checkOut */
export function stayDates(checkIn, checkOut) {
  const from = date(checkIn);
  const to = date(checkOut);
  if (from >= to)
    throw new AppError('INVALID_INPUT', 'Check-out must be after check-in.');
  return { checkIn: from, checkOut: to };
}

/** @param {string} checkIn */
export function arrivalTime(checkIn) {
  const localAsUtc = checkIn + 'T14:00:00';
  const parts = kyivOffset.formatToParts(new Date(localAsUtc + 'Z'));
  const offset = parts
    .find((part) => part.type === 'timeZoneName')
    ?.value.slice(3);
  return Date.parse(localAsUtc + offset);
}

/** @param {string} checkIn @param {number} hours @param {number} now */
export function deadlineFor(checkIn, hours, now) {
  const arrival = arrivalTime(checkIn);
  if (arrival <= now)
    throw new AppError('INVALID_INPUT', 'Check-in must be in the future.');
  return new Date(arrival - hours * oneHour).toISOString();
}

/** @param {import('../../contracts.js').Booking} booking @param {import('../../contracts.js').BookingDraft} draft */
export function replayBooking(booking, draft) {
  if (
    booking.roomId !== draft.roomId ||
    booking.checkIn !== draft.checkIn ||
    booking.checkOut !== draft.checkOut
  ) {
    throw new AppError(
      'KEY_REUSED',
      'This idempotency key already identifies a different request.',
    );
  }
  return { booking, created: false };
}
