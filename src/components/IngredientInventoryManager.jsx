import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Boxes,
  Plus,
  ShoppingCart,
  AlertTriangle,
  SlidersHorizontal,
  BookOpen,
  History,
  Trash2,
  Pencil,
  CheckCircle2,
  X,
  Save,
  ChevronDown,
  ChevronUp,
  Search,
  RotateCcw,
  FileBarChart2,
  Download,
  Settings,
  RefreshCw,
  Clock,
  TrendingUp,
  ShieldCheck
} from 'lucide-react';
import {
  INVENTORY_CATEGORIES,
  PURCHASE_UNITS,
  RECIPE_UNITS,
  ADJUSTMENT_TRANSACTION_TYPES,
  DEFAULT_INGREDIENTS,
  DEFAULT_RECIPES,
  FRUIT_PUNCH_1250CC_PRESETS,
  DEFAULT_INVENTORY_SETTINGS,
  areUnitsCompatible,
  convertRecipeToPurchaseQty,
  loadIngredients,
  saveIngredients,
  loadRecipes,
  saveRecipes,
  loadIngredientTxns,
  loadStockReceipts,
  loadInventorySettings,
  saveInventorySettings,
  hydrateInventoryFromSupabase,
  deleteIngredientPermanently,
  markRecipeMutated,
  recordIngredientPurchase,
  recordIngredientAdjustment,
  computeIngredientInventorySummary,
  roundQty
} from '../utils/ingredientInventoryEngine';
import { toLocalIsoDate } from '../utils/reconciliationHelpers';
import { dbService, isSupabaseConfigured, getLastSupabaseSyncError } from '../lib/supabaseClient';

