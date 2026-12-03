SELECT 'Fixture counts (accounts, rooms, bookings)';
SELECT (SELECT count(*) FROM accounts),
  (SELECT count(*) FROM rooms), (SELECT count(*) FROM bookings);
SELECT 'Booking indexes';
SELECT indexname, indexdef FROM pg_indexes
WHERE schemaname = 'public' AND tablename = 'bookings'
ORDER BY indexname;

SELECT 'Account lookup';
EXPLAIN (ANALYZE, BUFFERS, SETTINGS)
SELECT id, email, role, password_hash AS "passwordHash"
FROM accounts WHERE email = 'perf-1@example.test';

SELECT 'Availability';
EXPLAIN (ANALYZE, BUFFERS, SETTINGS)
SELECT id, number FROM rooms r
WHERE NOT EXISTS (
  SELECT 1 FROM bookings b WHERE b.room_id = r.id AND b.status = 'confirmed'
    AND daterange(b.check_in, b.check_out, '[)') &&
        daterange(DATE '2090-01-01', DATE '2090-01-02', '[)')
)
ORDER BY number;

SELECT 'Guest list';
EXPLAIN (ANALYZE, BUFFERS, SETTINGS)
SELECT b.id, b.guest_id AS "guestId", b.room_id AS "roomId", r.number AS "roomNumber",
  to_char(b.check_in, 'YYYY-MM-DD') AS "checkIn", to_char(b.check_out, 'YYYY-MM-DD') AS "checkOut",
  b.cancellation_deadline_at AS "cancellationDeadlineAt", b.status
FROM bookings b JOIN rooms r ON r.id = b.room_id
WHERE ('perf-1'::text IS NULL OR b.guest_id = 'perf-1')
ORDER BY b.created_at DESC, b.id;

SELECT 'Admin list';
EXPLAIN (ANALYZE, BUFFERS, SETTINGS)
SELECT b.id, b.guest_id AS "guestId", b.room_id AS "roomId", r.number AS "roomNumber",
  to_char(b.check_in, 'YYYY-MM-DD') AS "checkIn", to_char(b.check_out, 'YYYY-MM-DD') AS "checkOut",
  b.cancellation_deadline_at AS "cancellationDeadlineAt", b.status
FROM bookings b JOIN rooms r ON r.id = b.room_id
WHERE (NULL::text IS NULL OR b.guest_id = NULL)
ORDER BY b.created_at DESC, b.id;
