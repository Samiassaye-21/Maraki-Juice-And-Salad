import 'package:flutter_test/flutter_test.dart';
import 'package:maraki_kitchen_mobile/main.dart';

void main() {
  testWidgets('MarakiKitchenApp renders PIN lock screen', (WidgetTester tester) async {
    await tester.pumpWidget(const MarakiKitchenApp());
    await tester.pump();
    expect(find.text('MARAKI KITCHEN POS'), findsOneWidget);
  });
}
