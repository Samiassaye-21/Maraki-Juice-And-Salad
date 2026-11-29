-- ==============================================================
-- MARAKI JUICE & SALAD - SUPABASE DATABASE SCHEMA
-- Free PostgreSQL Backend for Counter POS & Admin Management
-- ==============================================================

-- 1. Enable UUID Extension (optional utility)
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 2. Menu Items Table (100% Takeaway Food Items)
CREATE TABLE IF NOT EXISTS public.menu_items (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    english_name TEXT,
    category TEXT,
    menu_type TEXT NOT NULL DEFAULT 'Food' CHECK (menu_type IN ('Juice', 'Food')),
    price NUMERIC NOT NULL CHECK (price >= 0),
    home_price NUMERIC,
    original_price NUMERIC,
    container_type TEXT NOT NULL DEFAULT 'box' CHECK (container_type IN ('cup', 'box')),
    is_available BOOLEAN DEFAULT true,
    emoji TEXT,
    image_url TEXT,
    description TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

ALTER TABLE public.menu_items ADD COLUMN IF NOT EXISTS home_price NUMERIC;
ALTER TABLE public.menu_items ADD COLUMN IF NOT EXISTS original_price NUMERIC;

-- 3. Orders Table
CREATE TABLE IF NOT EXISTS public.orders (
    id TEXT PRIMARY KEY,
    shift TEXT NOT NULL CHECK (shift IN ('Day Shift', 'Night Shift')),
    staff_name TEXT NOT NULL,
    waiter_name TEXT,
    ethiopian_date TEXT,
    channel TEXT NOT NULL CHECK (channel IN ('In-Store', 'BEU Delivery')),
    order_type TEXT DEFAULT 'Takeaway' CHECK (order_type IN ('Takeaway', 'Home')),
    beu_order_id TEXT,
    payment_method TEXT NOT NULL CHECK (payment_method IN ('Cash', 'Telebirr', 'CBE Birr', 'Adari', 'BEU Account', 'Kitchen Dispatch')),
    total_amount NUMERIC NOT NULL CHECK (total_amount >= 0),
    cups_used INTEGER DEFAULT 0 CHECK (cups_used >= 0),
    boxes_used INTEGER DEFAULT 0 CHECK (boxes_used >= 0),
    items JSONB NOT NULL DEFAULT '[]'::jsonb,
    status TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS status TEXT;

-- 4. Adari (አዳሪ) Customer Credit Ledger
CREATE TABLE IF NOT EXISTS public.adari_ledger (
    id TEXT PRIMARY KEY,
    customer_name TEXT NOT NULL,
    phone TEXT,
    amount NUMERIC NOT NULL CHECK (amount >= 0),
    status TEXT DEFAULT 'unpaid' CHECK (status IN ('unpaid', 'paid')),
    order_id TEXT REFERENCES public.orders(id) ON DELETE SET NULL,
    items JSONB DEFAULT '[]'::jsonb,
    settled_at TIMESTAMP WITH TIME ZONE,
    settled_method TEXT CHECK (settled_method IS NULL OR settled_method IN ('Cash', 'Telebirr', 'CBE Birr')),
    settled_by TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 5. Expenses Table (Emergency Shop & Bulk Raw Materials)
CREATE TABLE IF NOT EXISTS public.expenses (
    id TEXT PRIMARY KEY,
    shift TEXT,
    staff_name TEXT,
    expense_type TEXT NOT NULL CHECK (expense_type IN ('urgent_shop', 'bulk_raw_material')),
    title TEXT NOT NULL,
    amount NUMERIC NOT NULL CHECK (amount >= 0),
    category TEXT DEFAULT 'General',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 6. Packaging Audits Table (Cup & Box Reconciliation)
CREATE TABLE IF NOT EXISTS public.packaging_audits (
    id TEXT PRIMARY KEY,
    shift TEXT NOT NULL,
    audit_date DATE DEFAULT CURRENT_DATE,
    opening_cups INTEGER DEFAULT 0,
    opening_boxes INTEGER DEFAULT 0,
    cups_sold INTEGER DEFAULT 0,
    boxes_sold INTEGER DEFAULT 0,
    waste_cups INTEGER DEFAULT 0,
    waste_boxes INTEGER DEFAULT 0,
    closing_cups_physical INTEGER,
    closing_boxes_physical INTEGER,
    discrepancy_cups INTEGER GENERATED ALWAYS AS (opening_cups - cups_sold - waste_cups - COALESCE(closing_cups_physical, 0)) STORED,
    discrepancy_boxes INTEGER GENERATED ALWAYS AS (opening_boxes - boxes_sold - waste_boxes - COALESCE(closing_boxes_physical, 0)) STORED,
    audited_by TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 7. App State Key-Value Sync Table (Settings, Plans, Settlements, Inventory, Reminders)
CREATE TABLE IF NOT EXISTS public.app_state (
    key TEXT PRIMARY KEY,
    value JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 8. Row Level Security (RLS) - Public read & write for fast POS operations
ALTER TABLE public.menu_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.adari_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.packaging_audits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.app_state ENABLE ROW LEVEL SECURITY;

-- Allow read & write access for authenticated & anonymous shop clients
CREATE POLICY "Public read menu items" ON public.menu_items FOR SELECT USING (true);
CREATE POLICY "Public insert/update menu items" ON public.menu_items FOR ALL USING (true);

CREATE POLICY "Public read orders" ON public.orders FOR SELECT USING (true);
CREATE POLICY "Public insert orders" ON public.orders FOR INSERT WITH CHECK (true);
CREATE POLICY "Public update orders" ON public.orders FOR UPDATE USING (true);
CREATE POLICY "Public delete orders" ON public.orders FOR DELETE USING (true);

CREATE POLICY "Public read adari" ON public.adari_ledger FOR SELECT USING (true);
CREATE POLICY "Public insert/update adari" ON public.adari_ledger FOR ALL USING (true);

CREATE POLICY "Public read expenses" ON public.expenses FOR SELECT USING (true);
CREATE POLICY "Public insert/update/delete expenses" ON public.expenses FOR ALL USING (true);

CREATE POLICY "Public read packaging audits" ON public.packaging_audits FOR SELECT USING (true);
CREATE POLICY "Public insert/update/delete packaging audits" ON public.packaging_audits FOR ALL USING (true);

CREATE POLICY "Public read app_state" ON public.app_state FOR SELECT USING (true);
CREATE POLICY "Public write app_state" ON public.app_state FOR ALL USING (true);

-- 8. Seed Official 16 Takeaway Food Menu Items
INSERT INTO public.menu_items (id, name, english_name, category, menu_type, price, container_type, is_available, emoji, image_url, description)
VALUES 
    ('m1', 'ማራኪ ኮምቦ ሳላድ', 'Maraki Combo Salad', 'Salad', 'Food', 430, 'box', true, '🥗✨', '/menu-images/m1.jpg', 'የተሟላ ማራኪ ኮምቦ ሳላድ በአቮካዶ፣ ዶሮና ትኩስ አትክልት'),
    ('m2', 'ሳላድ', 'Salad', 'Salad', 'Food', 320, 'box', true, '🥗', '/menu-images/m2.jpg', 'ትኩስ ሰላጣ ከአትክልትና ድሬሲንግ ጋር'),
    ('m3', 'ፓስታ በሳላድ', 'Pasta with Salad', 'Pasta & Rice', 'Food', 320, 'box', true, '🍝🥗', '/menu-images/m3.jpg', 'ጣፋጭ የተቀቀለ ፓስታ ከትኩስ ሰላጣ ጋር'),
    ('m4', 'ሩዝ በሳላድ', 'Rice with Salad', 'Pasta & Rice', 'Food', 320, 'box', true, '🍚🥗', '/menu-images/m4.jpg', 'ጥሩ ተደርጎ የተዘጋጀ ሩዝ ከሰላጣ ጋር'),
    ('m5', 'ፓስታ በአትክልት', 'Pasta with Vegetables', 'Pasta & Rice', 'Food', 320, 'box', true, '🍝🥦', '/menu-images/m5.jpg', 'ፓስታ ከተለያዩ ትኩስ አትክልቶች ጋር'),
    ('m6', 'ሩዝ በአትክልት', 'Rice with Vegetables', 'Pasta & Rice', 'Food', 320, 'box', true, '🍚🥕', '/menu-images/m6.jpg', 'በካሮት፣ አተርና ጥቅል ጎመን የተዘጋጀ አትክልት ሩዝ'),
    ('m7', 'ፓስታ በእንቁላል', 'Pasta with Egg', 'Pasta & Rice', 'Food', 320, 'box', true, '🍝🥚', '/menu-images/m7.jpg', 'ፓስታ በእንቁላል ተዘጋጅቶ የቀረበ'),
    ('m8', 'ሩዝ በእንቁላል', 'Rice with Egg', 'Pasta & Rice', 'Food', 320, 'box', true, '🍚🥚', '/menu-images/m8.jpg', 'በእንቁላል የተጠበሰ ጣፋጭ ሩዝ'),
    ('m9', 'እንቁላል ፍርፍር', 'Egg Firfir', 'Eggs & Firfir', 'Food', 230, 'box', true, '🍳', '/menu-images/m9.jpg', 'በባህላዊ መንገድ በሽንኩርትና ቃሪያ የተዘጋጀ እንቁላል ፍርፍር'),
    ('m10', 'እንቁላል ስልስ', 'Egg Sils', 'Eggs & Firfir', 'Food', 230, 'box', true, '🍳🍅', '/menu-images/m10.jpg', 'በጣፋጭ የቲማቲም ስልስ የተሰራ ትኩስ እንቁላል'),
    ('m11', 'እንቁላል ሳንድዊች', 'Egg Sandwich', 'Sandwiches', 'Food', 120, 'box', true, '🥪🥚', '/menu-images/m11.jpg', 'ትኩስ የእንቁላል ሳንድዊች በሰላጣና ቲማቲም'),
    ('m12', 'አትክልት ሳንድዊች', 'Vegetable Sandwich', 'Sandwiches', 'Food', 100, 'box', true, '🥪🥑', '/menu-images/m12.jpg', 'በአቮካዶና ትኩስ አትክልት የተዘጋጀ ሳንድዊች'),
    ('m13', 'ፍሩት ፓንች', 'Fruit Punch', 'Salad', 'Food', 320, 'box', true, '🍍🥭', '/menu-images/m13.jpg', 'ማንጎ፣ ፓፓያ፣ አናናስና ሙዝ በማር የተዘጋጀ የፍራፍሬ ቦውል'),
    ('m14', 'ፍርፍር', 'Firfir', 'Eggs & Firfir', 'Food', 200, 'box', true, '🥘', '/menu-images/m14.jpg', 'በበርበሬና ቅመማቅመም የተዘጋጀ የእንጀራ ፍርፍር'),
    ('m15', 'ፓስታ በስጎ', 'Pasta with Sugo', 'Pasta & Rice', 'Food', 200, 'box', true, '🍝🍅', '/menu-images/m3.jpg', 'በልዩ የቲማቲም ስጎ የተሰራ ትኩስ ፓስታ'),
    ('m16', 'ቴስቲሶያ', 'Tasty Soya', 'Eggs & Firfir', 'Food', 200, 'box', true, '🍲🌱', '/menu-images/m16.jpg', 'በጥሩ ቅመም የተዘጋጀ ጣፋጭ የአኩሪ አተር ወጥ (ቴስቲሶያ)')
ON CONFLICT (id) DO UPDATE 
SET name = EXCLUDED.name,
    english_name = EXCLUDED.english_name,
    category = EXCLUDED.category,
    price = EXCLUDED.price,
    container_type = EXCLUDED.container_type,
    image_url = EXCLUDED.image_url,
    description = EXCLUDED.description;

-- 9. General Ingredient & Stock Management Schema (Normalized Companion Tables)
-- Active clients also sync seamlessly via app_state keys: maraki_ingredients_v1, maraki_recipes_v1, maraki_ingredient_txns_v1
CREATE TABLE IF NOT EXISTS public.ingredients (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    english_name TEXT,
    category TEXT DEFAULT 'General',
    purchase_unit TEXT NOT NULL DEFAULT 'kg',
    recipe_unit TEXT NOT NULL DEFAULT 'g',
    recipe_units_per_purchase_unit NUMERIC NOT NULL DEFAULT 1000,
    initial_stock NUMERIC DEFAULT 0,
    min_stock_level NUMERIC DEFAULT 0,
    reorder_level NUMERIC DEFAULT 0,
    target_stock_level NUMERIC DEFAULT 0,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.product_recipes (
    product_id TEXT PRIMARY KEY REFERENCES public.menu_items(id) ON DELETE CASCADE,
    yield_unit TEXT NOT NULL DEFAULT 'order',
    ingredients JSONB NOT NULL DEFAULT '[]'::jsonb,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.inventory_transactions (
    id TEXT PRIMARY KEY,
    type TEXT NOT NULL,
    ingredient_id TEXT NOT NULL,
    qty NUMERIC NOT NULL,
    signed_qty NUMERIC NOT NULL,
    unit TEXT NOT NULL,
    cost NUMERIC DEFAULT 0,
    supplier TEXT,
    staff_name TEXT,
    order_id TEXT,
    reason TEXT,
    note TEXT,
    tx_date DATE DEFAULT CURRENT_DATE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);


ALTER TABLE public.ingredients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_recipes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_transactions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public read/write ingredients" ON public.ingredients FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Public read/write product_recipes" ON public.product_recipes FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Public read/write inventory_transactions" ON public.inventory_transactions FOR ALL USING (true) WITH CHECK (true);

-- 10. Seed Official 8 Juice Menu Items
INSERT INTO public.menu_items (id, name, english_name, category, menu_type, price, container_type, is_available, emoji, image_url, description)
VALUES
    ('j1', 'ማራኪ ስፔሻል ጁስ', 'Maraki Special Mixed Juice', 'Juices', 'Juice', 180, 'cup', true, '🥤✨', '/menu-images/j1.jpg', 'በአቮካዶ፣ ማንጎ፣ ፓፓያና ብርቱካን የተዘጋጀ ልዩ ማራኪ ስፔሻል ጁስ'),
    ('j2', 'ስፕሪስ ጁስ', 'Spris Juice (Layered)', 'Juices', 'Juice', 150, 'cup', true, '🍹', '/menu-images/j2.jpg', 'ጣፋጭ የማንጎና አቮካዶ ባለሁለት ቀለም ስፕሪስ'),
    ('j3', 'አቮካዶ ጁስ', 'Avocado Juice', 'Juices', 'Juice', 140, 'cup', true, '🥑🥤', '/menu-images/m1.jpg', 'ወፍራም ትኩስ አቮካዶ በሎሚና በቪምቶ'),
    ('j4', 'ማንጎ ጁስ', 'Mango Juice', 'Juices', 'Juice', 150, 'cup', true, '🥭🥤', '/menu-images/j4.jpg', 'የሀዋሳ የተመረጠ ትኩስና ጣፋጭ ማንጎ ጁስ'),
    ('j5', 'ፓፓያ ጁስ', 'Papaya Juice', 'Juices', 'Juice', 130, 'cup', true, '🍈🥤', '/menu-images/j5.jpg', 'በሎሚና በበረዶ የተዘጋጀ ትኩስ ፓፓያ ጁስ'),
    ('j6', 'ብርቱካን ጁስ', 'Fresh Orange Juice', 'Juices', 'Juice', 160, 'cup', true, '🍊🥤', '/menu-images/j6.jpg', '100% ንፁህ የተጨመቀ የብርቱካን ጭማቂ'),
    ('j7', 'ሐባብ ጁስ', 'Watermelon Juice', 'Juices', 'Juice', 140, 'cup', true, '🍉🥤', '/menu-images/j7.jpg', 'ትኩስ የበጋ ቀዝቃዛ የሐባብ ጭማቂ'),
    ('j8', 'አናናስ ጁስ', 'Pineapple Juice', 'Juices', 'Juice', 150, 'cup', true, '🍍🥤', '/menu-images/j8.jpg', 'የተመረጠ ትኩስ አናናስ በበረዶ')
ON CONFLICT (id) DO UPDATE
SET name = EXCLUDED.name,
    english_name = EXCLUDED.english_name,
    category = EXCLUDED.category,
    menu_type = EXCLUDED.menu_type,
    price = EXCLUDED.price,
    container_type = EXCLUDED.container_type,
    image_url = EXCLUDED.image_url,
    description = EXCLUDED.description;

-- 11. Extended Ingredient Inventory v2 Columns, Normalized Recipe Ingredients, Stock Receipts, Settings & Transactional RPCs
ALTER TABLE public.ingredients ADD COLUMN IF NOT EXISTS sku TEXT;
ALTER TABLE public.ingredients ADD COLUMN IF NOT EXISTS emoji TEXT DEFAULT '📦';
ALTER TABLE public.ingredients ADD COLUMN IF NOT EXISTS description TEXT;
ALTER TABLE public.ingredients ADD COLUMN IF NOT EXISTS current_stock NUMERIC(14,4) NOT NULL DEFAULT 0;
ALTER TABLE public.ingredients ADD COLUMN IF NOT EXISTS max_stock_level NUMERIC(14,4);
ALTER TABLE public.ingredients ADD COLUMN IF NOT EXISTS average_cost NUMERIC(14,4) NOT NULL DEFAULT 0;
ALTER TABLE public.ingredients ADD COLUMN IF NOT EXISTS supplier TEXT;
ALTER TABLE public.ingredients ADD COLUMN IF NOT EXISTS storage_location TEXT;
ALTER TABLE public.ingredients ADD COLUMN IF NOT EXISTS expiration_date DATE;
ALTER TABLE public.ingredients ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'INACTIVE'));
ALTER TABLE public.ingredients ADD COLUMN IF NOT EXISTS yield_cups_per_unit NUMERIC(10,4);
ALTER TABLE public.ingredients ADD COLUMN IF NOT EXISTS conversion_note TEXT;
ALTER TABLE public.ingredients ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW();

CREATE UNIQUE INDEX IF NOT EXISTS idx_ingredients_sku_unique
    ON public.ingredients (LOWER(sku))
    WHERE sku IS NOT NULL AND sku <> '';

ALTER TABLE public.product_recipes ADD COLUMN IF NOT EXISTS product_name TEXT;
ALTER TABLE public.product_recipes ADD COLUMN IF NOT EXISTS notes TEXT;
ALTER TABLE public.product_recipes ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE public.product_recipes ADD COLUMN IF NOT EXISTS updated_by TEXT;

CREATE TABLE IF NOT EXISTS public.recipe_ingredients (
    id TEXT PRIMARY KEY,
    product_id TEXT NOT NULL REFERENCES public.menu_items(id) ON DELETE CASCADE,
    ingredient_id TEXT NOT NULL REFERENCES public.ingredients(id) ON DELETE CASCADE,
    qty_per_serving NUMERIC(14,4) NOT NULL CHECK (qty_per_serving >= 0),
    unit TEXT NOT NULL,
    wastage_pct NUMERIC(6,2) NOT NULL DEFAULT 0 CHECK (wastage_pct >= 0 AND wastage_pct <= 100),
    is_mandatory BOOLEAN NOT NULL DEFAULT true,
    notes TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(product_id, ingredient_id)
);

CREATE TABLE IF NOT EXISTS public.stock_receipts (
    id TEXT PRIMARY KEY,
    ingredient_id TEXT NOT NULL REFERENCES public.ingredients(id) ON DELETE CASCADE,
    ingredient_name TEXT NOT NULL,
    quantity NUMERIC(14,4) NOT NULL CHECK (quantity > 0),
    unit TEXT NOT NULL,
    purchase_price NUMERIC(14,4) NOT NULL DEFAULT 0 CHECK (purchase_price >= 0),
    total_cost NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (total_cost >= 0),
    supplier TEXT,
    purchase_date DATE NOT NULL DEFAULT CURRENT_DATE,
    expiration_date DATE,
    invoice_ref TEXT,
    notes TEXT,
    received_by TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

ALTER TABLE public.inventory_transactions ADD COLUMN IF NOT EXISTS ingredient_name TEXT;
ALTER TABLE public.inventory_transactions ADD COLUMN IF NOT EXISTS stock_before NUMERIC(14,4);
ALTER TABLE public.inventory_transactions ADD COLUMN IF NOT EXISTS stock_after NUMERIC(14,4);
ALTER TABLE public.inventory_transactions ADD COLUMN IF NOT EXISTS unit_cost NUMERIC(14,4) DEFAULT 0;
ALTER TABLE public.inventory_transactions ADD COLUMN IF NOT EXISTS purchase_id TEXT REFERENCES public.stock_receipts(id) ON DELETE SET NULL;
ALTER TABLE public.inventory_transactions ADD COLUMN IF NOT EXISTS reference_code TEXT;
ALTER TABLE public.inventory_transactions ADD COLUMN IF NOT EXISTS order_status_at_tx TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS idx_inv_tx_order_idempotent
    ON public.inventory_transactions (order_id, ingredient_id, type)
    WHERE order_id IS NOT NULL AND type IN ('ORDER_CONSUMPTION', 'order_sale', 'REVERSAL', 'order_reversal');

CREATE TABLE IF NOT EXISTS public.inventory_settings (
    id TEXT PRIMARY KEY DEFAULT 'default',
    allow_negative_stock BOOLEAN NOT NULL DEFAULT false,
    insufficient_stock_policy TEXT NOT NULL DEFAULT 'warn_and_allow' CHECK (insufficient_stock_policy IN ('warn_and_allow', 'block_order', 'silent')),
    auto_sync_menu_availability BOOLEAN NOT NULL DEFAULT false,
    expiring_soon_days INTEGER NOT NULL DEFAULT 5 CHECK (expiring_soon_days >= 0),
    updated_by TEXT,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

ALTER TABLE public.recipe_ingredients ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public read/write recipe_ingredients" ON public.recipe_ingredients FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Public read/write stock_receipts" ON public.stock_receipts FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "Public read/write inventory_settings" ON public.inventory_settings FOR ALL USING (true) WITH CHECK (true);
