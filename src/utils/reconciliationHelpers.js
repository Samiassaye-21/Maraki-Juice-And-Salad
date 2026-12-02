import { toEthiopianDateString } from './ethiopianDate';
import { getOrderBeuMetrics, roundPricePrecision } from './beuHelpers';
import { dbService } from '../lib/supabaseClient';

/**
 * Safely convert a YYYY-MM-DD string or ISO timestamp to local YYYY-MM-DD.
 */
export function toLocalIsoDate(dateInput) {
  if (!dateInput) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateInput)) return dateInput;
  const d = new Date(dateInput);
  if (isNaN(d.getTime())) return '';
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Business-day YYYY-MM-DD using a 6:00 AM cutoff:
 * 6:00 AM - 5:59 AM next morning belongs to the same business date.
 */
export function getBusinessIsoDate(dateInput = new Date()) {
  if (typeof dateInput === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateInput)) {
    return dateInput;
  }
  const d = dateInput instanceof Date ? new Date(dateInput.getTime()) : new Date(dateInput);
  if (isNaN(d.getTime())) return '';
  if (d.getHours() < 6) {
    d.setDate(d.getDate() - 1);
  }
  return toLocalIsoDate(d);
}

/**
 * Extract reliable YYYY-MM-DD date from a Chef POS order record.
 */
export function getOrderIsoDate(order) {
  if (!order) return '';
  if (order.gregorianDate && /^\d{4}-\d{2}-\d{2}$/.test(order.gregorianDate)) {
    return order.gregorianDate;
  }
  if (order.createdAt) {
    const iso = getBusinessIsoDate(order.createdAt);
    if (iso) return iso;
  }
  if (order.gregorianDateFormatted) {
    const parsed = toLocalIsoDate(order.gregorianDateFormatted);
    if (parsed) return parsed;
  }
  return '';
}

/**
 * Normalize an order's shift into 'Day' or 'Night'.
 */
export function getOrderShift(order) {
  if (!order) return 'Day';
  const raw = (order.shiftType || order.shift || '').toLowerCase();
  if (raw.includes('night')) return 'Night';
  return 'Day';
}

/**
 * Determine if an order falls on the given YYYY-MM-DD date (matching ISO date or Ethiopian date string).
 */
export function doesOrderMatchDate(order, dateStr) {
  if (!order || !dateStr) return false;
  const orderIso = getOrderIsoDate(order);
  if (orderIso && orderIso === dateStr) return true;
  // Fallback: compare Ethiopian formatted dates
  const targetEth = toEthiopianDateString(`${dateStr}T12:00:00`);
  if (order.ethiopianDate && targetEth && order.ethiopianDate === targetEth) {
    return true;
  }
  return false;
}

/**
 * Check if a YYYY-MM-DD record date falls inside the active time range filter.
 */
export function isDateInRange(recordDateStr, { timeRange, selectedDate, customStartDate, customEndDate }) {
  const recordDate = toLocalIsoDate(recordDateStr);
  if (!recordDate) return false;

  if (timeRange === 'daily') {
    return recordDate === selectedDate;
  }
  if (timeRange === 'weekly') {
    const target = new Date(`${selectedDate}T12:00:00`);
    const start = new Date(target);
    start.setDate(start.getDate() - 6);
    const startStr = toLocalIsoDate(start);
    return recordDate >= startStr && recordDate <= selectedDate;
  }
  if (timeRange === 'monthly') {
    const monthPrefix = (selectedDate || '').slice(0, 7);
    return recordDate.startsWith(monthPrefix);
  }
  if (timeRange === 'custom') {
    if (customStartDate && recordDate < customStartDate) return false;
    if (customEndDate && recordDate > customEndDate) return false;
    return true;
  }
  return true;
}

/**
 * Normalize dish identifier or name so Chef POS menu items ('m1'..'m16') and
 * ShiftReconciliation items ('sb', 'cs', 'm1'..'m16') match accurately.
 */
function resolveCanonicalDishKey(item, dishesList = []) {
  if (!item) return 'unknown';
  // Try exact id match first
  const byId = dishesList.find(d => d.id === item.id);
  if (byId) return byId.id;
  // Try matching by name or englishName
  const normName = (item.name || '').trim().toLowerCase();
  const normEng = (item.englishName || '').trim().toLowerCase();
  const byName = dishesList.find(
    d =>
      (normName && (d.name || '').trim().toLowerCase() === normName) ||
      (normEng && (d.englishName || '').trim().toLowerCase() === normEng)
  );
  if (byName) return byName.id;
  return item.id || item.name || 'unknown';
}

/**
 * Helper: determine whether an order was cancelled or refunded.
 */
function isCancelledOrder(order) {
  if (!order) return false;
  if (order.isCancelled || order.isRefunded) return true;
  const st = String(order.status || '').toLowerCase();
  return st.includes('cancel') || st.includes('refund') || st.includes('ተሰርዟል') || st.includes('ተመልሷል');
}

/**
 * Aggregate Chef Sent Orders for a specific date & shift ('Day' | 'Night' | 'all').
 * Strictly separates Juice items ('cup') from Food items ('standard_box' | 'chofan_box'),
 * and separates Food Takeaway (uses boxes) from Food Home/Dine-in (served on plates, 0 boxes).
 */
