-- ==============================================================
-- 004_lockdown_rls.sql
-- Contract Phase: EXECUTE ONLY AFTER Web & Flutter clients are
-- verified on JWT auth (/auth/pin-login) and atomic RPCs.
-- ==============================================================

-- 1. Revoke all default privileges from anon & authenticated
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;

-- 2. Drop all legacy permissive USING(true) policies
DO $$
DECLARE
  pol RECORD;
BEGIN
  FOR pol IN
    SELECT schemaname, tablename, policyname
    FROM pg_policies
    WHERE schemaname = 'public'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON %I.%I', pol.policyname, pol.schemaname, pol.tablename);
  END LOOP;
END;
$$;

-- 3. Grant minimal table privileges for PostgREST + RLS enforcement
GRANT SELECT ON public.menu_items, public.waiters, public.system_settings TO authenticated;
GRANT INSERT, UPDATE, DELETE ON public.menu_items, public.waiters, public.system_settings TO authenticated;
GRANT SELECT ON public.orders, public.order_items, public.shifts, public.adari_accounts, public.adari_entries, public.expenses, public.financial_ledger, public.ingredients, public.recipe_ingredients, public.stock_receipts, public.inventory_movements, public.packaging_movements, public.packaging_audits, public.audit_log, public.staff_members TO authenticated;
GRANT INSERT ON public.expenses TO authenticated;
GRANT EXECUTE ON FUNCTION public.rpc_place_order, public.rpc_void_order, public.rpc_settle_adari, public.rpc_close_shift, public.record_stock_receipt, public.record_stock_adjustment TO authenticated;

-- 4. Strict Role-Scoped RLS Policies (cached via (select auth.jwt() ...))
CREATE POLICY "menu_read_staff" ON public.menu_items FOR SELECT TO authenticated
  USING ((select auth.jwt() -> 'app_metadata' ->> 'role') IN ('chef', 'reconciliation', 'owner'));
CREATE POLICY "menu_write_owner" ON public.menu_items FOR ALL TO authenticated
  USING ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'owner')
  WITH CHECK ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'owner');

CREATE POLICY "waiters_read_staff" ON public.waiters FOR SELECT TO authenticated
  USING ((select auth.jwt() -> 'app_metadata' ->> 'role') IN ('chef', 'reconciliation', 'owner'));
CREATE POLICY "waiters_write_owner" ON public.waiters FOR ALL TO authenticated
  USING ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'owner')
  WITH CHECK ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'owner');

CREATE POLICY "orders_read_roles" ON public.orders FOR SELECT TO authenticated
  USING ((select auth.jwt() -> 'app_metadata' ->> 'role') IN ('chef', 'reconciliation', 'owner'));

CREATE POLICY "order_items_read_roles" ON public.order_items FOR SELECT TO authenticated
  USING ((select auth.jwt() -> 'app_metadata' ->> 'role') IN ('chef', 'reconciliation', 'owner'));

CREATE POLICY "shifts_read_roles" ON public.shifts FOR SELECT TO authenticated
  USING ((select auth.jwt() -> 'app_metadata' ->> 'role') IN ('chef', 'reconciliation', 'owner'));

CREATE POLICY "adari_accounts_read_recon_owner" ON public.adari_accounts FOR SELECT TO authenticated
  USING ((select auth.jwt() -> 'app_metadata' ->> 'role') IN ('reconciliation', 'owner'));
CREATE POLICY "adari_entries_read_recon_owner" ON public.adari_entries FOR SELECT TO authenticated
  USING ((select auth.jwt() -> 'app_metadata' ->> 'role') IN ('reconciliation', 'owner'));

CREATE POLICY "expenses_read_recon_owner" ON public.expenses FOR SELECT TO authenticated
  USING ((select auth.jwt() -> 'app_metadata' ->> 'role') IN ('reconciliation', 'owner'));
CREATE POLICY "expenses_insert_staff" ON public.expenses FOR INSERT TO authenticated
  WITH CHECK (
    (select auth.jwt() -> 'app_metadata' ->> 'role') IN ('reconciliation', 'owner')
    OR ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'chef' AND expense_type = 'urgent_shop')
  );

CREATE POLICY "movements_read_recon_owner" ON public.inventory_movements FOR SELECT TO authenticated
  USING ((select auth.jwt() -> 'app_metadata' ->> 'role') IN ('reconciliation', 'owner'));
CREATE POLICY "pkg_movements_read_recon_owner" ON public.packaging_movements FOR SELECT TO authenticated
  USING ((select auth.jwt() -> 'app_metadata' ->> 'role') IN ('reconciliation', 'owner'));

CREATE POLICY "ingredients_read_staff" ON public.ingredients FOR SELECT TO authenticated
  USING ((select auth.jwt() -> 'app_metadata' ->> 'role') IN ('chef', 'reconciliation', 'owner'));
CREATE POLICY "ingredients_write_owner" ON public.ingredients FOR ALL TO authenticated
  USING ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'owner')
  WITH CHECK ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'owner');

CREATE POLICY "audit_log_read_owner" ON public.audit_log FOR SELECT TO authenticated
  USING ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'owner');

-- 5. Freeze legacy app_state (owner read-only for historical inspection)
CREATE POLICY "app_state_read_owner" ON public.app_state FOR SELECT TO authenticated
  USING ((select auth.jwt() -> 'app_metadata' ->> 'role') = 'owner');
