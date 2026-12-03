import 'dart:async';
import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../models/kitchen_models.dart';
import '../services/supabase_service.dart';
import '../utils/beu_helpers.dart';
import '../utils/ethiopian_date.dart';
import '../utils/i18n.dart';
import '../widgets/kitchen_modals.dart';

class KitchenPosScreen extends StatefulWidget {
  final bool isAmharic;
  final bool isDark;
  final VoidCallback onToggleLanguage;
  final VoidCallback onToggleTheme;
  final VoidCallback onLock;
  final ValueChanged<String>? onChefPinSynced;

  const KitchenPosScreen({
    super.key,
    required this.isAmharic,
    required this.isDark,
    required this.onToggleLanguage,
    required this.onToggleTheme,
    required this.onLock,
    this.onChefPinSynced,
  });

  @override
  State<KitchenPosScreen> createState() => _KitchenPosScreenState();
}

class _KitchenPosScreenState extends State<KitchenPosScreen> {
  int _tabIndex = 0; // 0: Menu & Order, 1: Today's Orders
  String _selectedCategory = 'All';
  String _searchQuery = '';
  String _orderType = 'Takeaway';
  String _shiftType = getCurrentBusinessShift();
  bool _manualShiftOverride = false;

  EthiopianDate _ethDate = getTodayEthiopianDate();
  List<MenuItemModel> _menu = List.of(defaultFoodMenu);
  List<WaiterModel> _waiters = List.of(defaultWaiters);
  List<OrderModel> _orders = [];
  List<CartItemModel> _cart = [];

  Map<String, dynamic> _chefBoxDailyMap = {};
  List<dynamic> _boxPurchases = [];
  List<dynamic> _boxManualIssues = [];
  List<dynamic> _settlements = [];
  Map<String, dynamic>? _thresholds;
  int _wasteBoxes = 0;
  int _wasteChofanBoxes = 0;
  int _wasteCups = 0;
  int _legacyStartingBoxes = 0;

  bool _promptedOpeningToday = false;
  Timer? _syncTimer;
  final TextEditingController _searchController = TextEditingController();
  final Set<String> _pendingOrderIds = {};

  @override
  void initState() {
    super.initState();
    _loadLocalCache().then((_) => _syncFromSupabase());
    _syncTimer = Timer.periodic(const Duration(seconds: 20), (_) {
      _syncFromSupabase();
    });
  }

  @override
  void dispose() {
    _syncTimer?.cancel();
    _searchController.dispose();
    super.dispose();
  }

  Future<void> _loadLocalCache() async {
    final prefs = await SharedPreferences.getInstance();
    final boxMapRaw = prefs.getString(KitchenSupabaseService.chefBoxDailyKey);
    if (boxMapRaw != null) {
      try {
        final decoded = jsonDecode(boxMapRaw);
        if (decoded is Map<String, dynamic>) _chefBoxDailyMap = decoded;
      } catch (_) {}
    }
    if (mounted) setState(() {});
  }

  Future<void> _syncFromSupabase() async {
    try {
      final results = await Future.wait([
        KitchenSupabaseService.fetchAllAppState(),
        KitchenSupabaseService.fetchMenuItems(),
        KitchenSupabaseService.fetchOrders(),
      ]);

      final remoteState = results[0] as Map<String, dynamic>?;
      final remoteMenu = results[1] as List<MenuItemModel>?;
      final remoteOrders = results[2] as List<OrderModel>?;

      if (!mounted) return;
      setState(() {
        if (remoteState != null) {
          if (remoteState[KitchenSupabaseService.chefBoxDailyKey] is Map) {
            _chefBoxDailyMap = Map<String, dynamic>.from(
                remoteState[KitchenSupabaseService.chefBoxDailyKey] as Map);
          }
          if (remoteState[KitchenSupabaseService.boxPurchasesKey] is List) {
            _boxPurchases = List<dynamic>.from(
                remoteState[KitchenSupabaseService.boxPurchasesKey] as List);
          }
          if (remoteState[KitchenSupabaseService.boxManualIssuesKey] is List) {
            _boxManualIssues = List<dynamic>.from(
                remoteState[KitchenSupabaseService.boxManualIssuesKey] as List);
          }
          if (remoteState[KitchenSupabaseService.settlementsKey] is List) {
            _settlements = List<dynamic>.from(
                remoteState[KitchenSupabaseService.settlementsKey] as List);
          }
          if (remoteState[KitchenSupabaseService.stockThresholdsKey] is Map) {
            _thresholds = Map<String, dynamic>.from(
                remoteState[KitchenSupabaseService.stockThresholdsKey] as Map);
          }
          _wasteBoxes =
              (remoteState[KitchenSupabaseService.wasteBoxesKey] as num?)?.toInt() ?? 0;
          _wasteChofanBoxes =
              (remoteState[KitchenSupabaseService.wasteChofanBoxesKey] as num?)?.toInt() ?? 0;
          _wasteCups =
              (remoteState[KitchenSupabaseService.wasteCupsKey] as num?)?.toInt() ?? 0;
          _legacyStartingBoxes =
              (remoteState[KitchenSupabaseService.boxStartingStockKey] as num?)?.toInt() ?? 0;

          if (remoteState[KitchenSupabaseService.waitersKey] is List) {
            final wl = (remoteState[KitchenSupabaseService.waitersKey] as List)
                .whereType<Map>()
                .map((m) => WaiterModel.fromMap(Map<String, dynamic>.from(m)))
                .toList();
            if (wl.isNotEmpty) _waiters = wl;
          }
          final pin = remoteState[KitchenSupabaseService.chefPinKey]?.toString();
          if (pin != null && pin.isNotEmpty) {
            widget.onChefPinSynced?.call(pin);
          }
        }
        if (remoteMenu != null && remoteMenu.isNotEmpty) {
          _menu = remoteMenu;
        }
        if (remoteOrders != null) {
          final remoteIds = remoteOrders.map((r) => r.id).toSet();
          final stillPending = _orders
              .where((o) =>
                  _pendingOrderIds.contains(o.id) &&
                  !remoteIds.contains(o.id) &&
                  !remoteIds.contains('ord-${o.id}'))
              .toList();
          _orders = [...stillPending, ...remoteOrders];
        }
        if (!_manualShiftOverride) {
          _shiftType = getCurrentBusinessShift();
        }
      });
    } catch (_) {
      // Fall through to local cache and box opening check
    } finally {
      if (mounted) {
        final boxStatus = _currentBoxStatus;
        if (!boxStatus.isConfirmed && !_promptedOpeningToday) {
          _promptedOpeningToday = true;
          WidgetsBinding.instance.addPostFrameCallback((_) {
            _openStartOfDayDialog(canDismiss: false);
          });
        }
      }
    }
  }

