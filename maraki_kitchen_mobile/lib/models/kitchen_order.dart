class MenuItem {
  final String id;
  final String name;
  final String englishName;
  final String category;
  final double price;
  final double? homePrice;
  final String containerType; // 'box' or 'cup'
  final String itemType; // 'food' or 'juice'
  final String emoji;
  final bool isAvailable;

  const MenuItem({
    required this.id,
    required this.name,
    required this.englishName,
    required this.category,
    required this.price,
    this.homePrice,
    this.containerType = 'box',
    this.itemType = 'food',
    this.emoji = '🍱',
    this.isAvailable = true,
  });

  bool get isJuice => containerType == 'cup' || itemType == 'juice';

  factory MenuItem.fromJson(Map<String, dynamic> json) {
    final container = (json['containerType'] ?? json['container_type'] ?? 'box').toString();
    final itemT = (json['itemType'] ?? json['item_type'] ?? (container == 'cup' ? 'juice' : 'food')).toString();
    return MenuItem(
      id: json['id'].toString(),
      name: json['name']?.toString() ?? '',
      englishName: json['englishName']?.toString() ?? json['name']?.toString() ?? '',
      category: json['category']?.toString() ?? 'Other',
      price: (json['price'] as num?)?.toDouble() ?? 0.0,
      homePrice: (json['homePrice'] as num?)?.toDouble(),
      containerType: container,
      itemType: itemT,
      emoji: json['emoji']?.toString() ?? (container == 'cup' ? '🥤' : '🍱'),
      isAvailable: json['isAvailable'] != false,
    );
  }

  Map<String, dynamic> toJson() => {
    'id': id,
    'name': name,
    'englishName': englishName,
    'category': category,
    'price': price,
    'homePrice': homePrice,
    'containerType': containerType,
    'itemType': itemType,
    'emoji': emoji,
    'isAvailable': isAvailable,
  };
}

class OrderItem {
  final String id;
  final String name;
  final String englishName;
  final double price;
  final double normalPrice;
  final int qty;
  final String containerType;
  final String itemType;

  const OrderItem({
    required this.id,
    required this.name,
    required this.englishName,
    required this.price,
    required this.normalPrice,
    required this.qty,
    this.containerType = 'box',
    this.itemType = 'food',
  });

  double get subtotal => price * qty;
  bool get isCup => containerType == 'cup' || itemType == 'juice';

  factory OrderItem.fromJson(Map<String, dynamic> json) {
    return OrderItem(
      id: json['id'].toString(),
      name: json['name']?.toString() ?? '',
      englishName: json['englishName']?.toString() ?? json['name']?.toString() ?? '',
      price: (json['price'] as num?)?.toDouble() ?? 0.0,
      normalPrice: (json['normalPrice'] as num?)?.toDouble() ?? (json['price'] as num?)?.toDouble() ?? 0.0,
      qty: (json['qty'] as num?)?.toInt() ?? 1,
      containerType: json['containerType']?.toString() ?? 'box',
      itemType: json['itemType']?.toString() ?? 'food',
    );
  }

  Map<String, dynamic> toJson() => {
    'id': id,
    'name': name,
    'englishName': englishName,
    'price': price,
    'normalPrice': normalPrice,
    'qty': qty,
    'containerType': containerType,
    'itemType': itemType,
  };
}

class KitchenOrder {
  final String id;
  final String shift; // 'Day' or 'Night'
  final String staffName;
  final String waiterName;
  final String ethiopianDate;
  final String channel; // 'In-Store Takeaway', 'In-Store Home', 'BEU Delivery'
  final String orderType; // 'Takeaway' or 'Home'
  final String? beuOrderId;
  final String paymentMethod;
  final double totalAmount;
  final int cupsUsed;
  final int boxesUsed;
  final List<OrderItem> items;
  final String status;
  final DateTime createdAt;

  const KitchenOrder({
    required this.id,
    required this.shift,
    required this.staffName,
    required this.waiterName,
    required this.ethiopianDate,
    required this.channel,
    required this.orderType,
    this.beuOrderId,
    required this.paymentMethod,
    required this.totalAmount,
    required this.cupsUsed,
    required this.boxesUsed,
    required this.items,
    required this.status,
    required this.createdAt,
  });

  bool get isBeu => channel == 'BEU Delivery' || orderType == 'BEU';
  bool get isHome => orderType == 'Home';

  factory KitchenOrder.fromJson(Map<String, dynamic> json) {
    final rawItems = json['items'];
    final itemsList = <OrderItem>[];
    if (rawItems is List) {
      for (final it in rawItems) {
        if (it is Map<String, dynamic>) {
          itemsList.add(OrderItem.fromJson(it));
        }
      }
    }

    return KitchenOrder(
      id: json['id']?.toString() ?? '',
      shift: json['shift']?.toString() ?? 'Day',
      staffName: json['staff_name']?.toString() ?? json['staffName']?.toString() ?? 'Kitchen Staff',
      waiterName: json['waiter_name']?.toString() ?? json['waiterName']?.toString() ?? '',
      ethiopianDate: json['ethiopian_date']?.toString() ?? json['ethiopianDate']?.toString() ?? '',
      channel: json['channel']?.toString() ?? 'In-Store Takeaway',
      orderType: json['order_type']?.toString() ?? json['orderType']?.toString() ?? 'Takeaway',
      beuOrderId: json['beu_order_id']?.toString() ?? json['beuOrderId']?.toString(),
      paymentMethod: json['payment_method']?.toString() ?? json['paymentMethod']?.toString() ?? 'Cash',
      totalAmount: (json['total_amount'] as num?)?.toDouble() ?? (json['totalAmount'] as num?)?.toDouble() ?? 0.0,
      cupsUsed: (json['cups_used'] as num?)?.toInt() ?? (json['cupsUsed'] as num?)?.toInt() ?? 0,
      boxesUsed: (json['boxes_used'] as num?)?.toInt() ?? (json['boxesUsed'] as num?)?.toInt() ?? 0,
      items: itemsList,
      status: json['status']?.toString() ?? '🍳 በኩሽና ተዘጋጅቷል (Cooked by Chef)',
      createdAt: json['created_at'] != null
          ? DateTime.tryParse(json['created_at'].toString()) ?? DateTime.now()
          : DateTime.now(),
    );
  }

  Map<String, dynamic> toJson() => {
    'id': id,
    'shift': shift,
    'staff_name': staffName,
    'waiter_name': waiterName,
    'ethiopian_date': ethiopianDate,
    'channel': channel,
    'order_type': orderType,
    'beu_order_id': beuOrderId,
    'payment_method': paymentMethod,
    'total_amount': totalAmount,
    'cups_used': cupsUsed,
    'boxes_used': boxesUsed,
    'items': items.map((i) => i.toJson()).toList(),
    'status': status,
    'created_at': createdAt.toIso8601String(),
  };
}
