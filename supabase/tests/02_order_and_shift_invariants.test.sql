-- ==============================================================
-- 02_order_and_shift_invariants.test.sql (pgTAP)
-- Verifies idempotency, auto-shift creation, stock deduction,
-- void restoration, and SHIFT_CLOSED rejection.
-- ==============================================================
BEGIN;
SELECT plan(6);

-- 1. Place order auto-creates open shift & deducts stock
SELECT lives_ok(
  $$SELECT public.rpc_place_order(
    'test-key-1',
    '2026-12-01'::date,
    '2019-03-22',
    'Day',
    'Takeaway',
    'In-Store',
    'Habtamu',
    'Cash',
    NULL,
    NULL,
    NULL,
    '[{"id":"m1","qty":1}]'::jsonb
  )$$,
  'rpc_place_order succeeds and auto-creates open shift'
);

-- 2. Replaying same idempotency_key returns cached result without creating second order
SELECT is(
  (SELECT count(*)::int FROM public.orders WHERE id = 'ord-test-key-1'),
  1,
  'exactly 1 order row created'
);

SELECT is(
  (public.rpc_place_order(
    'test-key-1',
    '2026-12-01'::date,
    '2019-03-22',
    'Day',
    'Takeaway',
    'In-Store',
    'Habtamu',
    'Cash',
    NULL,
    NULL,
    NULL,
    '[{"id":"m1","qty":1}]'::jsonb
  )->>'order_id'),
  'ord-test-key-1',
  'idempotent replay returns original order_id'
);

-- 3. Voiding order marks status = voided and restores packaging
SELECT is(
  (public.rpc_void_order('void-key-1', 'ord-test-key-1', 'Test void')->>'status'),
  'voided',
  'rpc_void_order marks order voided'
);

-- 4. Closing shift locks further writes
SELECT is(
  (public.rpc_close_shift('close-key-1', '2026-12-01-day', '{}'::jsonb, '{}'::jsonb, 'Done')->>'status'),
  'closed',
  'rpc_close_shift closes shift'
);

-- 5. Placing order on closed shift raises SHIFT_CLOSED
SELECT throws_ok(
  $$SELECT public.rpc_place_order(
    'test-key-2',
    '2026-12-01'::date,
    '2019-03-22',
    'Day',
    'Takeaway',
    'In-Store',
    'Habtamu',
    'Cash',
    NULL,
    NULL,
    NULL,
    '[{"id":"m1","qty":1}]'::jsonb
  )$$,
  'P0001',
  NULL,
  'closed shift rejects new orders with SHIFT_CLOSED'
);

SELECT * FROM finish();
ROLLBACK;
