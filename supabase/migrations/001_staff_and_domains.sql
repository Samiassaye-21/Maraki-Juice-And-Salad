-- ==============================================================
-- 001_staff_and_domains.sql
-- Expand Phase: Additive Zero-Trust Staff, Normalized Domains,
-- Minor-Unit Money (BIGINT santim), Dual Dates, & Audit Triggers.
-- Note: Legacy tables & permissive policies remain active until 004.
-- ==============================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- --------------------------------------------------------------
-- 1. Role Helper (cached per-query via (select auth.jwt() ...))
-- --------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.current_app_role()
RETURNS TEXT
LANGUAGE sql
STABLE
AS $$
  SELECT COALESCE((SELECT auth.jwt() -> 'app_metadata' ->> 'role'), '');
$$;

-- --------------------------------------------------------------
-- 2. Auto-enable RLS on any future table in public schema
-- --------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.auto_enable_rls_on_new_table()
RETURNS event_trigger
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  obj record;
BEGIN
  FOR obj IN SELECT * FROM pg_event_trigger_ddl_commands()
  WHERE command_tag = 'CREATE TABLE' AND schema_name = 'public'
  LOOP
    EXECUTE format('ALTER TABLE %s ENABLE ROW LEVEL SECURITY', obj.object_identity);
  END LOOP;
END;
$$;

DROP EVENT TRIGGER IF EXISTS trg_auto_enable_rls;
CREATE EVENT TRIGGER trg_auto_enable_rls
  ON ddl_command_end
  WHEN TAG IN ('CREATE TABLE')
  EXECUTE FUNCTION public.auto_enable_rls_on_new_table();

