import 'package:flutter_test/flutter_test.dart';
import 'package:maraki_kitchen_mobile/models/kitchen_order.dart';
import 'package:maraki_kitchen_mobile/services/ethiopian_date_helper.dart';

void main() {
  test('KitchenOrder serialization & packaging tests', () {
    const item1 = OrderItem(
      id: 'm1',
      name: 'ማራኪ ኮምቦ ሳላድ',
      englishName: 'Maraki Combo Salad',
      price: 430,
      normalPrice: 430,
      basePrice: 430,
      qty: 2,
      containerType: 'box',
      itemType: 'food',
    );
    const item2 = OrderItem(
      id: 'j1',
      name: 'አቮካዶ ጁስ',
      englishName: 'Avocado Juice',
      price: 170,
      normalPrice: 170,
      basePrice: 170,
      qty: 3,
      containerType: 'cup',
      itemType: 'juice',
    );

    final order = KitchenOrder(
      id: 'test-123',
      shift: 'Day',
      staffName: 'Chef Mobile',
      waiterName: 'ሀብታሙ (Habtamu)',
      ethiopianDate: EthiopianDateHelper.toEthiopianDateString(DateTime(2026, 11, 29)),
      channel: 'In-Store',
      orderType: 'Takeaway',
      paymentMethod: 'Kitchen Dispatch',
      totalAmount: 1370,
      cupsUsed: 3,
      boxesUsed: 2,
      items: const [item1, item2],
      status: '🍳 በኩሽና ተዘጋጅቷል (Cooked by Chef)',
      createdAt: DateTime(2026, 11, 29, 10, 0),
    );

    expect(order.ethiopianDate, 'ኅዳር 20, 2019 ዓ.ም');
    expect(order.boxesUsed, 2);
    expect(order.cupsUsed, 3);
    expect(item1.isCup, false);
    expect(item2.isCup, true);

    final json = order.toJson();
    final reconstructed = KitchenOrder.fromJson(json);
    expect(reconstructed.id, 'test-123');
    expect(reconstructed.boxesUsed, 2);
    expect(reconstructed.cupsUsed, 3);
    expect(reconstructed.items.length, 2);
  });
}
