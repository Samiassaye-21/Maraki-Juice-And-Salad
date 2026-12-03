import 'package:flutter/material.dart';
import '../models/kitchen_models.dart';
import '../utils/beu_helpers.dart';
import '../utils/ethiopian_date.dart';
import '../utils/i18n.dart';

Future<Map<String, int>?> showChefOpeningBoxDialog({
  required BuildContext context,
  required EthiopianDate ethDate,
  required bool canDismiss,
  required int boxesBought,
  required int overallBoxesRemaining,
  required bool isAmharic,
  String? prevDateIso,
  int suggestedStandard = 0,
  int suggestedChofan = 0,
}) async {
  final stdController = TextEditingController(
    text: prevDateIso != null ? '$suggestedStandard' : '',
  );
  final chofanController = TextEditingController(
    text: prevDateIso != null ? '$suggestedChofan' : '',
  );
  String? errorText;
  return showDialog<Map<String, int>>(
    context: context,
    barrierDismissible: canDismiss,
    builder: (ctx) => StatefulBuilder(
      builder: (ctx, setState) => AlertDialog(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
        title: Row(
          children: [
            Container(
              padding: const EdgeInsets.all(8),
              decoration: BoxDecoration(
                color: const Color(0xFFF4F4F5),
                borderRadius: BorderRadius.circular(10),
              ),
              child: const Icon(Icons.inventory_2_rounded, color: Color(0xFF09090B)),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    isAmharic ? 'የቀኑ መነሻ: በእጅ ያሉ ቦክሶች' : 'Start of Day: Boxes in Hand',
                    style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w900),
                  ),
                  Text(
                    '${ethDate.formatted} • ${isAmharic ? 'መደበኛ እና ቻኦ ፋን ቦክሶችን ያስገቡ' : 'Enter Normal & Chao Fan boxes'}',
                    style: const TextStyle(fontSize: 11, color: Colors.grey),
                  ),
                ],
              ),
            ),
          ],
        ),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            if (prevDateIso != null)
              Container(
                margin: const EdgeInsets.only(bottom: 10),
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
                decoration: BoxDecoration(
                  color: const Color(0xFFF4F4F5),
                  borderRadius: BorderRadius.circular(8),
                  border: Border.all(color: const Color(0xFFE4E4E7)),
                ),
                child: Text(
                  isAmharic
                      ? 'ባለፈው ቀን ($prevDateIso) የቀረው: $suggestedStandard መደበኛ እና $suggestedChofan ቻኦ ፋን ቦክስ ነበር።'
                      : 'Previous day ($prevDateIso) ended with $suggestedStandard normal & $suggestedChofan Chao Fan box(es).',
                  style: const TextStyle(
                    fontSize: 11,
                    fontWeight: FontWeight.w800,
                    color: Color(0xFF09090B),
                  ),
                ),
              ),
            if (boxesBought > 0)
              Container(
                margin: const EdgeInsets.only(bottom: 10),
                padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
                decoration: BoxDecoration(
                  color: overallBoxesRemaining <= 0
                      ? const Color(0xFFFEF2F2)
                      : const Color(0xFFF4F4F5),
                  borderRadius: BorderRadius.circular(8),
                ),
                child: Text(
                  isAmharic
                      ? 'በSupabase ያለ የቦክስ ክምችት: $overallBoxesRemaining ቦክስ(ሶች)'
                      : 'Supabase Box Stock: $overallBoxesRemaining box(es) remaining',
                  style: TextStyle(
                    fontSize: 11,
                    fontWeight: FontWeight.w800,
                    color: overallBoxesRemaining <= 0
                        ? const Color(0xFFDC2626)
                        : const Color(0xFF09090B),
                  ),
                ),
              ),
            TextField(
              controller: stdController,
              keyboardType: TextInputType.number,
              autofocus: true,
              onChanged: (_) {
                if (errorText != null) setState(() => errorText = null);
              },
              style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w900),
              decoration: InputDecoration(
                labelText: isAmharic ? 'መደበኛ ቦክሶች (Normal Boxes)' : 'Normal Boxes in Hand',
                hintText: isAmharic ? 'ምሳሌ፡ 25' : 'e.g. 25',
                border: OutlineInputBorder(borderRadius: BorderRadius.circular(14)),
              ),
            ),
            const SizedBox(height: 10),
            TextField(
              controller: chofanController,
              keyboardType: TextInputType.number,
              onChanged: (_) {
                if (errorText != null) setState(() => errorText = null);
              },
              style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w900),
              decoration: InputDecoration(
                labelText: isAmharic ? 'ቻኦ ፋን ቦክሶች (Chao Fan Boxes)' : 'Chao Fan Boxes in Hand',
                hintText: isAmharic ? 'ምሳሌ፡ 10' : 'e.g. 10',
                errorText: errorText,
                errorMaxLines: 3,
                border: OutlineInputBorder(borderRadius: BorderRadius.circular(14)),
              ),
            ),
          ],
        ),
        actions: [
          if (canDismiss)
            TextButton(
              onPressed: () => Navigator.of(ctx).pop(),
              child: Text(isAmharic ? 'ይቅር' : 'Cancel'),
            ),
          ElevatedButton(
            style: ElevatedButton.styleFrom(
              backgroundColor: const Color(0xFF09090B),
              foregroundColor: Colors.white,
              elevation: 0,
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
            ),
            onPressed: () {
              final std = int.tryParse(stdController.text.trim());
              final chofan = int.tryParse(chofanController.text.trim());
              if (std == null || std < 0 || chofan == null || chofan < 0) {
                setState(() => errorText = isAmharic
                    ? 'እባክዎ ለሁለቱም ትክክለኛ ቁጥር ያስገቡ (0 ወይም ከዚያ በላይ)።'
                    : 'Please enter valid numbers (0 or more) for both.');
                return;
              }
              if (prevDateIso != null && std < suggestedStandard) {
                setState(() => errorText = isAmharic
                    ? 'መደበኛ ቦክስ ከትናንቱ ቀሪ ($suggestedStandard) ማነስ አይችልም።'
                    : 'Normal boxes cannot be less than yesterday\'s remaining ($suggestedStandard).');
                return;
              }
              if (prevDateIso != null && chofan < suggestedChofan) {
                setState(() => errorText = isAmharic
                    ? 'ቻኦ ፋን ቦክስ ከትናንቱ ቀሪ ($suggestedChofan) ማነስ አይችልም።'
                    : 'Chao Fan boxes cannot be less than yesterday\'s remaining ($suggestedChofan).');
                return;
              }
              final total = std + chofan;
              if (boxesBought > 0 && total > overallBoxesRemaining) {
                setState(() => errorText = isAmharic
                    ? 'በSupabase ካለው ክምችት ($overallBoxesRemaining) መብለጥ አይችልም።'
                    : 'Cannot exceed Supabase stock ($overallBoxesRemaining box(es) left).');
                return;
              }
              Navigator.of(ctx).pop({'standard': std, 'chofan': chofan});
            },
            child: Text(
              isAmharic ? 'አረጋግጥና ጀምር' : 'Confirm & Start',
              style: const TextStyle(fontWeight: FontWeight.w800),
            ),
          ),
        ],
      ),
    ),
  );
}

