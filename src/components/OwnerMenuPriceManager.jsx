import React, { useState, useEffect } from 'react';
import { Lock, Unlock, Plus, Search, RotateCcw } from 'lucide-react';
import { isFoodItemForBeu, computeBeuPrice, formatEtb } from '../utils/beuHelpers';
import { getDishBoxType, getDishBoxTypeMap, saveDishBoxTypeMap } from '../utils/reconciliationHelpers';
import { dbService } from '../lib/supabaseClient';
import Drawer from './ui/Drawer';

export default function OwnerMenuPriceManager({
  foodMenu = [],
  onUpdateMenu,
  defaultMenu = [],
  standardJuicePrice = 220,
  onUpdateStandardJuicePrice,
  ownerPassword = '1234'
}) {
  const [requirePinToSave, setRequirePinToSave] = useState(() => {
    const saved = localStorage.getItem('maraki_menu_edit_pin_lock');
    return saved === null ? true : saved === 'true';
  });
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [pinDrawerOpen, setPinDrawerOpen] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');
  const [pendingFn, setPendingFn] = useState(null);

  const [search, setSearch] = useState('');
  const [boxTypeMap, setBoxTypeMap] = useState(() => getDishBoxTypeMap());
  const [addDrawerOpen, setAddDrawerOpen] = useState(false);
  const [newItem, setNewItem] = useState({
    name: '',
    englishName: '',
    category: 'Salad',
    price: '',
    homePrice: '',
    containerType: 'box'
  });

  useEffect(() => {
    localStorage.setItem('maraki_menu_edit_pin_lock', String(requirePinToSave));
    dbService.saveAppState('maraki_menu_edit_pin_lock', requirePinToSave);
  }, [requirePinToSave]);

  const runGuarded = (fn) => {
    if (!requirePinToSave || isUnlocked) {
      fn();
      return;
    }
    setPendingFn(() => fn);
    setPinDrawerOpen(true);
  };

  const handleUnlockSubmit = (e) => {
    e.preventDefault();
    if (pinInput.trim() === String(ownerPassword)) {
      setIsUnlocked(true);
      setPinDrawerOpen(false);
      setPinInput('');
      setPinError('');
      if (pendingFn) {
        pendingFn();
        setPendingFn(null);
      }
    } else {
      setPinError('Incorrect owner password.');
    }
  };

  const commitField = (itemId, field, value) => {
    runGuarded(() => {
      const next = foodMenu.map((item) => {
        if (item.id !== itemId) return item;
        if (field === 'price' || field === 'homePrice') {
          const num = value === '' ? null : Math.max(0, Number(value) || 0);
          return { ...item, [field]: field === 'price' ? (num ?? 0) : num };
        }
        return { ...item, [field]: value };
      });
      onUpdateMenu?.(next);
    });
  };

  const toggleBoxType = (item) => {
    runGuarded(() => {
      const current = getDishBoxType(item, boxTypeMap);
      const nextType = current === 'chofan_box' ? 'standard_box' : 'chofan_box';
      const nextMap = { ...boxTypeMap, [item.id]: nextType };
      setBoxTypeMap(nextMap);
      saveDishBoxTypeMap(nextMap);
    });
  };

  const handleAddItem = (e) => {
    e.preventDefault();
    if (!newItem.name.trim() || !newItem.price) return;
    runGuarded(() => {
      const created = {
        id: `m-${Date.now()}`,
        name: newItem.name.trim(),
        englishName: newItem.englishName.trim() || newItem.name.trim(),
        category: newItem.category,
        itemType: newItem.containerType === 'cup' ? 'juice' : 'food',
        price: Math.max(0, Number(newItem.price) || 0),
        homePrice: newItem.homePrice ? Math.max(0, Number(newItem.homePrice) || 0) : null,
        containerType: newItem.containerType,
        isAvailable: true
      };
      onUpdateMenu?.([...foodMenu, created]);
      setNewItem({ name: '', englishName: '', category: 'Salad', price: '', homePrice: '', containerType: 'box' });
      setAddDrawerOpen(false);
    });
  };

  const filtered = foodMenu.filter((item) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return `${item.name || ''} ${item.englishName || ''} ${item.category || ''}`.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[19px] font-semibold tracking-tight text-zinc-950">Menu</h1>
          <p className="text-xs text-zinc-500 tabular-nums">{foodMenu.length} items</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-52">
            <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-2.5" strokeWidth={1.5} />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search menu..."
              className="w-full h-8 pl-8 pr-2.5 rounded-md bg-white border border-zinc-200 focus:border-zinc-950 text-xs outline-none"
            />
          </div>

          <div className="flex items-center gap-1.5 h-8 px-2.5 rounded-md bg-white border border-zinc-200 text-xs">
            <span className="text-zinc-500">Std Juice:</span>
            <input
              type="number"
              defaultValue={standardJuicePrice}
              onBlur={(e) => {
                const v = Number(e.target.value);
                if (v > 0 && v !== standardJuicePrice) {
                  runGuarded(() => onUpdateStandardJuicePrice?.(v));
                }
              }}
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
              className="w-14 text-right font-medium tabular-nums outline-none bg-transparent"
            />
            <span className="text-[11px] text-zinc-400">ETB</span>
          </div>

          <button
            type="button"
            onClick={() => setRequirePinToSave((p) => !p)}
            className="h-8 px-2.5 rounded-md bg-white border border-zinc-200 hover:border-zinc-300 text-xs font-medium text-zinc-700 inline-flex items-center gap-1.5"
          >
            {requirePinToSave && !isUnlocked ? <Lock className="w-3.5 h-3.5" strokeWidth={1.5} /> : <Unlock className="w-3.5 h-3.5" strokeWidth={1.5} />}
            <span>{requirePinToSave ? (isUnlocked ? 'Unlocked' : 'PIN Lock') : 'No Lock'}</span>
          </button>

          {defaultMenu.length > 0 && (
            <button
              type="button"
              onClick={() => runGuarded(() => onUpdateMenu?.(defaultMenu))}
              className="h-8 px-2.5 rounded-md bg-white border border-zinc-200 hover:border-zinc-300 text-xs font-medium text-zinc-700 inline-flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" strokeWidth={1.5} />
              <span>Reset</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setAddDrawerOpen(true)}
            className="h-8 px-3 rounded-md bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-medium inline-flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" strokeWidth={1.5} />
            <span>Add Item</span>
          </button>
        </div>
      </div>

      {/* Dense Inline Editable Table */}
      <div className="bg-white border border-zinc-200 rounded-md overflow-x-auto">
        <table className="erp-table">
          <thead>
            <tr>
              <th className="text-left">Item</th>
              <th className="text-left">Category</th>
              <th className="text-left">Container</th>
              <th className="text-right">Price (ETB)</th>
              <th className="text-right">Home (ETB)</th>
              <th className="text-right">BEU (-15%)</th>
              <th className="text-right">Status</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td colSpan={7} className="text-center py-10 text-zinc-500">
                  No menu items found.
                </td>
              </tr>
            ) : (
              filtered.map((item) => {
                const isJuice = item.containerType === 'cup';
                const beuPrice = isFoodItemForBeu(item) ? computeBeuPrice(item.price) : item.price;
                const boxType = !isJuice ? getDishBoxType(item, boxTypeMap) : null;
                const avail = item.isAvailable !== false;

                return (
                  <tr key={item.id} className={avail ? '' : 'opacity-50'}>
                    <td>
                      <div className="font-medium text-zinc-950">{item.name}</div>
                      <div className="text-[11px] text-zinc-500">{item.englishName}</div>
                    </td>
                    <td className="text-zinc-600">{item.category}</td>
                    <td>
                      {isJuice ? (
                        <span className="text-xs text-zinc-500">Cup</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => toggleBoxType(item)}
                          className="px-2 h-6 rounded border border-zinc-200 text-[11px] font-medium text-zinc-700 hover:bg-zinc-100"
                        >
                          {boxType === 'chofan_box' ? 'Chofan Box' : 'Std Box'}
                        </button>
                      )}
                    </td>
                    <td className="text-right">
                      <input
                        type="number"
                        defaultValue={item.price}
                        key={`${item.id}-p-${item.price}`}
                        onBlur={(e) => {
                          if (Number(e.target.value) !== Number(item.price)) {
                            commitField(item.id, 'price', e.target.value);
                          }
                        }}
                        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                        className="w-20 h-7 px-2 text-right rounded border border-transparent hover:border-zinc-200 focus:border-zinc-950 focus:bg-white bg-transparent font-medium tabular-nums outline-none"
                      />
                    </td>
                    <td className="text-right">
                      <input
                        type="number"
                        defaultValue={item.homePrice ?? ''}
                        placeholder="—"
                        key={`${item.id}-hp-${item.homePrice ?? ''}`}
                        onBlur={(e) => {
                          const nextVal = e.target.value === '' ? null : Number(e.target.value);
                          if (nextVal !== (item.homePrice ?? null)) {
                            commitField(item.id, 'homePrice', e.target.value);
                          }
                        }}
                        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                        className="w-20 h-7 px-2 text-right rounded border border-transparent hover:border-zinc-200 focus:border-zinc-950 focus:bg-white bg-transparent tabular-nums outline-none"
                      />
                    </td>
                    <td className="text-right tabular-nums text-zinc-500">
                      {formatEtb(beuPrice)}
                    </td>
                    <td className="text-right">
                      <button
                        type="button"
                        onClick={() => commitField(item.id, 'isAvailable', !avail)}
                        className={`px-2.5 h-7 rounded text-[11px] font-medium border ${
                          avail
                            ? 'bg-[#F0FDF4] text-[#15803D] border-green-200'
                            : 'bg-[#FEF2F2] text-[#DC2626] border-red-200'
                        }`}
                      >
                        {avail ? 'Available' : 'Out'}
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Add Item Slide-Over Drawer */}
      <Drawer
        open={addDrawerOpen}
        onClose={() => setAddDrawerOpen(false)}
        title="Add Menu Item"
        footer={
          <button
            type="submit"
            form="add-menu-item-form"
            className="h-9 px-4 rounded-md bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-medium"
          >
            Save Item
          </button>
        }
      >
        <form id="add-menu-item-form" onSubmit={handleAddItem} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">Amharic Name</label>
            <input
              type="text"
              required
              value={newItem.name}
              onChange={(e) => setNewItem({ ...newItem, name: e.target.value })}
              className="w-full h-9 px-2.5 rounded-md border border-zinc-200 text-sm outline-none focus:border-zinc-950"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">English Name</label>
            <input
              type="text"
              value={newItem.englishName}
              onChange={(e) => setNewItem({ ...newItem, englishName: e.target.value })}
              className="w-full h-9 px-2.5 rounded-md border border-zinc-200 text-sm outline-none focus:border-zinc-950"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Category</label>
              <select
                value={newItem.category}
                onChange={(e) => setNewItem({ ...newItem, category: e.target.value })}
                className="w-full h-9 px-2 rounded-md border border-zinc-200 text-sm outline-none focus:border-zinc-950"
              >
                <option value="Salad">Salad</option>
                <option value="Pasta & Rice">Pasta &amp; Rice</option>
                <option value="Eggs & Firfir">Eggs &amp; Firfir</option>
                <option value="Sandwiches">Sandwiches</option>
                <option value="Juices">Juices</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Container</label>
              <select
                value={newItem.containerType}
                onChange={(e) => setNewItem({ ...newItem, containerType: e.target.value })}
                className="w-full h-9 px-2 rounded-md border border-zinc-200 text-sm outline-none focus:border-zinc-950"
              >
                <option value="box">Box (Food)</option>
                <option value="cup">Cup (Juice)</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Price (ETB)</label>
              <input
                type="number"
                required
                value={newItem.price}
                onChange={(e) => setNewItem({ ...newItem, price: e.target.value })}
                className="w-full h-9 px-2.5 rounded-md border border-zinc-200 text-sm tabular-nums outline-none focus:border-zinc-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-700 mb-1">Home Price (ETB)</label>
              <input
                type="number"
                value={newItem.homePrice}
                onChange={(e) => setNewItem({ ...newItem, homePrice: e.target.value })}
                placeholder="Optional"
                className="w-full h-9 px-2.5 rounded-md border border-zinc-200 text-sm tabular-nums outline-none focus:border-zinc-950"
              />
            </div>
          </div>
        </form>
      </Drawer>

      {/* Owner PIN Unlock Drawer */}
      <Drawer
        open={pinDrawerOpen}
        onClose={() => {
          setPinDrawerOpen(false);
          setPinError('');
        }}
        title="Unlock Menu Editing"
      >
        <form onSubmit={handleUnlockSubmit} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-zinc-700 mb-1">Owner Password</label>
            <input
              type="password"
              autoFocus
              value={pinInput}
              onChange={(e) => {
                setPinInput(e.target.value);
                setPinError('');
              }}
              className="w-full h-10 px-3 rounded-md border border-zinc-200 text-sm outline-none focus:border-zinc-950"
            />
            {pinError && <p className="text-xs text-[#DC2626] mt-1">{pinError}</p>}
          </div>
          <button
            type="submit"
            className="w-full h-10 rounded-md bg-zinc-950 text-white text-xs font-medium"
          >
            Unlock
          </button>
        </form>
      </Drawer>
    </div>
  );
}
