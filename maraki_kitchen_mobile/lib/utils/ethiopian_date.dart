class EthiopianMonth {
  final int id;
  final String name;
  final String english;
  final int maxDays;

  const EthiopianMonth({
    required this.id,
    required this.name,
    required this.english,
    required this.maxDays,
  });
}

class EthiopianDate {
  final int year;
  final int monthId;
  final String monthName;
  final String monthEnglish;
  final int day;
  final String formatted;

  const EthiopianDate({
    required this.year,
    required this.monthId,
    required this.monthName,
    required this.monthEnglish,
    required this.day,
    required this.formatted,
  });
}

const List<EthiopianMonth> ethiopianMonths = [
  EthiopianMonth(id: 1, name: 'መስከረም', english: 'Meskerem', maxDays: 30),
  EthiopianMonth(id: 2, name: 'ጥቅምት', english: 'Tikimt', maxDays: 30),
  EthiopianMonth(id: 3, name: 'ኅዳር', english: 'Hidar', maxDays: 30),
  EthiopianMonth(id: 4, name: 'ታኅሣሥ', english: 'Tahsas', maxDays: 30),
  EthiopianMonth(id: 5, name: 'ጥር', english: 'Tir', maxDays: 30),
  EthiopianMonth(id: 6, name: 'የካቲት', english: 'Yekatit', maxDays: 30),
  EthiopianMonth(id: 7, name: 'መጋቢት', english: 'Megabit', maxDays: 30),
  EthiopianMonth(id: 8, name: 'ሚያዝያ', english: 'Miyazya', maxDays: 30),
  EthiopianMonth(id: 9, name: 'ግንቦት', english: 'Ginbot', maxDays: 30),
  EthiopianMonth(id: 10, name: 'ሰኔ', english: 'Sene', maxDays: 30),
  EthiopianMonth(id: 11, name: 'ሐምሌ', english: 'Hamle', maxDays: 30),
  EthiopianMonth(id: 12, name: 'ነሐሴ', english: 'Nehase', maxDays: 30),
  EthiopianMonth(id: 13, name: 'ጳጉሜ', english: 'Pagume', maxDays: 6),
];

DateTime getBusinessDateTime([DateTime? date]) {
  final dt = date ?? DateTime.now();
  return dt.hour < 6 ? dt.subtract(const Duration(days: 1)) : dt;
}

String getCurrentBusinessShift([DateTime? date]) {
  final dt = date ?? DateTime.now();
  return (dt.hour >= 6 && dt.hour < 18) ? 'Day' : 'Night';
}

EthiopianDate getTodayEthiopianDate([DateTime? date]) {
  final d = getBusinessDateTime(date);
  final year = d.year;
  final month = d.month;
  final day = d.day;

  final a = (14 - month) ~/ 12;
  final y = year + 4800 - a;
  final m = month + 12 * a - 3;
  final jdn = day +
      ((153 * m + 2) ~/ 5) +
      365 * y +
      (y ~/ 4) -
      (y ~/ 100) +
      (y ~/ 400) -
      32045;

  final r = (jdn - 1723856) % 1461;
  final n = (r % 365) + 365 * (r ~/ 1460);
  final ethYear = 4 * ((jdn - 1723856) ~/ 1461) + (r ~/ 365) - (r ~/ 1460);
  final ethMonthIndex = n ~/ 30;
  final ethDay = (n % 30) + 1;

  final monthObj = ethMonthIndex >= 0 && ethMonthIndex < ethiopianMonths.length
      ? ethiopianMonths[ethMonthIndex]
      : ethiopianMonths[0];

  return EthiopianDate(
    year: ethYear,
    monthId: monthObj.id,
    monthName: monthObj.name,
    monthEnglish: monthObj.english,
    day: ethDay,
    formatted: '${monthObj.name} $ethDay, $ethYear ዓ.ም',
  );
}

String toLocalIsoDate([DateTime? d]) {
  final dt = d ?? DateTime.now();
  final y = dt.year.toString().padLeft(4, '0');
  final m = dt.month.toString().padLeft(2, '0');
  final day = dt.day.toString().padLeft(2, '0');
  return '$y-$m-$day';
}

String getOrderIsoDate(String? createdAt) {
  if (createdAt == null || createdAt.isEmpty) return '';
  final parsed = DateTime.tryParse(createdAt);
  if (parsed == null) return '';
  return toLocalIsoDate(getBusinessDateTime(parsed.toLocal()));
}