Future<Map<String, dynamic>?> showChefReceiveBoxesDialog({
  required BuildContext context,
  required int boxesInHand,
  required int storageRemaining,
  required int boxesBought,
  required bool isAmharic,
  int? neededBoxes,
}) async {
  final qtyController = TextEditingController(
    text: neededBoxes != null ? '${(neededBoxes - boxesInHand).clamp(1, 999)}' : '',
  );
  final noteController = TextEditingController();
  String boxType = 'standard_box';
  String? errorText;

  return showDialog<Map<String, dynamic>>(
    context: context,
    builder: (ctx) => StatefulBuilder(
      builder: (ctx, setState) => AlertDialog(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
        title: Text(
          isAmharic ? 'ወደ ኩሽና ቦክስ ጨምር / ተቀበል' : 'Receive / Add Boxes to Kitchen',
          style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w900),
        ),
        content: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              if (neededBoxes != null)
                Container(
                  margin: const EdgeInsets.only(bottom: 12),
                  padding: const EdgeInsets.all(10),
                  decoration: BoxDecoration(
                    color: const Color(0xFFFFF1F2),
                    border: Border.all(color: const Color(0xFFFDA4AF)),
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: Text(
                    isAmharic
                        ? '⛔ ትዕዛዝ ተከልክሏል: $neededBoxes ቦክስ ያስፈልጋል፣ በእጅዎ ያለው $boxesInHand ብቻ ነው።'
                        : '⛔ Order blocked: Needs $neededBoxes box(es), only $boxesInHand in hand. Add boxes to continue.',
                    style: const TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w800,
                      color: Color(0xFF9F1239),
                    ),
                  ),
                ),
              Row(
                children: [
                  Expanded(
                    child: _StatMiniBox(
                      label: isAmharic ? 'አሁን በእጅዎ' : 'In Hand Now',
                      value: '$boxesInHand',
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: _StatMiniBox(
                      label: isAmharic ? 'አጠቃላይ መጋዘን' : 'Overall Storage',
                      value: '$storageRemaining',
                      isAlert: storageRemaining <= 0,
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 12),
              DropdownButtonFormField<String>(
                value: boxType,
                isExpanded: true,
                decoration: InputDecoration(
                  labelText: isAmharic ? 'የቦክስ ዓይነት' : 'Box Type',
                  border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
                ),
                items: [
                  DropdownMenuItem(
                    value: 'standard_box',
                    child: Text(
                      isAmharic ? '📦 መደበኛ ቴክአዌይ ቦክስ' : '📦 Standard Takeaway Box',
                      overflow: TextOverflow.ellipsis,
                    ),
                  ),
                  DropdownMenuItem(
                    value: 'chofan_box',
                    child: Text(
                      isAmharic ? '🥡 ቻኦ ፋን ቦክስ' : '🥡 Chao Fan Box',
                      overflow: TextOverflow.ellipsis,
                    ),
                  ),
                ],
                onChanged: (v) => setState(() => boxType = v ?? 'standard_box'),
              ),
              const SizedBox(height: 10),
              TextField(
                controller: qtyController,
                keyboardType: TextInputType.number,
                autofocus: true,
                onChanged: (_) {
                  if (errorText != null) setState(() => errorText = null);
                },
                decoration: InputDecoration(
                  labelText: isAmharic ? 'የተጨመረው ብዛት *' : 'Quantity Added *',
                  hintText: isAmharic ? 'ምሳሌ፡ 20' : 'e.g. 20',
                  errorText: errorText,
                  errorMaxLines: 3,
                  border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
                ),
              ),
              const SizedBox(height: 10),
              TextField(
                controller: noteController,
                decoration: InputDecoration(
                  labelText: isAmharic ? 'ማስታወሻ (አማራጭ)' : 'Note (optional)',
                  hintText: isAmharic ? 'ምሳሌ፡ 1 ፓኬት ከመጋዘን ተወሰደ' : 'e.g. Took 1 pack from store',
                  border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
                ),
              ),
            ],
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(),
            child: Text(isAmharic ? 'ይቅር' : 'Cancel'),
          ),
          ElevatedButton(
            style: ElevatedButton.styleFrom(
              backgroundColor: const Color(0xFF09090B),
              foregroundColor: Colors.white,
              elevation: 0,
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
            ),
            onPressed: () {
              final qty = int.tryParse(qtyController.text.trim()) ?? 0;
              if (qty <= 0) {
                setState(() => errorText = isAmharic ? 'ከ 0 በላይ ቁጥር ያስገቡ።' : 'Enter a quantity greater than 0.');
                return;
              }
              if (boxesBought > 0 && qty > storageRemaining) {
                setState(() => errorText = storageRemaining <= 0
                    ? (isAmharic ? 'በመጋዘን ውስጥ ቦክስ የለም (0)። አድሚን መጀመሪያ ግዥ ይመዝግብ።' : 'Overall storage stock is 0 in Supabase. Admin must record a box purchase first.')
                    : (isAmharic ? 'በመጋዘን ውስጥ የቀረው $storageRemaining ቦክስ ብቻ ነው።' : 'Only $storageRemaining box(es) available in Supabase storage.'));
                return;
              }
              Navigator.of(ctx).pop({
                'qty': qty,
                'boxType': boxType,
                'note': noteController.text.trim(),
              });
            },
            child: Text(
              isAmharic ? 'ቦክስ ጨምር' : 'Add Boxes',
              style: const TextStyle(fontWeight: FontWeight.w800),
            ),
          ),
        ],
      ),
    ),
  );
}

