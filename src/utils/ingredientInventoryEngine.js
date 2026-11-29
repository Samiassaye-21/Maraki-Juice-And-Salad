import { dbService, isSupabaseConfigured } from '../lib/supabaseClient.js';
import { getOrderIsoDate, toLocalIsoDate } from './reconciliationHelpers.js';

export const INGREDIENTS_STORAGE_KEY = 'maraki_ingredients_v1';
export const RECIPES_STORAGE_KEY = 'maraki_recipes_v1';
export const INGREDIENT_TXNS_STORAGE_KEY = 'maraki_ingredient_txns_v1';
export const STOCK_RECEIPTS_STORAGE_KEY = 'maraki_stock_receipts_v1';
export const INVENTORY_SETTINGS_STORAGE_KEY = 'maraki_inventory_settings_v1';
export const INVENTORY_SEEDED_V2_KEY = 'maraki_inventory_v2_seeded';

export const INVENTORY_CATEGORIES = [
  'Fruits',
  'Vegetables',
  'Grains and cereals',
  'Dairy products',
  'Eggs',
  'Meat and other proteins',
  'Cooking ingredients',
  'Oils and spices',
  'Prepared ingredients',
  'Other supplies'
];

export const ALL_UNITS = [
  'kg',
  'g',
  'L',
  'ml',
  'piece',
  'cup',
  'portion',
  'pack',
  'bottle',
  'g (cooked)',
  'tbsp'
];

export const PURCHASE_UNITS = ['kg', 'g', 'L', 'ml', 'piece', 'cup', 'portion', 'pack', 'bottle'];
export const RECIPE_UNITS = ['g', 'kg', 'ml', 'L', 'piece', 'cup', 'portion', 'pack', 'bottle', 'g (cooked)', 'tbsp'];

export const DEFAULT_INVENTORY_SETTINGS = {
  id: 'default',
  allowNegativeStock: false,
  insufficientStockPolicy: 'warn_and_allow', // 'warn_and_allow' | 'block_order' | 'silent'
  autoSyncMenuAvailability: false,
  expiringSoonDays: 5
};

export const ADJUSTMENT_TRANSACTION_TYPES = [
  { id: 'WASTAGE', label: 'Preparation Wastage (− Deduct)', sign: -1, category: 'waste' },
  { id: 'DAMAGE', label: 'Damaged / Spoiled Stock (− Deduct)', sign: -1, category: 'waste' },
  { id: 'EXPIRATION', label: 'Expired Disposal (− Deduct)', sign: -1, category: 'waste' },
  { id: 'RETURN', label: 'Returned Stock (+ Add Back)', sign: 1, category: 'adj' },
  { id: 'MANUAL_ADJUSTMENT_ADD', label: 'Manual Count Correction (+ Add)', sign: 1, category: 'adj' },
  { id: 'MANUAL_ADJUSTMENT_SUB', label: 'Manual Count Correction (− Deduct)', sign: -1, category: 'adj' }
];

/**
 * Starter Ingredient Catalog (No Pasta by default — Admin can add/edit any ingredient anytime).
 */
export const DEFAULT_INGREDIENTS = [
  {
    id: 'ing-avocado',
    sku: 'ING-AVO',
    name: 'አቮካዶ (Avocado)',
    englishName: 'Avocado',
    emoji: '🥑',
    category: 'Fruits',
    purchaseUnit: 'kg',
    recipeUnit: 'g',
    recipeUnitsPerPurchaseUnit: 1000,
    yieldCupsPerUnit: 2,
    initialStock: 0,
    currentStock: 0,
    minStockLevel: 5,
    reorderLevel: 2.5,
    maxStockLevel: 120,
    targetStockLevel: 20,
    averageCost: 0,
    supplier: '',
    storageLocation: 'Fruit Crates / Cooler',
    expirationDate: '',
    status: 'ACTIVE',
    description: 'Fresh avocado for juices, salads & sandwiches',
    conversionNote: 'Avg 2 cups per 1 kg (0.50 kg = 500 g per cup)'
  },
  {
    id: 'ing-papaya',
    sku: 'ING-PAP',
    name: 'ፓፓያ (Papaya)',
    englishName: 'Papaya',
    emoji: '🍈',
    category: 'Fruits',
    purchaseUnit: 'kg',
    recipeUnit: 'g',
    recipeUnitsPerPurchaseUnit: 1000,
    yieldCupsPerUnit: 3,
    initialStock: 0,
    currentStock: 0,
    minStockLevel: 5,
    reorderLevel: 2.5,
    maxStockLevel: 100,
    targetStockLevel: 20,
    averageCost: 0,
    supplier: '',
    storageLocation: 'Fruit Crates / Cooler',
    expirationDate: '',
    status: 'ACTIVE',
    description: 'Fresh ripe papaya for juices & 1250cc fruit punch boxes',
    conversionNote: 'Avg 3 cups per 1 kg (~333.33 g/cup) • 1250cc single-fruit box ≈ 600 g'
  },
  {
    id: 'ing-watermelon',
    sku: 'ING-WML',
    name: 'ሐባብ (Watermelon)',
    englishName: 'Watermelon',
    emoji: '🍉',
    category: 'Fruits',
    purchaseUnit: 'kg',
    recipeUnit: 'g',
    recipeUnitsPerPurchaseUnit: 1000,
    yieldCupsPerUnit: 2.2,
    initialStock: 0,
    currentStock: 0,
    minStockLevel: 5,
    reorderLevel: 3,
    maxStockLevel: 120,
    targetStockLevel: 25,
    averageCost: 0,
    supplier: '',
    storageLocation: 'Fruit Crates / Cooler',
    expirationDate: '',
    status: 'ACTIVE',
    description: 'Fresh watermelon for juice & 1250cc fruit punch boxes',
    conversionNote: 'Avg ~450 g/cup • 1250cc single-fruit box ≈ 650 g raw'
  },
  {
    id: 'ing-mango',
    sku: 'ING-MAN',
    name: 'ማንጎ (Mango)',
    englishName: 'Mango',
    emoji: '🥭',
    category: 'Fruits',
    purchaseUnit: 'kg',
    recipeUnit: 'g',
    recipeUnitsPerPurchaseUnit: 1000,
    yieldCupsPerUnit: 2.5,
    initialStock: 0,
    currentStock: 0,
    minStockLevel: 4,
    reorderLevel: 2,
    maxStockLevel: 80,
    targetStockLevel: 15,
    averageCost: 0,
    supplier: '',
    storageLocation: 'Fruit Crates',
    expirationDate: '',
    status: 'ACTIVE',
    description: 'Fresh mango for juice & spris',
    conversionNote: 'Avg 2.5 cups per 1 kg (0.40 kg = 400 g per cup)'
  },
  {
    id: 'ing-rice',
    sku: 'ING-RIC',
    name: 'ሩዝ (Rice)',
    englishName: 'Rice',
    emoji: '🍚',
    category: 'Grains and cereals',
    purchaseUnit: 'kg',
    recipeUnit: 'kg',
    recipeUnitsPerPurchaseUnit: 1,
    yieldCupsPerUnit: 5,
    initialStock: 0,
    currentStock: 0,
    minStockLevel: 5,
    reorderLevel: 3,
    maxStockLevel: 100,
    targetStockLevel: 25,
    averageCost: 0,
    supplier: '',
    storageLocation: 'Dry Store',
    expirationDate: '',
    status: 'ACTIVE',
    description: 'Dry rice used across Rice Salad, Chofan & Veg Rice',
    conversionNote: 'Avg ~5 orders per 1 kg raw rice (0.15–0.20 kg/order)'
  },
  {
    id: 'ing-salad',
    sku: 'ING-SAL',
    name: 'ሳላድ (Salad)',
    englishName: 'Salad',
    emoji: '🥗',
    category: 'Prepared ingredients',
    purchaseUnit: 'kg',
    recipeUnit: 'g',
    recipeUnitsPerPurchaseUnit: 1000,
    yieldCupsPerUnit: 4,
    initialStock: 0,
    currentStock: 0,
    minStockLevel: 3,
    reorderLevel: 1.5,
    maxStockLevel: 40,
    targetStockLevel: 12,
    averageCost: 0,
    supplier: '',
    storageLocation: 'Prep Chiller',
    expirationDate: '',
    status: 'ACTIVE',
    description: 'Centralized salad stock (kg) shared across Salad, Combo Salad & Rice Salad',
    conversionNote: '1 kg = 1,000 g (Avg ~4 servings per 1 kg: ~250 g Salad, ~180 g Rice Salad)'
  },
  {
    id: 'ing-vegetables',
    sku: 'ING-VEG',
    name: 'አትክልት (Mixed Vegetables)',
    englishName: 'Vegetables',
    emoji: '🥬',
    category: 'Vegetables',
    purchaseUnit: 'kg',
    recipeUnit: 'kg',
    recipeUnitsPerPurchaseUnit: 1,
    yieldCupsPerUnit: null,
    initialStock: 0,
    currentStock: 0,
    minStockLevel: 3,
    reorderLevel: 1.5,
    maxStockLevel: 50,
    targetStockLevel: 12,
    averageCost: 0,
    supplier: '',
    storageLocation: 'Vegetable Chiller',
    expirationDate: '',
    status: 'ACTIVE',
    description: 'Fresh mixed vegetables for rice dishes & sandwiches',
    conversionNote: '1 kg = 1,000 g'
  },
  {
    id: 'ing-eggs',
    sku: 'ING-EGG',
    name: 'እንቁላል (Eggs)',
    englishName: 'Eggs',
    emoji: '🥚',
    category: 'Eggs',
    purchaseUnit: 'piece',
    recipeUnit: 'piece',
    recipeUnitsPerPurchaseUnit: 1,
    yieldCupsPerUnit: null,
    initialStock: 0,
    currentStock: 0,
    minStockLevel: 24,
    reorderLevel: 12,
    maxStockLevel: 300,
    targetStockLevel: 90,
    averageCost: 0,
    supplier: '',
    storageLocation: 'Cool Dry Shelf',
    expirationDate: '',
    status: 'ACTIVE',
    description: 'Fresh eggs for Egg Chofan, Firfir, Sandwiches & Salads',
    conversionNote: '1 piece = 1 egg'
  },
  {
    id: 'ing-oil',
    sku: 'ING-OIL',
    name: 'ዘይት (Cooking Oil)',
    englishName: 'Cooking Oil',
    emoji: '🫗',
    category: 'Oils and spices',
    purchaseUnit: 'L',
    recipeUnit: 'ml',
    recipeUnitsPerPurchaseUnit: 1000,
    yieldCupsPerUnit: null,
    initialStock: 0,
    currentStock: 0,
    minStockLevel: 3,
    reorderLevel: 1.5,
    maxStockLevel: 40,
    targetStockLevel: 10,
    averageCost: 0,
    supplier: '',
    storageLocation: 'Kitchen Dry Store',
    expirationDate: '',
    status: 'ACTIVE',
    description: 'Cooking oil used in hot dishes',
    conversionNote: '1 L = 1,000 ml'
  },
  {
    id: 'ing-salt',
    sku: 'ING-SLT',
    name: 'ጨው (Salt)',
    englishName: 'Salt',
    emoji: '🧂',
    category: 'Oils and spices',
    purchaseUnit: 'kg',
    recipeUnit: 'g',
    recipeUnitsPerPurchaseUnit: 1000,
    yieldCupsPerUnit: null,
    initialStock: 0,
    currentStock: 0,
    minStockLevel: 1,
    reorderLevel: 0.5,
    maxStockLevel: 15,
    targetStockLevel: 5,
    averageCost: 0,
    supplier: '',
    storageLocation: 'Kitchen Spice Rack',
    expirationDate: '',
    status: 'ACTIVE',
    description: 'Table/cooking salt',
    conversionNote: '1 kg = 1,000 g'
  },
  {
    id: 'ing-sugar',
    sku: 'ING-SUG',
    name: 'ስኳር (Sugar)',
    englishName: 'Sugar',
    emoji: '🍬',
    category: 'Cooking ingredients',
    purchaseUnit: 'kg',
    recipeUnit: 'g',
    recipeUnitsPerPurchaseUnit: 1000,
    yieldCupsPerUnit: null,
    initialStock: 0,
    currentStock: 0,
    minStockLevel: 2,
    reorderLevel: 1,
    maxStockLevel: 25,
    targetStockLevel: 10,
    averageCost: 0,
    supplier: '',
    storageLocation: 'Juice Bar Dry Store',
    expirationDate: '',
    status: 'ACTIVE',
    description: 'Optional sweetener for juice preparation',
    conversionNote: '1 kg = 1,000 g'
  },
  {
    id: 'ing-water',
    sku: 'ING-WAT',
    name: 'ውሃ (Filtered Water)',
    englishName: 'Water',
    emoji: '💧',
    category: 'Other supplies',
    purchaseUnit: 'L',
    recipeUnit: 'ml',
    recipeUnitsPerPurchaseUnit: 1000,
    yieldCupsPerUnit: null,
    initialStock: 0,
    currentStock: 0,
    minStockLevel: 10,
    reorderLevel: 5,
    maxStockLevel: 200,
    targetStockLevel: 40,
    averageCost: 0,
    supplier: '',
    storageLocation: 'Juice Bar',
    expirationDate: '',
    status: 'ACTIVE',
    description: 'Chilled/filtered water for juice blending',
    conversionNote: '1 L = 1,000 ml'
  }
];

