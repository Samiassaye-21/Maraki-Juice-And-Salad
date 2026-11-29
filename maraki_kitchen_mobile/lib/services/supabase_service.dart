import 'dart:convert';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import '../models/kitchen_order.dart';
import '../models/default_menu.dart';

class SupabaseService {
  static const String supabaseUrl = 'https://thflcltdipqgqvfhgfvo.supabase.co';
  static const String supabaseAnonKey =
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InRoZmxjbHRkaXBxZ3F2ZmhnZnZvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTU4OTQ2NjksImV4cCI6MjExMTQ3MDY2OX0.CtZMLJafAeQCefDWeEF3TEg_qevY4aq1UgI5rrJmeL4';

  static SupabaseClient get client => Supabase.instance.client;

  static Future<void> initialize() async {
    await Supabase.initialize(
      url: supabaseUrl,
      anonKey: supabaseAnonKey,
    );
  }

  static Future<String> fetchChefPin() async {
    final prefs = await SharedPreferences.getInstance();
    try {
      final res = await client
          .from('app_state')
          .select('state_value')
          .eq('state_key', 'maraki_chef_pin')
          .maybeSingle();
      if (res != null && res['state_value'] != null) {
        final pin = res['state_value'].toString().replaceAll('"', '').trim();
        if (pin.isNotEmpty) {
          await prefs.setString('maraki_chef_pin', pin);
          return pin;
        }
      }
    } catch (_) {}
    return prefs.getString('maraki_chef_pin') ?? '0000';
  }

  /// Fetch active menu items from Supabase app_state or fallback to local cache/defaults
  static Future<List<MenuItem>> fetchMenu() async {
    final prefs = await SharedPreferences.getInstance();
    try {
      final res = await client
          .from('app_state')
          .select('state_value')
          .eq('state_key', 'maraki_chef_food_menu_v2')
          .maybeSingle();

      if (res != null && res['state_value'] != null) {
        final val = res['state_value'];
        List rawList = [];
        if (val is List) {
          rawList = val;
        } else if (val is String) {
          rawList = jsonDecode(val);
        }
        if (rawList.isNotEmpty) {
          final items = rawList
              .map((e) => MenuItem.fromJson(Map<String, dynamic>.from(e as Map)))
              .where((m) => m.isAvailable)
              .toList();
          await prefs.setString('cached_menu', jsonEncode(items.map((i) => i.toJson()).toList()));
          return items;
        }
      }
    } catch (_) {}

    final cached = prefs.getString('cached_menu');
    if (cached != null) {
      try {
        final List list = jsonDecode(cached);
        return list.map((e) => MenuItem.fromJson(Map<String, dynamic>.from(e))).toList();
      } catch (_) {}
    }

    return defaultMarakiMenu;
  }

  /// Fetch waiters list matching web app's maraki_waiters_list_v1
  static Future<List<WaiterOption>> fetchWaiters() async {
    final prefs = await SharedPreferences.getInstance();
    try {
      final res = await client
          .from('app_state')
          .select('state_value')
          .eq('state_key', 'maraki_waiters_list_v1')
          .maybeSingle();

      if (res != null && res['state_value'] != null) {
        final val = res['state_value'];
        List rawList = [];
        if (val is List) {
          rawList = val;
        } else if (val is String) {
          rawList = jsonDecode(val);
        }
        if (rawList.isNotEmpty) {
          final waiters = rawList.map((w) => WaiterOption.fromDynamic(w)).toList();
          await prefs.setString('cached_waiters', jsonEncode(waiters.map((w) => w.toJson()).toList()));
          return waiters;
        }
      }
    } catch (_) {}

    final cached = prefs.getString('cached_waiters');
    if (cached != null) {
      try {
        final List list = jsonDecode(cached);
        return list.map((e) => WaiterOption.fromDynamic(e)).toList();
      } catch (_) {}
    }

    return defaultWaitersList.map((w) => WaiterOption.fromDynamic(w)).toList();
  }

  static Future<void> saveWaiters(List<WaiterOption> waiters) async {
    final prefs = await SharedPreferences.getInstance();
    final jsonList = waiters.map((w) => w.toJson()).toList();
    await prefs.setString('cached_waiters', jsonEncode(jsonList));
    try {
      await client.from('app_state').upsert({
        'state_key': 'maraki_waiters_list_v1',
        'state_value': jsonList,
      });
    } catch (_) {}
  }

