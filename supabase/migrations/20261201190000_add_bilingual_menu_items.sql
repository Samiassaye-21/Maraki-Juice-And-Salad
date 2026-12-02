-- ==============================================================
-- 20261201190000_add_bilingual_menu_items.sql
-- Idempotent seed for 5 new bilingual (Amharic + English) menu items.
-- NOTE: Confirm/adjust final ETB prices before running or in Owner Menu tab.
-- ==============================================================

INSERT INTO public.menu_items (
  id,
  name,
  english_name,
  category,
  menu_type,
  price,
  price_minor,
  container_type,
  is_available,
  emoji,
  image_url,
  description
) VALUES
  (
    'm17',
    'የፍስክ ሰላጣ',
    'Non-Fasting Salad',
    'Salad',
    'Food',
    380,   -- TODO: confirm final ETB price
    38000, -- TODO: confirm final ETB price * 100 (santim)
    'box',
    true,
    '🥗🍗',
    '/menu-images/m1.jpg',
    'የፍስክ ሰላጣ በትኩስ አትክልትና ፕሮቲን'
  ),
  (
    'm18',
    'የፍስክ ሰላጣ በሩዝ',
    'Non-Fasting Salad with Rice',
    'Salad',
    'Food',
    400,   -- TODO: confirm final ETB price
    40000, -- TODO: confirm final ETB price * 100 (santim)
    'box',
    true,
    '🍚🍗',
    '/menu-images/m4.jpg',
    'የፍስክ ሰላጣ ከሩዝ ጋር'
  ),
  (
    'm19',
    'የሀብሀብ ቁርጥ',
    'Watermelon Slices',
    'Fresh Fruits / Kurt',
    'Food',
    170,   -- TODO: confirm final ETB price
    17000, -- TODO: confirm final ETB price * 100 (santim)
    'box',
    true,
    '🍉',
    '/menu-images/m13.jpg',
    'ትኩስ የተቆረጠ የሀብሀብ ቁርጥ'
  ),
  (
    'm20',
    'የፓፓያ ቁርጥ',
    'Papaya Kurt',
    'Fresh Fruits / Kurt',
    'Food',
    170,   -- TODO: confirm final ETB price
    17000, -- TODO: confirm final ETB price * 100 (santim)
    'box',
    true,
    '🥭',
    '/menu-images/m13.jpg',
    'ትኩስ የተቆረጠ የፓፓያ ቁርጥ'
  ),
  (
    'm21',
    'አትክልት',
    'Atkelt',
    'Fasting / Veggie Meals',
    'Food',
    200,   -- TODO: confirm final ETB price
    20000, -- TODO: confirm final ETB price * 100 (santim)
    'box',
    true,
    '🥬🥕',
    '/menu-images/m6.jpg',
    'የጾም ትኩስ አትክልት ምግብ'
  )
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  english_name = EXCLUDED.english_name,
  category = EXCLUDED.category,
  menu_type = EXCLUDED.menu_type,
  price = EXCLUDED.price,
  price_minor = EXCLUDED.price_minor,
  container_type = EXCLUDED.container_type,
  is_available = EXCLUDED.is_available,
  emoji = EXCLUDED.emoji,
  image_url = EXCLUDED.image_url,
  description = EXCLUDED.description,
  updated_at = NOW();

