INSERT INTO accounts (id, email, role, password_hash)
SELECT 'perf-' || n, 'perf-' || n || '@example.test', 'guest', a.password_hash
FROM generate_series(1, 24) n
CROSS JOIN accounts a
WHERE a.id = 'guest-1';

INSERT INTO bookings (
  id, guest_id, room_id, check_in, check_out, cancellation_deadline_at,
  status, idempotency_key, created_at
)
SELECT md5('perf-history-' || n)::uuid,
  'perf-' || (1 + (n - 1) % 24),
  (ARRAY['room-101', 'room-102', 'room-201'])[1 + (n - 1) % 3],
  DATE '2018-01-01' + (n - 1) / 3,
  DATE '2018-01-02' + (n - 1) / 3,
  TIMESTAMPTZ '2017-01-01 00:00:00+00',
  CASE WHEN n % 5 = 0 THEN 'cancelled' ELSE 'confirmed' END,
  'perf-history-' || n,
  TIMESTAMPTZ '2017-01-01 00:00:00+00' + n * INTERVAL '1 hour'
FROM generate_series(1, 6000) n;

ANALYZE;
