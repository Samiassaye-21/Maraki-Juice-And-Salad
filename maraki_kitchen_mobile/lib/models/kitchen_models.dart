class MenuItemModel {
  final String id;
  final String name;
  final String englishName;
  final String category;
  final String itemType; // 'food' | 'juice'
  final double price;
  final double? homePrice;
  final double? originalPrice;
  final String containerType; // 'box' | 'cup'
  final bool isAvailable;
  final String emoji;
  final String? imageUrl;
  final String description;

  const MenuItemModel({
    required this.id,
    required this.name,
    required this.englishName,
    required this.category,
    this.itemType = 'food',
    required this.price,
    this.homePrice,
    this.originalPrice,
    this.containerType = 'box',
    this.isAvailable = true,
    this.emoji = '🥗',
    this.imageUrl,
    this.description = '',
  });

  bool get isJuice =>
      containerType == 'cup' ||
      itemType == 'juice' ||
      category == 'Juices' ||
      category == 'Milkshake' ||
      category == 'Drinks';

  String get localAssetPath {
    if (imageUrl != null && imageUrl!.startsWith('/menu-images/')) {
      return 'assets${imageUrl!}';
    }
    return 'assets/menu-images/$id.jpg';
  }

  factory MenuItemModel.fromMap(Map<String, dynamic> m) {
    final cType = (m['containerType'] ?? m['container_type'] ?? 'box').toString();
    final iType = (m['itemType'] ??
            (m['menu_type'] == 'Juice' || cType == 'cup' ? 'juice' : 'food'))
        .toString();
    return MenuItemModel(
      id: (m['id'] ?? '').toString(),
      name: (m['name'] ?? '').toString(),
      englishName: (m['englishName'] ?? m['english_name'] ?? m['name'] ?? '').toString(),
      category: (m['category'] ?? 'Other').toString(),
      itemType: iType,
      price: (m['price'] as num?)?.toDouble() ?? 0.0,
      homePrice: (m['homePrice'] ?? m['home_price']) != null
          ? ((m['homePrice'] ?? m['home_price']) as num).toDouble()
          : null,
      originalPrice: (m['originalPrice'] ?? m['original_price']) != null
          ? ((m['originalPrice'] ?? m['original_price']) as num).toDouble()
          : null,
      containerType: cType,
      isAvailable: (m['isAvailable'] ?? m['is_available']) != false,
      emoji: (m['emoji'] ?? (cType == 'cup' ? '🥤' : '🥗')).toString(),
      imageUrl: (m['imageUrl'] ?? m['image_url'])?.toString(),
      description: (m['description'] ?? '').toString(),
    );
  }

  Map<String, dynamic> toJson() => {
        'id': id,
        'name': name,
        'englishName': englishName,
        'category': category,
        'itemType': itemType,
        'price': price,
        if (homePrice != null) 'homePrice': homePrice,
        if (originalPrice != null) 'originalPrice': originalPrice,
        'containerType': containerType,
        'isAvailable': isAvailable,
        'emoji': emoji,
        if (imageUrl != null) 'imageUrl': imageUrl,
        'description': description,
      };
}

class CartItemModel {
  final MenuItemModel dish;
  final int qty;

  const CartItemModel({required this.dish, required this.qty});

  CartItemModel copyWith({int? qty}) =>
      CartItemModel(dish: dish, qty: qty ?? this.qty);
}

class WaiterModel {
  final String amharic;
  final String english;
  final String fullName;
  final String emoji;

  const WaiterModel({
    required this.amharic,
    required this.english,
    required this.fullName,
    this.emoji = '👨‍🍳',
  });

  factory WaiterModel.fromMap(Map<String, dynamic> m) {
    return WaiterModel(
      amharic: (m['amharic'] ?? m['fullName'] ?? '').toString(),
      english: (m['english'] ?? m['fullName'] ?? '').toString(),
      fullName: (m['fullName'] ?? m['amharic'] ?? '').toString(),
      emoji: (m['emoji'] ?? '👤').toString(),
    );
  }
}