class _StatMiniBox extends StatelessWidget {
  final String label;
  final String value;
  final bool isAlert;
  const _StatMiniBox({required this.label, required this.value, this.isAlert = false});

  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(10),
      decoration: BoxDecoration(
        color: isAlert ? const Color(0xFFFEF2F2) : const Color(0xFFF4F4F5),
        borderRadius: BorderRadius.circular(12),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(label, style: const TextStyle(fontSize: 10, color: Colors.black54, fontWeight: FontWeight.w700)),
          Text(
            '$value boxes',
            style: TextStyle(
              fontSize: 14,
              fontWeight: FontWeight.w900,
              color: isAlert ? const Color(0xFFDC2626) : const Color(0xFF09090B),
            ),
          ),
        ],
      ),
    );
  }
}

Future<EthiopianDate?> showEthiopianDatePickerModal({
  required BuildContext context,
  required EthiopianDate current,
}) async {
  int monthId = current.monthId;
  int day = current.day;
  int year = current.year;

  return showDialog<EthiopianDate>(
    context: context,
    builder: (ctx) => StatefulBuilder(
      builder: (ctx, setState) {
        final mObj = ethiopianMonths.firstWhere((m) => m.id == monthId);
        if (day > mObj.maxDays) day = mObj.maxDays;
        final preview = '${mObj.name} $day, $year ዓ.ም';
        return AlertDialog(
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(24)),
          title: Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              const Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('የኢትዮጵያ ቀን መምረጫ', style: TextStyle(fontSize: 14, fontWeight: FontWeight.w900)),
                    Text('Ethiopian Calendar Date', style: TextStyle(fontSize: 10, color: Colors.grey)),
                  ],
                ),
              ),
              TextButton.icon(
                onPressed: () => Navigator.of(ctx).pop(getTodayEthiopianDate()),
                icon: const Icon(Icons.refresh, size: 14, color: Color(0xFFB45309)),
                label: const Text(
                  'ዛሬ (Today)',
                  style: TextStyle(fontSize: 11, fontWeight: FontWeight.w900, color: Color(0xFFB45309)),
                ),
              ),
            ],
          ),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                width: double.infinity,
                padding: const EdgeInsets.symmetric(vertical: 12, horizontal: 14),
                margin: const EdgeInsets.only(bottom: 14),
                decoration: BoxDecoration(
                  color: const Color(0xFFF4F4F5),
                  borderRadius: BorderRadius.circular(10),
                  border: Border.all(color: const Color(0xFFE4E4E7)),
                ),
                child: Text(
                  preview,
                  textAlign: TextAlign.center,
                  style: const TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.w900,
                    color: Color(0xFF09090B),
                  ),
                ),
              ),
              DropdownButtonFormField<int>(
                value: monthId,
                isExpanded: true,
                decoration: InputDecoration(
                  labelText: 'ወር (Month)',
                  border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
                ),
                items: ethiopianMonths
                    .map((m) => DropdownMenuItem(
                          value: m.id,
                          child: Text('${m.name} (${m.english})', overflow: TextOverflow.ellipsis),
                        ))
                    .toList(),
                onChanged: (v) => setState(() => monthId = v ?? monthId),
              ),
              const SizedBox(height: 10),
              DropdownButtonFormField<int>(
                value: year,
                decoration: InputDecoration(
                  labelText: 'ዓመት (Year)',
                  border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
                ),
                items: [year - 1, year, year + 1]
                    .map((y) => DropdownMenuItem(value: y, child: Text('$y')))
                    .toList(),
                onChanged: (v) => setState(() => year = v ?? year),
              ),
              const SizedBox(height: 10),
              GridView.count(
                crossAxisCount: 6,
                shrinkWrap: true,
                physics: const NeverScrollableScrollPhysics(),
                mainAxisSpacing: 4,
                crossAxisSpacing: 4,
                childAspectRatio: 1.25,
                children: List.generate(mObj.maxDays, (i) => i + 1).map((d) {
                  final sel = day == d;
                  return InkWell(
                    onTap: () => setState(() => day = d),
                    borderRadius: BorderRadius.circular(8),
                    child: Container(
                      decoration: BoxDecoration(
                        color: sel ? const Color(0xFF09090B) : const Color(0xFFF4F4F5),
                        borderRadius: BorderRadius.circular(8),
                      ),
                      child: Center(
                        child: Text(
                          '$d',
                          style: TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w900,
                            color: sel ? Colors.white : null,
                          ),
                        ),
                      ),
                    ),
                  );
                }).toList(),
              ),
            ],
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.of(ctx).pop(),
              child: const Text('Cancel'),
            ),
            ElevatedButton(
              style: ElevatedButton.styleFrom(
                backgroundColor: const Color(0xFF09090B),
                foregroundColor: Colors.white,
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
              ),
              onPressed: () => Navigator.of(ctx).pop(EthiopianDate(
                year: year,
                monthId: mObj.id,
                monthName: mObj.name,
                monthEnglish: mObj.english,
                day: day,
                formatted: preview,
              )),
              child: const Text('Apply Date', style: TextStyle(fontWeight: FontWeight.w800)),
            ),
          ],
        );
      },
    ),
  );
}

