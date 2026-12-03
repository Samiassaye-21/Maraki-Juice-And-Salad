import 'dart:convert';
import 'package:crypto/crypto.dart';
import 'package:flutter_dotenv/flutter_dotenv.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import '../models/kitchen_models.dart';
import '../utils/ethiopian_date.dart';
import '../utils/offline_outbox.dart';

class KitchenSupabaseService {
  static const String chefBoxDailyKey = 'maraki_chef_box_daily_v1';
  static const String boxPurchasesKey = 'maraki_box_purchases_v1';
  static const String boxStartingStockKey = 'maraki_box_starting_stock';
  static const String boxManualIssuesKey = 'maraki_box_manual_issues_v1';
  static const String stockThresholdsKey = 'maraki_stock_thresholds_v1';
  static const String wasteBoxesKey = 'maraki_waste_boxes';
  static const String wasteChofanBoxesKey = 'maraki_waste_chofan_boxes';
  static const String wasteCupsKey = 'maraki_waste_cups';
  static const String settlementsKey = 'maraki_shift_settlements';
  static const String chefPinKey = 'maraki_chef_pin';
  static const String waitersKey = 'maraki_waiters_list_v3';

  static bool isConfigured = false;
  static String _activeJwt = '';
  static const String _offlinePinHashKey = 'maraki_offline_chef_pin_hash_v1';

  static Future<void> init() async {
    try {
      await dotenv.load(fileName: 'assets/env.txt');
    } catch (_) {}
    final url = (dotenv.env['VITE_SUPABASE_URL'] ?? '').trim();
    final anonKey = (dotenv.env['VITE_SUPABASE_PUBLISHABLE_KEY'] ??
            dotenv.env['VITE_SUPABASE_ANON_KEY'] ??
            '')
        .trim();
    if (url.isNotEmpty &&
        anonKey.isNotEmpty &&
        !url.contains('your-project-id')) {
      await Supabase.initialize(url: url, anonKey: anonKey);
      isConfigured = true;
    }
  }

  static SupabaseClient? get _client =>
      isConfigured ? Supabase.instance.client : null;

  static String _hashPin(String pin) =>
      sha256.convert(utf8.encode('maraki:chef:$pin')).toString();

  static Future<Map<String, dynamic>> pinLogin(String pin) async {
    final cleanPin = pin.trim();
    if (cleanPin.isEmpty) return {'ok': false, 'error': 'PIN_REQUIRED'};
    final client = _client;
    if (client != null) {
      try {
        final res = await client.functions.invoke(
          'pin-login',
          body: {'role': 'chef', 'pin': cleanPin},
        );
        final data = res.data is Map
            ? Map<String, dynamic>.from(res.data as Map)
            : <String, dynamic>{};
        if (res.status == 200 && data['ok'] == true && data['access_token'] != null) {
          _activeJwt = data['access_token'].toString();
          client.rest.headers['Authorization'] = 'Bearer $_activeJwt';
          final prefs = await SharedPreferences.getInstance();
          await prefs.setString(_offlinePinHashKey, _hashPin(cleanPin));
          await OfflineOutbox.resume(_rpcExecutor);
          return {'ok': true, 'mode': 'online'};
        }
        if (res.status == 401 || res.status == 429) {
          return data;
        }
      } catch (_) {
        // Network offline -> fall back to salted local hash
      }
    }

    final prefs = await SharedPreferences.getInstance();
    final cachedHash = prefs.getString(_offlinePinHashKey);
    if (cachedHash != null && cachedHash == _hashPin(cleanPin)) {
      return {'ok': true, 'mode': 'offline_cached'};
    }
    return {'ok': false, 'error': 'INVALID_CREDENTIALS'};
  }

  static Future<void> _rpcExecutor(
      String rpcName, Map<String, dynamic> payload) async {
    final client = _client;
    if (client == null) throw Exception('Supabase not configured');
    if (_activeJwt.isNotEmpty) {
      client.rest.headers['Authorization'] = 'Bearer $_activeJwt';
    }
    await client.rpc(rpcName, params: payload);
  }