class OrderModel {
  final String id;
  final String chefName;
  final String shift;
  final String channel;
  final String orderType; // 'Takeaway' | 'Home'
  final String waiterName;
  final String status;
  final String ethiopianDate;
  final String? beuOrderId;
  final String paymentMethod;
  final double totalAmount;
  final int boxesCount;
  final int cupsCount;
  final bool isBeuOrder;
  final List<Map<String, dynamic>> items;
  final String timestamp;
  final String createdAt;

  const OrderModel({
    required this.id,
    this.chefName = 'Chef Almaz',
    required this.shift,
    required this.channel,
    required this.orderType,
    required this.waiterName,
    required this.status,
    required this.ethiopianDate,
    this.beuOrderId,
    required this.paymentMethod,
    required this.totalAmount,
    required this.boxesCount,
    required this.cupsCount,
    this.isBeuOrder = false,
    required this.items,
    required this.timestamp,
    required this.createdAt,
  });

  bool get isCancelled {
    final s = status.toLowerCase();
    return s.contains('cancel') || s.contains('refund') || s.contains('ተሰርዟል');
  }

  factory OrderModel.fromDbRow(Map<String, dynamic> row) {
    final rawItems = row['items'];
    final itemsList = rawItems is List
        ? rawItems.map((e) => Map<String, dynamic>.from(e as Map)).toList()
        : <Map<String, dynamic>>[];
    final createdAtStr = (row['created_at'] ?? row['createdAt'] ?? '').toString();
    String timeStr = (row['timestamp'] ?? '').toString();
    if (timeStr.isEmpty && createdAtStr.isNotEmpty) {
      final dt = DateTime.tryParse(createdAtStr)?.toLocal();
      if (dt != null) {
        final h = dt.hour % 12 == 0 ? 12 : dt.hour % 12;
        final m = dt.minute.toString().padLeft(2, '0');
        final ap = dt.hour >= 12 ? 'PM' : 'AM';
        timeStr = '$h:$m $ap';
      }
    }
    final boxes = (row['boxes_used'] ?? row['boxesCount'] as num?)?.toInt() ??
        itemsList.fold<int>(0, (s, i) => s + ((i['qty'] as num?)?.toInt() ?? 0));
    final cups = (row['cups_used'] ?? row['cupsCount'] as num?)?.toInt() ?? 0;
    final chan = (row['channel'] ?? 'In-Store').toString();
    return OrderModel(
      id: (row['id'] ?? '').toString(),
      chefName: (row['staff_name'] ?? row['chefName'] ?? 'Chef Almaz').toString(),
      shift: (row['shift'] ?? 'Day Shift').toString(),
      channel: chan,
      orderType: (row['order_type'] ?? row['orderType'] ?? 'Takeaway').toString(),
      waiterName: (row['waiter_name'] ?? row['waiterName'] ?? '').toString(),
      status: (row['status'] ?? 'ተዘጋጅቶ ተወስዷል (Cooked & Taken)').toString(),
      ethiopianDate: (row['ethiopian_date'] ?? row['ethiopianDate'] ?? '').toString(),
      beuOrderId: (row['beu_order_id'] ?? row['beuOrderId'])?.toString(),
      paymentMethod: (row['payment_method'] ?? row['paymentMethod'] ?? 'Cash').toString(),
      totalAmount: (row['total_amount'] ?? row['totalAmount'] as num?)?.toDouble() ?? 0.0,
      boxesCount: boxes,
      cupsCount: cups,
      isBeuOrder: chan == 'BEU Delivery',
      items: itemsList,
      timestamp: timeStr,
      createdAt: createdAtStr,
    );
  }

  Map<String, dynamic> toDbRow() => {
        'id': id,
        'shift': shift,
        'staff_name': chefName,
        'waiter_name': waiterName.isEmpty ? null : waiterName,
        'ethiopian_date': ethiopianDate,
        'channel': channel == 'BEU Delivery' ? 'BEU Delivery' : 'In-Store',
        'order_type': orderType,
        'beu_order_id': beuOrderId,
        'payment_method': paymentMethod,
        'total_amount': totalAmount,
        'cups_used': cupsCount,
        'boxes_used': boxesCount,
        'items': items,
        'status': status,
        'created_at': createdAt,
      };
}