export function aggregateChefOrders(orders = [], dateStr, shift = 'all', dishesList = [], fullMenuItems = []) {
  const matchedOrders = orders.filter(o => {
    if (isCancelledOrder(o)) return false;
    if (dateStr && !doesOrderMatchDate(o, dateStr)) return false;
    if (shift !== 'all' && getOrderShift(o) !== shift) return false;
    return true;
  });

  const menuLookup = {};
  (dishesList || []).forEach(d => { if (d?.id) menuLookup[d.id] = d; });
  try {
    const fallbackMenu = Array.isArray(fullMenuItems) && fullMenuItems.length > 0
      ? fullMenuItems
      : JSON.parse(localStorage.getItem('maraki_chef_food_menu_v2') || '[]');
    fallbackMenu.forEach(m => { if (m?.id) menuLookup[m.id] = m; });
  } catch (e) {}
  const boxOverrides = getDishBoxTypeMap();

  let takeawayBoxes = 0;
  let homeDishes = 0;
  let homeFoodRevenue = 0;
  let takeawayFoodRevenue = 0;
  let chefJuiceCups = 0;
  let beuJuiceCups = 0;
  let chefJuiceRevenue = 0;
  let beuOrdersCount = 0;
  let beuBoxes = 0;
  let beuFoodRevenue = 0;
  let beuNormalRevenue = 0;
  let beuFoodDeduction = 0;
  let inStoreRevenue = 0;
  let totalRevenue = 0;
  const dishCounts = {};
  const juiceCounts = {};

  matchedOrders.forEach(order => {
    const isHome = order.orderType === 'Home' || order.channel === 'In-Store Home';
    const bm = getOrderBeuMetrics(order);
    if (bm.isBeu) {
      beuOrdersCount += 1;
      beuFoodRevenue = roundPricePrecision(beuFoodRevenue + bm.netTotal);
      beuNormalRevenue = roundPricePrecision(beuNormalRevenue + bm.normalSubtotal);
      beuFoodDeduction = roundPricePrecision(beuFoodDeduction + bm.deductionAmount);
    } else {
      inStoreRevenue = roundPricePrecision(inStoreRevenue + Number(order.totalAmount || 0));
    }
    totalRevenue = roundPricePrecision(totalRevenue + Number(order.totalAmount || 0));

    const items = Array.isArray(order.items) ? order.items : [];
    let orderFoodBoxQty = 0;
    let orderFoodHomeQty = 0;

    items.forEach(item => {
      const qty = Number(item.qty || 0);
      if (qty <= 0) return;

      const boxType = getDishBoxType(item, menuLookup, boxOverrides);
      const lineRev = roundPricePrecision(qty * Number(item.price || 0));

      if (boxType === 'cup') {
        // Juices always use cups (both Takeaway and Home), NEVER food boxes
        chefJuiceCups += qty;
        if (bm.isBeu) beuJuiceCups += qty;
        chefJuiceRevenue = roundPricePrecision(chefJuiceRevenue + lineRev);
        const jKey = item.id || item.englishName || item.name || 'juice';
        const refJuice = item.id ? menuLookup[item.id] : null;
        if (!juiceCounts[jKey]) {
          juiceCounts[jKey] = {
            id: jKey,
            name: refJuice?.name || item.name || jKey,
            englishName: refJuice?.englishName || item.englishName || '',
            price: Number(item.price || refJuice?.price || 0),
            qty: 0,
            revenue: 0
          };
        }
        juiceCounts[jKey].qty += qty;
        juiceCounts[jKey].revenue = roundPricePrecision(juiceCounts[jKey].revenue + lineRev);
        return;
      }

      // Food items: Takeaway/BEU uses boxes; Home uses plates (0 boxes)
      const key = resolveCanonicalDishKey(item, dishesList);
      if (!dishCounts[key]) {
        const refDish = dishesList.find(d => d.id === key) || (item.id ? menuLookup[item.id] : null);
        dishCounts[key] = {
          id: key,
          name: refDish?.name || item.name || key,
          englishName: refDish?.englishName || item.englishName || '',
          price: Number(refDish?.price || item.price || 0),
          qty: 0,
          takeawayQty: 0,
          homeQty: 0,
          beuQty: 0,
          revenue: 0,
          homeRevenue: 0,
          takeawayRevenue: 0
        };
      }
      dishCounts[key].qty += qty;
      dishCounts[key].revenue = roundPricePrecision(dishCounts[key].revenue + lineRev);

      if (isHome) {
        orderFoodHomeQty += qty;
        dishCounts[key].homeQty += qty;
        dishCounts[key].homeRevenue = roundPricePrecision(dishCounts[key].homeRevenue + lineRev);
        homeFoodRevenue = roundPricePrecision(homeFoodRevenue + lineRev);
      } else {
        orderFoodBoxQty += qty;
        dishCounts[key].takeawayQty += qty;
        dishCounts[key].takeawayRevenue = roundPricePrecision(dishCounts[key].takeawayRevenue + lineRev);
        takeawayFoodRevenue = roundPricePrecision(takeawayFoodRevenue + lineRev);
        if (bm.isBeu) dishCounts[key].beuQty += qty;
      }
    });

    if (isHome) {
      homeDishes += orderFoodHomeQty;
    } else {
      const legacyBoxes = items.length === 0 ? Number(order.boxesCount || 0) : orderFoodBoxQty;
      takeawayBoxes += legacyBoxes;
      if (bm.isBeu) beuBoxes += legacyBoxes;
    }
  });

  return {
    matchedOrders,
    totalOrders: matchedOrders.length,
    takeawayBoxes,
    homeDishes,
    homeFoodRevenue,
    takeawayFoodRevenue,
    totalFoodItems: takeawayBoxes + homeDishes,
    chefJuiceCups,
    beuJuiceCups,
    chefJuiceRevenue,
    juiceCounts,
    beuOrdersCount,
    beuBoxes,
    beuFoodRevenue,
    beuNormalRevenue,
    beuFoodDeduction,
    inStoreRevenue,
    totalRevenue,
    dishCounts
  };
}

/**
 * Compare Chef Sent Takeaway Food Boxes against Income Sheet foodAssignments.
 * Home (Plate) dishes and Juice cups are excluded from Food Box Reconciliation so they never create false box mismatches.
 */
export function compareChefVsIncomeSheet(chefSummary, foodAssignments = {}, dishesList = []) {
  const assignedTotal = Object.values(foodAssignments).reduce((sum, q) => sum + Number(q || 0), 0);

  if (!chefSummary || (chefSummary.takeawayBoxes === 0 && chefSummary.homeDishes === 0 && assignedTotal === 0)) {
    return {
      hasChefOrders: false,
      isMatch: true,
      hasMismatch: false,
      chefTotalFood: 0,
      chefTakeawayBoxes: 0,
      chefHomeDishes: 0,
      chefHomeFoodRevenue: 0,
      incomeSheetTotal: assignedTotal,
      discrepancyCount: 0,
      discrepancyETB: 0,
      dishDiffs: []
    };
  }

  // Only compare Food dishes (Takeaway boxes)
  const allKeys = new Set([
    ...Object.entries(chefSummary.dishCounts || {})
      .filter(([, entry]) => entry.takeawayQty > 0)
      .map(([k]) => k),
    ...Object.keys(foodAssignments).filter(k => Number(foodAssignments[k] || 0) > 0)
  ]);

  const dishDiffs = [];
  let discrepancyETB = 0;

  allKeys.forEach(key => {
    const chefEntry = chefSummary.dishCounts[key];
    const refDish = dishesList.find(d => d.id === key);
    const chefTakeawayQty = chefEntry ? chefEntry.takeawayQty : 0;
    const chefHomeQty = chefEntry ? chefEntry.homeQty : 0;
    const incomeQty = Number(foodAssignments[key] || 0);
    const unitPrice = chefEntry?.price || refDish?.price || 0;

    if (incomeQty !== chefTakeawayQty) {
      const diff = incomeQty - chefTakeawayQty;
      discrepancyETB += diff * unitPrice;
      dishDiffs.push({
        id: key,
        name: chefEntry?.name || refDish?.name || key,
        englishName: chefEntry?.englishName || refDish?.englishName || '',
        unitPrice,
        chefQty: chefTakeawayQty,
        chefTakeawayQty,
        chefHomeQty,
        incomeQty,
        diff,
        diffETB: diff * unitPrice
      });
    }
  });

  const hasMismatch = assignedTotal !== chefSummary.takeawayBoxes;
  const hasDishTypeVariance = !hasMismatch && dishDiffs.length > 0;
  const discrepancyCount = assignedTotal - chefSummary.takeawayBoxes;

  return {
    hasChefOrders: chefSummary.takeawayBoxes > 0 || chefSummary.homeDishes > 0,
    isMatch: !hasMismatch,
    hasMismatch,
    hasDishTypeVariance,
    chefTotalFood: chefSummary.totalFoodItems,
    chefTakeawayBoxes: chefSummary.takeawayBoxes,
    chefHomeDishes: chefSummary.homeDishes,
    chefHomeFoodRevenue: chefSummary.homeFoodRevenue || 0,
    incomeSheetTotal: assignedTotal,
    discrepancyCount,
    discrepancyETB,
    dishDiffs
  };
}

