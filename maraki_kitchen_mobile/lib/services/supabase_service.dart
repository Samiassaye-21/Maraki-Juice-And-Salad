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
    final entry = dailyMap[dateIso] is Map
        ? Map<String, dynamic>.from(dailyMap[dateIso] as Map)
        : <String, dynamic>{};
    final isConfirmed = entry['openingConfirmedAt'] != null;
    final openingBoxes =
        isConfirmed ? ((entry['openingBoxesInHand'] as num?)?.toInt() ?? 0) : 0;
    final recList = entry['receivedToday'] is List
        ? entry['receivedToday'] as List
        : const [];
    final receivedTodayTotal = recList.fold<int>(
      0,
      (s, r) => s + ((r is Map ? (r['qty'] as num?)?.toInt() : 0) ?? 0),
    );
    final totalAvailableToday = openingBoxes + receivedTodayTotal;

    int takeawayOrdersCount = 0;
    int homeOrdersCount = 0;
    int takeawayBoxesUsed = 0;

    for (final o in orders) {
      if (o.isCancelled) continue;
      if (getOrderIsoDate(o.createdAt) != dateIso) continue;
      final isHome = o.orderType == 'Home' || o.channel == 'In-Store Home';
      if (isHome) {
        homeOrdersCount++;
      } else {
        takeawayOrdersCount++;
        takeawayBoxesUsed += o.boxesCount;
      }
    }

    final rawRemaining = totalAvailableToday - takeawayBoxesUsed;
    final boxesLeftInHand = rawRemaining < 0 ? 0 : rawRemaining;

    return ChefDailyBoxStatus(
      dateIso: dateIso,
      isConfirmed: isConfirmed,
      openingBoxes: openingBoxes,
      receivedTodayTotal: receivedTodayTotal,
      totalAvailableToday: totalAvailableToday,
      takeawayBoxesUsed: takeawayBoxesUsed,
      takeawayOrdersCount: takeawayOrdersCount,
      homeOrdersCount: homeOrdersCount,
      boxesLeftInHand: boxesLeftInHand,
      hasMismatch: rawRemaining < 0,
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

