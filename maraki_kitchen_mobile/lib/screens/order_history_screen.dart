import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import '../models/kitchen_order.dart';
import '../services/supabase_service.dart';

class OrderHistoryScreen extends StatefulWidget {
  const OrderHistoryScreen({super.key});

  @override
  State<OrderHistoryScreen> createState() => _OrderHistoryScreenState();
}

class _OrderHistoryScreenState extends State<OrderHistoryScreen> {
  List<KitchenOrder> _orders = [];
  bool _isLoading = true;

  @override
  void initState() {
    super.initState();
    _loadOrders();
  }

  Future<void> _loadOrders() async {
    setState(() => _isLoading = true);
    final list = await SupabaseService.fetchOrders();
    setState(() {
      _orders = list;
      _isLoading = false;
    });
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: const Color(0xFFF8FAFC),
      appBar: AppBar(
        backgroundColor: const Color(0xFF059669),
        title: const Text('📋 የተላኩ ትዕዛዞች (Orders History)', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 16)),
        actions: [
          IconButton(
            icon: const Icon(Icons.refresh),
            onPressed: _loadOrders,
          ),
        ],
      ),
      body: _isLoading
          ? const Center(child: CircularProgressIndicator(color: Color(0xFF059669)))
          : _orders.isEmpty
              ? const Center(
                  child: Text('ምንም ትዕዛዝ አልተገኘም (No orders found)', style: TextStyle(color: Colors.grey)),
                )
              : RefreshIndicator(
                  onRefresh: _loadOrders,
                  color: const Color(0xFF059669),
                  child: ListView.separated(
                    padding: const EdgeInsets.all(12),
                    itemCount: _orders.length,
                    separatorBuilder: (_, _) => const SizedBox(height: 10),
                    itemBuilder: (ctx, idx) {
                      final order = _orders[idx];
                      return _buildOrderCard(order);
                    },
                  ),
                ),
    );
  }

  Widget _buildOrderCard(KitchenOrder order) {
    final timeStr = DateFormat('hh:mm a').format(order.createdAt.toLocal());
    final isBeu = order.isBeu;
    final isHome = order.isHome;

    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: Colors.grey.shade200),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.02),
            blurRadius: 6,
            offset: const Offset(0, 2),
          ),
        ],
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          // Order Header
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Row(
                children: [
                  Text(
                    '#${order.id.length > 6 ? order.id.substring(order.id.length - 6).toUpperCase() : order.id}',
                    style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 13),
                  ),
                  const SizedBox(width: 8),
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                    decoration: BoxDecoration(
                      color: isBeu
                          ? Colors.teal.shade50
                          : (isHome ? Colors.amber.shade50 : const Color(0xFFECFDF5)),
                      borderRadius: BorderRadius.circular(6),
                      border: Border.all(
                        color: isBeu
                            ? Colors.teal.shade300
                            : (isHome ? Colors.amber.shade300 : const Color(0xFFA7F3D0)),
                      ),
                    ),
                    child: Text(
                      isBeu ? '🛵 BEU' : (isHome ? '🍽️ Home' : '📦 Takeaway'),
                      style: TextStyle(
                        fontSize: 10,
                        fontWeight: FontWeight.w900,
                        color: isBeu
                            ? Colors.teal.shade800
                            : (isHome ? Colors.amber.shade900 : const Color(0xFF065F46)),
                      ),
                    ),
                  ),
                  const SizedBox(width: 6),
                  Text(
                    order.shift == 'Day' ? '☀️ Day' : '🌙 Night',
                    style: TextStyle(fontSize: 10, color: Colors.grey.shade600, fontWeight: FontWeight.bold),
                  ),
                ],
              ),
              Text(
                timeStr,
                style: TextStyle(fontSize: 11, color: Colors.grey.shade500, fontWeight: FontWeight.bold),
              ),
            ],
          ),

          const SizedBox(height: 6),

          // Waiter & Items
          if (order.waiterName.isNotEmpty)
            Padding(
              padding: const EdgeInsets.only(bottom: 4),
              child: Text(
                'ባለዕዳ/አስተናጋጅ፡ ${order.waiterName}',
                style: const TextStyle(fontSize: 11, fontWeight: FontWeight.bold, color: Colors.black87),
              ),
            ),

          Text(
            order.items.map((i) => '${i.qty}× ${i.name}').join(', '),
            style: TextStyle(fontSize: 12, color: Colors.grey.shade800, fontWeight: FontWeight.w600),
          ),

          const Divider(height: 16),

          // Footer
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(
                '${order.boxesUsed} ቦክስ • ${order.cupsUsed} ኩባያ',
                style: TextStyle(fontSize: 11, fontWeight: FontWeight.bold, color: Colors.grey.shade600),
              ),
              Text(
                '${order.totalAmount.toStringAsFixed(0)} ETB',
                style: const TextStyle(
                  fontSize: 14,
                  fontWeight: FontWeight.w900,
                  color: Color(0xFF059669),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}
