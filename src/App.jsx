import React, { useState, useEffect, useRef, useDeferredValue, useTransition, useMemo, useCallback } from 'react';
import BusinessManagement from './components/BusinessManagement';
import ShiftReconciliation from './components/ShiftReconciliation';
import OwnerIncomeAnalysisReport from './components/OwnerIncomeAnalysisReport';
import OwnerDashboard from './components/OwnerDashboard';
import BoxInventoryAudit from './components/BoxInventoryAudit';
import OwnerMenuPriceManager from './components/OwnerMenuPriceManager';
import IngredientInventoryManager from './components/IngredientInventoryManager';
import PortalGate from './components/PortalGate';
import ChefPosWorkspace from './components/ChefPosWorkspace';
import OwnerShell from './components/OwnerShell';
import {
  computePackagingAudit,
  getShiftDefaultWaiters,
  saveShiftDefaultWaiters,
  clearAllBusinessData,
  getDishBoxType,
  computeChefDailyBoxStatus,
  recordChefBoxOpening,
  recordChefBoxReceipt,
  loadChefBoxDailyMap,
  saveChefBoxDailyMap,
  CHEF_BOX_DAILY_KEY,
  toLocalIsoDate,
  getBusinessIsoDate
} from './utils/reconciliationHelpers';
import {
  getBusinessDateObj,
  getCurrentBusinessShift,
  getBusinessEthiopianDate
} from './utils/ethiopianDate';
import {
  computeIngredientInventorySummary,
  loadIngredients,
  loadIngredientTxns,
  hydrateInventoryFromSupabase,
  isOrderCancelledOrRefunded
} from './utils/ingredientInventoryEngine';
import {
  isFoodItemForBeu,
  computeBeuPrice,
  toBeuMenuItem,
  formatEtb,
  getOrderBeuMetrics,
  roundPricePrecision
} from './utils/beuHelpers';
import { 
  Plus, 
  Minus, 
  Trash2, 
  Check, 
  CheckCircle2, 
  ClipboardCheck,
  Clock, 
  ShoppingBag, 
  Truck, 
  Store, 
  AlertTriangle, 
  UtensilsCrossed, 
  ChefHat, 
  Send, 
  Search, 
  Camera, 
  Upload, 
  PlusCircle, 
  Sun, 
  Moon, 
  Box, 
  Boxes,
  Receipt,
  ArrowRight,
  ArrowLeft,
  User,
  Users,
  BarChart3,
  Sparkles,
  RefreshCw,
  Calendar,
  Edit3,
  Lock,
  Unlock,
  Key,
  ShieldCheck,
  Eye,
  EyeOff,
  LogOut,
  Settings,
  Smartphone,
  Download,
  Printer,
  Filter,
  FileText,
  Package,
  TrendingUp,
  Award,
  X,
  BellRing,
  LayoutDashboard,
  Wallet,
  Target,
  Tag,
  Crown,
  CupSoda,
  Salad,
  Sandwich,
  Egg,
  Utensils,
  Home,
  Globe,
  LayoutGrid,
  Delete,
  Flame,
  ChevronRight
} from 'lucide-react';
import { dbService, authService, isSupabaseConfigured, setApplyingRemoteSync, resolveFastMenuImageUrl } from './lib/supabaseClient';
import { TRANSLATIONS } from './utils/i18n';
import Drawer from './components/ui/Drawer';
import ConfirmButton from './components/ui/ConfirmButton';
import SyncStatusBadge from './components/ui/SyncStatusBadge';

export const MARAKI_REAL_FOOD_MENU = [
  { 
    id: 'm1', 
    name: 'ማራኪ ኮምቦ ሳላድ', 
    englishName: 'Maraki Combo Salad', 
    category: 'Salad',
    price: 430, 
    containerType: 'box', 
    isAvailable: true, 
    emoji: '',
    imageUrl: '/menu-images/m1.jpg',
    description: 'የተሟላ ማራኪ ኮምቦ ሳላድ በአቮካዶ፣ ዶሮና ትኩስ አትክልት'
  },
  { 
    id: 'm2', 
    name: 'ሳላድ', 
    englishName: 'Salad', 
    category: 'Salad',
    price: 320, 
    containerType: 'box', 
    isAvailable: true, 
    emoji: '',
    imageUrl: '/menu-images/m2.jpg',
    description: 'ትኩስ ሰላጣ ከአትክልትና ድሬሲንግ ጋር'
  },
  { 
    id: 'm3', 
    name: 'ፓስታ በሳላድ', 
    englishName: 'Pasta with Salad', 
    category: 'Pasta & Rice',
    price: 320, 
    containerType: 'box', 
    isAvailable: true, 
    emoji: '',
    imageUrl: '/menu-images/m3.jpg',
    description: 'ጣፋጭ የተቀቀለ ፓስታ ከትኩስ ሰላጣ ጋር'
  },
  { 
    id: 'm4', 
    name: 'ሩዝ በሳላድ', 
    englishName: 'Rice with Salad', 
    category: 'Pasta & Rice',
    price: 320, 
    containerType: 'box', 
    isAvailable: true, 
    emoji: '',
    imageUrl: '/menu-images/m4.jpg',
    description: 'ጥሩ ተደርጎ የተዘጋጀ ሩዝ ከሰላጣ ጋር'
  },
  { 
    id: 'm5', 
    name: 'ፓስታ በአትክልት', 
    englishName: 'Pasta with Vegetables', 
    category: 'Pasta & Rice',
    price: 320, 
    containerType: 'box', 
    isAvailable: true, 
    emoji: '',
    imageUrl: '/menu-images/m5.jpg',
    description: 'ፓስታ ከተለያዩ ትኩስ አትክልቶች ጋር'
  },
  { 
    id: 'm6', 
    name: 'ሩዝ በአትክልት', 
    englishName: 'Rice with Vegetables', 
    category: 'Pasta & Rice',
    price: 320, 
    containerType: 'box', 
    isAvailable: true, 
    emoji: '',
    imageUrl: '/menu-images/m6.jpg',
    description: 'በካሮት፣ አተርና ጥቅል ጎመን የተዘጋጀ አትክልት ሩዝ'
  },
  { 
    id: 'm7', 
    name: 'ፓስታ በእንቁላል', 
    englishName: 'Pasta with Egg', 
    category: 'Pasta & Rice',
    price: 320, 
    containerType: 'box', 
    isAvailable: true, 
    emoji: '',
    imageUrl: '/menu-images/m7.jpg',
    description: 'ፓስታ በእንቁላል ተዘጋጅቶ የቀረበ'
  },
  { 
    id: 'm8', 
    name: 'ሩዝ በእንቁላል', 
    englishName: 'Rice with Egg', 
    category: 'Pasta & Rice',
    price: 320, 
    containerType: 'box', 
    isAvailable: true, 
    emoji: '',
    imageUrl: '/menu-images/m8.jpg',
    description: 'በእንቁላል የተጠበሰ ጣፋጭ ሩዝ'
  },
  { 
    id: 'm9', 
    name: 'እንቁላል ፍርፍር', 
    englishName: 'Egg Firfir', 
    category: 'Eggs & Firfir',
    price: 230, 
    containerType: 'box', 
    isAvailable: true, 
    emoji: '',
    imageUrl: '/menu-images/m9.jpg',
    description: 'በባህላዊ መንገድ በሽንኩርትና ቃሪያ የተዘጋጀ እንቁላል ፍርፍር'
  },
  { 
    id: 'm10', 
    name: 'እንቁላል ስልስ', 
    englishName: 'Egg Sils', 
    category: 'Eggs & Firfir',
    price: 230, 
    containerType: 'box', 
    isAvailable: true, 
    emoji: '',
    imageUrl: '/menu-images/m10.jpg',
    description: 'በጣፋጭ የቲማቲም ስልስ የተሰራ ትኩስ እንቁላል'
  },
  { 
    id: 'm11', 
    name: 'እንቁላል ሳንድዊች', 
    englishName: 'Egg Sandwich', 
    category: 'Sandwiches',
    price: 120, 
    containerType: 'box', 
    isAvailable: true, 
    emoji: '',
    imageUrl: '/menu-images/m11.jpg',
    description: 'ትኩስ የእንቁላል ሳንድዊች በሰላጣና ቲማቲም'
  },
  { 
    id: 'm12', 
    name: 'አትክልት ሳንድዊች', 
    englishName: 'Vegetable Sandwich', 
    category: 'Sandwiches',
    price: 100, 
    containerType: 'box', 
    isAvailable: true, 
    emoji: '',
    imageUrl: '/menu-images/m12.jpg',
    description: 'በአቮካዶና ትኩስ አትክልት የተዘጋጀ ሳንድዊች'
  },
  { 
    id: 'm13', 
    name: 'ፍሩት ፓንች', 
    englishName: 'Fruit Punch', 
    category: 'Salad',
    price: 320, 
    containerType: 'box', 
    isAvailable: true, 
    emoji: '',
    imageUrl: '/menu-images/m13.jpg',
    description: 'ማንጎ፣ ፓፓያ፣ አናናስና ሙዝ በማር የተዘጋጀ የፍራፍሬ ቦውል'
  },
  { 
    id: 'm14', 
    name: 'ፍርፍር', 
    englishName: 'Firfir', 
    category: 'Eggs & Firfir',
    price: 200, 
    containerType: 'box', 
    isAvailable: true, 
    emoji: '',
    imageUrl: '/menu-images/m14.jpg',
    description: 'በበርበሬና ቅመማቅመም የተዘጋጀ የእንጀራ ፍርፍር'
  },
  { 
    id: 'm15', 
    name: 'ፓስታ በስጎ', 
    englishName: 'Pasta with Sugo', 
    category: 'Pasta & Rice',
    price: 200, 
    containerType: 'box', 
    isAvailable: true, 
    emoji: '',
    imageUrl: '/menu-images/m3.jpg',
    description: 'በልዩ የቲማቲም ስጎ የተሰራ ትኩስ ፓስታ'
  },
  { 
    id: 'm16', 
    name: 'ቴስቲሶያ', 
    englishName: 'Tasty Soya', 
    category: 'Eggs & Firfir',
    itemType: 'food',
    price: 200, 
    containerType: 'box', 
    isAvailable: true, 
    emoji: '',
    imageUrl: '/menu-images/m16.jpg',
    description: 'በጥሩ ቅመም የተዘጋጀ ጣፋጭ የአኩሪ አተር ወጥ (ቴስቲሶያ)'
  },
  {
    id: 'm17',
    name: 'የፍስክ ሰላጣ',
    englishName: 'Non-Fasting Salad',
    category: 'Salad',
    itemType: 'food',
    price: 380,
    containerType: 'box',
    isAvailable: true,
    emoji: '🥗🍗',
    imageUrl: '/menu-images/m1.jpg',
    description: 'የፍስክ ሰላጣ በትኩስ አትክልትና ፕሮቲን'
  },
  {
    id: 'm18',
    name: 'የፍስክ ሰላጣ በሩዝ',
    englishName: 'Non-Fasting Salad with Rice',
    category: 'Salad',
    itemType: 'food',
    price: 400,
    containerType: 'box',
    isAvailable: true,
    emoji: '🍚🍗',
    imageUrl: '/menu-images/m4.jpg',
    description: 'የፍስክ ሰላጣ ከሩዝ ጋር'
  },
  {
    id: 'm19',
    name: 'የሀብሀብ ቁርጥ',
    englishName: 'Watermelon Slices',
    category: 'Fresh Fruits / Kurt',
    itemType: 'food',
    price: 170,
    containerType: 'box',
    isAvailable: true,
    emoji: '🍉',
    imageUrl: '/menu-images/m13.jpg',
    description: 'ትኩስ የተቆረጠ የሀብሀብ ቁርጥ'
  },
  {
    id: 'm20',
    name: 'የፓፓያ ቁርጥ',
    englishName: 'Papaya Kurt',
    category: 'Fresh Fruits / Kurt',
    itemType: 'food',
    price: 170,
    containerType: 'box',
    isAvailable: true,
    emoji: '🥭',
    imageUrl: '/menu-images/m13.jpg',
    description: 'ትኩስ የተቆረጠ የፓፓያ ቁርጥ'
  },
  {
    id: 'm21',
    name: 'አትክልት',
    englishName: 'Atkelt',
    category: 'Fasting / Veggie Meals',
    itemType: 'food',
    price: 200,
    containerType: 'box',
    isAvailable: true,
    emoji: '🥬🥕',
    imageUrl: '/menu-images/m6.jpg',
    description: 'የጾም ትኩስ አትክልት ምግብ'
  },
  // Authentic Maraki Juices & Smoothies
  { 
    id: 'j1', 
    name: 'ማራኪ ስፔሻል ጁስ', 
    englishName: 'Maraki Special Mixed Juice', 
    category: 'Juices',
    itemType: 'juice',
    price: 180, 
    containerType: 'cup', 
    isAvailable: true, 
    emoji: '',
    imageUrl: '/menu-images/j1.jpg',
    description: 'በአቮካዶ፣ ማንጎ፣ ፓፓያና ብርቱካን የተዘጋጀ ልዩ ማራኪ ስፔሻል ጁስ'
  },
  { 
    id: 'j2', 
    name: 'ስፕሪስ ጁስ', 
    englishName: 'Spris Juice (Layered)', 
    category: 'Juices',
    itemType: 'juice',
    price: 150, 
    containerType: 'cup', 
    isAvailable: true, 
    emoji: '',
    imageUrl: '/menu-images/j2.jpg',
    description: 'ጣፋጭ የማንጎና አቮካዶ ባለሁለት ቀለም ስፕሪስ'
  },
  { 
    id: 'j3', 
    name: 'አቮካዶ ጁስ', 
    englishName: 'Avocado Juice', 
    category: 'Juices',
    itemType: 'juice',
    price: 140, 
    containerType: 'cup', 
    isAvailable: true, 
    emoji: '',
    imageUrl: '/menu-images/m1.jpg',
    description: 'ወፍራም ትኩስ አቮካዶ በሎሚና በቪምቶ'
  },
  { 
    id: 'j4', 
    name: 'ማንጎ ጁስ', 
    englishName: 'Mango Juice', 
    category: 'Juices',
    itemType: 'juice',
    price: 150, 
    containerType: 'cup', 
    isAvailable: true, 
    emoji: '',
    imageUrl: '/menu-images/j4.jpg',
    description: 'የሀዋሳ የተመረጠ ትኩስና ጣፋጭ ማንጎ ጁስ'
  },
  { 
    id: 'j5', 
    name: 'ፓፓያ ጁስ', 
    englishName: 'Papaya Juice', 
    category: 'Juices',
    itemType: 'juice',
    price: 130, 
    containerType: 'cup', 
    isAvailable: true, 
    emoji: '',
    imageUrl: '/menu-images/j5.jpg',
    description: 'በሎሚና በበረዶ የተዘጋጀ ትኩስ ፓፓያ ጁስ'
  },
  { 
    id: 'j6', 
    name: 'ብርቱካን ጁስ', 
    englishName: 'Fresh Orange Juice', 
    category: 'Juices',
    itemType: 'juice',
    price: 160, 
    containerType: 'cup', 
    isAvailable: true, 
    emoji: '',
    imageUrl: '/menu-images/j6.jpg',
    description: '100% ንፁህ የተጨመቀ የብርቱካን ጭማቂ'
  },
  { 
    id: 'j7', 
    name: 'ሐባብ ጁስ', 
    englishName: 'Watermelon Juice', 
    category: 'Juices',
    itemType: 'juice',
    price: 140, 
    containerType: 'cup', 
    isAvailable: true, 
    emoji: '',
    imageUrl: '/menu-images/j7.jpg',
    description: 'ትኩስ የበጋ ቀዝቃዛ የሐባብ ጭማቂ'
  },
  { 
    id: 'j8', 
    name: 'አናናስ ጁስ', 
    englishName: 'Pineapple Juice', 
    category: 'Juices',
    itemType: 'juice',
    price: 150, 
    containerType: 'cup', 
    isAvailable: true, 
    emoji: '',
    imageUrl: '/menu-images/j8.jpg',
    description: 'የተመረጠ ትኩስ አናናስ በበረዶ'
  }
];

export const ETHIOPIAN_MONTHS = [
  { id: 1, name: 'መስከረም', english: 'Meskerem', maxDays: 30 },
  { id: 2, name: 'ጥቅምት', english: 'Tikimt', maxDays: 30 },
  { id: 3, name: 'ኅዳር', english: 'Hidar', maxDays: 30 },
  { id: 4, name: 'ታኅሣሥ', english: 'Tahsas', maxDays: 30 },
  { id: 5, name: 'ጥር', english: 'Tir', maxDays: 30 },
  { id: 6, name: 'የካቲት', english: 'Yekatit', maxDays: 30 },
  { id: 7, name: 'መጋቢት', english: 'Megabit', maxDays: 30 },
  { id: 8, name: 'ሚያዝያ', english: 'Miyazya', maxDays: 30 },
  { id: 9, name: 'ግንቦት', english: 'Ginbot', maxDays: 30 },
  { id: 10, name: 'ሰኔ', english: 'Sene', maxDays: 30 },
  { id: 11, name: 'ሐምሌ', english: 'Hamle', maxDays: 30 },
  { id: 12, name: 'ነሐሴ', english: 'Nehase', maxDays: 30 },
  { id: 13, name: 'ጳጉሜ', english: 'Pagume', maxDays: 6 }
];

