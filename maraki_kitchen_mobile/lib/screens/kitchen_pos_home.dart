import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:uuid/uuid.dart';
import '../models/kitchen_order.dart';
import '../services/app_translations.dart';
import '../services/ethiopian_date_helper.dart';
import '../services/supabase_service.dart';

class KitchenPosHome extends StatefulWidget {
  final String language;
  final bool isDark;
  final VoidCallback onToggleLanguage;
  final VoidCallback onToggleTheme;
  final VoidCallback onLogout;

  const KitchenPosHome({
    super.key,
    required this.language,
    required this.isDark,
    required this.onToggleLanguage,
    required this.onToggleTheme,
    required this.onLogout,
  });

  @override
  State<KitchenPosHome> createState() => _KitchenPosHomeState();
}

class _KitchenPosHomeState extends State<KitchenPosHome> {
  List<MenuItem> _menu = [];
  List<WaiterOption> _waiters = [];
  List<KitchenOrder> _orders = [];
  bool _isLoading = true;

  String _activeTab = 'menu'; // 'menu' | 'today'
  String _activeCategory = 'All';
  String _searchQuery = '';
  DateTime _selectedGregorianDate = DateTime.now();

  // Order state
  final Map<String, int> _cart = {};
  String _orderType = 'Takeaway'; // 'Takeaway' | 'Home'
  String _shiftType = 'Day'; // 'Day' | 'Night' | 'BEU'
  String _selectedWaiter = '';
  final TextEditingController _beuOrderIdCtrl = TextEditingController();
  final TextEditingController _customWaiterCtrl = TextEditingController();

  String tr(String key) => AppTranslations.tr(widget.language, key);

  @override
  void initState() {
    super.initState();
    _shiftType = EthiopianDateHelper.getShiftNow();
    _loadData();
  }

  @override
  void dispose() {
    _beuOrderIdCtrl.dispose();
    _customWaiterCtrl.dispose();
    super.dispose();
  }

  Future<void> _loadData() async {
    setState(() => _isLoading = true);
    await SupabaseService.syncPendingOutbox();
    final results = await Future.wait([
      SupabaseService.fetchMenu(),
      SupabaseService.fetchWaiters(),
      SupabaseService.fetchOrders(),
    ]);

    if (!mounted) return;
    final menu = results[0] as List<MenuItem>;
    final waiters = results[1] as List<WaiterOption>;
    final orders = results[2] as List<KitchenOrder>;

    setState(() {
      _menu = menu.where((m) => !m.isJuice).toList();
      _waiters = waiters;
      _orders = orders;
      if (waiters.isNotEmpty && _selectedWaiter.isEmpty) {
        _selectedWaiter = _shiftType == 'Night' && waiters.length > 1
            ? waiters[1].fullName
            : waiters[0].fullName;
      }
      _isLoading = false;
    });
  }

  String get _ethiopianDateFormatted =>
      EthiopianDateHelper.toEthiopianDateString(_selectedGregorianDate);

  double _roundPrice(double val) => (val * 100).roundToDouble() / 100;

  double _getEffectivePrice(MenuItem dish) {
    if (_shiftType == 'BEU' && !dish.isJuice) {
      return _roundPrice(dish.price * 0.85);
    }
    if (_orderType == 'Home') {
      if (dish.homePrice != null && dish.homePrice! > 0) {
        return dish.homePrice!;
      }
      if (dish.price == 320) return 300;
    }
    return dish.price;
  }

  bool _matchesCategory(MenuItem d, String catId) {
    if (catId == 'All') return true;
    if (catId == 'Juices') return d.isJuice;
    return d.category == catId;
  }

  List<MenuItem> get _filteredDishes {
    final q = _searchQuery.trim().toLowerCase();
    return _menu.where((d) {
      if (!_matchesCategory(d, _activeCategory)) return false;
      if (q.isNotEmpty) {
        final hay = '${d.name} ${d.englishName} ${d.category}'.toLowerCase();
        if (!hay.contains(q)) return false;
      }
      return true;
    }).toList();
  }

  int get _cartTotalQty => _cart.values.fold(0, (s, q) => s + q);

  double get _cartSubtotal {
    double sum = 0;
    _cart.forEach((id, qty) {
      final dish = _menu.firstWhere((m) => m.id == id, orElse: () => _menu.first);
      sum += _getEffectivePrice(dish) * qty;
    });
    return _roundPrice(sum);
  }

  int get _boxesInOrder {
    if (_orderType == 'Home') return 0;
    int boxes = 0;
    _cart.forEach((id, qty) {
      final dish = _menu.firstWhere((m) => m.id == id, orElse: () => _menu.first);
      if (!dish.isJuice) boxes += qty;
    });
    return boxes;
  }

  int get _cupsInOrder {
    int cups = 0;
    _cart.forEach((id, qty) {
      final dish = _menu.firstWhere((m) => m.id == id, orElse: () => _menu.first);
      if (dish.isJuice) cups += qty;
    });
    return cups;
  }

  List<KitchenOrder> get _todayOrders {
    final targetEth = _ethiopianDateFormatted;
    return _orders.where((o) => o.ethiopianDate == targetEth).toList();
  }

  void _updateQty(String dishId, int delta) {
    setState(() {
      final next = (_cart[dishId] ?? 0) + delta;
      if (next <= 0) {
        _cart.remove(dishId);
      } else {
        _cart[dishId] = next;
      }
    });
  }