export const DISH_BOX_TYPES_STORAGE_KEY = 'maraki_dish_box_types_v1';

/**
 * Load owner-assigned dish packaging types ({ [dishId]: 'chofan_box' | 'standard_box' | 'cup' }).
 */
export function getDishBoxTypeMap() {
  try {
    const saved = localStorage.getItem(DISH_BOX_TYPES_STORAGE_KEY);
    return saved ? JSON.parse(saved) : {};
  } catch (e) {
    return {};
  }
}

/**
 * Persist owner-assigned dish packaging type map locally and in Supabase app_state.
 */
export function saveDishBoxTypeMap(nextMap = {}) {
  const clean = { ...(nextMap || {}) };
  try {
    localStorage.setItem(DISH_BOX_TYPES_STORAGE_KEY, JSON.stringify(clean));
    dbService.saveAppState(DISH_BOX_TYPES_STORAGE_KEY, clean);
    window.dispatchEvent(new Event('maraki-dish-box-types-updated'));
  } catch (e) {}
  return clean;
}

/**
 * Resolve which physical packaging container an order item or dish uses:
 * 'cup' | 'chofan_box' | 'standard_box'.
 */
export function getDishBoxType(itemOrDish, dishLookupMap = {}, boxTypeOverrides = null) {
  if (!itemOrDish) return 'standard_box';
  const overrides = boxTypeOverrides || getDishBoxTypeMap();
  const id = itemOrDish.id || '';
  const refDish = (id && dishLookupMap[id]) || null;

  const explicit =
    (id && overrides[id]) ||
    itemOrDish.boxType ||
    refDish?.boxType;
  if (explicit === 'cup' || explicit === 'chofan_box' || explicit === 'standard_box') {
    return explicit;
  }

  const containerType = (itemOrDish.containerType || refDish?.containerType || '').toLowerCase();
  const menuType = (itemOrDish.menuType || refDish?.menuType || '').toLowerCase();
  const category = (itemOrDish.category || refDish?.category || '').toLowerCase();
  const fullName = `${itemOrDish.name || ''} ${itemOrDish.englishName || ''} ${refDish?.name || ''} ${refDish?.englishName || ''}`.toLowerCase();

  if (
    containerType === 'cup' ||
    menuType === 'juice' ||
    menuType === 'drink' ||
    /juice|smoothie|shake|drink|tea|coffee|mojito|ጁስ|ሻይ|ቡና/.test(category)
  ) {
    return 'cup';
  }

  if (
    category.includes('pasta') ||
    category.includes('rice') ||
    /chao\s*fan|chofan|chow\s*fan|fried\s*rice|\brice\b|\bpasta\b|spaghetti|macaroni|ሩዝ|ፓስታ|ቻው\s*ፋን|ቻውፋን/.test(fullName)
  ) {
    return 'chofan_box';
  }

  return 'standard_box';
}

/**
 * Load & compute unified Stock & Packaging audit stats across localStorage
 * for Standard Takeaway Boxes, Chao Fan Takeaway Boxes, and Juice Cups.
 */