-- --------------------------------------------------------------
-- 3. Staff & Private Credentials
-- --------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.staff_members (
  id TEXT PRIMARY KEY,
  full_name TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('chef', 'reconciliation', 'owner')),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.staff_credentials (
  staff_id TEXT PRIMARY KEY REFERENCES public.staff_members(id) ON DELETE CASCADE,
  pin_hash TEXT NOT NULL,
  failed_attempts INTEGER NOT NULL DEFAULT 0,
  locked_until TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Immediately lock down private credentials table
REVOKE ALL ON TABLE public.staff_credentials FROM anon, authenticated;
ALTER TABLE public.staff_credentials ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.waiters (
  id TEXT PRIMARY KEY,
  amharic_name TEXT NOT NULL,
  english_name TEXT NOT NULL,
  full_name TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- --------------------------------------------------------------
-- 4. System Settings (Low-churn configuration)
-- --------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.system_settings (
  id TEXT PRIMARY KEY DEFAULT 'default',
  beu_commission_pct NUMERIC(6,4) NOT NULL DEFAULT 0.1500,
  standard_juice_price_minor BIGINT NOT NULL DEFAULT 17000,
  box_low_threshold INTEGER NOT NULL DEFAULT 50,
  cup_low_threshold INTEGER NOT NULL DEFAULT 100,
  allow_negative_stock BOOLEAN NOT NULL DEFAULT false,
  updated_by TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.system_settings (id) VALUES ('default') ON CONFLICT (id) DO NOTHING;

-- --------------------------------------------------------------
-- 5. Shifts State Machine (open -> reconciling -> closed)
-- --------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.shifts (
  id TEXT PRIMARY KEY,
  business_date_gregorian DATE NOT NULL,
  ethiopian_date TEXT NOT NULL,
  shift_type TEXT NOT NULL CHECK (shift_type IN ('Day', 'Night')),
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'reconciling', 'closed')),
  opened_by TEXT REFERENCES public.staff_members(id),
  closed_by TEXT REFERENCES public.staff_members(id),
  counted_channels JSONB DEFAULT '{}'::jsonb,
  physical_packaging JSONB DEFAULT '{}'::jsonb,
  notes TEXT,
  opened_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  closed_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (business_date_gregorian, shift_type)
);

CREATE INDEX IF NOT EXISTS idx_shifts_open
  ON public.shifts (business_date_gregorian, shift_type)
  WHERE status = 'open';

-- --------------------------------------------------------------
-- 6. Additive Minor-Unit & Dual-Date Columns on Legacy Tables
-- --------------------------------------------------------------
ALTER TABLE public.menu_items ADD COLUMN IF NOT EXISTS price_minor BIGINT;
ALTER TABLE public.menu_items ADD COLUMN IF NOT EXISTS home_price_minor BIGINT;
ALTER TABLE public.menu_items ADD COLUMN IF NOT EXISTS original_price_minor BIGINT;
ALTER TABLE public.menu_items ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS shift_id TEXT REFERENCES public.shifts(id);
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS business_date_gregorian DATE DEFAULT CURRENT_DATE;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS ethiopian_date_iso TEXT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS total_amount_minor BIGINT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS normal_subtotal_minor BIGINT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS beu_deduction_minor BIGINT DEFAULT 0;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS voided_by TEXT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS void_reason TEXT;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS voided_at TIMESTAMPTZ;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

ALTER TABLE public.expenses ADD COLUMN IF NOT EXISTS shift_id TEXT REFERENCES public.shifts(id);
ALTER TABLE public.expenses ADD COLUMN IF NOT EXISTS business_date_gregorian DATE DEFAULT CURRENT_DATE;
ALTER TABLE public.expenses ADD COLUMN IF NOT EXISTS amount_minor BIGINT;
ALTER TABLE public.expenses ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

-- --------------------------------------------------------------
-- 7. Normalized Order Items, Adari Accounts/Entries & Financial Ledger
-- --------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.order_items (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  menu_item_id TEXT REFERENCES public.menu_items(id),
  item_name TEXT NOT NULL,
  qty INTEGER NOT NULL CHECK (qty > 0),
  unit_price_minor BIGINT NOT NULL CHECK (unit_price_minor >= 0),
  unit_cost_minor BIGINT NOT NULL DEFAULT 0 CHECK (unit_cost_minor >= 0),
  line_total_minor BIGINT NOT NULL CHECK (line_total_minor >= 0),
  container_type TEXT NOT NULL DEFAULT 'box' CHECK (container_type IN ('cup', 'box')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON public.order_items (order_id);

CREATE TABLE IF NOT EXISTS public.adari_accounts (
  id TEXT PRIMARY KEY,
  customer_name TEXT NOT NULL,
  phone TEXT UNIQUE,
  balance_minor BIGINT NOT NULL DEFAULT 0 CHECK (balance_minor >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_adari_accounts_unpaid
  ON public.adari_accounts (balance_minor)
  WHERE balance_minor > 0;

CREATE TABLE IF NOT EXISTS public.adari_entries (
  id TEXT PRIMARY KEY,
  account_id TEXT NOT NULL REFERENCES public.adari_accounts(id) ON DELETE RESTRICT,
  order_id TEXT REFERENCES public.orders(id) ON DELETE RESTRICT,
  entry_type TEXT NOT NULL CHECK (entry_type IN ('debit', 'credit', 'write_off')),
  amount_minor BIGINT NOT NULL CHECK (amount_minor > 0),
  payment_method TEXT CHECK (payment_method IS NULL OR payment_method IN ('Cash', 'Telebirr', 'CBE Birr')),
  staff_id TEXT,
  note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_adari_entries_account ON public.adari_entries (account_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.financial_ledger (
  id TEXT PRIMARY KEY,
  shift_id TEXT REFERENCES public.shifts(id),
  business_date_gregorian DATE NOT NULL DEFAULT CURRENT_DATE,
  channel TEXT NOT NULL,
  signed_amount_minor BIGINT NOT NULL,
  ref_type TEXT NOT NULL CHECK (ref_type IN ('order', 'order_void', 'adari_settlement', 'expense', 'adjustment')),
  ref_id TEXT NOT NULL,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_financial_ledger_date_shift
  ON public.financial_ledger (business_date_gregorian, shift_id);

-- --------------------------------------------------------------
-- 8. Stock & Packaging Append-Only Movements
-- --------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.inventory_movements (
  id TEXT PRIMARY KEY,
  ingredient_id TEXT NOT NULL REFERENCES public.ingredients(id) ON DELETE RESTRICT,
  shift_id TEXT REFERENCES public.shifts(id),
  movement_type TEXT NOT NULL CHECK (movement_type IN ('receipt', 'order_sale', 'order_void_restore', 'adjustment', 'waste')),
  signed_qty NUMERIC(14,4) NOT NULL,
  unit TEXT NOT NULL,
  unit_cost_minor BIGINT NOT NULL DEFAULT 0,
  stock_after NUMERIC(14,4),
  ref_id TEXT,
  reason TEXT,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_inv_movements_ing ON public.inventory_movements (ingredient_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.packaging_movements (
  id TEXT PRIMARY KEY,
  shift_id TEXT REFERENCES public.shifts(id),
  business_date_gregorian DATE NOT NULL DEFAULT CURRENT_DATE,
  packaging_type TEXT NOT NULL CHECK (packaging_type IN ('cup', 'standard_box', 'chofan_box')),
  movement_type TEXT NOT NULL CHECK (movement_type IN ('opening', 'purchase', 'manual_issue', 'order_sale', 'order_void_restore', 'waste', 'adjustment')),
  signed_qty INTEGER NOT NULL,
  ref_id TEXT,
  note TEXT,
  created_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pkg_movements_date ON public.packaging_movements (business_date_gregorian, packaging_type);

-- --------------------------------------------------------------
-- 9. Idempotency Keys & Immutable Audit Log
-- --------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.idempotency_keys (
  actor_id TEXT NOT NULL,
  client_request_id TEXT NOT NULL,
  rpc_name TEXT NOT NULL,
  response_payload JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (actor_id, client_request_id)
);

CREATE TABLE IF NOT EXISTS public.audit_log (
  id BIGSERIAL PRIMARY KEY,
  actor_id TEXT,
  role TEXT,
  action TEXT NOT NULL,
  table_name TEXT NOT NULL,
  record_id TEXT NOT NULL,
  old_values JSONB,
  new_values JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- --------------------------------------------------------------
-- 10. Shift Lock Trigger (Block writes referencing closed shifts)
-- --------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.enforce_open_shift()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_status TEXT;
BEGIN
  IF NEW.shift_id IS NULL THEN
    RETURN NEW;
  END IF;
  SELECT status INTO v_status FROM public.shifts WHERE id = NEW.shift_id;
  IF v_status = 'closed' THEN
    RAISE EXCEPTION 'SHIFT_CLOSED: Shift % is already closed', NEW.shift_id
      USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_orders_shift_lock ON public.orders;
CREATE TRIGGER trg_orders_shift_lock
  BEFORE INSERT OR UPDATE ON public.orders
  FOR EACH ROW
  WHEN (NEW.voided_at IS NULL)
  EXECUTE FUNCTION public.enforce_open_shift();

DROP TRIGGER IF EXISTS trg_expenses_shift_lock ON public.expenses;
CREATE TRIGGER trg_expenses_shift_lock
  BEFORE INSERT OR UPDATE ON public.expenses
  FOR EACH ROW EXECUTE FUNCTION public.enforce_open_shift();

DROP TRIGGER IF EXISTS trg_pkg_shift_lock ON public.packaging_movements;
CREATE TRIGGER trg_pkg_shift_lock
  BEFORE INSERT OR UPDATE ON public.packaging_movements
  FOR EACH ROW EXECUTE FUNCTION public.enforce_open_shift();

-- --------------------------------------------------------------
-- 11. Audit Log Trigger
-- --------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.write_audit_log()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_record_id TEXT;
BEGIN
  v_record_id := COALESCE(
    CASE WHEN TG_OP = 'DELETE' THEN to_jsonb(OLD)->>'id' ELSE to_jsonb(NEW)->>'id' END,
    'unknown'
  );
  INSERT INTO public.audit_log (actor_id, role, action, table_name, record_id, old_values, new_values)
  VALUES (
    COALESCE((SELECT auth.jwt() ->> 'sub'), current_user),
    public.current_app_role(),
    TG_OP,
    TG_TABLE_NAME,
    v_record_id,
    CASE WHEN TG_OP IN ('UPDATE', 'DELETE') THEN to_jsonb(OLD) ELSE NULL END,
    CASE WHEN TG_OP IN ('INSERT', 'UPDATE') THEN to_jsonb(NEW) ELSE NULL END
  );
  RETURN COALESCE(NEW, OLD);
END;
$$;

DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['menu_items', 'shifts', 'adari_entries', 'stock_receipts', 'staff_members']
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_audit_%I ON public.%I', tbl, tbl);
    EXECUTE format('CREATE TRIGGER trg_audit_%I AFTER INSERT OR UPDATE OR DELETE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.write_audit_log()', tbl, tbl);
  END LOOP;
END;
$$;
