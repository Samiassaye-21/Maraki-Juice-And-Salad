import React, { useState, useEffect, useRef } from 'react';
import {
  Plus,
  Minus,
  Trash2,
  Search,
  Lock,
  ArrowLeft,
  Calendar,
  Package
} from 'lucide-react';
import Drawer from './ui/Drawer';
import ConfirmButton from './ui/ConfirmButton';
import SyncStatusBadge from './ui/SyncStatusBadge';

export default function ChefPosWorkspace({
  language,
  chefViewTab,
  setChefViewTab,
  orderPanelRef,
  t,
  orderEthDate,
  orderType,
  setOrderType,
  cart,
  selectedShiftType,
  setSelectedShiftType,
  beuOrderId,
  setBeuOrderId,
  waitersList,
  selectedWaiter,
  setSelectedWaiter,
  customWaiterName,
  setCustomWaiterName,
  sentOrders,
  foodMenu,
  activeCategory,
  setActiveCategory,
  searchQuery,
  setSearchQuery,
  setShowChefBoxOpeningModal,
  setChefOpeningBoxesInput,
  setShowChefReceiveBoxModal,
  chefBoxStatus,
  toggleOrAddFood,
  updateCartQty,
  removeDishFromCart,
  clearCurrentOrder,
  totalSubtotal,
  totalBoxesInOrder,
  handleFinalSubmit,
  handleAddCustomWaiter,
  invAvailabilitySummary,
  isChefJuiceItem,
  filteredDishes,
  handleToggleOrderStatus,
  getDishEffectivePrice,
  getOrderBeuMetrics,
  formatEtb,
  resolveFastMenuImageUrl,
  onOpenEthDateModal,
  onBackToPortal,
  onLockChef,
  onVoidOrder
}) {
  const [typeScope, setTypeScope] = useState('All'); // 'All' | 'Juice' | 'Food'
  const [paymentMethod, setPaymentMethod] = useState('Cash');
  const [inspectOrder, setInspectOrder] = useState(null);
  const [showAddWaiter, setShowAddWaiter] = useState(false);
  const searchInputRef = useRef(null);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === '/' && document.activeElement?.tagName !== 'INPUT') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const isBeu = selectedShiftType === 'BEU';
  const effectivePayment = isBeu ? 'BEU Account' : paymentMethod;
  const todayOrders = sentOrders.filter(o => o.ethiopianDate === orderEthDate.formatted);

  const visibleMenu = (filteredDishes || foodMenu).filter((item) => {
    const juice = isChefJuiceItem ? isChefJuiceItem(item) : item.containerType === 'cup';
    if (typeScope === 'Juice' && !juice) return false;
    if (typeScope === 'Food' && juice) return false;
    if (activeCategory !== 'All' && item.category !== activeCategory) return false;
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const hay = `${item.name || ''} ${item.englishName || ''} ${item.category || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const categories = ['All', 'Salad', 'Pasta & Rice', 'Eggs & Firfir', 'Sandwiches', 'Juices'];
  const paymentOptions = isBeu ? ['BEU Account'] : ['Cash', 'Telebirr', 'CBE Birr', 'Adari'];

  const boxAlertClass =
    chefBoxStatus.boxesLeftInHand <= 0
      ? 'bg-[#FEF2F2] text-[#DC2626] border-red-200'
      : chefBoxStatus.boxesLeftInHand <= 10
        ? 'bg-[#FFFBEB] text-[#B45309] border-amber-200'
        : 'bg-zinc-100 text-zinc-700 border-zinc-200';

  return (
    <div className="min-h-screen bg-neutral-50 flex flex-col">
      {/* 48px Monochrome POS Top Bar */}
      <header className="h-12 bg-white border-b border-zinc-200 px-3 sm:px-4 flex items-center justify-between gap-2 sticky top-0 z-30">
        <div className="flex items-center gap-2 min-w-0">
          {onBackToPortal && (
            <button
              type="button"
              onClick={onBackToPortal}
              className="h-8 px-2 rounded-md border border-zinc-200 text-zinc-600 hover:text-zinc-950 hover:bg-zinc-100 flex items-center gap-1 text-xs font-medium"
            >
              <ArrowLeft className="w-3.5 h-3.5" strokeWidth={1.5} />
              <span className="hidden sm:inline">Portals</span>
            </button>
          )}
          <span className="text-sm font-semibold tracking-tight text-zinc-950">POS</span>

          {/* Register / Orders Segmented Control */}
          <div className="inline-flex bg-zinc-100 p-0.5 rounded-md border border-zinc-200">
            <button
              type="button"
              onClick={() => setChefViewTab('menu')}
              className={`h-7 px-2.5 rounded text-xs font-medium transition-colors duration-100 ${
                chefViewTab === 'menu' ? 'bg-white text-zinc-950 border border-zinc-200' : 'text-zinc-600 hover:text-zinc-950'
              }`}
            >
              Register
            </button>
            <button
              type="button"
              onClick={() => setChefViewTab('today')}
              className={`h-7 px-2.5 rounded text-xs font-medium tabular-nums transition-colors duration-100 ${
                chefViewTab === 'today' ? 'bg-white text-zinc-950 border border-zinc-200' : 'text-zinc-600 hover:text-zinc-950'
              }`}
            >
              Orders ({todayOrders.length})
            </button>
          </div>
        </div>

        {/* Center: Search & Shift */}
        <div className="flex items-center gap-2">
          {chefViewTab === 'menu' && (
            <div className="relative hidden md:block w-48">
              <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-2.5" strokeWidth={1.5} />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search ( / )"
                className="w-full h-8 pl-8 pr-2.5 rounded-md bg-zinc-100 border border-zinc-200 focus:bg-white focus:border-zinc-950 text-xs text-zinc-950 placeholder:text-zinc-400 outline-none"
              />
            </div>
          )}

          {/* Shift Segmented Control */}
          <div className="inline-flex bg-zinc-100 p-0.5 rounded-md border border-zinc-200">
            {['Day', 'Night', 'BEU'].map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSelectedShiftType(s)}
                className={`h-7 px-2.5 rounded text-xs font-medium transition-colors duration-100 ${
                  selectedShiftType === s ? 'bg-zinc-950 text-white' : 'text-zinc-600 hover:text-zinc-950'
                }`}
              >
                {s}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => onOpenEthDateModal?.('current')}
            className="h-8 px-2.5 rounded-md bg-white border border-zinc-200 hover:border-zinc-300 text-xs font-medium text-zinc-700 tabular-nums hidden sm:inline-flex items-center gap-1.5"
          >
            <Calendar className="w-3.5 h-3.5 text-zinc-400" strokeWidth={1.5} />
            <span>{orderEthDate.formatted}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setChefOpeningBoxesInput(String(chefBoxStatus.openingBoxes || 0));
              setShowChefBoxOpeningModal(true);
            }}
            className={`h-8 px-2.5 rounded-md border text-xs font-medium tabular-nums inline-flex items-center gap-1.5 ${boxAlertClass}`}
            title="Boxes in hand"
          >
            <Package className="w-3.5 h-3.5" strokeWidth={1.5} />
            <span>{chefBoxStatus.boxesLeftInHand}</span>
          </button>

          <div className="hidden sm:flex items-center pl-1">
            <SyncStatusBadge />
          </div>

          {onLockChef && (
            <button
              type="button"
              onClick={onLockChef}
              title="Lock POS"
              className="h-8 w-8 rounded-md border border-zinc-200 flex items-center justify-center text-zinc-500 hover:text-zinc-950 hover:bg-zinc-100"
            >
              <Lock className="w-3.5 h-3.5" strokeWidth={1.5} />
            </button>
          )}
        </div>
      </header>

      {chefViewTab === 'menu' ? (
        <div className="flex-1 flex flex-col lg:flex-row min-h-0">
          {/* LEFT 68%: MENU WORKSPACE */}
          <section className="flex-1 lg:w-[68%] p-3 sm:p-4 overflow-y-auto space-y-3">
            {/* Filter Strip: All | Juice | Food + Categories */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex bg-zinc-100 p-0.5 rounded-md border border-zinc-200">
                {['All', 'Juice', 'Food'].map((scope) => (
                  <button
                    key={scope}
                    type="button"
                    onClick={() => setTypeScope(scope)}
                    className={`h-8 px-3 rounded text-xs font-medium transition-colors duration-100 ${
                      typeScope === scope ? 'bg-white text-zinc-950 border border-zinc-200' : 'text-zinc-600 hover:text-zinc-950'
                    }`}
                  >
                    {scope}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                {categories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setActiveCategory(cat)}
                    className={`h-8 px-2.5 rounded-md text-xs font-medium whitespace-nowrap border transition-colors duration-100 ${
                      activeCategory === cat
                        ? 'bg-zinc-950 text-white border-zinc-950'
                        : 'bg-white text-zinc-600 border-zinc-200 hover:border-zinc-300'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            {/* Menu Grid */}
            {visibleMenu.length === 0 ? (
              <div className="bg-white border border-zinc-200 rounded-md py-16 text-center text-sm text-zinc-500">
                No matching menu items.
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
                {visibleMenu.map((dish) => {
                  const invOut = invAvailabilitySummary?.byDishId?.[dish.id]?.isOutOfStock;
                  const isOut = dish.isAvailable === false || invOut;
                  const effectivePrice = getDishEffectivePrice(dish, orderType);
                  const inCart = cart.find(c => c.id === dish.id);
                  const imgSrc = resolveFastMenuImageUrl(dish.id, dish.imageUrl);

                  return (
                    <button
                      key={dish.id}
                      type="button"
                      disabled={isOut}
                      onClick={() => toggleOrAddFood(dish)}
                      className={`text-left bg-white border rounded-md p-3 transition-colors duration-100 flex flex-col justify-between min-h-[112px] ${
                        isOut
                          ? 'opacity-40 cursor-not-allowed border-zinc-200'
                          : inCart
                            ? 'border-zinc-950 ring-1 ring-zinc-950'
                            : 'border-zinc-200 hover:border-zinc-400'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2 w-full">
                        {imgSrc ? (
                          <img
                            src={imgSrc}
                            alt={dish.englishName || dish.name}
                            className="w-10 h-10 rounded object-cover border border-zinc-200 flex-shrink-0"
                            loading="lazy"
                          />
                        ) : (
                          <div className="w-10 h-10 rounded bg-zinc-100 border border-zinc-200 flex-shrink-0" />
                        )}
                        {isOut ? (
                          <span className="px-1.5 py-0.5 rounded bg-[#FEF2F2] text-[#DC2626] text-[10px] font-medium border border-red-200">
                            Out
                          </span>
                        ) : inCart ? (
                          <span className="px-1.5 py-0.5 rounded bg-zinc-950 text-white text-[11px] font-semibold tabular-nums">
                            {inCart.qty}
                          </span>
                        ) : null}
                      </div>

                      <div className="mt-2.5 w-full">
                        <div className="text-[13px] font-medium text-zinc-950 leading-snug line-clamp-2">
                          {language === 'am' ? dish.name : (dish.englishName || dish.name)}
                        </div>
                        <div className="mt-1 flex items-baseline justify-between">
                          <span className="text-[11px] text-zinc-400 truncate">
                            {dish.category}
                          </span>
                          <span className="text-[13px] font-semibold text-zinc-950 tabular-nums">
                            {formatEtb(effectivePrice)} <span className="text-[11px] font-normal text-zinc-400">ETB</span>
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* RIGHT 32%: FIXED ORDER RAIL */}
          <aside
            ref={orderPanelRef}
            className="w-full lg:w-[32%] lg:min-w-[340px] bg-white border-t lg:border-t-0 lg:border-l border-zinc-200 flex flex-col justify-between"
          >
            <div className="p-4 border-b border-zinc-200 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-zinc-950">Current Order</h2>
                <p className="text-[11px] text-zinc-500 tabular-nums">
                  {cart.reduce((s, i) => s + i.qty, 0)} items • {totalBoxesInOrder} boxes
                </p>
              </div>
              {cart.length > 0 && (
                <button
                  type="button"
                  onClick={clearCurrentOrder}
                  className="h-8 px-2.5 rounded-md border border-zinc-200 text-xs font-medium text-zinc-600 hover:text-[#DC2626] hover:border-red-200"
                >
                  Clear
                </button>
              )}
            </div>

            {/* Cart Line Items */}
            <div className="flex-1 overflow-y-auto divide-y divide-zinc-200 px-4">
              {cart.length === 0 ? (
                <div className="py-16 text-center text-xs text-zinc-400">
                  Select items from the menu to start an order.
                </div>
              ) : (
                cart.map((item) => {
                  const unitPrice = getDishEffectivePrice(item, orderType);
                  return (
                    <div key={item.id} className="py-3 flex items-center justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="text-[13px] font-medium text-zinc-950 truncate">
                          {language === 'am' ? item.name : (item.englishName || item.name)}
                        </div>
                        <div className="text-[11px] text-zinc-500 tabular-nums">
                          {formatEtb(unitPrice)} ETB
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => updateCartQty(item.id, -1)}
                          className="w-10 h-10 rounded-md border border-zinc-200 hover:bg-zinc-100 flex items-center justify-center text-zinc-700"
                        >
                          <Minus className="w-4 h-4" strokeWidth={1.5} />
                        </button>
                        <span className="w-7 text-center text-sm font-semibold tabular-nums text-zinc-950">
                          {item.qty}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateCartQty(item.id, 1)}
                          className="w-10 h-10 rounded-md border border-zinc-200 hover:bg-zinc-100 flex items-center justify-center text-zinc-700"
                        >
                          <Plus className="w-4 h-4" strokeWidth={1.5} />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeDishFromCart(item.id)}
                          className="w-9 h-10 rounded-md text-zinc-400 hover:text-[#DC2626] flex items-center justify-center"
                        >
                          <Trash2 className="w-4 h-4" strokeWidth={1.5} />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Inline Checkout Controls (1-Tap Submit) */}
            <div className="p-4 border-t border-zinc-200 bg-neutral-50 space-y-3">
              {/* Service: Takeaway | Home */}
              <div className="grid grid-cols-2 gap-1 bg-zinc-100 p-0.5 rounded-md border border-zinc-200">
                {['Takeaway', 'Home'].map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setOrderType(mode)}
                    className={`h-9 rounded text-xs font-medium transition-colors duration-100 ${
                      orderType === mode ? 'bg-white text-zinc-950 border border-zinc-200' : 'text-zinc-600'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>

              {/* Waiter Selector */}
              <div className="flex items-center gap-1.5">
                <select
                  value={selectedWaiter}
                  onChange={(e) => setSelectedWaiter(e.target.value)}
                  className="flex-1 h-10 px-2.5 rounded-md bg-white border border-zinc-200 text-xs font-medium text-zinc-950 outline-none focus:border-zinc-950"
                >
                  {waitersList.map((w) => (
                    <option key={w.fullName} value={w.fullName}>
                      {w.fullName}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => setShowAddWaiter(!showAddWaiter)}
                  className="h-10 px-2.5 rounded-md bg-white border border-zinc-200 text-xs font-medium text-zinc-700 hover:bg-zinc-100"
                >
                  + Waiter
                </button>
              </div>

              {showAddWaiter && (
                <form
                  onSubmit={(e) => {
                    handleAddCustomWaiter(e);
                    setShowAddWaiter(false);
                  }}
                  className="flex gap-1.5"
                >
                  <input
                    type="text"
                    value={customWaiterName}
                    onChange={(e) => setCustomWaiterName(e.target.value)}
                    placeholder="Waiter name"
                    className="flex-1 h-9 px-2.5 rounded-md bg-white border border-zinc-200 text-xs outline-none focus:border-zinc-950"
                  />
                  <button
                    type="submit"
                    className="h-9 px-3 rounded-md bg-zinc-950 text-white text-xs font-medium"
                  >
                    Save
                  </button>
                </form>
              )}

              {isBeu && (
                <input
                  type="text"
                  value={beuOrderId}
                  onChange={(e) => setBeuOrderId(e.target.value)}
                  placeholder="BEU Order ID (optional)"
                  className="w-full h-10 px-2.5 rounded-md bg-white border border-zinc-200 text-xs text-zinc-950 outline-none focus:border-zinc-950"
                />
              )}

              {/* Payment Method Selector */}
              <div className={`grid gap-1 ${isBeu ? 'grid-cols-1' : 'grid-cols-4'}`}>
                {paymentOptions.map((pm) => (
                  <button
                    key={pm}
                    type="button"
                    onClick={() => setPaymentMethod(pm)}
                    className={`h-9 px-1.5 rounded-md text-[11px] font-medium border truncate transition-colors duration-100 ${
                      effectivePayment === pm
                        ? 'bg-zinc-950 text-white border-zinc-950'
                        : 'bg-white text-zinc-700 border-zinc-200 hover:border-zinc-300'
                    }`}
                  >
                    {pm === 'CBE Birr' ? 'CBE' : pm === 'BEU Account' ? 'BEU' : pm}
                  </button>
                ))}
              </div>

              {/* 1-Tap Charge CTA */}
              <button
                type="button"
                disabled={cart.length === 0}
                onClick={() => handleFinalSubmit(effectivePayment)}
                className="w-full h-12 rounded-md bg-zinc-950 hover:bg-zinc-800 disabled:opacity-40 text-white text-sm font-semibold tabular-nums transition-colors duration-100"
              >
                Charge {formatEtb(totalSubtotal)} ETB
              </button>
            </div>
          </aside>
        </div>
      ) : (
        /* ORDERS TAB */
        <div className="flex-1 p-4 max-w-6xl w-full mx-auto">
          <div className="bg-white border border-zinc-200 rounded-md overflow-hidden">
            <table className="erp-table">
              <thead>
                <tr>
                  <th className="text-left">Order</th>
                  <th className="text-left">Shift</th>
                  <th className="text-left">Waiter</th>
                  <th className="text-left">Payment</th>
                  <th className="text-right">Boxes</th>
                  <th className="text-right">Total</th>
                  <th className="text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {todayOrders.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="text-center py-12 text-zinc-500">
                      No orders recorded for {orderEthDate.formatted}.
                    </td>
                  </tr>
                ) : (
                  todayOrders.map((order) => {
                    const isVoided = String(order.status || '').toLowerCase().includes('void') || String(order.status || '').toLowerCase().includes('cancel');
                    return (
                      <tr
                        key={order.id}
                        onClick={() => setInspectOrder(order)}
                        className={`cursor-pointer ${isVoided ? 'opacity-50' : ''}`}
                      >
                        <td className="font-medium tabular-nums">#{String(order.id).slice(-6).toUpperCase()}</td>
                        <td className="text-zinc-600">{order.shift}</td>
                        <td>{order.waiterName || 'Counter'}</td>
                        <td className="text-zinc-600">{order.paymentMethod}</td>
                        <td className="text-right tabular-nums">{order.boxesCount || 0}</td>
                        <td className="text-right font-medium tabular-nums">
                          {formatEtb(order.totalAmount)} <span className="text-[11px] font-normal text-zinc-400">ETB</span>
                        </td>
                        <td className="text-right" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            onClick={() => handleToggleOrderStatus(order.id)}
                            className="px-2 h-7 rounded border border-zinc-200 text-[11px] font-medium text-zinc-700 hover:bg-zinc-100 mr-1"
                          >
                            {isVoided ? 'Voided' : 'Served'}
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Slide-over Order Detail Drawer */}
      <Drawer
        open={Boolean(inspectOrder)}
        onClose={() => setInspectOrder(null)}
        title={inspectOrder ? `Order #${String(inspectOrder.id).slice(-6).toUpperCase()}` : ''}
        subtitle={inspectOrder ? `${inspectOrder.ethiopianDate} • ${inspectOrder.shift}` : ''}
        footer={
          inspectOrder && onVoidOrder ? (
            <ConfirmButton
              label="Void Order"
              confirmLabel="Click again to void"
              onConfirm={() => {
                onVoidOrder(inspectOrder.id);
                setInspectOrder(null);
              }}
            />
          ) : null
        }
      >
        {inspectOrder && (
          <div className="space-y-4">
            <div className="border border-zinc-200 rounded-md divide-y divide-zinc-200">
              {(inspectOrder.items || []).map((it, idx) => (
                <div key={idx} className="px-3 py-2.5 flex items-center justify-between text-[13px]">
                  <div>
                    <span className="font-medium text-zinc-950 tabular-nums mr-2">{it.qty}x</span>
                    <span className="text-zinc-800">{it.name}</span>
                  </div>
                  <span className="tabular-nums font-medium text-zinc-950">
                    {formatEtb(Number(it.price || 0) * Number(it.qty || 1))} <span className="text-[11px] text-zinc-400">ETB</span>
                  </span>
                </div>
              ))}
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-zinc-200 text-sm font-semibold">
              <span>Total ({inspectOrder.paymentMethod})</span>
              <span className="tabular-nums">
                {formatEtb(inspectOrder.totalAmount)} <span className="text-[11px] font-normal text-zinc-400">ETB</span>
              </span>
            </div>
            {inspectOrder.channel === 'BEU Delivery' && getOrderBeuMetrics(inspectOrder).deductionAmount > 0 && (
              <p className="text-xs text-zinc-500 tabular-nums">
                Normal {formatEtb(getOrderBeuMetrics(inspectOrder).normalSubtotal)} ETB • -15% BEU ({formatEtb(getOrderBeuMetrics(inspectOrder).deductionAmount)} ETB)
              </p>
            )}
          </div>
        )}
      </Drawer>
    </div>
  );
}