  void _showToast(String msg) {
    if (!mounted) return;
    ScaffoldMessenger.of(context).clearSnackBars();
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        backgroundColor: const Color(0xFF0F172A),
        behavior: SnackBarBehavior.floating,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
        content: Row(
          children: [
            const Icon(Icons.check_circle, color: Color(0xFF34D399), size: 18),
            const SizedBox(width: 8),
            Expanded(
              child: Text(
                msg,
                style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 12, color: Colors.white),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Future<void> _pickDate() async {
    final picked = await showDatePicker(
      context: context,
      initialDate: _selectedGregorianDate,
      firstDate: DateTime(2024),
      lastDate: DateTime(2030),
    );
    if (picked != null) {
      setState(() => _selectedGregorianDate = picked);
    }
  }

  Future<void> _toggleOrderStatus(KitchenOrder order) async {
    final nextStatus = order.isCooked
        ? '🏃 በአስተጋጅ ተወስዷል (Taken by Waiter)'
        : '🍳 በኩሽና ተዘጋጅቷል (Cooked by Chef)';
    setState(() {
      _orders = _orders
          .map((o) => o.id == order.id ? o.copyWith(status: nextStatus) : o)
          .toList();
    });
    await SupabaseService.updateOrderStatus(order.id, nextStatus);
    _showToast(widget.language == 'am' ? 'የምግብ ሁኔታ ተቀይሯል!' : 'Order status updated!');
  }

  Future<void> _submitOrder() async {
    if (_cart.isEmpty) return;

    final isBeu = _shiftType == 'BEU';
    final finalOrderType = isBeu ? 'Takeaway' : _orderType;
    final finalShift = isBeu ? EthiopianDateHelper.getShiftNow() : _shiftType;

    final items = <OrderItem>[];
    _cart.forEach((id, qty) {
      final dish = _menu.firstWhere((m) => m.id == id);
      final isFoodBeu = isBeu && !dish.isJuice;
      final normalPrice = dish.price;
      final soldPrice = isFoodBeu
          ? _roundPrice(normalPrice * 0.85)
          : (finalOrderType == 'Home' && dish.homePrice != null && dish.homePrice! > 0
              ? dish.homePrice!
              : (finalOrderType == 'Home' && normalPrice == 320 ? 300.0 : normalPrice));

      items.add(OrderItem(
        id: dish.id,
        name: dish.name,
        englishName: dish.englishName,
        price: soldPrice,
        normalPrice: isFoodBeu ? normalPrice : soldPrice,
        basePrice: normalPrice,
        homePrice: dish.homePrice,
        beuDeductionPerUnit: isFoodBeu ? _roundPrice(normalPrice - soldPrice) : 0,
        beuDeductionPct: isFoodBeu ? 15 : 0,
        isBeuItem: isFoodBeu,
        qty: qty,
        containerType: dish.containerType,
        itemType: dish.itemType,
      ));
    });

    final totalAmt = _roundPrice(items.fold(0.0, (s, i) => s + i.subtotal));
    final cupsUsed = items.where((i) => i.isCup).fold(0, (s, i) => s + i.qty);
    final boxesUsed = finalOrderType == 'Home'
        ? 0
        : items.where((i) => !i.isCup).fold(0, (s, i) => s + i.qty);

    final waiterName = _customWaiterCtrl.text.trim().isNotEmpty
        ? _customWaiterCtrl.text.trim()
        : (isBeu ? 'የቢዩ አሽከርካሪ (BEU Driver)' : _selectedWaiter);

    final order = KitchenOrder(
      id: 'ord-${DateTime.now().millisecondsSinceEpoch}-${const Uuid().v4().substring(0, 4)}',
      shift: finalShift,
      staffName: 'Chef Mobile',
      waiterName: waiterName,
      ethiopianDate: _ethiopianDateFormatted,
      channel: isBeu ? 'BEU Delivery' : 'In-Store',
      orderType: finalOrderType,
      beuOrderId: isBeu && _beuOrderIdCtrl.text.trim().isNotEmpty
          ? _beuOrderIdCtrl.text.trim()
          : null,
      paymentMethod: isBeu ? 'BEU Account' : 'Kitchen Dispatch',
      totalAmount: totalAmt,
      cupsUsed: cupsUsed,
      boxesUsed: boxesUsed,
      items: items,
      status: '🍳 በኩሽና ተዘጋጅቷል (Cooked by Chef)',
      createdAt: DateTime.now(),
    );

    final synced = await SupabaseService.saveOrder(order);

    if (!mounted) return;
    setState(() {
      _orders.insert(0, order);
      _cart.clear();
      _beuOrderIdCtrl.clear();
      _customWaiterCtrl.clear();
      _orderType = 'Takeaway';
      _shiftType = EthiopianDateHelper.getShiftNow();
    });

    _showToast(
      synced
          ? '${tr('orderSubmittedTitle')} • ${totalAmt.toStringAsFixed(0)} ETB'
          : 'Saved locally (offline) — ${totalAmt.toStringAsFixed(0)} ETB',
    );
  }

  void _openCheckoutModal() {
    int modalStep = 1;
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) {
        return StatefulBuilder(
          builder: (ctx, setModalState) {
            final bg = widget.isDark ? const Color(0xFF0F172A) : Colors.white;
            final cardBg = widget.isDark ? const Color(0xFF1E293B) : const Color(0xFFF8FAFC);
            final border = widget.isDark ? const Color(0xFF334155) : const Color(0xFFE2E8F0);
            final textPrimary = widget.isDark ? Colors.white : const Color(0xFF0F172A);
            final textSub = widget.isDark ? const Color(0xFF94A3B8) : const Color(0xFF64748B);

            final stepTitle = modalStep == 1
                ? tr('chooseServiceTitle')
                : (modalStep == 2 ? tr('chooseShiftTitle') : tr('chooseWaiterTitle'));
            final stepSub = modalStep == 1
                ? tr('chooseServiceSub')
                : (modalStep == 2 ? tr('chooseShiftSub') : tr('chooseWaiterSub'));

            return DraggableScrollableSheet(
              initialChildSize: 0.85,
              minChildSize: 0.55,
              maxChildSize: 0.95,
              builder: (_, scrollCtrl) => Container(
                decoration: BoxDecoration(
                  color: bg,
                  borderRadius: const BorderRadius.vertical(top: Radius.circular(28)),
                  border: Border.all(color: border),
                ),
                child: Column(
                  children: [
                    // Header
                    Container(
                      padding: const EdgeInsets.fromLTRB(20, 16, 12, 14),
                      decoration: BoxDecoration(
                        color: cardBg,
                        borderRadius: const BorderRadius.vertical(top: Radius.circular(28)),
                        border: Border(bottom: BorderSide(color: border)),
                      ),
                      child: Row(
                        children: [
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  stepTitle,
                                  style: TextStyle(fontWeight: FontWeight.w900, fontSize: 16, color: textPrimary),
                                ),
                                const SizedBox(height: 2),
                                Text(
                                  stepSub,
                                  style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: textSub),
                                ),
                              ],
                            ),
                          ),
                          IconButton(
                            onPressed: () => Navigator.pop(ctx),
                            icon: Icon(Icons.close, color: textSub),
                          ),
                        ],
                      ),
                    ),

                    // 3-Step Pills
                    Padding(
                      padding: const EdgeInsets.fromLTRB(16, 12, 16, 6),
                      child: Row(
                        children: [
                          _buildModalStepPill(1, '1. ${tr('serviceType')}', modalStep, border, textSub),
                          const SizedBox(width: 6),
                          _buildModalStepPill(2, '2. ${tr('shift')}', modalStep, border, textSub),
                          const SizedBox(width: 6),
                          _buildModalStepPill(3, '3. ${tr('waiter')}', modalStep, border, textSub),
                        ],
                      ),
                    ),

                    // Body
                    Expanded(
                      child: ListView(
                        controller: scrollCtrl,
                        padding: const EdgeInsets.all(16),
                        children: [
                          if (modalStep == 1) ...[
                            // Cart Review Strip
                            if (_cart.isNotEmpty) ...[
                              Row(
                                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                children: [
                                  Text(
                                    '${tr('currentOrder')} ($_cartTotalQty ${tr('itemsCount')})',
                                    style: TextStyle(fontSize: 12, fontWeight: FontWeight.w900, color: textPrimary),
                                  ),
                                  TextButton(
                                    onPressed: () {
                                      setState(() => _cart.clear());
                                      Navigator.pop(ctx);
                                    },
                                    child: Text(
                                      tr('clearOrder'),
                                      style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: Colors.redAccent),
                                    ),
                                  ),
                                ],
                              ),
                              ..._cart.entries.map((entry) {
                                final dish = _menu.firstWhere((m) => m.id == entry.key);
                                final unitP = _getEffectivePrice(dish);
                                final title = widget.language == 'en' ? dish.englishName : dish.name;
                                return Container(
                                  margin: const EdgeInsets.only(bottom: 6),
                                  padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
                                  decoration: BoxDecoration(
                                    color: cardBg,
                                    borderRadius: BorderRadius.circular(14),
                                    border: Border.all(color: border),
                                  ),
                                  child: Row(
                                    children: [
                                      Expanded(
                                        child: Column(
                                          crossAxisAlignment: CrossAxisAlignment.start,
                                          children: [
                                            Text(title, style: TextStyle(fontSize: 12, fontWeight: FontWeight.w900, color: textPrimary)),
                                            Text(
                                              '${(unitP * entry.value).toStringAsFixed(0)} ETB (${unitP.toStringAsFixed(0)})',
                                              style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: Color(0xFF059669)),
                                            ),
                                          ],
                                        ),
                                      ),
                                      IconButton(
                                        visualDensity: VisualDensity.compact,
                                        onPressed: () {
                                          _updateQty(dish.id, -1);
                                          setModalState(() {});
                                          if (_cart.isEmpty) Navigator.pop(ctx);
                                        },
                                        icon: Icon(Icons.remove_circle_outline, size: 18, color: textSub),
                                      ),
                                      Text('${entry.value}', style: TextStyle(fontWeight: FontWeight.w900, color: textPrimary)),
                                      IconButton(
                                        visualDensity: VisualDensity.compact,
                                        onPressed: () {
                                          _updateQty(dish.id, 1);
                                          setModalState(() {});
                                        },
                                        icon: const Icon(Icons.add_circle_outline, size: 18, color: Color(0xFF059669)),
                                      ),
                                    ],
                                  ),
                                );
                              }),
                              const SizedBox(height: 12),
                            ],

                            // Service Cards: Takeaway vs Home
                            Row(
                              children: [
                                Expanded(
                                  child: _buildChoiceCard(
                                    selected: _orderType == 'Takeaway',
                                    icon: Icons.inventory_2_outlined,
                                    title: tr('takeaway'),
                                    subtitle: tr('takeawayBox'),
                                    cardBg: cardBg,
                                    border: border,
                                    textPrimary: textPrimary,
                                    textSub: textSub,
                                    onTap: () {
                                      setState(() => _orderType = 'Takeaway');
                                      setModalState(() {});
                                    },
                                  ),
                                ),
                                const SizedBox(width: 10),
                                Expanded(
                                  child: _buildChoiceCard(
                                    selected: _orderType == 'Home',
                                    icon: Icons.home_outlined,
                                    title: tr('homeDineIn'),
                                    subtitle: tr('dineInHome'),
                                    cardBg: cardBg,
                                    border: border,
                                    textPrimary: textPrimary,
                                    textSub: textSub,
                                    onTap: () {
                                      setState(() {
                                        _orderType = 'Home';
                                        if (_shiftType == 'BEU') _shiftType = 'Day';
                                      });
                                      setModalState(() {});
                                    },
                                  ),
                                ),
                              ],
                            ),
                            const SizedBox(height: 12),
                            Container(
                              padding: const EdgeInsets.all(14),
                              decoration: BoxDecoration(
                                color: cardBg,
                                borderRadius: BorderRadius.circular(16),
                                border: Border.all(color: border),
                              ),
                              child: Row(
                                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                children: [
                                  Text(
                                    '${tr('boxesOut')}: $_boxesInOrder • 🥤 $_cupsInOrder',
                                    style: TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: textSub),
                                  ),
                                  Text(
                                    '${_cartSubtotal.toStringAsFixed(0)} ETB',
                                    style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w900, color: Color(0xFF059669)),
                                  ),
                                ],
                              ),
                            ),
                          ] else if (modalStep == 2) ...[
                            Row(
                              children: [
                                Expanded(
                                  child: _buildShiftChoiceCard(
                                    selected: _shiftType == 'Day',
                                    icon: Icons.wb_sunny_outlined,
                                    label: tr('dayShift'),
                                    accent: const Color(0xFF059669),
                                    cardBg: cardBg,
                                    border: border,
                                    textPrimary: textPrimary,
                                    onTap: () {
                                      setState(() => _shiftType = 'Day');
                                      setModalState(() {});
                                    },
                                  ),
                                ),
                                const SizedBox(width: 8),
                                Expanded(
                                  child: _buildShiftChoiceCard(
                                    selected: _shiftType == 'Night',
                                    icon: Icons.nightlight_outlined,
                                    label: tr('nightShift'),
                                    accent: const Color(0xFF059669),
                                    cardBg: cardBg,
                                    border: border,
                                    textPrimary: textPrimary,
                                    onTap: () {
                                      setState(() => _shiftType = 'Night');
                                      setModalState(() {});
                                    },
                                  ),
                                ),
                                const SizedBox(width: 8),
                                Expanded(
                                  child: _buildShiftChoiceCard(
                                    selected: _shiftType == 'BEU',
                                    icon: Icons.local_shipping_outlined,
                                    label: tr('beuDelivery'),
                                    accent: Colors.teal,
                                    cardBg: cardBg,
                                    border: border,
                                    textPrimary: textPrimary,
                                    onTap: () {
                                      setState(() {
                                        _shiftType = 'BEU';
                                        _orderType = 'Takeaway';
                                      });
                                      setModalState(() {});
                                    },
                                  ),
                                ),
                              ],
                            ),
                            if (_shiftType == 'BEU') ...[
                              const SizedBox(height: 12),
                              TextField(
                                controller: _beuOrderIdCtrl,
                                style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: textPrimary),
                                decoration: InputDecoration(
                                  hintText: tr('beuOrderIdPlaceholder'),
                                  hintStyle: TextStyle(color: textSub, fontSize: 12),
                                  filled: true,
                                  fillColor: Colors.teal.withValues(alpha: 0.08),
                                  border: OutlineInputBorder(
                                    borderRadius: BorderRadius.circular(14),
                                    borderSide: BorderSide(color: Colors.teal.shade300),
                                  ),
                                ),
                              ),
                            ],
                          ] else ...[
                            // Step 3: Waiter Grid
                            GridView.builder(
                              shrinkWrap: true,
                              physics: const NeverScrollableScrollPhysics(),
                              gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                                crossAxisCount: 2,
                                childAspectRatio: 2.3,
                                crossAxisSpacing: 8,
                                mainAxisSpacing: 8,
                              ),
                              itemCount: _waiters.length,
                              itemBuilder: (_, idx) {
                                final w = _waiters[idx];
                                final isSel = _selectedWaiter == w.fullName && _customWaiterCtrl.text.trim().isEmpty;
                                final label = widget.language == 'en' ? w.english : w.amharic;
                                return InkWell(
                                  borderRadius: BorderRadius.circular(14),
                                  onTap: () {
                                    setState(() {
                                      _selectedWaiter = w.fullName;
                                      _customWaiterCtrl.clear();
                                    });
                                    setModalState(() {});
                                  },
                                  child: Container(
                                    padding: const EdgeInsets.symmetric(horizontal: 10),
                                    decoration: BoxDecoration(
                                      color: isSel ? const Color(0xFF059669).withValues(alpha: 0.12) : cardBg,
                                      borderRadius: BorderRadius.circular(14),
                                      border: Border.all(
                                        color: isSel ? const Color(0xFF059669) : border,
                                        width: isSel ? 2 : 1,
                                      ),
                                    ),
                                    child: Row(
                                      children: [
                                        Icon(
                                          Icons.person_outline,
                                          size: 18,
                                          color: isSel ? const Color(0xFF059669) : textSub,
                                        ),
                                        const SizedBox(width: 8),
                                        Expanded(
                                          child: Text(
                                            label,
                                            maxLines: 1,
                                            overflow: TextOverflow.ellipsis,
                                            style: TextStyle(fontSize: 12, fontWeight: FontWeight.w900, color: textPrimary),
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                                );
                              },
                            ),
                            const SizedBox(height: 12),
                            Row(
                              children: [
                                Expanded(
                                  child: TextField(
                                    controller: _customWaiterCtrl,
                                    onChanged: (_) => setModalState(() {}),
                                    style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: textPrimary),
                                    decoration: InputDecoration(
                                      isDense: true,
                                      hintText: tr('customWaiterPlaceholder'),
                                      hintStyle: TextStyle(color: textSub, fontSize: 12),
                                      filled: true,
                                      fillColor: cardBg,
                                      border: OutlineInputBorder(
                                        borderRadius: BorderRadius.circular(12),
                                        borderSide: BorderSide(color: border),
                                      ),
                                    ),
                                  ),
                                ),
                                if (_customWaiterCtrl.text.trim().isNotEmpty) ...[
                                  const SizedBox(width: 8),
                                  ElevatedButton(
                                    style: ElevatedButton.styleFrom(
                                      backgroundColor: const Color(0xFF059669),
                                      foregroundColor: Colors.white,
                                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                                    ),
                                    onPressed: () async {
                                      final name = _customWaiterCtrl.text.trim();
                                      if (name.isEmpty) return;
                                      final newW = WaiterOption(fullName: name, amharic: name, english: name);
                                      setState(() {
                                        if (!_waiters.any((w) => w.fullName == name)) {
                                          _waiters.add(newW);
                                        }
                                        _selectedWaiter = name;
                                        _customWaiterCtrl.clear();
                                      });
                                      setModalState(() {});
                                      await SupabaseService.saveWaiters(_waiters);
                                    },
                                    child: Text(tr('saveWaiter'), style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 12)),
                                  ),
                                ],
                              ],
                            ),
                            const SizedBox(height: 14),
                            Container(
                              padding: const EdgeInsets.all(14),
                              decoration: BoxDecoration(
                                color: const Color(0xFF059669).withValues(alpha: 0.1),
                                borderRadius: BorderRadius.circular(16),
                                border: Border.all(color: const Color(0xFF059669).withValues(alpha: 0.3)),
                              ),
                              child: Row(
                                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                children: [
                                  Text(
                                    '${_orderType == 'Home' ? tr('homeDineIn') : tr('takeaway')} • ${_shiftType == 'BEU' ? tr('beuDelivery') : (_shiftType == 'Night' ? tr('nightShift') : tr('dayShift'))}',
                                    style: TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: textPrimary),
                                  ),
                                  Text(
                                    '${_cartSubtotal.toStringAsFixed(0)} ETB',
                                    style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w900, color: Color(0xFF059669)),
                                  ),
                                ],
                              ),
                            ),
                          ],
                        ],
                      ),
                    ),

                    // Footer Navigation
                    Container(
                      padding: const EdgeInsets.fromLTRB(16, 12, 16, 20),
                      decoration: BoxDecoration(
                        color: cardBg,
                        border: Border(top: BorderSide(color: border)),
                      ),
                      child: SafeArea(
                        top: false,
                        child: Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            OutlinedButton.icon(
                              onPressed: () {
                                if (modalStep > 1) {
                                  setModalState(() => modalStep--);
                                } else {
                                  Navigator.pop(ctx);
                                }
                              },
                              icon: Icon(modalStep > 1 ? Icons.arrow_back : Icons.close, size: 16),
                              label: Text(
                                modalStep > 1 ? tr('back') : tr('close'),
                                style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 12),
                              ),
                            ),
                            ElevatedButton.icon(
                              style: ElevatedButton.styleFrom(
                                backgroundColor: const Color(0xFF059669),
                                foregroundColor: Colors.white,
                                padding: const EdgeInsets.symmetric(horizontal: 22, vertical: 12),
                                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                              ),
                              onPressed: () async {
                                if (modalStep < 3) {
                                  setModalState(() => modalStep++);
                                } else {
                                  Navigator.pop(ctx);
                                  await _submitOrder();
                                }
                              },
                              icon: Icon(modalStep == 3 ? Icons.check_circle_outline : Icons.arrow_forward, size: 16),
                              label: Text(
                                modalStep == 3 ? tr('submitOrder') : tr('next'),
                                style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 13),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            );
          },
        );
      },
    );
  }

  Widget _buildModalStepPill(int step, String label, int currentStep, Color border, Color textSub) {
    final isActive = currentStep == step;
    final isDone = currentStep > step;
    return Expanded(
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: 7),
        decoration: BoxDecoration(
          color: isActive
              ? const Color(0xFF059669)
              : (isDone ? const Color(0xFF059669).withValues(alpha: 0.14) : Colors.transparent),
          borderRadius: BorderRadius.circular(10),
          border: Border.all(
            color: isActive
                ? const Color(0xFF059669)
                : (isDone ? const Color(0xFF059669).withValues(alpha: 0.35) : border),
          ),
        ),
        alignment: Alignment.center,
        child: Text(
          label,
          style: TextStyle(
            fontSize: 11,
            fontWeight: FontWeight.w900,
            color: isActive ? Colors.white : (isDone ? const Color(0xFF059669) : textSub),
          ),
        ),
      ),
    );
  }

  Widget _buildChoiceCard({
    required bool selected,
    required IconData icon,
    required String title,
    required String subtitle,
    required Color cardBg,
    required Color border,
    required Color textPrimary,
    required Color textSub,
    required VoidCallback onTap,
  }) {
    return InkWell(
      borderRadius: BorderRadius.circular(18),
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(
          color: selected ? const Color(0xFF059669).withValues(alpha: 0.1) : cardBg,
          borderRadius: BorderRadius.circular(18),
          border: Border.all(
            color: selected ? const Color(0xFF059669) : border,
            width: selected ? 2 : 1,
          ),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Container(
              width: 38,
              height: 38,
              decoration: BoxDecoration(
                color: const Color(0xFF059669).withValues(alpha: 0.14),
                borderRadius: BorderRadius.circular(12),
              ),
              child: Icon(icon, color: const Color(0xFF059669), size: 20),
            ),
            const SizedBox(height: 10),
            Text(title, style: TextStyle(fontWeight: FontWeight.w900, fontSize: 14, color: textPrimary)),
            Text(subtitle, style: TextStyle(fontWeight: FontWeight.w600, fontSize: 11, color: textSub)),
          ],
        ),
      ),
    );
  }

  Widget _buildShiftChoiceCard({
    required bool selected,
    required IconData icon,
    required String label,
    required Color accent,
    required Color cardBg,
    required Color border,
    required Color textPrimary,
    required VoidCallback onTap,
  }) {
    return InkWell(
      borderRadius: BorderRadius.circular(16),
      onTap: onTap,
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: 16, horizontal: 8),
        decoration: BoxDecoration(
          color: selected ? accent.withValues(alpha: 0.12) : cardBg,
          borderRadius: BorderRadius.circular(16),
          border: Border.all(color: selected ? accent : border, width: selected ? 2 : 1),
        ),
        child: Column(
          children: [
            Container(
              width: 42,
              height: 42,
              decoration: BoxDecoration(
                color: accent.withValues(alpha: 0.14),
                borderRadius: BorderRadius.circular(14),
              ),
              child: Icon(icon, color: accent, size: 22),
            ),
            const SizedBox(height: 8),
            Text(label, style: TextStyle(fontWeight: FontWeight.w900, fontSize: 13, color: textPrimary)),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final bg = widget.isDark ? const Color(0xFF020617) : const Color(0xFFF8FAFC);
    final cardBg = widget.isDark ? const Color(0xFF0F172A) : Colors.white;
    final surface = widget.isDark ? const Color(0xFF1E293B) : const Color(0xFFF1F5F9);
    final border = widget.isDark ? const Color(0xFF1E293B) : const Color(0xFFE2E8F0);
    final textPrimary = widget.isDark ? Colors.white : const Color(0xFF0F172A);
    final textSub = widget.isDark ? const Color(0xFF94A3B8) : const Color(0xFF64748B);

    final todayOrders = _todayOrders;
    final screenWidth = MediaQuery.of(context).size.width;
    final isWideHeader = screenWidth >= 860;

    return Scaffold(
      backgroundColor: bg,
      body: SafeArea(
        child: Column(
          children: [
            // ==============================================================
            // HEADER (Exact 1:1 match of Web Chef Header)
            // ==============================================================
            Container(
              decoration: BoxDecoration(
                color: cardBg,
                border: Border(bottom: BorderSide(color: border)),
              ),
              child: Center(
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 1280),
                  child: Column(
                    children: [
                      Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                        child: Row(
                          children: [
                            // Left: Brand Lockup
                            Container(
                              width: 40,
                              height: 40,
                              decoration: BoxDecoration(
                                color: const Color(0xFF059669),
                                borderRadius: BorderRadius.circular(12),
                              ),
                              child: const Icon(Icons.soup_kitchen_rounded, color: Colors.white, size: 22),
                            ),
                            const SizedBox(width: 10),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Row(
                                    children: [
                                      Text(
                                        'MARAKI',
                                        style: TextStyle(fontWeight: FontWeight.w900, fontSize: 16, color: textPrimary),
                                      ),
                                      const SizedBox(width: 6),
                                      Container(
                                        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
                                        decoration: BoxDecoration(
                                          color: const Color(0xFF059669).withValues(alpha: 0.14),
                                          borderRadius: BorderRadius.circular(12),
                                        ),
                                        child: Text(
                                          tr('kitchenStation'),
                                          style: const TextStyle(fontSize: 9, fontWeight: FontWeight.w900, color: Color(0xFF059669)),
                                        ),
                                      ),
                                    ],
                                  ),
                                  Text(
                                    tr('kitchenSubtitle'),
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: textSub),
                                  ),
                                ],
                              ),
                            ),

                            // Center (Wide): Inline Tabs + Date Pill
                            if (isWideHeader) ...[
                              Container(
                                padding: const EdgeInsets.all(4),
                                decoration: BoxDecoration(
                                  color: surface,
                                  borderRadius: BorderRadius.circular(12),
                                  border: Border.all(color: border),
                                ),
                                child: Row(
                                  children: [
                                    InkWell(
                                      borderRadius: BorderRadius.circular(9),
                                      onTap: () => setState(() => _activeTab = 'menu'),
                                      child: Container(
                                        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                                        decoration: BoxDecoration(
                                          color: _activeTab == 'menu' ? cardBg : Colors.transparent,
                                          borderRadius: BorderRadius.circular(9),
                                        ),
                                        child: Row(
                                          children: [
                                            Icon(Icons.restaurant_menu, size: 14, color: _activeTab == 'menu' ? const Color(0xFF059669) : textSub),
                                            const SizedBox(width: 6),
                                            Text(
                                              tr('menuAndOrder'),
                                              style: TextStyle(
                                                fontSize: 12,
                                                fontWeight: FontWeight.w900,
                                                color: _activeTab == 'menu' ? const Color(0xFF059669) : textSub,
                                              ),
                                            ),
                                          ],
                                        ),
                                      ),
                                    ),
                                    const SizedBox(width: 4),
                                    InkWell(
                                      borderRadius: BorderRadius.circular(9),
                                      onTap: () => setState(() => _activeTab = 'today'),
                                      child: Container(
                                        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                                        decoration: BoxDecoration(
                                          color: _activeTab == 'today' ? cardBg : Colors.transparent,
                                          borderRadius: BorderRadius.circular(9),
                                        ),
                                        child: Row(
                                          children: [
                                            Icon(Icons.receipt_long, size: 14, color: _activeTab == 'today' ? const Color(0xFF059669) : textSub),
                                            const SizedBox(width: 6),
                                            Text(
                                              tr('todaysOrders'),
                                              style: TextStyle(
                                                fontSize: 12,
                                                fontWeight: FontWeight.w900,
                                                color: _activeTab == 'today' ? const Color(0xFF059669) : textSub,
                                              ),
                                            ),
                                            const SizedBox(width: 6),
                                            Container(
                                              padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 1),
                                              decoration: const BoxDecoration(
                                                color: Color(0xFF059669),
                                                shape: BoxShape.circle,
                                              ),
                                              child: Text(
                                                '${todayOrders.length}',
                                                style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w900, color: Colors.white),
                                              ),
                                            ),
                                          ],
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                              const SizedBox(width: 10),
                            ],

                            // Date Pill
                            InkWell(
                              onTap: _pickDate,
                              borderRadius: BorderRadius.circular(12),
                              child: Container(
                                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 7),
                                decoration: BoxDecoration(
                                  color: surface,
                                  borderRadius: BorderRadius.circular(12),
                                  border: Border.all(color: border),
                                ),
                                child: Row(
                                  children: [
                                    const Icon(Icons.calendar_today, size: 13, color: Color(0xFF059669)),
                                    const SizedBox(width: 6),
                                    if (isWideHeader)
                                      Text(
                                        _ethiopianDateFormatted,
                                        style: TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: textPrimary),
                                      ),
                                    if (isWideHeader) const SizedBox(width: 6),
                                    Container(
                                      padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                                      decoration: BoxDecoration(
                                        color: const Color(0xFF059669).withValues(alpha: 0.14),
                                        borderRadius: BorderRadius.circular(6),
                                      ),
                                      child: Text(
                                        tr('changeDate'),
                                        style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w900, color: Color(0xFF059669)),
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ),
                            const SizedBox(width: 8),

                            // Language Toggle
                            InkWell(
                              onTap: widget.onToggleLanguage,
                              borderRadius: BorderRadius.circular(10),
                              child: Container(
                                padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 7),
                                decoration: BoxDecoration(
                                  color: surface,
                                  borderRadius: BorderRadius.circular(10),
                                  border: Border.all(color: border),
                                ),
                                child: Row(
                                  children: [
                                    const Icon(Icons.language, size: 14, color: Color(0xFF059669)),
                                    const SizedBox(width: 4),
                                    Text(
                                      widget.language == 'en' ? 'EN' : 'አማ',
                                      style: TextStyle(fontSize: 11, fontWeight: FontWeight.w900, color: textPrimary),
                                    ),
                                  ],
                                ),
                              ),
                            ),
                            const SizedBox(width: 6),
                            // Theme Toggle
                            InkWell(
                              onTap: widget.onToggleTheme,
                              borderRadius: BorderRadius.circular(10),
                              child: Container(
                                padding: const EdgeInsets.all(7),
                                decoration: BoxDecoration(
                                  color: surface,
                                  borderRadius: BorderRadius.circular(10),
                                  border: Border.all(color: border),
                                ),
                                child: Icon(
                                  widget.isDark ? Icons.wb_sunny_rounded : Icons.nightlight_round,
                                  size: 16,
                                  color: widget.isDark ? Colors.amber : textSub,
                                ),
                              ),
                            ),
                            const SizedBox(width: 6),
                            // Logout
                            InkWell(
                              onTap: widget.onLogout,
                              borderRadius: BorderRadius.circular(10),
                              child: Container(
                                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 7),
                                decoration: BoxDecoration(
                                  color: const Color(0xFF059669),
                                  borderRadius: BorderRadius.circular(10),
                                ),
                                child: Row(
                                  children: [
                                    const Icon(Icons.logout, size: 14, color: Colors.white),
                                    const SizedBox(width: 4),
                                    Text(
                                      tr('logout'),
                                      style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w900, color: Colors.white),
                                    ),
                                  ],
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),

                      // Mobile Sub-Nav Tabs (< 860px)
                      if (!isWideHeader)
                        Padding(
                          padding: const EdgeInsets.fromLTRB(12, 2, 12, 10),
                          child: Row(
                            children: [
                              Expanded(
                                child: InkWell(
                                  borderRadius: BorderRadius.circular(12),
                                  onTap: () => setState(() => _activeTab = 'menu'),
                                  child: Container(
                                    padding: const EdgeInsets.symmetric(vertical: 9),
                                    decoration: BoxDecoration(
                                      color: _activeTab == 'menu' ? const Color(0xFF059669) : surface,
                                      borderRadius: BorderRadius.circular(12),
                                      border: Border.all(color: _activeTab == 'menu' ? const Color(0xFF059669) : border),
                                    ),
                                    child: Row(
                                      mainAxisAlignment: MainAxisAlignment.center,
                                      children: [
                                        Icon(Icons.restaurant_menu, size: 14, color: _activeTab == 'menu' ? Colors.white : textSub),
                                        const SizedBox(width: 6),
                                        Text(
                                          tr('menuAndOrder'),
                                          style: TextStyle(fontSize: 12, fontWeight: FontWeight.w900, color: _activeTab == 'menu' ? Colors.white : textPrimary),
                                        ),
                                      ],
                                    ),
                                  ),
                                ),
                              ),
                              const SizedBox(width: 8),
                              Expanded(
                                child: InkWell(
                                  borderRadius: BorderRadius.circular(12),
                                  onTap: () => setState(() => _activeTab = 'today'),
                                  child: Container(
                                    padding: const EdgeInsets.symmetric(vertical: 9),
                                    decoration: BoxDecoration(
                                      color: _activeTab == 'today' ? const Color(0xFF059669) : surface,
                                      borderRadius: BorderRadius.circular(12),
                                      border: Border.all(color: _activeTab == 'today' ? const Color(0xFF059669) : border),
                                    ),
                                    child: Row(
                                      mainAxisAlignment: MainAxisAlignment.center,
                                      children: [
                                        Icon(Icons.receipt_long, size: 14, color: _activeTab == 'today' ? Colors.white : textSub),
                                        const SizedBox(width: 6),
                                        Text(
                                          '${tr('todaysOrders')} (${todayOrders.length})',
                                          style: TextStyle(fontSize: 12, fontWeight: FontWeight.w900, color: _activeTab == 'today' ? Colors.white : textPrimary),
                                        ),
                                      ],
                                    ),
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                    ],
                  ),
                ),
              ),
            ),

            // ==============================================================
            // MAIN BODY (Centered 1280px max width matching web!)
            // ==============================================================
            Expanded(
              child: Center(
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 1280),
                  child: _isLoading
                      ? const Center(child: CircularProgressIndicator(color: Color(0xFF059669)))
                      : _activeTab == 'menu'
                          ? _buildMenuTab(cardBg, surface, border, textPrimary, textSub, todayOrders)
                          : _buildTodayTab(cardBg, surface, border, textPrimary, textSub, todayOrders),
                ),
              ),
            ),
          ],
        ),
      ),

      // Mobile Floating Bottom Cart Bar (only on narrow screens when cart is non-empty)
      bottomNavigationBar: _activeTab == 'menu' &&
              _cart.isNotEmpty &&
              MediaQuery.of(context).size.width < 920
          ? Container(
              padding: const EdgeInsets.fromLTRB(14, 8, 14, 14),
              color: bg,
              child: SafeArea(
                top: false,
                child: ElevatedButton(
                  style: ElevatedButton.styleFrom(
                    backgroundColor: const Color(0xFF059669),
                    foregroundColor: Colors.white,
                    padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 14),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18)),
                    elevation: 6,
                  ),
                  onPressed: _openCheckoutModal,
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Row(
                        children: [
                          const Icon(Icons.receipt_long, size: 18),
                          const SizedBox(width: 8),
                          Text(
                            '${tr('completeOrder')} ($_cartTotalQty)',
                            style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 13),
                          ),
                        ],
                      ),
                      Row(
                        children: [
                          Text(
                            '${_cartSubtotal.toStringAsFixed(0)} ETB',
                            style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 14),
                          ),
                          const SizedBox(width: 6),
                          const Icon(Icons.arrow_forward, size: 16),
                        ],
                      ),
                    ],
                  ),
                ),
              ),
            )
          : null,
    );
  }

  Widget _buildMenuTab(
    Color cardBg,
    Color surface,
    Color border,
    Color textPrimary,
    Color textSub,
    List<KitchenOrder> todayOrders,
  ) {
    final cats = [
      {'id': 'All', 'label': tr('catAll'), 'icon': Icons.grid_view_rounded},
      {'id': 'Salad', 'label': tr('catSalad'), 'icon': Icons.eco_outlined},
      {'id': 'Pasta & Rice', 'label': tr('catPasta'), 'icon': Icons.restaurant_outlined},
      {'id': 'Eggs & Firfir', 'label': tr('catEggs'), 'icon': Icons.egg_outlined},
      {'id': 'Sandwiches', 'label': tr('catSandwiches'), 'icon': Icons.lunch_dining_outlined},
    ];

    final dishes = _filteredDishes;
    final isWide = MediaQuery.of(context).size.width >= 920;

    final menuColumn = ListView(
      padding: const EdgeInsets.all(12),
      children: [
        // Search & Category Card
        Container(
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(
            color: cardBg,
            borderRadius: BorderRadius.circular(18),
            border: Border.all(color: border),
          ),
          child: Column(
            children: [
              TextField(
                onChanged: (v) => setState(() => _searchQuery = v),
                style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: textPrimary),
                decoration: InputDecoration(
                  isDense: true,
                  hintText: tr('searchFood'),
                  hintStyle: TextStyle(color: textSub, fontSize: 12),
                  prefixIcon: Icon(Icons.search, size: 18, color: textSub),
                  filled: true,
                  fillColor: surface,
                  border: OutlineInputBorder(
                    borderRadius: BorderRadius.circular(12),
                    borderSide: BorderSide(color: border),
                  ),
                  enabledBorder: OutlineInputBorder(
                    borderRadius: BorderRadius.circular(12),
                    borderSide: BorderSide(color: border),
                  ),
                ),
              ),
              const SizedBox(height: 10),
              SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                child: Row(
                  children: cats.map((c) {
                    final id = c['id'] as String;
                    final count = _menu.where((d) => _matchesCategory(d, id)).length;
                    final active = _activeCategory == id;
                    return Padding(
                      padding: const EdgeInsets.only(right: 6),
                      child: InkWell(
                        borderRadius: BorderRadius.circular(12),
                        onTap: () => setState(() => _activeCategory = id),
                        child: Container(
                          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 7),
                          decoration: BoxDecoration(
                            color: active ? const Color(0xFF059669) : surface,
                            borderRadius: BorderRadius.circular(12),
                            border: Border.all(color: active ? const Color(0xFF059669) : border),
                          ),
                          child: Row(
                            children: [
                              Icon(
                                c['icon'] as IconData,
                                size: 14,
                                color: active ? Colors.white : const Color(0xFF059669),
                              ),
                              const SizedBox(width: 5),
                              Text(
                                c['label'] as String,
                                style: TextStyle(
                                  fontSize: 11,
                                  fontWeight: FontWeight.w800,
                                  color: active ? Colors.white : textPrimary,
                                ),
                              ),
                              const SizedBox(width: 5),
                              Container(
                                padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 1),
                                decoration: BoxDecoration(
                                  color: active ? Colors.white24 : border,
                                  borderRadius: BorderRadius.circular(6),
                                ),
                                child: Text(
                                  '$count',
                                  style: TextStyle(
                                    fontSize: 10,
                                    fontWeight: FontWeight.w900,
                                    color: active ? Colors.white : textSub,
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    );
                  }).toList(),
                ),
              ),
            ],
          ),
        ),

        const SizedBox(height: 12),

        if (dishes.isEmpty)
          Container(
            padding: const EdgeInsets.all(32),
            decoration: BoxDecoration(
              color: cardBg,
              borderRadius: BorderRadius.circular(18),
              border: Border.all(color: border),
            ),
            child: Column(
              children: [
                Icon(Icons.restaurant, size: 32, color: textSub),
                const SizedBox(height: 8),
                Text(
                  tr('noMatchingDishes'),
                  style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: textSub),
                ),
              ],
            ),
          )
        else
          LayoutBuilder(
            builder: (context, constraints) {
              final w = constraints.maxWidth;
              final cols = w >= 720 ? 3 : 2;
              return GridView.builder(
                shrinkWrap: true,
                physics: const NeverScrollableScrollPhysics(),
                gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
                  crossAxisCount: cols,
                  mainAxisExtent: 268,
                  crossAxisSpacing: 12,
                  mainAxisSpacing: 12,
                ),
                itemCount: dishes.length,
                itemBuilder: (_, idx) {
                  final dish = dishes[idx];
                  final qty = _cart[dish.id] ?? 0;
                  final effPrice = _getEffectivePrice(dish);
                  final primaryTitle = widget.language == 'en' ? dish.englishName : dish.name;
                  final secondaryTitle = widget.language == 'en' ? dish.name : dish.englishName;
                  final assetPath = dish.localAssetImage;
                  final netUrl = dish.networkImageUrl;

                  return InkWell(
                    borderRadius: BorderRadius.circular(18),
                    onTap: () {
                      if (qty == 0) _updateQty(dish.id, 1);
                    },
                    child: Container(
                      decoration: BoxDecoration(
                        color: cardBg,
                        borderRadius: BorderRadius.circular(18),
                        border: Border.all(
                          color: qty > 0 ? const Color(0xFF059669) : border,
                          width: qty > 0 ? 2 : 1,
                        ),
                      ),
                      clipBehavior: Clip.antiAlias,
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          // Full-Width Dish Image Header (136px matching Web h-36)
                          SizedBox(
                            height: 136,
                            width: double.infinity,
                            child: Stack(
                              fit: StackFit.expand,
                              children: [
                                Container(
                                  decoration: BoxDecoration(
                                    gradient: LinearGradient(
                                      begin: Alignment.topLeft,
                                      end: Alignment.bottomRight,
                                      colors: [
                                        const Color(0xFF059669).withValues(alpha: 0.14),
                                        const Color(0xFF0D9488).withValues(alpha: 0.08),
                                      ],
                                    ),
                                  ),
                                  alignment: Alignment.center,
                                  child: Text(dish.emoji, style: const TextStyle(fontSize: 40)),
                                ),
                                if (assetPath != null)
                                  Image.asset(
                                    assetPath,
                                    fit: BoxFit.cover,
                                    width: double.infinity,
                                    height: double.infinity,
                                    errorBuilder: (_, _, _) => const SizedBox.shrink(),
                                  )
                                else if (netUrl != null)
                                  Image.network(
                                    netUrl,
                                    fit: BoxFit.cover,
                                    width: double.infinity,
                                    height: double.infinity,
                                    errorBuilder: (_, _, _) => const SizedBox.shrink(),
                                  ),
                                // Packaging Badge (Top-Left)
                                Positioned(
                                  top: 8,
                                  left: 8,
                                  child: Container(
                                    padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 3),
                                    decoration: BoxDecoration(
                                      color: const Color(0xFF0F172A).withValues(alpha: 0.78),
                                      borderRadius: BorderRadius.circular(8),
                                      border: Border.all(color: Colors.white24),
                                    ),
                                    child: Text(
                                      _orderType == 'Home' ? '🏠 ${tr('dineInHome')}' : '📦 ${tr('takeawayBox')}',
                                      style: const TextStyle(fontSize: 9, fontWeight: FontWeight.w800, color: Colors.white),
                                    ),
                                  ),
                                ),
                                // Active Quantity Pill (Top-Right)
                                if (qty > 0)
                                  Positioned(
                                    top: 8,
                                    right: 8,
                                    child: Container(
                                      width: 26,
                                      height: 26,
                                      alignment: Alignment.center,
                                      decoration: BoxDecoration(
                                        color: const Color(0xFF059669),
                                        shape: BoxShape.circle,
                                        border: Border.all(color: Colors.white, width: 2),
                                      ),
                                      child: Text(
                                        '$qty',
                                        style: const TextStyle(color: Colors.white, fontSize: 11, fontWeight: FontWeight.w900),
                                      ),
                                    ),
                                  ),
                              ],
                            ),
                          ),

                          // Card Body (Title, English, Description, Divider, Price + Add)
                          Expanded(
                            child: Padding(
                              padding: const EdgeInsets.fromLTRB(10, 8, 10, 8),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                children: [
                                  Column(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    children: [
                                      Text(
                                        primaryTitle,
                                        maxLines: 1,
                                        overflow: TextOverflow.ellipsis,
                                        style: TextStyle(fontWeight: FontWeight.w900, fontSize: 13, color: textPrimary),
                                      ),
                                      if (secondaryTitle != primaryTitle)
                                        Text(
                                          secondaryTitle,
                                          maxLines: 1,
                                          overflow: TextOverflow.ellipsis,
                                          style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w700, color: Color(0xFF059669)),
                                        ),
                                      if (dish.description.isNotEmpty)
                                        Padding(
                                          padding: const EdgeInsets.only(top: 2),
                                          child: Text(
                                            dish.description,
                                            maxLines: 2,
                                            overflow: TextOverflow.ellipsis,
                                            style: TextStyle(fontSize: 10, color: textSub, height: 1.2),
                                          ),
                                        ),
                                    ],
                                  ),

                                  Container(
                                    padding: const EdgeInsets.only(top: 6),
                                    decoration: BoxDecoration(
                                      border: Border(top: BorderSide(color: border)),
                                    ),
                                    child: Row(
                                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                      children: [
                                        Text(
                                          '${effPrice.toStringAsFixed(0)} ETB',
                                          style: TextStyle(fontWeight: FontWeight.w900, fontSize: 13, color: textPrimary),
                                        ),
                                        if (qty > 0)
                                          Row(
                                            children: [
                                              GestureDetector(
                                                onTap: () => _updateQty(dish.id, -1),
                                                child: Container(
                                                  width: 24,
                                                  height: 24,
                                                  decoration: BoxDecoration(color: surface, borderRadius: BorderRadius.circular(7)),
                                                  child: Icon(Icons.remove, size: 13, color: textPrimary),
                                                ),
                                              ),
                                              Padding(
                                                padding: const EdgeInsets.symmetric(horizontal: 5),
                                                child: Text('$qty', style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 12, color: Color(0xFF059669))),
                                              ),
                                              GestureDetector(
                                                onTap: () => _updateQty(dish.id, 1),
                                                child: Container(
                                                  width: 24,
                                                  height: 24,
                                                  decoration: BoxDecoration(color: const Color(0xFF059669), borderRadius: BorderRadius.circular(7)),
                                                  child: const Icon(Icons.add, size: 13, color: Colors.white),
                                                ),
                                              ),
                                            ],
                                          )
                                        else
                                          GestureDetector(
                                            onTap: () => _updateQty(dish.id, 1),
                                            child: Container(
                                              padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 5),
                                              decoration: BoxDecoration(
                                                color: const Color(0xFF059669).withValues(alpha: 0.12),
                                                borderRadius: BorderRadius.circular(9),
                                                border: Border.all(color: const Color(0xFF059669).withValues(alpha: 0.25)),
                                              ),
                                              child: Text(
                                                '+ ${tr('add')}',
                                                style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w900, color: Color(0xFF059669)),
                                              ),
                                            ),
                                          ),
                                      ],
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  );
                },
              );
            },
          ),
      ],
    );

    if (!isWide) {
      return RefreshIndicator(
        onRefresh: _loadData,
        color: const Color(0xFF059669),
        child: menuColumn,
      );
    }

    // Wide Desktop/Tablet Split-Screen (8 cols menu + 4 cols Order Ticket Panel)
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Expanded(
          flex: 8,
          child: RefreshIndicator(
            onRefresh: _loadData,
            color: const Color(0xFF059669),
            child: menuColumn,
          ),
        ),
        SizedBox(
          width: 340,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(0, 12, 12, 12),
            child: _buildOrderTicketPanel(cardBg, surface, border, textPrimary, textSub),
          ),
        ),
      ],
    );
  }

  Widget _buildOrderTicketPanel(
    Color cardBg,
    Color surface,
    Color border,
    Color textPrimary,
    Color textSub,
  ) {
    return Container(
      decoration: BoxDecoration(
        color: cardBg,
        borderRadius: BorderRadius.circular(24),
        border: Border.all(color: border),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.05),
            blurRadius: 14,
            offset: const Offset(0, 4),
          ),
        ],
      ),
      clipBehavior: Clip.antiAlias,
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          // Header
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
            decoration: BoxDecoration(
              color: surface,
              border: Border(bottom: BorderSide(color: border)),
            ),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                Row(
                  children: [
                    Container(
                      width: 34,
                      height: 34,
                      decoration: BoxDecoration(
                        color: const Color(0xFF059669).withValues(alpha: 0.14),
                        borderRadius: BorderRadius.circular(10),
                      ),
                      child: const Icon(Icons.receipt_long, color: Color(0xFF059669), size: 18),
                    ),
                    const SizedBox(width: 10),
                    Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(tr('currentOrder'), style: TextStyle(fontWeight: FontWeight.w900, fontSize: 13, color: textPrimary)),
                        Text('$_cartTotalQty ${tr('itemsCount')}', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: textSub)),
                      ],
                    ),
                  ],
                ),
                if (_cart.isNotEmpty)
                  TextButton(
                    onPressed: () => setState(() => _cart.clear()),
                    child: Text(tr('clearOrder'), style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: Colors.redAccent)),
                  ),
              ],
            ),
          ),

          // Items List or Empty State
          if (_cart.isEmpty)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 34, horizontal: 20),
              child: Column(
                children: [
                  Container(
                    width: 48,
                    height: 48,
                    decoration: BoxDecoration(color: surface, borderRadius: BorderRadius.circular(14)),
                    child: Icon(Icons.shopping_bag_outlined, color: textSub, size: 22),
                  ),
                  const SizedBox(height: 10),
                  Text(tr('emptyCartTitle'), style: TextStyle(fontWeight: FontWeight.w900, fontSize: 12, color: textPrimary)),
                  const SizedBox(height: 4),
                  Text(
                    tr('emptyCartHint'),
                    textAlign: TextAlign.center,
                    style: TextStyle(fontSize: 11, color: textSub),
                  ),
                ],
              ),
            )
          else
            ConstrainedBox(
              constraints: const BoxConstraints(maxHeight: 280),
              child: ListView(
                shrinkWrap: true,
                padding: const EdgeInsets.all(12),
                children: _cart.entries.map((entry) {
                  final dish = _menu.firstWhere((m) => m.id == entry.key);
                  final unitP = _getEffectivePrice(dish);
                  final title = widget.language == 'en' ? dish.englishName : dish.name;
                  return Container(
                    margin: const EdgeInsets.only(bottom: 8),
                    padding: const EdgeInsets.all(10),
                    decoration: BoxDecoration(
                      color: surface,
                      borderRadius: BorderRadius.circular(14),
                      border: Border.all(color: border),
                    ),
                    child: Row(
                      children: [
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(title, maxLines: 1, overflow: TextOverflow.ellipsis, style: TextStyle(fontSize: 12, fontWeight: FontWeight.w900, color: textPrimary)),
                              Text('${(unitP * entry.value).toStringAsFixed(0)} ETB (${unitP.toStringAsFixed(0)})', style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: Color(0xFF059669))),
                            ],
                          ),
                        ),
                        IconButton(
                          visualDensity: VisualDensity.compact,
                          onPressed: () => _updateQty(dish.id, -1),
                          icon: Icon(Icons.remove_circle_outline, size: 17, color: textSub),
                        ),
                        Text('${entry.value}', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 12, color: textPrimary)),
                        IconButton(
                          visualDensity: VisualDensity.compact,
                          onPressed: () => _updateQty(dish.id, 1),
                          icon: const Icon(Icons.add_circle_outline, size: 17, color: Color(0xFF059669)),
                        ),
                      ],
                    ),
                  );
                }).toList(),
              ),
            ),

          // Footer Total + Add Order Button
          Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: surface,
              border: Border(top: BorderSide(color: border)),
            ),
            child: Column(
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text(tr('totalAmount'), style: TextStyle(fontWeight: FontWeight.w900, fontSize: 13, color: textPrimary)),
                    Text(
                      '${_cartSubtotal.toStringAsFixed(0)} ETB',
                      style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 20, color: Color(0xFF059669)),
                    ),
                  ],
                ),
                const SizedBox(height: 10),
                SizedBox(
                  width: double.infinity,
                  child: ElevatedButton.icon(
                    style: ElevatedButton.styleFrom(
                      backgroundColor: const Color(0xFF059669),
                      foregroundColor: Colors.white,
                      disabledBackgroundColor: border,
                      padding: const EdgeInsets.symmetric(vertical: 14),
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                    ),
                    onPressed: _cart.isEmpty ? null : _openCheckoutModal,
                    icon: const Icon(Icons.arrow_forward, size: 16),
                    label: Text(tr('completeOrder'), style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 13)),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildTodayTab(
    Color cardBg,
    Color surface,
    Color border,
    Color textPrimary,
    Color textSub,
    List<KitchenOrder> todayOrders,
  ) {
    int totalDishes = 0;
    int totalBoxes = 0;
    double totalSales = 0;
    final breakdown = <String, Map<String, dynamic>>{};

    for (final o in todayOrders) {
      totalBoxes += o.boxesUsed;
      totalSales += o.totalAmount;
      for (final it in o.items) {
        totalDishes += it.qty;
        final existing = breakdown[it.id] ?? {
          'name': it.name,
          'englishName': it.englishName,
          'qty': 0,
        };
        existing['qty'] = (existing['qty'] as int) + it.qty;
        breakdown[it.id] = existing;
      }
    }

    final isWide = MediaQuery.of(context).size.width >= 900;

    return RefreshIndicator(
      onRefresh: _loadData,
      color: const Color(0xFF059669),
      child: ListView(
        padding: const EdgeInsets.all(14),
        children: [
          // 4 KPI Cards (4-in-row on wide, 2x2 on phone)
          GridView.count(
            crossAxisCount: isWide ? 4 : 2,
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            crossAxisSpacing: 12,
            mainAxisSpacing: 12,
            mainAxisExtent: 88,
            children: [
              _buildKpiCard(tr('ordersCountLabel'), '${todayOrders.length}', Icons.receipt_long, cardBg, border, textPrimary, textSub),
              _buildKpiCard(tr('dishesPreparedLabel'), '$totalDishes', Icons.restaurant, cardBg, border, textPrimary, textSub),
              _buildKpiCard(tr('boxesUsedLabel'), '$totalBoxes', Icons.inventory_2_outlined, cardBg, border, textPrimary, textSub),
              _buildKpiCard(tr('salesTodayLabel'), '${totalSales.toStringAsFixed(0)} ETB', Icons.account_balance_wallet_outlined, cardBg, border, const Color(0xFF059669), textSub),
            ],
          ),

          const SizedBox(height: 12),

          // Today's Ordered Dishes Summary
          Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: cardBg,
              borderRadius: BorderRadius.circular(18),
              border: Border.all(color: border),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  '🔥 ${tr('dishBreakdownTitle')}',
                  style: TextStyle(fontSize: 12, fontWeight: FontWeight.w900, color: textPrimary),
                ),
                const SizedBox(height: 10),
                if (breakdown.isEmpty)
                  Text(tr('noOrdersToday'), style: TextStyle(fontSize: 11, color: textSub, fontWeight: FontWeight.w600))
                else
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: breakdown.values.map((item) {
                      final label = widget.language == 'en' ? item['englishName'] : item['name'];
                      return Container(
                        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 7),
                        decoration: BoxDecoration(
                          color: surface,
                          borderRadius: BorderRadius.circular(12),
                          border: Border.all(color: border),
                        ),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Text(
                              '$label',
                              style: TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: textPrimary),
                            ),
                            const SizedBox(width: 8),
                            Container(
                              padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
                              decoration: BoxDecoration(
                                color: const Color(0xFF059669),
                                borderRadius: BorderRadius.circular(7),
                              ),
                              child: Text(
                                '${item['qty']}×',
                                style: const TextStyle(fontSize: 10, fontWeight: FontWeight.w900, color: Colors.white),
                              ),
                            ),
                          ],
                        ),
                      );
                    }).toList(),
                  ),
              ],
            ),
          ),

          const SizedBox(height: 12),

          // Order Feed
          if (todayOrders.isEmpty)
            Container(
              padding: const EdgeInsets.all(28),
              decoration: BoxDecoration(
                color: cardBg,
                borderRadius: BorderRadius.circular(18),
                border: Border.all(color: border),
              ),
              child: Center(
                child: Text(tr('noOrdersToday'), style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: textSub)),
              ),
            )
          else
            ...todayOrders.map((order) {
              final timeStr = DateFormat('hh:mm a').format(order.createdAt.toLocal());
              return Container(
                margin: const EdgeInsets.only(bottom: 10),
                padding: const EdgeInsets.all(14),
                decoration: BoxDecoration(
                  color: cardBg,
                  borderRadius: BorderRadius.circular(18),
                  border: Border.all(color: border),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Text(
                          '🕒 $timeStr',
                          style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: textSub),
                        ),
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                          decoration: BoxDecoration(
                            color: order.isBeu
                                ? Colors.teal.withValues(alpha: 0.14)
                                : const Color(0xFF059669).withValues(alpha: 0.12),
                            borderRadius: BorderRadius.circular(8),
                          ),
                          child: Text(
                            order.isBeu
                                ? '🛵 BEU'
                                : (order.isHome ? '🏠 ${tr('homeDineIn')}' : '📦 ${tr('takeaway')}'),
                            style: TextStyle(
                              fontSize: 10,
                              fontWeight: FontWeight.w900,
                              color: order.isBeu ? Colors.teal : const Color(0xFF059669),
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    ...order.items.map((it) {
                      final title = widget.language == 'en' ? it.englishName : it.name;
                      return Padding(
                        padding: const EdgeInsets.only(bottom: 3),
                        child: Text(
                          '${it.qty}× $title',
                          style: TextStyle(fontSize: 12, fontWeight: FontWeight.w800, color: textPrimary),
                        ),
                      );
                    }),
                    Divider(color: border, height: 18),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Expanded(
                          child: Text(
                            '👤 ${order.waiterName.isNotEmpty ? order.waiterName : "-"} • ${order.totalAmount.toStringAsFixed(0)} ETB',
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: textSub),
                          ),
                        ),
                        InkWell(
                          borderRadius: BorderRadius.circular(10),
                          onTap: () => _toggleOrderStatus(order),
                          child: Container(
                            padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                            decoration: BoxDecoration(
                              color: order.isCooked
                                  ? Colors.amber.withValues(alpha: 0.16)
                                  : const Color(0xFF059669).withValues(alpha: 0.15),
                              borderRadius: BorderRadius.circular(10),
                              border: Border.all(
                                color: order.isCooked ? Colors.amber.shade600 : const Color(0xFF059669),
                              ),
                            ),
                            child: Text(
                              order.isCooked ? tr('cookedStatus') : tr('takenStatus'),
                              style: TextStyle(
                                fontSize: 10,
                                fontWeight: FontWeight.w900,
                                color: order.isCooked ? Colors.amber.shade800 : const Color(0xFF059669),
                              ),
                            ),
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              );
            }),
        ],
      ),
    );
  }

  Widget _buildKpiCard(
    String label,
    String value,
    IconData icon,
    Color cardBg,
    Color border,
    Color valueColor,
    Color textSub,
  ) {
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: cardBg,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Expanded(
                child: Text(
                  label,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: textSub),
                ),
              ),
              Icon(icon, size: 15, color: const Color(0xFF059669)),
            ],
          ),
          Text(
            value,
            style: TextStyle(fontSize: 18, fontWeight: FontWeight.w900, color: valueColor),
          ),
        ],
      ),
    );
  }
}
