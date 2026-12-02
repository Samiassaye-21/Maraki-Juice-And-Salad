import React, { useState, useEffect, useMemo } from "react";
import { ArrowRight } from "lucide-react";
import { toEthiopianDateString } from "../utils/ethiopianDate";
import { DEFAULT_RECONCILIATION_DISHES } from "../data/reconciliationDefaults";
import {
  toLocalIsoDate,
  getBusinessIsoDate,
  aggregateChefOrders,
  compareChefVsIncomeSheet,
  computePackagingAudit,
  getOrderIsoDate
} from "../utils/reconciliationHelpers";
import { getOrderBeuMetrics, formatEtb, roundPricePrecision } from "../utils/beuHelpers";
import {
  computeIngredientInventorySummary,
  loadIngredients,
  loadRecipes,
  loadIngredientTxns
} from "../utils/ingredientInventoryEngine";
import Drawer from "./ui/Drawer";

export default function OwnerDashboard({
  orders = [],
  settlements = [],
  foodMenu = [],
  onNavigateSection
}) {
  const todayIso = getBusinessIsoDate(new Date());
  const [syncTick, setSyncTick] = useState(0);

  useEffect(() => {
    const onSynced = () => setSyncTick(t => t + 1);
    window.addEventListener('maraki-supabase-synced', onSynced);
    window.addEventListener('maraki-ingredients-updated', onSynced);
    return () => {
      window.removeEventListener('maraki-supabase-synced', onSynced);
      window.removeEventListener('maraki-ingredients-updated', onSynced);
    };
  }, []);

  // Resolve localStorage collections safely
  const pendingDebts = useMemo(() => {
    try {
      return JSON.parse(localStorage.getItem('maraki_waiter_pending_debts') || '[]');
    } catch (e) {
      return [];
    }
  }, [syncTick]);

  const ownerExpenses = useMemo(() => {
    try {
      return JSON.parse(localStorage.getItem('maraki_actual_expenses') || '[]');
    } catch (e) {
      return [];
    }
  }, [syncTick]);

  const recurringPayables = useMemo(() => {
    try {
      return JSON.parse(localStorage.getItem('maraki_plan_recurring') || '[]');
    } catch (e) {
      return [];
    }
  }, [syncTick]);

  const tasks = useMemo(() => {
    try {
      return JSON.parse(localStorage.getItem('maraki_plan_tasks') || '[]');
    } catch (e) {
      return [];
    }
  }, [syncTick]);

  // Today's Settlements & Chef Orders
  const todaySettlements = useMemo(
    () => settlements.filter(s => s.date === todayIso),
    [settlements, todayIso]
  );

  const todayOrders = useMemo(
    () => orders.filter(o => getOrderIsoDate(o) === todayIso),
    [orders, todayIso]
  );

  // Live Check: Chef Sent vs Income Sheet Mismatches (Today + Recent Saved)
  const activeMismatchAlarms = useMemo(() => {
    const alarms = [];
    // Check saved settlements with mismatch flags
    settlements.slice(0, 20).forEach(s => {
      const chefSum = aggregateChefOrders(orders, s.date, s.shift, DEFAULT_RECONCILIATION_DISHES);
      const cmp = compareChefVsIncomeSheet(chefSum, s.foodAssignments || {}, DEFAULT_RECONCILIATION_DISHES);
      if (s.chefAudit?.hasMismatch || cmp.hasMismatch) {
        alarms.push({
          id: s.id,
          date: s.date,
          shift: s.shift,
          chefTotal: cmp.hasChefOrders ? cmp.chefTotalFood : (s.chefAudit?.chefTotalFood || 0),
          sheetTotal: cmp.hasChefOrders ? cmp.incomeSheetTotal : (s.chefAudit?.incomeSheetTotal || 0),
          diffCount: (cmp.dishDiffs?.length || s.chefAudit?.dishDiffs?.length || 0)
        });
      }
    });
    // Also check if Chef sent orders today for Day or Night that haven't been settled yet
    ['Day', 'Night'].forEach(sh => {
      const hasSaved = todaySettlements.some(s => s.shift === sh);
      if (!hasSaved) {
        const chefSum = aggregateChefOrders(orders, todayIso, sh, DEFAULT_RECONCILIATION_DISHES);
        if (chefSum.totalOrders > 0) {
          alarms.push({
            id: `pending-sheet-${todayIso}-${sh}`,
            date: todayIso,
            shift: sh,
            unsavedOnly: true,
            chefTotal: chefSum.totalFoodItems,
            sheetTotal: 0,
            diffCount: Object.keys(chefSum.dishCounts).length
          });
        }
      }
    });
    return alarms;
  }, [settlements, todaySettlements, orders, todayIso]);

  // Packaging Stock Audit (Standard Takeaway Boxes + Chao Fan Boxes + Cups)
  const stockAudit = useMemo(
    () => computePackagingAudit({ orders, settlements, menuItems: foodMenu }),
    [orders, settlements, foodMenu, syncTick]
  );

  const stockAlerts = [
    { key: 'standardBoxes', label: 'Standard Takeaway Boxes', emoji: '📦', data: stockAudit.standardBoxes },
    { key: 'chofanBoxes', label: 'Chao Fan Takeaway Boxes', emoji: '🥡', data: stockAudit.chofanBoxes },
    { key: 'cups', label: 'Juice Cups', emoji: '🥤', data: stockAudit.cups }
  ].filter(s => s.data && (s.data.status === 'finished' || s.data.status === 'low'));

  // General Ingredient Inventory & Purchase Warnings
  const ingredientSummary = useMemo(
    () =>
      computeIngredientInventorySummary({
        ingredients: loadIngredients(),
        recipes: loadRecipes(),
        orders,
        transactions: loadIngredientTxns(),
        menuItems: foodMenu,
        todayIso
      }),
    [orders, foodMenu, todayIso, syncTick]
  );

  const activeIngredientAlerts = useMemo(() => {
    const hasStarted = ingredientSummary.ingredientStatuses.some(
      i => i.currentStock > 0 || i.initialStock > 0 || i.purchasedQty > 0 || i.usedQty > 0
    );
    if (!hasStarted) return [];
    return ingredientSummary.alerts.slice(0, 4);
  }, [ingredientSummary]);

  // Today's KPI numbers
  const todayDrawerCash = todaySettlements.reduce((s, x) => s + Number(x.physicalCashInDrawer || 0), 0);
  const todayGrossSales = todaySettlements.reduce((s, x) => s + Number(x.totalGrossSales || 0), 0);
  const todayChefSales = roundPricePrecision(todayOrders.reduce((s, o) => s + Number(o.totalAmount || 0), 0));
  const todayBeuFoodOrders = todayOrders.filter(o => o.channel === 'BEU Delivery' || o.isBeuOrder);
  const todayBeuFoodNet = roundPricePrecision(todayBeuFoodOrders.reduce((s, o) => s + getOrderBeuMetrics(o).netTotal, 0));
  const todayBeuFoodDeduction = roundPricePrecision(todayBeuFoodOrders.reduce((s, o) => s + getOrderBeuMetrics(o).deductionAmount, 0));
  const todayCupsSold = todaySettlements.reduce((s, x) => s + Number(x.juiceSold || 0), 0);
  const todayBeuCups = todaySettlements.reduce((s, x) => s + Number(x.beuDeliveryCups || 0), 0);
  const todayBoxesChef = todayOrders.reduce((s, o) => s + (o.orderType === 'Home' ? 0 : Number(o.boxesCount || 0)), 0);
  const todayShiftExp = todaySettlements.reduce((s, x) => s + Number(x.totalDailyExpenses || 0), 0);
  const todayOwnerExp = ownerExpenses.filter(e => e.date === todayIso).reduce((s, e) => s + Number(e.amount || 0), 0);
  const totalUnpaidDebts = pendingDebts.filter(d => d.status === 'pending').reduce((s, d) => s + Number(d.remainingAmount || 0), 0);
  const openTasks = tasks.filter(t => t.status !== 'Done');


  const [selectedOrder, setSelectedOrder] = useState(null);

  const totalTodayExpenses = roundPricePrecision(todayShiftExp + todayOwnerExp);
  const netSalesDisplay = roundPricePrecision(todayGrossSales + todayBeuFoodNet);

  // 7-day monochrome revenue series (Reconciled Shifts + Direct BEU)
  const last7Days = useMemo(() => {
    const out = [];
    const baseDate = new Date(`${todayIso}T12:00:00`);
    for (let i = 6; i >= 0; i--) {
      const d = new Date(baseDate.getTime());
      d.setDate(d.getDate() - i);
      const iso = toLocalIsoDate(d);
      const settledSales = settlements
        .filter(s => s.date === iso)
        .reduce((s, x) => s + Number(x.totalGrossSales || 0), 0);
      const beuSales = orders
        .filter(o => getOrderIsoDate(o) === iso && (o.channel === 'BEU Delivery' || o.isBeuOrder))
        .reduce((s, o) => s + getOrderBeuMetrics(o).netTotal, 0);
      out.push({ iso, label: iso.slice(5), sales: roundPricePrecision(settledSales + beuSales) });
    }
    return out;
  }, [orders, settlements, todayIso]);

  const maxBar = Math.max(1, ...last7Days.map(d => d.sales));

  return (
    <div className="space-y-5 text-zinc-950">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[19px] font-semibold tracking-tight text-zinc-950">Overview</h1>
          <p className="text-xs text-zinc-500 tabular-nums">
            {toEthiopianDateString(todayIso + "T12:00:00")} ({todayIso})
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigateSection("analysis")}
            className="h-8 px-3 rounded-md bg-white border border-zinc-200 hover:border-zinc-300 text-xs font-medium text-zinc-700"
          >
            Reports
          </button>
          <button
            type="button"
            onClick={() => onNavigateSection("menu")}
            className="h-8 px-3 rounded-md bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-medium"
          >
            Edit Menu
          </button>
        </div>
      </div>

      {/* 4-Column Hairline KPI Strip */}
      <div className="bg-white border border-zinc-200 rounded-md grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-zinc-200">
        <div className="p-4">
          <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">Net Sales</div>
          <div className="mt-1 text-2xl font-semibold tracking-tight tabular-nums text-zinc-950">
            {formatEtb(netSalesDisplay)} <span className="text-[11px] font-normal text-zinc-400">ETB</span>
          </div>
          <div className="mt-1 text-[11px] text-zinc-500 tabular-nums">
            Drawer cash {formatEtb(todayDrawerCash)} ETB
          </div>
        </div>

        <div className="p-4">
          <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">Orders</div>
          <div className="mt-1 text-2xl font-semibold tracking-tight tabular-nums text-zinc-950">
            {todayOrders.length}
          </div>
          <div className="mt-1 text-[11px] text-zinc-500 tabular-nums">
            {todayBoxesChef} boxes • {todayCupsSold + todayBeuCups} cups
          </div>
        </div>

        <div className="p-4">
          <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">Expenses</div>
          <div className="mt-1 text-2xl font-semibold tracking-tight tabular-nums text-zinc-950">
            {formatEtb(totalTodayExpenses)} <span className="text-[11px] font-normal text-zinc-400">ETB</span>
          </div>
          <div className="mt-1 text-[11px] text-zinc-500 tabular-nums">
            {todaySettlements.length} shifts closed
          </div>
        </div>

        <div className="p-4">
          <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">Unpaid Adari</div>
          <div className={`mt-1 text-2xl font-semibold tracking-tight tabular-nums ${totalUnpaidDebts > 0 ? "text-[#DC2626]" : "text-zinc-950"}`}>
            {formatEtb(totalUnpaidDebts)} <span className="text-[11px] font-normal text-zinc-400">ETB</span>
          </div>
          <div className="mt-1 text-[11px] text-zinc-500">
            <button type="button" onClick={() => onNavigateSection("credit")} className="hover:underline">
              View credit ledger
            </button>
          </div>
        </div>
      </div>

      {/* Attention Required (1% Semantic Signal Only) */}
      {(activeMismatchAlarms.length > 0 || stockAlerts.length > 0 || activeIngredientAlerts.length > 0) && (
        <div className="bg-white border border-zinc-200 rounded-md divide-y divide-zinc-200">
          {activeMismatchAlarms.map((a) => (
            <div key={a.id} className="px-4 py-2.5 flex items-center justify-between gap-3 bg-[#FEF2F2]">
              <span className="text-xs font-medium text-[#DC2626] tabular-nums">
                {a.unsavedOnly
                  ? `Unclosed ${a.shift} shift (${a.date}): ${a.chefTotal} chef food items pending reconciliation`
                  : `Shift mismatch (${a.date} ${a.shift}): Chef ${a.chefTotal} vs Sheet ${a.sheetTotal}`}
              </span>
              <button
                type="button"
                onClick={() => onNavigateSection("analysis")}
                className="text-xs font-medium text-[#DC2626] hover:underline flex items-center gap-1"
              >
                <span>Inspect</span>
                <ArrowRight className="w-3 h-3" strokeWidth={1.5} />
              </button>
            </div>
          ))}
          {stockAlerts.map((s) => (
            <div key={s.key} className="px-4 py-2.5 flex items-center justify-between gap-3 bg-[#FFFBEB]">
              <span className="text-xs font-medium text-[#B45309] tabular-nums">
                {s.label}: {s.data.totalRemaining} remaining ({s.data.status})
              </span>
              <button
                type="button"
                onClick={() => onNavigateSection("stock")}
                className="text-xs font-medium text-[#B45309] hover:underline"
              >
                Audit Packaging
              </button>
            </div>
          ))}
          {activeIngredientAlerts.map((ing) => (
            <div key={ing.id} className="px-4 py-2.5 flex items-center justify-between gap-3 bg-[#FFFBEB]">
              <span className="text-xs font-medium text-[#B45309] tabular-nums">
                {ing.name}: {ing.currentStock} {ing.recipeUnit} remaining
              </span>
              <button
                type="button"
                onClick={() => onNavigateSection("ingredients")}
                className="text-xs font-medium text-[#B45309] hover:underline"
              >
                Restock
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Monochrome 7-Day Sales Chart */}
      <div className="bg-white border border-zinc-200 rounded-md p-4">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">7-Day Sales (ETB)</h2>
          <span className="text-xs text-zinc-400 tabular-nums">BEU net {formatEtb(todayBeuFoodNet)} ETB today</span>
        </div>
        <div className="h-32 flex items-end gap-2 border-b border-zinc-200 pb-1">
          {last7Days.map((d) => {
            const pct = Math.max(2, Math.round((d.sales / maxBar) * 100));
            return (
              <div key={d.iso} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                <div
                  title={`${d.iso}: ${formatEtb(d.sales)} ETB`}
                  className="w-full max-w-[36px] bg-zinc-950 rounded-t-sm transition-all duration-150"
                  style={{ height: `${pct}%` }}
                />
              </div>
            );
          })}
        </div>
        <div className="flex gap-2 pt-1.5">
          {last7Days.map((d) => (
            <div key={d.iso} className="flex-1 text-center text-[11px] text-zinc-400 tabular-nums">
              {d.label}
            </div>
          ))}
        </div>
      </div>

      {/* Recent Orders Ledger */}
      <div className="bg-white border border-zinc-200 rounded-md overflow-hidden">
        <div className="px-4 py-3 border-b border-zinc-200 flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500">Today&apos;s Orders</h2>
          <button
            type="button"
            onClick={() => onNavigateSection("analysis")}
            className="text-xs font-medium text-zinc-600 hover:text-zinc-950"
          >
            View all
          </button>
        </div>
        <table className="erp-table">
          <thead>
            <tr>
              <th className="text-left">Order</th>
              <th className="text-left">Shift</th>
              <th className="text-left">Waiter</th>
              <th className="text-left">Payment</th>
              <th className="text-right">Total</th>
            </tr>
          </thead>
          <tbody>
            {todayOrders.length === 0 ? (
              <tr>
                <td colSpan={5} className="text-center py-8 text-zinc-500">
                  No orders recorded today.
                </td>
              </tr>
            ) : (
              todayOrders.slice(0, 12).map((o) => (
                <tr key={o.id} onClick={() => setSelectedOrder(o)} className="cursor-pointer">
                  <td className="font-medium tabular-nums">#{String(o.id).slice(-6).toUpperCase()}</td>
                  <td className="text-zinc-600">{o.shift}</td>
                  <td>{o.waiterName || "Counter"}</td>
                  <td className="text-zinc-600">{o.paymentMethod}</td>
                  <td className="text-right font-medium tabular-nums">
                    {formatEtb(o.totalAmount)} <span className="text-[11px] font-normal text-zinc-400">ETB</span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <Drawer
        open={Boolean(selectedOrder)}
        onClose={() => setSelectedOrder(null)}
        title={selectedOrder ? `Order #${String(selectedOrder.id).slice(-6).toUpperCase()}` : ""}
        subtitle={selectedOrder ? `${selectedOrder.ethiopianDate} • ${selectedOrder.shift}` : ""}
      >
        {selectedOrder && (
          <div className="space-y-3">
            <div className="border border-zinc-200 rounded-md divide-y divide-zinc-200">
              {(selectedOrder.items || []).map((it, i) => (
                <div key={i} className="px-3 py-2 flex items-center justify-between text-[13px]">
                  <span>
                    <span className="font-medium tabular-nums mr-2">{it.qty}x</span>
                    {it.name}
                  </span>
                  <span className="tabular-nums font-medium">
                    {formatEtb(Number(it.price || 0) * Number(it.qty || 1))} <span className="text-[11px] text-zinc-400">ETB</span>
                  </span>
                </div>
              ))}
            </div>
            <div className="flex justify-between text-sm font-semibold pt-2 border-t border-zinc-200">
              <span>Total ({selectedOrder.paymentMethod})</span>
              <span className="tabular-nums">{formatEtb(selectedOrder.totalAmount)} ETB</span>
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
}
