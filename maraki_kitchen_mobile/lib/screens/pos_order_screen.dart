import 'package:flutter/material.dart';
import 'package:uuid/uuid.dart';
import '../models/kitchen_order.dart';
import '../services/supabase_service.dart';
import '../services/ethiopian_date_helper.dart';

class PosOrderScreen extends StatefulWidget {
  const PosOrderScreen({super.key});

  @override
  State<PosOrderScreen> createState() => _PosOrderScreenState();
}

class _PosOrderScreenState extends State<PosOrderScreen> {
  List<MenuItem> _menu = [];
  List<String> _waiters = [];
  bool _isLoading = true;

  // Order state
  String _selectedCategory = 'All';
  String _selectedService = 'Takeaway'; // 'Takeaway', 'Home', 'BEU'
  String _selectedShift = 'Day';
  String _selectedWaiter = '';
  final TextEditingController _beuOrderController = TextEditingController();
  final TextEditingController _searchController = TextEditingController();

  final Map<String, int> _cart = {}; // menuItem.id -> qty

  @override
  void initState() {
    super.initState();
    _selectedShift = EthiopianDateHelper.getShiftNow();
    _loadInitialData();
  }

  Future<void> _loadInitialData() async {
    setState(() => _isLoading = true);
    final results = await Future.wait([
      SupabaseService.fetchMenu(),
      SupabaseService.fetchWaiters(),
    ]);

    final menu = results[0] as List<MenuItem>;
    final waiters = results[1] as List<String>;

    setState(() {
      _menu = menu;
      _waiters = waiters;
      if (waiters.isNotEmpty) {
        _selectedWaiter = _selectedShift == 'Night' && waiters.length > 1
            ? waiters[1]
            : waiters[0];
      }
      _isLoading = false;
    });
  }

  List<String> get _categories {
    final set = <String>{'All'};
    for (final item in _menu) {
      set.add(item.category);
    }
    return set.toList();
  }

  List<MenuItem> get _filteredMenu {
    return _menu.where((item) {
      if (_selectedCategory != 'All' && item.category != _selectedCategory) {
        return false;
      }
      final q = _searchController.text.trim().toLowerCase();
      if (q.isNotEmpty) {
        final hay = '${item.name} ${item.englishName} ${item.category}'.toLowerCase();
        if (!hay.contains(q)) return false;
      }
      return true;
    }).toList();
  }

  double _getItemPrice(MenuItem item) {
    if (_selectedService == 'Home' && item.homePrice != null && item.homePrice! > 0) {
      return item.homePrice!;
    }
    if (_selectedService == 'BEU' && !item.isJuice) {
      // 15% discount for BEU food
      return (item.price * 0.85).roundToDouble();
    }
    return item.price;
  }

  int get _totalCartItems {
    return _cart.values.fold(0, (sum, q) => sum + q);
  }

  double get _totalCartPrice {
    double total = 0;
    _cart.forEach((id, qty) {
      final item = _menu.firstWhere((m) => m.id == id, orElse: () => _menu.first);
      total += _getItemPrice(item) * qty;
    });
    return total;
  }

  int get _totalBoxesUsed {
    if (_selectedService == 'Home') return 0; // Home food served on plates!
    int boxes = 0;
    _cart.forEach((id, qty) {
      final item = _menu.firstWhere((m) => m.id == id, orElse: () => _menu.first);
      if (!item.isJuice) {
        boxes += qty;
      }
    });
    return boxes;
  }

  int get _totalCupsUsed {
    int cups = 0;
    _cart.forEach((id, qty) {
      final item = _menu.firstWhere((m) => m.id == id, orElse: () => _menu.first);
      if (item.isJuice) {
        cups += qty;
      }
    });
    return cups;
  }

  void _addToCart(MenuItem item) {
    setState(() {
      _cart[item.id] = (_cart[item.id] ?? 0) + 1;
    });
  }

  void _removeFromCart(MenuItem item) {
    setState(() {
      if (_cart.containsKey(item.id)) {
        if (_cart[item.id]! > 1) {
          _cart[item.id] = _cart[item.id]! - 1;
        } else {
          _cart.remove(item.id);
        }
      }
    });
  }

  void _clearCart() {
    setState(() {
      _cart.clear();
      _beuOrderController.clear();
    });
  }