export function computePackagingAudit({
  orders = [],
  settlements = [],
  menuItems = [],
  purchasesOverride = null,
  manualIssuesOverride = null
} = {}) {
  let purchases = Array.isArray(purchasesOverride) ? purchasesOverride : [];
  let manualIssues = Array.isArray(manualIssuesOverride) ? manualIssuesOverride : [];
  let thresholds = { boxLow: 50, chofanBoxLow: 30, cupLow: 100 };

  if (!Array.isArray(purchasesOverride)) {
    try {
      const savedPurchases = localStorage.getItem('maraki_box_purchases_v1');
      if (savedPurchases) {
        purchases = JSON.parse(savedPurchases);
      } else {
        // Seed seamlessly from legacy maraki_box_starting_stock if available
        const legacyBoxes = Number(localStorage.getItem('maraki_box_starting_stock'));
        if (!isNaN(legacyBoxes) && legacyBoxes > 0) {
          purchases = [
            {
              id: 'seed-initial-boxes',
              itemType: 'standard_box',
              qty: legacyBoxes,
              unitCost: 0,
              totalCost: 0,
              supplier: 'Opening Stock Balance',
              note: 'Imported from previous box starting stock',
              date: toLocalIsoDate(new Date()),
              createdAt: new Date().toISOString()
            }
          ];
        }
      }
    } catch (e) {
      purchases = [];
    }
  }

  if (!Array.isArray(manualIssuesOverride)) {
    try {
      const savedIssues = localStorage.getItem('maraki_box_manual_issues_v1');
      if (savedIssues) manualIssues = JSON.parse(savedIssues);
    } catch (e) {
      manualIssues = [];
    }
  }

  try {
    const savedThresh = localStorage.getItem('maraki_stock_thresholds_v1');
    if (savedThresh) thresholds = { ...thresholds, ...JSON.parse(savedThresh) };
  } catch (e) {}

  let menuLookup = {};
  try {
    const srcMenu = Array.isArray(menuItems) && menuItems.length > 0
      ? menuItems
      : JSON.parse(localStorage.getItem('maraki_chef_food_menu_v2') || '[]');
    srcMenu.forEach(m => {
      if (m?.id) menuLookup[m.id] = m;
    });
  } catch (e) {}
  const boxTypeOverrides = getDishBoxTypeMap();

  const wasteStdBoxes = Number(localStorage.getItem('maraki_waste_boxes')) || 0;
  const wasteChofanBoxes = Number(localStorage.getItem('maraki_waste_chofan_boxes')) || 0;
  const wasteCups = Number(localStorage.getItem('maraki_waste_cups')) || 0;

  const isStdBoxType = (t) => t === 'box' || t === 'standard_box';
  const isChofanBoxType = (t) => t === 'chofan_box';

  const stdBoxesBought = purchases.filter(p => isStdBoxType(p.itemType)).reduce((s, p) => s + Number(p.qty || 0), 0);
  const chofanBoxesBought = purchases.filter(p => isChofanBoxType(p.itemType)).reduce((s, p) => s + Number(p.qty || 0), 0);
  const cupsBought = purchases.filter(p => p.itemType === 'cup').reduce((s, p) => s + Number(p.qty || 0), 0);

  const totalStdBoxSpend = purchases.filter(p => isStdBoxType(p.itemType)).reduce((s, p) => s + Number(p.totalCost || 0), 0);
  const totalChofanBoxSpend = purchases.filter(p => isChofanBoxType(p.itemType)).reduce((s, p) => s + Number(p.totalCost || 0), 0);
  const totalCupSpend = purchases.filter(p => p.itemType === 'cup').reduce((s, p) => s + Number(p.totalCost || 0), 0);

  const avgStdBoxCost = stdBoxesBought > 0 && totalStdBoxSpend > 0 ? Math.round((totalStdBoxSpend / stdBoxesBought) * 100) / 100 : 0;
  const avgChofanBoxCost = chofanBoxesBought > 0 && totalChofanBoxSpend > 0 ? Math.round((totalChofanBoxSpend / chofanBoxesBought) * 100) / 100 : 0;
  const avgCupPurchaseCost = cupsBought > 0 && totalCupSpend > 0 ? Math.round((totalCupSpend / cupsBought) * 100) / 100 : 0;

  const stdBoxesGiven = manualIssues.filter(i => isStdBoxType(i.itemType)).reduce((s, i) => s + Number(i.qty || 0), 0);
  const chofanBoxesGiven = manualIssues.filter(i => isChofanBoxType(i.itemType)).reduce((s, i) => s + Number(i.qty || 0), 0);
  const cupsGivenToBar = manualIssues.filter(i => i.itemType === 'cup').reduce((s, i) => s + Number(i.qty || 0), 0);

  const settledShiftKeys = new Set(
    (settlements || []).map(s => `${s.date || ''}|${(s.shift || 'Day').toLowerCase()}`)
  );

  // Auto-deducted quantities when Chef POS orders go out
  let stdBoxesSoldChef = 0;
  let chofanBoxesSoldChef = 0;
  let liveUnsavedCupsChef = 0;

  (orders || []).forEach(o => {
    if (isCancelledOrder(o)) return;
    const isHome = o.orderType === 'Home' || o.channel === 'In-Store Home';
    const orderShiftKey = `${getOrderIsoDate(o)}|${getOrderShift(o).toLowerCase()}`;
    const hasSettledShift = settledShiftKeys.has(orderShiftKey);
    const items = Array.isArray(o.items) ? o.items : [];

    if (items.length === 0) {
      if (!isHome) stdBoxesSoldChef += Number(o.boxesCount || 0);
      return;
    }

    let orderStd = 0;
    let orderChofan = 0;
    items.forEach(item => {
      const qty = Number(item.qty || 0);
      if (qty <= 0) return;
      const bType = getDishBoxType(item, menuLookup, boxTypeOverrides);
      if (bType === 'cup') {
        if (!hasSettledShift) liveUnsavedCupsChef += qty;
      } else if (!isHome) {
        if (bType === 'chofan_box') orderChofan += qty;
        else orderStd += qty;
      }
    });

    if (!isHome && orderStd === 0 && orderChofan === 0 && Number(o.boxesCount || 0) > 0) {
      orderStd = Number(o.boxesCount || 0);
    }
    stdBoxesSoldChef += orderStd;
    chofanBoxesSoldChef += orderChofan;
  });

  // Cups sold from closed Shift Settlements + live unsaved Chef cup orders
  const cupsSoldSettlements = (settlements || []).reduce((sum, s) => sum + Number(s.juiceSold || 0), 0);
  const cupsSoldTotal = cupsSoldSettlements + liveUnsavedCupsChef;

  const buildStockStatus = (bought, remaining, lowThreshold) => {
    if (bought <= 0) return 'unset';
    if (remaining <= 0) return 'finished';
    if (remaining <= lowThreshold) return 'low';
    return 'healthy';
  };

  const stdStorageRemaining = Math.max(0, stdBoxesBought - stdBoxesGiven);
  const stdTotalRemaining = stdBoxesBought === 0 && stdBoxesSoldChef === 0 ? 0 : Math.max(0, stdBoxesBought - stdBoxesSoldChef - wasteStdBoxes);
  const stdExpectedInKitchen = stdBoxesGiven - stdBoxesSoldChef - wasteStdBoxes;
  const stdStatus = buildStockStatus(stdBoxesBought, stdTotalRemaining, thresholds.boxLow);

  const chofanStorageRemaining = Math.max(0, chofanBoxesBought - chofanBoxesGiven);
  const chofanTotalRemaining = chofanBoxesBought === 0 && chofanBoxesSoldChef === 0 ? 0 : Math.max(0, chofanBoxesBought - chofanBoxesSoldChef - wasteChofanBoxes);
  const chofanExpectedInKitchen = chofanBoxesGiven - chofanBoxesSoldChef - wasteChofanBoxes;
  const chofanStatus = buildStockStatus(chofanBoxesBought, chofanTotalRemaining, thresholds.chofanBoxLow);

  const cupsStorageRemaining = Math.max(0, cupsBought - cupsGivenToBar);
  const cupsTotalRemaining = cupsBought === 0 && cupsSoldTotal === 0 ? 0 : Math.max(0, cupsBought - cupsSoldTotal - wasteCups);
  const cupsExpectedInBar = cupsGivenToBar - cupsSoldTotal - wasteCups;
  const cupStatus = buildStockStatus(cupsBought, cupsTotalRemaining, thresholds.cupLow);

  const combinedBoxesBought = stdBoxesBought + chofanBoxesBought;
  const combinedBoxesGiven = stdBoxesGiven + chofanBoxesGiven;
  const combinedBoxesSold = stdBoxesSoldChef + chofanBoxesSoldChef;
  const combinedBoxesWaste = wasteStdBoxes + wasteChofanBoxes;
  const combinedBoxesRemaining = stdTotalRemaining + chofanTotalRemaining;
  const combinedBoxStatus =
    stdStatus === 'finished' || chofanStatus === 'finished'
      ? 'finished'
      : stdStatus === 'low' || chofanStatus === 'low'
        ? 'low'
        : combinedBoxesBought === 0
          ? 'unset'
          : 'healthy';

  return {
    purchases,
    manualIssues,
    thresholds,
    standardBoxes: {
      bought: stdBoxesBought,
      given: stdBoxesGiven,
      sold: stdBoxesSoldChef,
      waste: wasteStdBoxes,
      spend: totalStdBoxSpend,
      avgUnitCost: avgStdBoxCost,
      storageRemaining: stdStorageRemaining,
      expectedInKitchen: stdExpectedInKitchen,
      totalRemaining: stdTotalRemaining,
      status: stdStatus,
      lowThreshold: thresholds.boxLow
    },
    chofanBoxes: {
      bought: chofanBoxesBought,
      given: chofanBoxesGiven,
      sold: chofanBoxesSoldChef,
      waste: wasteChofanBoxes,
      spend: totalChofanBoxSpend,
      avgUnitCost: avgChofanBoxCost,
      storageRemaining: chofanStorageRemaining,
      expectedInKitchen: chofanExpectedInKitchen,
      totalRemaining: chofanTotalRemaining,
      status: chofanStatus,
      lowThreshold: thresholds.chofanBoxLow
    },
    boxes: {
      bought: combinedBoxesBought,
      given: combinedBoxesGiven,
      sold: combinedBoxesSold,
      waste: combinedBoxesWaste,
      spend: totalStdBoxSpend + totalChofanBoxSpend,
      avgUnitCost: combinedBoxesBought > 0 ? Math.round(((totalStdBoxSpend + totalChofanBoxSpend) / combinedBoxesBought) * 100) / 100 : 0,
      storageRemaining: stdStorageRemaining + chofanStorageRemaining,
      expectedInKitchen: stdExpectedInKitchen + chofanExpectedInKitchen,
      totalRemaining: combinedBoxesRemaining,
      status: combinedBoxStatus,
      lowThreshold: thresholds.boxLow
    },
    cups: {
      bought: cupsBought,
      given: cupsGivenToBar,
      sold: cupsSoldTotal,
      soldSettlements: cupsSoldSettlements,
      soldLiveOrders: liveUnsavedCupsChef,
      waste: wasteCups,
      spend: totalCupSpend,
      avgUnitCost: avgCupPurchaseCost,
      storageRemaining: cupsStorageRemaining,
      expectedInBar: cupsExpectedInBar,
      totalRemaining: cupsTotalRemaining,
      status: cupStatus,
      lowThreshold: thresholds.cupLow
    }
  };
}

