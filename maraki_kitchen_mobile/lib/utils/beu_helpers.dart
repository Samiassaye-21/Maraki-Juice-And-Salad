import '../models/kitchen_models.dart';

const double beuMultiplier = 0.85;

const Set<String> _beuExcludedCategories = {
  'juices',
  'juice',
  'milkshake',
  'milkshakes',
  'drink',
  'drinks',
  'beverage',
  'beverages',
  'smoothie',
  'smoothies',
};

const List<String> _drinkNameKeywords = [
  'juice',
  'milkshake',
  'milk shake',
  'smoothie',
  'soft drink',
  'soda',
  'mineral water',
  'ጁስ',
  'ሚልክ ሼክ',
  'ሼክ',
];

double roundPricePrecision(num value) {
  return (value * 10000).roundToDouble() / 10000;
}

bool isFoodItemForBeu(MenuItemModel item) {
  if (item.containerType == 'cup') return false;
  final itemType = item.itemType.trim().toLowerCase();
  if (itemType == 'juice' ||
      itemType == 'drink' ||
      itemType == 'beverage' ||
      itemType == 'milkshake') {
    return false;
  }
  final category = item.category.trim().toLowerCase();
  if (_beuExcludedCategories.contains(category)) return false;

  final combined = '${item.name} ${item.englishName}'.toLowerCase();
  for (final kw in _drinkNameKeywords) {
    if (combined.contains(kw)) return false;
  }
  return true;
}

double computeBeuPrice(num price) {
  return roundPricePrecision(price * beuMultiplier);
}

double getDishEffectivePrice(MenuItemModel dish, String orderType) {
  if (orderType == 'Home') {
    if (dish.homePrice != null && dish.homePrice! > 0) {
      return roundPricePrecision(dish.homePrice!);
    }
    if (dish.price == 320) {
      return 300;
    }
  }
  return roundPricePrecision(dish.price);
}

String formatEtb(num value) {
  final rounded = roundPricePrecision(value);
  if (rounded == rounded.roundToDouble()) {
    return rounded.toInt().toString();
  }
  return rounded.toStringAsFixed(2).replaceAll(RegExp(r'0+$'), '').replaceAll(RegExp(r'\.$'), '');
}