Future<Map<String, dynamic>?> showCheckoutWizardModal({
  required BuildContext context,
  required List<CartItemModel> cart,
  required List<WaiterModel> waiters,
  required String initialOrderType,
  required String initialShiftType,
  required String initialWaiter,
  required bool isAmharic,
}) async {
  final t = KitchenStrings(isAmharic);
  int step = 1;
  String orderType = initialOrderType;
  String shiftType = initialShiftType;
  String waiter = initialWaiter;
  final beuIdCtrl = TextEditingController();

  return showModalBottomSheet<Map<String, dynamic>>(
    context: context,
    isScrollControlled: true,
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
    ),
    builder: (ctx) => StatefulBuilder(
      builder: (ctx, setState) {
        final effectiveType = shiftType == 'BEU' ? 'Takeaway' : orderType;
        final totalEtb = cart.fold<double>(
          0,
          (s, i) => s + getDishEffectivePrice(i.dish, effectiveType) * i.qty,
        );
        final boxesOut = effectiveType == 'Home'
            ? 0
            : cart.fold<int>(0, (s, i) => s + (i.dish.isJuice ? 0 : i.qty));

        return Padding(
          padding: EdgeInsets.only(
            left: 20,
            right: 20,
            top: 20,
            bottom: MediaQuery.of(ctx).viewInsets.bottom + 20,
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text(
                    step == 1
                        ? (isAmharic ? '1/3 • የአገልግሎት ዓይነት' : '1/3 • Service Type')
                        : step == 2
                            ? (isAmharic ? '2/3 • ፈረቃ እና መስመር' : '2/3 • Shift & Channel')
                            : '3/3 • ${t.selectWaiter}',
                    style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w900),
                  ),
                  Text(
                    '${formatEtb(totalEtb)} ETB • $boxesOut box(es)',
                    style: const TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w900,
                      color: Color(0xFF09090B),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 16),
              if (step == 1) ...[
                Row(
                  children: [
                    Expanded(
                      child: _ChoiceCard(
                        title: t.takeaway,
                        subtitle: t.takeawayBox,
                        icon: Icons.inventory_2_rounded,
                        selected: orderType == 'Takeaway',
                        onTap: () => setState(() => orderType = 'Takeaway'),
                      ),
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: _ChoiceCard(
                        title: t.homeDineIn,
                        subtitle: t.dineInHome,
                        icon: Icons.home_rounded,
                        selected: orderType == 'Home',
                        onTap: () => setState(() {
                          orderType = 'Home';
                          if (shiftType == 'BEU') shiftType = 'Day';
                        }),
                      ),
                    ),
                  ],
                ),
              ] else if (step == 2) ...[
                Row(
                  children: [
                    Expanded(
                      child: _ChoiceCard(
                        title: t.dayShift,
                        subtitle: '6:00 AM – 6:00 PM',
                        icon: Icons.wb_sunny_rounded,
                        selected: shiftType == 'Day',
                        onTap: () => setState(() => shiftType = 'Day'),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: _ChoiceCard(
                        title: t.nightShift,
                        subtitle: '6:00 PM – 6:00 AM',
                        icon: Icons.nightlight_round,
                        selected: shiftType == 'Night',
                        onTap: () => setState(() => shiftType = 'Night'),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: _ChoiceCard(
                        title: 'BEU',
                        subtitle: 'Delivery',
                        icon: Icons.delivery_dining_rounded,
                        selected: shiftType == 'BEU',
                        onTap: () => setState(() {
                          shiftType = 'BEU';
                          orderType = 'Takeaway';
                          waiter = 'የቢዩ አሽከርካሪ (BEU Driver)';
                        }),
                      ),
                    ),
                  ],
                ),
                if (shiftType == 'BEU') ...[
                  const SizedBox(height: 12),
                  TextField(
                    controller: beuIdCtrl,
                    decoration: InputDecoration(
                      labelText: 'BEU Order ID (optional)',
                      hintText: 'e.g. BEU-1024',
                      border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
                    ),
                  ),
                ],
              ] else ...[
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: waiters.map((w) {
                    final sel = waiter == w.fullName;
                    return ChoiceChip(
                      label: Text('${w.emoji} ${w.fullName}'),
                      selected: sel,
                      selectedColor: const Color(0xFFF4F4F5),
                      onSelected: (_) => setState(() => waiter = w.fullName),
                    );
                  }).toList(),
                ),
              ],
              const SizedBox(height: 18),
              Row(
                children: [
                  if (step > 1)
                    OutlinedButton(
                      onPressed: () => setState(() => step--),
                      child: Text(isAmharic ? 'ተመለስ' : 'Back'),
                    ),
                  if (step > 1) const SizedBox(width: 10),
                  Expanded(
                    child: ElevatedButton(
                      style: ElevatedButton.styleFrom(
                        backgroundColor: const Color(0xFF09090B),
                        foregroundColor: Colors.white,
                        padding: const EdgeInsets.symmetric(vertical: 14),
                        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                      ),
                      onPressed: () {
                        if (step < 3) {
                          setState(() => step++);
                        } else {
                          Navigator.of(ctx).pop({
                            'orderType': effectiveType,
                            'shiftType': shiftType,
                            'waiter': waiter,
                            'beuOrderId': beuIdCtrl.text.trim(),
                          });
                        }
                      },
                      child: Text(
                        step < 3 ? (isAmharic ? 'ቀጣይ' : 'Next') : t.submitOrder,
                        style: const TextStyle(fontWeight: FontWeight.w900),
                      ),
                    ),
                  ),
                ],
              ),
            ],
          ),
        );
      },
    ),
  );
}

class _ChoiceCard extends StatelessWidget {
  final String title;
  final String subtitle;
  final IconData icon;
  final bool selected;
  final VoidCallback onTap;