  String get _todayIso => toLocalIsoDate(getBusinessDateTime());

  ChefDailyBoxStatus get _currentBoxStatus =>
      KitchenSupabaseService.computeChefDailyBoxStatus(
        dateIso: _todayIso,
        orders: _orders,
        dailyMap: _chefBoxDailyMap,
      );

  PackagingOverview get _packagingOverview =>
      KitchenSupabaseService.computePackagingOverview(
        orders: _orders,
        purchases: _boxPurchases,
        manualIssues: _boxManualIssues,
        settlements: _settlements,
        wasteBoxes: _wasteBoxes,
        wasteChofanBoxes: _wasteChofanBoxes,
        wasteCups: _wasteCups,
        legacyStartingBoxes: _legacyStartingBoxes,
        thresholds: _thresholds,
      );

  Future<void> _openStartOfDayDialog({required bool canDismiss}) async {
    final pkg = _packagingOverview;
    final boxStatus = _currentBoxStatus;
    final res = await showChefOpeningBoxDialog(
      context: context,
      ethDate: _ethDate,
      canDismiss: canDismiss,
      boxesBought: pkg.boxesBought,
      overallBoxesRemaining: pkg.overallBoxesRemaining,
      isAmharic: widget.isAmharic,
      prevDateIso: boxStatus.prevDateIso,
      suggestedStandard: boxStatus.suggestedOpeningStandardBoxes,
      suggestedChofan: boxStatus.suggestedOpeningChofanBoxes,
    );
    if (res == null) return;
    final std = res['standard'] ?? 0;
    final chofan = res['chofan'] ?? 0;
    final total = std + chofan;
    final existing = _chefBoxDailyMap[_todayIso] is Map
        ? Map<String, dynamic>.from(_chefBoxDailyMap[_todayIso] as Map)
        : <String, dynamic>{};
    final nextMap = Map<String, dynamic>.from(_chefBoxDailyMap);
    nextMap[_todayIso] = {
      ...existing,
      'isoDate': _todayIso,
      'ethDate': _ethDate.formatted,
      'openingStandardBoxes': std,
      'openingChofanBoxes': chofan,
      'openingBoxesInHand': total,
      'openingConfirmedAt': DateTime.now().toIso8601String(),
      'openingConfirmedBy': 'Chef Almaz',
      'receivedToday': existing['receivedToday'] is List ? existing['receivedToday'] : [],
      'lastUpdatedAt': DateTime.now().toIso8601String(),
    };
    setState(() => _chefBoxDailyMap = nextMap);
    await KitchenSupabaseService.saveAppStateImmediate(
        KitchenSupabaseService.chefBoxDailyKey, nextMap);
    _showSnack('✅ Confirmed $std normal + $chofan Chao Fan boxes in hand');
  }

  Future<void> _openReceiveBoxesDialog({int? neededBoxes}) async {
    final status = _currentBoxStatus;
    final pkg = _packagingOverview;
    final res = await showChefReceiveBoxesDialog(
      context: context,
      boxesInHand: status.boxesLeftInHand,
      storageRemaining: pkg.storageBoxesRemaining,
      boxesBought: pkg.boxesBought,
      isAmharic: widget.isAmharic,
      neededBoxes: neededBoxes,
    );
    if (res == null) return;
    final qty = res['qty'] as int;
    final boxType = res['boxType'] as String;
    final note = res['note'] as String;
    final nowIso = DateTime.now().toIso8601String();
    final nowMs = DateTime.now().millisecondsSinceEpoch;

    final existing = _chefBoxDailyMap[_todayIso] is Map
        ? Map<String, dynamic>.from(_chefBoxDailyMap[_todayIso] as Map)
        : <String, dynamic>{
            'isoDate': _todayIso,
            'ethDate': _ethDate.formatted,
            'openingBoxesInHand': 0,
            'openingConfirmedAt': nowIso,
            'receivedToday': [],
          };
    final recList = existing['receivedToday'] is List
        ? List<dynamic>.from(existing['receivedToday'] as List)
        : <dynamic>[];
    recList.add({
      'id': 'chef-box-$nowMs',
      'qty': qty,
      'boxType': boxType,
      'note': note.isEmpty ? 'Received by Chef in Kitchen POS' : note,
      'addedBy': 'Chef Almaz',
      'createdAt': nowIso,
    });

    final nextMap = Map<String, dynamic>.from(_chefBoxDailyMap);
    nextMap[_todayIso] = {
      ...existing,
      'isoDate': _todayIso,
      'ethDate': _ethDate.formatted,
      'receivedToday': recList,
      'lastUpdatedAt': nowIso,
    };

    final nextIssues = [
      {
        'id': 'iss-$nowMs',
        'itemType': boxType,
        'qty': qty,
        'shift': 'Chef POS',
        'note': note.isEmpty ? 'Chef received $qty boxes in Kitchen POS' : note,
        'date': _todayIso,
        'createdAt': nowIso,
      },
      ..._boxManualIssues,
    ];

    setState(() {
      _chefBoxDailyMap = nextMap;
      _boxManualIssues = nextIssues;
    });

    await Future.wait([
      KitchenSupabaseService.saveAppStateImmediate(
          KitchenSupabaseService.chefBoxDailyKey, nextMap),
      KitchenSupabaseService.saveAppStateImmediate(
          KitchenSupabaseService.boxManualIssuesKey, nextIssues),
    ]);
    _showSnack('Added $qty boxes to hand');
  }