  /// Fetch recent orders
  static Future<List<KitchenOrder>> fetchOrders() async {
    final prefs = await SharedPreferences.getInstance();
    try {
      final res = await client
          .from('orders')
          .select('*')
          .order('created_at', ascending: false)
          .limit(150);

      final List data = res as List;
      final orders = data.map((row) => KitchenOrder.fromJson(Map<String, dynamic>.from(row))).toList();

      await prefs.setString(
        'cached_orders',
        jsonEncode(orders.map((o) => o.toJson()).toList()),
      );
      return orders;
    } catch (_) {
      final cached = prefs.getString('cached_orders');
      if (cached != null) {
        try {
          final List list = jsonDecode(cached);
          return list.map((e) => KitchenOrder.fromJson(Map<String, dynamic>.from(e))).toList();
        } catch (_) {}
      }
      return [];
    }
  }

  static String _toDbShift(String shift) {
    return shift.toLowerCase().contains('night') ? 'Night Shift' : 'Day Shift';
  }

  /// Sync any offline queued orders to Supabase
  static Future<void> syncPendingOutbox() async {
    final prefs = await SharedPreferences.getInstance();
    final outboxStr = prefs.getString('pending_order_outbox');
    if (outboxStr == null || outboxStr == '[]') return;
    try {
      final List outbox = jsonDecode(outboxStr);
      final remaining = [];
      for (final raw in outbox) {
        try {
          final order = KitchenOrder.fromJson(Map<String, dynamic>.from(raw as Map));
          await client.from('orders').upsert(_toSupabasePayload(order));
        } catch (_) {
          remaining.add(raw);
        }
      }
      await prefs.setString('pending_order_outbox', jsonEncode(remaining));
    } catch (_) {}
  }

  static Map<String, dynamic> _toSupabasePayload(KitchenOrder order) {
    return {
      'id': order.id,
      'shift': _toDbShift(order.shift),
      'staff_name': order.staffName,
      'waiter_name': order.waiterName.isEmpty ? null : order.waiterName,
      'ethiopian_date': order.ethiopianDate.isEmpty ? null : order.ethiopianDate,
      'channel': order.channel == 'BEU Delivery' ? 'BEU Delivery' : 'In-Store',
      'order_type': order.orderType == 'Home' ? 'Home' : 'Takeaway',
      'beu_order_id': order.beuOrderId,
      'payment_method': order.paymentMethod,
      'total_amount': order.totalAmount,
      'cups_used': order.cupsUsed,
      'boxes_used': order.boxesUsed,
      'items': order.items.map((i) => i.toJson()).toList(),
      'status': order.status,
      'created_at': order.createdAt.toUtc().toIso8601String(),
    };
  }

  /// Save new kitchen order to Supabase (exact schema as web dbService.saveOrder)
  static Future<bool> saveOrder(KitchenOrder order) async {
    final prefs = await SharedPreferences.getInstance();

    try {
      final cachedStr = prefs.getString('cached_orders');
      List<KitchenOrder> current = [];
      if (cachedStr != null) {
        final List list = jsonDecode(cachedStr);
        current = list.map((e) => KitchenOrder.fromJson(Map<String, dynamic>.from(e))).toList();
      }
      current.removeWhere((o) => o.id == order.id);
      current.insert(0, order);
      await prefs.setString(
        'cached_orders',
        jsonEncode(current.take(150).map((o) => o.toJson()).toList()),
      );
    } catch (_) {}

    try {
      await client.from('orders').upsert(_toSupabasePayload(order));
      return true;
    } catch (e) {
      try {
        final outboxStr = prefs.getString('pending_order_outbox') ?? '[]';
        final List outbox = jsonDecode(outboxStr);
        outbox.add(order.toJson());
        await prefs.setString('pending_order_outbox', jsonEncode(outbox));
      } catch (_) {}
      return false;
    }
  }

  /// Update order status ('Cooked by Chef' <-> 'Taken by Waiter')
  static Future<void> updateOrderStatus(String orderId, String nextStatus) async {
    try {
      await client.from('orders').update({'status': nextStatus}).eq('id', orderId);
    } catch (_) {}
  }
}
