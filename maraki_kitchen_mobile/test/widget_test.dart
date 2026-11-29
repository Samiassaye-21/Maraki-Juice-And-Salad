import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:maraki_kitchen_mobile/models/kitchen_order.dart';

void main() {
  test('KitchenOrder serialization & packaging tests', () {
    final item1 = OrderItem(
      id: 'm1',
      name: 'ማራኪ ኮምቦ ሳላድ',
      englishName: 'Maraki Combo Salad',
      price: 430,
      normalPrice: 430,
      qty: 2,
      containerType: 'box',
      itemType: 'food',
    );
    final item2 = OrderItem(
      id: 'j1',
      name: 'አቮካዶ ጁስ',
      englishName: 'Avocado Juice',
      price: 170,
      normalPrice: 170,
      qty: 3,
      containerType: 'cup',
      itemType: 'juice',
    );

    final order = KitchenOrder(
      id: 'test-123',
      shift: 'Day',
      staffName: 'Chef',
      waiterName: 'ሀብታሙ (Habtamu)',
      ethiopianDate: 'ህዳር 20, 2019 ዓ.ም',
      channel: 'In-Store Takeaway',
      orderType: 'Takeaway',
      paymentMethod: 'Kitchen Dispatch',
      totalAmount: 1370,
      cupsUsed: 3,
      boxesUsed: 2,
      items: [item1, item2],
      status: '🍳 በኩሽና ተዘጋጅቷል',
      createdAt: DateTime.now(),
    );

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