  void _addToCart(MenuItemModel dish) {
    setState(() {
      final idx = _cart.indexWhere((c) => c.dish.id == dish.id);
      if (idx >= 0) {
        _cart[idx] = _cart[idx].copyWith(qty: _cart[idx].qty + 1);
      } else {
        _cart.add(CartItemModel(dish: dish, qty: 1));
      }
    });
  }

  void _removeFromCart(String dishId) {
    setState(() {
      _cart.removeWhere((c) => c.dish.id == dishId);
    });
  }

  Future<void> _openCurrentOrderSheet() async {
    final proceed = await showCurrentOrderSheet(
      context: context,
      cart: _cart,
      orderType: _orderType,
      isAmharic: widget.isAmharic,
      onUpdateQty: _updateCartQty,
      onRemoveItem: _removeFromCart,
      onClearCart: () => setState(() => _cart.clear()),
    );
    if (proceed == true && mounted) {
      await _handleCheckout();
    }
  }

  void _updateCartQty(String dishId, int delta) {
    setState(() {
      final idx = _cart.indexWhere((c) => c.dish.id == dishId);
      if (idx < 0) return;
      final next = _cart[idx].qty + delta;
      if (next <= 0) {
        _cart.removeAt(idx);
      } else {
        _cart[idx] = _cart[idx].copyWith(qty: next);
      }
    });
  }

  Future<void> _handleCheckout() async {
    if (_cart.isEmpty) return;
    final defaultWaiter =
        _waiters.isNotEmpty ? _waiters.first.fullName : 'ሀብታሙ (Habtamu)';
    final res = await showCheckoutWizardModal(
      context: context,
      cart: _cart,
      waiters: _waiters,
      initialOrderType: _orderType,
      initialShiftType: _shiftType,
      initialWaiter: defaultWaiter,
      isAmharic: widget.isAmharic,
    );
    if (res == null) return;

    final finalOrderType = res['orderType'] as String;
    final finalShiftType = res['shiftType'] as String;
    final waiter = res['waiter'] as String;
    final beuOrderId = res['beuOrderId'] as String;
    final isBeu = finalShiftType == 'BEU';

    final frozenBoxes = finalOrderType == 'Takeaway'
        ? _cart.fold<int>(0, (s, c) => s + (c.dish.isJuice ? 0 : c.qty))
        : 0;
    final frozenCups =
        _cart.fold<int>(0, (s, c) => s + (c.dish.isJuice ? c.qty : 0));

    final boxStatus = _currentBoxStatus;
    if (frozenBoxes > 0 && boxStatus.boxesLeftInHand < frozenBoxes) {
      _showSnack(
          '⛔ Not enough boxes in hand! Need $frozenBoxes, only ${boxStatus.boxesLeftInHand} left.');
      await _openReceiveBoxesDialog(neededBoxes: frozenBoxes);
      return;
    }

    final pkg = _packagingOverview;
    if (frozenCups > 0 && pkg.cupsBought > 0 && pkg.cupsRemaining < frozenCups) {
      _showSnack(
          '⛔ Juice Cups out of stock! Need $frozenCups, only ${pkg.cupsRemaining} left.');
      return;
    }

    final frozenItems = _cart.map((c) {
      final normalFinal = getDishEffectivePrice(c.dish, finalOrderType);
      final applyBeu = isBeu && isFoodItemForBeu(c.dish);
      final effective = applyBeu ? computeBeuPrice(c.dish.price) : normalFinal;
      return {
        'id': c.dish.id,
        'name': c.dish.name,
        'englishName': c.dish.englishName,
        'category': c.dish.category,
        'containerType': c.dish.containerType,
        'qty': c.qty,
        'price': effective,
        'normalPrice': normalFinal,
        'isBeuItem': applyBeu,
      };
    }).toList();

    final totalAmount = roundPricePrecision(
      frozenItems.fold<double>(
          0, (s, i) => s + ((i['price'] as num) * (i['qty'] as num))),
    );

    final now = DateTime.now();
    final nowUtcIso = now.toUtc().toIso8601String();
    final h = now.hour % 12 == 0 ? 12 : now.hour % 12;
    final m = now.minute.toString().padLeft(2, '0');
    final ap = now.hour >= 12 ? 'PM' : 'AM';

    final order = OrderModel(
      id: 'food-${now.millisecondsSinceEpoch}',
      shift: finalShiftType == 'Night' ? 'Night Shift' : 'Day Shift',
      channel: isBeu
          ? 'BEU Delivery'
          : (finalOrderType == 'Home' ? 'In-Store Home' : 'In-Store Takeaway'),
      orderType: finalOrderType,
      waiterName: waiter,
      status: 'ተዘጋጅቶ ተወስዷል (Cooked & Taken)',
      ethiopianDate: _ethDate.formatted,
      beuOrderId: isBeu ? (beuOrderId.isEmpty ? 'BEU-Direct' : beuOrderId) : null,
      paymentMethod: isBeu ? 'BEU Account' : 'Kitchen Dispatch',
      totalAmount: totalAmount,
      boxesCount: frozenBoxes,
      cupsCount: frozenCups,
      isBeuOrder: isBeu,
      items: frozenItems,
      timestamp: '$h:$m $ap',
      createdAt: nowUtcIso,
    );

    setState(() {
      _pendingOrderIds.add(order.id);
      _orders = [order, ..._orders];
      _cart.clear();
      _searchQuery = '';
      _searchController.clear();
      _selectedCategory = 'All';
      _orderType = finalOrderType;
      _shiftType = finalShiftType;
    });

    final saved = await KitchenSupabaseService.saveOrder(order);
    if (saved) {
      _pendingOrderIds.remove(order.id);
    }
    if (!saved && KitchenSupabaseService.isConfigured && mounted) {
      _showSnack('⚠️ Failed to save order to Supabase (queued offline)');
    }
    if (mounted) {
      await showOrderSuccessDialog(context: context, order: order);
    }
  }