/**
 * Starter Recipes (No Pasta recipes included by default — Admin can configure ANY menu item anytime).
 */
export const DEFAULT_RECIPES = [
  {
    productId: 'j3',
    productName: 'Avocado Juice',
    yieldUnit: 'cup',
    notes: 'Average yield: 1 kg avocado ≈ 2 cups (~0.5 kg / 500 g per cup). Editable by admin.',
    isActive: true,
    ingredients: [
      { ingredientId: 'ing-avocado', qtyPerUnit: 500, unit: 'g', wastagePct: 0, isMandatory: true, notes: '0.5 kg (2 cups/kg avg)' },
      { ingredientId: 'ing-water', qtyPerUnit: 100, unit: 'ml', wastagePct: 0, isMandatory: false, notes: 'Blending water' },
      { ingredientId: 'ing-sugar', qtyPerUnit: 10, unit: 'g', wastagePct: 0, isMandatory: false, notes: 'Optional' }
    ]
  },
  {
    productId: 'j5',
    productName: 'Papaya Juice',
    yieldUnit: 'cup',
    notes: 'Average yield: 1 kg papaya ≈ 3 cups (~0.333 kg / 333.33 g per cup). Editable by admin.',
    isActive: true,
    ingredients: [
      { ingredientId: 'ing-papaya', qtyPerUnit: 333.33, unit: 'g', wastagePct: 0, isMandatory: true, notes: '~0.333 kg (3 cups/kg avg)' },
      { ingredientId: 'ing-water', qtyPerUnit: 100, unit: 'ml', wastagePct: 0, isMandatory: false, notes: 'Blending water' },
      { ingredientId: 'ing-sugar', qtyPerUnit: 10, unit: 'g', wastagePct: 0, isMandatory: false, notes: 'Optional' }
    ]
  },
  {
    productId: 'j4',
    productName: 'Mango Juice',
    yieldUnit: 'cup',
    notes: 'Average yield: ~400 g mango per cup. Editable by admin.',
    isActive: true,
    ingredients: [
      { ingredientId: 'ing-mango', qtyPerUnit: 400, unit: 'g', wastagePct: 0, isMandatory: true, notes: '0.4 kg (2.5 cups/kg avg)' },
      { ingredientId: 'ing-water', qtyPerUnit: 100, unit: 'ml', wastagePct: 0, isMandatory: false, notes: '' }
    ]
  },
  {
    productId: 'j2',
    productName: 'Spris Juice (Layered)',
    yieldUnit: 'cup',
    notes: 'Layered Avocado & Papaya mixed juice',
    isActive: true,
    ingredients: [
      { ingredientId: 'ing-avocado', qtyPerUnit: 250, unit: 'g', wastagePct: 0, isMandatory: true, notes: '' },
      { ingredientId: 'ing-papaya', qtyPerUnit: 200, unit: 'g', wastagePct: 0, isMandatory: true, notes: '' }
    ]
  },
  {
    productId: 'j1',
    productName: 'Maraki Special Mixed Juice',
    yieldUnit: 'cup',
    notes: 'Multi-fruit mixed juice sharing central fruit stock',
    isActive: true,
    ingredients: [
      { ingredientId: 'ing-avocado', qtyPerUnit: 200, unit: 'g', wastagePct: 0, isMandatory: true, notes: '' },
      { ingredientId: 'ing-papaya', qtyPerUnit: 150, unit: 'g', wastagePct: 0, isMandatory: true, notes: '' },
      { ingredientId: 'ing-mango', qtyPerUnit: 150, unit: 'g', wastagePct: 0, isMandatory: true, notes: '' }
    ]
  },
  {
    productId: 'm2',
    productName: 'Salad',
    yieldUnit: 'portion',
    notes: 'Uses centralized Salad stock in kg/g (shared with Rice Salad & Combo Salad)',
    isActive: true,
    ingredients: [
      { ingredientId: 'ing-salad', qtyPerUnit: 250, unit: 'g', wastagePct: 0, isMandatory: true, notes: '0.25 kg (avg 4 plates per 1 kg)' }
    ]
  },
  {
    productId: 'm1',
    productName: 'Maraki Combo Salad',
    yieldUnit: 'portion',
    notes: 'Uses shared Salad (kg/g) + Avocado + Egg',
    isActive: true,
    ingredients: [
      { ingredientId: 'ing-salad', qtyPerUnit: 250, unit: 'g', wastagePct: 0, isMandatory: true, notes: '0.25 kg shared salad stock' },
      { ingredientId: 'ing-avocado', qtyPerUnit: 150, unit: 'g', wastagePct: 0, isMandatory: true, notes: '' },
      { ingredientId: 'ing-eggs', qtyPerUnit: 1, unit: 'piece', wastagePct: 0, isMandatory: false, notes: '' }
    ]
  },
  {
    productId: 'm4',
    productName: 'Rice with Salad',
    yieldUnit: 'order',
    notes: 'Shares Rice (kg) & Salad (kg/g) across menu items',
    isActive: true,
    ingredients: [
      { ingredientId: 'ing-rice', qtyPerUnit: 0.15, unit: 'kg', wastagePct: 0, isMandatory: true, notes: '' },
      { ingredientId: 'ing-salad', qtyPerUnit: 180, unit: 'g', wastagePct: 0, isMandatory: true, notes: '0.18 kg side salad' }
    ]
  },
  {
    productId: 'm6',
    productName: 'Rice with Vegetables',
    yieldUnit: 'order',
    notes: 'Rice + Vegetables + Cooking Oil',
    isActive: true,
    ingredients: [
      { ingredientId: 'ing-rice', qtyPerUnit: 0.2, unit: 'kg', wastagePct: 0, isMandatory: true, notes: '' },
      { ingredientId: 'ing-vegetables', qtyPerUnit: 0.15, unit: 'kg', wastagePct: 0, isMandatory: true, notes: '' },
      { ingredientId: 'ing-oil', qtyPerUnit: 15, unit: 'ml', wastagePct: 0, isMandatory: false, notes: '' }
    ]
  },
  {
    productId: 'm8',
    productName: 'Rice with Egg',
    yieldUnit: 'order',
    notes: 'Egg Chofan / Fried Rice with Egg',
    isActive: true,
    ingredients: [
      { ingredientId: 'ing-rice', qtyPerUnit: 0.2, unit: 'kg', wastagePct: 0, isMandatory: true, notes: '' },
      { ingredientId: 'ing-eggs', qtyPerUnit: 1, unit: 'piece', wastagePct: 0, isMandatory: true, notes: '' },
      { ingredientId: 'ing-vegetables', qtyPerUnit: 0.1, unit: 'kg', wastagePct: 0, isMandatory: true, notes: '' },
      { ingredientId: 'ing-oil', qtyPerUnit: 20, unit: 'ml', wastagePct: 0, isMandatory: false, notes: '' },
      { ingredientId: 'ing-salt', qtyPerUnit: 3, unit: 'g', wastagePct: 0, isMandatory: false, notes: '' }
    ]
  },
  {
    productId: 'm9',
    productName: 'Egg Firfir',
    yieldUnit: 'order',
    notes: '',
    isActive: true,
    ingredients: [
      { ingredientId: 'ing-eggs', qtyPerUnit: 2, unit: 'piece', wastagePct: 0, isMandatory: true, notes: '' },
      { ingredientId: 'ing-oil', qtyPerUnit: 25, unit: 'ml', wastagePct: 0, isMandatory: false, notes: '' }
    ]
  },
  {
    productId: 'm11',
    productName: 'Egg Sandwich',
    yieldUnit: 'order',
    notes: '',
    isActive: true,
    ingredients: [
      { ingredientId: 'ing-eggs', qtyPerUnit: 2, unit: 'piece', wastagePct: 0, isMandatory: true, notes: '' },
      { ingredientId: 'ing-vegetables', qtyPerUnit: 0.06, unit: 'kg', wastagePct: 0, isMandatory: false, notes: '' }
    ]
  },
  {
    productId: 'm12',
    productName: 'Vegetable Sandwich',
    yieldUnit: 'order',
    notes: '',
    isActive: true,
    ingredients: [
      { ingredientId: 'ing-avocado', qtyPerUnit: 100, unit: 'g', wastagePct: 0, isMandatory: true, notes: '' },
      { ingredientId: 'ing-vegetables', qtyPerUnit: 0.12, unit: 'kg', wastagePct: 0, isMandatory: true, notes: '' }
    ]
  },
  {
    productId: 'j7',
    productName: 'Watermelon Juice',
    yieldUnit: 'cup',
    notes: 'Average yield: ~450 g watermelon per cup (editable by admin).',
    isActive: true,
    ingredients: [
      { ingredientId: 'ing-watermelon', qtyPerUnit: 450, unit: 'g', wastagePct: 0, isMandatory: true, notes: '~0.45 kg per cup' }
    ]
  },
  {
    productId: 'm13',
    productName: 'Fruit Punch',
    yieldUnit: 'portion',
    notes: '1250cc takeaway box default mix (~550g total fruit: Papaya 200g + Watermelon 200g + Avocado 150g). Or switch with 1 click to Papaya-Only / Watermelon-Only preset.',
    isActive: true,
    ingredients: [
      { ingredientId: 'ing-papaya', qtyPerUnit: 200, unit: 'g', wastagePct: 0, isMandatory: true, notes: '1250cc mixed punch share (~0.20 kg)' },
      { ingredientId: 'ing-watermelon', qtyPerUnit: 200, unit: 'g', wastagePct: 0, isMandatory: true, notes: '1250cc mixed punch share (~0.20 kg)' },
      { ingredientId: 'ing-avocado', qtyPerUnit: 150, unit: 'g', wastagePct: 0, isMandatory: true, notes: '1250cc mixed punch share (~0.15 kg)' }
    ]
  }
];

