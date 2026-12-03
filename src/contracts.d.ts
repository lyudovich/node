import type { PasswordVerifier } from '../packages/password-verifier/dist/index.js';

export type PasswordVerification = {
  verifier: PasswordVerifier;
  fallbackHash: string;
};

export type Role = 'guest' | 'admin';
export type Actor = { id: string; email: string; role: Role };
export type Account = Actor & { passwordHash: string };
export type Room = { id: string; number: string };
export type Stay = { checkIn: string; checkOut: string };
export type Booking = Stay & {
  id: string;
  guestId: string;
  roomId: string;
  roomNumber: string;
  cancellationDeadlineAt: string;
  status: 'confirmed' | 'cancelled';
};
export type BookingDraft = Stay & {
  guestId: string;
  roomId: string;
  key: string;
};
export type BookingResult = { booking: Booking; created: boolean };
export type RequestContext = { id: string; actor: Actor | null };
export type Logger = {
  info(event: string, details?: Record<string, unknown>): void;
  error(event: string, details?: Record<string, unknown>): void;
};
export type ErrorCode =
  | 'INVALID_INPUT'
  | 'UNAUTHENTICATED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'ROOM_UNAVAILABLE'
  | 'KEY_REUSED'
  | 'CANCELLATION_CLOSED'
  | 'DATABASE_UNAVAILABLE';
export interface Repositories {
  accounts: {
    findByEmail(email: string): Promise<Account | null>;
    saveSession(
      digest: string,
      accountId: string,
      expiresAt: string,
    ): Promise<void>;
    findActor(digest: string, now: string): Promise<Actor | null>;
  };
  bookings: {
    available(stay: Stay): Promise<Room[]>;
    create(
      draft: BookingDraft,
      deadline: (hours: number) => string,
    ): Promise<BookingResult>;
    list(guestId: string | null): Promise<Booking[]>;
    cancel(
      id: string,
      shouldCancel: (booking: Booking | null) => boolean,
    ): Promise<Booking>;
  };
  settings: {
    get(): Promise<number>;
    update(hours: number): Promise<number>;
  };
}