export const DEFAULT_SHIFT_WAITERS = {
  Day: 'ሀብታሙ (Habtamu)',
  Night: 'ወንዴ (Wende)'
};

export function getShiftDefaultWaiters() {
  try {
    const saved = localStorage.getItem('maraki_shift_default_waiters_v1');
    if (saved) {
      const parsed = JSON.parse(saved);
      return {
        Day: parsed.Day || DEFAULT_SHIFT_WAITERS.Day,
        Night: parsed.Night || DEFAULT_SHIFT_WAITERS.Night
      };
    }
  } catch (e) {}
  return { ...DEFAULT_SHIFT_WAITERS };
}

export function saveShiftDefaultWaiters(nextMap) {
  const clean = {
    Day: (nextMap?.Day || '').trim() || DEFAULT_SHIFT_WAITERS.Day,
    Night: (nextMap?.Night || '').trim() || DEFAULT_SHIFT_WAITERS.Night
  };
  localStorage.setItem('maraki_shift_default_waiters_v1', JSON.stringify(clean));
  dbService.saveAppState('maraki_shift_default_waiters_v1', clean);
  try {
    window.dispatchEvent(new Event('maraki-shift-waiters-updated'));
  } catch (e) {}
  return clean;
}

export function clearAllBusinessData({ includeSettings = false, syncCloud = false } = {}) {
  try {
    const dynamicPrefixes = [
      'maraki_sales_orders_',
      'maraki_shift_settlements',
      'maraki_shift_draft_v1_',
      'maraki_boxes_carry_',
      'maraki_cups_carry_',
      'maraki_shift_slip_',
      'maraki_income_report_',
      'maraki_business_backup_'
    ];
    const keysToRemove = [
      'maraki_box_starting_stock',
      'maraki_waste_boxes',
      'maraki_waste_cups',
      'maraki_shift_manual_transfers',
      'maraki_reconciliation_active_selector_v1',
      'maraki_opening_cash_balance',
      'maraki_expected_income'
    ];
    if (includeSettings) {
      keysToRemove.push(
        'maraki_chef_food_menu_v2',
        'maraki_standard_juice_price',
        'maraki_shift_default_waiters_v1',
        'maraki_waiters_list_v3',
        'maraki_stock_thresholds_v1',
        'maraki_beu_commission_pct',
        'maraki_menu_edit_pin_lock'
      );
    }

    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (!k) continue;
      if (dynamicPrefixes.some((p) => k.startsWith(p)) || keysToRemove.includes(k)) {
        localStorage.removeItem(k);
      }
    }

    // Write explicit empty arrays so stores do not fall back to sample/demo seeding
    const emptyArrayKeys = [
      'maraki_chef_sent_orders',
      'maraki_shift_settlements',
      'maraki_box_purchases_v1',
      'maraki_box_manual_issues_v1',
      'maraki_waiter_pending_debts',
      'maraki_actual_expenses',
      'maraki_day_closes',
      'maraki_plan_recurring',
      'maraki_plan_purchases',
      'maraki_plan_salaries',
      'maraki_plan_tasks',
      'maraki_plan_goals',
      'maraki_plan_notes',
      'maraki_price_change_log_v1',
      'maraki_schedule_reminders'
    ];
    emptyArrayKeys.forEach((k) => localStorage.setItem(k, '[]'));
    localStorage.setItem('maraki_all_sample_data_cleared_v5', 'true');
    localStorage.setItem('maraki_sent_orders_cleared_v3', 'true');

    if (includeSettings) {
      try {
        window.dispatchEvent(new Event('maraki-shift-waiters-updated'));
      } catch (e) {}
    }
    if (syncCloud) {
      dbService.clearAllCloudData({ includeSettings });
    }
    return true;
  } catch (e) {
    console.error('Failed to clear business data:', e);
    return false;
  }
}

/**
 * Extract normalized tokens for comparing waiter names in Amharic/English forms,
 * e.g. "ሀብታሙ (Habtamu)" matches "Habtamu" or "ሀብታሙ".
 */
export function extractWaiterTokens(name) {
  const raw = String(name || '').trim().toLowerCase();
  if (!raw) return [];
  const tokens = new Set([raw]);
  const parts = raw.split(/[()]/).map(s => s.trim()).filter(Boolean);
  parts.forEach(p => tokens.add(p));
  return Array.from(tokens);
}

export function doWaitersMatch(a, b) {
  const ta = extractWaiterTokens(a);
  const tb = extractWaiterTokens(b);
  if (ta.length === 0 || tb.length === 0) return false;
  return ta.some(x => tb.includes(x));
}

/**
 * Compute exact Food and Juice unit counts for a single pending debt entry
 * (works for both single-item and consolidated multi-item history debts).
 */
export function summarizeDebtItemCounts(debt) {
  if (!debt) {
    return {
      foodUnits: 0,
      juiceUnits: 0,
      totalFoodUnits: 0,
      totalJuiceUnits: 0,
      itemsList: [],
      itemsText: ''
    };
  }
  const hasHistory = Array.isArray(debt.history) && debt.history.length > 0;
  let totalFoodUnits = 0;
  let totalJuiceUnits = 0;
  const aggMap = new Map();

  if (hasHistory) {
    debt.history.forEach(h => {
      const units = Number(h.units || 0);
      const isJuice = h.itemType === 'juice';
      if (isJuice) totalJuiceUnits += units;
      else totalFoodUnits += units;
      const key = `${isJuice ? 'juice' : 'food'}::${h.dishName || (isJuice ? 'Juice' : 'Food')}`;
      const cur = aggMap.get(key) || {
        dishName: h.dishName || (isJuice ? 'Juice' : 'Food'),
        itemType: isJuice ? 'juice' : 'food',
        units: 0,
        amount: 0
      };
      cur.units += units;
      cur.amount += Number(h.amount || 0);
      aggMap.set(key, cur);
    });
  } else {
    const isJuice = debt.itemType === 'juice';
    const units = Number(debt.totalUnits ?? debt.remainingUnits ?? 0);
    if (isJuice) totalJuiceUnits = units;
    else totalFoodUnits = units;
    if (units > 0) {
      aggMap.set(`${isJuice ? 'juice' : 'food'}::${debt.dishName || ''}`, {
        dishName: debt.dishName || (isJuice ? 'Juice' : 'Food'),
        itemType: isJuice ? 'juice' : 'food',
        units,
        amount: Number(debt.totalAmount ?? debt.remainingAmount ?? 0)
      });
    }
  }

  let foodUnits = totalFoodUnits;
  let juiceUnits = totalJuiceUnits;
  if (debt.status === 'completed' || Number(debt.remainingAmount ?? 0) <= 0) {
    foodUnits = 0;
    juiceUnits = 0;
  } else if (!hasHistory && debt.itemType !== 'consolidated') {
    foodUnits = debt.itemType === 'food' ? Number(debt.remainingUnits ?? debt.totalUnits ?? 0) : 0;
    juiceUnits = debt.itemType === 'juice' ? Number(debt.remainingUnits ?? debt.totalUnits ?? 0) : 0;
  }

  const itemsList = Array.from(aggMap.values());
  const itemsText = itemsList.map(i => `${i.units}× ${i.dishName}`).join(', ');
  return { foodUnits, juiceUnits, totalFoodUnits, totalJuiceUnits, itemsList, itemsText };
}

