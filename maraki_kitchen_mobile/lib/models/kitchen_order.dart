class MenuItem {
  final String id;
  final String name;
  final String englishName;
  final String category;
  final double price;
  final double? originalPrice;
  final double? homePrice;
  final String containerType; // 'box' or 'cup'
  final String itemType; // 'food' or 'juice'
  final String emoji;
  final String description;
  final String? imageUrl;
  final bool isAvailable;

  static const Set<String> bundledImageIds = {
    'j1', 'j2', 'j4', 'j5', 'j6', 'j7', 'j8',
    'm1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7', 'm8', 'm9', 'm10', 'm11', 'm12', 'm13', 'm14', 'm16',
  };

  const MenuItem({
    required this.id,
    required this.name,
    required this.englishName,
    required this.category,
    required this.price,
    this.originalPrice,
    this.homePrice,
    this.containerType = 'box',
    this.itemType = 'food',
    this.emoji = '🍱',
    this.description = '',
    this.imageUrl,
    this.isAvailable = true,
  });

  String? get localAssetImage {
    if (bundledImageIds.contains(id)) {
      return 'assets/menu-images/$id.jpg';
    }
    if (imageUrl != null && imageUrl!.startsWith('/menu-images/')) {
      final fname = imageUrl!.split('/').last;
      final baseId = fname.split('.').first;
      if (bundledImageIds.contains(baseId)) {
        return 'assets/menu-images/$fname';
      }
    }
    return null;
  }

  String? get networkImageUrl {
    if (imageUrl != null && imageUrl!.startsWith('http')) {
      return imageUrl;
    }
    return null;
  }

  bool get isJuice =>
      containerType == 'cup' ||
      itemType == 'juice' ||
      category == 'Juices' ||
      category == 'Milkshake' ||
      category == 'Drinks';

  factory MenuItem.fromJson(Map<String, dynamic> json) {
    final container = (json['containerType'] ?? json['container_type'] ?? 'box').toString();
    final itemT = (json['itemType'] ?? json['item_type'] ?? (container == 'cup' ? 'juice' : 'food')).toString();
    return MenuItem(
      id: json['id'].toString(),
      name: json['name']?.toString() ?? '',
      englishName: json['englishName']?.toString() ?? json['name']?.toString() ?? '',
      category: json['category']?.toString() ?? 'Other',
      price: (json['price'] as num?)?.toDouble() ?? 0.0,
      originalPrice: (json['originalPrice'] as num?)?.toDouble(),
      homePrice: (json['homePrice'] as num?)?.toDouble(),
      containerType: container,
      itemType: itemT,
      emoji: json['emoji']?.toString() ?? (container == 'cup' ? '🥤' : '🍱'),
      description: json['description']?.toString() ?? '',
      imageUrl: json['imageUrl']?.toString() ?? json['image_url']?.toString(),
      isAvailable: json['isAvailable'] != false,
    );
  }

  Map<String, dynamic> toJson() => {
    'id': id,
    'name': name,
    'englishName': englishName,
    'category': category,
    'price': price,
    'originalPrice': originalPrice,
    'homePrice': homePrice,
    'containerType': containerType,
    'itemType': itemType,
    'emoji': emoji,
    'description': description,
    'imageUrl': imageUrl,
    'isAvailable': isAvailable,
  };
}

class WaiterOption {
  final String fullName;
  final String amharic;
  final String english;

  const WaiterOption({
    required this.fullName,
    required this.amharic,
    required this.english,
  });

  factory WaiterOption.fromDynamic(dynamic raw) {
    if (raw is Map) {
      final full = (raw['fullName'] ?? raw['amharic'] ?? raw['english'] ?? '').toString();
      final am = (raw['amharic'] ?? full).toString();
      final en = (raw['english'] ?? full).toString();
      return WaiterOption(fullName: full, amharic: am, english: en);
    }
    final str = raw.toString();
    return WaiterOption(fullName: str, amharic: str, english: str);
  }