  const _ChoiceCard({
    required this.title,
    required this.subtitle,
    required this.icon,
    required this.selected,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(16),
      child: Container(
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(10),
          border: Border.all(
            color: selected ? const Color(0xFF09090B) : const Color(0xFFE4E4E7),
            width: selected ? 1.5 : 1,
          ),
          color: selected ? const Color(0xFFF4F4F5) : null,
        ),
        child: Column(
          children: [
            Icon(icon, color: selected ? const Color(0xFF09090B) : const Color(0xFF71717A)),
            const SizedBox(height: 6),
            Text(
              title,
              textAlign: TextAlign.center,
              style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w900),
            ),
            Text(
              subtitle,
              textAlign: TextAlign.center,
              style: const TextStyle(fontSize: 10, color: Colors.grey),
            ),
          ],
        ),
      ),
    );
  }
}

Future<bool?> showCurrentOrderSheet({
  required BuildContext context,
  required List<CartItemModel> cart,
  required String orderType,
  required bool isAmharic,
  required void Function(String dishId, int delta) onUpdateQty,
  required void Function(String dishId) onRemoveItem,
  required VoidCallback onClearCart,
}) async {
  final t = KitchenStrings(isAmharic);
  return showModalBottomSheet<bool>(
    context: context,
    isScrollControlled: true,
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
    ),
    builder: (ctx) => StatefulBuilder(
      builder: (ctx, setModalState) {
        final totalEtb = cart.fold<double>(
          0,
          (s, c) => s + getDishEffectivePrice(c.dish, orderType) * c.qty,
        );
        final totalQty = cart.fold<int>(0, (s, c) => s + c.qty);

        return ConstrainedBox(
          constraints: BoxConstraints(
            maxHeight: MediaQuery.of(ctx).size.height * 0.8,
          ),
          child: Padding(
            padding: const EdgeInsets.fromLTRB(16, 16, 16, 20),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Row(
                      children: [
                        Container(
                          padding: const EdgeInsets.all(8),
                          decoration: BoxDecoration(
                            color: const Color(0xFFF4F4F5),
                            borderRadius: BorderRadius.circular(10),
                          ),
                          child: const Icon(Icons.shopping_bag_rounded, color: Color(0xFF09090B), size: 18),
                        ),
                        const SizedBox(width: 10),
                        Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              t.currentOrder,
                              style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w900),
                            ),
                            Text(
                              '$totalQty item(s) • ${formatEtb(totalEtb)} ETB',
                              style: const TextStyle(fontSize: 11, color: Colors.grey, fontWeight: FontWeight.w700),
                            ),
                          ],
                        ),
                      ],
                    ),
                    if (cart.isNotEmpty)
                      TextButton.icon(
                        onPressed: () {
                          onClearCart();
                          Navigator.of(ctx).pop(false);
                        },
                        icon: const Icon(Icons.delete_sweep_outlined, size: 16, color: Color(0xFFE11D48)),
                        label: Text(
                          t.clearCart,
                          style: const TextStyle(color: Color(0xFFE11D48), fontWeight: FontWeight.w800, fontSize: 12),
                        ),
                      ),
                  ],
                ),
                const Divider(height: 20),
                if (cart.isEmpty)
                  Padding(
                    padding: const EdgeInsets.symmetric(vertical: 28),
                    child: Center(
                      child: Text(
                        t.emptyCart,
                        style: const TextStyle(color: Colors.grey, fontWeight: FontWeight.w700),
                      ),
                    ),
                  )
                else
                  Flexible(
                    child: ListView.separated(
                      shrinkWrap: true,
                      itemCount: cart.length,
                      separatorBuilder: (_, __) => const SizedBox(height: 8),
                      itemBuilder: (_, idx) {
                        final item = cart[idx];
                        final unitPrice = getDishEffectivePrice(item.dish, orderType);
                        return Container(
                          padding: const EdgeInsets.all(10),
                          decoration: BoxDecoration(
                            borderRadius: BorderRadius.circular(14),
                            border: Border.all(color: Colors.grey.withValues(alpha: 0.25)),
                          ),
                          child: Row(
                            children: [
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      item.dish.name,
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w900),
                                    ),
                                    Text(
                                      '${formatEtb(unitPrice)} ETB × ${item.qty} = ${formatEtb(unitPrice * item.qty)} ETB',
                                      style: const TextStyle(fontSize: 11, color: Color(0xFF71717A), fontWeight: FontWeight.w800),
                                    ),
                                  ],
                                ),
                              ),
                              Row(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  IconButton(
                                    onPressed: () {
                                      onUpdateQty(item.dish.id, -1);
                                      setModalState(() {});
                                      if (cart.isEmpty) Navigator.of(ctx).pop(false);
                                    },
                                    visualDensity: VisualDensity.compact,
                                    icon: const Icon(Icons.remove_circle_outline, size: 20),
                                  ),
                                  Text(
                                    '${item.qty}',
                                    style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w900),
                                  ),
                                  IconButton(
                                    onPressed: () {
                                      onUpdateQty(item.dish.id, 1);
                                      setModalState(() {});
                                    },
                                    visualDensity: VisualDensity.compact,
                                    icon: const Icon(Icons.add_circle_outline, size: 20, color: Color(0xFF09090B)),
                                  ),
                                  IconButton(
                                    onPressed: () {
                                      onRemoveItem(item.dish.id);
                                      setModalState(() {});
                                      if (cart.isEmpty) Navigator.of(ctx).pop(false);
                                    },
                                    visualDensity: VisualDensity.compact,
                                    icon: const Icon(Icons.delete_outline, size: 19, color: Color(0xFFE11D48)),
                                  ),
                                ],
                              ),
                            ],
                          ),
                        );
                      },
                    ),
                  ),
                const SizedBox(height: 14),
                ElevatedButton.icon(
                  style: ElevatedButton.styleFrom(
                    backgroundColor: const Color(0xFF09090B),
                    foregroundColor: Colors.white,
                    padding: const EdgeInsets.symmetric(vertical: 14),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                  ),
                  onPressed: cart.isEmpty ? null : () => Navigator.of(ctx).pop(true),
                  icon: const Icon(Icons.send_rounded, size: 16),
                  label: Text(
                    '${t.confirmOrder} • ${formatEtb(totalEtb)} ETB',
                    style: const TextStyle(fontWeight: FontWeight.w900),
                  ),
                ),
              ],
            ),
          ),
        );
      },
    ),
  );
}