  Future<void> _submitOrder() async {
    if (_cart.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('እባክዎ መጀመሪያ ምግብ ወይም ጁስ ይምረጡ (Select items first)')),
      );
      return;
    }

    final orderItems = <OrderItem>[];
    _cart.forEach((id, qty) {
      final item = _menu.firstWhere((m) => m.id == id);
      final price = _getItemPrice(item);
      orderItems.add(OrderItem(
        id: item.id,
        name: item.name,
        englishName: item.englishName,
        price: price,
        normalPrice: item.price,
        qty: qty,
        containerType: item.containerType,
        itemType: item.itemType,
      ));
    });

    final orderId = 'ord-${DateTime.now().millisecondsSinceEpoch}-${const Uuid().v4().substring(0, 4)}';
    final ethDate = EthiopianDateHelper.nowEthiopianDateString();

    final order = KitchenOrder(
      id: orderId,
      shift: _selectedShift,
      staffName: 'Kitchen Mobile',
      waiterName: _selectedService == 'BEU' ? 'የቢዩ አሽከርካሪ (BEU Driver)' : _selectedWaiter,
      ethiopianDate: ethDate,
      channel: _selectedService == 'BEU'
          ? 'BEU Delivery'
          : (_selectedService == 'Home' ? 'In-Store Home' : 'In-Store Takeaway'),
      orderType: _selectedService,
      beuOrderId: _selectedService == 'BEU' ? _beuOrderController.text.trim() : null,
      paymentMethod: _selectedService == 'BEU' ? 'BEU Account' : 'Kitchen Dispatch',
      totalAmount: _totalCartPrice,
      cupsUsed: _totalCupsUsed,
      boxesUsed: _totalBoxesUsed,
      items: orderItems,
      status: '🍳 በኩሽና ተዘጋጅቷል (Cooked by Chef)',
      createdAt: DateTime.now(),
    );

    showDialog(
      context: context,
      barrierDismissible: false,
      builder: (_) => const Center(child: CircularProgressIndicator(color: Color(0xFF059669))),
    );

    await SupabaseService.saveOrder(order);

    if (mounted) {
      Navigator.pop(context);
      _clearCart();

      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          backgroundColor: const Color(0xFF065F46),
          behavior: SnackBarBehavior.floating,
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
          content: Row(
            children: [
              const Icon(Icons.check_circle, color: Colors.white),
              const SizedBox(width: 8),
              Expanded(
                child: Text(
                  'ትዕዛዝ ተልኳል! #${orderId.substring(orderId.length - 6).toUpperCase()} • ${order.totalAmount.toStringAsFixed(0)} ETB (${order.boxesUsed} ቦክስ • ${order.cupsUsed} ኩባያ)',
                  style: const TextStyle(fontWeight: FontWeight.bold),
                ),
              ),
            ],
          ),
        ),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_isLoading) {
      return const Scaffold(
        body: Center(
          child: CircularProgressIndicator(color: Color(0xFF059669)),
        ),
      );
    }

    final filtered = _filteredMenu;

    return Scaffold(
      backgroundColor: const Color(0xFFF8FAFC),
      appBar: AppBar(
        backgroundColor: const Color(0xFF059669),
        elevation: 0,
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                const Text('🍳 MARAKI KITCHEN POS', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 16)),
                const SizedBox(width: 8),
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                  decoration: BoxDecoration(
                    color: Colors.white24,
                    borderRadius: BorderRadius.circular(6),
                  ),
                  child: Text(
                    _selectedShift == 'Day' ? '☀️ DAY' : '🌙 NIGHT',
                    style: const TextStyle(fontSize: 10, fontWeight: FontWeight.bold),
                  ),
                ),
              ],
            ),
            Text(
              EthiopianDateHelper.nowEthiopianDateString(),
              style: const TextStyle(fontSize: 11, color: Colors.white70),
            ),
          ],
        ),
        actions: [
          IconButton(
            icon: const Icon(Icons.refresh),
            onPressed: _loadInitialData,
            tooltip: 'ሪፍሬሽ (Sync)',
          ),
        ],
      ),
      body: Column(
        children: [
          // Order Controls: Shift, Service Mode & Waiter Selector
          Container(
            padding: const EdgeInsets.fromLTRB(12, 10, 12, 6),
            color: Colors.white,
            child: Column(
              children: [
                // Service Mode Tabs: Takeaway, Home, BEU
                Row(
                  children: [
                    _buildServiceTab('Takeaway', '📦 Takeaway', Colors.green),
                    const SizedBox(width: 6),
                    _buildServiceTab('Home', '🍽️ Home (Plate)', Colors.amber),
                    const SizedBox(width: 6),
                    _buildServiceTab('BEU', '🛵 BEU Delivery', Colors.teal),
                  ],
                ),
                const SizedBox(height: 8),
                Row(
                  children: [
                    // Shift Switch
                    Container(
                      padding: const EdgeInsets.symmetric(horizontal: 4, vertical: 2),
                      decoration: BoxDecoration(
                        color: Colors.grey.shade100,
                        borderRadius: BorderRadius.circular(10),
                        border: Border.all(color: Colors.grey.shade300),
                      ),
                      child: Row(
                        children: [
                          _buildShiftPill('Day', '☀️ Day'),
                          _buildShiftPill('Night', '🌙 Night'),
                        ],
                      ),
                    ),
                    const SizedBox(width: 8),
                    // Waiter Selector
                    Expanded(
                      child: Container(
                        height: 38,
                        padding: const EdgeInsets.symmetric(horizontal: 8),
                        decoration: BoxDecoration(
                          color: Colors.grey.shade50,
                          borderRadius: BorderRadius.circular(10),
                          border: Border.all(color: Colors.grey.shade300),
                        ),
                        child: DropdownButtonHideUnderline(
                          child: DropdownButton<String>(
                            value: _waiters.contains(_selectedWaiter) ? _selectedWaiter : (_waiters.isNotEmpty ? _waiters.first : null),
                            isExpanded: true,
                            icon: const Icon(Icons.arrow_drop_down, color: Color(0xFF059669)),
                            style: const TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: Colors.black87),
                            items: _waiters.map((w) {
                              return DropdownMenuItem(
                                value: w,
                                child: Text('👤 $w', overflow: TextOverflow.ellipsis),
                              );
                            }).toList(),
                            onChanged: (val) {
                              if (val != null) setState(() => _selectedWaiter = val);
                            },
                          ),
                        ),
                      ),
                    ),
                  ],
                ),
                if (_selectedService == 'BEU') ...[
                  const SizedBox(height: 6),
                  TextField(
                    controller: _beuOrderController,
                    style: const TextStyle(fontSize: 12, fontWeight: FontWeight.bold),
                    decoration: InputDecoration(
                      isDense: true,
                      hintText: 'BEU Order # (optional, e.g. #BEU-102)',
                      prefixIcon: const Icon(Icons.delivery_dining, size: 18, color: Colors.teal),
                      contentPadding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
                      border: OutlineInputBorder(borderRadius: BorderRadius.circular(8)),
                    ),
                  ),
                ],
              ],
            ),
          ),

          // Categories & Search Bar
          Container(
            padding: const EdgeInsets.symmetric(vertical: 6),
            color: Colors.white,
            child: SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              padding: const EdgeInsets.symmetric(horizontal: 10),
              child: Row(
                children: _categories.map((cat) {
                  final isSel = _selectedCategory == cat;
                  return Padding(
                    padding: const EdgeInsets.only(right: 6),
                    child: ChoiceChip(
                      label: Text(cat, style: TextStyle(fontSize: 11, fontWeight: FontWeight.bold, color: isSel ? Colors.white : Colors.black87)),
                      selected: isSel,
                      selectedColor: const Color(0xFF059669),
                      backgroundColor: Colors.grey.shade100,
                      onSelected: (_) => setState(() => _selectedCategory = cat),
                    ),
                  );
                }).toList(),
              ),
            ),
          ),

          // Menu Grid
          Expanded(
            child: GridView.builder(
              padding: const EdgeInsets.all(10),
              gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                crossAxisCount: 2,
                childAspectRatio: 1.15,
                crossAxisSpacing: 10,
                mainAxisSpacing: 10,
              ),
              itemCount: filtered.length,
              itemBuilder: (ctx, idx) {
                final item = filtered[idx];
                final qty = _cart[item.id] ?? 0;
                final price = _getItemPrice(item);
                return _buildMenuCard(item, qty, price);
              },
            ),
          ),

          // Bottom Cart Bar
          _buildCartBottomBar(),
        ],
      ),
    );
  }

  Widget _buildServiceTab(String id, String label, MaterialColor color) {
    final isSel = _selectedService == id;
    return Expanded(
      child: GestureDetector(
        onTap: () => setState(() => _selectedService = id),
        child: Container(
          padding: const EdgeInsets.symmetric(vertical: 8),
          decoration: BoxDecoration(
            color: isSel ? color.shade600 : Colors.grey.shade100,
            borderRadius: BorderRadius.circular(10),
            border: Border.all(color: isSel ? color.shade700 : Colors.grey.shade300),
          ),
          alignment: Alignment.center,
          child: Text(
            label,
            style: TextStyle(
              fontSize: 11,
              fontWeight: FontWeight.w900,
              color: isSel ? Colors.white : Colors.black87,
            ),
          ),
        ),
      ),
    );
  }

  Widget _buildShiftPill(String id, String label) {
    final isSel = _selectedShift == id;
    return GestureDetector(
      onTap: () => setState(() => _selectedShift = id),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
        decoration: BoxDecoration(
          color: isSel ? const Color(0xFF059669) : Colors.transparent,
          borderRadius: BorderRadius.circular(8),
        ),
        child: Text(
          label,
          style: TextStyle(
            fontSize: 11,
            fontWeight: FontWeight.bold,
            color: isSel ? Colors.white : Colors.black87,
          ),
        ),
      ),
    );
  }

  Widget _buildMenuCard(MenuItem item, int qty, double price) {
    return Container(
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(
          color: qty > 0 ? const Color(0xFF059669) : Colors.grey.shade200,
          width: qty > 0 ? 2 : 1,
        ),
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.03),
            blurRadius: 8,
            offset: const Offset(0, 2),
          ),
        ],
      ),
      child: InkWell(
        borderRadius: BorderRadius.circular(16),
        onTap: () => _addToCart(item),
        child: Padding(
          padding: const EdgeInsets.all(10),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text(item.emoji, style: const TextStyle(fontSize: 22)),
                  Container(
                    padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                    decoration: BoxDecoration(
                      color: item.isJuice ? const Color(0xFFF0F9FF) : const Color(0xFFECFDF5),
                      borderRadius: BorderRadius.circular(6),
                      border: Border.all(
                        color: item.isJuice ? const Color(0xFFBAE6FD) : const Color(0xFFA7F3D0),
                      ),
                    ),
                    child: Text(
                      item.isJuice ? '🥤 Cup' : (_selectedService == 'Home' ? '🍽️ Plate' : '📦 Box'),
                      style: TextStyle(
                        fontSize: 9,
                        fontWeight: FontWeight.bold,
                        color: item.isJuice ? const Color(0xFF0369A1) : const Color(0xFF065F46),
                      ),
                    ),
                  ),
                ],
              ),
              Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    item.name,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 13),
                  ),
                  Text(
                    item.englishName,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(fontSize: 10, color: Colors.grey.shade500),
                  ),
                ],
              ),
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text(
                    '${price.toStringAsFixed(0)} ETB',
                    style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 13, color: Color(0xFF059669)),
                  ),
                  if (qty > 0)
                    Row(
                      children: [
                        GestureDetector(
                          onTap: () => _removeFromCart(item),
                          child: Container(
                            width: 24,
                            height: 24,
                            decoration: BoxDecoration(color: Colors.grey.shade200, shape: BoxShape.circle),
                            child: const Icon(Icons.remove, size: 14),
                          ),
                        ),
                        Padding(
                          padding: const EdgeInsets.symmetric(horizontal: 6),
                          child: Text('$qty', style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 13)),
                        ),
                        GestureDetector(
                          onTap: () => _addToCart(item),
                          child: Container(
                            width: 24,
                            height: 24,
                            decoration: const BoxDecoration(color: Color(0xFF059669), shape: BoxShape.circle),
                            child: const Icon(Icons.add, size: 14, color: Colors.white),
                          ),
                        ),
                      ],
                    )
                  else
                    const Icon(Icons.add_circle, color: Color(0xFF059669), size: 24),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildCartBottomBar() {
    if (_totalCartItems == 0) {
      return Container(
        padding: const EdgeInsets.all(12),
        color: Colors.white,
        child: const Text(
          'ምግብ ወይም ጁስ በመንካት ትዕዛዝ ያዘጋጁ (Tap menu items above to add to cart)',
          textAlign: TextAlign.center,
          style: TextStyle(fontSize: 11, color: Colors.grey, fontWeight: FontWeight.bold),
        ),
      );
    }

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
      decoration: BoxDecoration(
        color: Colors.white,
        boxShadow: [
          BoxShadow(
            color: Colors.black.withValues(alpha: 0.08),
            blurRadius: 10,
            offset: const Offset(0, -3),
          ),
        ],
      ),
      child: SafeArea(
        child: Row(
          children: [
            Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                Row(
                  children: [
                    Text(
                      '${_totalCartPrice.toStringAsFixed(0)} ETB',
                      style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w900, color: Color(0xFF059669)),
                    ),
                    const SizedBox(width: 8),
                    Text(
                      '($_totalCartItems items)',
                      style: const TextStyle(fontSize: 12, fontWeight: FontWeight.bold, color: Colors.grey),
                    ),
                  ],
                ),
                Text(
                  '$_totalBoxesUsed Boxes • $_totalCupsUsed Cups',
                  style: const TextStyle(fontSize: 11, color: Colors.black54, fontWeight: FontWeight.bold),
                ),
              ],
            ),
            const Spacer(),
            TextButton(
              onPressed: _clearCart,
              child: const Text('አጽዳ', style: TextStyle(color: Colors.red, fontWeight: FontWeight.bold)),
            ),
            const SizedBox(width: 6),
            ElevatedButton.icon(
              style: ElevatedButton.styleFrom(
                backgroundColor: const Color(0xFF059669),
                foregroundColor: Colors.white,
                padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
              ),
              onPressed: _submitOrder,
              icon: const Icon(Icons.send_rounded, size: 18),
              label: const Text('ትዕዛዝ ላክ', style: TextStyle(fontWeight: FontWeight.w900, fontSize: 14)),
            ),
          ],
        ),
      ),
    );
  }
}