export function getTodayEthiopianDate(d = new Date()) {
  const year = d.getFullYear();
  const month = d.getMonth() + 1; // 1-12
  const day = d.getDate();

  const a = Math.floor((14 - month) / 12);
  const y = year + 4800 - a;
  const m = month + 12 * a - 3;
  const jdn = day + Math.floor((153 * m + 2) / 5) + 365 * y + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400) - 32045;

  const r = (jdn - 1723856) % 1461;
  const n = (r % 365) + 365 * Math.floor(r / 1460);
  const ethYear = 4 * Math.floor((jdn - 1723856) / 1461) + Math.floor(r / 365) - Math.floor(r / 1460);
  const ethMonthIndex = Math.floor(n / 30);
  const ethDay = (n % 30) + 1;

  const monthObj = ETHIOPIAN_MONTHS[ethMonthIndex] || ETHIOPIAN_MONTHS[0];

  return {
    year: ethYear,
    monthId: monthObj.id,
    monthName: monthObj.name,
    monthEnglish: monthObj.english,
    day: ethDay,
    formatted: `${monthObj.name} ${ethDay}, ${ethYear} ዓ.ም`
  };
}

export const DEFAULT_WAITERS = [
  { amharic: 'ሀብታሙ', english: 'Habtamu', fullName: 'ሀብታሙ (Habtamu)', emoji: '‍' },
  { amharic: 'ወንዴ', english: 'Wende', fullName: 'ወንዴ (Wende)', emoji: '‍' },
  { amharic: 'ዳዊት', english: 'Dawit', fullName: 'ዳዊት (Dawit)', emoji: '‍' },
  { amharic: 'የቢዩ አሽከርካሪ', english: 'BEU Driver', fullName: 'የቢዩ አሽከርካሪ (BEU Driver)', emoji: '' },
  { amharic: 'ፋሲል', english: 'Fassil', fullName: 'ፋሲል (Fassil)', emoji: '‍' },
  { amharic: 'በለጠ', english: 'Belete', fullName: 'በለጠ (Belete)', emoji: '‍' }
];

/**
 * Calculates effective price based on order type & channel:
 * - In BEU Delivery mode: strictly 85% of current red/final selling price (15% BEU deduction).
 *   Never applies Home 300 discount on top and never uses crossed-out originalPrice.
 * - If Home (ቤት ውስጥ) and current final price is 320 ETB, decreases to 300 ETB.
 * - All other prices use current red/final selling price (`price`).
 */
export function getDishEffectivePrice(dishOrItem, currentOrderType = 'Takeaway') {
  if (!dishOrItem) return 0;
  if (dishOrItem.isBeuItem) {
    return dishOrItem.normalFinalPrice !== undefined
      ? computeBeuPrice(dishOrItem.normalFinalPrice)
      : roundPricePrecision(dishOrItem.price || 0);
  }
  const finalSellingPrice = Number(dishOrItem.price ?? 0);
  if (currentOrderType === 'Home') {
    if (dishOrItem.homePrice !== undefined && dishOrItem.homePrice !== null && dishOrItem.homePrice !== '') {
      return Number(dishOrItem.homePrice);
    }
    if (finalSellingPrice === 320) {
      return 300;
    }
  }
  return finalSellingPrice;
}

export function getFormattedGregorianDate(d = getBusinessDateObj()) {
  return d.toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric'
  });
}

export function formatWaiterDisplayName(waiterStr) {
  if (!waiterStr) return 'አልተጠቀሰም';
  const match = waiterStr.match(/^(.*?)\s*\((.*?)\)$/);
  if (match) {
    return `${match[1]}  ${match[2]}`;
  }
  return waiterStr;
}