Future<void> showOrderSuccessDialog({
  required BuildContext context,
  required OrderModel order,
}) async {
  bool closed = false;
  Future.delayed(const Duration(milliseconds: 2500), () {
    if (!closed && context.mounted && Navigator.of(context).canPop()) {
      closed = true;
      Navigator.of(context).pop();
    }
  });

  await showDialog<void>(
    context: context,
    barrierDismissible: true,
    builder: (ctx) => Dialog(
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(28)),
      clipBehavior: Clip.antiAlias,
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Container(
            color: const Color(0xFF09090B),
            padding: const EdgeInsets.all(20),
            child: Column(
              children: [
                Container(
                  width: 52,
                  height: 52,
                  decoration: BoxDecoration(
                    color: Colors.white.withValues(alpha: 0.2),
                    shape: BoxShape.circle,
                  ),
                  child: const Icon(Icons.check_rounded, color: Colors.white, size: 30),
                ),
                const SizedBox(height: 10),
                const Text(
                  'ትዕዛዙ በተሳካ ሁኔታ ተልኳል!',
                  textAlign: TextAlign.center,
                  style: TextStyle(color: Colors.white, fontSize: 16, fontWeight: FontWeight.w900),
                ),
                const SizedBox(height: 4),
                Text(
                  order.items.map((i) => '${i['qty']}x ${i['name']}').join(', '),
                  textAlign: TextAlign.center,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(color: Colors.white.withValues(alpha: 0.9), fontSize: 12, fontWeight: FontWeight.w600),
                ),
                const SizedBox(height: 8),
                Text(
                  '${formatEtb(order.totalAmount)} ETB',
                  style: const TextStyle(color: Colors.white, fontSize: 20, fontWeight: FontWeight.w900),
                ),
              ],
            ),
          ),
          Padding(
            padding: const EdgeInsets.all(18),
            child: Column(
              children: [
                _SuccessRow(icon: Icons.calendar_today_rounded, label: 'ቀን', value: order.ethiopianDate),
                const SizedBox(height: 10),
                _SuccessRow(icon: Icons.wb_sunny_rounded, label: 'ፈረቃ', value: '${order.shift} • ${order.channel}'),
                const SizedBox(height: 10),
                _SuccessRow(
                  icon: Icons.shopping_bag_rounded,
                  label: 'አገልግሎት',
                  value: order.orderType == 'Home' ? 'ቤት ውስጥ Home' : 'ቴክአዌይ Takeaway',
                ),
                const SizedBox(height: 10),
                _SuccessRow(icon: Icons.person_rounded, label: 'የወሰደው', value: order.waiterName),
                const SizedBox(height: 10),
                _SuccessRow(
                  icon: Icons.inventory_2_rounded,
                  label: 'የወጣ ቦክስ',
                  value: order.orderType == 'Home' ? '0 Takeaway Box' : '${order.boxesCount} Takeaway Box',
                ),
                const SizedBox(height: 16),
                SizedBox(
                  width: double.infinity,
                  child: ElevatedButton.icon(
                    style: ElevatedButton.styleFrom(
                      backgroundColor: const Color(0xFF09090B),
                      foregroundColor: Colors.white,
                      padding: const EdgeInsets.symmetric(vertical: 13),
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18)),
                    ),
                    onPressed: () {
                      closed = true;
                      Navigator.of(ctx).pop();
                    },
                    icon: const Icon(Icons.arrow_back_rounded, size: 18),
                    label: const Text(
                      'ወደ ምግብ መምረጫው ተመለስ (2.5s)',
                      style: TextStyle(fontWeight: FontWeight.w900, fontSize: 12),
                    ),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    ),
  );
  closed = true;
}

class _SuccessRow extends StatelessWidget {
  final IconData icon;
  final String label;
  final String value;

  const _SuccessRow({required this.icon, required this.label, required this.value});

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisAlignment: MainAxisAlignment.spaceBetween,
      children: [
        Row(
          children: [
            Icon(icon, size: 15, color: const Color(0xFF7A837C)),
            const SizedBox(width: 8),
            Text(label, style: const TextStyle(fontSize: 12, color: Color(0xFF5A625B), fontWeight: FontWeight.w700)),
          ],
        ),
        Flexible(
          child: Text(
            value,
            textAlign: TextAlign.right,
            overflow: TextOverflow.ellipsis,
            style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w900),
          ),
        ),
      ],
    );
  }
}