export const FRUIT_PUNCH_1250CC_PRESETS = [
  {
    id: 'mixed_3fruit',
    label: 'Mixed 1250cc Box (Papaya + Watermelon + Avocado)',
    notes: '1250cc takeaway box (~550g net fruit mix): Papaya 200g + Watermelon 200g + Avocado 150g',
    lines: [
      { ingredientId: 'ing-papaya', qtyPerUnit: 200, unit: 'g', wastagePct: 0, isMandatory: true, notes: 'Mixed 1250cc punch' },
      { ingredientId: 'ing-watermelon', qtyPerUnit: 200, unit: 'g', wastagePct: 0, isMandatory: true, notes: 'Mixed 1250cc punch' },
      { ingredientId: 'ing-avocado', qtyPerUnit: 150, unit: 'g', wastagePct: 0, isMandatory: true, notes: 'Mixed 1250cc punch' }
    ]
  },
  {
    id: 'papaya_only',
    label: 'Papaya-Only 1250cc Box (~0.60 kg raw)',
    notes: '1250cc takeaway box filled with Papaya only (~600g average incl. prep trim ≈ 1.67 boxes/kg)',
    lines: [
      { ingredientId: 'ing-papaya', qtyPerUnit: 600, unit: 'g', wastagePct: 0, isMandatory: true, notes: 'Single-fruit 1250cc Papaya box' }
    ]
  },
  {
    id: 'watermelon_only',
    label: 'Watermelon-Only 1250cc Box (~0.65 kg raw)',
    notes: '1250cc takeaway box filled with Watermelon only (~650g average incl. rind trim ≈ 1.54 boxes/kg)',
    lines: [
      { ingredientId: 'ing-watermelon', qtyPerUnit: 650, unit: 'g', wastagePct: 0, isMandatory: true, notes: 'Single-fruit 1250cc Watermelon box' }
    ]
  }
];

export function roundQty(n, decimals = 4) {
  const num = Number(n) || 0;
  const f = 10 ** decimals;
  return Math.round((num + Number.EPSILON) * f) / f;
}

export function normalizeUnit(u) {
  const lower = String(u || '').trim().toLowerCase();
  if (lower === 'liter' || lower === 'l' || lower === 'liters') return 'l';
  if (lower === 'pcs' || lower === 'pc' || lower === 'piece' || lower === 'pieces') return 'piece';
  if (lower === 'packet' || lower === 'pack' || lower === 'packs') return 'pack';
  return lower;
}

export function getUnitFamily(u) {
  const norm = normalizeUnit(u);
  if (norm === 'kg' || norm === 'g') return 'weight';
  if (norm === 'l' || norm === 'ml') return 'volume';
  return norm || 'unit';
}

export function areUnitsCompatible(purchaseUnit, recipeUnit, customRatio = null) {
  const f1 = getUnitFamily(purchaseUnit);
  const f2 = getUnitFamily(recipeUnit);
  if (f1 === f2) return true;
  if (Number(customRatio) > 0 && Number(customRatio) !== 1) return true;
  return false;
}

/**
 * Convert a recipe line quantity (with optional wastagePct) into the ingredient's purchaseUnit.
 * Matches SQL `public.convert_recipe_to_purchase_qty` 1:1.
 */
export function convertRecipeToPurchaseQty(rawQty, lineUnit, ingredient, wastagePct = 0) {
  const qty = Number(rawQty) || 0;
  if (qty <= 0 || !ingredient) return 0;

  const effectiveQty = qty * (1 + Math.max(0, Number(wastagePct) || 0) / 100);
  const vLine = normalizeUnit(lineUnit || ingredient.recipeUnit);
  const vPur = normalizeUnit(ingredient.purchaseUnit);
  const vRec = normalizeUnit(ingredient.recipeUnit);
  const ratio = Math.max(0.0001, Number(ingredient.recipeUnitsPerPurchaseUnit || 1));

  if (vLine === vPur) return roundQty(effectiveQty, 4);
  if (vLine === 'g' && vPur === 'kg' && (vRec === 'g' || vRec === 'kg')) {
    return roundQty(effectiveQty / 1000, 4);
  }
  if (vLine === 'kg' && vPur === 'g') {
    return roundQty(effectiveQty * 1000, 4);
  }
  if (vLine === 'ml' && vPur === 'l' && (vRec === 'ml' || vRec === 'l')) {
    return roundQty(effectiveQty / 1000, 4);
  }
  if (vLine === 'l' && vPur === 'ml') {
    return roundQty(effectiveQty * 1000, 4);
  }
  return roundQty(effectiveQty / ratio, 4);
}

/**
 * Convert stock quantity (in purchaseUnit) into a target recipe line unit for capacity calculation.
 */
export function convertPurchaseToRecipeQty(purchaseQty, lineUnit, ingredient) {
  const qty = Number(purchaseQty) || 0;
  if (qty <= 0 || !ingredient) return 0;

  const vLine = normalizeUnit(lineUnit || ingredient.recipeUnit);
  const vPur = normalizeUnit(ingredient.purchaseUnit);
  const vRec = normalizeUnit(ingredient.recipeUnit);
  const ratio = Math.max(0.0001, Number(ingredient.recipeUnitsPerPurchaseUnit || 1));

  if (vLine === vPur) return roundQty(qty, 4);
  if (vPur === 'kg' && vLine === 'g' && (vRec === 'g' || vRec === 'kg')) {
    return roundQty(qty * 1000, 3);
  }
  if (vPur === 'g' && vLine === 'kg') {
    return roundQty(qty / 1000, 4);
  }
  if (vPur === 'l' && vLine === 'ml' && (vRec === 'ml' || vRec === 'l')) {
    return roundQty(qty * 1000, 3);
  }
  if (vPur === 'ml' && vLine === 'l') {
    return roundQty(qty / 1000, 4);
  }
  return roundQty(qty * ratio, 3);
}