class ChefDailyBoxStatus {
  final String dateIso;
  final bool isConfirmed;
  final String? prevDateIso;
  final int suggestedOpeningStandardBoxes;
  final int suggestedOpeningChofanBoxes;
  final int openingBoxes;
  final int openingStandardBoxes;
  final int openingChofanBoxes;
  final int receivedTodayTotal;
  final int totalAvailableToday;
  final int takeawayBoxesUsed;
  final int standardBoxesUsed;
  final int chofanBoxesUsed;
  final int takeawayOrdersCount;
  final int homeOrdersCount;
  final int boxesLeftInHand;
  final int standardBoxesLeftInHand;
  final int chofanBoxesLeftInHand;
  final bool hasMismatch;

  const ChefDailyBoxStatus({
    required this.dateIso,
    required this.isConfirmed,
    this.prevDateIso,
    this.suggestedOpeningStandardBoxes = 0,
    this.suggestedOpeningChofanBoxes = 0,
    required this.openingBoxes,
    this.openingStandardBoxes = 0,
    this.openingChofanBoxes = 0,
    required this.receivedTodayTotal,
    required this.totalAvailableToday,
    required this.takeawayBoxesUsed,
    this.standardBoxesUsed = 0,
    this.chofanBoxesUsed = 0,
    required this.takeawayOrdersCount,
    required this.homeOrdersCount,
    required this.boxesLeftInHand,
    this.standardBoxesLeftInHand = 0,
    this.chofanBoxesLeftInHand = 0,
    required this.hasMismatch,
  });
}

class PackagingOverview {
  final int boxesBought;
  final int storageBoxesRemaining;
  final int overallBoxesRemaining;
  final int cupsBought;
  final int cupsRemaining;
  final int boxLowThreshold;
  final int cupLowThreshold;

  const PackagingOverview({
    required this.boxesBought,
    required this.storageBoxesRemaining,
    required this.overallBoxesRemaining,
    required this.cupsBought,
    required this.cupsRemaining,
    this.boxLowThreshold = 50,
    this.cupLowThreshold = 100,
  });
}

const List<WaiterModel> defaultWaiters = [
  WaiterModel(amharic: 'ሀብታሙ', english: 'Habtamu', fullName: 'ሀብታሙ (Habtamu)', emoji: '👨‍🍳'),
  WaiterModel(amharic: 'ወንዴ', english: 'Wende', fullName: 'ወንዴ (Wende)', emoji: '👨‍🍳'),
  WaiterModel(amharic: 'ዳዊት', english: 'Dawit', fullName: 'ዳዊት (Dawit)', emoji: '👨‍🍳'),
  WaiterModel(amharic: 'የቢዩ አሽከርካሪ', english: 'BEU Driver', fullName: 'የቢዩ አሽከርካሪ (BEU Driver)', emoji: '🛵'),
  WaiterModel(amharic: 'ፋሲል', english: 'Fassil', fullName: 'ፋሲል (Fassil)', emoji: '👨‍🍳'),
  WaiterModel(amharic: 'በለጠ', english: 'Belete', fullName: 'በለጠ (Belete)', emoji: '👨‍🍳'),
];

