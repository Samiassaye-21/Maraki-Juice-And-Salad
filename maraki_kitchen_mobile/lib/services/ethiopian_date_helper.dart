class EthiopianDateHelper {
  static const List<String> ethMonthNames = [
    'መስከረም',
    'ጥቅምት',
    'ኅዳር',
    'ታኅሣሥ',
    'ጥር',
    'የካቲት',
    'መጋቢት',
    'ሚያዝያ',
    'ግንቦት',
    'ሰኔ',
    'ሐምሌ',
    'ነሐሴ',
    'ጳጉሜ',
  ];

  /// Exact JDN conversion matching the web app's toEthiopianDateString()
  static String toEthiopianDateString(DateTime d) {
    final year = d.year;
    final month = d.month;
    final day = d.day;
    final a = ((14 - month) / 12).floor();
    final y = year + 4800 - a;
    final m = month + 12 * a - 3;
    final jdn = day +
        ((153 * m + 2) / 5).floor() +
        365 * y +
        (y / 4).floor() -
        (y / 100).floor() +
        (y / 400).floor() -
        32045;
    final r = (jdn - 1723856) % 1461;
    final n = (r % 365) + 365 * (r / 1460).floor();
    final ethYear = 4 * ((jdn - 1723856) / 1461).floor() +
        (r / 365).floor() -
        (r / 1460).floor();
    final ethMonthIndex = (n / 30).floor();
    final ethDay = (n % 30) + 1;
    final mName = (ethMonthIndex >= 0 && ethMonthIndex < ethMonthNames.length)
        ? ethMonthNames[ethMonthIndex]
        : 'ኅዳር';
    return '$mName $ethDay, $ethYear ዓ.ም';
  }

  static String toIsoDate(DateTime d) {
    final y = d.year.toString().padLeft(4, '0');
    final m = d.month.toString().padLeft(2, '0');
    final day = d.day.toString().padLeft(2, '0');
    return '$y-$m-$day';
  }

  static String getShiftNow() {
    final hour = DateTime.now().hour;
    return (hour >= 8 && hour < 18) ? 'Day' : 'Night';
  }
}