  Map<String, dynamic> toJson() => {
    'fullName': fullName,
    'amharic': amharic,
    'english': english,
  };
}

class OrderItem {
  final String id;
  final String name;
  final String englishName;
  final double price;
  final double normalPrice;
  final double basePrice;
  final double? homePrice;
  final double beuDeductionPerUnit;
  final int beuDeductionPct;
  final bool isBeuItem;
  final int qty;
  final String containerType;
  final String itemType;

  const OrderItem({
    required this.id,
    required this.name,
    required this.englishName,
    required this.price,
    required this.normalPrice,
    required this.basePrice,
    this.homePrice,
    this.beuDeductionPerUnit = 0,
    this.beuDeductionPct = 0,
    this.isBeuItem = false,
    required this.qty,
    this.containerType = 'box',
    this.itemType = 'food',
  });

  double get subtotal => price * qty;
  bool get isCup => containerType == 'cup' || itemType == 'juice';

  factory OrderItem.fromJson(Map<String, dynamic> json) {
    final p = (json['price'] as num?)?.toDouble() ?? 0.0;
    return OrderItem(
      id: json['id'].toString(),
      name: json['name']?.toString() ?? '',
      englishName: json['englishName']?.toString() ?? json['name']?.toString() ?? '',
      price: p,
      normalPrice: (json['normalPrice'] as num?)?.toDouble() ?? p,
      basePrice: (json['basePrice'] as num?)?.toDouble() ?? p,
      homePrice: (json['homePrice'] as num?)?.toDouble(),
      beuDeductionPerUnit: (json['beuDeductionPerUnit'] as num?)?.toDouble() ?? 0.0,
      beuDeductionPct: (json['beuDeductionPct'] as num?)?.toInt() ?? 0,
      isBeuItem: json['isBeuItem'] == true,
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
    'basePrice': basePrice,
    'homePrice': homePrice,
    'beuDeductionPerUnit': beuDeductionPerUnit,
    'beuDeductionPct': beuDeductionPct,
    'isBeuItem': isBeuItem,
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
  final String channel; // 'In-Store' | 'BEU Delivery'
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
  bool get isCooked => status.contains('ተዘጋጅቷል');

  KitchenOrder copyWith({String? status}) {
    return KitchenOrder(
      id: id,
      shift: shift,
      staffName: staffName,
      waiterName: waiterName,
      ethiopianDate: ethiopianDate,
      channel: channel,
      orderType: orderType,
      beuOrderId: beuOrderId,
      paymentMethod: paymentMethod,
      totalAmount: totalAmount,
      cupsUsed: cupsUsed,
      boxesUsed: boxesUsed,
      items: items,
      status: status ?? this.status,
      createdAt: createdAt,
    );
  }

  factory KitchenOrder.fromJson(Map<String, dynamic> json) {
    final rawItems = json['items'];
    final itemsList = <OrderItem>[];
    if (rawItems is List) {
      for (final it in rawItems) {
        if (it is Map) {
          itemsList.add(OrderItem.fromJson(Map<String, dynamic>.from(it)));
        }
      }
    }

    return KitchenOrder(
      id: json['id']?.toString() ?? '',
      shift: json['shift']?.toString() ?? 'Day',
      staffName: json['staff_name']?.toString() ?? json['staffName']?.toString() ?? 'Kitchen Staff',
      waiterName: json['waiter_name']?.toString() ?? json['waiterName']?.toString() ?? '',
      ethiopianDate: json['ethiopian_date']?.toString() ?? json['ethiopianDate']?.toString() ?? '',
      channel: json['channel']?.toString() ?? 'In-Store',
      orderType: json['order_type']?.toString() ?? json['orderType']?.toString() ?? 'Takeaway',
      beuOrderId: json['beu_order_id']?.toString() ?? json['beuOrderId']?.toString(),
      paymentMethod: json['payment_method']?.toString() ?? json['paymentMethod']?.toString() ?? 'Kitchen Dispatch',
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
