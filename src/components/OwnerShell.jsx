import React from 'react';
import BusinessManagement from './BusinessManagement';
import OwnerIncomeAnalysisReport from './OwnerIncomeAnalysisReport';
import OwnerDashboard from './OwnerDashboard';
import BoxInventoryAudit from './BoxInventoryAudit';
import OwnerMenuPriceManager from './OwnerMenuPriceManager';
import IngredientInventoryManager from './IngredientInventoryManager';
import { computePackagingAudit } from '../utils/reconciliationHelpers';
import {
  computeIngredientInventorySummary,
  loadIngredients,
  loadIngredientTxns,
  isOrderCancelledOrRefunded
} from '../utils/ingredientInventoryEngine';
import { getOrderBeuMetrics, formatEtb } from '../utils/beuHelpers';
import { dbService } from '../lib/supabaseClient';
import SyncStatusBadge from './ui/SyncStatusBadge';
import ConfirmButton from './ui/ConfirmButton';
import {
  LayoutDashboard,
  BarChart3,
  Tag,
  Wallet,
  CreditCard,
  Boxes,
  Package,
  Download,
  Printer,
  Lock
} from 'lucide-react';

export default function OwnerShell({
  ownerPassword,
  waitersList,
  sentOrders,
  setSentOrders,
  foodMenu,
  standardJuicePrice,
  setStandardJuicePrice,
  setStockVersion,
  ownerSection,
  setOwnerSection,
  settlementsHistory,
  setSettlementsHistory,
  setSelectedOrderForView,
  handleUpdateMenu,
  totalRevenueAll,
  displayOrders,
  handleToggleCancelRefundOrder,
  handleExportCSV,
  handlePrintSummary,
  MARAKI_REAL_FOOD_MENU,
  onBackToPortal,
  onSwitchToChef,
  onSwitchToShifts,
  onLockOwner
}) {
  const pkgAudit = computePackagingAudit({ orders: sentOrders, settlements: settlementsHistory, menuItems: foodMenu });
  const ingSummary = computeIngredientInventorySummary({
    ingredients: loadIngredients(),
    recipes: [],
    orders: sentOrders,
    transactions: loadIngredientTxns(),
    menuItems: foodMenu
  });
  const ingHasActivity = ingSummary.ingredientStatuses.some(
    i => i.currentStock > 0 || i.initialStock > 0 || i.purchasedQty > 0 || i.usedQty > 0
  );
  const mismatchCount = settlementsHistory.filter(s => s.chefAudit?.hasMismatch).length;
  const stdStatus = pkgAudit.standardBoxes?.status;
  const chofanStatus = pkgAudit.chofanBoxes?.status;
  const cupStatus = pkgAudit.cups?.status;
  const hasPkgAlert =
    stdStatus === 'finished' ||
    chofanStatus === 'finished' ||
    cupStatus === 'finished' ||
    stdStatus === 'low' ||
    chofanStatus === 'low' ||
    cupStatus === 'low';

  const navItems = [
    { id: 'dashboard', label: 'Overview', icon: LayoutDashboard, badge: mismatchCount > 0 ? mismatchCount : null, danger: mismatchCount > 0 },
    { id: 'analysis', label: 'Reports', icon: BarChart3, badge: null },
    { id: 'menu', label: 'Menu', icon: Tag, badge: foodMenu.length },
    { id: 'expenses', label: 'Expenses', icon: Wallet, badge: null },
    { id: 'credit', label: 'Credit', icon: CreditCard, badge: null },
    { id: 'ingredients', label: 'Stock', icon: Boxes, badge: ingHasActivity && ingSummary.totals.alertsCount > 0 ? ingSummary.totals.alertsCount : null, danger: ingHasActivity && ingSummary.totals.purchaseRequiredCount > 0 },
    { id: 'stock', label: 'Packaging', icon: Package, badge: hasPkgAlert ? '!' : null, danger: hasPkgAlert }
  ];

  // Normalize legacy section IDs gracefully
  const activeSection =
    ownerSection === 'finance' ? 'expenses'
      : ownerSection === 'orders' ? 'analysis'
      : ownerSection === 'plans' ? 'dashboard'
      : ownerSection;

  const ordersAuditBlock = (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-zinc-950">Orders Ledger</h3>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportCSV}
            className="h-8 px-3 rounded-md bg-white border border-zinc-200 hover:border-zinc-300 text-xs font-medium text-zinc-700 inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" strokeWidth={1.5} />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={handlePrintSummary}
            className="h-8 px-3 rounded-md bg-white border border-zinc-200 hover:border-zinc-300 text-xs font-medium text-zinc-700 inline-flex items-center gap-1.5"
          >
            <Printer className="w-3.5 h-3.5" strokeWidth={1.5} />
            <span>Print</span>
          </button>
        </div>
      </div>

      <div className="bg-white border border-zinc-200 rounded-md overflow-hidden">
        <table className="erp-table">
          <thead>
            <tr>
              <th className="text-left">Order</th>
              <th className="text-left">Date</th>
              <th className="text-left">Shift</th>
              <th className="text-left">Waiter</th>
              <th className="text-left">Payment</th>
              <th className="text-right">Boxes</th>
              <th className="text-right">Total</th>
              <th className="text-right">Action</th>
            </tr>
          </thead>
          <tbody>
            {displayOrders.length === 0 ? (
              <tr>
                <td colSpan={8} className="text-center py-10 text-zinc-500">
                  No orders in selected range.
                </td>
              </tr>
            ) : (
              displayOrders.slice(0, 100).map((order) => {
                const voided = isOrderCancelledOrRefunded(order);
                return (
                  <tr
                    key={order.id}
                    onClick={() => setSelectedOrderForView(order)}
                    className={`cursor-pointer ${voided ? 'opacity-50' : ''}`}
                  >
                    <td className="font-medium tabular-nums">#{String(order.id).slice(-6).toUpperCase()}</td>
                    <td className="text-zinc-600 tabular-nums">{order.ethiopianDate}</td>
                    <td className="text-zinc-600">{order.shift}</td>
                    <td>{order.waiterName || 'Counter'}</td>
                    <td className="text-zinc-600">{order.paymentMethod}</td>
                    <td className="text-right tabular-nums">{order.boxesCount || 0}</td>
                    <td className="text-right font-medium tabular-nums">
                      {formatEtb(order.totalAmount)} <span className="text-[11px] font-normal text-zinc-400">ETB</span>
                    </td>
                    <td className="text-right" onClick={(e) => e.stopPropagation()}>
                      <ConfirmButton
                        label={voided ? 'Restore' : 'Void'}
                        confirmLabel={voided ? 'Confirm restore' : 'Click again to void'}
                        onConfirm={() => handleToggleCancelRefundOrder(order.id)}
                      />
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-neutral-50 flex flex-col lg:flex-row">
      {/* Fixed 220px Monochrome Navigation Rail */}
      <aside className="w-full lg:w-[220px] lg:min-h-screen bg-white border-b lg:border-b-0 lg:border-r border-zinc-200 flex flex-col justify-between flex-shrink-0">
        <div>
          <div className="h-12 px-4 border-b border-zinc-200 flex items-center justify-between">
            <span className="text-sm font-semibold tracking-tight text-zinc-950">MARAKI</span>
            <span className="text-[11px] font-medium text-zinc-400">Owner</span>
          </div>

          <nav className="p-2 flex lg:flex-col gap-0.5 overflow-x-auto no-scrollbar">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    if (item.id === 'analysis') {
                      try {
                        const saved = localStorage.getItem('maraki_shift_settlements');
                        if (saved) setSettlementsHistory(JSON.parse(saved));
                      } catch {}
                    }
                    setOwnerSection(item.id);
                  }}
                  className={`h-9 px-3 rounded-md text-[13px] font-medium flex items-center justify-between gap-2 whitespace-nowrap transition-colors duration-100 ${
                    isActive
                      ? 'bg-zinc-100 text-zinc-950 font-semibold'
                      : 'text-zinc-600 hover:text-zinc-950 hover:bg-zinc-50'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="w-4 h-4" strokeWidth={1.5} />
                    <span>{item.label}</span>
                  </span>
                  {item.badge !== null && item.badge !== undefined && (
                    <span
                      className={`text-[11px] px-1.5 py-0.5 rounded tabular-nums font-medium ${
                        item.danger
                          ? 'bg-[#FEF2F2] text-[#DC2626]'
                          : 'text-zinc-400'
                      }`}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom-left Sync Dot & Quiet Portal Switcher */}
        <div className="hidden lg:block p-3 border-t border-zinc-200 space-y-3">
          <div className="px-1">
            <SyncStatusBadge />
          </div>
          <div className="grid grid-cols-3 gap-1">
            <button
              type="button"
              onClick={onSwitchToChef}
              className="h-7 rounded border border-zinc-200 text-[11px] font-medium text-zinc-600 hover:text-zinc-950 hover:bg-zinc-100"
            >
              POS
            </button>
            <button
              type="button"
              onClick={onSwitchToShifts}
              className="h-7 rounded border border-zinc-200 text-[11px] font-medium text-zinc-600 hover:text-zinc-950 hover:bg-zinc-100"
            >
              Shifts
            </button>
            <button
              type="button"
              onClick={onLockOwner || onBackToPortal}
              title="Lock"
              className="h-7 rounded border border-zinc-200 text-[11px] font-medium text-zinc-600 hover:text-zinc-950 hover:bg-zinc-100 flex items-center justify-center"
            >
              <Lock className="w-3 h-3" strokeWidth={1.5} />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Owner Workspace */}
      <main className="flex-1 min-w-0 p-4 sm:p-6 max-w-7xl">
        {activeSection === 'dashboard' && (
          <OwnerDashboard
            orders={sentOrders}
            settlements={settlementsHistory}
            foodMenu={foodMenu}
            onNavigateSection={(sec) => setOwnerSection(sec)}
          />
        )}

        {activeSection === 'analysis' && (
          <OwnerIncomeAnalysisReport
            key={ownerSection}
            initialSubView={ownerSection === 'orders' ? 'orders' : 'overview'}
            settlements={settlementsHistory}
            orders={sentOrders}
            waiters={waitersList}
            foodMenu={foodMenu}
            standardJuicePrice={standardJuicePrice}
            ordersAuditContent={ordersAuditBlock}
            onUpdateSettlements={(updated) => {
              setSettlementsHistory(updated);
              localStorage.setItem('maraki_shift_settlements', JSON.stringify(updated));
              dbService.saveAppState('maraki_shift_settlements', updated);
            }}
          />
        )}

        {activeSection === 'stock' && (
          <BoxInventoryAudit
            orders={sentOrders}
            settlements={settlementsHistory}
            foodMenu={foodMenu}
            onStockChanged={() => setStockVersion(v => v + 1)}
          />
        )}

        {activeSection === 'ingredients' && (
          <IngredientInventoryManager
            foodMenu={foodMenu}
            orders={sentOrders}
            onStockChanged={() => setStockVersion(v => v + 1)}
          />
        )}

        {activeSection === 'menu' && (
          <OwnerMenuPriceManager
            foodMenu={foodMenu}
            onUpdateMenu={handleUpdateMenu}
            defaultMenu={MARAKI_REAL_FOOD_MENU}
            standardJuicePrice={standardJuicePrice}
            onUpdateStandardJuicePrice={(rate) => setStandardJuicePrice(rate)}
            ownerPassword={ownerPassword}
          />
        )}

        {(activeSection === 'expenses' || activeSection === 'credit') && (
          <BusinessManagement
            key={activeSection}
            visibleTabs={activeSection === 'credit' ? ['topay'] : ['expenses']}
            defaultTab={activeSection === 'credit' ? 'topay' : 'expenses'}
            orders={sentOrders}
            settlements={settlementsHistory}
            totalRealSales={totalRevenueAll}
            onSwitchToOrdersLog={() => setOwnerSection('analysis')}
            onClearOrders={() => {
              setSentOrders([]);
              localStorage.removeItem('maraki_chef_sent_orders');
              dbService.clearAllOrders();
            }}
          />
        )}
      </main>
    </div>
  );
}