/**
 * Summarize active pending debt(s) for a waiter (optionally scoped to a shift: 'Day' | 'Night').
 */
export function getWaiterPendingSummary(pendingDebts = [], waiterName, shift = null) {
  if (!waiterName || !Array.isArray(pendingDebts)) {
    return {
      matchingDebts: [],
      totalExistingAmount: 0,
      totalExistingUnits: 0,
      existingFoodUnits: 0,
      existingJuiceUnits: 0,
      itemBreakdown: [],
      latestDate: ''
    };
  }
  const matchingDebts = pendingDebts.filter(d => {
    if (!d || d.status !== 'pending') return false;
    if (!doWaitersMatch(d.waiterName, waiterName)) return false;
    if (shift && (d.shift || 'Day') !== shift) return false;
    return true;
  });
  const totalExistingAmount = matchingDebts.reduce(
    (sum, d) => sum + Number(d.remainingAmount ?? d.totalAmount ?? 0),
    0
  );
  const totalExistingUnits = matchingDebts.reduce(
    (sum, d) => sum + Number(d.remainingUnits ?? d.totalUnits ?? 0),
    0
  );
  let existingFoodUnits = 0;
  let existingJuiceUnits = 0;
  const itemMap = new Map();
  matchingDebts.forEach(d => {
    const counts = summarizeDebtItemCounts(d);
    existingFoodUnits += counts.foodUnits;
    existingJuiceUnits += counts.juiceUnits;
    counts.itemsList.forEach(it => {
      const k = `${it.itemType}::${it.dishName}`;
      const cur = itemMap.get(k) || { ...it, units: 0, amount: 0 };
      cur.units += it.units;
      cur.amount += it.amount;
      itemMap.set(k, cur);
    });
  });
  const latestDate = matchingDebts
    .map(d => d.date || '')
    .filter(Boolean)
    .sort()
    .pop() || '';
  return {
    matchingDebts,
    totalExistingAmount,
    totalExistingUnits,
    existingFoodUnits,
    existingJuiceUnits,
    itemBreakdown: Array.from(itemMap.values()),
    latestDate
  };
}

/**
 * Add/stack a new waiter debit onto an existing pending entry for the same waiter & shift
 * (combining any existing active entries into one record so no duplicate daily row is created).
 */
export function consolidateWaiterDebt(pendingDebts = [], newEntry) {
  if (!newEntry) return pendingDebts;
  const list = Array.isArray(pendingDebts) ? pendingDebts : [];
  const targetShift = newEntry.shift || 'Day';
  const addedAmount = Number(newEntry.totalAmount ?? ((Number(newEntry.totalUnits) || 1) * (Number(newEntry.unitPrice) || 0)));
  const addedUnits = Number(newEntry.totalUnits) || 1;
  const addedHistoryItem = {
    date: newEntry.date || toLocalIsoDate(new Date()),
    shift: targetShift,
    itemType: newEntry.itemType || 'food',
    dishName: newEntry.dishName || 'Debit',
    units: addedUnits,
    unitPrice: Number(newEntry.unitPrice) || addedAmount,
    amount: addedAmount,
    notes: newEntry.notes || '',
    addedAt: newEntry.createdAt || new Date().toISOString()
  };

  const matching = list.filter(
    d => d && d.status === 'pending' && doWaitersMatch(d.waiterName, newEntry.waiterName) && (d.shift || 'Day') === targetShift
  );

  if (matching.length === 0) {
    return [
      {
        ...newEntry,
        shift: targetShift,
        totalAmount: addedAmount,
        remainingAmount: addedAmount,
        history: Array.isArray(newEntry.history) && newEntry.history.length > 0 ? newEntry.history : [addedHistoryItem]
      },
      ...list
    ];
  }

  const primary = matching[0];
  const mergedHistory = [];
  matching.forEach(d => {
    if (Array.isArray(d.history) && d.history.length > 0) {
      mergedHistory.push(...d.history);
    } else {
      mergedHistory.push({
        date: d.date || toLocalIsoDate(new Date()),
        shift: d.shift || targetShift,
        itemType: d.itemType || 'food',
        dishName: d.dishName || 'Previous Debit',
        units: Number(d.remainingUnits ?? d.totalUnits ?? 1),
        unitPrice: Number(d.unitPrice) || Number(d.remainingAmount ?? d.totalAmount ?? 0),
        amount: Number(d.remainingAmount ?? d.totalAmount ?? 0),
        notes: d.notes || '',
        addedAt: d.createdAt || new Date().toISOString()
      });
    }
  });
  mergedHistory.push(addedHistoryItem);

  const prevTotalAmt = matching.reduce((s, d) => s + Number(d.totalAmount ?? d.remainingAmount ?? 0), 0);
  const prevRemAmt = matching.reduce((s, d) => s + Number(d.remainingAmount ?? d.totalAmount ?? 0), 0);
  const nextTotalAmt = roundPricePrecision(prevTotalAmt + addedAmount);
  const nextRemAmt = roundPricePrecision(prevRemAmt + addedAmount);

  const allSameTypeAndPrice = matching.every(
    d =>
      d.itemType !== 'consolidated' &&
      d.itemType === (newEntry.itemType || 'food') &&
      Number(d.unitPrice) === Number(newEntry.unitPrice) &&
      Number(d.unitPrice) > 0
  );

  let nextItemType = 'consolidated';
  let nextUnitPrice = 1;
  let nextTotalUnits = nextTotalAmt;
  let nextRemainingUnits = nextRemAmt;
  let nextDishName = `${primary.dishName || 'Previous'} + ${newEntry.dishName || 'Added'}`;

  if (allSameTypeAndPrice) {
    nextItemType = newEntry.itemType || primary.itemType || 'food';
    nextUnitPrice = Number(newEntry.unitPrice);
    nextTotalUnits = matching.reduce((s, d) => s + Number(d.totalUnits || 0), 0) + addedUnits;
    nextRemainingUnits = matching.reduce((s, d) => s + Number(d.remainingUnits || 0), 0) + addedUnits;
    nextDishName = newEntry.dishName || primary.dishName;
  } else {
    const distinctLabels = Array.from(
      new Set(mergedHistory.map(h => h.dishName).filter(Boolean))
    );
    nextDishName = distinctLabels.length <= 3
      ? distinctLabels.join(' + ')
      : `${distinctLabels.slice(0, 2).join(' + ')} + ${distinctLabels.length - 2} more`;
  }

  const combinedNotes = [
    ...new Set([
      ...matching.map(d => d.notes).filter(Boolean),
      newEntry.notes
    ].filter(Boolean))
  ].join(' | ');

  const updatedPrimary = {
    ...primary,
    waiterName: primary.waiterName || newEntry.waiterName,
    itemType: nextItemType,
    dishId: allSameTypeAndPrice ? (newEntry.dishId || primary.dishId) : 'consolidated',
    dishName: nextDishName,
    unitPrice: nextUnitPrice,
    totalUnits: nextTotalUnits,
    remainingUnits: nextRemainingUnits,
    totalAmount: nextTotalAmt,
    remainingAmount: nextRemAmt,
    shift: targetShift,
    date: newEntry.date || primary.date,
    notes: combinedNotes,
    history: mergedHistory,
    updatedAt: new Date().toISOString()
  };

  const matchingIds = new Set(matching.map(m => m.id));
  const others = list.filter(d => !matchingIds.has(d.id));
  return [updatedPrimary, ...others];
}

