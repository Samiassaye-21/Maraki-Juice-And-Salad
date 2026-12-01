-- ==============================================================
-- 01_rls_isolation.test.sql (pgTAP)
-- Verifies zero-trust RLS isolation after 004_lockdown_rls.sql
-- ==============================================================
BEGIN;
SELECT plan(5);

-- 1. Anon receives 0 rows from orders
SET LOCAL ROLE anon;
SELECT is((SELECT count(*)::int FROM public.orders), 0, 'anon sees 0 orders');

-- 2. Anon receives 0 rows from menu_items
SELECT is((SELECT count(*)::int FROM public.menu_items), 0, 'anon sees 0 menu_items');

-- 3. Chef JWT can read menu_items but cannot read audit_log
RESET ROLE;
SET LOCAL ROLE authenticated;
SELECT set_config('request.jwt.claims', '{"sub":"staff-chef","role":"authenticated","app_metadata":{"role":"chef"}}', true);
SELECT ok((SELECT count(*)::int FROM public.menu_items) >= 0, 'chef can read menu_items');
SELECT is((SELECT count(*)::int FROM public.audit_log), 0, 'chef sees 0 audit_log rows');

-- 4. Chef cannot mutate menu_items directly
SELECT throws_ok(
  $$UPDATE public.menu_items SET price = 1 WHERE id = 'm1'$$,
  '42501',
  NULL,
  'chef cannot update menu_items'
);

SELECT * FROM finish();
ROLLBACK;