export default function IngredientInventoryManager({
  foodMenu = [],
  orders = [],
  onStockChanged
}) {
  const [sectionView, setSectionView] = useState(() => {
    const saved = sessionStorage.getItem('maraki_ing_active_tab');
    return saved || 'dashboard';
  }); // 'dashboard' | 'movements' | 'recipes' | 'ingredients' | 'history' | 'reports' | 'settings'
  useEffect(() => {
    sessionStorage.setItem('maraki_ing_active_tab', sectionView);
  }, [sectionView]);
  const [ingredients, setIngredients] = useState(() => loadIngredients());
  const [recipes, setRecipes] = useState(() => loadRecipes());
  const recipesRef = useRef(recipes);
  recipesRef.current = recipes;
  const [transactions, setTransactions] = useState(() => loadIngredientTxns());
  const [receipts, setReceipts] = useState(() => loadStockReceipts());
  const [settings, setSettings] = useState(() => loadInventorySettings());
  const [expandedIngId, setExpandedIngId] = useState(null);
  const [confirmDeleteIngId, setConfirmDeleteIngId] = useState(null);
  const [notice, setNotice] = useState('');
  const [errorBanner, setErrorBanner] = useState('');
  const [isBusy, setIsBusy] = useState(false);
  const [isSyncingInitial, setIsSyncingInitial] = useState(Boolean(isSupabaseConfigured));

  const reloadLocalCache = () => {
    setIngredients(loadIngredients());
    setRecipes(loadRecipes());
    setTransactions(loadIngredientTxns());
    setReceipts(loadStockReceipts());
    setSettings(loadInventorySettings());
  };

  useEffect(() => {
    if (isSupabaseConfigured) {
      setIsSyncingInitial(true);
      hydrateInventoryFromSupabase()
        .then((res) => {
          reloadLocalCache();
          const syncErr = getLastSupabaseSyncError();
          if (!res && syncErr) {
            setErrorBanner(`Supabase sync issue: ${syncErr}`);
          }
        })
        .finally(() => setIsSyncingInitial(false));
    }
    window.addEventListener('maraki-supabase-synced', reloadLocalCache);
    window.addEventListener('maraki-ingredients-updated', reloadLocalCache);
    window.addEventListener('storage', reloadLocalCache);
    return () => {
      window.removeEventListener('maraki-supabase-synced', reloadLocalCache);
      window.removeEventListener('maraki-ingredients-updated', reloadLocalCache);
      window.removeEventListener('storage', reloadLocalCache);
    };
  }, []);

  const showNotice = (msg) => {
    setErrorBanner('');
    setNotice(msg);
    setTimeout(() => setNotice(''), 4000);
  };

  const showError = (msg) => {
    setNotice('');
    setErrorBanner(msg);
    setTimeout(() => setErrorBanner(''), 5000);
  };

  const todayIso = toLocalIsoDate(new Date());

  const summary = useMemo(
    () =>
      computeIngredientInventorySummary({
        ingredients,
        recipes,
        orders,
        transactions,
        receipts,
        menuItems: foodMenu,
        settings,
        todayIso
      }),
    [ingredients, recipes, orders, transactions, receipts, foodMenu, settings, todayIso]
  );

  // Dashboard filters
  const [dashSearch, setDashSearch] = useState('');
  const [dashCatFilter, setDashCatFilter] = useState('all');

  // --- PURCHASE / STOCK RECEIVING STATE ---
  const [purIngId, setPurIngId] = useState(() => ingredients[0]?.id || '');
  const [purQty, setPurQty] = useState('');
  const [purUnit, setPurUnit] = useState(() => ingredients[0]?.purchaseUnit || 'kg');
  const [purUnitPrice, setPurUnitPrice] = useState('');
  const [purCost, setPurCost] = useState('');
  const [purSupplier, setPurSupplier] = useState('');
  const [purInvoiceRef, setPurInvoiceRef] = useState('');
  const [purDate, setPurDate] = useState(todayIso);
  const [purExpDate, setPurExpDate] = useState('');
  const [purStaff, setPurStaff] = useState('Owner / Admin');
  const [purNote, setPurNote] = useState('');
  const [purLogFinance, setPurLogFinance] = useState(true);

  // --- WASTE / ADJUSTMENT / RETURN STATE ---
  const [adjType, setAdjType] = useState('WASTAGE');
  const [adjIngId, setAdjIngId] = useState(() => ingredients[0]?.id || '');
  const [adjQty, setAdjQty] = useState('');
  const [adjDate, setAdjDate] = useState(todayIso);
  const [adjStaff, setAdjStaff] = useState('Staff / Admin');
  const [adjNote, setAdjNote] = useState('');

  useEffect(() => {
    if (ingredients.length > 0) {
      if (!ingredients.some(i => i.id === purIngId)) {
        setPurIngId(ingredients[0].id);
        setPurUnit(ingredients[0].purchaseUnit);
      }
      if (!ingredients.some(i => i.id === adjIngId)) {
        setAdjIngId(ingredients[0].id);
      }
      if (!ingredients.some(i => i.id === newBomIngId)) {
        setNewBomIngId(ingredients[0].id);
        setNewBomUnit(ingredients[0].recipeUnit || ingredients[0].purchaseUnit);
      }
    }
  }, [ingredients]);

  // --- INGREDIENT CRUD MODAL STATE ---
  const [ingModal, setIngModal] = useState(null);
  const [ingCatalogFilter, setIngCatalogFilter] = useState('all');
  const [ingCatalogSearch, setIngCatalogSearch] = useState('');

  // --- RECIPE / BOM EDITOR STATE ---
  const [selectedProductId, setSelectedProductId] = useState(() => foodMenu[0]?.id || recipes[0]?.productId || '');
  const [recipeSearch, setRecipeSearch] = useState('');
  const [recipeFilterMode, setRecipeFilterMode] = useState('all'); // 'all' | 'configured' | 'unconfigured'
  const [newBomIngId, setNewBomIngId] = useState(() => ingredients[0]?.id || '');
  const [newBomUnit, setNewBomUnit] = useState(() => ingredients[0]?.recipeUnit || 'g');
  const [newBomQty, setNewBomQty] = useState('');
  const [newBomWaste, setNewBomWaste] = useState('0');
  const [newBomMandatory, setNewBomMandatory] = useState(true);
  const [newBomNote, setNewBomNote] = useState('');
  const [avgYieldInput, setAvgYieldInput] = useState('');
  const [simOrderQty, setSimOrderQty] = useState(1);

  useEffect(() => {
    const ing = ingredients.find(i => i.id === newBomIngId);
    if (ing) {
      setNewBomUnit(ing.recipeUnit || ing.purchaseUnit);
    }
  }, [newBomIngId]);

  // --- HISTORY FILTERS ---
  const [histTypeFilter, setHistTypeFilter] = useState('all');
  const [histIngFilter, setHistIngFilter] = useState('all');
  const [histDateFrom, setHistDateFrom] = useState('');
  const [histDateTo, setHistDateTo] = useState('');
  const [histSearch, setHistSearch] = useState('');

  // --- REPORTS STATE ---
  const [reportTab, setReportTab] = useState('valuation'); // 'valuation' | 'consumption' | 'purchases' | 'wastage' | 'alerts' | 'menu_usage'
  const [repDateFrom, setRepDateFrom] = useState(todayIso);
  const [repDateTo, setRepDateTo] = useState(todayIso);
  const [repCategory, setRepCategory] = useState('all');

  const handleManualSync = async () => {
    if (!isSupabaseConfigured) {
      showError('Supabase is not configured in .env; running local mode.');
      return;
    }
    setIsBusy(true);
    try {
      const res = await hydrateInventoryFromSupabase();
      reloadLocalCache();
      if (onStockChanged) onStockChanged();
      const syncErr = getLastSupabaseSyncError();
      if (!res || syncErr) {
        showError(syncErr || 'Supabase request failed (check browser network / ad-blocker / internet connection).');
      } else {
        showNotice(`Synced ${res.ingredients?.length ?? 0} ingredients & ${res.recipes?.length ?? 0} recipes directly from Supabase`);
      }
    } finally {
      setIsBusy(false);
    }
  };

  // --- PURCHASE SUBMISSION ---
  const handleRecordPurchase = async (e) => {
    e.preventDefault();
    const ing = ingredients.find(i => i.id === purIngId);
    const qty = Number(purQty);
    if (!ing || !qty || qty <= 0) return;

    const unitPriceNum = Number(purUnitPrice) || 0;
    const totalCostNum = Number(purCost) > 0 ? Number(purCost) : roundQty(qty * unitPriceNum, 2);

    setIsBusy(true);
    try {
      const res = await recordIngredientPurchase({
        ingredientId: ing.id,
        quantity: qty,
        unit: purUnit || ing.purchaseUnit,
        purchasePrice: unitPriceNum,
        totalCost: totalCostNum,
        supplier: purSupplier.trim() || ing.supplier || 'Direct Supplier',
        purchaseDate: purDate || todayIso,
        expirationDate: purExpDate || null,
        invoiceRef: purInvoiceRef.trim(),
        notes: purNote.trim(),
        receivedBy: purStaff.trim() || 'Admin'
      });

      if (!res || res.ok === false) {
        showError(res?.error || 'Could not record stock receipt');
        return;
      }

      if (purLogFinance && totalCostNum > 0) {
        try {
          const existingExp = JSON.parse(localStorage.getItem('maraki_actual_expenses') || '[]');
          const finEntry = {
            id: `exp-ing-${Date.now()}`,
            title: `Stock Purchase: ${ing.englishName || ing.name} (${qty} ${purUnit || ing.purchaseUnit})`,
            category: 'Ingredients',
            amount: totalCostNum,
            date: purDate || todayIso,
            paymentMethod: 'Cash',
            linkedPlan: 'Ingredient Inventory'
          };
          const updatedExp = [finEntry, ...existingExp];
          localStorage.setItem('maraki_actual_expenses', JSON.stringify(updatedExp));
          dbService.saveAppState('maraki_actual_expenses', updatedExp);
          dbService.saveExpense({ ...finEntry, type: 'bulk_raw_material' });
        } catch (err) {}
      }

      reloadLocalCache();
      if (onStockChanged) onStockChanged();
      setPurQty('');
      setPurUnitPrice('');
      setPurCost('');
      setPurInvoiceRef('');
      setPurExpDate('');
      setPurNote('');
      showNotice(`Received +${qty} ${purUnit || ing.purchaseUnit} of ${ing.englishName || ing.name} (Stock now: ${res.stock_after ?? res.stockAfter} ${ing.purchaseUnit})`);
    } finally {
      setIsBusy(false);
    }
  };

  // --- ADJUSTMENT / WASTAGE SUBMISSION ---
  const handleRecordAdjustment = async (e) => {
    e.preventDefault();
    const ing = ingredients.find(i => i.id === adjIngId);
    const qty = Number(adjQty);
    if (!ing || !qty || qty <= 0) return;
    const meta = ADJUSTMENT_TRANSACTION_TYPES.find(t => t.id === adjType) || ADJUSTMENT_TRANSACTION_TYPES[0];
    const effectiveNote = adjNote.trim() || `${meta.label} (System logged)`;

    setIsBusy(true);
    try {
      const res = await recordIngredientAdjustment({
        ingredientId: ing.id,
        type: adjType,
        qty,
        date: adjDate || todayIso,
        staffName: adjStaff.trim() || 'Admin',
        note: effectiveNote
      });

      if (!res || res.ok === false) {
        showError(res?.error || 'Could not record adjustment');
        return;
      }

      reloadLocalCache();
      if (onStockChanged) onStockChanged();
      setAdjQty('');
      setAdjNote('');
      showNotice(`Logged movement for ${ing.englishName || ing.name} (Stock now: ${res.stock_after ?? res.stockAfter} ${ing.purchaseUnit})`);
    } finally {
      setIsBusy(false);
    }
  };

  // --- INGREDIENT CRUD ---
  const openNewIngredientModal = () => {
    setIngModal({
      isNew: true,
      id: `ing-${Date.now()}`,
      sku: `ING-${String(ingredients.length + 1).padStart(3, '0')}`,
      name: '',
      englishName: '',
      emoji: '🥗',
      category: 'Fruits',
      purchaseUnit: 'kg',
      recipeUnit: 'g',
      recipeUnitsPerPurchaseUnit: 1000,
      yieldCupsPerUnit: '',
      initialStock: 0,
      currentStock: 0,
      minStockLevel: 5,
      reorderLevel: 2.5,
      maxStockLevel: '',
      targetStockLevel: 20,
      averageCost: 0,
      supplier: '',
      storageLocation: '',
      expirationDate: '',
      status: 'ACTIVE',
      description: '',
      conversionNote: ''
    });
  };

  const handleSaveIngredientModal = async (e) => {
    e.preventDefault();
    if (!ingModal) return;
    const english = (ingModal.englishName || ingModal.name || '').trim();
    if (!english) return;

    const skuTrim = (ingModal.sku || '').trim();
    if (
      skuTrim &&
      ingredients.some(i => i.id !== ingModal.id && (i.sku || '').toLowerCase() === skuTrim.toLowerCase())
    ) {
      showError(`Duplicate SKU "${skuTrim}" already exists.`);
      return;
    }

    if (!areUnitsCompatible(ingModal.purchaseUnit, ingModal.recipeUnit, ingModal.recipeUnitsPerPurchaseUnit)) {
      showError(`Incompatible units (${ingModal.purchaseUnit} vs ${ingModal.recipeUnit}) without a conversion ratio.`);
      return;
    }

    const ratio = Math.max(0.0001, Number(ingModal.recipeUnitsPerPurchaseUnit) || 1);
    const yieldVal = ingModal.yieldCupsPerUnit ? Number(ingModal.yieldCupsPerUnit) : null;
    const initNum = Math.max(0, Number(ingModal.initialStock) || 0);

    const cleanObj = {
      id: ingModal.id,
      sku: skuTrim,
      name: (ingModal.name || english).trim(),
      englishName: english,
      emoji: ingModal.emoji || '📦',
      category: ingModal.category || 'Other supplies',
      purchaseUnit: ingModal.purchaseUnit || 'kg',
      recipeUnit: ingModal.recipeUnit || 'g',
      recipeUnitsPerPurchaseUnit: ratio,
      yieldCupsPerUnit: yieldVal,
      initialStock: initNum,
      currentStock: ingModal.isNew
        ? initNum
        : Number(ingModal.currentStock ?? initNum),
      minStockLevel: Math.max(0, Number(ingModal.minStockLevel) || 0),
      reorderLevel: Math.max(0, Number(ingModal.reorderLevel) || 0),
      maxStockLevel: ingModal.maxStockLevel !== '' && ingModal.maxStockLevel !== null ? Number(ingModal.maxStockLevel) : null,
      targetStockLevel: Math.max(0, Number(ingModal.targetStockLevel) || 0),
      averageCost: Math.max(0, Number(ingModal.averageCost) || 0),
      supplier: (ingModal.supplier || '').trim(),
      storageLocation: (ingModal.storageLocation || '').trim(),
      expirationDate: ingModal.expirationDate || '',
      status: ingModal.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
      description: (ingModal.description || '').trim(),
      conversionNote:
        ingModal.conversionNote?.trim() ||
        (yieldVal
          ? `Avg ${yieldVal} servings per 1 ${ingModal.purchaseUnit} • 1 ${ingModal.purchaseUnit} = ${ratio} ${ingModal.recipeUnit}`
          : `1 ${ingModal.purchaseUnit} = ${ratio} ${ingModal.recipeUnit}`)
    };

    const exists = ingredients.some(i => i.id === cleanObj.id);
    const nextList = exists
      ? ingredients.map(i => (i.id === cleanObj.id ? cleanObj : i))
      : [...ingredients, cleanObj];

    setIsBusy(true);
    try {
      if (isSupabaseConfigured) {
        const res = await dbService.saveIngredientRemote(cleanObj);
        if (res?.error) {
          showError(res.error.message || 'Supabase error saving ingredient');
          return;
        }
      }
      setIngredients(saveIngredients(nextList, { syncRemote: false }));
      dbService.saveAppState('maraki_ingredients_v1', nextList);
      if (onStockChanged) onStockChanged();
      setIngModal(null);
      showNotice(`Saved ingredient "${cleanObj.englishName}" to Supabase`);
    } finally {
      setIsBusy(false);
    }
  };

  const handleDeleteIngredient = async (ing) => {
    setIsBusy(true);
    setConfirmDeleteIngId(null);
    try {
      const { ingredients: nextIngs, recipes: nextRecs } = await deleteIngredientPermanently(ing, ingredients, recipes);
      setIngredients(nextIngs);
      setRecipes(nextRecs);
      if (onStockChanged) onStockChanged();
      showNotice(`Permanently removed "${ing.englishName || ing.name}" from Supabase & linked recipes`);
    } finally {
      setIsBusy(false);
    }
  };

  const handleToggleIngredientStatus = async (ing) => {
    const nextStatus = ing.status === 'INACTIVE' ? 'ACTIVE' : 'INACTIVE';
    const cleanUpdated = { ...ing, status: nextStatus, updatedAt: new Date().toISOString() };
    const nextList = ingredients.map(i => (i.id === ing.id ? cleanUpdated : i));
    setIsBusy(true);
    try {
      if (isSupabaseConfigured) {
        await dbService.saveIngredientRemote(cleanUpdated);
        await dbService.saveAppStateImmediate('maraki_ingredients_v1', nextList);
      }
      setIngredients(saveIngredients(nextList, { syncRemote: false }));
      if (onStockChanged) onStockChanged();
      showNotice(`${cleanUpdated.englishName || cleanUpdated.name} marked ${nextStatus}`);
    } finally {
      setIsBusy(false);
    }
  };

  // --- RECIPE / BOM HELPERS ---
  const activeMenuProduct = useMemo(
    () => foodMenu.find(m => m.id === selectedProductId) || null,
    [foodMenu, selectedProductId]
  );

  const activeRecipe = useMemo(() => {
    const found = recipes.find(r => r.productId === selectedProductId);
    if (found) return found;
    return {
      productId: selectedProductId,
      productName: activeMenuProduct?.englishName || activeMenuProduct?.name || selectedProductId,
      yieldUnit: activeMenuProduct?.containerType === 'cup' ? 'cup' : 'order',
      notes: '',
      isActive: true,
      ingredients: []
    };
  }, [recipes, selectedProductId, activeMenuProduct]);

  const upsertProductRecipe = async (nextRecipe) => {
    const cleanRecipe = {
      ...nextRecipe,
      productName: activeMenuProduct?.englishName || activeMenuProduct?.name || nextRecipe.productName || nextRecipe.productId
    };
    markRecipeMutated(cleanRecipe);
    const curList = recipesRef.current || [];
    const exists = curList.some(r => r.productId === cleanRecipe.productId);
    const nextList = exists
      ? curList.map(r => (r.productId === cleanRecipe.productId ? cleanRecipe : r))
      : [...curList, cleanRecipe];
    recipesRef.current = nextList;
    setRecipes(saveRecipes(nextList, { syncRemote: false }));
    if (isSupabaseConfigured) {
      await dbService.saveProductRecipeRemote(cleanRecipe);
      await dbService.saveAppStateImmediate('maraki_recipes_v1', nextList);
    }
    if (onStockChanged) onStockChanged();
  };

  const handleApplyAverageYieldToForm = (avgPerUnit) => {
    setAvgYieldInput(avgPerUnit);
    const ing = ingredients.find(i => i.id === newBomIngId);
    const num = Number(avgPerUnit);
    if (!ing || !num || num <= 0) return;
    const targetUnit = newBomUnit || ing.recipeUnit;
    // Compute how much 1 serving consumes in targetUnit based on avg servings per 1 purchaseUnit
    const totalRecipeInTarget =
      targetUnit === 'g' && ing.purchaseUnit === 'kg'
        ? 1000
        : targetUnit === 'ml' && (ing.purchaseUnit === 'L' || ing.purchaseUnit === 'liter')
          ? 1000
          : targetUnit === ing.purchaseUnit
            ? 1
            : Number(ing.recipeUnitsPerPurchaseUnit || 1);
    setNewBomQty(String(roundQty(totalRecipeInTarget / num, 2)));
  };

  const handleAddIngredientToBom = async (e) => {
    e.preventDefault();
    if (!selectedProductId || !newBomIngId) return;
    const ing = ingredients.find(i => i.id === newBomIngId);
    const qty = Number(newBomQty);
    if (!ing || !qty || qty <= 0) return;

    const chosenUnit = newBomUnit || ing.recipeUnit;
    if (!areUnitsCompatible(ing.purchaseUnit, chosenUnit, ing.recipeUnitsPerPurchaseUnit)) {
      showError(`Unit "${chosenUnit}" is incompatible with ingredient "${ing.englishName}" (${ing.purchaseUnit}).`);
      return;
    }

    const wastagePct = Math.max(0, Math.min(100, Number(newBomWaste) || 0));
    const newLine = {
      id: `ri-${selectedProductId}-${newBomIngId}`,
      ingredientId: newBomIngId,
      qtyPerUnit: qty,
      unit: chosenUnit,
      wastagePct,
      isMandatory: newBomMandatory,
      notes: newBomNote.trim()
    };

    const existingLines = activeRecipe.ingredients || [];
    const hasLine = existingLines.some(l => l.ingredientId === newBomIngId);
    const updatedLines = hasLine
      ? existingLines.map(l => (l.ingredientId === newBomIngId ? newLine : l))
      : [...existingLines, newLine];

    await upsertProductRecipe({ ...activeRecipe, ingredients: updatedLines });
    setNewBomQty('');
    setNewBomWaste('0');
    setNewBomNote('');
    setAvgYieldInput('');
    showNotice(`Saved recipe line (${ing.englishName}) for ${activeRecipe.productName}`);
  };

  const handleUpdateBomLine = async (ingredientId, patch) => {
    await upsertProductRecipe({
      ...activeRecipe,
      ingredients: (activeRecipe.ingredients || []).map(l =>
        l.ingredientId === ingredientId ? { ...l, ...patch } : l
      )
    });
  };

  const handleRemoveBomLine = async (ingredientId) => {
    await upsertProductRecipe({
      ...activeRecipe,
      ingredients: (activeRecipe.ingredients || []).filter(l => l.ingredientId !== ingredientId)
    });
    showNotice(`Removed ingredient from ${activeRecipe.productName}`);
  };

  const handleRestoreDefaults = async () => {
    if (!window.confirm('Restore starter ingredients & recipes (Avocado, Papaya, Rice, Salad — NO Pasta by default)? Existing stock transactions remain untouched.')) return;
    setIsBusy(true);
    try {
      const existingById = new Map(ingredients.map(i => [i.id, i]));
      const mergedIngs = DEFAULT_INGREDIENTS.map(def => {
        const prev = existingById.get(def.id);
        return prev ? { ...def, currentStock: prev.currentStock, averageCost: prev.averageCost } : def;
      });
      // Keep any custom user-added non-pasta ingredients
      ingredients.forEach(i => {
        if (!mergedIngs.some(m => m.id === i.id) && i.id !== 'ing-pasta') mergedIngs.push(i);
      });
      await dbService.syncIngredientsRemote(mergedIngs);
      await dbService.syncRecipesRemote(DEFAULT_RECIPES);
      setIngredients(saveIngredients(mergedIngs, { syncRemote: false }));
      setRecipes(saveRecipes(DEFAULT_RECIPES, { syncRemote: false }));
      if (onStockChanged) onStockChanged();
      showNotice('Restored starter ingredients & recipes cleanly to Supabase (no Pasta added)');
    } finally {
      setIsBusy(false);
    }
  };

  // --- SETTINGS SAVE ---
  const handleSaveSettings = async (patch) => {
    const next = { ...settings, ...patch, updatedBy: 'Owner / Admin' };
    setSettings(saveInventorySettings(next));
    if (onStockChanged) onStockChanged();
    showNotice('Saved Inventory Policy settings to Supabase');
  };

  // --- FILTERED DATASETS ---
  const filteredDashboardIngs = useMemo(() => {
    const q = dashSearch.toLowerCase().trim();
    return summary.ingredientStatuses.filter(i => {
      if (dashCatFilter !== 'all' && i.category !== dashCatFilter) return false;
      if (!q) return true;
      return (
        i.displayName.toLowerCase().includes(q) ||
        (i.name || '').toLowerCase().includes(q) ||
        (i.sku || '').toLowerCase().includes(q) ||
        (i.supplier || '').toLowerCase().includes(q)
      );
    });
  }, [summary.ingredientStatuses, dashSearch, dashCatFilter]);

  const filteredMenuProducts = useMemo(() => {
    const q = recipeSearch.toLowerCase().trim();
    return foodMenu.filter(m => {
      const rec = recipes.find(r => r.productId === m.id);
      const count = rec?.ingredients?.length || 0;
      if (recipeFilterMode === 'configured' && count === 0) return false;
      if (recipeFilterMode === 'unconfigured' && count > 0) return false;
      if (!q) return true;
      return (
        (m.name || '').toLowerCase().includes(q) ||
        (m.englishName || '').toLowerCase().includes(q) ||
        (m.category || '').toLowerCase().includes(q)
      );
    });
  }, [foodMenu, recipes, recipeSearch, recipeFilterMode]);

  const filteredHistory = useMemo(() => {
    return transactions.filter(t => {
      const tType = String(t.type || '').toUpperCase();
      // Stock-only audit history: exclude order-based consumption/reversal entries
      if (['ORDER_CONSUMPTION', 'ORDER_SALE', 'REVERSAL', 'ORDER_REVERSAL'].includes(tType)) return false;
      if (histTypeFilter !== 'all') {
        if (histTypeFilter === 'waste_group') {
          if (!['WASTAGE', 'WASTE', 'SPOILAGE', 'DAMAGE', 'DAMAGED', 'EXPIRATION', 'INCORRECT_PREP'].includes(tType)) return false;
        } else if (histTypeFilter === 'adj_group') {
          if (!['RETURN', 'RETURN_STOCK', 'MANUAL_ADJUSTMENT', 'ADJUSTMENT_ADD', 'ADJUSTMENT_SUB'].includes(tType)) return false;
        } else if (tType !== histTypeFilter) {
          return false;
        }
      }
      if (histIngFilter !== 'all' && t.ingredientId !== histIngFilter) return false;
      const d = t.date || toLocalIsoDate(t.createdAt);
      if (histDateFrom && d < histDateFrom) return false;
      if (histDateTo && d > histDateTo) return false;
      if (histSearch.trim()) {
        const q = histSearch.toLowerCase().trim();
        return (
          (t.ingredientName || '').toLowerCase().includes(q) ||
          (t.note || '').toLowerCase().includes(q) ||
          (t.supplier || '').toLowerCase().includes(q) ||
          (t.reason || '').toLowerCase().includes(q) ||
          (t.orderId || '').toLowerCase().includes(q) ||
          (t.referenceCode || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [transactions, histTypeFilter, histIngFilter, histDateFrom, histDateTo, histSearch]);

  const filteredCatalogIngs = useMemo(() => {
    const q = ingCatalogSearch.toLowerCase().trim();
    return summary.ingredientStatuses.filter(i => {
      if (ingCatalogFilter === 'ACTIVE' && i.status === 'inactive') return false;
      if (ingCatalogFilter === 'INACTIVE' && i.status !== 'inactive') return false;
      if (!q) return true;
      return (
        i.displayName.toLowerCase().includes(q) ||
        (i.sku || '').toLowerCase().includes(q) ||
        (i.category || '').toLowerCase().includes(q)
      );
    });
  }, [summary.ingredientStatuses, ingCatalogFilter, ingCatalogSearch]);

  // --- REPORT DATA + CSV EXPORT ---
  const reportTxnsInRange = useMemo(() => {
    return transactions.filter(t => {
      const d = t.date || toLocalIsoDate(t.createdAt);
      if (repDateFrom && d < repDateFrom) return false;
      if (repDateTo && d > repDateTo) return false;
      if (repCategory !== 'all') {
        const ing = summary.statusByIngId.get(t.ingredientId);
        if (!ing || ing.category !== repCategory) return false;
      }
      return true;
    });
  }, [transactions, repDateFrom, repDateTo, repCategory, summary.statusByIngId]);

  const downloadCsv = (filename, headers, rows) => {
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv = [headers.map(esc).join(','), ...rows.map(r => r.map(esc).join(','))].join('\n');
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportCurrentReport = () => {
    if (reportTab === 'valuation') {
      downloadCsv(
        `maraki-stock-valuation-${todayIso}.csv`,
        ['SKU', 'Ingredient', 'Category', 'Current Stock', 'Unit', 'Avg Cost (ETB)', 'Total Value (ETB)', 'Min Level', 'Reorder Level', 'Expiration', 'Status'],
        summary.ingredientStatuses.map(i => [
          i.sku, i.displayName, i.category, i.remainingStock, i.purchaseUnit,
          i.averageCost, i.stockValue, i.minStockLevel, i.reorderLevel, i.expirationDate || '-', i.status
        ])
      );
    } else if (reportTab === 'consumption') {
      downloadCsv(
        `maraki-consumption-${repDateFrom}-to-${repDateTo}.csv`,
        ['Date', 'Ingredient', 'Order ID', 'Qty Deducted', 'Unit', 'Cost (ETB)', 'Stock Before', 'Stock After', 'Staff'],
        reportTxnsInRange
          .filter(t => ['ORDER_CONSUMPTION', 'ORDER_SALE', 'REVERSAL'].includes(String(t.type).toUpperCase()))
          .map(t => [t.date, t.ingredientName, t.orderId || '-', t.signedQty, t.unit, t.cost, t.stockBefore ?? '', t.stockAfter ?? '', t.staffName])
      );
    } else if (reportTab === 'purchases') {
      downloadCsv(
        `maraki-purchases-${repDateFrom}-to-${repDateTo}.csv`,
        ['Date', 'Invoice/Ref', 'Ingredient', 'Qty', 'Unit', 'Total Cost (ETB)', 'Supplier', 'Expiration', 'Received By'],
        receipts
          .filter(r => (!repDateFrom || r.purchaseDate >= repDateFrom) && (!repDateTo || r.purchaseDate <= repDateTo))
          .map(r => [r.purchaseDate, r.invoiceRef || r.id, r.ingredientName, r.quantity, r.unit, r.totalCost, r.supplier, r.expirationDate || '-', r.receivedBy])
      );
    } else if (reportTab === 'wastage') {
      downloadCsv(
        `maraki-wastage-adjustments-${repDateFrom}-to-${repDateTo}.csv`,
        ['Date', 'Type', 'Ingredient', 'Qty', 'Unit', 'Est. Cost (ETB)', 'Stock Before', 'Stock After', 'User', 'Reason / Note'],
        reportTxnsInRange
          .filter(t => ['WASTAGE', 'WASTE', 'SPOILAGE', 'DAMAGE', 'DAMAGED', 'EXPIRATION', 'MANUAL_ADJUSTMENT', 'RETURN'].includes(String(t.type).toUpperCase()))
          .map(t => [t.date, t.type, t.ingredientName, t.signedQty, t.unit, t.cost, t.stockBefore ?? '', t.stockAfter ?? '', t.staffName, `${t.reason} ${t.note || ''}`.trim()])
      );
    } else if (reportTab === 'alerts') {
      downloadCsv(
        `maraki-low-stock-expiring-${todayIso}.csv`,
        ['SKU', 'Ingredient', 'Current Stock', 'Unit', 'Min Level', 'Reorder Level', 'Suggested Buy', 'Expiration', 'Expiry Status', 'Alert'],
        summary.alerts.map(i => [
          i.sku, i.displayName, i.remainingStock, i.purchaseUnit, i.minStockLevel,
          i.reorderLevel, i.suggestedPurchaseQty, i.expirationDate || '-', i.expiryStatus, i.alertMessage
        ])
      );
    } else if (reportTab === 'menu_usage') {
      downloadCsv(
        `maraki-menu-recipes-cost-${todayIso}.csv`,
        ['Menu Item', 'Yield Unit', 'Estimated Capacity', 'Limiting Ingredient', 'Recipe Lines'],
        summary.productCapacities.map(pc => [
          pc.productName,
          pc.yieldUnit,
          pc.estimatedCapacity,
          pc.limitingIngredient?.ingredientName || '-',
          pc.ingredientsBreakdown.map(b => `${b.ingredientName}: ${b.qtyPerUnit} ${b.unit}`).join('; ')
        ])
      );
    }
    showNotice('Exported report to CSV');
  };

  const statusBadge = (ing) => {
    if (ing.status === 'inactive') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-slate-200 text-slate-600">
          INACTIVE
        </span>
      );
    }
    if (ing.status === 'out_of_stock') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-rose-600 text-white">
          🔴 Out of Stock
        </span>
      );
    }
    if (ing.status === 'purchase_required') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-rose-100 text-rose-800 border border-rose-200">
          🔴 Reorder Now
        </span>
      );
    }
    if (ing.status === 'running_low') {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-900 border border-amber-300">
          🟡 Low Stock
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-800 border border-emerald-200">
        🟢 In Stock
      </span>
    );
  };

  // Simulated consumption & cost for selected recipe
  const activeRecipeSim = useMemo(() => {
    const qty = Math.max(1, Number(simOrderQty) || 1);
    let totalCost = 0;
    const rows = (activeRecipe.ingredients || []).map(line => {
      const ing = summary.statusByIngId.get(line.ingredientId) || ingredients.find(i => i.id === line.ingredientId);
      if (!ing) return null;
      const lineUnit = line.unit || ing.recipeUnit;
      const purchaseUsed = convertRecipeToPurchaseQty(Number(line.qtyPerUnit || 0) * qty, lineUnit, ing, line.wastagePct || 0);
      const estCost = roundQty(purchaseUsed * Number(ing.averageCost || 0), 2);
      totalCost += estCost;
      const current = Number(ing.currentStock ?? 0);
      return {
        ingredientId: ing.id,
        name: ing.englishName || ing.name,
        emoji: ing.emoji || '📦',
        purchaseUsed,
        purchaseUnit: ing.purchaseUnit,
        estCost,
        enough: current >= purchaseUsed,
        remainingAfter: roundQty(current - purchaseUsed, 3)
      };
    }).filter(Boolean);
    return { qty, totalCost: roundQty(totalCost, 2), rows };
  }, [activeRecipe, simOrderQty, summary.statusByIngId, ingredients]);

  return (
    <div className="space-y-5 text-slate-800 antialiased font-sans">
      {/* HEADER + SUB-NAVIGATION INSIDE SINGLE PAGE */}
      <div className="bg-white p-5 rounded-3xl border border-slate-200/80 shadow-sm flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
              <Boxes className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight">
                  Purchase & Stock Control
                </h1>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${isSupabaseConfigured ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-amber-50 text-amber-800 border-amber-200'}`}>
                  {isSupabaseConfigured ? '● Supabase Live Sync' : '● Local Fallback'}
                </span>
              </div>
              <p className="text-xs text-slate-500 font-bold mt-0.5">
                Admin-Managed Stock Receiving, Wastage & Adjustments, and Stock Audit History
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={isBusy}
            onClick={handleManualSync}
            className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-black flex items-center gap-1.5 border border-slate-200 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isBusy ? 'animate-spin' : ''}`} />
            <span>Sync Supabase</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1.5 rounded-2xl border border-slate-200">
          {[
            { id: 'dashboard', label: 'Stock Overview', icon: Boxes, badge: summary.totals.alertsCount || null },
            { id: 'movements', label: 'Receive & Adjust Stock', icon: ShoppingCart },
            { id: 'ingredients', label: 'Stock Items', icon: SlidersHorizontal, badge: ingredients.length },
            { id: 'history', label: 'Stock Audit History', icon: History, badge: filteredHistory.length }
          ].map(tab => {
            const Icon = tab.icon;
            const active = sectionView === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSectionView(tab.id)}
                className={`px-3 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 ${
                  active
                    ? 'bg-emerald-600 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-white hover:text-slate-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
                {tab.badge !== undefined && tab.badge !== null && (
                  <span
                    className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${
                      active ? 'bg-white/25 text-white' : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {tab.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {notice && (
        <div className="bg-emerald-900 text-white px-4 py-3 rounded-2xl text-xs font-black flex items-center gap-2 shadow-md">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {errorBanner && (
        <div className="bg-rose-900 text-white px-4 py-3 rounded-2xl text-xs font-black flex items-center gap-2 shadow-md">
          <AlertTriangle className="w-4 h-4 text-rose-300 shrink-0" />
          <span>{errorBanner}</span>
        </div>
      )}

      {/* ============================================================== */}
      {/* VIEW 1: EXECUTIVE INVENTORY DASHBOARD                          */}
      {/* ============================================================== */}
      {sectionView === 'dashboard' && (
        <div className="space-y-5">
          {/* 8 KPI CARDS */}
          <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-8 gap-3">
            <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs">
              <span className="text-[10px] font-black uppercase text-slate-400 block">Ingredients</span>
              <p className="text-xl font-black text-slate-900 mt-1 tabular-nums">{summary.totals.activeIngredients}</p>
              <span className="text-[10px] font-bold text-slate-400">{summary.totals.totalIngredients} total</span>
            </div>
            <div className="bg-emerald-50 p-3.5 rounded-2xl border border-emerald-200 shadow-xs">
              <span className="text-[10px] font-black uppercase text-emerald-800 block">Stock Value</span>
              <p className="text-xl font-black text-emerald-900 mt-1 tabular-nums">{summary.totals.totalStockValue.toLocaleString()}</p>
              <span className="text-[10px] font-bold text-emerald-700">ETB valuation</span>
            </div>
            <div className="bg-amber-50 p-3.5 rounded-2xl border border-amber-200 shadow-xs">
              <span className="text-[10px] font-black uppercase text-amber-800 block">Low Stock</span>
              <p className="text-xl font-black text-amber-900 mt-1 tabular-nums">{summary.totals.lowStockCount}</p>
              <span className="text-[10px] font-bold text-amber-700">buy soon</span>
            </div>
            <div className="bg-rose-50 p-3.5 rounded-2xl border border-rose-200 shadow-xs">
              <span className="text-[10px] font-black uppercase text-rose-700 block">Out / Reorder</span>
              <p className="text-xl font-black text-rose-900 mt-1 tabular-nums">{summary.totals.purchaseRequiredCount}</p>
              <span className="text-[10px] font-bold text-rose-700">{summary.totals.outOfStockCount} empty</span>
            </div>
            <div className="bg-orange-50 p-3.5 rounded-2xl border border-orange-200 shadow-xs">
              <span className="text-[10px] font-black uppercase text-orange-800 block">Expiring</span>
              <p className="text-xl font-black text-orange-900 mt-1 tabular-nums">{summary.totals.expiringCount}</p>
              <span className="text-[10px] font-bold text-orange-700">≤ {settings.expiringSoonDays} days</span>
            </div>
            <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs">
              <span className="text-[10px] font-black uppercase text-slate-400 block">Used Today</span>
              <p className="text-xl font-black text-emerald-700 mt-1 tabular-nums">{summary.totals.todayConsumptionItems}</p>
              <span className="text-[10px] font-bold text-slate-400">ingredients</span>
            </div>
            <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs">
              <span className="text-[10px] font-black uppercase text-slate-400 block">Today Purchases</span>
              <p className="text-xl font-black text-slate-900 mt-1 tabular-nums">{summary.totals.todayPurchasesCount}</p>
              <span className="text-[10px] font-bold text-emerald-700">{summary.totals.todayPurchaseSpend.toLocaleString()} ETB</span>
            </div>
            <div className="bg-white p-3.5 rounded-2xl border border-slate-200 shadow-xs">
              <span className="text-[10px] font-black uppercase text-slate-400 block">Today Wastage</span>
              <p className="text-xl font-black text-rose-600 mt-1 tabular-nums">{summary.totals.todayWasteItems}</p>
              <span className="text-[10px] font-bold text-rose-600">{summary.totals.todayWasteCost.toLocaleString()} ETB</span>
            </div>
          </div>

          {/* ALERTS BANNER */}
          {summary.alerts.length > 0 && (
            <div className="bg-white rounded-3xl border-2 border-rose-300 p-5 space-y-3 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-black text-rose-950 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-600" />
                  <span>Live Stock & Expiration Warnings ({summary.alerts.length})</span>
                </h2>
                <button
                  type="button"
                  onClick={() => setSectionView('movements')}
                  className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-black"
                >
                  Open Receiving & Purchases →
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {summary.alerts.map(item => (
                  <div
                    key={item.id}
                    className={`p-3 rounded-2xl border flex items-center justify-between gap-2 text-xs ${
                      item.status === 'out_of_stock' || item.status === 'purchase_required' || item.expiryStatus === 'expired'
                        ? 'bg-rose-50 border-rose-300 text-rose-950'
                        : 'bg-amber-50 border-amber-300 text-amber-950'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="font-black">{item.alertMessage}</p>
                      {item.suggestedPurchaseQty > 0 && (
                        <span className="text-[10px] font-bold opacity-80">
                          Suggested restock: +{item.suggestedPurchaseQty} {item.purchaseUnit}
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setPurIngId(item.id);
                        setPurUnit(item.purchaseUnit);
                        if (item.suggestedPurchaseQty > 0) setPurQty(String(item.suggestedPurchaseQty));
                        setSectionView('movements');
                      }}
                      className="px-2.5 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-black whitespace-nowrap shrink-0"
                    >
                      + Receive
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TRENDS & MOST CONSUMED */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 bg-white p-5 rounded-3xl border border-slate-200 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-emerald-600" />
                  <span>7-Day Consumption & Purchase Activity</span>
                </h2>
                <span className="text-[11px] font-bold text-slate-400">Daily ledger movement</span>
              </div>
              <div className="grid grid-cols-7 gap-2 items-end h-32 pt-2">
                {(() => {
                  const maxVal = Math.max(1, ...summary.dailyTrend.map(d => Math.max(d.consumedQty, d.purchasedCost > 0 ? 1 : 0)));
                  return summary.dailyTrend.map(day => {
                    const pct = Math.min(100, Math.round((day.consumedQty / maxVal) * 100));
                    return (
                      <div key={day.date} className="flex flex-col items-center gap-1 h-full justify-end">
                        <span className="text-[10px] font-black text-slate-600 tabular-nums">{day.consumedQty || 0}</span>
                        <div className="w-full bg-slate-100 rounded-xl h-20 flex items-end overflow-hidden border border-slate-200/70">
                          <div
                            className="w-full bg-emerald-500 rounded-t-lg transition-all"
                            style={{ height: `${Math.max(day.consumedQty > 0 ? 14 : 4, pct)}%` }}
                            title={`${day.date}: ${day.consumedQty} units used, ${day.purchasedCost} ETB purchased`}
                          />
                        </div>
                        <span className="text-[10px] font-bold text-slate-400">{day.date.slice(5)}</span>
                      </div>
                    );
                  });
                })()}
              </div>
            </div>

            <div className="lg:col-span-5 bg-white p-5 rounded-3xl border border-slate-200 shadow-xs space-y-3">
              <h2 className="text-sm font-black text-slate-900">Most Consumed Ingredients</h2>
              {summary.mostConsumed.length === 0 ? (
                <p className="text-xs text-slate-400 font-bold py-8 text-center">
                  Consumption rankings appear automatically once orders deduct stock.
                </p>
              ) : (
                <div className="space-y-2">
                  {summary.mostConsumed.map((ing, idx) => (
                    <div key={ing.id} className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 border border-slate-200/80 text-xs">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-5 h-5 rounded-full bg-emerald-100 text-emerald-800 font-black text-[10px] flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        <span className="truncate font-black text-slate-800">{ing.emoji} {ing.displayName}</span>
                      </div>
                      <span className="font-black text-emerald-700 tabular-nums shrink-0">
                        {ing.usedQty} {ing.purchaseUnit}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* LIVE INGREDIENT INVENTORY TABLE */}
          <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-xs space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm sm:text-base font-black text-slate-900">
                  Live Ingredient Stock & Estimated Servings
                </h2>
                <p className="text-[11px] text-slate-500 font-bold">
                  Click any row for full batch breakdown, average yields, supplier, storage & capacity across all linked menus
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={dashSearch}
                  onChange={(e) => setDashSearch(e.target.value)}
                  placeholder="Search stock item..."
                  className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold"
                />
                <select
                  value={dashCatFilter}
                  onChange={(e) => setDashCatFilter(e.target.value)}
                  className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold"
                >
                  <option value="all">All Categories</option>
                  {INVENTORY_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
                <button
                  type="button"
                  onClick={() => setSectionView('movements')}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Receive / Adjust</span>
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 text-slate-500 font-black border-b border-slate-200">
                    <th className="py-3 px-3">Stock Item</th>
                    <th className="py-3 px-3 text-right">Stock</th>
                    <th className="py-3 px-3 text-right">Avg Cost / Value</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredDashboardIngs.map(ing => {
                    const isExpanded = expandedIngId === ing.id;
                    return (
                      <React.Fragment key={ing.id}>
                        <tr
                          onClick={() => setExpandedIngId(isExpanded ? null : ing.id)}
                          className="cursor-pointer hover:bg-slate-50/90 transition-colors"
                        >
                          <td className="py-3 px-3 font-black text-slate-900">
                            <div className="flex items-center gap-2">
                              <span className="text-lg">{ing.emoji || '📦'}</span>
                              <div>
                                <span className="block">{ing.displayName}</span>
                                <span className="text-[10px] text-slate-400 font-bold">
                                  {ing.category}{ing.expirationDate ? ` • Exp: ${ing.expirationDate}` : ''}
                                </span>
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-3 text-right font-black text-slate-900 tabular-nums">
                            {ing.currentStock} <span className="text-slate-500 font-bold">{ing.purchaseUnit}</span>
                          </td>
                          <td className="py-3 px-3 text-right font-bold text-slate-700 tabular-nums">
                            <span className="block">{ing.stockValue.toLocaleString()} ETB</span>
                            <span className="text-[10px] text-slate-400">@{ing.averageCost.toLocaleString()} / {ing.purchaseUnit}</span>
                          </td>
                          <td className="py-3 px-3">{statusBadge(ing)}</td>
                          <td className="py-3 px-3 text-right" onClick={(e) => e.stopPropagation()}>
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setPurIngId(ing.id);
                                  setPurUnit(ing.purchaseUnit);
                                  if (ing.suggestedPurchaseQty > 0) setPurQty(String(ing.suggestedPurchaseQty));
                                  setSectionView('movements');
                                }}
                                className="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-[11px] font-black"
                              >
                                + Buy
                              </button>
                              <button
                                type="button"
                                onClick={() => setExpandedIngId(isExpanded ? null : ing.id)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                              >
                                {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                              </button>
                            </div>
                          </td>
                        </tr>
                        {isExpanded && (
                          <tr className="bg-slate-50/70">
                            <td colSpan={5} className="p-4 space-y-2.5">
                              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-[11px]">
                                <div className="bg-white p-2.5 rounded-xl border border-slate-200">
                                  <span className="text-slate-400 font-bold block">Total Purchased</span>
                                  <strong className="font-black text-emerald-700">+{ing.purchasedQty} {ing.purchaseUnit}</strong>
                                </div>
                                <div className="bg-white p-2.5 rounded-xl border border-slate-200">
                                  <span className="text-slate-400 font-bold block">Consumed (All Orders)</span>
                                  <strong className="font-black text-slate-900">−{ing.usedQty} {ing.purchaseUnit}</strong>
                                </div>
                                <div className="bg-white p-2.5 rounded-xl border border-slate-200">
                                  <span className="text-slate-400 font-bold block">Wasted / Damaged / Exp</span>
                                  <strong className="font-black text-rose-600">−{ing.wastedQty} {ing.purchaseUnit}</strong>
                                </div>
                                <div className="bg-white p-2.5 rounded-xl border border-slate-200">
                                  <span className="text-slate-400 font-bold block">Adjustments / Returns</span>
                                  <strong className="font-black text-slate-900">{ing.adjustmentQty >= 0 ? `+${ing.adjustmentQty}` : ing.adjustmentQty} {ing.purchaseUnit}</strong>
                                </div>
                                <div className="bg-white p-2.5 rounded-xl border border-slate-200">
                                  <span className="text-slate-400 font-bold block">Supplier & Storage</span>
                                  <strong className="font-black text-slate-800">{ing.supplier || '—'} • {ing.storageLocation || '—'}</strong>
                                </div>
                                <div className="bg-white p-2.5 rounded-xl border border-emerald-200">
                                  <span className="text-emerald-700 font-bold block">Min / Reorder / Yield</span>
                                  <strong className="font-black text-slate-900">
                                    {ing.minStockLevel} / {ing.reorderLevel} {ing.purchaseUnit}
                                  </strong>
                                </div>
                              </div>
                              {ing.capacityPerProduct.length > 0 && (
                                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                                  <span className="font-black text-slate-600 mr-1">Shared Menu Capacity:</span>
                                  {ing.capacityPerProduct.map(cp => (
                                    <span key={cp.productId} className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 font-bold text-slate-700">
                                      {cp.productName}: <strong>{cp.estimatedServings} {cp.yieldUnit}s</strong> ({cp.qtyPerUnit} {cp.unit})
                                    </span>
                                  ))}
                                </div>
                              )}
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

        </div>
      )}

      {/* ============================================================== */}
      {/* VIEW 2: STOCK RECEIVING (PURCHASES) & WASTAGE / ADJUSTMENTS    */}
      {/* ============================================================== */}
      {sectionView === 'movements' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* STOCK RECEIVING */}
            <form onSubmit={handleRecordPurchase} className="bg-white p-5 rounded-3xl border border-emerald-200 shadow-xs space-y-4">
              <div className="border-b border-slate-100 pb-3">
                <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
                  <ShoppingCart className="w-4 h-4 text-emerald-600" />
                  <span>Receive Stock / Record Purchase (+ Increase Stock)</span>
                </h2>
                <p className="text-[11px] text-slate-400 font-bold">
                  Automatically increases stock, updates weighted average cost, and logs batch receipt to Supabase
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-black text-slate-700 block mb-1">Ingredient *</label>
                  {ingredients.length === 0 ? (
                    <div className="flex flex-wrap items-center justify-between gap-2 bg-amber-50 border border-amber-300 rounded-xl px-3 py-2 text-xs font-bold text-amber-950">
                      <span>
                        {isSyncingInitial
                          ? 'Syncing ingredients from Supabase...'
                          : isSupabaseConfigured
                            ? 'No ingredients in Supabase catalog yet.'
                            : 'Supabase env keys missing on this host (using local mode).'}
                      </span>
                      {!isSyncingInitial && (
                        <button
                          type="button"
                          onClick={handleRestoreDefaults}
                          className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-black"
                        >
                          Load Starters
                        </button>
                      )}
                    </div>
                  ) : (
                    <select
                      value={purIngId || ingredients[0]?.id || ''}
                      onChange={(e) => {
                        const nextId = e.target.value;
                        setPurIngId(nextId);
                        const matched = ingredients.find(i => i.id === nextId);
                        if (matched) setPurUnit(matched.purchaseUnit);
                      }}
                      className="w-full bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-black"
                    >
                      {ingredients.map(i => (
                        <option key={i.id} value={i.id} className="bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">
                          {i.emoji || '📦'} {i.englishName || i.name} ({i.purchaseUnit}) — Stock: {Number(i.currentStock ?? 0)}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
                <div>
                  <label className="text-[11px] font-black text-slate-700 block mb-1">Quantity & Unit *</label>
                  <div className="flex items-center gap-1.5 w-full">
                    <input
                      type="number"
                      step="any"
                      min="0.001"
                      required
                      value={purQty}
                      onChange={(e) => {
                        const qVal = e.target.value;
                        setPurQty(qVal);
                        const qNum = Number(qVal);
                        if (qNum > 0 && Number(purUnitPrice) > 0) {
                          setPurCost(String(roundQty(qNum * Number(purUnitPrice), 2)));
                        } else if (qNum > 0 && Number(purCost) > 0) {
                          setPurUnitPrice(String(roundQty(Number(purCost) / qNum, 2)));
                        }
                      }}
                      placeholder="e.g. 100"
                      className="min-w-0 flex-1 bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-2 text-xs font-black"
                    />
                    <select
                      value={purUnit}
                      onChange={(e) => setPurUnit(e.target.value)}
                      className="shrink-0 w-20 sm:w-24 bg-slate-50 border border-slate-200 rounded-xl px-2 py-2 text-xs font-black"
                    >
                      {PURCHASE_UNITS.map(u => <option key={u} value={u}>{u}</option>)}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-black text-slate-700 block mb-1">
                    Unit Price (ETB per 1 {purUnit})
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={purUnitPrice}
                    onChange={(e) => {
                      const upVal = e.target.value;
                      setPurUnitPrice(upVal);
                      if (Number(purQty) > 0 && upVal !== '') {
                        setPurCost(String(roundQty(Number(purQty) * (Number(upVal) || 0), 2)));
                      }
                    }}
                    placeholder="Price for 1 unit (e.g. 80)"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-black"
                  />
                  <span className="text-[10px] text-slate-400 font-bold">Cost of 1 {purUnit} (auto-calculates Total)</span>
                </div>
                <div>
                  <label className="text-[11px] font-black text-slate-700 block mb-1">
                    Total Paid / Total Cost (ETB)
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={purCost}
                    onChange={(e) => {
                      const tcVal = e.target.value;
                      setPurCost(tcVal);
                      if (Number(purQty) > 0 && tcVal !== '') {
                        setPurUnitPrice(String(roundQty((Number(tcVal) || 0) / Number(purQty), 2)));
                      }
                    }}
                    placeholder="Full receipt amount (e.g. 8000)"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-black"
                  />
                  <span className="text-[10px] text-slate-400 font-bold">Full batch bill (auto-calculates Unit Price)</span>
                </div>

                <div>
                  <label className="text-[11px] font-black text-slate-700 block mb-1">Supplier (optional)</label>
                  <input
                    type="text"
                    value={purSupplier}
                    onChange={(e) => setPurSupplier(e.target.value)}
                    placeholder="Optional (e.g. Atkilt Tera / Merkato)"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-black text-slate-700 block mb-1">Invoice / Ref # (optional)</label>
                  <input
                    type="text"
                    value={purInvoiceRef}
                    onChange={(e) => setPurInvoiceRef(e.target.value)}
                    placeholder="Optional (auto-ref if no invoice)"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-black text-slate-700 block mb-1">Purchase Date</label>
                  <input
                    type="date"
                    value={purDate}
                    onChange={(e) => setPurDate(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-black text-slate-700 block mb-1">Expiration Date (optional)</label>
                  <input
                    type="date"
                    value={purExpDate}
                    onChange={(e) => setPurExpDate(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-black text-slate-700 block mb-1">Received By</label>
                  <input
                    type="text"
                    value={purStaff}
                    onChange={(e) => setPurStaff(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-black text-slate-700 block mb-1">Notes</label>
                  <input
                    type="text"
                    value={purNote}
                    onChange={(e) => setPurNote(e.target.value)}
                    placeholder="Batch quality or storage notes..."
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={purLogFinance}
                  onChange={(e) => setPurLogFinance(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-600"
                />
                <span>Also log this purchase cost inside Finance Expenses Ledger</span>
              </label>

              <button
                type="submit"
                disabled={isBusy}
                className="w-full py-2.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center justify-center gap-1.5 shadow-sm disabled:opacity-50"
              >
                <Plus className="w-4 h-4" />
                <span>Save Stock Receipt & Increase Inventory</span>
              </button>
            </form>

            {/* ADJUSTMENTS & WASTAGE */}
            <form onSubmit={handleRecordAdjustment} className="bg-white p-5 rounded-3xl border border-slate-200 shadow-xs space-y-4">
              <div className="border-b border-slate-100 pb-3 space-y-1.5">
                <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
                  <SlidersHorizontal className="w-4 h-4 text-rose-600" />
                  <span>Wastage, Spoilage, Damage & Adjustments (Optional)</span>
                </h2>
                <p className="text-[11px] text-emerald-700 font-bold bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-1.5">
                  Log extra spoilage, damage, expiration, or manual stock counts to keep physical stock accurate.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-black text-slate-700 block mb-1">Adjustment Type *</label>
                  <select
                    value={adjType}
                    onChange={(e) => setAdjType(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-black"
                  >
                    {ADJUSTMENT_TRANSACTION_TYPES.map(t => (
                      <option key={t.id} value={t.id}>{t.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-[11px] font-black text-slate-700 block mb-1">Ingredient *</label>
                  <select
                    value={adjIngId}
                    onChange={(e) => setAdjIngId(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-black"
                  >
                    {ingredients.map(i => (
                      <option key={i.id} value={i.id}>
                        {i.emoji} {i.englishName || i.name} ({i.purchaseUnit})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[11px] font-black text-slate-700 block mb-1">
                    Quantity ({ingredients.find(i => i.id === adjIngId)?.purchaseUnit || 'unit'}) *
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0.001"
                    required
                    value={adjQty}
                    onChange={(e) => setAdjQty(e.target.value)}
                    placeholder="e.g. 2"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-black"
                  />
                  {(() => {
                    const selIng = ingredients.find(i => i.id === adjIngId);
                    const cur = Number(selIng?.currentStock ?? 0);
                    if (!selIng || cur <= 0) return null;
                    return (
                      <div className="flex flex-wrap items-center gap-1 mt-1.5">
                        <span className="text-[10px] font-bold text-slate-500">Auto avg:</span>
                        {[2, 3, 5].map(pct => (
                          <button
                            key={pct}
                            type="button"
                            onClick={() => {
                              setAdjQty(String(roundQty(cur * (pct / 100), 3)));
                              if (!adjNote.trim()) setAdjNote(`System ${pct}% average spoilage/shrinkage`);
                            }}
                            className="px-1.5 py-0.5 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-black border border-slate-200"
                          >
                            {pct}% ({roundQty(cur * (pct / 100), 2)} {selIng.purchaseUnit})
                          </button>
                        ))}
                      </div>
                    );
                  })()}
                </div>
                <div>
                  <label className="text-[11px] font-black text-slate-700 block mb-1">Date</label>
                  <input
                    type="date"
                    value={adjDate}
                    onChange={(e) => setAdjDate(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-black text-slate-700 block mb-1">Performed By *</label>
                  <input
                    type="text"
                    required
                    value={adjStaff}
                    onChange={(e) => setAdjStaff(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-black text-slate-700 block mb-1">Reason / Note (optional)</label>
                  <input
                    type="text"
                    value={adjNote}
                    onChange={(e) => setAdjNote(e.target.value)}
                    placeholder="Optional (auto-fills system reason if blank)"
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={isBusy}
                className="w-full py-2.5 rounded-2xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-black flex items-center justify-center gap-1.5 shadow-sm disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                <span>Record Audited Adjustment</span>
              </button>
            </form>
          </div>

          {/* RECENT STOCK RECEIPTS */}
          <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-xs space-y-3">
            <h2 className="text-sm font-black text-slate-900">Recent Purchase Receipts ({receipts.length})</h2>
            {receipts.length === 0 ? (
              <p className="text-xs text-slate-400 font-bold py-4 text-center">No purchase receipts logged yet.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="bg-slate-50 text-slate-500 font-black border-b border-slate-200">
                      <th className="py-2 px-3">Date</th>
                      <th className="py-2 px-3">Invoice</th>
                      <th className="py-2 px-3">Ingredient</th>
                      <th className="py-2 px-3 text-right">Qty</th>
                      <th className="py-2 px-3 text-right">Total Cost</th>
                      <th className="py-2 px-3">Supplier</th>
                      <th className="py-2 px-3">Expiration</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {receipts.slice(0, 15).map(r => (
                      <tr key={r.id}>
                        <td className="py-2 px-3 font-bold text-slate-500">{r.purchaseDate}</td>
                        <td className="py-2 px-3 font-mono text-[11px] text-slate-600">{r.invoiceRef || r.id}</td>
                        <td className="py-2 px-3 font-black text-slate-900">{r.ingredientName}</td>
                        <td className="py-2 px-3 text-right font-black text-emerald-700">+{r.quantity} {r.unit}</td>
                        <td className="py-2 px-3 text-right font-black">{Number(r.totalCost || 0).toLocaleString()} ETB</td>
                        <td className="py-2 px-3 font-bold text-slate-600">{r.supplier || '—'}</td>
                        <td className="py-2 px-3 font-bold text-slate-500">{r.expirationDate || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}


      {/* ============================================================== */}
      {/* VIEW 4: INGREDIENTS CATALOG, SKUs & AVERAGE YIELDS             */}
      {/* ============================================================== */}
      {sectionView === 'ingredients' && (
        <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm sm:text-base font-black text-slate-900">
                Stock Items Catalog
              </h2>
              <p className="text-[11px] text-slate-500 font-bold">
                Add, edit, or remove stock items, units, storage locations, expiration dates, suppliers & alert thresholds
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={ingCatalogSearch}
                onChange={(e) => setIngCatalogSearch(e.target.value)}
                placeholder="Search stock item..."
                className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-bold"
              />
              <select
                value={ingCatalogFilter}
                onChange={(e) => setIngCatalogFilter(e.target.value)}
                className="bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs font-bold"
              >
                <option value="all">All Status</option>
                <option value="ACTIVE">ACTIVE</option>
                <option value="INACTIVE">INACTIVE</option>
              </select>
              <button
                type="button"
                onClick={handleRestoreDefaults}
                className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-black flex items-center gap-1 border border-slate-200"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Restore Starters</span>
              </button>
              <button
                type="button"
                onClick={openNewIngredientModal}
                className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add New Stock Item</span>
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-slate-50 text-slate-500 font-black border-b border-slate-200">
                  <th className="py-2.5 px-3">Stock Item</th>
                  <th className="py-2.5 px-3">Category & Location</th>
                  <th className="py-2.5 px-3">Unit</th>
                  <th className="py-2.5 px-3 text-right">Current Stock</th>
                  <th className="py-2.5 px-3 text-right">Min / Reorder</th>
                  <th className="py-2.5 px-3">Expiry / Status</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredCatalogIngs.map(ing => (
                  <tr key={ing.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-3 font-black text-slate-900">
                      <span className="mr-1.5">{ing.emoji || '📦'}</span>
                      {ing.displayName}
                    </td>
                    <td className="py-2.5 px-3 font-bold text-slate-700">
                      <span className="block">{ing.category}</span>
                      <span className="text-[10px] text-slate-400">{ing.storageLocation || 'No location'}</span>
                    </td>
                    <td className="py-2.5 px-3 font-bold text-slate-700">
                      {ing.purchaseUnit}
                    </td>
                    <td className="py-2.5 px-3 text-right font-black tabular-nums">
                      {ing.currentStock} {ing.purchaseUnit}
                      <span className="block text-[10px] text-slate-400">@{ing.averageCost} ETB</span>
                    </td>
                    <td className="py-2.5 px-3 text-right font-bold">
                      <span className="text-amber-700">{ing.minStockLevel}</span> / <span className="text-rose-700">{ing.reorderLevel}</span> {ing.purchaseUnit}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {statusBadge(ing)}
                        <button
                          type="button"
                          onClick={() => handleToggleIngredientStatus(ing)}
                          title="Pause (INACTIVE) or resume (ACTIVE) stock deduction without deleting"
                          className="px-2 py-0.5 rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10px] font-black border border-slate-200"
                        >
                          {ing.status === 'INACTIVE' ? 'Activate' : 'Pause'}
                        </button>
                      </div>
                      {ing.expirationDate && (
                        <span className="block text-[10px] font-bold text-slate-500 mt-0.5">Exp: {ing.expirationDate}</span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      {confirmDeleteIngId === ing.id ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleDeleteIngredient(ing)}
                            className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-black disabled:opacity-50"
                          >
                            Confirm Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteIngId(null)}
                            className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-black"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setIngModal({ ...ing, isNew: false })}
                            className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-black inline-flex items-center gap-1"
                          >
                            <Pencil className="w-3 h-3" />
                            <span>Edit</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteIngId(ing.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                            title="Permanently delete ingredient (stop tracking in stock)"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* VIEW 5: IMMUTABLE INVENTORY AUDIT HISTORY                      */}
      {/* ============================================================== */}
      {sectionView === 'history' && (
        <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm sm:text-base font-black text-slate-900">
                Stock Audit Ledger ({filteredHistory.length})
              </h2>
              <p className="text-[11px] text-slate-500 font-bold">
                Full before/after stock traceability for every Purchase, Wastage, Damage & Adjustment
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={histTypeFilter}
                onChange={(e) => setHistTypeFilter(e.target.value)}
                className="bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs font-bold"
              >
                <option value="all">All Stock Movements</option>
                <option value="PURCHASE">Purchases / Stock In</option>
                <option value="waste_group">Wastage / Damage / Expired</option>
                <option value="adj_group">Adjustments & Returns</option>
              </select>
              <select
                value={histIngFilter}
                onChange={(e) => setHistIngFilter(e.target.value)}
                className="bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs font-bold"
              >
                <option value="all">All Ingredients</option>
                {ingredients.map(i => (
                  <option key={i.id} value={i.id}>{i.englishName || i.name}</option>
                ))}
              </select>
              <input
                type="date"
                value={histDateFrom}
                onChange={(e) => setHistDateFrom(e.target.value)}
                className="bg-slate-50 border border-slate-200 rounded-xl px-2 py-1.5 text-xs font-bold"
              />
              <input
                type="date"
                value={histDateTo}
                onChange={(e) => setHistDateTo(e.target.value)}
                className="bg-slate-50 border border-slate-200 rounded-xl px-2 py-1.5 text-xs font-bold"
              />
              <input
                type="text"
                value={histSearch}
                onChange={(e) => setHistSearch(e.target.value)}
                placeholder="Search order/ref/note..."
                className="bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-xs font-bold"
              />
            </div>
          </div>

          {filteredHistory.length === 0 ? (
            <p className="text-xs text-slate-400 font-bold py-6 text-center">No matching audit movements yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="bg-slate-50 text-slate-500 font-black border-b border-slate-200">
                    <th className="py-2.5 px-3">Date / Ref</th>
                    <th className="py-2.5 px-3">Ingredient</th>
                    <th className="py-2.5 px-3">Movement</th>
                    <th className="py-2.5 px-3 text-right">Qty</th>
                    <th className="py-2.5 px-3 text-right">Before → After</th>
                    <th className="py-2.5 px-3">User / Supplier</th>
                    <th className="py-2.5 px-3">Reason / Note</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredHistory.map(tx => {
                    const isPositive = Number(tx.signedQty) > 0;
                    const tUp = String(tx.type || '').toUpperCase();
                    return (
                      <tr key={tx.id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <span className="font-bold text-slate-700 block">{tx.date}</span>
                          <span className="text-[10px] font-mono text-slate-400">{tx.referenceCode || tx.orderId || tx.id}</span>
                        </td>
                        <td className="py-2.5 px-3 font-black text-slate-900">{tx.ingredientName}</td>
                        <td className="py-2.5 px-3">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                            ['PURCHASE', 'REVERSAL', 'RETURN', 'ORDER_REVERSAL', 'RETURN_STOCK'].includes(tUp)
                              ? 'bg-emerald-100 text-emerald-800'
                              : ['ORDER_CONSUMPTION', 'ORDER_SALE'].includes(tUp)
                                ? 'bg-slate-100 text-slate-700'
                                : 'bg-rose-100 text-rose-800'
                          }`}>
                            {tx.reason || tx.type}
                          </span>
                        </td>
                        <td className={`py-2.5 px-3 text-right font-black tabular-nums ${isPositive ? 'text-emerald-700' : 'text-rose-700'}`}>
                          {isPositive ? `+${tx.qty}` : Number(tx.signedQty) === 0 ? '0' : `−${tx.qty}`} {tx.unit}
                          {Number(tx.cost) > 0 && <span className="block text-[10px] text-slate-500">{Number(tx.cost).toLocaleString()} ETB</span>}
                        </td>
                        <td className="py-2.5 px-3 text-right font-bold text-slate-600 tabular-nums">
                          {tx.stockBefore !== null && tx.stockBefore !== undefined
                            ? `${tx.stockBefore} → ${tx.stockAfter} ${tx.unit}`
                            : '—'}
                        </td>
                        <td className="py-2.5 px-3 font-bold text-slate-600">
                          {tx.supplier ? `${tx.supplier} • ` : ''}{tx.staffName}
                        </td>
                        <td className="py-2.5 px-3 text-slate-500 max-w-xs truncate">{tx.note || tx.orderId || '—'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}


      {/* ============================================================== */}
      {/* ADD / EDIT INGREDIENT MODAL                                    */}
      {/* ============================================================== */}
      {ingModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setIngModal(null)}
        >
          <form
            onSubmit={handleSaveIngredientModal}
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-3xl p-6 max-w-2xl w-full shadow-2xl border border-emerald-200 space-y-4 my-8"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm sm:text-base font-black text-slate-900">
                {ingModal.isNew ? '➕ Add New Stock Item' : `✏️ Edit Stock Item: ${ingModal.englishName}`}
              </h3>
              <button type="button" onClick={() => setIngModal(null)} className="text-slate-400 hover:text-slate-700">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-black text-slate-700 block mb-1">English Name *</label>
                <input
                  type="text"
                  required
                  value={ingModal.englishName}
                  onChange={(e) => setIngModal(p => ({ ...p, englishName: e.target.value }))}
                  placeholder="e.g. Avocado, Papaya, Milk"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-black"
                />
              </div>
              <div>
                <label className="text-[11px] font-black text-slate-700 block mb-1">Display / Amharic Name</label>
                <input
                  type="text"
                  value={ingModal.name}
                  onChange={(e) => setIngModal(p => ({ ...p, name: e.target.value }))}
                  placeholder="e.g. አቮካዶ (Avocado)"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold"
                />
              </div>

              <div>
                <label className="text-[11px] font-black text-slate-700 block mb-1">Category & Emoji</label>
                <div className="flex gap-2">
                  <select
                    value={ingModal.category}
                    onChange={(e) => setIngModal(p => ({ ...p, category: e.target.value }))}
                    className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold"
                  >
                    {INVENTORY_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                  <input
                    type="text"
                    value={ingModal.emoji}
                    onChange={(e) => setIngModal(p => ({ ...p, emoji: e.target.value }))}
                    className="w-12 bg-slate-50 border border-slate-200 rounded-xl px-2 py-2 text-center text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-black text-slate-700 block mb-1">Purchase Unit (Stock Unit)</label>
                <select
                  value={ingModal.purchaseUnit}
                  onChange={(e) => setIngModal(p => ({ ...p, purchaseUnit: e.target.value }))}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-black"
                >
                  {PURCHASE_UNITS.map(u => <option key={u} value={u}>{u}</option>)}
                </select>
              </div>

              <div>
                <label className="text-[11px] font-black text-slate-700 block mb-1">
                  {ingModal.isNew ? `Initial Stock (${ingModal.purchaseUnit})` : `Current Stock (${ingModal.purchaseUnit})`}
                </label>
                <input
                  type="number"
                  step="any"
                  value={ingModal.isNew ? ingModal.initialStock : (ingModal.currentStock ?? ingModal.initialStock)}
                  onChange={(e) =>
                    setIngModal(p =>
                      p.isNew
                        ? { ...p, initialStock: e.target.value, currentStock: e.target.value }
                        : { ...p, currentStock: e.target.value }
                    )
                  }
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-black"
                />
              </div>
              <div>
                <label className="text-[11px] font-black text-slate-700 block mb-1">Average Cost / {ingModal.purchaseUnit} (ETB)</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={ingModal.averageCost ?? 0}
                  onChange={(e) => setIngModal(p => ({ ...p, averageCost: e.target.value }))}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-black"
                />
              </div>

              <div>
                <label className="text-[11px] font-black text-amber-800 block mb-1">🟡 Min Alert Level ({ingModal.purchaseUnit})</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={ingModal.minStockLevel}
                  onChange={(e) => setIngModal(p => ({ ...p, minStockLevel: e.target.value }))}
                  className="w-full bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 text-xs font-black"
                />
              </div>
              <div>
                <label className="text-[11px] font-black text-rose-800 block mb-1">🔴 Reorder Level ({ingModal.purchaseUnit})</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={ingModal.reorderLevel}
                  onChange={(e) => setIngModal(p => ({ ...p, reorderLevel: e.target.value }))}
                  className="w-full bg-rose-50 border border-rose-200 rounded-xl px-3 py-2 text-xs font-black"
                />
              </div>

              <div>
                <label className="text-[11px] font-black text-slate-700 block mb-1">Default Supplier</label>
                <input
                  type="text"
                  value={ingModal.supplier || ''}
                  onChange={(e) => setIngModal(p => ({ ...p, supplier: e.target.value }))}
                  placeholder="Optional"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold"
                />
              </div>
              <div>
                <label className="text-[11px] font-black text-slate-700 block mb-1">Storage Location</label>
                <input
                  type="text"
                  value={ingModal.storageLocation || ''}
                  onChange={(e) => setIngModal(p => ({ ...p, storageLocation: e.target.value }))}
                  placeholder="e.g. Cooler / Dry Store"
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold"
                />
              </div>

              <div>
                <label className="text-[11px] font-black text-slate-700 block mb-1">Expiration Date (optional)</label>
                <input
                  type="date"
                  value={ingModal.expirationDate || ''}
                  onChange={(e) => setIngModal(p => ({ ...p, expirationDate: e.target.value }))}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-bold"
                />
              </div>
              <div>
                <label className="text-[11px] font-black text-slate-700 block mb-1">Status</label>
                <select
                  value={ingModal.status || 'ACTIVE'}
                  onChange={(e) => setIngModal(p => ({ ...p, status: e.target.value }))}
                  className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs font-black"
                >
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="INACTIVE">INACTIVE</option>
                </select>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button type="button" onClick={() => setIngModal(null)} className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-black">
                Cancel
              </button>
              <button
                type="submit"
                disabled={isBusy}
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black flex items-center gap-1.5 disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Save to Supabase</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
