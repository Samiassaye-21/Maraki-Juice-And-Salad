-- ==============================================================
-- 003_atomic_rpcs_and_cron.sql
-- Single-transaction ACID RPCs with Idempotency, Auto-Shift
-- Resolution, Deterministic Row Locking, & 7-day Cleanup Cron.
-- ==============================================================

-- --------------------------------------------------------------
-- 1. rpc_place_order
-- --------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rpc_place_order(
  p_idempotency_key TEXT,
  p_business_date_gregorian DATE,
  p_ethiopian_date TEXT,
  p_shift_type TEXT,
  p_order_type TEXT,
  p_channel TEXT,
  p_waiter_name TEXT,
  p_payment_method TEXT,
  p_beu_order_id TEXT DEFAULT NULL,
  p_adari_customer_name TEXT DEFAULT NULL,
  p_adari_phone TEXT DEFAULT NULL,
  p_items JSONB DEFAULT '[]'::jsonb
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_actor_id TEXT := COALESCE((SELECT auth.jwt() ->> 'sub'), 'pos-client');
  v_cached JSONB;
  v_shift_norm TEXT;
  v_shift_id TEXT;
  v_shift_status TEXT;
  v_order_id TEXT;
  v_is_beu BOOLEAN := (p_channel = 'BEU Delivery');
  v_beu_pct NUMERIC(6,4) := 0.1500;
  v_allow_negative BOOLEAN := false;
  v_item JSONB;
  v_menu RECORD;
  v_qty INTEGER;
  v_unit_price_minor BIGINT;
  v_line_total_minor BIGINT;
  v_normal_subtotal_minor BIGINT := 0;
  v_total_minor BIGINT := 0;
  v_beu_deduction_minor BIGINT := 0;
  v_cups_used INTEGER := 0;
  v_boxes_used INTEGER := 0;
  v_chofan_boxes_used INTEGER := 0;
  v_ing RECORD;
  v_acct_id TEXT;
  v_res JSONB;
BEGIN
  IF p_idempotency_key IS NULL OR trim(p_idempotency_key) = '' THEN
    RAISE EXCEPTION 'IDEMPOTENCY_KEY_REQUIRED' USING ERRCODE = 'P0001';
  END IF;

  -- 1. Idempotency replay
  SELECT response_payload INTO v_cached
  FROM public.idempotency_keys
  WHERE actor_id = v_actor_id AND client_request_id = p_idempotency_key;

  IF v_cached IS NOT NULL THEN
    RETURN v_cached;
  END IF;

  -- 2. Resolve or auto-create shift (reject only if closed)
  v_shift_norm := CASE WHEN lower(COALESCE(p_shift_type, 'day')) LIKE '%night%' THEN 'Night' ELSE 'Day' END;
  v_shift_id := to_char(p_business_date_gregorian, 'YYYY-MM-DD') || '-' || lower(v_shift_norm);

  INSERT INTO public.shifts (id, business_date_gregorian, ethiopian_date, shift_type, status, opened_by)
  VALUES (v_shift_id, p_business_date_gregorian, COALESCE(p_ethiopian_date, to_char(p_business_date_gregorian, 'YYYY-MM-DD')), v_shift_norm, 'open', NULL)
  ON CONFLICT (business_date_gregorian, shift_type) DO NOTHING;

  SELECT id, status INTO v_shift_id, v_shift_status
  FROM public.shifts
  WHERE business_date_gregorian = p_business_date_gregorian AND shift_type = v_shift_norm
  FOR UPDATE;

  IF v_shift_status = 'closed' THEN
    RAISE EXCEPTION 'SHIFT_CLOSED: Shift % is already closed', v_shift_id USING ERRCODE = 'P0001';
  END IF;

  SELECT beu_commission_pct, allow_negative_stock
  INTO v_beu_pct, v_allow_negative
  FROM public.system_settings WHERE id = 'default';

  v_order_id := 'ord-' || replace(p_idempotency_key, ' ', '');

  -- 3. Insert order header shell (totals updated after authoritative line calculation)
  INSERT INTO public.orders (
    id, shift, shift_id, staff_name, waiter_name,
    business_date_gregorian, ethiopian_date, ethiopian_date_iso,
    channel, order_type, beu_order_id, payment_method,
    total_amount, total_amount_minor, normal_subtotal_minor, beu_deduction_minor,
    cups_used, boxes_used, items, status
  ) VALUES (
    v_order_id, v_shift_norm || ' Shift', v_shift_id, v_actor_id, COALESCE(p_waiter_name, 'Counter'),
    p_business_date_gregorian, COALESCE(p_ethiopian_date, ''), to_char(p_business_date_gregorian, 'YYYY-MM-DD'),
    COALESCE(p_channel, 'In-Store'), COALESCE(p_order_type, 'Takeaway'), p_beu_order_id, COALESCE(p_payment_method, 'Cash'),
    0, 0, 0, 0,
    0, 0, p_items, 'confirmed'
  );

  -- 4. Compute authoritative prices from menu_items & insert order_items
  FOR v_item IN SELECT * FROM jsonb_array_elements(COALESCE(p_items, '[]'::jsonb))
  LOOP
    v_qty := GREATEST(1, COALESCE((v_item->>'qty')::INTEGER, 1));
    SELECT * INTO v_menu FROM public.menu_items WHERE id = (v_item->>'id');

    IF v_menu IS NULL THEN
      RAISE EXCEPTION 'MENU_ITEM_NOT_FOUND: %', COALESCE(v_item->>'id', 'null') USING ERRCODE = 'P0001';
    END IF;

    v_unit_price_minor := COALESCE(v_menu.price_minor, ROUND(v_menu.price * 100)::BIGINT);
    IF p_order_type = 'Home' AND NOT v_is_beu THEN
      IF v_menu.home_price_minor IS NOT NULL THEN
        v_unit_price_minor := v_menu.home_price_minor;
      ELSIF v_unit_price_minor = 32000 THEN
        v_unit_price_minor := 30000;
      END IF;
    END IF;

    v_normal_subtotal_minor := v_normal_subtotal_minor + (v_unit_price_minor * v_qty);

    IF v_is_beu AND v_menu.menu_type = 'Food' THEN
      v_unit_price_minor := ROUND(v_unit_price_minor * (1 - v_beu_pct))::BIGINT;
    END IF;

    v_line_total_minor := v_unit_price_minor * v_qty;
    v_total_minor := v_total_minor + v_line_total_minor;

    IF v_menu.container_type = 'cup' THEN
      v_cups_used := v_cups_used + v_qty;
    ELSIF COALESCE(p_order_type, 'Takeaway') <> 'Home' THEN
      v_boxes_used := v_boxes_used + v_qty;
      IF lower(COALESCE(v_menu.english_name, '') || ' ' || COALESCE(v_menu.name, '')) ~ '(pasta|rice|ፓስታ|ሩዝ)' THEN
        v_chofan_boxes_used := v_chofan_boxes_used + v_qty;
      END IF;
    END IF;

    INSERT INTO public.order_items (
      id, order_id, menu_item_id, item_name, qty, unit_price_minor, line_total_minor, container_type
    ) VALUES (
      v_order_id || '-' || COALESCE(v_menu.id, 'x') || '-' || substr(md5(random()::text), 1, 6),
      v_order_id, v_menu.id, v_menu.name, v_qty, v_unit_price_minor, v_line_total_minor, v_menu.container_type
    );
  END LOOP;

  v_beu_deduction_minor := GREATEST(0, v_normal_subtotal_minor - v_total_minor);

  UPDATE public.orders
  SET
    total_amount = ROUND(v_total_minor / 100.0, 2),
    total_amount_minor = v_total_minor,
    normal_subtotal_minor = v_normal_subtotal_minor,
    beu_deduction_minor = v_beu_deduction_minor,
    cups_used = v_cups_used,
    boxes_used = v_boxes_used
  WHERE id = v_order_id;

  -- 5. Financial ledger entry
  INSERT INTO public.financial_ledger (
    id, shift_id, business_date_gregorian, channel, signed_amount_minor, ref_type, ref_id, created_by
  ) VALUES (
    'fl-' || v_order_id, v_shift_id, p_business_date_gregorian, COALESCE(p_payment_method, 'Cash'),
    v_total_minor, 'order', v_order_id, v_actor_id
  );

  -- 6. Adari account debit if payment_method = 'Adari'
  IF p_payment_method = 'Adari' AND v_total_minor > 0 THEN
    v_acct_id := 'acct-' || md5(lower(trim(COALESCE(NULLIF(p_adari_phone, ''), COALESCE(p_adari_customer_name, 'Walk-in')))));
    INSERT INTO public.adari_accounts (id, customer_name, phone, balance_minor)
    VALUES (v_acct_id, COALESCE(NULLIF(trim(p_adari_customer_name), ''), COALESCE(p_waiter_name, 'Customer')), NULLIF(trim(p_adari_phone), ''), 0)
    ON CONFLICT (id) DO NOTHING;

    UPDATE public.adari_accounts SET balance_minor = balance_minor + v_total_minor, updated_at = NOW() WHERE id = v_acct_id;

    INSERT INTO public.adari_entries (id, account_id, order_id, entry_type, amount_minor, staff_id)
    VALUES ('ae-' || v_order_id, v_acct_id, v_order_id, 'debit', v_total_minor, v_actor_id);
  END IF;

  -- 7. Deterministic sorted row locking for recipe ingredient deduction
  FOR v_ing IN
    SELECT
      ri.ingredient_id,
      i.recipe_unit,
      i.current_stock,
      i.average_cost,
      SUM(ri.qty_per_serving * GREATEST(1, COALESCE((it->>'qty')::INTEGER, 1)) * (1 + ri.wastage_pct / 100.0)) AS req_qty
    FROM jsonb_array_elements(COALESCE(p_items, '[]'::jsonb)) it
    JOIN public.recipe_ingredients ri ON ri.product_id = (it->>'id')
    JOIN public.ingredients i ON i.id = ri.ingredient_id
    GROUP BY ri.ingredient_id, i.recipe_unit, i.current_stock, i.average_cost
    ORDER BY ri.ingredient_id ASC
    FOR UPDATE OF i
  LOOP
    IF NOT v_allow_negative AND (v_ing.current_stock - v_ing.req_qty) < 0 THEN
      RAISE EXCEPTION 'INSUFFICIENT_STOCK: Ingredient % has % remaining, needs %',
        v_ing.ingredient_id, v_ing.current_stock, v_ing.req_qty USING ERRCODE = 'P0001';
    END IF;

    UPDATE public.ingredients
    SET current_stock = current_stock - v_ing.req_qty, updated_at = NOW()
    WHERE id = v_ing.ingredient_id;

    INSERT INTO public.inventory_movements (
      id, ingredient_id, shift_id, movement_type, signed_qty, unit, unit_cost_minor, stock_after, ref_id, created_by
    ) VALUES (
      'im-' || v_order_id || '-' || v_ing.ingredient_id,
      v_ing.ingredient_id, v_shift_id, 'order_sale', -v_ing.req_qty, v_ing.recipe_unit,
      ROUND(COALESCE(v_ing.average_cost, 0) * 100)::BIGINT,
      v_ing.current_stock - v_ing.req_qty, v_order_id, v_actor_id
    );
  END LOOP;

  -- 8. Packaging movements
  IF v_cups_used > 0 THEN
    INSERT INTO public.packaging_movements (id, shift_id, business_date_gregorian, packaging_type, movement_type, signed_qty, ref_id, created_by)
    VALUES ('pm-cup-' || v_order_id, v_shift_id, p_business_date_gregorian, 'cup', 'order_sale', -v_cups_used, v_order_id, v_actor_id);
  END IF;
  IF (v_boxes_used - v_chofan_boxes_used) > 0 THEN
    INSERT INTO public.packaging_movements (id, shift_id, business_date_gregorian, packaging_type, movement_type, signed_qty, ref_id, created_by)
    VALUES ('pm-box-' || v_order_id, v_shift_id, p_business_date_gregorian, 'standard_box', 'order_sale', -(v_boxes_used - v_chofan_boxes_used), v_order_id, v_actor_id);
  END IF;
  IF v_chofan_boxes_used > 0 THEN
    INSERT INTO public.packaging_movements (id, shift_id, business_date_gregorian, packaging_type, movement_type, signed_qty, ref_id, created_by)
    VALUES ('pm-chofan-' || v_order_id, v_shift_id, p_business_date_gregorian, 'chofan_box', 'order_sale', -v_chofan_boxes_used, v_order_id, v_actor_id);
  END IF;

  v_res := jsonb_build_object(
    'ok', true,
    'order_id', v_order_id,
    'shift_id', v_shift_id,
    'total_amount_minor', v_total_minor,
    'cups_used', v_cups_used,
    'boxes_used', v_boxes_used
  );

  INSERT INTO public.idempotency_keys (actor_id, client_request_id, rpc_name, response_payload)
  VALUES (v_actor_id, p_idempotency_key, 'rpc_place_order', v_res)
  ON CONFLICT (actor_id, client_request_id) DO NOTHING;

  RETURN v_res;
END;
$$;

-- --------------------------------------------------------------
-- 2. rpc_void_order
-- --------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rpc_void_order(
  p_idempotency_key TEXT,
  p_order_id TEXT,
  p_reason TEXT DEFAULT 'Voided by Owner'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_actor_id TEXT := COALESCE((SELECT auth.jwt() ->> 'sub'), 'owner');
  v_cached JSONB;
  v_ord RECORD;
  v_mov RECORD;
  v_res JSONB;
BEGIN
  SELECT response_payload INTO v_cached
  FROM public.idempotency_keys
  WHERE actor_id = v_actor_id AND client_request_id = p_idempotency_key;
  IF v_cached IS NOT NULL THEN RETURN v_cached; END IF;

  SELECT * INTO v_ord FROM public.orders WHERE id = p_order_id FOR UPDATE;
  IF v_ord IS NULL THEN
    RAISE EXCEPTION 'ORDER_NOT_FOUND: %', p_order_id USING ERRCODE = 'P0001';
  END IF;
  IF v_ord.status = 'voided' THEN
    RETURN jsonb_build_object('ok', true, 'order_id', p_order_id, 'already_voided', true);
  END IF;

  UPDATE public.orders
  SET status = 'voided', voided_by = v_actor_id, void_reason = p_reason, voided_at = NOW(), updated_at = NOW()
  WHERE id = p_order_id;

  -- Reverse financial ledger
  INSERT INTO public.financial_ledger (id, shift_id, business_date_gregorian, channel, signed_amount_minor, ref_type, ref_id, created_by)
  VALUES ('fl-void-' || p_order_id, v_ord.shift_id, COALESCE(v_ord.business_date_gregorian, CURRENT_DATE), v_ord.payment_method,
          -COALESCE(v_ord.total_amount_minor, ROUND(v_ord.total_amount * 100)::BIGINT), 'order_void', p_order_id, v_actor_id);

  -- Reverse inventory movements in sorted ingredient_id order
  FOR v_mov IN
    SELECT m.* FROM public.inventory_movements m
    WHERE m.ref_id = p_order_id AND m.movement_type = 'order_sale'
    ORDER BY m.ingredient_id ASC
  LOOP
    UPDATE public.ingredients
    SET current_stock = current_stock + ABS(v_mov.signed_qty), updated_at = NOW()
    WHERE id = v_mov.ingredient_id;

    INSERT INTO public.inventory_movements (
      id, ingredient_id, shift_id, movement_type, signed_qty, unit, unit_cost_minor, ref_id, reason, created_by
    ) VALUES (
      'im-void-' || p_order_id || '-' || v_mov.ingredient_id,
      v_mov.ingredient_id, v_mov.shift_id, 'order_void_restore', ABS(v_mov.signed_qty),
      v_mov.unit, v_mov.unit_cost_minor, p_order_id, p_reason, v_actor_id
    );
  END LOOP;

  -- Reverse packaging movements
  INSERT INTO public.packaging_movements (id, shift_id, business_date_gregorian, packaging_type, movement_type, signed_qty, ref_id, note, created_by)
  SELECT
    'pm-void-' || id, shift_id, business_date_gregorian, packaging_type, 'order_void_restore', ABS(signed_qty), p_order_id, p_reason, v_actor_id
  FROM public.packaging_movements
  WHERE ref_id = p_order_id AND movement_type = 'order_sale';

  v_res := jsonb_build_object('ok', true, 'order_id', p_order_id, 'status', 'voided');
  INSERT INTO public.idempotency_keys (actor_id, client_request_id, rpc_name, response_payload)
  VALUES (v_actor_id, p_idempotency_key, 'rpc_void_order', v_res)
  ON CONFLICT (actor_id, client_request_id) DO NOTHING;

  RETURN v_res;
END;
$$;

-- --------------------------------------------------------------
-- 3. rpc_settle_adari
-- --------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rpc_settle_adari(
  p_idempotency_key TEXT,
  p_account_id TEXT,
  p_amount_minor BIGINT,
  p_payment_method TEXT DEFAULT 'Cash'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_actor_id TEXT := COALESCE((SELECT auth.jwt() ->> 'sub'), 'reconciliation');
  v_cached JSONB;
  v_acct RECORD;
  v_res JSONB;
BEGIN
  SELECT response_payload INTO v_cached
  FROM public.idempotency_keys
  WHERE actor_id = v_actor_id AND client_request_id = p_idempotency_key;
  IF v_cached IS NOT NULL THEN RETURN v_cached; END IF;

  SELECT * INTO v_acct FROM public.adari_accounts WHERE id = p_account_id FOR UPDATE;
  IF v_acct IS NULL THEN
    RAISE EXCEPTION 'ADARI_ACCOUNT_NOT_FOUND: %', p_account_id USING ERRCODE = 'P0001';
  END IF;
  IF p_amount_minor <= 0 OR p_amount_minor > v_acct.balance_minor THEN
    RAISE EXCEPTION 'INVALID_SETTLEMENT_AMOUNT: requested %, balance %', p_amount_minor, v_acct.balance_minor USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.adari_entries (id, account_id, entry_type, amount_minor, payment_method, staff_id)
  VALUES ('ae-settle-' || replace(p_idempotency_key, ' ', ''), p_account_id, 'credit', p_amount_minor, p_payment_method, v_actor_id);

  UPDATE public.adari_accounts
  SET balance_minor = balance_minor - p_amount_minor, updated_at = NOW()
  WHERE id = p_account_id;

  INSERT INTO public.financial_ledger (id, business_date_gregorian, channel, signed_amount_minor, ref_type, ref_id, created_by)
  VALUES ('fl-settle-' || replace(p_idempotency_key, ' ', ''), CURRENT_DATE, p_payment_method, p_amount_minor, 'adari_settlement', p_account_id, v_actor_id);

  v_res := jsonb_build_object('ok', true, 'account_id', p_account_id, 'remaining_balance_minor', v_acct.balance_minor - p_amount_minor);
  INSERT INTO public.idempotency_keys (actor_id, client_request_id, rpc_name, response_payload)
  VALUES (v_actor_id, p_idempotency_key, 'rpc_settle_adari', v_res)
  ON CONFLICT (actor_id, client_request_id) DO NOTHING;

  RETURN v_res;
END;
$$;

-- --------------------------------------------------------------
-- 4. rpc_close_shift
-- --------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.rpc_close_shift(
  p_idempotency_key TEXT,
  p_shift_id TEXT,
  p_counted_channels JSONB DEFAULT '{}'::jsonb,
  p_physical_packaging JSONB DEFAULT '{}'::jsonb,
  p_notes TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_actor_id TEXT := COALESCE((SELECT auth.jwt() ->> 'sub'), 'reconciliation');
  v_cached JSONB;
  v_shift RECORD;
  v_res JSONB;
BEGIN
  SELECT response_payload INTO v_cached
  FROM public.idempotency_keys
  WHERE actor_id = v_actor_id AND client_request_id = p_idempotency_key;
  IF v_cached IS NOT NULL THEN RETURN v_cached; END IF;

  SELECT * INTO v_shift FROM public.shifts WHERE id = p_shift_id FOR UPDATE;
  IF v_shift IS NULL THEN
    RAISE EXCEPTION 'SHIFT_NOT_FOUND: %', p_shift_id USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.shifts
  SET
    status = 'closed',
    closed_by = CASE WHEN EXISTS (SELECT 1 FROM public.staff_members s WHERE s.id = v_actor_id) THEN v_actor_id ELSE NULL END,
    counted_channels = COALESCE(p_counted_channels, '{}'::jsonb),
    physical_packaging = COALESCE(p_physical_packaging, '{}'::jsonb),
    notes = p_notes,
    closed_at = NOW(),
    updated_at = NOW()
  WHERE id = p_shift_id;

  v_res := jsonb_build_object('ok', true, 'shift_id', p_shift_id, 'status', 'closed');
  INSERT INTO public.idempotency_keys (actor_id, client_request_id, rpc_name, response_payload)
  VALUES (v_actor_id, p_idempotency_key, 'rpc_close_shift', v_res)
  ON CONFLICT (actor_id, client_request_id) DO NOTHING;

  RETURN v_res;
END;
$$;

-- --------------------------------------------------------------
-- 5. Stock Receipt & Adjustment RPCs (used by supabaseClient.js)
-- --------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.record_stock_receipt(
  p_receipt_id TEXT,
  p_tx_id TEXT,
  p_ingredient_id TEXT,
  p_quantity NUMERIC,
  p_unit TEXT DEFAULT NULL,
  p_purchase_price NUMERIC DEFAULT 0,
  p_total_cost NUMERIC DEFAULT 0,
  p_supplier TEXT DEFAULT NULL,
  p_purchase_date DATE DEFAULT CURRENT_DATE,
  p_expiration_date DATE DEFAULT NULL,
  p_invoice_ref TEXT DEFAULT NULL,
  p_notes TEXT DEFAULT NULL,
  p_received_by TEXT DEFAULT 'Owner'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_ing RECORD;
  v_added_recipe_qty NUMERIC(14,4);
  v_new_stock NUMERIC(14,4);
BEGIN
  SELECT * INTO v_ing FROM public.ingredients WHERE id = p_ingredient_id FOR UPDATE;
  IF v_ing IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Ingredient not found');
  END IF;

  v_added_recipe_qty := CASE
    WHEN p_unit IS NULL OR p_unit = v_ing.purchase_unit THEN p_quantity * COALESCE(v_ing.recipe_units_per_purchase_unit, 1)
    ELSE p_quantity
  END;
  v_new_stock := v_ing.current_stock + v_added_recipe_qty;

  INSERT INTO public.stock_receipts (
    id, ingredient_id, ingredient_name, quantity, unit, purchase_price, total_cost,
    supplier, purchase_date, expiration_date, invoice_ref, notes, received_by
  ) VALUES (
    p_receipt_id, p_ingredient_id, v_ing.name, p_quantity, COALESCE(p_unit, v_ing.purchase_unit),
    p_purchase_price, p_total_cost, p_supplier, COALESCE(p_purchase_date, CURRENT_DATE),
    p_expiration_date, p_invoice_ref, p_notes, p_received_by
  ) ON CONFLICT (id) DO NOTHING;

  UPDATE public.ingredients
  SET current_stock = v_new_stock,
      average_cost = CASE WHEN v_added_recipe_qty > 0 AND p_total_cost > 0 THEN ROUND(p_total_cost / v_added_recipe_qty, 4) ELSE average_cost END,
      updated_at = NOW()
  WHERE id = p_ingredient_id;

  INSERT INTO public.inventory_movements (
    id, ingredient_id, movement_type, signed_qty, unit, unit_cost_minor, stock_after, ref_id, reason, created_by
  ) VALUES (
    p_tx_id, p_ingredient_id, 'receipt', v_added_recipe_qty, v_ing.recipe_unit,
    ROUND(COALESCE(p_purchase_price, 0) * 100)::BIGINT, v_new_stock, p_receipt_id, p_notes, p_received_by
  ) ON CONFLICT (id) DO NOTHING;

  RETURN jsonb_build_object('ok', true, 'stock_after', v_new_stock);
END;
$$;

CREATE OR REPLACE FUNCTION public.record_stock_adjustment(
  p_tx_id TEXT,
  p_ingredient_id TEXT,
  p_type TEXT,
  p_qty NUMERIC,
  p_sign INTEGER,
  p_reason TEXT,
  p_note TEXT DEFAULT NULL,
  p_staff_name TEXT DEFAULT 'Owner',
  p_tx_date DATE DEFAULT CURRENT_DATE,
  p_allow_negative BOOLEAN DEFAULT true
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_ing RECORD;
  v_signed NUMERIC(14,4);
  v_new_stock NUMERIC(14,4);
BEGIN
  SELECT * INTO v_ing FROM public.ingredients WHERE id = p_ingredient_id FOR UPDATE;
  IF v_ing IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Ingredient not found');
  END IF;

  v_signed := ABS(p_qty) * CASE WHEN p_sign >= 0 THEN 1 ELSE -1 END;
  v_new_stock := v_ing.current_stock + v_signed;

  IF NOT p_allow_negative AND v_new_stock < 0 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'INSUFFICIENT_STOCK');
  END IF;

  UPDATE public.ingredients SET current_stock = v_new_stock, updated_at = NOW() WHERE id = p_ingredient_id;

  INSERT INTO public.inventory_movements (
    id, ingredient_id, movement_type, signed_qty, unit, stock_after, reason, created_by
  ) VALUES (
    p_tx_id, p_ingredient_id,
    CASE WHEN lower(COALESCE(p_type, '')) LIKE '%waste%' THEN 'waste' ELSE 'adjustment' END,
    v_signed, v_ing.recipe_unit, v_new_stock, COALESCE(p_reason, p_note), p_staff_name
  ) ON CONFLICT (id) DO NOTHING;

  RETURN jsonb_build_object('ok', true, 'stock_after', v_new_stock);
END;
$$;

-- --------------------------------------------------------------
-- 6. Service-only Staff PIN Verification (called by pin-login Edge Function)
-- --------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.verify_staff_pin(
  p_role TEXT,
  p_pin TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_rec RECORD;
BEGIN
  SELECT sm.id, sm.full_name, sm.role, sc.pin_hash, sc.failed_attempts, sc.locked_until
  INTO v_rec
  FROM public.staff_members sm
  JOIN public.staff_credentials sc ON sc.staff_id = sm.id
  WHERE sm.role = p_role AND sm.is_active = true
  LIMIT 1;

  IF v_rec IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'INVALID_CREDENTIALS');
  END IF;

  IF v_rec.locked_until IS NOT NULL AND v_rec.locked_until > NOW() THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', 'LOCKED',
      'retry_after_sec', GREATEST(1, CEIL(EXTRACT(EPOCH FROM (v_rec.locked_until - NOW())))::INTEGER)
    );
  END IF;

  IF v_rec.pin_hash = extensions.crypt(COALESCE(p_pin, ''), v_rec.pin_hash) THEN
    UPDATE public.staff_credentials
    SET failed_attempts = 0, locked_until = NULL, updated_at = NOW()
    WHERE staff_id = v_rec.id;

    RETURN jsonb_build_object(
      'ok', true,
      'staff_id', v_rec.id,
      'full_name', v_rec.full_name,
      'role', v_rec.role
    );
  END IF;

  UPDATE public.staff_credentials
  SET
    failed_attempts = failed_attempts + 1,
    locked_until = CASE WHEN failed_attempts + 1 >= 5 THEN NOW() + INTERVAL '60 seconds' ELSE NULL END,
    updated_at = NOW()
  WHERE staff_id = v_rec.id;

  RETURN jsonb_build_object('ok', false, 'error', 'INVALID_CREDENTIALS');
END;
$$;

REVOKE ALL ON FUNCTION public.verify_staff_pin(TEXT, TEXT) FROM PUBLIC, anon, authenticated;

-- --------------------------------------------------------------
-- 7. Scheduled Idempotency Cleanup (pg_cron when available)
-- --------------------------------------------------------------
DO $do$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_extension WHERE extname = 'pg_cron') THEN
    PERFORM cron.schedule(
      'purge_old_idempotency_keys',
      '0 3 * * *',
      $cron$DELETE FROM public.idempotency_keys WHERE created_at < NOW() - INTERVAL '7 days';$cron$
    );
  END IF;
END;
$do$;