// ============================================================================
// DAILY CHEF BOXES IN HAND TRACKING & RECONCILIATION HELPERS
// ============================================================================

export const CHEF_BOX_DAILY_KEY = 'maraki_chef_box_daily_v1';

export function loadChefBoxDailyMap() {
  try {
    const raw = localStorage.getItem(CHEF_BOX_DAILY_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
    }
  } catch (e) {}
  return {};
}

export function saveChefBoxDailyMap(map) {
  try {
    localStorage.setItem(CHEF_BOX_DAILY_KEY, JSON.stringify(map || {}));
  } catch (e) {}
  return map || {};
}

export function countOrderTakeawayBoxes(order, menuLookup = {}, boxTypeOverrides = {}) {
  if (!order || isCancelledOrder(order)) return 0;
  const isHome = order.orderType === 'Home' || order.channel === 'In-Store Home';
  if (isHome) return 0;
  const items = Array.isArray(order.items) ? order.items : [];
  if (items.length === 0) return Number(order.boxesCount || 0);
  let total = 0;
  items.forEach(item => {
    const q = Number(item.qty || 0);
    if (q <= 0) return;
    const bt = getDishBoxType(item, menuLookup, boxTypeOverrides);
    if (bt !== 'cup') total += q;
  });
  if (total === 0 && Number(order.boxesCount || 0) > 0) {
    total = Number(order.boxesCount || 0);
  }
  return total;
}

export function computeChefDailyBoxStatus({
  dateIso = toLocalIsoDate(new Date()),
  orders = [],
  menuItems = [],
  dailyMap = null
} = {}) {
  const map = dailyMap || loadChefBoxDailyMap();
  const menuLookup = {};
  (menuItems || []).forEach(m => { if (m?.id) menuLookup[m.id] = m; });
  const boxTypeOverrides = getDishBoxTypeMap();

  const getDailyOrdersMetrics = (targetDate) => {
    const takeawayOrders = [];
    const homeOrders = [];
    let takeawayBoxesUsed = 0;
    let standardBoxesUsed = 0;
    let chofanBoxesUsed = 0;
    (orders || []).forEach(o => {
      if (isCancelledOrder(o)) return;
      if (getOrderIsoDate(o) !== targetDate) return;
      const isHome = o.orderType === 'Home' || o.channel === 'In-Store Home';
      if (isHome) {
        homeOrders.push(o);
      } else {
        let orderStd = 0;
        let orderChofan = 0;
        (o.items || []).forEach(item => {
          const q = Number(item.qty || 0);
          if (q <= 0) return;
          const bType = getDishBoxType(item, menuLookup[item.id], boxTypeOverrides);
          if (bType === 'chofan_box') orderChofan += q;
          else if (bType === 'standard_box') orderStd += q;
        });
        if (orderStd === 0 && orderChofan === 0 && Number(o.boxesCount || 0) > 0) {
          orderStd = Number(o.boxesCount || 0);
        }
        const boxes = orderStd + orderChofan;
        if (boxes > 0 || (Array.isArray(o.items) && o.items.length > 0)) {
          takeawayOrders.push(o);
          standardBoxesUsed += orderStd;
          chofanBoxesUsed += orderChofan;
          takeawayBoxesUsed += boxes;
        }
      }
    });
    return { takeawayOrders, homeOrders, takeawayBoxesUsed, standardBoxesUsed, chofanBoxesUsed };
  };

  const prevDates = Object.keys(map)
    .filter(d => d < dateIso)
    .sort((a, b) => b.localeCompare(a));
  const prevDateIso = prevDates[0] || null;
  let suggestedOpeningBoxes = 0;
  let suggestedOpeningStandardBoxes = 0;
  let suggestedOpeningChofanBoxes = 0;
  if (prevDateIso) {
    const prevEntry = map[prevDateIso];
    const hasSplitPrev = prevEntry?.openingStandardBoxes !== undefined || prevEntry?.openingChofanBoxes !== undefined;
    const prevOpenStd = hasSplitPrev
      ? Number(prevEntry?.openingStandardBoxes || 0)
      : Number(prevEntry?.openingBoxesInHand || 0);
    const prevOpenChofan = hasSplitPrev ? Number(prevEntry?.openingChofanBoxes || 0) : 0;
    const prevRecList = Array.isArray(prevEntry?.receivedToday) ? prevEntry.receivedToday : [];
    const prevRecStd = prevRecList
      .filter(r => r.boxType !== 'chofan_box')
      .reduce((s, r) => s + Number(r.qty || 0), 0);
    const prevRecChofan = prevRecList
      .filter(r => r.boxType === 'chofan_box')
      .reduce((s, r) => s + Number(r.qty || 0), 0);
    const prevMetrics = getDailyOrdersMetrics(prevDateIso);
    suggestedOpeningStandardBoxes = Math.max(0, prevOpenStd + prevRecStd - prevMetrics.standardBoxesUsed);
    suggestedOpeningChofanBoxes = Math.max(0, prevOpenChofan + prevRecChofan - prevMetrics.chofanBoxesUsed);
    suggestedOpeningBoxes = suggestedOpeningStandardBoxes + suggestedOpeningChofanBoxes;
  } else {
    // Fallback to latest carry-over key if available
    const prevNightCarry = localStorage.getItem(`maraki_boxes_carry_${dateIso}_Day`);
    if (prevNightCarry !== null && !isNaN(Number(prevNightCarry))) {
      suggestedOpeningStandardBoxes = Math.max(0, Number(prevNightCarry));
      suggestedOpeningBoxes = suggestedOpeningStandardBoxes;
    }
  }

  const entry = map[dateIso] || null;
  const hasSplitEntry = entry?.openingStandardBoxes !== undefined || entry?.openingChofanBoxes !== undefined;
  const isConfirmed = Boolean(entry?.openingConfirmedAt) && hasSplitEntry;
  const openingStandardBoxes = isConfirmed
    ? (hasSplitEntry ? Number(entry.openingStandardBoxes || 0) : Number(entry.openingBoxesInHand || 0))
    : suggestedOpeningStandardBoxes;
  const openingChofanBoxes = isConfirmed
    ? (hasSplitEntry ? Number(entry.openingChofanBoxes || 0) : 0)
    : suggestedOpeningChofanBoxes;
  const openingBoxes = openingStandardBoxes + openingChofanBoxes;

  const receivedTodayList = Array.isArray(entry?.receivedToday) ? entry.receivedToday : [];
  const receivedStandardToday = receivedTodayList
    .filter(r => r.boxType !== 'chofan_box')
    .reduce((s, r) => s + Number(r.qty || 0), 0);
  const receivedChofanToday = receivedTodayList
    .filter(r => r.boxType === 'chofan_box')
    .reduce((s, r) => s + Number(r.qty || 0), 0);
  const receivedTodayTotal = receivedStandardToday + receivedChofanToday;
  const totalAvailableToday = openingBoxes + receivedTodayTotal;

  const { takeawayOrders, homeOrders, takeawayBoxesUsed, standardBoxesUsed, chofanBoxesUsed } = getDailyOrdersMetrics(dateIso);
  const rawStandardRemaining = openingStandardBoxes + receivedStandardToday - standardBoxesUsed;
  const rawChofanRemaining = openingChofanBoxes + receivedChofanToday - chofanBoxesUsed;
  const standardBoxesLeftInHand = Math.max(0, rawStandardRemaining);
  const chofanBoxesLeftInHand = Math.max(0, rawChofanRemaining);
  const rawRemainingInHand = totalAvailableToday - takeawayBoxesUsed;
  const boxesLeftInHand = standardBoxesLeftInHand + chofanBoxesLeftInHand;

  return {
    dateIso,
    entry,
    isConfirmed,
    prevDateIso,
    suggestedOpeningBoxes,
    suggestedOpeningStandardBoxes,
    suggestedOpeningChofanBoxes,
    openingBoxes,
    openingStandardBoxes,
    openingChofanBoxes,
    receivedTodayList,
    receivedTodayTotal,
    receivedStandardToday,
    receivedChofanToday,
    totalAvailableToday,
    takeawayOrders,
    takeawayOrdersCount: takeawayOrders.length,
    homeOrders,
    homeOrdersCount: homeOrders.length,
    takeawayBoxesUsed,
    standardBoxesUsed,
    chofanBoxesUsed,
    rawRemainingInHand,
    boxesLeftInHand,
    standardBoxesLeftInHand,
    chofanBoxesLeftInHand,
    hasMismatch: rawRemainingInHand < 0 || rawStandardRemaining < 0 || rawChofanRemaining < 0,
    mismatchCount: rawRemainingInHand < 0 ? Math.abs(rawRemainingInHand) : 0
  };
}

