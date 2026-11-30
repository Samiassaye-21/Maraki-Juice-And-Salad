class KitchenStrings {
  final bool isAmharic;
  const KitchenStrings(this.isAmharic);

  String get kitchenStation => isAmharic ? 'የኩሽና ጣቢያ' : 'KITCHEN STATION';
  String get kitchenSubtitle => isAmharic
      ? 'የሼፍ ምግብ ዝግጅትና የቴክአዌይ ቦክስ መመዝገቢያ'
      : 'Chef Food Prep & Takeaway Box Dispatch';
  String get menuAndOrder => isAmharic ? 'ሜኑ እና ትዕዛዝ' : 'Menu & Order';
  String get todaysOrders => isAmharic ? 'የዛሬ ትዕዛዞች' : "Today's Orders";
  String get changeDate => isAmharic ? 'ቀን ቀይር' : 'Change Date';
  String get logout => isAmharic ? 'ውጣ' : 'Lock';
  String get takeaway => isAmharic ? 'ቴክአዌይ (Takeaway)' : 'Takeaway';
  String get takeawayBox => isAmharic ? '1 ቦክስ / ምግብ' : '1 Box per dish';
  String get homeDineIn => isAmharic ? 'ቤት ውስጥ (Home)' : 'Home (Dine-In)';
  String get dineInHome => isAmharic ? '0 ቦክስ (320→300 ETB)' : '0 Boxes (320→300 ETB)';
  String get boxesOut => isAmharic ? 'የወጡ ቦክሶች' : 'Boxes Out';
  String get dayShift => isAmharic ? 'የቀን ሺፍት (Day)' : 'Day Shift';
  String get nightShift => isAmharic ? 'የማታ ሺፍት (Night)' : 'Night Shift';
  String get beuDelivery => isAmharic ? 'BEU ዴሊቨሪ' : 'BEU Delivery';
  String get submitOrder => isAmharic ? 'ትዕዛዝ ላክ' : 'Submit Order';
  String get searchMenu => isAmharic ? 'ምግብ ፈልግ...' : 'Search menu...';
  String get catAll => isAmharic ? 'ሁሉም' : 'All';
  String get catSalad => isAmharic ? 'ሰላጣ' : 'Salad';
  String get catPasta => isAmharic ? 'ፓስታ እና ሩዝ' : 'Pasta & Rice';
  String get catEggs => isAmharic ? 'እንቁላል እና ፍርፍር' : 'Eggs & Firfir';
  String get catSandwiches => isAmharic ? 'ሳንድዊች' : 'Sandwiches';
  String get currentOrder => isAmharic ? 'የአሁን ትዕዛዝ' : 'Current Order';
  String get emptyCart => isAmharic ? 'ምግብ ከሜኑ ይምረጡ' : 'Tap dishes from the menu to add';
  String get clearCart => isAmharic ? 'አጽዳ' : 'Clear';
  String get confirmOrder => isAmharic ? 'ትዕዛዝ አረጋግጥ' : 'Checkout & Send';
  String get selectWaiter => isAmharic ? 'አስተናጋጅ ይምረጡ' : 'Select Waiter / Driver';
  String get paymentMethod => isAmharic ? 'የክፍያ ዘዴ' : 'Payment Method';
  String get chefPinTitle => isAmharic ? 'የሼፍ ኩሽና መግቢያ (PIN)' : 'Chef Kitchen POS Lock';
  String get enterPin => isAmharic ? 'የ4 አሃዝ PIN ያስገቡ' : 'Enter 4-digit Kitchen PIN';
  String get unlock => isAmharic ? 'ክፈት' : 'Unlock Kitchen POS';
  String get wrongPin => isAmharic ? 'የተሳሳተ PIN!' : 'Incorrect PIN!';
  String get add => isAmharic ? 'ጨምር' : 'Add';
}