export function isOrderCancelledOrRefunded(order) {
  if (!order) return false;
  if (order.isCancelled || order.isRefunded) return true;
  const st = String(order.status || '').toLowerCase();
  return st.includes('cancel') || st.includes('refund') || st.includes('ተሰርዟል') || st.includes('ተመልሷል');
}

export function loadInventorySettings() {
  try {
    const raw = localStorage.getItem(INVENTORY_SETTINGS_STORAGE_KEY);
    if (raw) {
      return { ...DEFAULT_INVENTORY_SETTINGS, ...JSON.parse(raw) };
    }
  } catch (e) {}
  return { ...DEFAULT_INVENTORY_SETTINGS };
}

export function saveInventorySettings(settings) {
  const clean = { ...DEFAULT_INVENTORY_SETTINGS, ...settings };
  try {
    localStorage.setItem(INVENTORY_SETTINGS_STORAGE_KEY, JSON.stringify(clean));
    dbService.saveInventorySettingsRemote(clean);
    dbService.saveAppState(INVENTORY_SETTINGS_STORAGE_KEY, clean);
    window.dispatchEvent(new Event('maraki-ingredients-updated'));
  } catch (e) {}
  return clean;
}

export function loadIngredients() {
  try {
    const raw = localStorage.getItem(INGREDIENTS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
    if (!localStorage.getItem(INVENTORY_SEEDED_V2_KEY)) {
      localStorage.setItem(INGREDIENTS_STORAGE_KEY, JSON.stringify(DEFAULT_INGREDIENTS));
      localStorage.setItem(RECIPES_STORAGE_KEY, JSON.stringify(DEFAULT_RECIPES));
      localStorage.setItem(INVENTORY_SEEDED_V2_KEY, 'true');
      return [...DEFAULT_INGREDIENTS];
    }
  } catch (e) {}
  return [];
}

export function saveIngredients(list, { syncRemote = true } = {}) {
  const clean = Array.isArray(list) ? list : [];
  try {
    localStorage.setItem(INGREDIENTS_STORAGE_KEY, JSON.stringify(clean));
    localStorage.setItem(INVENTORY_SEEDED_V2_KEY, 'true');
    if (syncRemote) {
      dbService.syncIngredientsRemote(clean);
      dbService.saveAppState(INGREDIENTS_STORAGE_KEY, clean);
    }
    window.dispatchEvent(new Event('maraki-ingredients-updated'));
  } catch (e) {}
  return clean;
}

export function loadRecipes() {
  try {
    const raw = localStorage.getItem(RECIPES_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
    if (!localStorage.getItem(INVENTORY_SEEDED_V2_KEY)) {
      localStorage.setItem(RECIPES_STORAGE_KEY, JSON.stringify(DEFAULT_RECIPES));
      return [...DEFAULT_RECIPES];
    }
  } catch (e) {}
  return [];
}

export function saveRecipes(list, { syncRemote = true } = {}) {
  const clean = Array.isArray(list) ? list : [];
  try {
    localStorage.setItem(RECIPES_STORAGE_KEY, JSON.stringify(clean));
    localStorage.setItem(INVENTORY_SEEDED_V2_KEY, 'true');
    if (syncRemote) {
      dbService.syncRecipesRemote(clean);
      dbService.saveAppState(RECIPES_STORAGE_KEY, clean);
    }
    window.dispatchEvent(new Event('maraki-ingredients-updated'));
  } catch (e) {}
  return clean;
}

export function loadIngredientTxns() {
  try {
    const raw = localStorage.getItem(INGREDIENT_TXNS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (e) {}
  return [];
}

export function saveIngredientTxns(list, { syncAppState = false } = {}) {
  const clean = Array.isArray(list) ? list : [];
  try {
    localStorage.setItem(INGREDIENT_TXNS_STORAGE_KEY, JSON.stringify(clean));
    if (syncAppState) {
      dbService.saveAppState(INGREDIENT_TXNS_STORAGE_KEY, clean);
    }
    window.dispatchEvent(new Event('maraki-ingredients-updated'));
  } catch (e) {}
  return clean;
}

export function loadStockReceipts() {
  try {
    const raw = localStorage.getItem(STOCK_RECEIPTS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (e) {}
  return [];
}

export function saveStockReceipts(list) {
  const clean = Array.isArray(list) ? list : [];
  try {
    localStorage.setItem(STOCK_RECEIPTS_STORAGE_KEY, JSON.stringify(clean));
    window.dispatchEvent(new Event('maraki-ingredients-updated'));
  } catch (e) {}
  return clean;
}

const PENDING_DELETED_ING_MAP = new Map(); // id -> expiry timestamp (ms)
const PENDING_RECIPE_MUTATION_MAP = new Map(); // productId -> { recipe, expiresAt }
const DELETED_ING_IDS_STORAGE_KEY = 'maraki_deleted_ing_ids_v1';

export function markRecipeMutated(recipe) {
  if (!recipe?.productId) return;
  PENDING_RECIPE_MUTATION_MAP.set(recipe.productId, {
    recipe,
    expiresAt: Date.now() + 25000
  });
}

function getPendingMutatedRecipe(productId) {
  const entry = PENDING_RECIPE_MUTATION_MAP.get(productId);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    PENDING_RECIPE_MUTATION_MAP.delete(productId);
    return null;
  }
  return entry.recipe;
}

function loadDeletedIdsSet() {
  try {
    const raw = localStorage.getItem(DELETED_ING_IDS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return new Set(parsed);
    }
  } catch (e) {}
  return new Set();
}

export function markIngredientDeleted(ingId) {
  if (!ingId) return;
  PENDING_DELETED_ING_MAP.set(ingId, Date.now() + 30000);
  const set = loadDeletedIdsSet();
  set.add(ingId);
  try {
    localStorage.setItem(DELETED_ING_IDS_STORAGE_KEY, JSON.stringify(Array.from(set)));
  } catch (e) {}
}

export function unmarkIngredientDeleted(ingId) {
  if (!ingId) return;
  PENDING_DELETED_ING_MAP.delete(ingId);
  const set = loadDeletedIdsSet();
  if (set.delete(ingId)) {
    try {
      localStorage.setItem(DELETED_ING_IDS_STORAGE_KEY, JSON.stringify(Array.from(set)));
    } catch (e) {}
  }
}

export function isIngredientPendingDelete(ingId) {
  const exp = PENDING_DELETED_ING_MAP.get(ingId);
  if (!exp) return false;
  if (Date.now() > exp) {
    PENDING_DELETED_ING_MAP.delete(ingId);
    return false;
  }
  return true;
}

/**
 * Permanently delete an ingredient and remove its BOM links across local state & Supabase
 * without allowing background sync races to resurrect it.
 */
export async function deleteIngredientPermanently(ing, currentIngredients = [], currentRecipes = []) {
  if (!ing?.id) return { ingredients: currentIngredients, recipes: currentRecipes };

  markIngredientDeleted(ing.id);

  const nextIngredients = (currentIngredients || []).filter(i => i.id !== ing.id);
  const affectedRecipes = [];
  const nextRecipes = (currentRecipes || []).map(r => {
    const hadLine = (r.ingredients || []).some(line => line.ingredientId === ing.id);
    if (!hadLine) return r;
    const cleaned = {
      ...r,
      ingredients: (r.ingredients || []).filter(line => line.ingredientId !== ing.id)
    };
    affectedRecipes.push(cleaned);
    return cleaned;
  });

  // Update local storage immediately so UI updates cleanly
  localStorage.setItem(INVENTORY_SEEDED_V2_KEY, 'true');
  localStorage.setItem(INGREDIENTS_STORAGE_KEY, JSON.stringify(nextIngredients));
  localStorage.setItem(RECIPES_STORAGE_KEY, JSON.stringify(nextRecipes));
  window.dispatchEvent(new Event('maraki-ingredients-updated'));

  if (isSupabaseConfigured) {
    await Promise.all([
      dbService.deleteIngredientRemote(ing.id),
      dbService.saveAppStateImmediate(INVENTORY_SEEDED_V2_KEY, true),
      dbService.saveAppStateImmediate(INGREDIENTS_STORAGE_KEY, nextIngredients),
      dbService.saveAppStateImmediate(RECIPES_STORAGE_KEY, nextRecipes),
      ...affectedRecipes.map(r => dbService.saveProductRecipeRemote(r))
    ]);
  }

  return { ingredients: nextIngredients, recipes: nextRecipes };
}

/**
 * Hydrate local state directly from normalized Supabase tables (and seed starter defaults once if remote DB is fresh).
 */
export async function hydrateInventoryFromSupabase(remoteAppState = null) {
  if (!isSupabaseConfigured) return null;
  const bundle = await dbService.fetchInventoryBundle();
  if (!bundle) return null;

  let alreadySeededRemote = Boolean(remoteAppState?.[INVENTORY_SEEDED_V2_KEY]);
  if (!alreadySeededRemote && bundle.ingredients.length === 0) {
    const remoteFlag = await dbService.fetchAppStateKey(INVENTORY_SEEDED_V2_KEY);
    alreadySeededRemote = Boolean(remoteFlag) || Boolean(localStorage.getItem(INVENTORY_SEEDED_V2_KEY));
  }

  if (bundle.ingredients.length === 0 && !alreadySeededRemote) {
    const starterIngs = DEFAULT_INGREDIENTS.map(i => ({ ...i }));
    const starterRecs = DEFAULT_RECIPES.map(r => ({ ...r }));
    await dbService.syncIngredientsRemote(starterIngs);
    await dbService.syncRecipesRemote(starterRecs);
    await dbService.saveAppStateImmediate(INVENTORY_SEEDED_V2_KEY, true);
    dbService.saveAppState(INGREDIENTS_STORAGE_KEY, starterIngs);
    dbService.saveAppState(RECIPES_STORAGE_KEY, starterRecs);
    localStorage.setItem(INVENTORY_SEEDED_V2_KEY, 'true');
    localStorage.setItem(INGREDIENTS_STORAGE_KEY, JSON.stringify(starterIngs));
    localStorage.setItem(RECIPES_STORAGE_KEY, JSON.stringify(starterRecs));
    localStorage.setItem(INGREDIENT_TXNS_STORAGE_KEY, JSON.stringify([]));
    localStorage.setItem(STOCK_RECEIPTS_STORAGE_KEY, JSON.stringify([]));
    if (bundle.settings) {
      localStorage.setItem(INVENTORY_SETTINGS_STORAGE_KEY, JSON.stringify(bundle.settings));
    }
    window.dispatchEvent(new Event('maraki-ingredients-updated'));
    return {
      ingredients: starterIngs,
      recipes: starterRecs,
      receipts: [],
      transactions: [],
      settings: bundle.settings || loadInventorySettings()
    };
  }

  // Filter out any ingredient deleted locally within the last 30s & preserve any recipe edited within the last 25s
  const filteredIngredients = (bundle.ingredients || []).filter(i => !isIngredientPendingDelete(i.id));
  const filteredIngIds = new Set(filteredIngredients.map(i => i.id));
  const mergedRecipesById = new Map();
  (bundle.recipes || []).forEach(r => {
    mergedRecipesById.set(r.productId, {
      ...r,
      ingredients: (r.ingredients || []).filter(
        line => !isIngredientPendingDelete(line.ingredientId) && (filteredIngIds.has(line.ingredientId) || !isIngredientPendingDelete(line.ingredientId))
      )
    });
  });
  for (const [pid] of PENDING_RECIPE_MUTATION_MAP.entries()) {
    const pendingRec = getPendingMutatedRecipe(pid);
    if (pendingRec) {
      mergedRecipesById.set(pid, pendingRec);
    }
  }
  const filteredRecipes = Array.from(mergedRecipesById.values());

  localStorage.setItem(INVENTORY_SEEDED_V2_KEY, 'true');
  localStorage.setItem(INGREDIENTS_STORAGE_KEY, JSON.stringify(filteredIngredients));
  localStorage.setItem(RECIPES_STORAGE_KEY, JSON.stringify(filteredRecipes));
  localStorage.setItem(INGREDIENT_TXNS_STORAGE_KEY, JSON.stringify(bundle.transactions));
  localStorage.setItem(STOCK_RECEIPTS_STORAGE_KEY, JSON.stringify(bundle.receipts));
  if (bundle.settings) {
    localStorage.setItem(INVENTORY_SETTINGS_STORAGE_KEY, JSON.stringify(bundle.settings));
  }
  window.dispatchEvent(new Event('maraki-ingredients-updated'));
  return {
    ...bundle,
    ingredients: filteredIngredients,
    recipes: filteredRecipes
  };
}

/**
 * Resolve recipe for a sold cart/order item by exact productId or normalized name match.
 */
export function findRecipeForOrderItem(item, recipes = [], recipeMapById = null) {
  if (!item) return null;
  const byId = recipeMapById || new Map((recipes || []).map(r => [r.productId, r]));
  if (item.id && byId.has(item.id)) return byId.get(item.id);
  const itemNames = [item.englishName, item.name]
    .filter(Boolean)
    .map(s => s.toLowerCase().trim());
  if (itemNames.length === 0) return null;
  return (
    (recipes || []).find(r => {
      const rName = (r.productName || '').toLowerCase().trim();
      return rName && itemNames.some(n => n === rName || (rName.length >= 4 && n.includes(rName)));
    }) || null
  );
}

/**
 * Aggregate raw-ingredient consumption (in purchaseUnit) across all items in an order.
 * Shared ingredients (e.g. Salad across Salad + Rice Salad) combine cleanly into one total per ingredient.
 */
export function computeOrderIngredientConsumption(order, recipes = [], ingredients = []) {
  const perIngredient = {};
  const lines = [];
  if (!order) return { perIngredient, lines };

  const ingMap = new Map((ingredients || []).map(i => [i.id, i]));
  const recipeById = new Map((recipes || []).map(r => [r.productId, r]));

  (order.items || []).forEach(item => {
    const soldQty = Number(item.qty || 0);
    if (soldQty <= 0) return;
    const recipe = findRecipeForOrderItem(item, recipes, recipeById);
    if (!recipe || recipe.isActive === false || !Array.isArray(recipe.ingredients)) return;

    recipe.ingredients.forEach(line => {
      const ing = ingMap.get(line.ingredientId);
      if (!ing || ing.status === 'INACTIVE') return;
      const lineUnit = line.unit || ing.recipeUnit;
      const wastagePct = Math.max(0, Number(line.wastagePct) || 0);
      const baseRecipeQty = roundQty(Number(line.qtyPerUnit || 0) * soldQty, 4);
      const effectiveRecipeQty = roundQty(baseRecipeQty * (1 + wastagePct / 100), 4);
      const purchaseQtyConsumed = convertRecipeToPurchaseQty(baseRecipeQty, lineUnit, ing, wastagePct);

      if (purchaseQtyConsumed <= 0) return;

      if (!perIngredient[ing.id]) {
        perIngredient[ing.id] = {
          ingredient: ing,
          consumedPurchaseQty: 0,
          consumedRecipeQty: 0,
          mandatory: Boolean(line.isMandatory !== false)
        };
      } else if (line.isMandatory !== false) {
        perIngredient[ing.id].mandatory = true;
      }

      perIngredient[ing.id].consumedPurchaseQty = roundQty(
        perIngredient[ing.id].consumedPurchaseQty + purchaseQtyConsumed,
        4
      );
      perIngredient[ing.id].consumedRecipeQty = roundQty(
        perIngredient[ing.id].consumedRecipeQty + effectiveRecipeQty,
        3
      );
      lines.push({
        productId: item.id,
        productName: item.englishName || item.name,
        soldQty,
        ingredientId: ing.id,
        ingredientName: ing.englishName || ing.name,
        consumedPurchaseQty: purchaseQtyConsumed,
        consumedRecipeQty: effectiveRecipeQty,
        purchaseUnit: ing.purchaseUnit,
        recipeUnit: lineUnit,
        wastagePct
      });
    });
  });

  return { perIngredient, lines };
}

/**
 * Validate whether an incoming cart/order has sufficient ingredient stock before confirming.
 */
export function validateOrderStockAvailability(items = [], { recipes, ingredients, settings } = {}) {
  const activeRecipes = recipes || loadRecipes();
  const activeIngredients = ingredients || loadIngredients();
  const activeSettings = settings || loadInventorySettings();
  const { perIngredient } = computeOrderIngredientConsumption({ items }, activeRecipes, activeIngredients);

  const shortages = [];
  Object.values(perIngredient).forEach(({ ingredient, consumedPurchaseQty, mandatory }) => {
    const available = Number(ingredient.currentStock ?? ingredient.initialStock ?? 0);
    if (available < consumedPurchaseQty) {
      shortages.push({
        ingredientId: ingredient.id,
        ingredientName: ingredient.englishName || ingredient.name,
        required: consumedPurchaseQty,
        available: roundQty(available, 4),
        unit: ingredient.purchaseUnit,
        mandatory
      });
    }
  });

  const blocked =
    shortages.some(s => s.mandatory) &&
    activeSettings.insufficientStockPolicy === 'block_order' &&
    !activeSettings.allowNegativeStock;

  return {
    ok: !blocked,
    hasShortages: shortages.length > 0,
    shortages,
    policy: activeSettings.insufficientStockPolicy
  };
}

/**
 * Deduct ingredients atomically for a confirmed order (Supabase RPC first, with offline/optimistic fallback).
 * Idempotent per orderId: never deducts the same order twice.
 */
export async function deductInventoryForOrder({
  order,
  staffName = 'Chef POS',
  allowNegativeOverride = null
} = {}) {
  if (!order || !order.id) return { ok: true, deducted: [] };

  const activeIngredients = loadIngredients();
  const activeRecipes = loadRecipes();
  const settings = loadInventorySettings();
  const existingTxns = loadIngredientTxns();
  const isoDate = getOrderIsoDate(order) || toLocalIsoDate(new Date());

  // Idempotency guard locally
  const alreadyExistsLocally = existingTxns.some(
    t => t.orderId === order.id && (t.type === 'ORDER_CONSUMPTION' || t.type === 'order_sale')
  );
  if (alreadyExistsLocally) {
    return { ok: true, alreadyDeducted: true, deducted: [] };
  }

  const { perIngredient } = computeOrderIngredientConsumption(order, activeRecipes, activeIngredients);
  const entries = Object.values(perIngredient);
  if (entries.length === 0) {
    return { ok: true, skipped: true, deducted: [] };
  }

  const effectiveAllowNegative =
    allowNegativeOverride !== null
      ? Boolean(allowNegativeOverride)
      : settings.allowNegativeStock || settings.insufficientStockPolicy !== 'block_order';

  // Run authoritative Supabase Postgres transaction when connected
  if (isSupabaseConfigured) {
    const rpcRes = await dbService.applyOrderDeductionRpc({
      orderId: order.id,
      items: order.items,
      staffName,
      allowNegative: effectiveAllowNegative,
      txDate: isoDate,
      orderStatus: order.status || 'CONFIRMED'
    });

    if (rpcRes && rpcRes.ok === false && rpcRes.code === 'INSUFFICIENT_STOCK') {
      return rpcRes;
    }

    if (rpcRes && rpcRes.ok) {
      // Refresh local cache cleanly from Supabase so UI immediately shows exact stock_before/stock_after
      await hydrateInventoryFromSupabase();
      return rpcRes;
    }
  }

  // Offline / Local fallback
  const itemSummary = (order.items || []).map(i => `${i.qty}× ${i.englishName || i.name}`).join(', ');
  const nowIso = new Date().toISOString();
  const newTxRows = [];
  const warnings = [];
  const deducted = [];

  const updatedIngredients = activeIngredients.map(ing => {
    const match = perIngredient[ing.id];
    if (!match || match.consumedPurchaseQty <= 0) return ing;
    const before = Number(ing.currentStock ?? ing.initialStock ?? 0);
    const after = roundQty(before - match.consumedPurchaseQty, 4);
    newTxRows.push({
      id: `tx-ord-${order.id}-${ing.id}`,
      type: 'ORDER_CONSUMPTION',
      ingredientId: ing.id,
      ingredientName: ing.englishName || ing.name,
      qty: match.consumedPurchaseQty,
      signedQty: -match.consumedPurchaseQty,
      unit: ing.purchaseUnit,
      cost: roundQty(match.consumedPurchaseQty * Number(ing.averageCost || 0), 2),
      unitCost: Number(ing.averageCost || 0),
      stockBefore: before,
      stockAfter: after,
      supplier: '',
      staffName,
      orderId: order.id,
      referenceCode: order.id,
      orderStatusAtTx: order.status || 'CONFIRMED',
      reason: 'Order Consumption (Auto Deducted)',
      note: itemSummary,
      date: isoDate,
      createdAt: nowIso
    });
    deducted.push({ ingredientId: ing.id, qty: match.consumedPurchaseQty, stockBefore: before, stockAfter: after });
    if (after <= Number(ing.minStockLevel || 0)) {
      warnings.push({ ingredientId: ing.id, ingredientName: ing.englishName || ing.name, stockAfter: after, unit: ing.purchaseUnit });
    }
    return { ...ing, currentStock: after, updatedAt: nowIso };
  });

  saveIngredients(updatedIngredients, { syncRemote: false });
  saveIngredientTxns([...newTxRows, ...existingTxns].slice(0, 1000), { syncAppState: false });
  return { ok: true, deducted, warnings, offline: true };
}

/**
 * Reverse (or keep as prepared waste) an order's deduction when cancelled/refunded/deleted.
 * Never creates duplicate reversals and never restores ingredients if the order was never deducted.
 */
export async function reverseInventoryForOrder({
  order,
  restoreStock = true,
  reason = 'Order Cancelled / Reversed',
  staffName = 'Admin'
} = {}) {
  if (!order || !order.id) return { ok: true, reversed: [] };
  const isoDate = getOrderIsoDate(order) || toLocalIsoDate(new Date());

  if (isSupabaseConfigured) {
    const rpcRes = await dbService.reverseOrderDeductionRpc({
      orderId: order.id,
      staffName,
      restoreStock,
      reason,
      txDate: isoDate
    });
    if (rpcRes && rpcRes.ok) {
      await hydrateInventoryFromSupabase();
      return rpcRes;
    }
  }

  // Offline / Local fallback
  const existingTxns = loadIngredientTxns();
  const alreadyReversed = existingTxns.some(
    t => t.orderId === order.id && (t.type === 'REVERSAL' || t.type === 'order_reversal')
  );
  if (alreadyReversed) return { ok: true, alreadyReversed: true, reversed: [] };

  const consumedTxns = existingTxns.filter(
    t => t.orderId === order.id && (t.type === 'ORDER_CONSUMPTION' || t.type === 'order_sale')
  );
  if (consumedTxns.length === 0) return { ok: true, notDeducted: true, reversed: [] };

  const activeIngredients = loadIngredients();
  const nowIso = new Date().toISOString();
  const newRows = [];
  const restoreMap = new Map();

  consumedTxns.forEach(tx => {
    const restoreQty = restoreStock ? Math.abs(Number(tx.qty) || 0) : 0;
    restoreMap.set(tx.ingredientId, (restoreMap.get(tx.ingredientId) || 0) + restoreQty);
  });

  const updatedIngredients = activeIngredients.map(ing => {
    const addQty = restoreMap.get(ing.id);
    if (addQty === undefined) return ing;
    const txRef = consumedTxns.find(t => t.ingredientId === ing.id);
    const before = Number(ing.currentStock ?? 0);
    const after = roundQty(before + addQty, 4);
    newRows.push({
      id: `tx-rev-${order.id}-${ing.id}`,
      type: 'REVERSAL',
      ingredientId: ing.id,
      ingredientName: ing.englishName || ing.name,
      qty: Math.abs(Number(txRef?.qty || 0)),
      signedQty: addQty,
      unit: ing.purchaseUnit,
      cost: roundQty(addQty * Number(ing.averageCost || 0), 2),
      unitCost: Number(ing.averageCost || 0),
      stockBefore: before,
      stockAfter: after,
      staffName,
      orderId: order.id,
      referenceCode: order.id,
      reason: restoreStock ? 'Order Reversal (Stock Restored)' : 'Order Cancelled (Prepared / No Stock Restore)',
      note: reason,
      date: isoDate,
      createdAt: nowIso
    });
    return { ...ing, currentStock: after, updatedAt: nowIso };
  });

  saveIngredients(updatedIngredients, { syncRemote: false });
  saveIngredientTxns([...newRows, ...existingTxns].slice(0, 1000), { syncAppState: false });
  return { ok: true, reversed: newRows, offline: true };
}

/**
 * Legacy wrapper kept compatible with existing imports while using the atomic deduction engine.
 */
export function recordOrderStockAudit({ order, action = 'completed', restoreStock = true, reason } = {}) {
  if (action === 'reversed') {
    return reverseInventoryForOrder({ order, restoreStock, reason: reason || 'Order Cancelled / Deleted' });
  }
  return deductInventoryForOrder({ order });
}

/**
 * Record stock receipt (Purchase) via Supabase RPC + local update.
 */
export async function recordIngredientPurchase({
  ingredientId,
  quantity,
  unit,
  purchasePrice = 0,
  totalCost = 0,
  supplier = '',
  purchaseDate,
  expirationDate = '',
  invoiceRef = '',
  notes = '',
  receivedBy = 'Admin'
}) {
  const activeIngredients = loadIngredients();
  const ing = activeIngredients.find(i => i.id === ingredientId);
  const qtyNum = Number(quantity) || 0;
  if (!ing || qtyNum <= 0) return { ok: false, error: 'Invalid ingredient or quantity' };

  const today = purchaseDate || toLocalIsoDate(new Date());
  const now = Date.now();
  const receiptId = `rcp-${now}`;
  const txId = `tx-pur-${now}`;

  if (isSupabaseConfigured) {
    // Ensure ingredient row exists in Postgres first
    await dbService.saveIngredientRemote(ing);
    const rpcRes = await dbService.recordStockReceiptRpc({
      receiptId,
      txId,
      ingredientId,
      quantity: qtyNum,
      unit: unit || ing.purchaseUnit,
      purchasePrice: Number(purchasePrice) || 0,
      totalCost: Number(totalCost) || 0,
      supplier,
      purchaseDate: today,
      expirationDate: expirationDate || null,
      invoiceRef,
      notes,
      receivedBy
    });
    if (rpcRes && rpcRes.ok) {
      await hydrateInventoryFromSupabase();
      return rpcRes;
    }
    if (rpcRes && rpcRes.ok === false) return rpcRes;
  }

  // Offline / Local fallback
  const convertedQty = convertRecipeToPurchaseQty(qtyNum, unit || ing.purchaseUnit, ing, 0);
  const before = Number(ing.currentStock ?? 0);
  const after = roundQty(before + convertedQty, 4);
  const finalCost = Number(totalCost) > 0 ? Number(totalCost) : roundQty(convertedQty * (Number(purchasePrice) || 0), 2);
  const unitPrice = convertedQty > 0 && finalCost > 0 ? roundQty(finalCost / convertedQty, 4) : Number(purchasePrice) || Number(ing.averageCost) || 0;
  const newAvg =
    Math.max(before, 0) + convertedQty > 0 && finalCost > 0
      ? roundQty(((Math.max(before, 0) * Number(ing.averageCost || 0)) + finalCost) / (Math.max(before, 0) + convertedQty), 4)
      : Number(ing.averageCost || 0);

  const nowIso = new Date().toISOString();
  const receipt = {
    id: receiptId,
    ingredientId: ing.id,
    ingredientName: ing.englishName || ing.name,
    quantity: convertedQty,
    unit: ing.purchaseUnit,
    purchasePrice: unitPrice,
    totalCost: finalCost,
    supplier,
    purchaseDate: today,
    expirationDate,
    invoiceRef,
    notes,
    receivedBy,
    createdAt: nowIso
  };
  const tx = {
    id: txId,
    type: 'PURCHASE',
    ingredientId: ing.id,
    ingredientName: ing.englishName || ing.name,
    qty: convertedQty,
    signedQty: convertedQty,
    unit: ing.purchaseUnit,
    cost: finalCost,
    unitCost: unitPrice,
    stockBefore: before,
    stockAfter: after,
    supplier,
    staffName: receivedBy,
    purchaseId: receiptId,
    referenceCode: invoiceRef || receiptId,
    reason: 'Purchase / Stock In',
    note: notes,
    date: today,
    createdAt: nowIso
  };

  saveStockReceipts([receipt, ...loadStockReceipts()]);
  saveIngredients(
    activeIngredients.map(i =>
      i.id === ing.id
        ? {
            ...i,
            currentStock: after,
            averageCost: newAvg,
            supplier: supplier || i.supplier,
            expirationDate: expirationDate || i.expirationDate,
            updatedAt: nowIso
          }
        : i
    ),
    { syncRemote: false }
  );
  saveIngredientTxns([tx, ...loadIngredientTxns()]);
  return { ok: true, stockBefore: before, stockAfter: after, averageCost: newAvg };
}

/**
 * Record wastage, spoilage, damage, expiration, return, or manual stock correction.
 */
export async function recordIngredientAdjustment({
  ingredientId,
  type,
  qty,
  date,
  staffName = 'Admin',
  note = ''
}) {
  const activeIngredients = loadIngredients();
  const ing = activeIngredients.find(i => i.id === ingredientId);
  const qtyNum = Number(qty) || 0;
  if (!ing || qtyNum <= 0) return { ok: false, error: 'Invalid ingredient or quantity' };

  const meta = ADJUSTMENT_TRANSACTION_TYPES.find(t => t.id === type) || ADJUSTMENT_TRANSACTION_TYPES[0];
  const txType = type === 'MANUAL_ADJUSTMENT_ADD' || type === 'MANUAL_ADJUSTMENT_SUB' ? 'MANUAL_ADJUSTMENT' : meta.id;
  const txDate = date || toLocalIsoDate(new Date());
  const txId = `tx-adj-${Date.now()}`;
  const settings = loadInventorySettings();

  if (isSupabaseConfigured) {
    await dbService.saveIngredientRemote(ing);
    const rpcRes = await dbService.recordStockAdjustmentRpc({
      txId,
      ingredientId,
      type: txType,
      qty: qtyNum,
      sign: meta.sign,
      reason: meta.label,
      note,
      staffName,
      txDate,
      allowNegative: settings.allowNegativeStock || true
    });
    if (rpcRes && rpcRes.ok) {
      await hydrateInventoryFromSupabase();
      return rpcRes;
    }
    if (rpcRes && rpcRes.ok === false) return rpcRes;
  }

  // Offline / Local fallback
  const before = Number(ing.currentStock ?? 0);
  const signed = meta.sign * roundQty(qtyNum, 4);
  const after = roundQty(before + signed, 4);
  const nowIso = new Date().toISOString();

  const tx = {
    id: txId,
    type: txType,
    ingredientId: ing.id,
    ingredientName: ing.englishName || ing.name,
    qty: roundQty(qtyNum, 4),
    signedQty: signed,
    unit: ing.purchaseUnit,
    cost: roundQty(qtyNum * Number(ing.averageCost || 0), 2),
    unitCost: Number(ing.averageCost || 0),
    stockBefore: before,
    stockAfter: after,
    staffName,
    referenceCode: txId,
    reason: meta.label,
    note,
    date: txDate,
    createdAt: nowIso
  };

  saveIngredients(
    activeIngredients.map(i => (i.id === ing.id ? { ...i, currentStock: after, updatedAt: nowIso } : i)),
    { syncRemote: false }
  );
  saveIngredientTxns([tx, ...loadIngredientTxns()]);
  return { ok: true, stockBefore: before, stockAfter: after };
}

/**
 * Full Inventory Dashboard, Capacity, Availability, Alerts & Analytics Summary.
 */
export function computeIngredientInventorySummary({
  ingredients = [],
  recipes = [],
  orders = [],
  transactions = [],
  receipts = [],
  menuItems = [],
  settings = DEFAULT_INVENTORY_SETTINGS,
  todayIso = toLocalIsoDate(new Date())
} = {}) {
  const ingList = Array.isArray(ingredients) ? ingredients : [];
  const recList = Array.isArray(recipes) ? recipes : [];
  const txList = Array.isArray(transactions) ? transactions : [];
  const menuList = Array.isArray(menuItems) ? menuItems : [];
  const expSoonDays = Math.max(0, Number(settings?.expiringSoonDays ?? 5));

  const menuById = new Map(menuList.map(m => [m.id, m]));
  const todayMs = new Date(`${todayIso}T00:00:00`).getTime();
  const weekCutoff = toLocalIsoDate(new Date(todayMs - 6 * 86400000));
  const monthPrefix = todayIso.slice(0, 7);

  // Aggregate movement buckets per ingredient from immutable transaction history
  const txBuckets = {};
  ingList.forEach(ing => {
    txBuckets[ing.id] = {
      purchasedTotal: 0,
      purchasedToday: 0,
      purchaseCostToday: 0,
      purchaseCostTotal: 0,
      consumedToday: 0,
      consumedWeek: 0,
      consumedMonth: 0,
      consumedTotal: 0,
      wastedToday: 0,
      wastedTotal: 0,
      wastedCostToday: 0,
      adjustmentsNet: 0,
      reversedTotal: 0
    };
  });

  const dailyConsumptionMap = new Map();
  for (let d = 6; d >= 0; d--) {
    const dt = toLocalIsoDate(new Date(todayMs - d * 86400000));
    dailyConsumptionMap.set(dt, { date: dt, consumedQty: 0, consumedCost: 0, purchasedCost: 0, wastedCost: 0 });
  }

  txList.forEach(tx => {
    const b = txBuckets[tx.ingredientId];
    const txDate = tx.date || toLocalIsoDate(tx.createdAt);
    const isToday = txDate === todayIso;
    const isWeek = txDate >= weekCutoff && txDate <= todayIso;
    const isMonth = txDate.startsWith(monthPrefix);
    const absQty = Math.abs(Number(tx.qty || 0));
    const cost = Number(tx.cost || 0);
    const tType = String(tx.type || '').toUpperCase();

    if (b) {
      if (tType === 'PURCHASE' || tType === 'STOCK_IN') {
        b.purchasedTotal = roundQty(b.purchasedTotal + absQty, 4);
        b.purchaseCostTotal += cost;
        if (isToday) {
          b.purchasedToday = roundQty(b.purchasedToday + absQty, 4);
          b.purchaseCostToday += cost;
        }
      } else if (tType === 'ORDER_CONSUMPTION' || tType === 'ORDER_SALE') {
        b.consumedTotal = roundQty(b.consumedTotal + absQty, 4);
        if (isToday) b.consumedToday = roundQty(b.consumedToday + absQty, 4);
        if (isWeek) b.consumedWeek = roundQty(b.consumedWeek + absQty, 4);
        if (isMonth) b.consumedMonth = roundQty(b.consumedMonth + absQty, 4);
      } else if (tType === 'REVERSAL' || tType === 'ORDER_REVERSAL') {
        const restored = Math.max(0, Number(tx.signedQty || 0));
        b.reversedTotal = roundQty(b.reversedTotal + restored, 4);
        b.consumedTotal = roundQty(Math.max(0, b.consumedTotal - restored), 4);
        if (isToday) b.consumedToday = roundQty(Math.max(0, b.consumedToday - restored), 4);
        if (isWeek) b.consumedWeek = roundQty(Math.max(0, b.consumedWeek - restored), 4);
        if (isMonth) b.consumedMonth = roundQty(Math.max(0, b.consumedMonth - restored), 4);
      } else if (['WASTAGE', 'WASTE', 'SPOILAGE', 'DAMAGE', 'DAMAGED', 'EXPIRATION', 'INCORRECT_PREP'].includes(tType)) {
        b.wastedTotal = roundQty(b.wastedTotal + absQty, 4);
        if (isToday) {
          b.wastedToday = roundQty(b.wastedToday + absQty, 4);
          b.wastedCostToday += cost;
        }
      } else if (tType === 'RETURN' || tType === 'RETURN_STOCK' || tType === 'MANUAL_ADJUSTMENT' || tType === 'ADJUSTMENT_ADD' || tType === 'ADJUSTMENT_SUB') {
        b.adjustmentsNet = roundQty(b.adjustmentsNet + Number(tx.signedQty ?? absQty), 4);
      }
    }

    if (dailyConsumptionMap.has(txDate)) {
      const dayRow = dailyConsumptionMap.get(txDate);
      if (tType === 'ORDER_CONSUMPTION' || tType === 'ORDER_SALE') {
        dayRow.consumedQty = roundQty(dayRow.consumedQty + absQty, 3);
        dayRow.consumedCost += cost;
      } else if (tType === 'PURCHASE') {
        dayRow.purchasedCost += cost;
      } else if (['WASTAGE', 'WASTE', 'SPOILAGE', 'DAMAGE', 'DAMAGED', 'EXPIRATION'].includes(tType)) {
        dayRow.wastedCost += cost;
      }
    }
  });

  // Map recipes consuming each ingredient
  const recipesUsingIngredient = {};
  recList.forEach(recipe => {
    if (recipe.isActive === false) return;
    (recipe.ingredients || []).forEach(line => {
      if (!recipesUsingIngredient[line.ingredientId]) recipesUsingIngredient[line.ingredientId] = [];
      const mItem = menuById.get(recipe.productId);
      recipesUsingIngredient[line.ingredientId].push({
        productId: recipe.productId,
        productName: mItem?.englishName || mItem?.name || recipe.productName || recipe.productId,
        yieldUnit: recipe.yieldUnit || 'order',
        qtyPerUnit: Number(line.qtyPerUnit || 0),
        unit: line.unit || '',
        wastagePct: Number(line.wastagePct || 0)
      });
    });
  });

  // Per-ingredient status, valuation & alerts
  const ingredientStatuses = ingList.map(ing => {
    const b = txBuckets[ing.id] || {};
    const currentStock = roundQty(Number(ing.currentStock ?? ing.initialStock ?? 0), 3);
    const clampedRemaining = Math.max(0, currentStock);
    const avgCost = Number(ing.averageCost || 0);
    const stockValue = roundQty(clampedRemaining * avgCost, 2);

    const linked = recipesUsingIngredient[ing.id] || [];
    const capacityPerProduct = linked
      .filter(l => l.qtyPerUnit > 0)
      .map(l => {
        const availableInLineUnit = convertPurchaseToRecipeQty(clampedRemaining, l.unit || ing.recipeUnit, ing);
        const effNeeded = l.qtyPerUnit * (1 + (l.wastagePct || 0) / 100);
        return {
          productId: l.productId,
          productName: l.productName,
          yieldUnit: l.yieldUnit,
          qtyPerUnit: l.qtyPerUnit,
          unit: l.unit || ing.recipeUnit,
          estimatedServings: effNeeded > 0 ? Math.floor(availableInLineUnit / effNeeded) : 0
        };
      });

    // Yield cups estimation directly from yieldCupsPerUnit if configured (e.g. Avocado 2 cups/kg)
    const yieldCapCount = Number(ing.yieldCupsPerUnit) > 0
      ? Math.floor(clampedRemaining * Number(ing.yieldCupsPerUnit))
      : null;

    const primaryCap = capacityPerProduct[0] || null;
    const minLevel = Number(ing.minStockLevel || 0);
    const reorderLevel = Number(ing.reorderLevel || 0);
    const targetLevel = Math.max(Number(ing.targetStockLevel || 0), Number(ing.maxStockLevel || 0) || minLevel * 2, reorderLevel * 2);

    let status = 'in_stock'; // 'in_stock' | 'running_low' | 'purchase_required' | 'out_of_stock'
    if (ing.status === 'INACTIVE') {
      status = 'inactive';
    } else if (currentStock <= 0) {
      status = 'out_of_stock';
    } else if (reorderLevel > 0 && currentStock <= reorderLevel) {
      status = 'purchase_required';
    } else if (minLevel > 0 && currentStock <= minLevel) {
      status = 'running_low';
    }

    // Expiration alert status
    let expiryStatus = 'ok'; // 'ok' | 'expiring_soon' | 'expired'
    let daysToExpiry = null;
    if (ing.expirationDate && currentStock > 0 && ing.status !== 'INACTIVE') {
      const expMs = new Date(`${ing.expirationDate}T00:00:00`).getTime();
      daysToExpiry = Math.ceil((expMs - todayMs) / 86400000);
      if (daysToExpiry < 0) expiryStatus = 'expired';
      else if (daysToExpiry <= expSoonDays) expiryStatus = 'expiring_soon';
    }

    const displayName = ing.englishName || ing.name;
    const suggestedPurchaseQty =
      status === 'in_stock' || status === 'inactive'
        ? 0
        : roundQty(Math.max(1, targetLevel - clampedRemaining), 2);

    let alertMessage = null;
    if (status === 'out_of_stock') {
      alertMessage = `🔴 OUT OF STOCK: ${displayName} has 0 ${ing.purchaseUnit} left.`;
    } else if (status === 'purchase_required') {
      alertMessage = primaryCap
        ? `🔴 REORDER NOW: ${displayName} (${clampedRemaining} ${ing.purchaseUnit} left ≈ ${primaryCap.estimatedServings} ${primaryCap.yieldUnit}s).`
        : `🔴 REORDER NOW: ${displayName} (${clampedRemaining} ${ing.purchaseUnit} left ≤ reorder ${reorderLevel}).`;
    } else if (status === 'running_low') {
      alertMessage = primaryCap
        ? `🟡 LOW STOCK: ${displayName} (${clampedRemaining} ${ing.purchaseUnit} left ≈ ${primaryCap.estimatedServings} ${primaryCap.yieldUnit}s).`
        : `🟡 LOW STOCK: ${displayName} (${clampedRemaining} ${ing.purchaseUnit} left ≤ min ${minLevel}).`;
    }

    if (expiryStatus === 'expired') {
      alertMessage = `${alertMessage ? alertMessage + ' | ' : ''}⛔ EXPIRED (${ing.expirationDate}): Dispose/adjust ${displayName}.`;
    } else if (expiryStatus === 'expiring_soon') {
      alertMessage = `${alertMessage ? alertMessage + ' | ' : ''}⏰ EXPIRING SOON (${daysToExpiry}d on ${ing.expirationDate}): ${displayName}.`;
    }

    return {
      ...ing,
      displayName,
      currentStock,
      remainingStock: clampedRemaining,
      stockValue,
      availableRecipeUnits: convertPurchaseToRecipeQty(clampedRemaining, ing.recipeUnit, ing),
      yieldCapCount,
      purchasedQty: b.purchasedTotal || 0,
      purchasedTodayQty: b.purchasedToday || 0,
      purchaseCostToday: b.purchaseCostToday || 0,
      purchaseCostTotal: b.purchaseCostTotal || 0,
      usedQty: b.consumedTotal || 0,
      usedTodayQty: b.consumedToday || 0,
      usedWeekQty: b.consumedWeek || 0,
      usedMonthQty: b.consumedMonth || 0,
      wastedQty: b.wastedTotal || 0,
      wastedTodayQty: b.wastedToday || 0,
      wastedCostToday: b.wastedCostToday || 0,
      adjustmentQty: b.adjustmentsNet || 0,
      capacityPerProduct,
      primaryCapacity: primaryCap,
      status,
      expiryStatus,
      daysToExpiry,
      isOutOfStock: currentStock <= 0,
      suggestedPurchaseQty,
      alertMessage
    };
  });

  const statusByIngId = new Map(ingredientStatuses.map(s => [s.id, s]));

  // Product serving capacities & menu availability check
  const menuAvailabilityMap = {};
  const productCapacities = recList
    .filter(r => r.isActive !== false && Array.isArray(r.ingredients) && r.ingredients.length > 0)
    .map(recipe => {
      const mItem = menuById.get(recipe.productId);
      const breakdown = recipe.ingredients
        .map(line => {
          const st = statusByIngId.get(line.ingredientId);
          if (!st || Number(line.qtyPerUnit) <= 0) return null;
          const lineUnit = line.unit || st.recipeUnit;
          const availableInUnit = st.status === 'inactive' ? 0 : convertPurchaseToRecipeQty(st.remainingStock, lineUnit, st);
          const effNeeded = Number(line.qtyPerUnit) * (1 + (Number(line.wastagePct) || 0) / 100);
          const cap = effNeeded > 0 ? Math.floor(availableInUnit / effNeeded) : 0;
          return {
            ingredientId: st.id,
            ingredientName: st.displayName,
            emoji: st.emoji || '📦',
            qtyPerUnit: Number(line.qtyPerUnit),
            unit: lineUnit,
            wastagePct: Number(line.wastagePct || 0),
            mandatory: line.isMandatory !== false,
            availableInUnit,
            possibleServings: cap
          };
        })
        .filter(Boolean);

      if (breakdown.length === 0) return null;
      const mandatoryLines = breakdown.filter(b => b.mandatory);
      const limitingSource = mandatoryLines.length > 0 ? mandatoryLines : breakdown;
      const limiting = limitingSource.reduce((minRow, cur) =>
        cur.possibleServings < minRow.possibleServings ? cur : minRow
      );

      menuAvailabilityMap[recipe.productId] = {
        hasRecipe: true,
        estimatedCapacity: limiting.possibleServings,
        isAvailableByStock: limiting.possibleServings > 0,
        limitingIngredientName: limiting.ingredientName
      };

      return {
        productId: recipe.productId,
        productName: mItem?.englishName || mItem?.name || recipe.productName || recipe.productId,
        amharicName: mItem?.name || recipe.productName,
        yieldUnit: recipe.yieldUnit || 'order',
        estimatedCapacity: limiting.possibleServings,
        limitingIngredient: limiting,
        isMixedProduct: breakdown.length > 1,
        ingredientsBreakdown: breakdown
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.estimatedCapacity - b.estimatedCapacity);

  const mostConsumed = [...ingredientStatuses]
    .filter(i => i.usedQty > 0)
    .sort((a, b) => b.usedQty - a.usedQty)
    .slice(0, 6);

  const totals = {
    totalIngredients: ingredientStatuses.length,
    activeIngredients: ingredientStatuses.filter(i => i.status !== 'inactive').length,
    totalStockValue: roundQty(ingredientStatuses.reduce((s, i) => s + i.stockValue, 0), 2),
    lowStockCount: ingredientStatuses.filter(i => i.status === 'running_low').length,
    outOfStockCount: ingredientStatuses.filter(i => i.status === 'out_of_stock').length,
    purchaseRequiredCount: ingredientStatuses.filter(i => i.status === 'purchase_required' || i.status === 'out_of_stock').length,
    expiringCount: ingredientStatuses.filter(i => i.expiryStatus === 'expiring_soon' || i.expiryStatus === 'expired').length,
    alertsCount: ingredientStatuses.filter(i => Boolean(i.alertMessage)).length,
    todayConsumptionItems: ingredientStatuses.filter(i => i.usedTodayQty > 0).length,
    todayWasteItems: ingredientStatuses.filter(i => i.wastedTodayQty > 0).length,
    todayWasteCost: roundQty(ingredientStatuses.reduce((s, i) => s + i.wastedCostToday, 0), 2),
    todayPurchasesCount: txList.filter(
      t => String(t.type).toUpperCase() === 'PURCHASE' && (t.date || toLocalIsoDate(t.createdAt)) === todayIso
    ).length,
    todayPurchaseSpend: roundQty(
      txList
        .filter(t => String(t.type).toUpperCase() === 'PURCHASE' && (t.date || toLocalIsoDate(t.createdAt)) === todayIso)
        .reduce((s, t) => s + Number(t.cost || 0), 0),
      2
    )
  };

  return {
    ingredientStatuses,
    statusByIngId,
    productCapacities,
    menuAvailabilityMap,
    mostConsumed,
    dailyTrend: Array.from(dailyConsumptionMap.values()),
    alerts: ingredientStatuses.filter(i => Boolean(i.alertMessage)),
    totals
  };
}