  void _showSnack(String msg) {
    if (!mounted) return;
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(SnackBar(
        content: Text(msg, style: const TextStyle(fontWeight: FontWeight.w700)),
        behavior: SnackBarBehavior.floating,
        duration: const Duration(seconds: 3),
      ));
  }

  @override
  Widget build(BuildContext context) {
    final t = KitchenStrings(widget.isAmharic);
    final isDark = widget.isDark;
    final bg = isDark ? const Color(0xFF09090B) : const Color(0xFFFAFAFA);
    final cardBg = isDark ? const Color(0xFF18181B) : Colors.white;
    final subtleBg = isDark ? const Color(0xFF27272A) : const Color(0xFFF4F4F5);
    final border = isDark ? const Color(0xFF27272A) : const Color(0xFFE4E4E7);
    final textMain = isDark ? Colors.white : const Color(0xFF09090B);
    final textSub = isDark ? const Color(0xFFA1A1AA) : const Color(0xFF71717A);
    final accent = isDark ? Colors.white : const Color(0xFF09090B);
    final accentFg = isDark ? const Color(0xFF09090B) : Colors.white;

    final boxStatus = _currentBoxStatus;
    final pkg = _packagingOverview;
    final todayOrders =
        _orders.where((o) => o.ethiopianDate == _ethDate.formatted).toList();

    final foodItems = _menu.where((m) => m.isAvailable && !m.isJuice).where((m) {
      if (_selectedCategory != 'All' && m.category != _selectedCategory) {
        return false;
      }
      if (_searchQuery.trim().isNotEmpty) {
        final q = _searchQuery.toLowerCase().trim();
        return m.name.toLowerCase().contains(q) ||
            m.englishName.toLowerCase().contains(q);
      }
      return true;
    }).toList();

    final cartQty = _cart.fold<int>(0, (s, c) => s + c.qty);
    final cartTotal = _cart.fold<double>(
      0,
      (s, c) => s + getDishEffectivePrice(c.dish, _orderType) * c.qty,
    );

    return Scaffold(
      backgroundColor: bg,
      appBar: AppBar(
        backgroundColor: cardBg,
        surfaceTintColor: Colors.transparent,
        elevation: 0,
        titleSpacing: 10,
        title: Row(
          children: [
            Container(
              width: 32,
              height: 32,
              decoration: BoxDecoration(
                color: accent,
                borderRadius: BorderRadius.circular(8),
              ),
              child: Icon(Icons.restaurant_rounded, color: accentFg, size: 17),
            ),
            const SizedBox(width: 7),
            Text(
              'MARAKI',
              style: TextStyle(
                fontSize: 15,
                fontWeight: FontWeight.w900,
                color: textMain,
              ),
            ),
            const SizedBox(width: 6),
            Flexible(
              child: InkWell(
                onTap: () async {
                  final next = await showEthiopianDatePickerModal(
                    context: context,
                    current: _ethDate,
                  );
                  if (next != null) setState(() => _ethDate = next);
                },
                borderRadius: BorderRadius.circular(8),
                child: Container(
                  padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 5),
                  decoration: BoxDecoration(
                    color: subtleBg,
                    borderRadius: BorderRadius.circular(8),
                    border: Border.all(color: border),
                  ),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(Icons.calendar_today_rounded, size: 12, color: textMain),
                      const SizedBox(width: 4),
                      Flexible(
                        child: Text(
                          _ethDate.formatted,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(fontSize: 10, fontWeight: FontWeight.w800, color: textMain),
                        ),
                      ),
                      const SizedBox(width: 4),
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 2),
                        decoration: BoxDecoration(
                          color: cardBg,
                          borderRadius: BorderRadius.circular(5),
                          border: Border.all(color: border),
                        ),
                        child: Text(
                          t.changeDate,
                          style: TextStyle(
                            fontSize: 9,
                            fontWeight: FontWeight.w800,
                            color: textMain,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ],
        ),
        actions: [
          IconButton(
            onPressed: widget.onToggleLanguage,
            tooltip: 'EN / አማ',
            padding: EdgeInsets.zero,
            constraints: const BoxConstraints(minWidth: 34, minHeight: 34),
            visualDensity: VisualDensity.compact,
            icon: Text(
              widget.isAmharic ? 'አማ' : 'EN',
              style: TextStyle(
                fontSize: 11,
                fontWeight: FontWeight.w900,
                color: textMain,
              ),
            ),
          ),
          IconButton(
            onPressed: widget.onToggleTheme,
            padding: EdgeInsets.zero,
            constraints: const BoxConstraints(minWidth: 34, minHeight: 34),
            visualDensity: VisualDensity.compact,
            icon: Icon(
              isDark ? Icons.wb_sunny_rounded : Icons.nightlight_round,
              size: 17,
              color: isDark ? Colors.amber : textSub,
            ),
          ),
          IconButton(
            onPressed: widget.onLock,
            tooltip: t.logout,
            padding: const EdgeInsets.only(right: 6),
            constraints: const BoxConstraints(minWidth: 34, minHeight: 34),
            visualDensity: VisualDensity.compact,
            icon: Icon(Icons.lock_outline_rounded, size: 18, color: textMain),
          ),
        ],
      ),
      body: Column(
        children: [
          // Top Sub-Nav: Menu & Order vs Today's Orders
          Container(
            color: cardBg,
            padding: const EdgeInsets.fromLTRB(12, 4, 12, 10),
            child: Row(
              children: [
                Expanded(
                  child: _TabPill(
                    label: t.menuAndOrder,
                    icon: Icons.restaurant_menu_rounded,
                    active: _tabIndex == 0,
                    isDark: isDark,
                    onTap: () => setState(() => _tabIndex = 0),
                  ),
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: _TabPill(
                    label: '${t.todaysOrders} (${todayOrders.length})',
                    icon: Icons.receipt_long_rounded,
                    active: _tabIndex == 1,
                    isDark: isDark,
                    onTap: () => setState(() => _tabIndex = 1),
                  ),
                ),
              ],
            ),
          ),

          // Chef Boxes in Hand & Cup Stock Bar
          Container(
            margin: const EdgeInsets.fromLTRB(12, 10, 12, 4),
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
            decoration: BoxDecoration(
              color: cardBg,
              borderRadius: BorderRadius.circular(10),
              border: Border.all(color: border),
            ),
            child: Row(
              children: [
                Expanded(
                  child: Wrap(
                    spacing: 8,
                    runSpacing: 6,
                    crossAxisAlignment: WrapCrossAlignment.center,
                    children: [
                      Container(
                        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                        decoration: BoxDecoration(
                          color: boxStatus.boxesLeftInHand <= 0
                              ? const Color(0xFFFEF2F2)
                              : boxStatus.boxesLeftInHand <= 10
                                  ? const Color(0xFFFFFBEB)
                                  : subtleBg,
                          borderRadius: BorderRadius.circular(8),
                          border: Border.all(
                            color: boxStatus.boxesLeftInHand <= 0
                                ? const Color(0xFFFECACA)
                                : boxStatus.boxesLeftInHand <= 10
                                    ? const Color(0xFFFDE68A)
                                    : border,
                          ),
                        ),
                        child: Text(
                          widget.isAmharic
                              ? '📦 መደበኛ: ${boxStatus.standardBoxesLeftInHand} · ቻኦ ፋን: ${boxStatus.chofanBoxesLeftInHand}'
                              : '📦 Std: ${boxStatus.standardBoxesLeftInHand} · CF: ${boxStatus.chofanBoxesLeftInHand}',
                          style: TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w800,
                            color: boxStatus.boxesLeftInHand <= 0
                                ? const Color(0xFFDC2626)
                                : boxStatus.boxesLeftInHand <= 10
                                    ? const Color(0xFFB45309)
                                    : textMain,
                          ),
                        ),
                      ),
                      InkWell(
                        onTap: () {
                          setState(() {
                            _manualShiftOverride = true;
                            _shiftType = _shiftType == 'Day'
                                ? 'Night'
                                : (_shiftType == 'Night' ? 'BEU' : 'Day');
                          });
                        },
                        borderRadius: BorderRadius.circular(8),
                        child: Container(
                          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 5),
                          decoration: BoxDecoration(
                            color: subtleBg,
                            borderRadius: BorderRadius.circular(8),
                            border: Border.all(color: border),
                          ),
                          child: Text(
                            _shiftType == 'Night'
                                ? '🌙 Night (6PM–6AM)'
                                : (_shiftType == 'BEU' ? '🛵 BEU' : '☀️ Day (6AM–6PM)'),
                            style: TextStyle(
                              fontSize: 11,
                              fontWeight: FontWeight.w800,
                              color: textMain,
                            ),
                          ),
                        ),
                      ),
                      if (pkg.cupsBought > 0)
                        Container(
                          padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 5),
                          decoration: BoxDecoration(
                            color: pkg.cupsRemaining <= 0
                                ? const Color(0xFFFEF2F2)
                                : subtleBg,
                            borderRadius: BorderRadius.circular(8),
                            border: Border.all(
                              color: pkg.cupsRemaining <= 0
                                  ? const Color(0xFFFECACA)
                                  : border,
                            ),
                          ),
                          child: Text(
                            widget.isAmharic
                                ? '🥤 ኩባያ: ${pkg.cupsRemaining}'
                                : '🥤 Cups: ${pkg.cupsRemaining}',
                            style: TextStyle(
                              fontSize: 11,
                              fontWeight: FontWeight.w800,
                              color: pkg.cupsRemaining <= 0 ? const Color(0xFFDC2626) : textMain,
                            ),
                          ),
                        ),
                    ],
                  ),
                ),
                TextButton(
                  onPressed: () => _openStartOfDayDialog(canDismiss: true),
                  child: Text(
                    widget.isAmharic ? 'አስተካክል' : 'Edit',
                    style: TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: textMain),
                  ),
                ),
                ElevatedButton.icon(
                  style: ElevatedButton.styleFrom(
                    backgroundColor: accent,
                    foregroundColor: accentFg,
                    elevation: 0,
                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
                  ),
                  onPressed: () => _openReceiveBoxesDialog(),
                  icon: const Icon(Icons.add, size: 15),
                  label: Text(
                    widget.isAmharic ? 'ቦክስ ጨምር' : 'Add Box',
                    style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w900),
                  ),
                ),
              ],
            ),
          ),

          // Main Content
          Expanded(
            child: _tabIndex == 0
                ? RefreshIndicator(
                    onRefresh: _syncFromSupabase,
                    child: CustomScrollView(
                      slivers: [
                        SliverToBoxAdapter(
                          child: Padding(
                            padding: const EdgeInsets.fromLTRB(12, 8, 12, 8),
                            child: Column(
                              children: [
                                TextField(
                                  controller: _searchController,
                                  onChanged: (v) => setState(() => _searchQuery = v),
                                  style: TextStyle(color: textMain, fontSize: 13),
                                  decoration: InputDecoration(
                                    hintText: t.searchMenu,
                                    hintStyle: TextStyle(color: textSub, fontSize: 13),
                                    prefixIcon: Icon(Icons.search, size: 18, color: textSub),
                                    suffixIcon: _searchQuery.isNotEmpty
                                        ? IconButton(
                                            icon: Icon(Icons.close, size: 17, color: textSub),
                                            onPressed: () {
                                              _searchController.clear();
                                              setState(() => _searchQuery = '');
                                            },
                                          )
                                        : null,
                                    filled: true,
                                    fillColor: cardBg,
                                    contentPadding: const EdgeInsets.symmetric(vertical: 10),
                                    border: OutlineInputBorder(
                                      borderRadius: BorderRadius.circular(14),
                                      borderSide: BorderSide(color: border),
                                    ),
                                    enabledBorder: OutlineInputBorder(
                                      borderRadius: BorderRadius.circular(14),
                                      borderSide: BorderSide(color: border),
                                    ),
                                  ),
                                ),
                                const SizedBox(height: 8),
                                SizedBox(
                                  height: 36,
                                  child: ListView(
                                    scrollDirection: Axis.horizontal,
                                    children: [
                                      for (final cat in [
                                        ['All', t.catAll],
                                        ['Salad', t.catSalad],
                                        ['Pasta & Rice', t.catPasta],
                                        ['Eggs & Firfir', t.catEggs],
                                        ['Sandwiches', t.catSandwiches],
                                        ['Fresh Fruits / Kurt', widget.isAmharic ? 'ፍራፍሬ / ቁርጥ' : 'Fruits / Kurt'],
                                        ['Fasting / Veggie Meals', widget.isAmharic ? 'የጾም / አትክልት' : 'Fasting / Veggie'],
                                      ])
                                        Padding(
                                          padding: const EdgeInsets.only(right: 6),
                                          child: ChoiceChip(
                                            label: Text(cat[1], style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700)),
                                            selected: _selectedCategory == cat[0],
                                            selectedColor: accent,
                                            backgroundColor: cardBg,
                                            side: BorderSide(color: _selectedCategory == cat[0] ? accent : border),
                                            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
                                            labelStyle: TextStyle(
                                              color: _selectedCategory == cat[0] ? accentFg : textMain,
                                            ),
                                            onSelected: (_) {
                                              if (_searchQuery.isNotEmpty || _searchController.text.isNotEmpty) {
                                                _searchController.clear();
                                              }
                                              setState(() {
                                                _selectedCategory = cat[0];
                                                _searchQuery = '';
                                              });
                                            },
                                          ),
                                        ),
                                    ],
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),
                        SliverPadding(
                          padding: const EdgeInsets.fromLTRB(12, 4, 12, 90),
                          sliver: SliverGrid(
                            gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                              crossAxisCount: 2,
                              mainAxisSpacing: 10,
                              crossAxisSpacing: 10,
                              childAspectRatio: 0.78,
                            ),
                            delegate: SliverChildBuilderDelegate(
                              (ctx, idx) {
                                final dish = foodItems[idx];
                                final inCart = _cart.where((c) => c.dish.id == dish.id).firstOrNull;
                                final price = getDishEffectivePrice(dish, _orderType);
                                return InkWell(
                                  onTap: () => _addToCart(dish),
                                  borderRadius: BorderRadius.circular(10),
                                  child: Container(
                                    decoration: BoxDecoration(
                                      color: cardBg,
                                      borderRadius: BorderRadius.circular(10),
                                      border: Border.all(
                                        color: inCart != null ? accent : border,
                                        width: inCart != null ? 1.5 : 1,
                                      ),
                                    ),
                                    child: Column(
                                      crossAxisAlignment: CrossAxisAlignment.stretch,
                                      children: [
                                        Expanded(
                                          child: ClipRRect(
                                            borderRadius: const BorderRadius.vertical(top: Radius.circular(9)),
                                            child: Stack(
                                              fit: StackFit.expand,
                                              children: [
                                                Image.asset(
                                                  dish.localAssetPath,
                                                  fit: BoxFit.cover,
                                                  errorBuilder: (_, __, ___) => Container(
                                                    color: subtleBg,
                                                    child: Center(
                                                      child: Text(dish.emoji, style: const TextStyle(fontSize: 32)),
                                                    ),
                                                  ),
                                                ),
                                                if (inCart != null)
                                                  Positioned(
                                                    top: 6,
                                                    right: 6,
                                                    child: Container(
                                                      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
                                                      decoration: BoxDecoration(
                                                        color: accent,
                                                        borderRadius: BorderRadius.circular(6),
                                                      ),
                                                      child: Text(
                                                        '${inCart.qty}x',
                                                        style: TextStyle(
                                                          color: accentFg,
                                                          fontSize: 11,
                                                          fontWeight: FontWeight.w900,
                                                        ),
                                                      ),
                                                    ),
                                                  ),
                                              ],
                                            ),
                                          ),
                                        ),
                                        Padding(
                                          padding: const EdgeInsets.all(10),
                                          child: Column(
                                            crossAxisAlignment: CrossAxisAlignment.start,
                                            children: [
                                              Text(
                                                dish.name,
                                                maxLines: 1,
                                                overflow: TextOverflow.ellipsis,
                                                style: TextStyle(fontSize: 13, fontWeight: FontWeight.w900, color: textMain),
                                              ),
                                              Text(
                                                dish.englishName,
                                                maxLines: 1,
                                                overflow: TextOverflow.ellipsis,
                                                style: TextStyle(fontSize: 10, fontWeight: FontWeight.w600, color: textSub),
                                              ),
                                              const SizedBox(height: 6),
                                              Row(
                                                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                                children: [
                                                  Flexible(
                                                    child: RichText(
                                                      maxLines: 1,
                                                      overflow: TextOverflow.ellipsis,
                                                      text: TextSpan(
                                                        children: [
                                                          TextSpan(
                                                            text: formatEtb(price),
                                                            style: TextStyle(
                                                              fontSize: 13,
                                                              fontWeight: FontWeight.w900,
                                                              color: textMain,
                                                            ),
                                                          ),
                                                          TextSpan(
                                                            text: ' ETB',
                                                            style: TextStyle(
                                                              fontSize: 9,
                                                              fontWeight: FontWeight.w700,
                                                              color: textSub,
                                                            ),
                                                          ),
                                                        ],
                                                      ),
                                                    ),
                                                  ),
                                                  if (inCart != null)
                                                    Container(
                                                      padding: const EdgeInsets.all(2),
                                                      decoration: BoxDecoration(
                                                        color: subtleBg,
                                                        borderRadius: BorderRadius.circular(8),
                                                        border: Border.all(color: border),
                                                      ),
                                                      child: Row(
                                                        mainAxisSize: MainAxisSize.min,
                                                        children: [
                                                          InkWell(
                                                            onTap: () => _updateCartQty(dish.id, -1),
                                                            borderRadius: BorderRadius.circular(6),
                                                            child: Container(
                                                              width: 22,
                                                              height: 22,
                                                              decoration: BoxDecoration(
                                                                color: cardBg,
                                                                borderRadius: BorderRadius.circular(6),
                                                              ),
                                                              child: Icon(Icons.remove, size: 13, color: textMain),
                                                            ),
                                                          ),
                                                          Padding(
                                                            padding: const EdgeInsets.symmetric(horizontal: 6),
                                                            child: Text(
                                                              '${inCart.qty}',
                                                              style: TextStyle(
                                                                fontSize: 11,
                                                                fontWeight: FontWeight.w900,
                                                                color: textMain,
                                                              ),
                                                            ),
                                                          ),
                                                          InkWell(
                                                            onTap: () => _updateCartQty(dish.id, 1),
                                                            borderRadius: BorderRadius.circular(6),
                                                            child: Container(
                                                              width: 22,
                                                              height: 22,
                                                              decoration: BoxDecoration(
                                                                color: accent,
                                                                borderRadius: BorderRadius.circular(6),
                                                              ),
                                                              child: Icon(Icons.add, size: 13, color: accentFg),
                                                            ),
                                                          ),
                                                        ],
                                                      ),
                                                    )
                                                  else
                                                    InkWell(
                                                      onTap: () => _addToCart(dish),
                                                      borderRadius: BorderRadius.circular(8),
                                                      child: Container(
                                                        padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 5),
                                                        decoration: BoxDecoration(
                                                          color: subtleBg,
                                                          borderRadius: BorderRadius.circular(8),
                                                          border: Border.all(color: border),
                                                        ),
                                                        child: Row(
                                                          mainAxisSize: MainAxisSize.min,
                                                          children: [
                                                            Icon(Icons.add, size: 13, color: textMain),
                                                            const SizedBox(width: 3),
                                                            Text(
                                                              t.add,
                                                              style: TextStyle(
                                                                fontSize: 11,
                                                                fontWeight: FontWeight.w800,
                                                                color: textMain,
                                                              ),
                                                            ),
                                                          ],
                                                        ),
                                                      ),
                                                    ),
                                                ],
                                              ),
                                            ],
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                                );
                              },
                              childCount: foodItems.length,
                            ),
                          ),
                        ),
                      ],
                    ),
                  )
                : RefreshIndicator(
                    onRefresh: _syncFromSupabase,
                    child: ListView(
                      padding: const EdgeInsets.all(12),
                      children: [
                        Row(
                          children: [
                            Expanded(
                              child: _SummaryCard(
                                label: widget.isAmharic ? 'ትዕዛዞች' : 'Orders',
                                value: '${todayOrders.length}',
                                isDark: isDark,
                              ),
                            ),
                            const SizedBox(width: 8),
                            Expanded(
                              child: _SummaryCard(
                                label: widget.isAmharic ? 'የወጡ ቦክሶች' : 'Boxes Used',
                                value: '${boxStatus.takeawayBoxesUsed}',
                                isDark: isDark,
                              ),
                            ),
                            const SizedBox(width: 8),
                            Expanded(
                              child: _SummaryCard(
                                label: widget.isAmharic ? 'ሽያጭ' : 'Sales',
                                value: '${formatEtb(todayOrders.fold<double>(0, (s, o) => s + o.totalAmount))} ETB',
                                isDark: isDark,
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 12),
                        if (todayOrders.isEmpty)
                          Padding(
                            padding: const EdgeInsets.all(32),
                            child: Center(
                              child: Text(
                                'No orders yet for ${_ethDate.formatted}',
                                style: TextStyle(color: textSub, fontWeight: FontWeight.w700),
                              ),
                            ),
                          )
                        else
                          for (final o in todayOrders)
                            Padding(
                              padding: const EdgeInsets.only(bottom: 8),
                              child: Material(
                                color: cardBg,
                                borderRadius: BorderRadius.circular(16),
                                child: InkWell(
                                  borderRadius: BorderRadius.circular(16),
                                  onTap: () async {
                                    final res = await showEditSubmittedOrderSheet(
                                      context: context,
                                      order: o,
                                      menu: _menu,
                                      waiters: _waiters,
                                      isAmharic: widget.isAmharic,
                                    );
                                    if (res == null || !mounted) return;
                                    final action = res['action'] as String?;
                                    if (action == 'delete') {
                                      setState(() {
                                        _orders = _orders.where((x) => x.id != o.id).toList();
                                      });
                                      await KitchenSupabaseService.deleteOrder(o.id);
                                      _showSnack(widget.isAmharic ? 'ትዕዛዙ ተሰርዟል።' : 'Order deleted.');
                                    } else if (action == 'save') {
                                      final updated = res['order'] as OrderModel?;
                                      if (updated == null) return;
                                      setState(() {
                                        _orders = _orders.map((x) => x.id == updated.id ? updated : x).toList();
                                      });
                                      await KitchenSupabaseService.updateOrder(updated);
                                      _showSnack(widget.isAmharic ? 'ትዕዛዙ ተስተካክሏል።' : 'Order updated.');
                                    }
                                  },
                                  child: Container(
                                    padding: const EdgeInsets.all(12),
                                    decoration: BoxDecoration(
                                      borderRadius: BorderRadius.circular(16),
                                      border: Border.all(color: border),
                                    ),
                                    child: Column(
                                      crossAxisAlignment: CrossAxisAlignment.start,
                                      children: [
                                        Row(
                                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                          children: [
                                            Text(
                                              '${o.orderType == 'Home' ? '🏠 Home' : o.isBeuOrder ? '🛵 BEU' : '📦 Takeaway'} • ${o.shift}',
                                              style: TextStyle(fontSize: 12, fontWeight: FontWeight.w900, color: textMain),
                                            ),
                                            Row(
                                              children: [
                                                Text(
                                                  '${formatEtb(o.totalAmount)} ETB',
                                                  style: TextStyle(
                                                    fontSize: 13,
                                                    fontWeight: FontWeight.w900,
                                                    color: textMain,
                                                  ),
                                                ),
                                                const SizedBox(width: 6),
                                                Icon(Icons.edit_outlined, size: 15, color: textSub),
                                              ],
                                            ),
                                          ],
                                        ),
                                        const SizedBox(height: 4),
                                        Text(
                                          o.items.map((i) => '${i['qty']}x ${i['name']}').join(', '),
                                          style: TextStyle(fontSize: 12, color: textMain, fontWeight: FontWeight.w600),
                                        ),
                                        const SizedBox(height: 4),
                                        Text(
                                          '${o.waiterName} • ${o.boxesCount} box(es) • ${o.timestamp}',
                                          style: TextStyle(fontSize: 10, color: textSub, fontWeight: FontWeight.w700),
                                        ),
                                      ],
                                    ),
                                  ),
                                ),
                              ),
                            ),
                      ],
                    ),
                  ),
          ),
        ],
      ),
      bottomNavigationBar: _tabIndex == 0 && cartQty > 0
          ? Container(
              padding: const EdgeInsets.fromLTRB(16, 10, 16, 14),
              decoration: BoxDecoration(
                color: cardBg,
                border: Border(top: BorderSide(color: border)),
              ),
              child: SafeArea(
                top: false,
                child: Row(
                  children: [
                    IconButton(
                      onPressed: () => setState(() => _cart.clear()),
                      icon: const Icon(Icons.delete_outline, color: Color(0xFFE11D48)),
                    ),
                    Expanded(
                      child: InkWell(
                        onTap: _openCurrentOrderSheet,
                        borderRadius: BorderRadius.circular(10),
                        child: Padding(
                          padding: const EdgeInsets.symmetric(vertical: 4, horizontal: 4),
                          child: Column(
                            mainAxisSize: MainAxisSize.min,
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  Text(
                                    widget.isAmharic
                                        ? '$cartQty ምግብ(ቦች) • ትዕዛዝ እይ'
                                        : '$cartQty item(s) • View Order',
                                    style: TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: textSub),
                                  ),
                                  Icon(Icons.keyboard_arrow_up_rounded, size: 16, color: textSub),
                                ],
                              ),
                              Text(
                                '${formatEtb(cartTotal)} ETB',
                                style: TextStyle(fontSize: 16, fontWeight: FontWeight.w900, color: textMain),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ),
                    ElevatedButton.icon(
                      style: ElevatedButton.styleFrom(
                        backgroundColor: accent,
                        foregroundColor: accentFg,
                        elevation: 0,
                        padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 12),
                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
                      ),
                      onPressed: _handleCheckout,
                      icon: const Icon(Icons.send_rounded, size: 16),
                      label: Text(t.confirmOrder, style: const TextStyle(fontWeight: FontWeight.w900)),
                    ),
                  ],
                ),
              ),
            )
          : null,
    );
  }
}

class _TabPill extends StatelessWidget {
  final String label;
  final IconData icon;
  final bool active;
  final bool isDark;
  final VoidCallback onTap;

  const _TabPill({
    required this.label,
    required this.icon,
    required this.active,
    required this.isDark,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(8),
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: 9),
        decoration: BoxDecoration(
          color: active
              ? (isDark ? Colors.white : const Color(0xFF09090B))
              : (isDark ? const Color(0xFF27272A) : const Color(0xFFF4F4F5)),
          borderRadius: BorderRadius.circular(8),
          border: Border.all(
            color: active
                ? (isDark ? Colors.white : const Color(0xFF09090B))
                : (isDark ? const Color(0xFF27272A) : const Color(0xFFE4E4E7)),
          ),
        ),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(
              icon,
              size: 15,
              color: active
                  ? (isDark ? const Color(0xFF09090B) : Colors.white)
                  : (isDark ? const Color(0xFFA1A1AA) : const Color(0xFF71717A)),
            ),
            const SizedBox(width: 6),
            Text(
              label,
              style: TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w800,
                color: active
                    ? (isDark ? const Color(0xFF09090B) : Colors.white)
                    : (isDark ? Colors.white70 : const Color(0xFF3F3F46)),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _SummaryCard extends StatelessWidget {
  final String label;
  final String value;
  final bool isDark;

  const _SummaryCard({required this.label, required this.value, required this.isDark});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: isDark ? const Color(0xFF18181B) : Colors.white,
        borderRadius: BorderRadius.circular(10),
        border: Border.all(
          color: isDark ? const Color(0xFF27272A) : const Color(0xFFE4E4E7),
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(label, style: const TextStyle(fontSize: 10, color: Color(0xFF71717A), fontWeight: FontWeight.w700)),
          const SizedBox(height: 2),
          Text(
            value,
            style: TextStyle(
              fontSize: 14,
              fontWeight: FontWeight.w900,
              color: isDark ? Colors.white : const Color(0xFF09090B),
            ),
          ),
        ],
      ),
    );
  }
}
