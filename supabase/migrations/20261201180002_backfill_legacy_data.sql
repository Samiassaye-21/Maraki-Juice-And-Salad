-- ==============================================================
-- 002_backfill_legacy_data.sql
-- Idempotent backfill from legacy tables & app_state into
-- normalized domain tables & BIGINT minor units (santim).
-- ==============================================================

-- 1. Seed default staff accounts & bcrypt-hashed PINs (from app_state if present, else defaults)
DO $$
DECLARE
  v_chef_pin TEXT;
  v_recon_pin TEXT;
  v_owner_pin TEXT;
BEGIN
  SELECT COALESCE(NULLIF(trim(both '"' from trim(COALESCE(value #>> '{}', value::text))), ''), '0000')
    INTO v_chef_pin FROM public.app_state WHERE key = 'maraki_chef_pin' LIMIT 1;
  SELECT COALESCE(NULLIF(trim(both '"' from trim(COALESCE(value #>> '{}', value::text))), ''), '1111')
    INTO v_recon_pin FROM public.app_state WHERE key IN ('maraki_reconciliation_pin', 'maraki_recon_pin') LIMIT 1;
  SELECT COALESCE(NULLIF(trim(both '"' from trim(COALESCE(value #>> '{}', value::text))), ''), '1234')
    INTO v_owner_pin FROM public.app_state WHERE key IN ('maraki_owner_password', 'maraki_owner_pass') LIMIT 1;

  v_chef_pin := COALESCE(v_chef_pin, '0000');
  v_recon_pin := COALESCE(v_recon_pin, '1111');
  v_owner_pin := COALESCE(v_owner_pin, '1234');

  INSERT INTO public.staff_members (id, full_name, role) VALUES
    ('staff-chef', 'Kitchen Counter', 'chef'),
    ('staff-recon', 'Shift Auditor', 'reconciliation'),
    ('staff-owner', 'Owner', 'owner')
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO public.staff_credentials (staff_id, pin_hash) VALUES
    ('staff-chef', extensions.crypt(v_chef_pin, extensions.gen_salt('bf'))),
    ('staff-recon', extensions.crypt(v_recon_pin, extensions.gen_salt('bf'))),
    ('staff-owner', extensions.crypt(v_owner_pin, extensions.gen_salt('bf')))
  ON CONFLICT (staff_id) DO NOTHING;
END;
$$;

-- 2. Backfill menu_items minor units
UPDATE public.menu_items
SET
  price_minor = COALESCE(price_minor, ROUND(price * 100)::BIGINT),
  home_price_minor = CASE WHEN home_price IS NOT NULL THEN COALESCE(home_price_minor, ROUND(home_price * 100)::BIGINT) ELSE home_price_minor END,
  original_price_minor = CASE WHEN original_price IS NOT NULL THEN COALESCE(original_price_minor, ROUND(original_price * 100)::BIGINT) ELSE original_price_minor END
WHERE price_minor IS NULL;

-- 3. Backfill orders minor units & business_date_gregorian
UPDATE public.orders
SET
  total_amount_minor = COALESCE(total_amount_minor, ROUND(total_amount * 100)::BIGINT),
  business_date_gregorian = COALESCE(business_date_gregorian, (created_at AT TIME ZONE 'Africa/Addis_Ababa')::DATE)
WHERE total_amount_minor IS NULL OR business_date_gregorian IS NULL;

-- 4. Backfill order_items from orders.items JSONB
INSERT INTO public.order_items (id, order_id, menu_item_id, item_name, qty, unit_price_minor, line_total_minor, container_type, created_at)
SELECT
  o.id || '-item-' || idx::text,
  o.id,
  CASE WHEN EXISTS (SELECT 1 FROM public.menu_items m WHERE m.id = item->>'id') THEN item->>'id' ELSE NULL END,
  COALESCE(item->>'name', item->>'englishName', 'Item'),
  GREATEST(1, COALESCE((item->>'qty')::INTEGER, 1)),
  ROUND(COALESCE((item->>'price')::NUMERIC, 0) * 100)::BIGINT,
  ROUND(COALESCE((item->>'price')::NUMERIC, 0) * GREATEST(1, COALESCE((item->>'qty')::INTEGER, 1)) * 100)::BIGINT,
  CASE WHEN COALESCE(item->>'containerType', 'box') = 'cup' THEN 'cup' ELSE 'box' END,
  o.created_at
FROM public.orders o,
LATERAL jsonb_array_elements(
  CASE WHEN jsonb_typeof(o.items) = 'array' THEN o.items ELSE '[]'::jsonb END
) WITH ORDINALITY AS t(item, idx)
ON CONFLICT (id) DO NOTHING;

-- 5. Backfill expenses minor units
UPDATE public.expenses
SET
  amount_minor = COALESCE(amount_minor, ROUND(amount * 100)::BIGINT),
  business_date_gregorian = COALESCE(business_date_gregorian, (created_at AT TIME ZONE 'Africa/Addis_Ababa')::DATE)
WHERE amount_minor IS NULL OR business_date_gregorian IS NULL;

-- 6. Backfill adari_ledger -> adari_accounts + adari_entries
INSERT INTO public.adari_accounts (id, customer_name, phone, balance_minor, created_at)
SELECT
  'acct-' || md5(lower(trim(customer_name))),
  trim(customer_name),
  NULLIF(trim(phone), ''),
  0,
  MIN(created_at)
FROM public.adari_ledger
GROUP BY trim(customer_name), NULLIF(trim(phone), '')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.adari_entries (id, account_id, order_id, entry_type, amount_minor, created_at)
SELECT
  'debit-' || al.id,
  'acct-' || md5(lower(trim(al.customer_name))),
  al.order_id,
  'debit',
  GREATEST(1, ROUND(al.amount * 100)::BIGINT),
  al.created_at
FROM public.adari_ledger al
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.adari_entries (id, account_id, order_id, entry_type, amount_minor, payment_method, created_at)
SELECT
  'credit-' || al.id,
  'acct-' || md5(lower(trim(al.customer_name))),
  al.order_id,
  'credit',
  GREATEST(1, ROUND(al.amount * 100)::BIGINT),
  al.settled_method,
  COALESCE(al.settled_at, NOW())
FROM public.adari_ledger al
WHERE al.status = 'paid'
ON CONFLICT (id) DO NOTHING;

-- Recompute authoritative account balances
UPDATE public.adari_accounts a
SET balance_minor = GREATEST(0, COALESCE((
  SELECT SUM(CASE WHEN e.entry_type = 'debit' THEN e.amount_minor ELSE -e.amount_minor END)
  FROM public.adari_entries e
  WHERE e.account_id = a.id
), 0));

-- 7. Backfill waiters from app_state ('maraki_waiters_list_v3')
INSERT INTO public.waiters (id, amharic_name, english_name, full_name)
SELECT
  'waiter-' || md5(COALESCE(w->>'fullName', w->>'english', idx::text)),
  COALESCE(w->>'amharic', w->>'fullName', 'Waiter'),
  COALESCE(w->>'english', w->>'fullName', 'Waiter'),
  COALESCE(w->>'fullName', w->>'english', 'Waiter')
FROM public.app_state s,
LATERAL jsonb_array_elements(
  CASE WHEN jsonb_typeof(s.value) = 'array' THEN s.value ELSE '[]'::jsonb END
) WITH ORDINALITY AS t(w, idx)
WHERE s.key = 'maraki_waiters_list_v3'
ON CONFLICT (id) DO NOTHING;
