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
              .toList();
          await prefs.setString('cached_menu', jsonEncode(items.map((i) => i.toJson()).toList()));
          return items;
        }
      }
    } catch (_) {}

    // Try local cache
    final cached = prefs.getString('cached_menu');
    if (cached != null) {
      try {
        final List list = jsonDecode(cached);
        return list.map((e) => MenuItem.fromJson(Map<String, dynamic>.from(e))).toList();
      } catch (_) {}
    }

    return defaultMarakiMenu;
  }

  /// Fetch waiters list
  static Future<List<String>> fetchWaiters() async {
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
          final waiters = rawList
              .map((w) => w is Map ? (w['fullName'] ?? w['amharic'] ?? w.toString()).toString() : w.toString())
              .toList();
          await prefs.setString('cached_waiters', jsonEncode(waiters));
          return waiters;
        }
      }
    } catch (_) {}

    final cached = prefs.getString('cached_waiters');
    if (cached != null) {
      try {
        final List list = jsonDecode(cached);
        return list.map((e) => e.toString()).toList();
      } catch (_) {}
    }

    return defaultWaitersList;
  }

  /// Fetch recent orders
  static Future<List<KitchenOrder>> fetchOrders() async {
    final prefs = await SharedPreferences.getInstance();
    try {
      final res = await client
          .from('orders')
          .select('*')
          .order('created_at', ascending: false)
          .limit(100);

      final List data = res as List;
      final orders = data.map((row) => KitchenOrder.fromJson(Map<String, dynamic>.from(row))).toList();

      // Cache locally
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

  /// Save new kitchen order to Supabase and cache locally
  static Future<bool> saveOrder(KitchenOrder order) async {
    final prefs = await SharedPreferences.getInstance();

    // 1. Update local cache immediately
    try {
      final cachedStr = prefs.getString('cached_orders');
      List<KitchenOrder> current = [];
      if (cachedStr != null) {
        final List list = jsonDecode(cachedStr);
        current = list.map((e) => KitchenOrder.fromJson(Map<String, dynamic>.from(e))).toList();
      }
      current.insert(0, order);
      await prefs.setString(
        'cached_orders',
        jsonEncode(current.take(100).map((o) => o.toJson()).toList()),
      );
    } catch (_) {}

    // 2. Push to Supabase
    try {
      await client.from('orders').upsert({
        'id': order.id,
        'shift': order.shift,
        'staff_name': order.staffName,
        'waiter_name': order.waiterName.isEmpty ? null : order.waiterName,
        'ethiopian_date': order.ethiopianDate.isEmpty ? null : order.ethiopianDate,
        'channel': order.channel,
        'order_type': order.orderType,
        'beu_order_id': order.beuOrderId,
        'payment_method': order.paymentMethod,
        'total_amount': order.totalAmount,
        'cups_used': order.cupsUsed,
        'boxes_used': order.boxesUsed,
        'items': order.items.map((i) => i.toJson()).toList(),
        'status': order.status,
        'created_at': order.createdAt.toIso8601String(),
      });
      return true;
    } catch (_) {
      try {
        final outboxStr = prefs.getString('pending_order_outbox') ?? '[]';
        final List outbox = jsonDecode(outboxStr);
        outbox.add(order.toJson());
        await prefs.setString('pending_order_outbox', jsonEncode(outbox));
      } catch (_) {}
      return false;
    }
  }
}