  static Future<void> drainOutbox() => OfflineOutbox.drain(_rpcExecutor);

  static Future<Map<String, dynamic>?> fetchAllAppState() async {
    final client = _client;
    if (client == null) return null;
    try {
      final rows = await client.from('app_state').select('key, value');
      final map = <String, dynamic>{};
      for (final row in rows) {
        final key = row['key']?.toString();
        if (key != null) map[key] = row['value'];
      }
      return map;
    } catch (_) {
      return null;
    }
  }

  static Future<bool> saveAppStateImmediate(String key, dynamic value) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(
      key,
      value is String ? value : jsonEncode(value),
    );
    final client = _client;
    if (client == null) return false;
    try {
      await client.from('app_state').upsert(
        [
          {
            'key': key,
            'value': value,
            'updated_at': DateTime.now().toIso8601String(),
          }
        ],
        onConflict: 'key',
      );
      return true;
    } catch (_) {
      return false;
    }
  }

  static Future<List<MenuItemModel>?> fetchMenuItems() async {
    final client = _client;
    if (client == null) return null;
    try {
      final rows = await client
          .from('menu_items')
          .select('*')
          .order('created_at', ascending: true);
      return (rows as List)
          .map((r) => MenuItemModel.fromMap(Map<String, dynamic>.from(r)))
          .toList();
    } catch (_) {
      return null;
    }
  }

  static Future<List<OrderModel>?> fetchOrders() async {
    final client = _client;
    if (client == null) return null;
    try {
      final rows = await client
          .from('orders')
          .select('*')
          .order('created_at', ascending: false);
      return (rows as List)
          .map((r) => OrderModel.fromDbRow(Map<String, dynamic>.from(r)))
          .toList();
    } catch (_) {
      return null;
    }
  }

  static Future<bool> saveOrder(OrderModel order) async {
    final isoDate = getOrderIsoDate(order.createdAt);
    final rpcPayload = {
      'p_idempotency_key': order.id,
      'p_business_date_gregorian': isoDate,
      'p_ethiopian_date': order.ethiopianDate,
      'p_shift_type': order.shift.toLowerCase().contains('night') ? 'Night' : 'Day',
      'p_order_type': order.orderType == 'Home' ? 'Home' : 'Takeaway',
      'p_channel': order.channel == 'BEU Delivery' ? 'BEU Delivery' : 'In-Store',
      'p_waiter_name': order.waiterName,
      'p_payment_method': order.paymentMethod,
      'p_beu_order_id': order.beuOrderId,
      'p_adari_customer_name': order.waiterName,
      'p_adari_phone': null,
      'p_items': order.items
          .map((i) => {
                'id': i['id'],
                'qty': i['qty'] ?? 1,
                'name': i['name'],
                'price': i['price'],
              })
          .toList(),
    };

    final client = _client;
    if (client != null) {
      try {
        await _rpcExecutor('rpc_place_order', rpcPayload);
        return true;
      } catch (_) {
        // Fallback to direct orders table upsert if RPC fails (e.g. missing menu item, auth, or RPC not deployed)
        try {
          await client.from('orders').upsert(
            [order.toDbRow()],
            onConflict: 'id',
          );
          return true;
        } catch (_) {
          // Network offline or table error -> queue in outbox
        }
      }
    }

    try {
      await OfflineOutbox.enqueue(
        'rpc_place_order',
        rpcPayload,
        meta: {
          'orderId': order.id,
          'label': '${order.waiterName} (${order.totalAmount.toStringAsFixed(0)} ETB)',
        },
        executor: _rpcExecutor,
      );
      return false;
    } catch (_) {
      return false;
    }
  }

  static Future<bool> updateOrder(OrderModel order) async {
    final client = _client;
    if (client == null) return false;
    try {
      final altId = order.id.startsWith('ord-') ? order.id.substring(4) : 'ord-${order.id}';
      await client.from('orders').update({
        'waiter_name': order.waiterName.isEmpty ? null : order.waiterName,
        'total_amount': order.totalAmount,
        'cups_used': order.cupsCount,
        'boxes_used': order.boxesCount,
        'items': order.items,
      }).or('id.eq.${order.id},id.eq.$altId');
      return true;
    } catch (_) {
      return false;
    }
  }

  static Future<bool> deleteOrder(String orderId) async {
    final client = _client;
    if (client == null) return false;
    try {
      final altId = orderId.startsWith('ord-') ? orderId.substring(4) : 'ord-$orderId';
      await client.from('orders').delete().or('id.eq.$orderId,id.eq.$altId');
      return true;
    } catch (_) {
      return false;
    }
  }

  static ChefDailyBoxStatus computeChefDailyBoxStatus({
    required String dateIso,
    required List<OrderModel> orders,
    required Map<String, dynamic> dailyMap,
  }) {
    final chofanRegex = RegExp(
      r'chao\s*fan|chofan|chow\s*fan|fried\s*rice|\brice\b|\bpasta\b|spaghetti|macaroni|ሩዝ|ፓስታ|ቻው\s*ፋን|ቻውፋን',
      caseSensitive: false,
    );

    ({int stdUsed, int chofanUsed, int takeawayCount, int homeCount})
        countUsedForDate(String targetDate) {
      int tCount = 0;
      int hCount = 0;
      int sUsed = 0;
      int cUsed = 0;
      for (final o in orders) {
        if (o.isCancelled) continue;
        if (getOrderIsoDate(o.createdAt) != targetDate) continue;
        final isHome = o.orderType == 'Home' || o.channel == 'In-Store Home';
        if (isHome) {
          hCount++;
        } else {
          tCount++;
          int orderStd = 0;
          int orderChofan = 0;
          for (final item in o.items) {
            final q = (item['qty'] as num?)?.toInt() ?? 0;
            if (q <= 0) continue;
            final ct = (item['containerType'] ?? '').toString().toLowerCase();
            final cat = (item['category'] ?? '').toString().toLowerCase();
            final id = (item['id'] ?? '').toString();
            if (ct == 'cup' || cat == 'juice' || id.startsWith('j')) continue;
            final fullName =
                '${item['name'] ?? ''} ${item['englishName'] ?? ''}';
            if (ct == 'chofan_box' || chofanRegex.hasMatch(fullName)) {
              orderChofan += q;
            } else {
              orderStd += q;
            }
          }
          if (orderStd == 0 && orderChofan == 0 && o.boxesCount > 0) {
            orderStd = o.boxesCount;
          }
          sUsed += orderStd;
          cUsed += orderChofan;
        }
      }
      return (
        stdUsed: sUsed,
        chofanUsed: cUsed,
        takeawayCount: tCount,
        homeCount: hCount,
      );
    }

    final prevDates = dailyMap.keys
        .where((d) => d.compareTo(dateIso) < 0)
        .toList()
      ..sort((a, b) => b.compareTo(a));
    final prevDateIso = prevDates.isNotEmpty ? prevDates.first : null;
    int suggestedStd = 0;
    int suggestedChofan = 0;
    if (prevDateIso != null && dailyMap[prevDateIso] is Map) {
      final prevEntry =
          Map<String, dynamic>.from(dailyMap[prevDateIso] as Map);
      final prevHasSplit = prevEntry['openingStandardBoxes'] != null ||
          prevEntry['openingChofanBoxes'] != null;
      final prevOpenStd = prevHasSplit
          ? ((prevEntry['openingStandardBoxes'] as num?)?.toInt() ?? 0)
          : ((prevEntry['openingBoxesInHand'] as num?)?.toInt() ?? 0);
      final prevOpenChofan = prevHasSplit
          ? ((prevEntry['openingChofanBoxes'] as num?)?.toInt() ?? 0)
          : 0;
      final prevRecList = prevEntry['receivedToday'] is List
          ? prevEntry['receivedToday'] as List
          : const [];
      int prevRecStd = 0;
      int prevRecChofan = 0;
      for (final r in prevRecList) {
        if (r is! Map) continue;
        final qty = (r['qty'] as num?)?.toInt() ?? 0;
        if ((r['boxType'] ?? '').toString() == 'chofan_box') {
          prevRecChofan += qty;
        } else {
          prevRecStd += qty;
        }
      }
      final prevUsed = countUsedForDate(prevDateIso);
      final rawPrevStd = prevOpenStd + prevRecStd - prevUsed.stdUsed;
      final rawPrevChofan =
          prevOpenChofan + prevRecChofan - prevUsed.chofanUsed;
      suggestedStd = rawPrevStd < 0 ? 0 : rawPrevStd;
      suggestedChofan = rawPrevChofan < 0 ? 0 : rawPrevChofan;
    }

    final entry = dailyMap[dateIso] is Map
        ? Map<String, dynamic>.from(dailyMap[dateIso] as Map)
        : <String, dynamic>{};
    final hasSplit = entry['openingStandardBoxes'] != null ||
        entry['openingChofanBoxes'] != null;
    final isConfirmed = entry['openingConfirmedAt'] != null && hasSplit;
    final openingStd = isConfirmed
        ? ((entry['openingStandardBoxes'] as num?)?.toInt() ?? 0)
        : suggestedStd;
    final openingChofan = isConfirmed
        ? ((entry['openingChofanBoxes'] as num?)?.toInt() ?? 0)
        : suggestedChofan;
    final openingBoxes = openingStd + openingChofan;

    final recList = entry['receivedToday'] is List
        ? entry['receivedToday'] as List
        : const [];
    int recStd = 0;
    int recChofan = 0;
    for (final r in recList) {
      if (r is! Map) continue;
      final qty = (r['qty'] as num?)?.toInt() ?? 0;
      if ((r['boxType'] ?? '').toString() == 'chofan_box') {
        recChofan += qty;
      } else {
        recStd += qty;
      }
    }
    final receivedTodayTotal = recStd + recChofan;
    final totalAvailableToday = openingBoxes + receivedTodayTotal;

    final todayUsed = countUsedForDate(dateIso);
    final takeawayOrdersCount = todayUsed.takeawayCount;
    final homeOrdersCount = todayUsed.homeCount;
    final standardBoxesUsed = todayUsed.stdUsed;
    final chofanBoxesUsed = todayUsed.chofanUsed;
    final takeawayBoxesUsed = standardBoxesUsed + chofanBoxesUsed;

    final rawStdRemaining = openingStd + recStd - standardBoxesUsed;
    final rawChofanRemaining = openingChofan + recChofan - chofanBoxesUsed;
    final standardBoxesLeftInHand = rawStdRemaining < 0 ? 0 : rawStdRemaining;
    final chofanBoxesLeftInHand =
        rawChofanRemaining < 0 ? 0 : rawChofanRemaining;
    final rawRemaining = totalAvailableToday - takeawayBoxesUsed;
    final boxesLeftInHand = standardBoxesLeftInHand + chofanBoxesLeftInHand;

    return ChefDailyBoxStatus(
      dateIso: dateIso,
      isConfirmed: isConfirmed,
      prevDateIso: prevDateIso,
      suggestedOpeningStandardBoxes: suggestedStd,
      suggestedOpeningChofanBoxes: suggestedChofan,
      openingBoxes: openingBoxes,
      openingStandardBoxes: openingStd,
      openingChofanBoxes: openingChofan,
      receivedTodayTotal: receivedTodayTotal,
      totalAvailableToday: totalAvailableToday,
      takeawayBoxesUsed: takeawayBoxesUsed,
      standardBoxesUsed: standardBoxesUsed,
      chofanBoxesUsed: chofanBoxesUsed,
      takeawayOrdersCount: takeawayOrdersCount,
      homeOrdersCount: homeOrdersCount,
      boxesLeftInHand: boxesLeftInHand,
      standardBoxesLeftInHand: standardBoxesLeftInHand,
      chofanBoxesLeftInHand: chofanBoxesLeftInHand,
      hasMismatch:
          rawRemaining < 0 || rawStdRemaining < 0 || rawChofanRemaining < 0,
    );
  }

  static PackagingOverview computePackagingOverview({
    required List<OrderModel> orders,
    required List<dynamic> purchases,
    required List<dynamic> manualIssues,
    required List<dynamic> settlements,
    required int wasteBoxes,
    required int wasteChofanBoxes,
    required int wasteCups,
    int legacyStartingBoxes = 0,
    Map<String, dynamic>? thresholds,
  }) {
    int boxesBought = 0;
    int cupsBought = 0;
    for (final p in purchases) {
      if (p is! Map) continue;
      final t = (p['itemType'] ?? '').toString();
      final q = (p['qty'] as num?)?.toInt() ?? 0;
      if (t == 'cup') {
        cupsBought += q;
      } else if (t == 'box' || t == 'standard_box' || t == 'chofan_box') {
        boxesBought += q;
      }
    }
    if (boxesBought == 0 && legacyStartingBoxes > 0) {
      boxesBought = legacyStartingBoxes;
    }

    int boxesGiven = 0;
    for (final iss in manualIssues) {
      if (iss is! Map) continue;
      final t = (iss['itemType'] ?? '').toString();
      final q = (iss['qty'] as num?)?.toInt() ?? 0;
      if (t == 'box' || t == 'standard_box' || t == 'chofan_box') {
        boxesGiven += q;
      }
    }

    int boxesSold = 0;
    int liveCupsChef = 0;
    final settledKeys = <String>{};
    for (final s in settlements) {
      if (s is Map) {
        settledKeys.add(
            '${s['date'] ?? ''}|${(s['shift'] ?? 'Day').toString().toLowerCase()}');
      }
    }

    for (final o in orders) {
      if (o.isCancelled) continue;
      final isHome = o.orderType == 'Home' || o.channel == 'In-Store Home';
      if (!isHome) boxesSold += o.boxesCount;
      final shiftShort =
          o.shift.toLowerCase().contains('night') ? 'night' : 'day';
      final key = '${getOrderIsoDate(o.createdAt)}|$shiftShort';
      if (!settledKeys.contains(key)) {
        liveCupsChef += o.cupsCount;
      }
    }

    final cupsSettled = settlements.fold<int>(
      0,
      (s, st) => s + (st is Map ? ((st['juiceSold'] as num?)?.toInt() ?? 0) : 0),
    );
    final cupsRemaining = (cupsBought - (cupsSettled + liveCupsChef) - wasteCups);
    final overallBoxesRemaining =
        (boxesBought - boxesSold - wasteBoxes - wasteChofanBoxes);
    final storageBoxesRemaining = (boxesBought - boxesGiven);

    return PackagingOverview(
      boxesBought: boxesBought,
      storageBoxesRemaining:
          storageBoxesRemaining < 0 ? 0 : storageBoxesRemaining,
      overallBoxesRemaining:
          overallBoxesRemaining < 0 ? 0 : overallBoxesRemaining,
      cupsBought: cupsBought,
      cupsRemaining: cupsRemaining < 0 ? 0 : cupsRemaining,
      boxLowThreshold: (thresholds?['boxLow'] as num?)?.toInt() ?? 50,
      cupLowThreshold: (thresholds?['cupLow'] as num?)?.toInt() ?? 100,
    );
  }
}