Future<Map<String, dynamic>?> showEditSubmittedOrderSheet({
  required BuildContext context,
  required OrderModel order,
  required List<MenuItemModel> menu,
  required List<WaiterModel> waiters,
  required bool isAmharic,
}) async {
  final editItems = order.items.map((e) => Map<String, dynamic>.from(e)).toList();
  MenuItemModel? selectedDish = menu.isNotEmpty ? menu.first : null;
  final waiterNames = <String>[
    for (final w in waiters) w.fullName,
  ];
  if (order.waiterName.isNotEmpty && !waiterNames.contains(order.waiterName)) {
    waiterNames.insert(0, order.waiterName);
  }
  String selectedWaiter = order.waiterName.isNotEmpty
      ? order.waiterName
      : (waiterNames.isNotEmpty ? waiterNames.first : '');
  bool confirmDelete = false;

  bool isJuiceItem(Map<String, dynamic> item) {
    final id = (item['id'] ?? '').toString();
    final cat = (item['category'] ?? '').toString().toLowerCase();
    final ct = (item['containerType'] ?? '').toString().toLowerCase();
    return ct == 'cup' || cat == 'juice' || id.startsWith('j');
  }

  return showModalBottomSheet<Map<String, dynamic>>(
    context: context,
    isScrollControlled: true,
    backgroundColor: Colors.transparent,
    builder: (ctx) => StatefulBuilder(
      builder: (ctx, setState) {
        final theme = Theme.of(ctx);
        final isDark = theme.brightness == Brightness.dark;
        final bg = isDark ? const Color(0xFF141815) : Colors.white;
        final border = isDark ? const Color(0xFF2B312C) : const Color(0xFFE4E4E7);
        final subColor = isDark ? const Color(0xFF9AA39B) : const Color(0xFF71717A);

        final totalEtb = roundPricePrecision(
          editItems.fold<double>(
            0,
            (s, i) => s + (((i['price'] as num?)?.toDouble() ?? 0) * ((i['qty'] as num?)?.toInt() ?? 1)),
          ),
        );
        final boxesUsed = order.orderType == 'Takeaway'
            ? editItems.fold<int>(0, (s, i) => s + (isJuiceItem(i) ? 0 : ((i['qty'] as num?)?.toInt() ?? 1)))
            : 0;
        final cupsUsed = editItems.fold<int>(
          0,
          (s, i) => s + (isJuiceItem(i) ? ((i['qty'] as num?)?.toInt() ?? 1) : 0),
        );

        void changeQty(int index, int delta) {
          setState(() {
            confirmDelete = false;
            final current = (editItems[index]['qty'] as num?)?.toInt() ?? 1;
            final next = current + delta;
            if (next <= 0) {
              editItems.removeAt(index);
            } else {
              editItems[index]['qty'] = next;
            }
          });
        }

        void addSelectedDish() {
          final dish = selectedDish;
          if (dish == null) return;
          setState(() {
            confirmDelete = false;
            final existingIdx = editItems.indexWhere((i) => (i['id'] ?? '').toString() == dish.id);
            if (existingIdx >= 0) {
              final cur = (editItems[existingIdx]['qty'] as num?)?.toInt() ?? 1;
              editItems[existingIdx]['qty'] = cur + 1;
            } else {
              final normalFinal = getDishEffectivePrice(dish, order.orderType);
              final applyBeu = order.isBeuOrder && isFoodItemForBeu(dish);
              final effective = applyBeu ? computeBeuPrice(dish.price) : normalFinal;
              editItems.add({
                'id': dish.id,
                'name': dish.name,
                'englishName': dish.englishName,
                'category': dish.category,
                'containerType': dish.containerType,
                'qty': 1,
                'price': effective,
                'normalPrice': normalFinal,
                'isBeuItem': applyBeu,
              });
            }
          });
        }

        return Container(
          decoration: BoxDecoration(
            color: bg,
            borderRadius: const BorderRadius.vertical(top: Radius.circular(28)),
          ),
          padding: EdgeInsets.fromLTRB(
            18,
            14,
            18,
            MediaQuery.of(ctx).viewInsets.bottom + 18,
          ),
          child: SafeArea(
            top: false,
            child: SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Center(
                    child: Container(
                      width: 40,
                      height: 4,
                      decoration: BoxDecoration(
                        color: border,
                        borderRadius: BorderRadius.circular(4),
                      ),
                    ),
                  ),
                  const SizedBox(height: 12),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            isAmharic ? 'ትዕዛዝ አስተካክል / ሰርዝ' : 'Edit or Delete Order',
                            style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w900),
                          ),
                          const SizedBox(height: 2),
                          Text(
                            '${order.waiterName} • ${order.shift} • ${order.timestamp}',
                            style: TextStyle(fontSize: 11, color: subColor, fontWeight: FontWeight.w700),
                          ),
                        ],
                      ),
                      IconButton(
                        onPressed: () => Navigator.of(ctx).pop(),
                        icon: const Icon(Icons.close_rounded),
                      ),
                    ],
                  ),
                  const SizedBox(height: 12),
                  if (waiterNames.isNotEmpty) ...[
                    DropdownButtonFormField<String>(
                      initialValue: selectedWaiter,
                      isExpanded: true,
                      decoration: InputDecoration(
                        contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                        border: OutlineInputBorder(borderRadius: BorderRadius.circular(10)),
                        labelText: isAmharic ? 'አስተናጋጅ / አዛውር (Waiter)' : 'Waiter / Transfer Order',
                      ),
                      items: waiterNames
                          .map(
                            (name) => DropdownMenuItem(
                              value: name,
                              child: Text(
                                name,
                                overflow: TextOverflow.ellipsis,
                                style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700),
                              ),
                            ),
                          )
                          .toList(),
                      onChanged: (val) {
                        if (val != null) setState(() => selectedWaiter = val);
                      },
                    ),
                    const SizedBox(height: 12),
                  ],
                  if (editItems.isEmpty)
                    Container(
                      padding: const EdgeInsets.all(16),
                      decoration: BoxDecoration(
                        borderRadius: BorderRadius.circular(14),
                        border: Border.all(color: border),
                      ),
                      child: Text(
                        isAmharic
                            ? 'ሁሉም ምግቦች ተነስተዋል። ምግብ ይጨምሩ ወይም ትዕዛዙን ይሰርዙ።'
                            : 'All items removed. Add a dish below or delete this order.',
                        textAlign: TextAlign.center,
                        style: TextStyle(fontSize: 12, color: subColor, fontWeight: FontWeight.w700),
                      ),
                    )
                  else
                    for (int i = 0; i < editItems.length; i++)
                      Container(
                        margin: const EdgeInsets.only(bottom: 8),
                        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                        decoration: BoxDecoration(
                          borderRadius: BorderRadius.circular(14),
                          border: Border.all(color: border),
                        ),
                        child: Row(
                          children: [
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    isAmharic
                                        ? (editItems[i]['name'] ?? '').toString()
                                        : (editItems[i]['englishName'] ?? editItems[i]['name'] ?? '').toString(),
                                    style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w800),
                                  ),
                                  const SizedBox(height: 2),
                                  Text(
                                    '${formatEtb(((editItems[i]['price'] as num?)?.toDouble() ?? 0))} ETB',
                                    style: TextStyle(fontSize: 11, color: subColor, fontWeight: FontWeight.w700),
                                  ),
                                ],
                              ),
                            ),
                            IconButton(
                              visualDensity: VisualDensity.compact,
                              onPressed: () => changeQty(i, -1),
                              icon: const Icon(Icons.remove_circle_outline_rounded, size: 20),
                            ),
                            SizedBox(
                              width: 24,
                              child: Text(
                                '${(editItems[i]['qty'] as num?)?.toInt() ?? 1}',
                                textAlign: TextAlign.center,
                                style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w900),
                              ),
                            ),
                            IconButton(
                              visualDensity: VisualDensity.compact,
                              onPressed: () => changeQty(i, 1),
                              icon: const Icon(Icons.add_circle_outline_rounded, size: 20),
                            ),
                            IconButton(
                              visualDensity: VisualDensity.compact,
                              onPressed: () => setState(() {
                                confirmDelete = false;
                                editItems.removeAt(i);
                              }),
                              icon: const Icon(Icons.delete_outline_rounded, size: 20, color: Color(0xFFDC2626)),
                            ),
                          ],
                        ),
                      ),
                  if (menu.isNotEmpty) ...[
                    const SizedBox(height: 6),
                    Row(
                      children: [
                        Expanded(
                          child: DropdownButtonFormField<MenuItemModel>(
                            initialValue: selectedDish,
                            isExpanded: true,
                            decoration: InputDecoration(
                              contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                              border: OutlineInputBorder(borderRadius: BorderRadius.circular(14)),
                              labelText: isAmharic ? 'ምግብ ጨምር' : 'Add Dish',
                            ),
                            items: menu
                                .map(
                                  (d) => DropdownMenuItem(
                                    value: d,
                                    child: Text(
                                      '${isAmharic ? d.name : d.englishName} (${formatEtb(d.price)})',
                                      overflow: TextOverflow.ellipsis,
                                      style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700),
                                    ),
                                  ),
                                )
                                .toList(),
                            onChanged: (val) => setState(() => selectedDish = val),
                          ),
                        ),
                        const SizedBox(width: 8),
                        ElevatedButton.icon(
                          style: ElevatedButton.styleFrom(
                            backgroundColor: const Color(0xFF18181B),
                            foregroundColor: Colors.white,
                            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 14),
                            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                          ),
                          onPressed: addSelectedDish,
                          icon: const Icon(Icons.add_rounded, size: 18),
                          label: Text(isAmharic ? 'ጨምር' : 'Add', style: const TextStyle(fontWeight: FontWeight.w900)),
                        ),
                      ],
                    ),
                  ],
                  const SizedBox(height: 14),
                  Container(
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(
                      color: isDark ? const Color(0xFF1E2420) : const Color(0xFFF4F4F5),
                      borderRadius: BorderRadius.circular(14),
                    ),
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        Text(
                          '$boxesUsed box(es) • $cupsUsed cup(s)',
                          style: TextStyle(fontSize: 12, color: subColor, fontWeight: FontWeight.w700),
                        ),
                        Text(
                          '${formatEtb(totalEtb)} ETB',
                          style: const TextStyle(
                            fontSize: 15,
                            fontWeight: FontWeight.w900,
                            color: Color(0xFF09090B),
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 14),
                  Row(
                    children: [
                      Expanded(
                        child: OutlinedButton.icon(
                          style: OutlinedButton.styleFrom(
                            foregroundColor: const Color(0xFFDC2626),
                            side: const BorderSide(color: Color(0xFFDC2626)),
                            padding: const EdgeInsets.symmetric(vertical: 14),
                            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
                          ),
                          onPressed: () {
                            if (!confirmDelete) {
                              setState(() => confirmDelete = true);
                            } else {
                              Navigator.of(ctx).pop({'action': 'delete'});
                            }
                          },
                          icon: const Icon(Icons.delete_forever_rounded, size: 18),
                          label: Text(
                            confirmDelete
                                ? (isAmharic ? 'እርግጠኛ ነዎት? ይጫኑ' : 'Confirm Delete?')
                                : (isAmharic ? 'ትዕዛዙን ሰርዝ' : 'Delete Order'),
                            style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 12),
                          ),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: ElevatedButton.icon(
                          style: ElevatedButton.styleFrom(
                            backgroundColor: const Color(0xFF09090B),
                            foregroundColor: Colors.white,
                            elevation: 0,
                            padding: const EdgeInsets.symmetric(vertical: 14),
                            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(8)),
                          ),
                          onPressed: editItems.isEmpty
                              ? null
                              : () {
                                  final updated = OrderModel(
                                    id: order.id,
                                    chefName: order.chefName,
                                    shift: order.shift,
                                    channel: order.channel,
                                    orderType: order.orderType,
                                    waiterName: selectedWaiter,
                                    status: order.status,
                                    ethiopianDate: order.ethiopianDate,
                                    beuOrderId: order.beuOrderId,
                                    paymentMethod: order.paymentMethod,
                                    totalAmount: totalEtb,
                                    boxesCount: boxesUsed,
                                    cupsCount: cupsUsed,
                                    isBeuOrder: order.isBeuOrder,
                                    items: editItems,
                                    timestamp: order.timestamp,
                                    createdAt: order.createdAt,
                                  );
                                  Navigator.of(ctx).pop({'action': 'save', 'order': updated});
                                },
                          icon: const Icon(Icons.check_rounded, size: 18),
                          label: Text(
                            isAmharic ? 'ለውጡን አስቀምጥ' : 'Save Changes',
                            style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 12),
                          ),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),
        );
      },
    ),
  );
}

