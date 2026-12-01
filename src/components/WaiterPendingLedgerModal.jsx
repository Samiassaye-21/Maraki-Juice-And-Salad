import React, { useState, useMemo } from 'react';
import { Plus, Search } from 'lucide-react';
import { toEthiopianDateString } from '../utils/ethiopianDate';
import { DEFAULT_JUICE_PRICE, DEFAULT_RECONCILIATION_DISHES } from '../data/reconciliationDefaults';
import {
  getWaiterPendingSummary,
  consolidateWaiterDebt,
  getDishBoxType
} from '../utils/reconciliationHelpers';
import { dbService } from '../lib/supabaseClient';
import Drawer from './ui/Drawer';
import ConfirmButton from './ui/ConfirmButton';

export const DEFAULT_WAITERS_LIST = [
  'አቤል (Waiter Abel)',
  'አስቴር (Aster)',
  'ዳዊት (Dawit)',
  'ሀብታሙ (Habtamu)',
  'ወንዴ (Wende)',
  'ፋሲል (Fassil)',
  'በለጠ (Belete)',
  'የቢዩ አሽከርካሪ (BEU Driver)'
];

export default function WaiterPendingLedgerModal({
  isOpen,
  onClose,
  pendingDebts = [],
  onUpdateDebts,
  waitersList = DEFAULT_WAITERS_LIST,
  foodMenu = DEFAULT_RECONCILIATION_DISHES,
  standardJuicePrice,
  onSelectForRecovery
}) {
  const effectiveJuicePrice = useMemo(() => {
    if (standardJuicePrice && Number(standardJuicePrice) > 0) return Number(standardJuicePrice);
    const saved = Number(localStorage.getItem('maraki_standard_juice_price'));
    return saved > 0 ? saved : DEFAULT_JUICE_PRICE;
  }, [standardJuicePrice]);

  const [waiterFilter, setWaiterFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('pending');
  const [searchQuery, setSearchQuery] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);

  const menuFoodItems = useMemo(
    () => (foodMenu || []).filter(item => getDishBoxType(item) !== 'cup'),
    [foodMenu]
  );
  const menuJuiceItems = useMemo(() => {
    const juices = (foodMenu || []).filter(item => getDishBoxType(item) === 'cup');
    if (juices.length > 0) return juices;
    return [{ id: 'juice-cup', name: 'መደበኛ ጁስ', englishName: 'Juice Cup', price: effectiveJuicePrice, itemType: 'juice', containerType: 'cup' }];
  }, [foodMenu, effectiveJuicePrice]);

  const [newWaiter, setNewWaiter] = useState(() => {
    const first = waitersList[0];
    return typeof first === 'string' ? first : (first?.fullName || DEFAULT_WAITERS_LIST[0]);
  });
  const [newItemType, setNewItemType] = useState('food');
  const [newDishId, setNewDishId] = useState('');
  const [newUnits, setNewUnits] = useState(1);
  const [newCustomPrice, setNewCustomPrice] = useState(0);
  const [newShift, setNewShift] = useState('Day');
  const [newDate, setNewDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [newNotes, setNewNotes] = useState('');

  const availableItems = newItemType === 'juice' ? menuJuiceItems : menuFoodItems;
  const selectedDish = availableItems.find(d => d.id === newDishId) || availableItems[0];

  const metrics = useMemo(() => {
    let activeAmount = 0;
    let activeCount = 0;
    let settledAmount = 0;
    pendingDebts.forEach(d => {
      if (d.status === 'pending') {
        activeAmount += Number(d.remainingAmount || 0);
        activeCount += 1;
      } else {
        settledAmount += Number(d.totalAmount || 0);
      }
    });
    return { activeAmount, activeCount, settledAmount };
  }, [pendingDebts]);

  const filteredDebts = useMemo(() => {
    return pendingDebts.filter(debt => {
      if (statusFilter !== 'all' && debt.status !== statusFilter) return false;
      if (waiterFilter !== 'all' && debt.waiterName !== waiterFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hay = `${debt.waiterName || ''} ${debt.dishName || ''} ${debt.date || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [pendingDebts, waiterFilter, statusFilter, searchQuery]);

  const availableWaiters = useMemo(() => {
    const set = new Set();
    pendingDebts.forEach(d => d.waiterName && set.add(d.waiterName));
    waitersList.forEach(w => {
      const name = typeof w === 'string' ? w : (w.fullName || w.amharic);
      if (name) set.add(name);
    });
    return Array.from(set);
  }, [pendingDebts, waitersList]);

  const handleCreateManualDebt = (e) => {
    e.preventDefault();
    if (!selectedDish) return;
    const units = Math.max(1, Number(newUnits) || 1);
    const unitPrice = Number(newCustomPrice || selectedDish.price || (newItemType === 'juice' ? effectiveJuicePrice : 0));
    const total = units * unitPrice;

    const newTicket = {
      id: `deb-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      waiterName: newWaiter,
      itemType: newItemType,
      dishId: selectedDish.id,
      dishName: selectedDish.englishName && selectedDish.englishName !== selectedDish.name
        ? `${selectedDish.name} (${selectedDish.englishName})`
        : selectedDish.name,
      unitPrice,
      totalUnits: units,
      remainingUnits: units,
      totalAmount: total,
      remainingAmount: total,
      shift: newShift,
      date: newDate,
      createdAt: new Date().toISOString(),
      status: 'pending',
      notes: newNotes.trim()
    };

    onUpdateDebts(consolidateWaiterDebt(pendingDebts, newTicket));
    setShowAddForm(false);
    setNewDishId('');
    setNewCustomPrice(0);
    setNewNotes('');
    setNewUnits(1);
  };

  const handleSettleFull = (debt) => {
    const updated = pendingDebts.map(d =>
      d.id === debt.id
        ? { ...d, remainingUnits: 0, remainingAmount: 0, status: 'completed', settledAt: new Date().toISOString() }
        : d
    );
    onUpdateDebts(updated);
    if (debt.accountId) {
      dbService.settleAdariRpc(debt.accountId, Math.round(Number(debt.remainingAmount || 0) * 100), 'Cash');
    }
    onSelectForRecovery?.(debt);
  };

  const handlePartialSettle = (debt, count = 1) => {
    const settledAmount = Math.min(Number(debt.remainingAmount || 0), count * Number(debt.unitPrice || 0));
    const updated = pendingDebts.map(d => {
      if (d.id !== debt.id) return d;
      const nextUnits = Math.max(0, d.remainingUnits - count);
      const nextAmount = nextUnits * d.unitPrice;
      return {
        ...d,
        remainingUnits: nextUnits,
        remainingAmount: nextAmount,
        status: nextUnits === 0 ? 'completed' : 'pending',
        settledAt: nextUnits === 0 ? new Date().toISOString() : d.settledAt
      };
    });
    onUpdateDebts(updated);
    if (debt.accountId && settledAmount > 0) {
      dbService.settleAdariRpc(debt.accountId, Math.round(settledAmount * 100), 'Cash');
    }
  };

  const handleReopenDebt = (debtId) => {
    onUpdateDebts(
      pendingDebts.map(d =>
        d.id === debtId
          ? { ...d, remainingUnits: d.totalUnits, remainingAmount: d.totalAmount, status: 'pending', settledAt: null }
          : d
      )
    );
  };

  const handleDeleteDebt = (debtId) => {
    onUpdateDebts(pendingDebts.filter(d => d.id !== debtId));
  };

  return (
    <Drawer
      open={Boolean(isOpen)}
      onClose={onClose}
      title="Waiter Pending Ledger (Adari)"
      subtitle={`${metrics.activeCount} unpaid • ${metrics.activeAmount.toLocaleString()} ETB outstanding`}
      widthClass="max-w-[680px]"
    >
      <div className="space-y-4">
        {/* 3-Column Hairline Metrics */}
        <div className="bg-white border border-zinc-200 rounded-md grid grid-cols-3 divide-x divide-zinc-200">
          <div className="p-3">
            <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">Unpaid</div>
            <div className={`text-lg font-semibold tabular-nums mt-0.5 ${metrics.activeAmount > 0 ? 'text-[#DC2626]' : 'text-zinc-950'}`}>
              {metrics.activeAmount.toLocaleString()} <span className="text-[11px] font-normal text-zinc-400">ETB</span>
            </div>
          </div>
          <div className="p-3">
            <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">Open Accounts</div>
            <div className="text-lg font-semibold tabular-nums mt-0.5 text-zinc-950">{metrics.activeCount}</div>
          </div>
          <div className="p-3">
            <div className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">Settled</div>
            <div className="text-lg font-semibold tabular-nums mt-0.5 text-zinc-950">
              {metrics.settledAmount.toLocaleString()} <span className="text-[11px] font-normal text-zinc-400">ETB</span>
            </div>
          </div>
        </div>

        {/* Filter & Add Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-44">
              <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-2.5" strokeWidth={1.5} />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search waiter or item..."
                className="w-full h-8 pl-8 pr-2.5 rounded-md border border-zinc-200 text-xs outline-none focus:border-zinc-950"
              />
            </div>

            <select
              value={waiterFilter}
              onChange={(e) => setWaiterFilter(e.target.value)}
              className="h-8 px-2 rounded-md border border-zinc-200 text-xs bg-white outline-none focus:border-zinc-950"
            >
              <option value="all">All Waiters</option>
              {availableWaiters.map(w => (
                <option key={w} value={w}>{w}</option>
              ))}
            </select>

            <div className="inline-flex bg-zinc-100 p-0.5 rounded-md border border-zinc-200">
              {['pending', 'completed', 'all'].map(st => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`h-7 px-2.5 rounded text-xs font-medium capitalize ${
                    statusFilter === st ? 'bg-white text-zinc-950 border border-zinc-200' : 'text-zinc-600'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowAddForm(!showAddForm)}
            className="h-8 px-3 rounded-md bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-medium inline-flex items-center gap-1"
          >
            <Plus className="w-3.5 h-3.5" strokeWidth={1.5} />
            <span>Add Entry</span>
          </button>
        </div>

        {/* Inline Add Form */}
        {showAddForm && (
          <form onSubmit={handleCreateManualDebt} className="p-3.5 bg-neutral-50 border border-zinc-200 rounded-md space-y-3">
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-zinc-600 mb-1">Waiter</label>
                <select
                  value={newWaiter}
                  onChange={(e) => setNewWaiter(e.target.value)}
                  className="w-full h-8 px-2 rounded-md border border-zinc-200 bg-white text-xs"
                >
                  {availableWaiters.map(w => <option key={w} value={w}>{w}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-zinc-600 mb-1">Type</label>
                <select
                  value={newItemType}
                  onChange={(e) => { setNewItemType(e.target.value); setNewDishId(''); }}
                  className="w-full h-8 px-2 rounded-md border border-zinc-200 bg-white text-xs"
                >
                  <option value="food">Food</option>
                  <option value="juice">Juice</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-zinc-600 mb-1">Item</label>
                <select
                  value={selectedDish?.id || ''}
                  onChange={(e) => setNewDishId(e.target.value)}
                  className="w-full h-8 px-2 rounded-md border border-zinc-200 bg-white text-xs"
                >
                  {availableItems.map(d => (
                    <option key={d.id} value={d.id}>{d.name} ({d.price} ETB)</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-medium text-zinc-600 mb-1">Qty</label>
                  <input
                    type="number"
                    min="1"
                    value={newUnits}
                    onChange={(e) => setNewUnits(e.target.value)}
                    className="w-full h-8 px-2 rounded-md border border-zinc-200 bg-white text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-zinc-600 mb-1">Shift</label>
                  <select
                    value={newShift}
                    onChange={(e) => setNewShift(e.target.value)}
                    className="w-full h-8 px-2 rounded-md border border-zinc-200 bg-white text-xs"
                  >
                    <option value="Day">Day</option>
                    <option value="Night">Night</option>
                  </select>
                </div>
              </div>
            </div>
            <div className="flex items-center justify-between pt-1">
              <span className="text-xs text-zinc-500 tabular-nums">
                Waiter existing unpaid: {getWaiterPendingSummary(pendingDebts, newWaiter, newShift).totalAmount.toLocaleString()} ETB
              </span>
              <div className="flex gap-2">
                <button type="button" onClick={() => setShowAddForm(false)} className="h-8 px-3 rounded-md border border-zinc-200 bg-white text-xs">
                  Cancel
                </button>
                <button type="submit" className="h-8 px-3 rounded-md bg-zinc-950 text-white text-xs font-medium">
                  Save Debt
                </button>
              </div>
            </div>
          </form>
        )}

        {/* Ledger Table */}
        <div className="bg-white border border-zinc-200 rounded-md overflow-hidden">
          <table className="erp-table">
            <thead>
              <tr>
                <th className="text-left">Waiter / Item</th>
                <th className="text-left">Date</th>
                <th className="text-right">Units</th>
                <th className="text-right">Balance</th>
                <th className="text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredDebts.length === 0 ? (
                <tr>
                  <td colSpan={5} className="text-center py-10 text-zinc-500">
                    No unpaid Adari accounts.
                  </td>
                </tr>
              ) : (
                filteredDebts.map(debt => {
                  const isPaid = debt.status !== 'pending';
                  return (
                    <tr key={debt.id}>
                      <td>
                        <div className="font-medium text-zinc-950">{debt.waiterName}</div>
                        <div className="text-[11px] text-zinc-500">{debt.dishName}</div>
                      </td>
                      <td className="text-zinc-600 tabular-nums text-xs">
                        {toEthiopianDateString(`${debt.date}T12:00:00`) || debt.date}
                      </td>
                      <td className="text-right tabular-nums text-zinc-600">
                        {debt.remainingUnits}/{debt.totalUnits}
                      </td>
                      <td className={`text-right font-medium tabular-nums ${isPaid ? 'text-[#15803D]' : 'text-[#DC2626]'}`}>
                        {Number(debt.remainingAmount || 0).toLocaleString()} <span className="text-[11px] font-normal text-zinc-400">ETB</span>
                      </td>
                      <td className="text-right">
                        <div className="inline-flex items-center gap-1">
                          {!isPaid ? (
                            <>
                              {debt.remainingUnits > 1 && (
                                <button
                                  type="button"
                                  onClick={() => handlePartialSettle(debt, 1)}
                                  className="h-7 px-2 rounded border border-zinc-200 text-[11px] font-medium text-zinc-700 hover:bg-zinc-100"
                                >
                                  -1
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => handleSettleFull(debt)}
                                className="h-7 px-2.5 rounded bg-zinc-950 text-white text-[11px] font-medium hover:bg-zinc-800"
                              >
                                Settle
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleReopenDebt(debt.id)}
                              className="h-7 px-2 rounded border border-zinc-200 text-[11px] font-medium text-zinc-600 hover:bg-zinc-100"
                            >
                              Reopen
                            </button>
                          )}
                          <ConfirmButton
                            label="Delete"
                            confirmLabel="Confirm"
                            onConfirm={() => handleDeleteDebt(debt.id)}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </Drawer>
  );
}
