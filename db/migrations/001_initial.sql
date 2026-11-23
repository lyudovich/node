CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE accounts (
    id text PRIMARY KEY,
    email text NOT NULL UNIQUE,
    role text NOT NULL CHECK (role IN ('guest', 'admin')),
    password_hash text NOT NULL
);

CREATE TABLE sessions (
    token_digest text PRIMARY KEY,
    account_id text NOT NULL REFERENCES accounts (id),
    expires_at timestamptz NOT NULL
);

CREATE TABLE rooms (
    id text PRIMARY KEY,
    number text NOT NULL UNIQUE
);

CREATE TABLE hotel_settings (
    singleton boolean PRIMARY KEY CHECK (singleton),
    minimum_cancellation_hours integer NOT NULL CHECK (minimum_cancellation_hours BETWEEN 0 AND 720)
);

CREATE TABLE bookings (
    id uuid PRIMARY KEY,
    guest_id text NOT NULL REFERENCES accounts (id),
    room_id text NOT NULL REFERENCES rooms (id),
    check_in date NOT NULL,
    check_out date NOT NULL CHECK (check_out > check_in),
    cancellation_deadline_at timestamptz NOT NULL,
    status text NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'cancelled')),
    idempotency_key text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    CONSTRAINT bookings_guest_key UNIQUE (guest_id, idempotency_key),
    CONSTRAINT bookings_room_nights EXCLUDE USING gist (
        room_id WITH =,
        daterange(check_in, check_out, '[)') WITH &&
    ) WHERE (status = 'confirmed')
);

CREATE INDEX bookings_guest_created ON bookings (guest_id, created_at DESC);