export default function App() {
  // Theme (Light / Dark) & Language (Amharic / English)
  const [theme, setTheme] = useState(() => {
    const saved = localStorage.getItem('maraki_theme');
    return saved === 'light' ? 'light' : 'dark';
  });
  const themeManuallySetRef = useRef(false);
  const handleToggleTheme = useCallback(() => {
    themeManuallySetRef.current = true;
    localStorage.setItem('maraki_theme_manual', '1');
    setTheme(prev => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  const [language, setLanguage] = useState(() => {
    const saved = localStorage.getItem('maraki_language');
    return saved === 'en' ? 'en' : 'am';
  });
  const [chefViewTab, setChefViewTab] = useState('menu'); // 'menu' | 'today'
  const [checkoutModalStep, setCheckoutModalStep] = useState(0); // 0 = closed, 1 = service, 2 = shift, 3 = waiter
  const orderPanelRef = useRef(null);

  const t = TRANSLATIONS[language] || TRANSLATIONS.am;

  useEffect(() => {
    const isDark = theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    document.documentElement.style.colorScheme = isDark ? 'dark' : 'light';
    const meta = document.querySelector('meta[name="color-scheme"]');
    if (meta) meta.setAttribute('content', isDark ? 'dark' : 'light');
    localStorage.setItem('maraki_theme', theme);
    dbService.saveAppState('maraki_theme', theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem('maraki_language', language);
    dbService.saveAppState('maraki_language', language);
  }, [language]);

  // --- SYSTEM SEPARATION: CHEF KITCHEN POS vs OWNER COMMAND CENTER vs SHIFT RECONCILIATION ---
  const [systemMode, setSystemMode] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    const sys = params.get('system') || params.get('role');
    if (sys === 'chef' || sys === 'owner' || sys === 'reconciliation' || sys === 'shift') {
      return sys === 'shift' ? 'reconciliation' : sys;
    }
    const saved = localStorage.getItem('maraki_system_mode');
    if (saved === 'chef' || saved === 'owner' || saved === 'reconciliation') return saved;
    return 'portal'; // Default to portal selection gateway
  });

  // Persist active tab unlock across page refreshes in sessionStorage (cleared on Logout / tab close)
  const [isChefAuth, setIsChefAuth] = useState(() => sessionStorage.getItem('maraki_session_chef_auth') === '1');
  const [isOwnerAuth, setIsOwnerAuth] = useState(() => sessionStorage.getItem('maraki_session_owner_auth') === '1');
  const [isReconciliationAuth, setIsReconciliationAuth] = useState(() => sessionStorage.getItem('maraki_session_recon_auth') === '1');

  const [ownerPassword, setOwnerPassword] = useState(() => {
    return localStorage.getItem('maraki_owner_password') || '1234';
  });
  const [chefPin, setChefPin] = useState(() => {
    return localStorage.getItem('maraki_chef_pin') || '0000';
  });
  const [reconciliationPin, setReconciliationPin] = useState(() => {
    return localStorage.getItem('maraki_reconciliation_pin') || '1111';
  });

  // Clean up any legacy persistent portal unlock flags on startup
  useEffect(() => {
    localStorage.removeItem('maraki_chef_authenticated');
    localStorage.removeItem('maraki_owner_authenticated');
    localStorage.removeItem('maraki_is_authenticated');
    localStorage.removeItem('maraki_auth_role');
  }, []);

  // Dedicated PIN/Password Entry States
  const [pinInput, setPinInput] = useState('');
  const [loginError, setLoginError] = useState(null);
  const [showPasswordText, setShowPasswordText] = useState(false);

  // Password & Shift Waiter Settings Modal (Managed by Owner)
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [newOwnerPassInput, setNewOwnerPassInput] = useState('');
  const [newChefPinInput, setNewChefPinInput] = useState('');
  const [newReconciliationPinInput, setNewReconciliationPinInput] = useState('');
  const [dayShiftWaiterInput, setDayShiftWaiterInput] = useState(() => getShiftDefaultWaiters().Day);
  const [nightShiftWaiterInput, setNightShiftWaiterInput] = useState(() => getShiftDefaultWaiters().Night);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [clearConfirmPass, setClearConfirmPass] = useState('');
  const [clearIncludeSettings, setClearIncludeSettings] = useState(false);
  const [clearConfirmError, setClearConfirmError] = useState('');

  // --- PWA MOBILE / DESKTOP APP INSTALL STATE ---
  const [deferredPrompt, setDeferredPrompt] = useState(null);
  const [canInstallPWA, setCanInstallPWA] = useState(false);

  useEffect(() => {
    const handleBeforeInstall = (e) => {
      e.preventDefault();
      setDeferredPrompt(e);
      setCanInstallPWA(true);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    return () => window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
  }, []);

  const handleInstallApp = async () => {
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setCanInstallPWA(false);
        showToast(' አፕሊኬሽኑ ተጭኗል!');
      }
      setDeferredPrompt(null);
    } else {
      alert(" በስልክዎ ወይም በኮምፒውተርዎ ላይ አፑን ለመጫን:\n\n• በ Chrome: ከላይ ባለ ሶስት ነጥብ (⋮) ነክተው 'Install app' ወይም 'Add to Home Screen' ይጫኑ።\n• በ Safari (iPhone): ከታች Share (ማጋሪያ) ምልክት ነክተው 'Add to Home Screen' ይጫኑ።");
    }
  };

  // --- AUTOMATIC ETHIOPIAN CALENDAR STATE ---
  const [orderEthDate, setOrderEthDate] = useState(() => getBusinessEthiopianDate());
  const [showEthDateModal, setShowEthDateModal] = useState(false);
  const [editingDateTarget, setEditingDateTarget] = useState('current'); // 'current' or orderId
  const [modalDay, setModalDay] = useState(orderEthDate.day);
  const [modalMonthId, setModalMonthId] = useState(orderEthDate.monthId);
  const [modalYear, setModalYear] = useState(orderEthDate.year);

  // --- ORDER STEPPER STATE (1: Food -> 2: Shift/BEU -> 3: Waiter -> 4: Submit) ---
  const [orderStep, setOrderStep] = useState(1);

  // Order Type: 'Takeaway' (default) vs 'Home' (Dine-in with 320 -> 300 ETB price rule)
  const [orderType, setOrderType] = useState('Takeaway');

  // Cart / Food Selection
  const [cart, setCart] = useState([]);

  // Step 2 Selection: 'Day' | 'Night' | 'BEU'
  const [selectedShiftType, setSelectedShiftType] = useState(() => getCurrentBusinessShift()); // 'Day', 'Night', 'BEU'
  const [beuOrderId, setBeuOrderId] = useState('');

  // Step 3 Selection: Waiter who takes it
  const [waitersList, setWaitersList] = useState(() => {
    const saved = localStorage.getItem('maraki_waiters_list_v3');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0 && parsed[0].amharic) {
          return parsed;
        }
      } catch (e) {
        console.warn('Fallback to default waiters');
      }
    }
    return DEFAULT_WAITERS;
  });
  const [selectedWaiter, setSelectedWaiter] = useState('ሀብታሙ (Habtamu)');
  const [customWaiterName, setCustomWaiterName] = useState('');
  const [showAddWaiterInput, setShowAddWaiterInput] = useState(false);

  // Order Submission Success Flash Modal
  const [orderSuccessModal, setOrderSuccessModal] = useState(null);

  // Database of Sent Orders
  const [sentOrders, setSentOrders] = useState(() => {
    const cleared = localStorage.getItem('maraki_sent_orders_cleared_v3');
    if (!cleared) {
      localStorage.removeItem('maraki_chef_sent_orders');
      localStorage.setItem('maraki_sent_orders_cleared_v3', 'true');
      return [];
    }
    const saved = localStorage.getItem('maraki_chef_sent_orders');
    return saved ? JSON.parse(saved) : [];
  });

  // Food Menu & Juice Rate (Owner-controlled, persisted to localStorage)
  const [foodMenu, setFoodMenu] = useState(() => {
    try {
      const saved = localStorage.getItem('maraki_chef_food_menu_v2');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.map(item => ({
            ...item,
            imageUrl: resolveFastMenuImageUrl(item.id, item.imageUrl)
          }));
        }
      }
      return MARAKI_REAL_FOOD_MENU;
    } catch (e) {
      return MARAKI_REAL_FOOD_MENU;
    }
  });

  /**
   * BEU food menu derived dynamically from foodMenu (food-only, 85% of final price).
   * Used silently behind the scenes when taker is BEU Delivery; never duplicates products.
   */
  const beuFoodMenu = useMemo(() => {
    return foodMenu.filter(isFoodItemForBeu).map(toBeuMenuItem);
  }, [foodMenu]);
  const [standardJuicePrice, setStandardJuicePrice] = useState(() => {
    const saved = Number(localStorage.getItem('maraki_standard_juice_price'));
    return saved > 0 ? saved : 220;
  });
  const [activeCategory, setActiveCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const deferredSearchQuery = useDeferredValue(searchQuery);

  // Damaged Boxes Tracking
  const [wasteBoxes, setWasteBoxes] = useState(() => {
    const saved = localStorage.getItem('maraki_waste_boxes');
    return saved ? Number(saved) : 0;
  });
  const [stockVersion, setStockVersion] = useState(0);
  const [showWasteModal, setShowWasteModal] = useState(false);
  const [wasteCountInput, setWasteCountInput] = useState(1);
  const [wasteReason, setWasteReason] = useState('Box Damaged / Dropped');

  // --- OWNER DASHBOARD FILTERS & CONTROLS ---
  const [ownerDateRange, setOwnerDateRange] = useState('today'); // 'today' | 'all' | 'custom'
  const [ownerSelectedCustomDate, setOwnerSelectedCustomDate] = useState('');
  const [ownerSection, setOwnerSection] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    const sec = params.get('section');
    const valid = ['dashboard', 'analysis', 'stock', 'ingredients', 'menu', 'finance', 'plans', 'orders'];
    if (sec && valid.includes(sec)) return sec;
    const saved = localStorage.getItem('maraki_owner_active_section');
    if (saved && valid.includes(saved)) return saved;
    return 'dashboard';
  });
  useEffect(() => {
    localStorage.setItem('maraki_owner_active_section', ownerSection);
  }, [ownerSection]);

  // Settlements History for Owner Income Analysis
  const [settlementsHistory, setSettlementsHistory] = useState(() => {
    try {
      const saved = localStorage.getItem('maraki_shift_settlements');
      return saved ? JSON.parse(saved) : [];
    } catch (e) {
      return [];
    }
  });

  useEffect(() => {
    const handleStorageChange = (e) => {
      if (e.key === 'maraki_shift_settlements' && e.newValue) {
        try {
          setSettlementsHistory(JSON.parse(e.newValue));
        } catch (err) {}
      }
      if (e.key === 'maraki_chef_food_menu_v2' && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue);
          if (Array.isArray(parsed)) setFoodMenu(parsed);
        } catch (err) {}
      }
    };
    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, []);
  const [ownerSearchQuery, setOwnerSearchQuery] = useState('');
  const deferredOwnerSearchQuery = useDeferredValue(ownerSearchQuery);
  const [isFilterPending, startFilterTransition] = useTransition();
  const [ownerShiftFilter, setOwnerShiftFilter] = useState('all'); // 'all' | 'Day' | 'Night' | 'BEU' | 'Takeaway' | 'Home'
  const [ownerWaiterFilter, setOwnerWaiterFilter] = useState('all');
  const [ownerStatusFilter, setOwnerStatusFilter] = useState('all'); // 'all' | 'cooked' | 'taken'
  const [selectedOrderForView, setSelectedOrderForView] = useState(null); // Full Ticket Modal viewer
  const [boxInventoryInitial, setBoxInventoryInitial] = useState(() => {
    return Number(localStorage.getItem('maraki_box_starting_stock')) || 500;
  });
  const [showBoxStockModal, setShowBoxStockModal] = useState(false);
  const [boxStockInput, setBoxStockInput] = useState('');

  // --- CHEF DAILY BOXES IN HAND & CUP STOCK CONTROL ---
  const [chefBoxDailyMap, setChefBoxDailyMap] = useState(() => loadChefBoxDailyMap());
  const [showChefBoxOpeningModal, setShowChefBoxOpeningModal] = useState(false);
  const [chefOpeningBoxesInput, setChefOpeningBoxesInput] = useState('');
  const [chefOpeningChofanBoxesInput, setChefOpeningChofanBoxesInput] = useState('');
  const [showChefReceiveBoxModal, setShowChefReceiveBoxModal] = useState(false);
  const [chefReceiveBoxQty, setChefReceiveBoxQty] = useState('');
  const [chefReceiveBoxType, setChefReceiveBoxType] = useState('standard_box');
  const [chefReceiveBoxNote, setChefReceiveBoxNote] = useState('');
  const [chefBoxShortageAlert, setChefBoxShortageAlert] = useState(null);
  const [chefOpeningBoxError, setChefOpeningBoxError] = useState('');
  const [chefReceiveBoxError, setChefReceiveBoxError] = useState('');

  const todayIsoDate = getBusinessIsoDate(new Date());
  const livePackagingAudit = useMemo(() => {
    return computePackagingAudit({ orders: sentOrders, settlements: settlementsHistory, menuItems: foodMenu });
  }, [sentOrders, settlementsHistory, foodMenu, stockVersion]);

  const chefBoxStatus = useMemo(() => {
    return computeChefDailyBoxStatus({
      dateIso: todayIsoDate,
      orders: sentOrders,
      menuItems: foodMenu,
      dailyMap: chefBoxDailyMap
    });
  }, [todayIsoDate, sentOrders, foodMenu, chefBoxDailyMap]);

  // Prompt Chef to confirm boxes in hand at start of day when logging in
  useEffect(() => {
    if (systemMode === 'chef' && isChefAuth && !chefBoxStatus.isConfirmed) {
      if (chefBoxStatus.prevDateIso) {
        setChefOpeningBoxesInput(String(chefBoxStatus.suggestedOpeningStandardBoxes ?? chefBoxStatus.suggestedOpeningBoxes ?? 0));
        setChefOpeningChofanBoxesInput(String(chefBoxStatus.suggestedOpeningChofanBoxes ?? 0));
      } else {
        setChefOpeningBoxesInput('');
        setChefOpeningChofanBoxesInput('');
      }
      setShowChefBoxOpeningModal(true);
    }
  }, [systemMode, isChefAuth, chefBoxStatus.isConfirmed]);

  const handleConfirmChefOpeningBoxes = (e) => {
    e.preventDefault();
    const stdVal = Math.max(0, Number(chefOpeningBoxesInput) || 0);
    const chofanVal = Math.max(0, Number(chefOpeningChofanBoxesInput) || 0);
    const totalVal = stdVal + chofanVal;
    if (chefBoxStatus.prevDateIso) {
      const minStd = chefBoxStatus.suggestedOpeningStandardBoxes ?? 0;
      const minChofan = chefBoxStatus.suggestedOpeningChofanBoxes ?? 0;
      if (stdVal < minStd) {
        setChefOpeningBoxError(
          `Normal boxes cannot be less than yesterday's remaining (${minStd}). If more were added, enter the new total.`
        );
        return;
      }
      if (chofanVal < minChofan) {
        setChefOpeningBoxError(
          `Chao Fan boxes cannot be less than yesterday's remaining (${minChofan}). If more were added, enter the new total.`
        );
        return;
      }
    }
    if (
      livePackagingAudit.standardBoxes?.bought > 0 &&
      stdVal > livePackagingAudit.standardBoxes.totalRemaining
    ) {
      setChefOpeningBoxError(
        `Normal boxes cannot exceed Supabase stock (${livePackagingAudit.standardBoxes.totalRemaining} remaining).`
      );
      return;
    }
    if (
      livePackagingAudit.chofanBoxes?.bought > 0 &&
      chofanVal > livePackagingAudit.chofanBoxes.totalRemaining
    ) {
      setChefOpeningBoxError(
        `Chao Fan boxes cannot exceed Supabase stock (${livePackagingAudit.chofanBoxes.totalRemaining} remaining).`
      );
      return;
    }
    if (
      livePackagingAudit.boxes.bought > 0 &&
      totalVal > livePackagingAudit.boxes.totalRemaining
    ) {
      setChefOpeningBoxError(
        `Cannot exceed Supabase stock (${livePackagingAudit.boxes.totalRemaining} box(es) remaining).`
      );
      return;
    }
    setChefOpeningBoxError('');
    const nextMap = recordChefBoxOpening({
      dateIso: todayIsoDate,
      ethDate: orderEthDate.formatted,
      openingStandardBoxes: stdVal,
      openingChofanBoxes: chofanVal,
      openingBoxesInHand: totalVal,
      staffName: 'Chef Almaz'
    });
    setChefBoxDailyMap(nextMap);
    dbService.saveAppStateImmediate(CHEF_BOX_DAILY_KEY, nextMap);
    setStockVersion(v => v + 1);
    setShowChefBoxOpeningModal(false);
    showToast(`Confirmed ${stdVal} normal + ${chofanVal} Chao Fan boxes in hand`);
  };

  const handleChefReceiveBoxes = (e) => {
    e.preventDefault();
    const qty = Math.max(0, Number(chefReceiveBoxQty) || 0);
    if (qty <= 0) {
      setChefReceiveBoxError('Enter a quantity greater than 0.');
      return;
    }
    if (
      livePackagingAudit.boxes.bought > 0 &&
      qty > livePackagingAudit.boxes.storageRemaining
    ) {
      setChefReceiveBoxError(
        livePackagingAudit.boxes.storageRemaining <= 0
          ? 'Overall storage stock is 0 in Supabase. Admin must record a box purchase first.'
          : `Only ${livePackagingAudit.boxes.storageRemaining} box(es) available in Supabase storage.`
      );
      return;
    }
    setChefReceiveBoxError('');
    const { dailyMap: nextMap, manualIssues: nextIssues } = recordChefBoxReceipt({
      dateIso: todayIsoDate,
      ethDate: orderEthDate.formatted,
      qty,
      boxType: chefReceiveBoxType,
      note: chefReceiveBoxNote.trim(),
      staffName: 'Chef Almaz'
    });
    setChefBoxDailyMap(nextMap);
    dbService.saveAppStateImmediate(CHEF_BOX_DAILY_KEY, nextMap);
    dbService.saveAppStateImmediate('maraki_box_manual_issues_v1', nextIssues);
    setStockVersion(v => v + 1);
    setChefReceiveBoxQty('');
    setChefReceiveBoxNote('');
    setChefBoxShortageAlert(null);
    setShowChefReceiveBoxModal(false);
    showToast(` Added ${qty} boxes to your hand (deducted from overall stock)`);
  };

  // Toast message
  const [toastMessage, setToastMessage] = useState(null);
  const showToast = (msg) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  // Persist State
  useEffect(() => {
    localStorage.setItem('maraki_chef_sent_orders', JSON.stringify(sentOrders));
  }, [sentOrders]);

  useEffect(() => {
    localStorage.setItem('maraki_chef_food_menu_v2', JSON.stringify(foodMenu));
  }, [foodMenu]);

  useEffect(() => {
    localStorage.setItem('maraki_standard_juice_price', String(standardJuicePrice));
    dbService.saveAppState('maraki_standard_juice_price', standardJuicePrice);
  }, [standardJuicePrice]);

  useEffect(() => {
    localStorage.setItem('maraki_waiters_list_v3', JSON.stringify(waitersList));
    dbService.saveAppState('maraki_waiters_list_v3', waitersList);
  }, [waitersList]);

  useEffect(() => {
    localStorage.setItem('maraki_waste_boxes', wasteBoxes.toString());
    dbService.saveAppState('maraki_waste_boxes', wasteBoxes);
  }, [wasteBoxes]);

  const recentSubmittedOrderTimesRef = useRef(new Map());

  // Fetch all latest data (app_state, menu_items, orders, expenses, adari) from Supabase
  const syncFromSupabase = useCallback(async () => {
    if (!isSupabaseConfigured) return null;
    const [remoteState, remoteMenu, remoteOrders, remoteExpenses, remoteAdari] = await Promise.all([
      dbService.fetchAllAppState(),
      dbService.fetchMenuItems(),
      dbService.fetchOrders(),
      dbService.fetchExpenses(),
      dbService.fetchAdari()
    ]);

    setApplyingRemoteSync(true);
    try {
      if (remoteState && typeof remoteState === 'object') {
        Object.entries(remoteState).forEach(([key, val]) => {
          if (val === undefined) return;
          if (key === 'maraki_theme' && (themeManuallySetRef.current || localStorage.getItem('maraki_theme'))) {
            return;
          }
          const serialized = typeof val === 'string' ? val : JSON.stringify(val);
          localStorage.setItem(key, serialized);
        });

        if (Array.isArray(remoteState.maraki_shift_settlements)) {
          setSettlementsHistory(remoteState.maraki_shift_settlements);
        }
        if (Array.isArray(remoteState.maraki_waiters_list_v3)) {
          setWaitersList(remoteState.maraki_waiters_list_v3);
        }
        if (Number(remoteState.maraki_standard_juice_price) > 0) {
          setStandardJuicePrice(Number(remoteState.maraki_standard_juice_price));
        }
        if (remoteState.maraki_waste_boxes !== undefined) {
          setWasteBoxes(Number(remoteState.maraki_waste_boxes) || 0);
        }
        if (remoteState.maraki_box_starting_stock !== undefined) {
          setBoxInventoryInitial(Number(remoteState.maraki_box_starting_stock) || 0);
        }
        if (remoteState[CHEF_BOX_DAILY_KEY] && typeof remoteState[CHEF_BOX_DAILY_KEY] === 'object') {
          saveChefBoxDailyMap(remoteState[CHEF_BOX_DAILY_KEY]);
          setChefBoxDailyMap(remoteState[CHEF_BOX_DAILY_KEY]);
        }
        if (typeof remoteState.maraki_owner_password === 'string' && remoteState.maraki_owner_password) {
          setOwnerPassword(remoteState.maraki_owner_password);
        }
        if (typeof remoteState.maraki_chef_pin === 'string' && remoteState.maraki_chef_pin) {
          setChefPin(remoteState.maraki_chef_pin);
        }
        if (typeof remoteState.maraki_reconciliation_pin === 'string' && remoteState.maraki_reconciliation_pin) {
          setReconciliationPin(remoteState.maraki_reconciliation_pin);
        }
        if (
          !themeManuallySetRef.current &&
          !localStorage.getItem('maraki_theme_manual') &&
          (remoteState.maraki_theme === 'dark' || remoteState.maraki_theme === 'light')
        ) {
          setTheme(remoteState.maraki_theme);
        }
        if (remoteState.maraki_language === 'en' || remoteState.maraki_language === 'am') {
          setLanguage(remoteState.maraki_language);
        }
      }

      if ((!remoteState || !remoteState.maraki_actual_expenses) && Array.isArray(remoteExpenses) && remoteExpenses.length > 0) {
        localStorage.setItem('maraki_actual_expenses', JSON.stringify(remoteExpenses));
      }

      if (Array.isArray(remoteAdari) && remoteAdari.length > 0 && (!remoteState || !Array.isArray(remoteState.maraki_waiter_pending_debts))) {
        const mappedDebts = remoteAdari.map(row =>
          row.items && typeof row.items === 'object' && !Array.isArray(row.items)
            ? { ...row.items, status: row.status === 'paid' ? 'completed' : (row.items.status || 'pending') }
            : {
                id: row.id,
                waiterName: row.customer_name,
                totalAmount: Number(row.amount) || 0,
                remainingAmount: row.status === 'paid' ? 0 : Number(row.amount) || 0,
                totalUnits: Number(row.amount) || 0,
                remainingUnits: row.status === 'paid' ? 0 : Number(row.amount) || 0,
                unitPrice: 1,
                status: row.status === 'paid' ? 'completed' : 'pending',
                createdAt: row.created_at
              }
        );
        localStorage.setItem('maraki_waiter_pending_debts', JSON.stringify(mappedDebts));
      }

      if (Array.isArray(remoteMenu) && remoteMenu.length > 0) {
        setFoodMenu(prev => {
          const prevById = new Map(prev.map(i => [i.id, i]));
          return remoteMenu.map(item => {
            const existing = prevById.get(item.id);
            const fastImageUrl = resolveFastMenuImageUrl(item.id, item.imageUrl ?? existing?.imageUrl);
            return existing
              ? {
                  ...existing,
                  ...item,
                  imageUrl: fastImageUrl,
                  homePrice: item.homePrice ?? existing.homePrice ?? null,
                  originalPrice: item.originalPrice ?? existing.originalPrice ?? null
                }
              : { ...item, imageUrl: fastImageUrl };
          });
        });
      }

      if (Array.isArray(remoteOrders)) {
        const now = Date.now();
        setSentOrders(prev => {
          const merged = new Map();
          remoteOrders.forEach(o => merged.set(o.id, o));
          // Only retain local orders submitted in the last 15s while their DB write settles
          prev.forEach(o => {
            const submittedAt = recentSubmittedOrderTimesRef.current.get(o.id);
            if (!merged.has(o.id) && submittedAt && now - submittedAt < 15000) {
              merged.set(o.id, o);
            }
          });
          return Array.from(merged.values()).sort(
            (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
          );
        });
      }

      await hydrateInventoryFromSupabase(remoteState);
      setStockVersion(v => v + 1);
      window.dispatchEvent(new CustomEvent('maraki-supabase-synced'));
      return remoteOrders || null;
    } finally {
      setTimeout(() => setApplyingRemoteSync(false), 100);
    }
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured) return undefined;
    syncFromSupabase();

    const intervalId = setInterval(() => {
      if (document.visibilityState === 'visible') {
        syncFromSupabase();
      }
    }, 20000);

    const handleFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        syncFromSupabase();
      }
    };

    window.addEventListener('focus', handleFocusOrVisible);
    document.addEventListener('visibilitychange', handleFocusOrVisible);
    return () => {
      clearInterval(intervalId);
      window.removeEventListener('focus', handleFocusOrVisible);
      document.removeEventListener('visibilitychange', handleFocusOrVisible);
    };
  }, [syncFromSupabase, systemMode]);

  const handleUpdateMenu = async (updatedMenu) => {
    setFoodMenu(updatedMenu);
    localStorage.setItem('maraki_chef_food_menu_v2', JSON.stringify(updatedMenu));
    await dbService.syncMenuItems(updatedMenu, foodMenu);
    window.dispatchEvent(new CustomEvent('maraki-supabase-synced'));
  };

  const handleUpdateChefOrder = useCallback(async (updatedOrder) => {
    if (!updatedOrder || !updatedOrder.id) return;
    setSentOrders(prev => prev.map(o => (o.id === updatedOrder.id ? updatedOrder : o)));
    await dbService.updateOrder(updatedOrder.id, updatedOrder);
  }, []);

  const handleDeleteChefOrderFromSheet = useCallback(async (orderId) => {
    if (!orderId) return;
    setSentOrders(prev => prev.filter(o => o.id !== orderId));
    setStockVersion(v => v + 1);
    await dbService.deleteOrder(orderId);
  }, []);

  // Auto-return to menu after successful order submission without needing manual interaction
  useEffect(() => {
    if (!orderSuccessModal) return;
    const timer = setTimeout(() => {
      setOrderSuccessModal(null);
      clearCurrentOrder();
    }, 2500); // 2.5 seconds: confirms order on screen, then smoothly auto-returns straight to the food menu
    return () => clearTimeout(timer);
  }, [orderSuccessModal]);

  // --- CART / FOOD SELECTION ACTIONS ---
  const toggleOrAddFood = (dish) => {
    setCart(prev => {
      const existing = prev.find(i => i.id === dish.id);
      if (existing) {
        return prev.map(i => i.id === dish.id ? { ...i, qty: i.qty + 1 } : i);
      }
      return [...prev, { ...dish, qty: 1 }];
    });
  };

  const updateCartQty = (dishId, delta) => {
    setCart(prev => prev.map(i => {
      if (i.id === dishId) {
        const nextQty = i.qty + delta;
        return nextQty > 0 ? { ...i, qty: nextQty } : null;
      }
      return i;
    }).filter(Boolean));
  };

  const removeDishFromCart = (dishId) => {
    setCart(prev => prev.filter(i => i.id !== dishId));
  };

  const clearCurrentOrder = () => {
    setCart([]);
    setOrderStep(1);
    setCheckoutModalStep(0);
    setOrderType('Takeaway');
    setSelectedShiftType(getCurrentBusinessShift());
    setActiveCategory('All');
    setSearchQuery('');
    setBeuOrderId('');
    setCustomWaiterName('');
    setShowAddWaiterInput(false);
  };

  // Keep cart items synchronized whenever Owner edits foodMenu
  useEffect(() => {
    setCart(prev => {
      if (prev.length === 0) return prev;
      let changed = false;
      const updated = prev
        .map(cartItem => {
          const liveItem = foodMenu.find(f => f.id === cartItem.id);
          if (!liveItem || liveItem.isAvailable === false) {
            changed = true;
            return null;
          }
          if (cartItem.price !== liveItem.price || cartItem.homePrice !== liveItem.homePrice) {
            changed = true;
            return { ...liveItem, qty: cartItem.qty };
          }
          return cartItem;
        })
        .filter(Boolean);
      return changed ? updated : prev;
    });
  }, [foodMenu]);

  // Packaging & Amount Math for Chef UI (normal menu prices shown to chef)
  const totalSubtotal = roundPricePrecision(
    cart.reduce((sum, item) => {
      const effectivePrice = getDishEffectivePrice(item, orderType);
      return sum + effectivePrice * item.qty;
    }, 0)
  );

  const menuLookupMap = useMemo(() => {
    const m = {};
    foodMenu.forEach(item => { if (item?.id) m[item.id] = item; });
    return m;
  }, [foodMenu]);

  const totalBoxesInOrder = orderType === 'Takeaway'
    ? cart.reduce((sum, item) => sum + (getDishBoxType(item, menuLookupMap) === 'cup' ? 0 : item.qty), 0)
    : 0;

  // --- SUBMIT ORDER ---
  // Behind the scenes: if taker is BEU Driver or channel is BEU Delivery,
  // automatically apply BEU menu price (Current Final Price * 0.85, food items only)
  // and send full BEU + 15% deduction breakdown to the Owner without showing the process to the chef.
  const handleFinalSubmit = async () => {
    if (cart.length === 0) {
      showToast(' እባክዎ ቢያንስ አንድ ምግብ ይምረጡ (Please choose at least 1 food item)');
      setOrderStep(1);
      return;
    }

    const effectiveWaiter = customWaiterName.trim() || selectedWaiter;
    const isBeuTaker = /beu|ቢዩ/i.test(effectiveWaiter);
    const isBeu = selectedShiftType === 'BEU' || isBeuTaker;
    const finalOrderType = isBeu ? 'Takeaway' : orderType;
    const shiftLabel = selectedShiftType === 'Night' ? 'Night Shift' : 'Day Shift';
    const channelLabel = isBeu
      ? 'BEU Delivery'
      : (finalOrderType === 'Home' ? 'In-Store Home' : 'In-Store Takeaway');
    const finalPayment = isBeu ? 'BEU Account' : 'Kitchen Dispatch';

    // Chef receipt display items (keeps normal menu pricing on the chef confirmation view)
    const chefDisplayItems = cart.map(i => {
      const liveItem = foodMenu.find(f => f.id === i.id) || i;
      const chefUnitPrice = getDishEffectivePrice(liveItem, finalOrderType);
      return {
        id: i.id,
        name: i.name,
        englishName: i.englishName,
        qty: i.qty,
        price: chefUnitPrice
      };
    });
    const chefDisplayTotal = roundPricePrecision(
      chefDisplayItems.reduce((sum, i) => sum + i.price * i.qty, 0)
    );

    // Owner order items: when BEU Delivery/Driver is chosen, automatically pull from live beuFoodMenu
    // (food items only, 85% of current red/final selling price; non-food drinks never receive BEU food pricing).
    const frozenItems = cart.map(i => {
      const liveItem = foodMenu.find(f => f.id === i.id) || i;
      const beuEntry = isBeu && isFoodItemForBeu(liveItem)
        ? (beuFoodMenu.find(b => b.id === i.id) || toBeuMenuItem(liveItem))
        : null;
      const normalFinalPrice = Number(liveItem.price ?? i.price ?? 0);
      const soldUnitPrice = beuEntry
        ? beuEntry.price
        : getDishEffectivePrice(liveItem, finalOrderType);
      const itemBeuApplied = Boolean(beuEntry);
      return {
        id: i.id,
        name: i.name,
        englishName: i.englishName,
        qty: i.qty,
        price: soldUnitPrice,
        normalPrice: itemBeuApplied ? beuEntry.normalFinalPrice : soldUnitPrice,
        beuDeductionPerUnit: itemBeuApplied ? beuEntry.beuDeduction : 0,
        beuDeductionPct: itemBeuApplied ? 15 : 0,
        basePrice: normalFinalPrice,
        homePrice: liveItem.homePrice ?? null,
        containerType: liveItem.containerType || 'box',
        itemType: liveItem.itemType || (liveItem.containerType === 'cup' ? 'juice' : 'food'),
        isBeuItem: itemBeuApplied
      };
    });

    const hasBeuFood = frozenItems.some(i => i.isBeuItem);
    const frozenNormalSubtotal = roundPricePrecision(
      frozenItems.reduce((sum, i) => sum + i.normalPrice * i.qty, 0)
    );
    const frozenTotalAmount = roundPricePrecision(
      frozenItems.reduce((sum, i) => sum + i.price * i.qty, 0)
    );
    const frozenDeductionAmount = isBeu && hasBeuFood
      ? Math.max(0, roundPricePrecision(frozenNormalSubtotal - frozenTotalAmount))
      : 0;
    const frozenCupsCount = frozenItems.reduce(
      (sum, i) => sum + (getDishBoxType(i, menuLookupMap) === 'cup' ? i.qty : 0),
      0
    );
    const frozenBoxesCount = finalOrderType === 'Takeaway'
      ? frozenItems.reduce((sum, i) => sum + (getDishBoxType(i, menuLookupMap) === 'cup' ? 0 : i.qty), 0)
      : 0;

    // Enforce Chef's Boxes-in-Hand control for Takeaway orders
    if (frozenBoxesCount > 0 && chefBoxStatus.boxesLeftInHand < frozenBoxesCount) {
      const shortfall = Math.max(1, frozenBoxesCount - chefBoxStatus.boxesLeftInHand);
      setChefBoxShortageAlert({
        needed: frozenBoxesCount,
        available: chefBoxStatus.boxesLeftInHand
      });
      setChefReceiveBoxQty(String(shortfall));
      setShowChefReceiveBoxModal(true);
      showToast(` Not enough boxes in hand! Need ${frozenBoxesCount}, only ${chefBoxStatus.boxesLeftInHand} left. Please receive boxes first.`);
      return;
    }

    // Enforce Juice Cup stock control when cups are tracked and out of stock / insufficient
    if (
      frozenCupsCount > 0 &&
      livePackagingAudit.cups.bought > 0 &&
      livePackagingAudit.cups.totalRemaining < frozenCupsCount
    ) {
      showToast(` Juice Cups out of stock! Need ${frozenCupsCount} cup(s), only ${livePackagingAudit.cups.totalRemaining} left in stock.`);
      return;
    }

    const orderId = `food-${Date.now()}`;
    const orderData = {
      id: orderId,
      chefName: 'Chef Almaz',
      shift: shiftLabel,
      channel: channelLabel,
      orderType: finalOrderType, // 'Takeaway' | 'Home'
      waiterName: effectiveWaiter,
      status: 'ተዘጋጅቶ ተወስዷል (Cooked & Taken)',
      cookedAt: new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true }),
      takenByWaiter: effectiveWaiter,
      ethiopianDate: orderEthDate.formatted,
      ethiopianDay: orderEthDate.day,
      ethiopianMonth: orderEthDate.monthName,
      ethiopianYear: orderEthDate.year,
      gregorianDateFormatted: getFormattedGregorianDate(),
      beuOrderId: isBeu ? (beuOrderId.trim() || 'BEU-Direct') : null,
      paymentMethod: finalPayment,
      totalAmount: frozenTotalAmount,
      boxesCount: frozenBoxesCount,
      cupsCount: frozenCupsCount,
      // BEU Delivery metadata — stored for historical accuracy & Owner reporting
      isBeuOrder: isBeu,
      beuDeductionPct: isBeu && hasBeuFood ? 15 : 0,
      normalSubtotal: frozenNormalSubtotal,
      beuDeductionAmount: frozenDeductionAmount,
      items: frozenItems,
      timestamp: new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true }),
      createdAt: new Date().toISOString()
    };

    // 1. OPTIMISTIC UI: Save Owner BEU order & show Chef her clean normal receipt confirmation
    recentSubmittedOrderTimesRef.current.set(orderData.id, Date.now());
    setSentOrders(prev => [orderData, ...prev]);
    setOrderSuccessModal({
      ...orderData,
      items: chefDisplayItems,
      totalAmount: chefDisplayTotal,
      foodSummary: chefDisplayItems.map(i => `${i.qty}x ${i.name}`).join(', ')
    });
    clearCurrentOrder();

    // 2. BACKGROUND RECONCILIATION: Persist order to Supabase
    (async () => {
      try {
        await dbService.saveOrder({
          ...orderData,
          staffName: 'Chef Almaz',
          cupsCount: frozenCupsCount,
          cupsUsed: frozenCupsCount,
          boxesUsed: frozenBoxesCount
        });
        setStockVersion(v => v + 1);
      } catch (err) {
        console.warn('Background sync warning (order preserved locally):', err);
      }
    })();

    // If new custom waiter was typed, save to permanent list
    if (customWaiterName.trim()) {
      const name = customWaiterName.trim();
      const existing = waitersList.find(w => w.fullName === name || w.amharic === name || w.english === name);
      if (!existing) {
        setWaitersList(prev => [...prev, { amharic: name, english: name, fullName: name, emoji: '' }]);
      }
    }
  };

  // Add custom waiter permanently
  const handleAddCustomWaiter = (e) => {
    e.preventDefault();
    if (customWaiterName.trim()) {
      const name = customWaiterName.trim();
      const existing = waitersList.find(w => w.fullName === name || w.amharic === name || w.english === name);
      if (!existing) {
        setWaitersList(prev => [...prev, { amharic: name, english: name, fullName: name, emoji: '' }]);
      }
      setSelectedWaiter(name);
      setCustomWaiterName('');
      setShowAddWaiterInput(false);
      showToast(`Added "${name}" to Waiters`);
    }
  };

  // --- ETHIOPIAN DATE MODAL HANDLERS ---
  const openEthDateModal = (target = 'current', targetOrder = null) => {
    setEditingDateTarget(target);
    if (target === 'current' || target === 'filter') {
      setModalDay(orderEthDate.day);
      setModalMonthId(orderEthDate.monthId);
      setModalYear(orderEthDate.year);
    } else if (targetOrder) {
      setModalDay(targetOrder.ethiopianDay || 10);
      const mObj = ETHIOPIAN_MONTHS.find(m => m.name === targetOrder.ethiopianMonth) || ETHIOPIAN_MONTHS[2];
      setModalMonthId(mObj.id);
      setModalYear(targetOrder.ethiopianYear || 2019);
    }
    setShowEthDateModal(true);
  };

  const handleSaveEthDate = (e) => {
    e?.preventDefault();
    const monthObj = ETHIOPIAN_MONTHS.find(m => m.id === Number(modalMonthId)) || ETHIOPIAN_MONTHS[0];
    const formatted = `${monthObj.name} ${modalDay}, ${modalYear} ዓ.ም`;

    if (editingDateTarget === 'current') {
      setOrderEthDate({
        day: Number(modalDay),
        monthId: monthObj.id,
        monthName: monthObj.name,
        monthEnglish: monthObj.english,
        year: Number(modalYear),
        formatted
      });
      showToast(`ቀን ተስተካክሏል፡ ${formatted}`);
    } else if (editingDateTarget === 'filter') {
      setOwnerSelectedCustomDate(formatted);
      setOwnerDateRange('custom');
      showToast(` Showing orders for: ${formatted}`);
    } else {
      // Edit past order in sentOrders
      dbService.updateOrder(editingDateTarget, { ethiopianDate: formatted });
      setSentOrders(prev => prev.map(o => {
        if (o.id === editingDateTarget) {
          return {
            ...o,
            ethiopianDate: formatted,
            ethiopianDay: Number(modalDay),
            ethiopianMonth: monthObj.name,
            ethiopianYear: Number(modalYear)
          };
        }
        return o;
      }));
      showToast(`የትዕዛዝ ቀን ተስተካክሏል፡ ${formatted}`);
    }
    setShowEthDateModal(false);
  };

  const handleResetToTodayEthDate = () => {
    const today = getBusinessEthiopianDate();
    setModalDay(today.day);
    setModalMonthId(today.monthId);
    setModalYear(today.year);
    showToast(`ወደ ዛሬ ቀን ተመልሷል፡ ${today.formatted}`);
  };

  // --- SYSTEM NAVIGATION & AUTHENTICATION HANDLERS ---
  const lockAllPortals = () => {
    setIsChefAuth(false);
    setIsOwnerAuth(false);
    setIsReconciliationAuth(false);
    sessionStorage.removeItem('maraki_session_chef_auth');
    sessionStorage.removeItem('maraki_session_owner_auth');
    sessionStorage.removeItem('maraki_session_recon_auth');
    setPinInput('');
    setLoginError(null);
    setShowPasswordText(false);
    localStorage.removeItem('maraki_chef_authenticated');
    localStorage.removeItem('maraki_owner_authenticated');
    localStorage.removeItem('maraki_is_authenticated');
    localStorage.removeItem('maraki_auth_role');
  };

  const navigateToSystem = (mode) => {
    lockAllPortals();
    setSystemMode(mode);
    localStorage.setItem('maraki_system_mode', mode);
    const url = new URL(window.location.href);
    if (mode === 'portal') {
      url.searchParams.delete('system');
      url.searchParams.delete('role');
    } else {
      url.searchParams.set('system', mode);
      url.searchParams.delete('role');
    }
    window.history.pushState({}, '', url);
  };

  useEffect(() => {
    const handlePopState = () => {
      lockAllPortals();
      const params = new URLSearchParams(window.location.search);
      const sys = params.get('system') || params.get('role');
      if (sys === 'chef' || sys === 'owner' || sys === 'reconciliation' || sys === 'shift') {
        setSystemMode(sys === 'shift' ? 'reconciliation' : sys);
      } else {
        setSystemMode('portal');
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const handlePortalLoginSubmit = async (e, portalKey) => {
    if (e) e.preventDefault();
    const entered = pinInput.trim();
    if (!entered) {
      setLoginError('PIN required');
      return;
    }

    const res = await authService.pinLogin(portalKey, entered);
    const localMatch =
      (portalKey === 'chef' && entered === chefPin) ||
      (portalKey === 'owner' && entered === ownerPassword) ||
      (portalKey === 'reconciliation' && (entered === reconciliationPin || entered === ownerPassword));

    if (res?.ok || (res?.error === 'OFFLINE_NO_CACHE' && localMatch)) {
      if (portalKey === 'chef') {
        setIsChefAuth(true);
        sessionStorage.setItem('maraki_session_chef_auth', '1');
      } else if (portalKey === 'owner') {
        setIsOwnerAuth(true);
        sessionStorage.setItem('maraki_session_owner_auth', '1');
      } else if (portalKey === 'reconciliation') {
        setIsReconciliationAuth(true);
        sessionStorage.setItem('maraki_session_recon_auth', '1');
      }
      setPinInput('');
      setLoginError(null);
      return;
    }

    if (res?.error === 'LOCKED') {
      setLoginError(`Locked for ${res.retryAfterSec || 60}s after failed attempts.`);
    } else {
      setLoginError('Invalid PIN. Please try again.');
    }
  };

  const handleKeypadPress = (val) => {
    setLoginError(null);
    if (val === 'backspace') {
      setPinInput(prev => prev.slice(0, -1));
    } else if (val === 'clear') {
      setPinInput('');
    } else {
      setPinInput(prev => prev + val);
    }
  };

  const handleLockChef = () => {
    setIsChefAuth(false);
    setPinInput('');
    setLoginError(null);
    showToast(' የኩሽና ሲስተም ተቆልፏል (Chef Station Locked)');
  };

  const handleLockOwner = () => {
    setIsOwnerAuth(false);
    setPinInput('');
    setLoginError(null);
    showToast(' የባለቤት ሲስተም ተቆልፏል (Owner Command Center Locked)');
  };

  const handleLockReconciliation = () => {
    setIsReconciliationAuth(false);
    setPinInput('');
    setLoginError(null);
    showToast(' የፈረቃ ገቢ ማስታረቂያ ተቆልፏል (Shift Audit Locked)');
  };

  const handleSaveNewPasswords = (e) => {
    e.preventDefault();
    let updated = false;
    if (newOwnerPassInput.trim()) {
      setOwnerPassword(newOwnerPassInput.trim());
      localStorage.setItem('maraki_owner_password', newOwnerPassInput.trim());
      dbService.saveAppState('maraki_owner_password', newOwnerPassInput.trim());
      updated = true;
    }
    if (newChefPinInput.trim()) {
      setChefPin(newChefPinInput.trim());
      localStorage.setItem('maraki_chef_pin', newChefPinInput.trim());
      dbService.saveAppState('maraki_chef_pin', newChefPinInput.trim());
      updated = true;
    }
    if (newReconciliationPinInput.trim()) {
      setReconciliationPin(newReconciliationPinInput.trim());
      localStorage.setItem('maraki_reconciliation_pin', newReconciliationPinInput.trim());
      dbService.saveAppState('maraki_reconciliation_pin', newReconciliationPinInput.trim());
      updated = true;
    }
    if (systemMode === 'owner') {
      saveShiftDefaultWaiters({
        Day: dayShiftWaiterInput,
        Night: nightShiftWaiterInput
      });
      updated = true;
    }
    if (updated) {
      setNewOwnerPassInput('');
      setNewChefPinInput('');
      setNewReconciliationPinInput('');
      setShowSettingsModal(false);
      showToast(' አዲስ የይለፍ ቃሎች ተመዝግበዋል (Passwords updated)');
    } else {
      showToast('ምንም ለውጥ አልተደረገም');
      setShowSettingsModal(false);
    }
  };

  // Filtered dishes for Step 1 (Normal Menu shown to Chef; BEU 15% pricing calculated automatically on submit)
  const invAvailabilitySummary = { active: false, map: {} };

  const isChefJuiceItem = (item) =>
    item?.containerType === 'cup' ||
    item?.itemType === 'juice' ||
    item?.category === 'Juices' ||
    item?.category === 'Milkshake' ||
    item?.category === 'Drinks';

  const filteredDishes = foodMenu.filter(item => {
    if (item.isAvailable === false || isChefJuiceItem(item)) return false;
    const q = deferredSearchQuery.toLowerCase().trim();
    const matchesSearch = !q ||
      item.name.toLowerCase().includes(q) ||
      (item.englishName && item.englishName.toLowerCase().includes(q));
    const matchesCategory = activeCategory === 'All' || item.category === activeCategory;
    return matchesSearch && matchesCategory;
  });

  // --- STATS FOR OWNER REPORTS ---
  // Unique Ethiopian dates present in orders
  const availableDates = Array.from(new Set(sentOrders.map(o => o.ethiopianDate).filter(Boolean)));

  // 1. Date Range Filtering for Owner Dashboard
  const dateFilteredOrders = sentOrders.filter(order => {
    if (ownerDateRange === 'today') {
      return order.ethiopianDate === orderEthDate.formatted;
    }
    if (ownerDateRange === 'yesterday') {
      return order.ethiopianDate !== orderEthDate.formatted;
    }
    if (ownerDateRange === 'custom' && ownerSelectedCustomDate) {
      return order.ethiopianDate === ownerSelectedCustomDate;
    }
    return true; // 'all'
  });

  const dayOrders = dateFilteredOrders.filter(o => o.shift === 'Day Shift' && o.channel !== 'BEU Delivery');
  const nightOrders = dateFilteredOrders.filter(o => o.shift === 'Night Shift' && o.channel !== 'BEU Delivery');
  const beuOrders = dateFilteredOrders.filter(o => o.channel === 'BEU Delivery');
  const takeawayOrders = dateFilteredOrders.filter(o => o.orderType !== 'Home' && o.channel !== 'In-Store Home');
  const homeOrders = dateFilteredOrders.filter(o => o.orderType === 'Home' || o.channel === 'In-Store Home');

  const dayBoxes = dayOrders.reduce((sum, o) => sum + (o.boxesCount || 0), 0);
  const nightBoxes = nightOrders.reduce((sum, o) => sum + (o.boxesCount || 0), 0);
  const beuBoxes = beuOrders.reduce((sum, o) => sum + (o.boxesCount || 0), 0);
  const totalBoxesAll = dateFilteredOrders.reduce((sum, o) => sum + (o.boxesCount || 0), 0);

  const dayRevenue = roundPricePrecision(dayOrders.reduce((sum, o) => sum + Number(o.totalAmount || 0), 0));
  const nightRevenue = roundPricePrecision(nightOrders.reduce((sum, o) => sum + Number(o.totalAmount || 0), 0));
  const beuRevenue = roundPricePrecision(beuOrders.reduce((sum, o) => sum + Number(o.totalAmount || 0), 0));
  const beuNormalRevenue = roundPricePrecision(beuOrders.reduce((sum, o) => sum + getOrderBeuMetrics(o).normalSubtotal, 0));
  const beuDeductionTotal = roundPricePrecision(beuOrders.reduce((sum, o) => sum + getOrderBeuMetrics(o).deductionAmount, 0));
  const homeRevenue = roundPricePrecision(homeOrders.reduce((sum, o) => sum + Number(o.totalAmount || 0), 0));
  const totalRevenueAll = roundPricePrecision(dateFilteredOrders.reduce((sum, o) => sum + Number(o.totalAmount || 0), 0));

  // Box Inventory Metrics
  const allTimeBoxesUsed = sentOrders.reduce((sum, o) => sum + (o.boxesCount || 0), 0);
  const remainingBoxes = Math.max(0, boxInventoryInitial - allTimeBoxesUsed);
  const boxStockPercent = Math.min(100, Math.round((remainingBoxes / (boxInventoryInitial || 1)) * 100));

  // Breakdown by Food Dishes (All 16)
  const dishBreakdown = foodMenu.map(dish => {
    let countSold = 0;
    let boxesUsed = 0;
    let revenue = 0;
    dateFilteredOrders.forEach(order => {
      order.items?.forEach(i => {
        if (i.id === dish.id || i.name === dish.name) {
          countSold += i.qty;
          const isHome = order.orderType === 'Home' || order.channel === 'In-Store Home';
          if (!isHome) {
            boxesUsed += i.qty;
          }
          const soldPrice = Number(i.price ?? (isHome && dish.price === 320 ? 300 : dish.price));
          revenue += (i.qty * soldPrice);
        }
      });
    });
    return {
      ...dish,
      countSold,
      boxesUsed,
      revenueGenerated: revenue
    };
  });

  // Top 5 Best Selling Dishes
  const topSellingDishes = [...dishBreakdown]
    .filter(d => d.countSold > 0)
    .sort((a, b) => b.countSold - a.countSold)
    .slice(0, 5);

  // Breakdown by Waiter
  const waiterStats = {};
  dateFilteredOrders.forEach(order => {
    const w = order.waiterName || 'Unassigned';
    if (!waiterStats[w]) {
      waiterStats[w] = { ordersCount: 0, boxesCount: 0, totalETB: 0 };
    }
    waiterStats[w].ordersCount += 1;
    waiterStats[w].boxesCount += (order.boxesCount || 0);
    waiterStats[w].totalETB += order.totalAmount;
  });

  // Full Search & Filtered Orders for the Audit Log (Optimized with useDeferredValue)
  const displayOrders = dateFilteredOrders.filter(order => {
    if (deferredOwnerSearchQuery.trim()) {
      const q = deferredOwnerSearchQuery.toLowerCase().trim();
      const matchId = order.id.toLowerCase().includes(q);
      const matchWaiter = (order.waiterName || '').toLowerCase().includes(q);
      const matchDate = (order.ethiopianDate || '').toLowerCase().includes(q);
      const matchGreg = (order.gregorianDateFormatted || '').toLowerCase().includes(q);
      const matchTime = (order.timestamp || '').toLowerCase().includes(q);
      const matchItems = (order.items || []).some(i => 
        i.name.toLowerCase().includes(q) || 
        (i.englishName && i.englishName.toLowerCase().includes(q))
      );
      if (!matchId && !matchWaiter && !matchDate && !matchGreg && !matchTime && !matchItems) return false;
    }

    if (ownerShiftFilter === 'Day' && (order.shift !== 'Day Shift' || order.channel === 'BEU Delivery')) return false;
    if (ownerShiftFilter === 'Night' && (order.shift !== 'Night Shift' || order.channel === 'BEU Delivery')) return false;
    if (ownerShiftFilter === 'BEU' && order.channel !== 'BEU Delivery') return false;
    if (ownerShiftFilter === 'Home' && order.orderType !== 'Home' && order.channel !== 'In-Store Home') return false;
    if (ownerShiftFilter === 'Takeaway' && (order.orderType === 'Home' || order.channel === 'In-Store Home')) return false;

    if (ownerWaiterFilter !== 'all') {
      const wName = order.waiterName || '';
      if (!wName.includes(ownerWaiterFilter)) return false;
    }

    if (ownerStatusFilter === 'cooked') {
      const st = order.status || '';
      if (!st.includes('Cooked') && !st.includes('ተዘጋጅቷል')) return false;
    }
    if (ownerStatusFilter === 'taken') {
      const st = order.status || '';
      if (!st.includes('Taken') && !st.includes('ተወስዷል')) return false;
    }

    return true;
  });

  // Delete Order (Owner correction)
  const handleDeleteOrder = async (orderId) => {
    if (window.confirm('ይህን ትዕዛዝ በእርግጥ መሰረዝ ይፈልጋሉ? (Are you sure you want to delete this order?)')) {
      setSentOrders(prev => prev.filter(o => o.id !== orderId));
      setStockVersion(v => v + 1);
      await dbService.deleteOrder(orderId);
      showToast('ትዕዛዙ ተሰርዟል (Order deleted)');
    }
  };

  // Toggle Cancel/Refund on an order
  const handleToggleCancelRefundOrder = async (orderId) => {
    const target = sentOrders.find(o => o.id === orderId);
    if (!target) return;
    const wasCancelled = isOrderCancelledOrRefunded(target);
    const nextStatus = wasCancelled
      ? 'ተዘጋጅቶ ተወስዷል (Cooked & Taken)'
      : ' Cancelled / Refunded (ተሰርዟል)';

    setSentOrders(prev =>
      prev.map(o => (o.id === orderId ? { ...o, status: nextStatus, isCancelled: !wasCancelled } : o))
    );
    await dbService.updateOrder(orderId, { status: nextStatus });

    setStockVersion(v => v + 1);
    showToast('የትዕዛዝ ሁኔታ ተስተካክሏል (Order status updated)');
  };

  // Toggle Order Status (Cooked vs Taken)
  const handleToggleOrderStatus = (orderId) => {
    setSentOrders(prev => prev.map(o => {
      if (o.id === orderId) {
        const isCooked = (o.status || '').includes('ተዘጋጅቷል');
        const nextStatus = isCooked 
          ? ' በአስተጋጅ ተወስዷል (Taken by Waiter)' 
          : ' በኩሽና ተዘጋጅቷል (Cooked by Chef)';
        dbService.updateOrder(orderId, { status: nextStatus });
        return { ...o, status: nextStatus };
      }
      return o;
    }));
    showToast('የምግብ ሁኔታ ተቀይሯል!');
  };

  // Export to CSV
  const handleExportCSV = () => {
    if (dateFilteredOrders.length === 0) {
      showToast(' ምንም የሚወርድ ትዕዛዝ አልተገኘም (No orders to export)');
      return;
    }
    const headers = [
      'Order ID',
      'Ethiopian Date',
      'Gregorian Date',
      'Time',
      'Shift',
      'Channel',
      'Service Type',
      'Waiter',
      'Dishes & Quantities',
      'Takeaway Boxes',
      'Normal Menu Value (ETB)',
      'BEU 15% Deduction (ETB)',
      'Total Amount (ETB)',
      'Status'
    ];
    const rows = dateFilteredOrders.map(o => {
      const bm = getOrderBeuMetrics(o);
      return [
        `"${o.id}"`,
        `"${o.ethiopianDate || ''}"`,
        `"${o.gregorianDateFormatted || ''}"`,
        `"${o.timestamp || ''}"`,
        `"${o.shift || ''}"`,
        `"${o.channel || ''}"`,
        `"${o.orderType === 'Home' ? 'ቤት ውስጥ (Home)' : 'ቴክአዌይ (Takeaway)'}"`,
        `"${o.waiterName || ''}"`,
        `"${(o.items || []).map(i => `${i.qty}x ${i.name}`).join('; ')}"`,
        o.orderType === 'Home' ? 0 : (o.boxesCount || 0),
        bm.normalSubtotal,
        bm.deductionAmount,
        o.totalAmount || 0,
        `"${o.status || 'ተዘጋጅቶ ተወስዷል (Cooked & Taken)'}"`
      ];
    });

    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `maraki_sales_orders_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast(' የትዕዛዞች ዝርዝር በኤክሴል (CSV) ወርዷል!');
  };

  // Print Daily Summary
  const handlePrintSummary = () => {
    window.print();
  };

  // Save Box Stock
  const handleSaveBoxInventory = (e) => {
    if (e) e.preventDefault();
    const val = Number(boxStockInput);
    if (!isNaN(val) && val >= 0) {
      setBoxInventoryInitial(val);
      localStorage.setItem('maraki_box_starting_stock', val.toString());
      dbService.saveAppState('maraki_box_starting_stock', val);
      setShowBoxStockModal(false);
      showToast(` የሳጥን መነሻ ክምችት ወደ ${val} ተስተካክሏል!`);
    }
  };

  // Reset Day Orders (Protected)
  const handleResetDayOrders = () => {
    if (window.confirm('የዛሬውን ትዕዛዞች በሙሉ አጥፍተው አዲስ ቀን መጀመር ይፈልጋሉ? (Are you sure you want to reset today\'s orders?)')) {
      const pass = window.prompt('እባክዎ የባለቤት ይለፍ ቃል ያስገቡ (Enter Owner Password):');
      if (pass === ownerPassword) {
        setSentOrders(prev => prev.filter(o => o.ethiopianDate !== orderEthDate.formatted));
        dbService.deleteOrdersByDate(orderEthDate.formatted);
        showToast('የዕለቱ ትዕዛዞች ተሰርዘዋል / አዲስ ቀን ተጀምሯል!');
      } else if (pass !== null) {
        alert('የተሳሳተ የይለፍ ቃል! (Incorrect Password)');
      }
    }
  };

  // ==============================================================
  // 1. SYSTEM GATEWAY: PORTAL SELECTOR (CHEF vs OWNER vs RECONCILIATION)
  // ==============================================================
  if (systemMode === 'portal') {
    return (
      <PortalGate
        mode="portal"
        theme={theme}
        language={language}
        setLanguage={setLanguage}
        handleToggleTheme={handleToggleTheme}
        navigateToSystem={navigateToSystem}
        handleInstallApp={handleInstallApp}
        t={t}
      />
    );
  }

  // ==============================================================
  // 2. UNIFIED PORTAL PIN LOCK SCREEN (ALL PORTALS REQUIRE PIN EVERY ENTRY)
  // ==============================================================
  const portalLockConfig =
    systemMode === 'chef' && !isChefAuth
      ? {
          key: 'chef',
          badge: t.kitchenStation,
          IconComp: ChefHat,
          title: t.kitchenStation,
          subtitle: t.kitchenSubtitle,
          placeholder: 'PIN...',
          unlockLabel: t.unlockStation
        }
      : systemMode === 'owner' && !isOwnerAuth
      ? {
          key: 'owner',
          badge: t.ownerCenter,
          IconComp: Crown,
          title: t.ownerCenter,
          subtitle: t.ownerSubtitle,
          placeholder: 'Password...',
          unlockLabel: t.unlockStation
        }
      : (systemMode === 'reconciliation' || systemMode === 'shift') && !isReconciliationAuth
      ? {
          key: 'reconciliation',
          badge: t.shiftAudit,
          IconComp: ClipboardCheck,
          title: t.shiftAudit,
          subtitle: t.shiftAuditSubtitle,
          placeholder: 'PIN...',
          unlockLabel: t.unlockStation
        }
      : null;

  if (portalLockConfig) {
    return (
      <PortalGate
        mode="lock"
        theme={theme}
        language={language}
        setLanguage={setLanguage}
        handleToggleTheme={handleToggleTheme}
        navigateToSystem={navigateToSystem}
        portalLockConfig={portalLockConfig}
        pinInput={pinInput}
        setPinInput={setPinInput}
        loginError={loginError}
        setLoginError={setLoginError}
        showPasswordText={showPasswordText}
        setShowPasswordText={setShowPasswordText}
        handlePortalLoginSubmit={handlePortalLoginSubmit}
        handleKeypadPress={handleKeypadPress}
        t={t}
      />
    );
  }

  // ==============================================================
  // 4. SHIFT RECONCILIATION & WAITER CASH AUDIT STATION
  // ==============================================================
  if (systemMode === 'reconciliation' || systemMode === 'shift') {
    return (
      <ShiftReconciliation
        orders={sentOrders}
        waiters={waitersList}
        foodMenu={foodMenu}
        standardJuicePrice={standardJuicePrice}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        onRefreshOrders={syncFromSupabase}
        onUpdateOrder={handleUpdateChefOrder}
        onDeleteOrder={handleDeleteChefOrderFromSheet}
        onBackToPortal={() => navigateToSystem('portal')}
        onSwitchToChef={() => navigateToSystem('chef')}
        onSwitchToOwner={() => navigateToSystem('owner')}
        onLockReconciliation={handleLockReconciliation}
        onSwitchToOwnerPrices={() => {
          setOwnerSection('menu');
          navigateToSystem('owner');
        }}
        onSavedSettlement={(rec) => {
          setSettlementsHistory(prev => [rec, ...prev.filter(s => s.id !== rec.id)]);
        }}
      />
    );
  }

  return (
    <div className="min-h-screen bg-neutral-50 flex flex-col font-sans text-zinc-950 antialiased selection:bg-zinc-950 selection:text-white">
      
      {/* ============================================================== */}
      {/* CHEF KITCHEN POS NAVBAR (CLEAN PROFESSIONAL DESIGN)            */}
      {/* ============================================================== */}
      {systemMode === "chef" && (
        <ChefPosWorkspace
          language={language}
          chefViewTab={chefViewTab}
          setChefViewTab={setChefViewTab}
          checkoutModalStep={checkoutModalStep}
          setCheckoutModalStep={setCheckoutModalStep}
          orderPanelRef={orderPanelRef}
          t={t}
          orderEthDate={orderEthDate}
          orderType={orderType}
          setOrderType={setOrderType}
          cart={cart}
          selectedShiftType={selectedShiftType}
          setSelectedShiftType={setSelectedShiftType}
          beuOrderId={beuOrderId}
          setBeuOrderId={setBeuOrderId}
          waitersList={waitersList}
          selectedWaiter={selectedWaiter}
          setSelectedWaiter={setSelectedWaiter}
          customWaiterName={customWaiterName}
          setCustomWaiterName={setCustomWaiterName}
          sentOrders={sentOrders}
          foodMenu={foodMenu}
          activeCategory={activeCategory}
          setActiveCategory={setActiveCategory}
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          setShowChefBoxOpeningModal={setShowChefBoxOpeningModal}
          setChefOpeningBoxesInput={setChefOpeningBoxesInput}
          setChefOpeningChofanBoxesInput={setChefOpeningChofanBoxesInput}
          setShowChefReceiveBoxModal={setShowChefReceiveBoxModal}
          setChefBoxShortageAlert={setChefBoxShortageAlert}
          livePackagingAudit={livePackagingAudit}
          chefBoxStatus={chefBoxStatus}
          toggleOrAddFood={toggleOrAddFood}
          updateCartQty={updateCartQty}
          removeDishFromCart={removeDishFromCart}
          clearCurrentOrder={clearCurrentOrder}
          totalSubtotal={totalSubtotal}
          totalBoxesInOrder={totalBoxesInOrder}
          handleFinalSubmit={handleFinalSubmit}
          handleAddCustomWaiter={handleAddCustomWaiter}
          invAvailabilitySummary={invAvailabilitySummary}
          isChefJuiceItem={isChefJuiceItem}
          filteredDishes={filteredDishes}
          handleToggleOrderStatus={handleToggleOrderStatus}
          getDishEffectivePrice={getDishEffectivePrice}
          getDishBoxType={getDishBoxType}
          getOrderBeuMetrics={getOrderBeuMetrics}
          formatEtb={formatEtb}
          resolveFastMenuImageUrl={resolveFastMenuImageUrl}
          onOpenEthDateModal={openEthDateModal}
          onBackToPortal={() => navigateToSystem('portal')}
          onLockChef={handleLockChef}
          onVoidOrder={handleToggleCancelRefundOrder}
          onUpdateOrder={handleUpdateChefOrder}
          onDeleteOrder={handleDeleteChefOrderFromSheet}
        />
      )}

      {systemMode === "owner" && (
        <OwnerShell
          t={t}
          ownerPassword={ownerPassword}
          orderEthDate={orderEthDate}
          waitersList={waitersList}
          sentOrders={sentOrders}
          setSentOrders={setSentOrders}
          foodMenu={foodMenu}
          standardJuicePrice={standardJuicePrice}
          setStandardJuicePrice={setStandardJuicePrice}
          setStockVersion={setStockVersion}
          ownerDateRange={ownerDateRange}
          setOwnerDateRange={setOwnerDateRange}
          ownerSelectedCustomDate={ownerSelectedCustomDate}
          setOwnerSelectedCustomDate={setOwnerSelectedCustomDate}
          ownerSection={ownerSection}
          setOwnerSection={setOwnerSection}
          settlementsHistory={settlementsHistory}
          setSettlementsHistory={setSettlementsHistory}
          ownerSearchQuery={ownerSearchQuery}
          setOwnerSearchQuery={setOwnerSearchQuery}
          startFilterTransition={startFilterTransition}
          ownerShiftFilter={ownerShiftFilter}
          setOwnerShiftFilter={setOwnerShiftFilter}
          ownerWaiterFilter={ownerWaiterFilter}
          setOwnerWaiterFilter={setOwnerWaiterFilter}
          ownerStatusFilter={ownerStatusFilter}
          setOwnerStatusFilter={setOwnerStatusFilter}
          setSelectedOrderForView={setSelectedOrderForView}
          boxInventoryInitial={boxInventoryInitial}
          setShowBoxStockModal={setShowBoxStockModal}
          setBoxStockInput={setBoxStockInput}
          handleUpdateMenu={handleUpdateMenu}
          openEthDateModal={openEthDateModal}
          dateFilteredOrders={dateFilteredOrders}
          dayOrders={dayOrders}
          nightOrders={nightOrders}
          beuOrders={beuOrders}
          takeawayOrders={takeawayOrders}
          homeOrders={homeOrders}
          dayBoxes={dayBoxes}
          nightBoxes={nightBoxes}
          beuBoxes={beuBoxes}
          totalBoxesAll={totalBoxesAll}
          dayRevenue={dayRevenue}
          nightRevenue={nightRevenue}
          beuRevenue={beuRevenue}
          beuDeductionTotal={beuDeductionTotal}
          homeRevenue={homeRevenue}
          totalRevenueAll={totalRevenueAll}
          allTimeBoxesUsed={allTimeBoxesUsed}
          remainingBoxes={remainingBoxes}
          boxStockPercent={boxStockPercent}
          waiterStats={waiterStats}
          displayOrders={displayOrders}
          handleDeleteOrder={handleDeleteOrder}
          handleToggleCancelRefundOrder={handleToggleCancelRefundOrder}
          handleToggleOrderStatus={handleToggleOrderStatus}
          handleExportCSV={handleExportCSV}
          handlePrintSummary={handlePrintSummary}
          handleResetDayOrders={handleResetDayOrders}
          MARAKI_REAL_FOOD_MENU={MARAKI_REAL_FOOD_MENU}
          onBackToPortal={() => navigateToSystem('portal')}
          onSwitchToChef={() => navigateToSystem('chef')}
          onSwitchToShifts={() => navigateToSystem('reconciliation')}
          onLockOwner={handleLockOwner}
        />
      )}
      {/* ============================================================== */}
      {/* OWNER TICKET VIEWER MODAL (INSPECT ANY HISTORICAL ORDER)        */}
      {/* ============================================================== */}
      {selectedOrderForView && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-[#F8F6F0] flex flex-col items-center justify-center p-4 sm:p-6 min-h-screen animate-in fade-in duration-200">
          
          {/* Subtle Dot Matrix Background Texture */}
          <div 
            className="fixed inset-0 opacity-40 pointer-events-none"
            style={{
              backgroundImage: 'radial-gradient(#C8BFAD 1.5px, transparent 1.5px)',
              backgroundSize: '20px 20px'
            }}
          />

          <div className="relative z-10 w-full flex flex-col items-center max-w-sm sm:max-w-md my-auto py-6">
            
            {/* Top Close Button */}
            <div className="w-full flex items-center justify-between mb-2">
              <span className="text-xs font-black text-zinc-600 bg-white/80 backdrop-blur-md px-3 py-1 rounded-full border border-zinc-200">
                 የባለቤት መርማሪ (Ticket Audit)
              </span>
              <button
                type="button"
                onClick={() => setSelectedOrderForView(null)}
                className="w-8 h-8 rounded-full bg-white shadow-sm border border-zinc-200 flex items-center justify-center text-zinc-500 hover:text-zinc-900 font-bold"
              >
                
              </button>
            </div>

            {/* Glowing Checkmark Badge */}
            <div className="relative inline-flex items-center justify-center mb-1">
              <div className="w-20 h-20 rounded-full bg-[#D4EFE2] flex items-center justify-center shadow-inner">
                <div className="w-14 h-14 rounded-full bg-[#107049] flex items-center justify-center text-white ">
                  <Check className="w-8 h-8 stroke-[3.5] text-white" />
                </div>
              </div>
            </div>

            {/* Header Titles */}
            <h2 className="text-2xl sm:text-3xl font-black text-[#1C201D] tracking-tight text-center mt-3">
              ትዕዛዝ #{selectedOrderForView.id.slice(-6).toUpperCase()}
            </h2>
            <p className="text-xs sm:text-sm font-semibold text-[#666E67] text-center mt-1 tracking-wide">
              {selectedOrderForView.status || 'ተዘጋጅቶ ተወስዷል (Cooked & Taken)'}
            </p>

            {/* Ticket Card */}
            <div className="w-full bg-white rounded-[32px] shadow-sm border border-[#E9E4D6] overflow-hidden text-left mt-6">
              
              {/* Food Items List */}
              <div className="p-5 sm:p-6 space-y-3">
                {selectedOrderForView.items?.map((item, idx) => (
                  <div key={idx} className="flex items-center justify-between pb-2.5 border-b border-[#F2EEE4] last:border-b-0 last:pb-0">
                    <div className="flex items-center gap-3.5">
                      <span className="bg-[#E2F4EB] text-[#126848] font-black text-xs px-2.5 py-1 rounded-xl flex-shrink-0">
                        {item.qty}×
                      </span>
                      <div>
                        <span className="font-black text-sm sm:text-base text-[#1C201D] tracking-tight block">
                          {item.name}
                        </span>
                        {item.normalPrice && Number(item.normalPrice) > Number(item.price) && (
                          <span className="text-[10px] text-zinc-400 font-bold block">
                            Normal {formatEtb(item.normalPrice)} → BEU {formatEtb(item.price)} ETB
                          </span>
                        )}
                      </div>
                    </div>
                    <span className="font-black text-xs text-[#1C201D]">
                      {formatEtb(roundPricePrecision(item.price * item.qty))} ETB
                    </span>
                  </div>
                ))}

                {selectedOrderForView.channel === 'BEU Delivery' && getOrderBeuMetrics(selectedOrderForView).deductionAmount > 0 && (
                  <div className="bg-amber-50 border border-amber-200 rounded-md px-3.5 py-2.5 space-y-1 text-xs">
                    <div className="flex justify-between font-bold text-zinc-600">
                      <span>Normal Menu Value:</span>
                      <span>{formatEtb(getOrderBeuMetrics(selectedOrderForView).normalSubtotal)} ETB</span>
                    </div>
                    <div className="flex justify-between font-black text-rose-700">
                      <span>BEU 15% Deduction:</span>
                      <span>-{formatEtb(getOrderBeuMetrics(selectedOrderForView).deductionAmount)} ETB</span>
                    </div>
                  </div>
                )}

                {/* Total Price Box */}
                <div className="bg-[#EBF6F0] rounded-md p-4 flex items-center justify-between mt-3">
                  <span className="font-black text-sm text-[#1C201D]">ድምር ዋጋ</span>
                  <div className="flex items-baseline">
                    <span className="text-3xl font-black text-[#1C201D] tracking-tight">
                      {formatEtb(selectedOrderForView.totalAmount)}
                    </span>
                    <span className="text-xs font-black text-[#107049] ml-1.5">
                      ETB
                    </span>
                  </div>
                </div>
              </div>

              {/* Dashed Tear Line with Circular Notches */}
              <div className="relative py-1 bg-white">
                <div className="border-t-2 border-dashed border-[#DDD7C8] w-full" />
                <div className="absolute -left-3.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-[#F8F6F0] border-r border-[#DDD7C8]" />
                <div className="absolute -right-3.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-[#F8F6F0] border-l border-[#DDD7C8]" />
              </div>

              {/* Metadata Details Rows */}
              <div className="p-5 sm:p-6 space-y-4 bg-white">
                
                {/* 1. Date */}
                <div className="flex items-start justify-between text-xs">
                  <div className="flex items-center gap-2 text-[#5A625B] font-bold">
                    <Calendar className="w-4 h-4 text-[#7A837C]" />
                    <span>ቀን</span>
                  </div>
                  <div className="text-right">
                    <span className="font-black text-xs text-[#1D211E] block">
                      {selectedOrderForView.ethiopianDate}
                    </span>
                    <span className="text-[11px] font-semibold text-[#7D847E] block mt-0.5">
                      {selectedOrderForView.gregorianDateFormatted || selectedOrderForView.timestamp}
                    </span>
                  </div>
                </div>

                {/* 2. Shift */}
                <div className="flex items-start justify-between text-xs">
                  <div className="flex items-center gap-2 text-[#5A625B] font-bold">
                    <Sun className="w-4 h-4 text-[#7A837C]" />
                    <span>ፈረቃ</span>
                  </div>
                  <div className="text-right">
                    <span className="font-black text-xs text-[#1D211E] block">
                      {selectedOrderForView.shift}
                    </span>
                    <span className="text-[11px] font-semibold text-[#7D847E] block mt-0.5">
                      {selectedOrderForView.channel}
                    </span>
                  </div>
                </div>

                {/* 3. Service / Order Type */}
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2 text-[#5A625B] font-bold">
                    <ShoppingBag className="w-4 h-4 text-[#7A837C]" />
                    <span>አገልግሎት</span>
                  </div>
                  <div className="text-right">
                    <span className="font-black text-xs text-[#1C201D]">
                      {selectedOrderForView.orderType === 'Home' ? 'ቤት ውስጥ  Home (300 ETB)' : 'ቴክአዌይ  Takeaway'}
                    </span>
                  </div>
                </div>

                {/* 4. Waiter */}
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2 text-[#5A625B] font-bold">
                    <User className="w-4 h-4 text-[#7A837C]" />
                    <span>የወሰደው አስተናጋጅ</span>
                  </div>
                  <div className="text-right">
                    <span className="font-black text-xs text-[#1D211E]">
                      {formatWaiterDisplayName(selectedOrderForView.waiterName)}
                    </span>
                  </div>
                </div>

                {/* 5. Boxes count */}
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2 text-[#5A625B] font-bold">
                    <Box className="w-4 h-4 text-[#7A837C]" />
                    <span>የወጣ ቦክስ</span>
                  </div>
                  <div className="text-right">
                    <span className="font-black text-xs text-[#1D211E]">
                      {selectedOrderForView.orderType === 'Home' 
                        ? '0  Takeaway Box' 
                        : `${selectedOrderForView.boxesCount}  Takeaway Box`}
                    </span>
                  </div>
                </div>

              </div>
            </div>

            {/* Action Buttons: Print & Close */}
            <div className="grid grid-cols-2 gap-3 w-full mt-6">
              <button
                type="button"
                onClick={() => window.print()}
                className="bg-zinc-800 hover:bg-zinc-900 text-white rounded-md py-3.5 px-4 font-black text-xs flex items-center justify-center gap-2  transition-all active:scale-95"
              >
                <Printer className="w-4 h-4" />
                <span>ቲኬቱን አትም (Print)</span>
              </button>

              <button
                type="button"
                onClick={() => setSelectedOrderForView(null)}
                className="bg-[#107049] hover:bg-[#0D5B3B] text-white rounded-md py-3.5 px-4 font-black text-xs flex items-center justify-center gap-2  transition-all active:scale-95"
              >
                <span>ዝጋ (Close)</span>
              </button>
            </div>

          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* BOX INVENTORY CONFIGURATION MODAL                               */}
      {/* ============================================================== */}
      {showBoxStockModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-lg p-6 max-w-sm w-full space-y-4  animate-in zoom-in-95">
            <div className="flex items-center justify-between">
              <h3 className="font-black text-base text-zinc-900 flex items-center gap-2">
                <Package className="w-5 h-5 text-zinc-950" />
                <span>የሳጥን መነሻ ክምችት (Box Inventory)</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowBoxStockModal(false)}
                className="text-zinc-400 hover:text-zinc-600"
              >
                
              </button>
            </div>

            <p className="text-xs text-zinc-500 font-bold">
              በሲስተሙ ውስጥ ያለውን አጠቃላይ የመነሻ ሳጥን ብዛት እዚህ ያስገቡ (ለምሳሌ፡ 500 ወይም 1000 ሳጥን)። ሲስተሙ የወጡትን ሳጥኖች በቀጥታ ቀንሶ ቀሪውን ያሳየዎታል።
            </p>

            <form onSubmit={handleSaveBoxInventory} className="space-y-4">
              <div>
                <label className="block text-xs font-black text-zinc-700 mb-1">
                  የመነሻ ሳጥን ብዛት (Total Initial Boxes):
                </label>
                <input
                  type="number"
                  min="0"
                  value={boxStockInput}
                  onChange={(e) => setBoxStockInput(e.target.value)}
                  className="w-full bg-zinc-50 border-2 border-zinc-200 focus:border-zinc-200 rounded-md py-3 px-4 font-black text-lg text-zinc-900 outline-none"
                  placeholder="500"
                  autoFocus
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowBoxStockModal(false)}
                  className="px-4 py-2.5 rounded-xl text-xs font-black text-zinc-500 hover:bg-zinc-100"
                >
                  ተመለስ
                </button>
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-black "
                >
                  አስቀምጥ (Save)
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* SUBMISSION SUCCESS CONFIRMATION RECEIPT (EXACT MATCH TO DESIGN) */}
      {/* ============================================================== */}
      {orderSuccessModal && (
        <div className="fixed inset-0 z-50 overflow-y-auto bg-[#F8F6F0] flex flex-col items-center justify-center p-4 sm:p-6 min-h-screen animate-in fade-in duration-200">
          
          {/* Subtle Dot Matrix Background Texture */}
          <div 
            className="fixed inset-0 opacity-40 pointer-events-none"
            style={{
              backgroundImage: 'radial-gradient(#C8BFAD 1.5px, transparent 1.5px)',
              backgroundSize: '20px 20px'
            }}
          />

          <div className="relative z-10 w-full flex flex-col items-center max-w-sm sm:max-w-md my-auto py-6">
            
            {/* Top Glowing Checkmark Badge */}
            <div className="relative inline-flex items-center justify-center mb-1">
              <div className="w-20 h-20 rounded-full bg-[#D4EFE2] flex items-center justify-center shadow-inner">
                <div className="w-14 h-14 rounded-full bg-[#107049] flex items-center justify-center text-white ">
                  <Check className="w-8 h-8 stroke-[3.5] text-white" />
                </div>
              </div>
            </div>

            {/* Header Titles */}
            <h2 className="text-2xl sm:text-3xl font-black text-[#1C201D]  tracking-tight text-center mt-3">
              {t.orderSubmittedTitle}
            </h2>
            <p className="text-xs sm:text-sm font-semibold text-[#666E67]  text-center mt-1 tracking-wide">
              {t.orderSubmittedSub}
            </p>

            {/* Auto-Return Countdown Progress Indicator */}
            <div className="mt-3 flex flex-col items-center gap-1.5 w-full max-w-xs animate-in fade-in">
              <div className="flex items-center gap-2 px-3 py-1 rounded-full bg-[#E2F4EB]  text-[#126848]  text-[11px] font-black">
                <span className="w-2 h-2 rounded-full bg-[#126848]  animate-ping" />
                <span>{t.autoReturning}</span>
              </div>
              <div className="w-full h-1.5 bg-[#E8E2D5] rounded-full overflow-hidden">
                <div 
                  className="h-full   to-[#107049] rounded-full"
                  style={{
                    animation: 'marakiAutoProgress 2.5s linear forwards'
                  }}
                />
              </div>
            </div>

            {/* Ticket Card */}
            <div className="w-full bg-white rounded-[32px] shadow-sm border border-[#E9E4D6] overflow-hidden text-left mt-6">
              
              {/* Food Items List */}
              <div className="p-5 sm:p-6 space-y-3">
                {orderSuccessModal.items?.map((item, idx) => (
                  <div key={idx} className="flex items-center gap-3.5 pb-2.5 border-b border-[#F2EEE4] last:border-b-0 last:pb-0">
                    <span className="bg-[#E2F4EB] text-[#126848] font-black text-xs px-2.5 py-1 rounded-xl flex-shrink-0">
                      {item.qty}×
                    </span>
                    <span className="font-black text-sm sm:text-base text-[#1C201D] tracking-tight">
                      {item.name}
                    </span>
                  </div>
                ))}

                {/* Total Price Box */}
                <div className="bg-[#EBF6F0] rounded-md p-4 flex items-center justify-between mt-3">
                  <span className="font-black text-sm text-[#1C201D]">ድምር ዋጋ</span>
                  <div className="flex items-baseline">
                    <span className="text-3xl font-black text-[#1C201D] tracking-tight">
                      {formatEtb(orderSuccessModal.totalAmount)}
                    </span>
                    <span className="text-xs font-black text-[#107049] ml-1.5">
                      ETB
                    </span>
                  </div>
                </div>
              </div>

              {/* Dashed Tear Line with Circular Notches */}
              <div className="relative py-1 bg-white">
                <div className="border-t-2 border-dashed border-[#DDD7C8] w-full" />
                <div className="absolute -left-3.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-[#F8F6F0] border-r border-[#DDD7C8]" />
                <div className="absolute -right-3.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-full bg-[#F8F6F0] border-l border-[#DDD7C8]" />
              </div>

              {/* Metadata Details Rows */}
              <div className="p-5 sm:p-6 space-y-4 bg-white">
                
                {/* 1. Date */}
                <div className="flex items-start justify-between text-xs">
                  <div className="flex items-center gap-2 text-[#5A625B] font-bold">
                    <Calendar className="w-4 h-4 text-[#7A837C]" />
                    <span>ቀን</span>
                  </div>
                  <div className="text-right">
                    <span className="font-black text-xs text-[#1D211E] block">
                      {orderSuccessModal.ethiopianDate}
                    </span>
                    <span className="text-[11px] font-semibold text-[#7D847E] block mt-0.5">
                      {orderSuccessModal.gregorianDateFormatted || getFormattedGregorianDate()}
                    </span>
                  </div>
                </div>

                {/* 2. Shift */}
                <div className="flex items-start justify-between text-xs">
                  <div className="flex items-center gap-2 text-[#5A625B] font-bold">
                    <Sun className="w-4 h-4 text-[#7A837C]" />
                    <span>ፈረቃ</span>
                  </div>
                  <div className="text-right">
                    <span className="font-black text-xs text-[#1D211E] block">
                      {orderSuccessModal.shift}
                    </span>
                    <span className="text-[11px] font-semibold text-[#7D847E] block mt-0.5">
                      {orderSuccessModal.channel}
                    </span>
                  </div>
                </div>

                {/* 3. Service / Order Type */}
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2 text-[#5A625B] font-bold">
                    <ShoppingBag className="w-4 h-4 text-[#7A837C]" />
                    <span>አገልግሎት</span>
                  </div>
                  <div className="text-right">
                    <span className="font-black text-xs text-[#1C201D]">
                      {orderSuccessModal.orderType === 'Home' ? 'ቤት ውስጥ  Home' : 'ቴክአዌይ  Takeaway'}
                    </span>
                  </div>
                </div>

                {/* 4. Waiter */}
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2 text-[#5A625B] font-bold">
                    <User className="w-4 h-4 text-[#7A837C]" />
                    <span>የወሰደው</span>
                  </div>
                  <div className="text-right">
                    <span className="font-black text-xs text-[#1D211E]">
                      {formatWaiterDisplayName(orderSuccessModal.waiterName)}
                    </span>
                  </div>
                </div>

                {/* 5. Boxes count */}
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2 text-[#5A625B] font-bold">
                    <Box className="w-4 h-4 text-[#7A837C]" />
                    <span>የወጣ ቦክስ</span>
                  </div>
                  <div className="text-right">
                    <span className="font-black text-xs text-[#1D211E]">
                      {orderSuccessModal.orderType === 'Home' 
                        ? '0  Takeaway Box' 
                        : `${orderSuccessModal.boxesCount}  Takeaway Box`}
                    </span>
                  </div>
                </div>

              </div>
            </div>

            {/* Bottom Next Order / Back to Menu Button */}
            <button
              type="button"
              onClick={() => {
                setOrderSuccessModal(null);
                clearCurrentOrder();
              }}
              className="w-full bg-[#107049] hover:bg-[#0D5B3B] active:scale-[0.98] transition-all text-white rounded-lg py-4 px-6 flex items-center justify-center gap-3.5  shadow-[#107049]/25 mt-6 select-none"
            >
              <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center flex-shrink-0">
                <ArrowLeft className="w-5 h-5 text-white stroke-[3]" />
              </div>
              <div className="text-left">
                <span className="font-black text-sm sm:text-base text-white block leading-tight">
                  ወደ ምግብ መምረጫው ተመለስ
                </span>
                <span className="text-[11px] font-semibold text-white/80 block mt-0.5">
                  Back to Food Menu (or auto-returns in 2.5s)
                </span>
              </div>
            </button>

          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* AMHARIC / ETHIOPIAN CALENDAR DATE PICKER MODAL                 */}
      {/* ============================================================== */}
      {showEthDateModal && (
        <div className="fixed inset-0 bg-zinc-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white rounded-lg p-5 sm:p-6 max-w-md w-full  border-2 border-zinc-200 space-y-4 max-h-[90vh] overflow-y-auto">
            
            <div className="flex items-center justify-between border-b border-zinc-200 pb-3">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-md bg-emerald-100 text-emerald-800 flex items-center justify-center">
                  <Calendar className="w-5 h-5 text-zinc-950" />
                </div>
                <div>
                  <h3 className="font-black text-sm text-zinc-900">
                    {editingDateTarget === 'filter' 
                      ? ' ከቀን መቁጠሪያ ትዕዛዝ ፈልግ (Filter Orders by Date)' 
                      : 'የኢትዮጵያ ቀን መምረጫ'}
                  </h3>
                  <span className="text-[10px] text-zinc-400 font-bold block">
                    {editingDateTarget === 'filter' 
                      ? 'Pick any day from Ethiopian calendar to view all orders' 
                      : 'Ethiopian Calendar Date'}
                  </span>
                </div>
              </div>

              {/* Reset to Today Button */}
              <button
                type="button"
                onClick={handleResetToTodayEthDate}
                className="px-2.5 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 rounded-xl font-black text-[11px] flex items-center gap-1 border border-amber-200 transition-all"
                title="ወደ ዛሬ ቀን መልስ"
              >
                <RefreshCw className="w-3 h-3" />
                <span>ዛሬ (Today)</span>
              </button>
            </div>

            {/* Selected Date Preview */}
            <div className="bg-emerald-50 p-3 rounded-md border border-zinc-200 text-center">
              <span className="text-[10px] font-black uppercase tracking-wider text-zinc-950 block">
                የተመረጠው ቀን (Selected Date)
              </span>
              <p className="text-base font-black text-emerald-900 mt-0.5">
                {ETHIOPIAN_MONTHS.find(m => m.id === Number(modalMonthId))?.name || 'ኅዳር'} {modalDay}, {modalYear} ዓ.ም
              </p>
            </div>

            {/* 1. Month Picker (13 Months) */}
            <div>
              <label className="block text-xs font-black text-zinc-700 mb-2">
                1. ወር ይምረጡ (Choose Month):
              </label>
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
                {ETHIOPIAN_MONTHS.map(m => {
                  const isSelected = Number(modalMonthId) === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setModalMonthId(m.id);
                        if (m.id === 13 && modalDay > 6) {
                          setModalDay(5); // Pagume max 5 or 6
                        }
                      }}
                      className={`py-2 px-1 rounded-xl text-xs font-black transition-all ${
                        isSelected
                          ? 'bg-zinc-950 text-white  scale-[1.02]'
                          : 'bg-zinc-50 hover:bg-emerald-50 text-zinc-700 border border-zinc-100'
                      }`}
                    >
                      <span className="block leading-none">{m.name}</span>
                      <span className={`text-[9px] block mt-0.5 font-bold opacity-75 ${isSelected ? 'text-white' : 'text-zinc-400'}`}>
                        {m.english}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 2. Day Picker (1 to 30) */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs font-black text-zinc-700">
                  2. ቀን ይምረጡ (Choose Day):
                </label>
                <span className="text-[11px] font-black text-emerald-800">
                  ቀን {modalDay}
                </span>
              </div>
              <div className="grid grid-cols-6 gap-1 p-1.5 bg-zinc-50/60 rounded-md border border-zinc-100">
                {Array.from({ length: Number(modalMonthId) === 13 ? 6 : 30 }, (_, i) => i + 1).map(dayNum => {
                  const isSelected = Number(modalDay) === dayNum;
                  return (
                    <button
                      key={dayNum}
                      type="button"
                      onClick={() => setModalDay(dayNum)}
                      className={`py-1.5 rounded-xl text-xs font-black transition-all ${
                        isSelected
                          ? 'bg-zinc-950 text-white  scale-105'
                          : 'bg-white hover:bg-emerald-50 text-zinc-800 border border-zinc-200'
                      }`}
                    >
                      {dayNum}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 3. Year Picker (ዓመተ ምሕረት) */}
            <div>
              <label className="block text-xs font-black text-zinc-700 mb-1.5">
                3. ዓመተ ምሕረት (Year):
              </label>
              <div className="grid grid-cols-5 gap-1.5">
                {[2016, 2017, 2018, 2019, 2020].map(y => {
                  const isSelected = Number(modalYear) === y;
                  return (
                    <button
                      key={y}
                      type="button"
                      onClick={() => setModalYear(y)}
                      className={`py-2 rounded-xl text-xs font-black transition-all ${
                        isSelected
                          ? 'bg-zinc-950 text-white  scale-[1.02]'
                          : 'bg-zinc-50 hover:bg-zinc-100 text-zinc-700 border border-zinc-100'
                      }`}
                    >
                      {y}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Modal Actions */}
            <div className="flex items-center gap-2 pt-2 border-t border-zinc-200">
              <button
                type="button"
                onClick={() => setShowEthDateModal(false)}
                className="flex-1 py-3 rounded-md bg-zinc-100 hover:bg-zinc-200 text-zinc-700 font-black text-xs transition-all"
              >
                ተመለስ (Cancel)
              </button>

              <button
                type="button"
                onClick={handleSaveEthDate}
                className="flex-1 py-3 rounded-md bg-zinc-950 hover:bg-zinc-800 text-white font-black text-xs   transition-all"
              >
                {editingDateTarget === 'filter' ? ' ትዕዛዞቹን አሳይ (Show Orders)' : ' አጽድቅ (Save Date)'}
              </button>
            </div>

          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* DAMAGED BOX / SPILL MODAL                                      */}
      {/* ============================================================== */}
      {showWasteModal && (
        <div className="fixed inset-0 bg-zinc-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg p-6 max-w-sm w-full  border border-rose-100 space-y-4">
            <div className="flex items-center gap-2 text-rose-600">
              <AlertTriangle className="w-5 h-5" />
              <h3 className="font-black text-sm text-zinc-900">የተበላሸ ቦክስ መዝግብ (Log Waste)</h3>
            </div>
            
            <p className="text-xs text-zinc-500 font-bold">
              የወደቀ ወይም የተበላሸ የቴክአዌይ እቃ ሲኖር የቦክስ ቆጠራው ትክክል እንዲሆን እዚህ ይመዝግቡ።
            </p>

            <div>
              <label className="block text-xs font-black text-zinc-700 mb-1">ስንት ቦክስ ተበላሸ? (Count)</label>
              <input
                type="number"
                min="1"
                value={wasteCountInput}
                onChange={(e) => setWasteCountInput(e.target.value)}
                className="w-full bg-zinc-50 border border-zinc-200 rounded-md px-4 py-2.5 text-xs font-bold outline-none focus:ring-2 focus:ring-rose-500"
              />
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowWasteModal(false)}
                className="flex-1 py-2.5 bg-zinc-100 hover:bg-zinc-200 text-zinc-700 rounded-md font-black text-xs"
              >
                ተመለስ
              </button>
              <button
                type="button"
                onClick={() => {
                  const count = Number(wasteCountInput) || 1;
                  setWasteBoxes(prev => prev + count);
                  setShowWasteModal(false);
                  showToast(` ${count} የተበላሸ ቦክስ ተመዘገበ`);
                }}
                className="flex-1 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-md font-black text-xs  shadow-rose-600/20"
              >
                መዝግብ
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* SECURITY / CHANGE PASSWORDS MODAL                              */}
      {/* ============================================================== */}
      {showSettingsModal && (
        <div className="fixed inset-0 bg-zinc-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white rounded-lg p-6 max-w-md w-full max-h-[90vh] overflow-y-auto  border-2 border-zinc-200 space-y-4">
            
            <div className="flex items-center gap-2.5 pb-2 border-b border-zinc-200">
              <div className="w-10 h-10 rounded-md bg-emerald-100 text-emerald-800 flex items-center justify-center">
                <Settings className="w-5 h-5 text-zinc-950" />
              </div>
              <div>
                <h3 className="font-black text-sm text-zinc-900">የይለፍ ቃል መቀየሪያ</h3>
                <span className="text-[10px] text-zinc-400 font-bold block">Change Security Passwords</span>
              </div>
            </div>

            <form onSubmit={handleSaveNewPasswords} className="space-y-3.5">
              
              {/* Owner Password */}
              <div>
                <label className="block text-xs font-black text-zinc-700 mb-1">
                   የባለቤት አዲስ የይለፍ ቃል (Owner Password):
                </label>
                <input
                  type="text"
                  placeholder={`የአሁኑ፡ ${ownerPassword}`}
                  value={newOwnerPassInput}
                  onChange={(e) => setNewOwnerPassInput(e.target.value)}
                  className="w-full bg-zinc-50 border border-zinc-200 focus:border-zinc-200 rounded-md px-4 py-2.5 text-xs font-bold text-zinc-900 outline-none"
                />
              </div>

              {/* Chef PIN */}
              <div>
                <label className="block text-xs font-black text-zinc-700 mb-1">
                  ‍ የሼፍ / ኩሽና አዲስ ፒን (Chef PIN):
                </label>
                <input
                  type="text"
                  placeholder={`የአሁኑ፡ ${chefPin}`}
                  value={newChefPinInput}
                  onChange={(e) => setNewChefPinInput(e.target.value)}
                  className="w-full bg-zinc-50 border border-zinc-200 focus:border-zinc-200 rounded-md px-4 py-2.5 text-xs font-bold text-zinc-900 outline-none"
                />
              </div>

              {/* Shift Reconciliation PIN */}
              <div>
                <label className="block text-xs font-black text-zinc-700 mb-1">
                   የፈረቃ ማስታረቂያ ፒን (Shift Audit PIN):
                </label>
                <input
                  type="text"
                  placeholder={`የአሁኑ፡ ${reconciliationPin}`}
                  value={newReconciliationPinInput}
                  onChange={(e) => setNewReconciliationPinInput(e.target.value)}
                  className="w-full bg-zinc-50 border border-zinc-200 focus:border-zinc-200 rounded-md px-4 py-2.5 text-xs font-bold text-zinc-900 outline-none"
                />
              </div>

              {systemMode === 'owner' && (
                <div className="pt-2 border-t border-zinc-100 space-y-2.5">
                  <span className="text-[10px] font-black uppercase tracking-wider text-zinc-950 block">
                     Default Shift Waiters (Owner Authority)
                  </span>
                  <div>
                    <label className="block text-[11px] font-black text-zinc-700 mb-1">
                       Day Shift Waiter:
                    </label>
                    <input
                      type="text"
                      value={dayShiftWaiterInput}
                      onChange={(e) => setDayShiftWaiterInput(e.target.value)}
                      className="w-full bg-zinc-50 border border-zinc-200 focus:border-zinc-200 rounded-md px-3.5 py-2 text-xs font-bold text-zinc-900 outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-black text-zinc-700 mb-1">
                       Night Shift Waiter:
                    </label>
                    <input
                      type="text"
                      value={nightShiftWaiterInput}
                      onChange={(e) => setNightShiftWaiterInput(e.target.value)}
                      className="w-full bg-zinc-50 border border-zinc-200 focus:border-zinc-200 rounded-md px-3.5 py-2 text-xs font-bold text-zinc-900 outline-none"
                    />
                  </div>
                </div>
              )}

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowSettingsModal(false)}
                  className="flex-1 py-2.5 bg-zinc-100 hover:bg-zinc-200 text-zinc-700 rounded-md font-black text-xs transition-all"
                >
                  ተመለስ (Cancel)
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-zinc-950 hover:bg-zinc-800 text-white rounded-md font-black text-xs   transition-all"
                >
                   መዝግብ (Save)
                </button>
              </div>

            </form>

            {systemMode === 'owner' && (
              <div className="pt-3 border-t border-zinc-100 space-y-3">
                <button
                  type="button"
                  onClick={() => {
                    setShowSettingsModal(false);
                    setOwnerSection('menu');
                  }}
                  className="w-full py-2.5 px-4 bg-zinc-900 hover:bg-zinc-800 text-white rounded-md font-black text-xs flex items-center justify-center gap-2 shadow-sm"
                >
                  <Tag className="w-4 h-4 text-emerald-400" />
                  <span>Open Menu & Juice Price Control →</span>
                </button>

                {/* Danger Zone: Owner-Authorized Clear All Data */}
                <div className="bg-rose-50/80 border border-rose-200 rounded-md p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-black text-rose-800 flex items-center gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 text-rose-600" />
                        <span>Clear All Business Data</span>
                      </span>
                      <span className="text-[10px] text-rose-600 font-bold block">
                        Wipes all orders, shifts, boxes, expenses & debts
                      </span>
                    </div>
                    {!showClearConfirm && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowClearConfirm(true);
                          setClearConfirmPass('');
                          setClearConfirmError('');
                        }}
                        className="px-3 py-1.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-[11px] font-black flex items-center gap-1 shadow-xs shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Clear All</span>
                      </button>
                    )}
                  </div>

                  {showClearConfirm && (
                    <div className="space-y-2 pt-1 border-t border-rose-200/80">
                      <label className="flex items-center gap-2 text-[11px] font-bold text-zinc-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={clearIncludeSettings}
                          onChange={(e) => setClearIncludeSettings(e.target.checked)}
                          className="rounded text-rose-600"
                        />
                        <span>Also reset Menu Prices & Shift Waiters to defaults</span>
                      </label>
                      <input
                        type="password"
                        value={clearConfirmPass}
                        onChange={(e) => {
                          setClearConfirmPass(e.target.value);
                          setClearConfirmError('');
                        }}
                        placeholder="Enter Owner Password to confirm wipe..."
                        className="w-full bg-white border border-rose-300 focus:border-rose-500 rounded-xl px-3 py-2 text-xs font-black text-zinc-900 outline-none"
                      />
                      {clearConfirmError && (
                        <p className="text-[11px] font-black text-rose-700">{clearConfirmError}</p>
                      )}
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setShowClearConfirm(false);
                            setClearConfirmPass('');
                            setClearConfirmError('');
                          }}
                          className="flex-1 py-2 bg-white border border-zinc-200 text-zinc-700 rounded-xl text-[11px] font-black"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            if (clearConfirmPass.trim() !== ownerPassword) {
                              setClearConfirmError('Incorrect Owner Password.');
                              return;
                            }
                            setApplyingRemoteSync(true);
                            clearAllBusinessData({ includeSettings: clearIncludeSettings });
                            await dbService.clearAllCloudData({ includeSettings: clearIncludeSettings });
                            window.location.reload();
                          }}
                          className="flex-1 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-[11px] font-black shadow-xs"
                        >
                          Confirm Clear All Data
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

          </div>
        </div>
      )}

      {/* CHEF START-OF-DAY BOXES IN HAND MODAL */}
      {showChefBoxOpeningModal && systemMode === 'chef' && (
        <div
          className="fixed inset-0 z-[120] bg-zinc-950/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => chefBoxStatus.isConfirmed && setShowChefBoxOpeningModal(false)}
        >
          <form
            onSubmit={handleConfirmChefOpeningBoxes}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white  rounded-lg p-6  border border-zinc-200  space-y-4"
          >
            <div className="flex items-center justify-between border-b border-zinc-100  pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-emerald-100  text-zinc-950  flex items-center justify-center">
                  <Package className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-zinc-900 ">
                    {language === 'am' ? 'የቀኑ መነሻ: በእጅ ያሉ ቦክሶች' : 'Start of Day: Boxes in Hand'}
                  </h3>
                  <p className="text-[11px] font-bold text-zinc-500 ">
                    {orderEthDate.formatted} • {language === 'am' ? 'ዛሬ በእጅዎ ያሉትን የቴክአዌይ ቦክሶች ብዛት ያስገቡ' : 'Confirm how many takeaway boxes you have today'}
                  </p>
                </div>
              </div>
              {chefBoxStatus.isConfirmed && (
                <button
                  type="button"
                  onClick={() => setShowChefBoxOpeningModal(false)}
                  className="text-zinc-400 hover:text-zinc-700  p-1"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {chefBoxStatus.prevDateIso && (
              <div className="bg-emerald-50  border border-zinc-200  rounded-md p-3 text-xs font-bold text-emerald-900 ">
                {language === 'am' ? `ባለፈው ቀን (${chefBoxStatus.prevDateIso}) የቀረው` : `Previous day (${chefBoxStatus.prevDateIso}) ended with`}{' '}
                <strong className="font-black">
                  {chefBoxStatus.suggestedOpeningStandardBoxes ?? chefBoxStatus.suggestedOpeningBoxes}
                </strong>{' '}
                {language === 'am' ? 'መደበኛ እና' : 'normal & '}
                <strong className="font-black">
                  {chefBoxStatus.suggestedOpeningChofanBoxes ?? 0}
                </strong>{' '}
                {language === 'am' ? 'ቻኦ ፋን ቦክስ ነበር።' : 'Chao Fan box(es).'}
              </div>
            )}

            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-black text-zinc-700  block mb-1.5">
                    {language === 'am' ? 'መደበኛ ቦክሶች (Normal)' : 'Normal Boxes'}
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    autoFocus
                    value={chefOpeningBoxesInput}
                    onChange={(e) => {
                      setChefOpeningBoxesInput(e.target.value);
                      if (chefOpeningBoxError) setChefOpeningBoxError('');
                    }}
                    className="w-full bg-zinc-50  border border-zinc-200  focus:border-zinc-400 rounded-xl px-3.5 py-2.5 text-lg font-black text-zinc-900  outline-none"
                    placeholder={language === 'am' ? 'ምሳሌ፡ 25' : 'e.g. 25'}
                  />
                </div>
                <div>
                  <label className="text-xs font-black text-zinc-700  block mb-1.5">
                    {language === 'am' ? 'ቻኦ ፋን ቦክሶች (Chao Fan)' : 'Chao Fan Boxes'}
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={chefOpeningChofanBoxesInput}
                    onChange={(e) => {
                      setChefOpeningChofanBoxesInput(e.target.value);
                      if (chefOpeningBoxError) setChefOpeningBoxError('');
                    }}
                    className="w-full bg-zinc-50  border border-zinc-200  focus:border-zinc-400 rounded-xl px-3.5 py-2.5 text-lg font-black text-zinc-900  outline-none"
                    placeholder={language === 'am' ? 'ምሳሌ፡ 10' : 'e.g. 10'}
                  />
                </div>
              </div>
              {chefOpeningBoxError && (
                <p className="text-xs font-black text-rose-600">
                  {chefOpeningBoxError}
                </p>
              )}
              <p className="text-[11px] text-zinc-500 font-semibold">
                {language === 'am'
                  ? 'በቀኑ ውስጥ ተጨማሪ ቦክሶች ካስፈለጉ በማንኛውም ጊዜ "ቦክስ ጨምር / ተቀበል" ይጠቀሙ።'
                  : 'If you receive more boxes during the day, use "Receive / Add Boxes" anytime.'}
              </p>
            </div>

            <div className="flex gap-2 pt-2">
              {chefBoxStatus.isConfirmed && (
                <button
                  type="button"
                  onClick={() => setShowChefBoxOpeningModal(false)}
                  className="flex-1 py-2.5 rounded-xl bg-zinc-100  text-zinc-700  text-xs font-black"
                >
                  {language === 'am' ? 'ይቅር' : 'Cancel'}
                </button>
              )}
              <button
                type="submit"
                className="flex-1 py-2.5 rounded-xl bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-black "
              >
                {language === 'am' ? 'አረጋግጥና ስራ ጀምር' : 'Confirm & Start Working'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* CHEF RECEIVE / ADD BOXES MODAL */}
      {showChefReceiveBoxModal && systemMode === 'chef' && (
        <div
          className="fixed inset-0 z-[120] bg-zinc-950/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowChefReceiveBoxModal(false)}
        >
          <form
            onSubmit={handleChefReceiveBoxes}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white  rounded-lg p-6  border border-zinc-200  space-y-4"
          >
            <div className="flex items-center justify-between border-b border-zinc-100  pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-xl bg-emerald-100  text-zinc-950  flex items-center justify-center">
                  <Plus className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-black text-zinc-900 ">
                    {language === 'am' ? 'ወደ ኩሽና ቦክስ ጨምር / ተቀበል' : 'Receive / Add Boxes to Kitchen'}
                  </h3>
                  <p className="text-[11px] font-bold text-zinc-500 ">
                    {language === 'am' ? 'በእጅዎ ባሉት ቦክሶች ላይ ይጨምራል እና ከአጠቃላይ ክምችት ይቀንሳል' : 'Adds to your boxes in hand & deducts from overall storage stock'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowChefReceiveBoxModal(false)}
                className="text-zinc-400 hover:text-zinc-700  p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {chefBoxShortageAlert && (
              <div className="bg-rose-50  border border-rose-300  rounded-md p-3 text-xs font-black text-rose-800 ">
                 {language === 'am'
                  ? `ትዕዛዝ ተከልክሏል: ይህ ትዕዛዝ ${chefBoxShortageAlert.needed} ቦክስ ይፈልጋል፣ በእጅዎ የቀረው ${chefBoxShortageAlert.available} ብቻ ነው። ለመቀጠል ከታች ቦክስ ይጨምሩ።`
                  : `Order blocked: This takeaway order needs ${chefBoxShortageAlert.needed} box(es), but you only have ${chefBoxShortageAlert.available} left in hand. Add boxes below to continue.`}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="bg-zinc-50  p-3 rounded-xl border border-zinc-200 ">
                <span className="text-zinc-500  font-bold block">
                  {language === 'am' ? 'አሁን በእጅዎ ያለው' : 'In Your Hand Now'}
                </span>
                <strong className="text-base font-black text-zinc-900 ">
                  {chefBoxStatus.boxesLeftInHand} {language === 'am' ? 'ቦክሶች' : 'boxes'}
                </strong>
              </div>
              <div className="bg-zinc-50  p-3 rounded-xl border border-zinc-200 ">
                <span className="text-zinc-500  font-bold block">
                  {language === 'am' ? 'አጠቃላይ የመጋዘን ክምችት' : 'Overall Storage Stock'}
                </span>
                <strong className={`text-base font-black ${
                  livePackagingAudit.boxes.storageRemaining <= 0
                    ? 'text-rose-600 '
                    : 'text-zinc-950 '
                }`}>
                  {livePackagingAudit.boxes.storageRemaining} {language === 'am' ? 'ቦክሶች' : 'boxes'}
                </strong>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-black text-zinc-700  block mb-1">
                  {language === 'am' ? 'የቦክስ ዓይነት' : 'Box Type'}
                </label>
                <select
                  value={chefReceiveBoxType}
                  onChange={(e) => setChefReceiveBoxType(e.target.value)}
                  className="w-full bg-zinc-50  border border-zinc-200  rounded-xl px-3 py-2.5 text-xs font-black text-zinc-900 "
                >
                  <option value="standard_box">{language === 'am' ? ' መደበኛ ቴክአዌይ ቦክስ' : ' Standard Takeaway Box'}</option>
                  <option value="chofan_box">{language === 'am' ? ' ቻኦ ፋን ቦክስ' : ' Chao Fan Box'}</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-black text-zinc-700  block mb-1">
                  {language === 'am' ? 'የተጨመረው ብዛት *' : 'Quantity Added *'}
                </label>
                <input
                  type="number"
                  min="1"
                  required
                  autoFocus
                  value={chefReceiveBoxQty}
                  onChange={(e) => {
                    setChefReceiveBoxQty(e.target.value);
                    if (chefReceiveBoxError) setChefReceiveBoxError('');
                  }}
                  placeholder={language === 'am' ? 'ምሳሌ፡ 20' : 'e.g. 20'}
                  className="w-full bg-zinc-50  border border-zinc-200  rounded-xl px-3 py-2.5 text-sm font-black text-zinc-900 "
                />
                {chefReceiveBoxError && (
                  <p className="text-[11px] font-black text-rose-600  mt-1">
                    {chefReceiveBoxError}
                  </p>
                )}
              </div>
            </div>

            <div>
              <label className="text-xs font-black text-zinc-700  block mb-1">
                {language === 'am' ? 'ማስታወሻ (አማራጭ)' : 'Note (optional)'}
              </label>
              <input
                type="text"
                value={chefReceiveBoxNote}
                onChange={(e) => setChefReceiveBoxNote(e.target.value)}
                placeholder={language === 'am' ? 'ምሳሌ፡ 1 ፓኬት ከመጋዘን ተወሰደ' : 'e.g. Took 1 pack from store'}
                className="w-full bg-zinc-50  border border-zinc-200  rounded-xl px-3 py-2 text-xs font-bold text-zinc-900 "
              />
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowChefReceiveBoxModal(false)}
                className="flex-1 py-2.5 rounded-xl bg-zinc-100  text-zinc-700  text-xs font-black"
              >
                {language === 'am' ? 'ይቅር' : 'Cancel'}
              </button>
              <button
                type="submit"
                className="flex-1 py-2.5 rounded-xl bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-black "
              >
                {language === 'am' ? 'ቦክሶችን ጨምር' : 'Add Boxes to Hand'}
              </button>
            </div>
          </form>
        </div>
      )}

    </div>
  );
}