export function recordChefBoxOpening({
  dateIso = toLocalIsoDate(new Date()),
  ethDate = '',
  openingBoxesInHand = 0,
  openingStandardBoxes,
  openingChofanBoxes,
  staffName = 'Chef'
} = {}) {
  const std = openingStandardBoxes !== undefined
    ? Math.max(0, Number(openingStandardBoxes) || 0)
    : Math.max(0, Number(openingBoxesInHand) || 0);
  const chofan = openingChofanBoxes !== undefined
    ? Math.max(0, Number(openingChofanBoxes) || 0)
    : 0;
  const total = std + chofan;
  const map = loadChefBoxDailyMap();
  const existing = map[dateIso] || {};
  const nextMap = {
    ...map,
    [dateIso]: {
      ...existing,
      isoDate: dateIso,
      ethDate: ethDate || existing.ethDate || '',
      openingStandardBoxes: std,
      openingChofanBoxes: chofan,
      openingBoxesInHand: total,
      openingConfirmedAt: new Date().toISOString(),
      openingConfirmedBy: staffName,
      receivedToday: Array.isArray(existing.receivedToday) ? existing.receivedToday : [],
      lastUpdatedAt: new Date().toISOString()
    }
  };
  return saveChefBoxDailyMap(nextMap);
}

export function recordChefBoxReceipt({
  dateIso = toLocalIsoDate(new Date()),
  ethDate = '',
  qty = 0,
  boxType = 'standard_box',
  note = '',
  staffName = 'Chef'
} = {}) {
  const cleanQty = Math.max(0, Number(qty) || 0);
  if (cleanQty <= 0) return { dailyMap: loadChefBoxDailyMap(), manualIssues: [] };
  const map = loadChefBoxDailyMap();
  const existing = map[dateIso] || {
    isoDate: dateIso,
    ethDate,
    openingBoxesInHand: 0,
    openingConfirmedAt: new Date().toISOString(),
    openingConfirmedBy: staffName,
    receivedToday: []
  };
  const receiptEntry = {
    id: `chef-box-${Date.now()}`,
    qty: cleanQty,
    boxType,
    note: note || 'Received by Chef in Kitchen POS',
    addedBy: staffName,
    timestamp: new Date().toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true }),
    createdAt: new Date().toISOString()
  };
  const nextMap = {
    ...map,
    [dateIso]: {
      ...existing,
      isoDate: dateIso,
      ethDate: ethDate || existing.ethDate || '',
      receivedToday: [...(Array.isArray(existing.receivedToday) ? existing.receivedToday : []), receiptEntry],
      lastUpdatedAt: new Date().toISOString()
    }
  };
  saveChefBoxDailyMap(nextMap);

  // Also record into maraki_box_manual_issues_v1 so overall storage stock deducts cleanly
  let manualIssues = [];
  try {
    manualIssues = JSON.parse(localStorage.getItem('maraki_box_manual_issues_v1') || '[]');
    if (!Array.isArray(manualIssues)) manualIssues = [];
  } catch (e) {
    manualIssues = [];
  }
  const issueEntry = {
    id: `iss-${Date.now()}`,
    itemType: boxType === 'chofan_box' ? 'chofan_box' : 'standard_box',
    qty: cleanQty,
    shift: 'Chef POS',
    note: note || `Chef received ${cleanQty} boxes in Kitchen POS`,
    date: dateIso,
    createdAt: new Date().toISOString()
  };
  const nextIssues = [issueEntry, ...manualIssues];
  try {
    localStorage.setItem('maraki_box_manual_issues_v1', JSON.stringify(nextIssues));
  } catch (e) {}

  return { dailyMap: nextMap, manualIssues: nextIssues };
}