const List<MenuItemModel> defaultFoodMenu = [
  MenuItemModel(
    id: 'm1',
    name: 'ማራኪ ኮምቦ ሳላድ',
    englishName: 'Maraki Combo Salad',
    category: 'Salad',
    price: 430,
    emoji: '🥗✨',
    imageUrl: '/menu-images/m1.jpg',
    description: 'የተሟላ ማራኪ ኮምቦ ሳላድ በአቮካዶ፣ ዶሮና ትኩስ አትክልት',
  ),
  MenuItemModel(
    id: 'm2',
    name: 'ሳላድ',
    englishName: 'Salad',
    category: 'Salad',
    price: 320,
    emoji: '🥗',
    imageUrl: '/menu-images/m2.jpg',
    description: 'ትኩስ ሰላጣ ከአትክልትና ድሬሲንግ ጋር',
  ),
  MenuItemModel(
    id: 'm3',
    name: 'ፓስታ በሳላድ',
    englishName: 'Pasta with Salad',
    category: 'Pasta & Rice',
    price: 320,
    emoji: '🍝🥗',
    imageUrl: '/menu-images/m3.jpg',
    description: 'ጣፋጭ የተቀቀለ ፓስታ ከትኩስ ሰላጣ ጋር',
  ),
  MenuItemModel(
    id: 'm4',
    name: 'ሩዝ በሳላድ',
    englishName: 'Rice with Salad',
    category: 'Pasta & Rice',
    price: 320,
    emoji: '🍚🥗',
    imageUrl: '/menu-images/m4.jpg',
    description: 'ጥሩ ተደርጎ የተዘጋጀ ሩዝ ከሰላጣ ጋር',
  ),
  MenuItemModel(
    id: 'm5',
    name: 'ፓስታ በአትክልት',
    englishName: 'Pasta with Vegetables',
    category: 'Pasta & Rice',
    price: 320,
    emoji: '🍝🥦',
    imageUrl: '/menu-images/m5.jpg',
    description: 'ፓስታ ከተለያዩ ትኩስ አትክልቶች ጋር',
  ),
  MenuItemModel(
    id: 'm6',
    name: 'ሩዝ በአትክልት',
    englishName: 'Rice with Vegetables',
    category: 'Pasta & Rice',
    price: 320,
    emoji: '🍚🥕',
    imageUrl: '/menu-images/m6.jpg',
    description: 'በካሮት፣ አተርና ጥቅል ጎመን የተዘጋጀ አትክልት ሩዝ',
  ),
  MenuItemModel(
    id: 'm7',
    name: 'ፓስታ በእንቁላል',
    englishName: 'Pasta with Egg',
    category: 'Pasta & Rice',
    price: 320,
    emoji: '🍝🥚',
    imageUrl: '/menu-images/m7.jpg',
    description: 'ፓስታ በእንቁላል ተዘጋጅቶ የቀረበ',
  ),
  MenuItemModel(
    id: 'm8',
    name: 'ሩዝ በእንቁላል',
    englishName: 'Rice with Egg',
    category: 'Pasta & Rice',
    price: 320,
    emoji: '🍚🥚',
    imageUrl: '/menu-images/m8.jpg',
    description: 'በእንቁላል የተጠበሰ ጣፋጭ ሩዝ',
  ),
  MenuItemModel(
    id: 'm9',
    name: 'እንቁላል ፍርፍር',
    englishName: 'Egg Firfir',
    category: 'Eggs & Firfir',
    price: 230,
    emoji: '🍳',
    imageUrl: '/menu-images/m9.jpg',
    description: 'በባህላዊ መንገድ በሽንኩርትና ቃሪያ የተዘጋጀ እንቁላል ፍርፍር',
  ),
  MenuItemModel(
    id: 'm10',
    name: 'እንቁላል ስልስ',
    englishName: 'Egg Sils',
    category: 'Eggs & Firfir',
    price: 230,
    emoji: '🍳🍅',
    imageUrl: '/menu-images/m10.jpg',
    description: 'በጣፋጭ የቲማቲም ስልስ የተሰራ ትኩስ እንቁላል',
  ),
  MenuItemModel(
    id: 'm11',
    name: 'እንቁላል ሳንድዊች',
    englishName: 'Egg Sandwich',
    category: 'Sandwiches',
    price: 120,
    emoji: '🥪🥚',
    imageUrl: '/menu-images/m11.jpg',
    description: 'ትኩስ የእንቁላል ሳንድዊች በሰላጣና ቲማቲም',
  ),
  MenuItemModel(
    id: 'm12',
    name: 'አትክልት ሳንድዊች',
    englishName: 'Vegetable Sandwich',
    category: 'Sandwiches',
    price: 100,
    emoji: '🥪🥑',
    imageUrl: '/menu-images/m12.jpg',
    description: 'በአቮካዶና ትኩስ አትክልት የተዘጋጀ ሳንድዊች',
  ),
  MenuItemModel(
    id: 'm13',
    name: 'ፍሩት ፓንች',
    englishName: 'Fruit Punch',
    category: 'Salad',
    price: 320,
    emoji: '🍍🥭',
    imageUrl: '/menu-images/m13.jpg',
    description: 'ማንጎ፣ ፓፓያ፣ አናናስና ሙዝ በማር የተዘጋጀ የፍራፍሬ ቦውል',
  ),
  MenuItemModel(
    id: 'm14',
    name: 'ፍርፍር',
    englishName: 'Firfir',
    category: 'Eggs & Firfir',
    price: 200,
    emoji: '🥘',
    imageUrl: '/menu-images/m14.jpg',
    description: 'በበርበሬና ቅመማቅመም የተዘጋጀ የእንጀራ ፍርፍር',
  ),
  MenuItemModel(
    id: 'm15',
    name: 'ፓስታ በስጎ',
    englishName: 'Pasta with Sugo',
    category: 'Pasta & Rice',
    price: 200,
    emoji: '🍝🍅',
    imageUrl: '/menu-images/m3.jpg',
    description: 'በልዩ የቲማቲም ስጎ የተሰራ ትኩስ ፓስታ',
  ),
  MenuItemModel(
    id: 'm16',
    name: 'ቴስቲሶያ',
    englishName: 'Tasty Soya',
    category: 'Eggs & Firfir',
    price: 200,
    emoji: '🍲🌱',
    imageUrl: '/menu-images/m16.jpg',
    description: 'በጥሩ ቅመም የተዘጋጀ ጣፋጭ የአኩሪ አተር ወጥ (ቴስቲሶያ)',
  ),
  MenuItemModel(
    id: 'm17',
    name: 'የፍስክ ሰላጣ',
    englishName: 'Non-Fasting Salad',
    category: 'Salad',
    price: 380,
    emoji: '🥗🍗',
    imageUrl: '/menu-images/m1.jpg',
    description: 'የፍስክ ሰላጣ በትኩስ አትክልትና ፕሮቲን',
  ),
  MenuItemModel(
    id: 'm18',
    name: 'የፍስክ ሰላጣ በሩዝ',
    englishName: 'Non-Fasting Salad with Rice',
    category: 'Salad',
    price: 400,
    emoji: '🍚🍗',
    imageUrl: '/menu-images/m4.jpg',
    description: 'የፍስክ ሰላጣ ከሩዝ ጋር',
  ),
  MenuItemModel(
    id: 'm19',
    name: 'የሀብሀብ ቁርጥ',
    englishName: 'Watermelon Slices',
    category: 'Fresh Fruits / Kurt',
    price: 170,
    emoji: '🍉',
    imageUrl: '/menu-images/m13.jpg',
    description: 'ትኩስ የተቆረጠ የሀብሀብ ቁርጥ',
  ),
  MenuItemModel(
    id: 'm20',
    name: 'የፓፓያ ቁርጥ',
    englishName: 'Papaya Kurt',
    category: 'Fresh Fruits / Kurt',
    price: 170,
    emoji: '🥭',
    imageUrl: '/menu-images/m13.jpg',
    description: 'ትኩስ የተቆረጠ የፓፓያ ቁርጥ',
  ),
  MenuItemModel(
    id: 'm21',
    name: 'አትክልት',
    englishName: 'Atkelt',
    category: 'Fasting / Veggie Meals',
    price: 200,
    emoji: '🥬🥕',
    imageUrl: '/menu-images/m6.jpg',
    description: 'የጾም ትኩስ አትክልት ምግብ',
  ),
];

