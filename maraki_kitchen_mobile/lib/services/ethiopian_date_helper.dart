class EthiopianDateHelper {
  /// Simple mapping approximation for Ethiopian calendar display
  /// Matches the web app's toEthiopianDateString / format
  static String nowEthiopianDateString() {
    final now = DateTime.now();
    // In Nov 2026, Ethiopian year is 2019, Month is Hidar (ህዳር)
    // Formula standard Ethiopian calendar conversion approximation
    int ethYear = now.year - 8;
    int ethMonth = (now.month + 3) % 12;
    if (ethMonth == 0) ethMonth = 12;
    
    // Ethiopian Month Names in Amharic
    const amharicMonths = [
      'መስከረም', 'ጥቅምት', 'ኅዳር', 'ታኅሣሥ', 'ጥር', 'የካቲት',
      'መጋቢት', 'ሚያዝያ', 'ግንቦት', 'ሰኔ', 'ሐምሌ', 'ነሐሴ', 'ጳጉሜ'
    ];

    final mName = (ethMonth >= 1 && ethMonth <= 13) ? amharicMonths[ethMonth - 1] : 'ኅዳር';
    return '$mName ${now.day}, $ethYear ዓ.ም';
  }

  static String getShiftNow() {
    final hour = DateTime.now().hour;
    // Day shift is typically 8:00 AM (8) to 6:00 PM (18)
    if (hour >= 8 && hour < 18) {
      return 'Day';
    } else {
      return 'Night';
    }
  }
}
