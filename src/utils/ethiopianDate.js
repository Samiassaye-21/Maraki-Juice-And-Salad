export const ETHIOPIAN_MONTHS = [
  { id: 1, name: 'መስከረም', english: 'Meskerem', maxDays: 30 },
  { id: 2, name: 'ጥቅምት', english: 'Tikimt', maxDays: 30 },
  { id: 3, name: 'ኅዳር', english: 'Hidar', maxDays: 30 },
  { id: 4, name: 'ታኅሣሥ', english: 'Tahsas', maxDays: 30 },
  { id: 5, name: 'ጥር', english: 'Tir', maxDays: 30 },
  { id: 6, name: 'የካቲት', english: 'Yekatit', maxDays: 30 },
  { id: 7, name: 'መጋቢት', english: 'Megabit', maxDays: 30 },
  { id: 8, name: 'ሚያዝያ', english: 'Miyazya', maxDays: 30 },
  { id: 9, name: 'ግንቦት', english: 'Ginbot', maxDays: 30 },
  { id: 10, name: 'ሰኔ', english: 'Sene', maxDays: 30 },
  { id: 11, name: 'ሐምሌ', english: 'Hamle', maxDays: 30 },
  { id: 12, name: 'ነሐሴ', english: 'Nehase', maxDays: 30 },
  { id: 13, name: 'ጳጉሜ', english: 'Pagume', maxDays: 6 }
];

export function getTodayEthiopianDate(d = new Date()) {
  const year = d.getFullYear();
  const month = d.getMonth() + 1;
  const day = d.getDate();

  const a = Math.floor((14 - month) / 12);
  const y = year + 4800 - a;
  const m = month + 12 * a - 3;
  const jdn =
    day +
    Math.floor((153 * m + 2) / 5) +
    365 * y +
    Math.floor(y / 4) -
    Math.floor(y / 100) +
    Math.floor(y / 400) -
    32045;

  const r = (jdn - 1723856) % 1461;
  const n = (r % 365) + 365 * Math.floor(r / 1460);
  const ethYear = 4 * Math.floor((jdn - 1723856) / 1461) + Math.floor(r / 365) - Math.floor(r / 1460);
  const ethMonthIndex = Math.floor(n / 30);
  const ethDay = (n % 30) + 1;

  const monthObj = ETHIOPIAN_MONTHS[ethMonthIndex] || ETHIOPIAN_MONTHS[0];
  const mm = String(monthObj.id).padStart(2, '0');
  const dd = String(ethDay).padStart(2, '0');

  return {
    year: ethYear,
    monthId: monthObj.id,
    monthName: monthObj.name,
    monthEnglish: monthObj.english,
    day: ethDay,
    iso: `${ethYear}-${mm}-${dd}`,
    formatted: `${monthObj.name} ${ethDay}, ${ethYear} ዓ.ም`
  };
}

export function toEthiopianDateString(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;
  return getTodayEthiopianDate(d).formatted;
}

export function toEthiopianShortDate(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;
  const eth = getTodayEthiopianDate(d);
  return `${eth.monthName} ${eth.day}`;
}

export function toEthiopianIsoDate(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return '';
  return getTodayEthiopianDate(d).iso;
}

/**
 * Returns a Date shifted back 1 calendar day if local time is between 00:00 and 05:59,
 * so the business day runs from 6:00 AM to 5:59 AM the next morning.
 */
export function getBusinessDateObj(d = new Date()) {
  const dt = new Date(d.getTime());
  if (dt.getHours() < 6) {
    dt.setDate(dt.getDate() - 1);
  }
  return dt;
}

/**
 * Returns 'Day' for 6:00 AM - 5:59 PM (06:00 - 17:59) and 'Night' for 6:00 PM - 5:59 AM.
 */
export function getCurrentBusinessShift(d = new Date()) {
  const h = d.getHours();
  return h >= 6 && h < 18 ? 'Day' : 'Night';
}

export function getBusinessEthiopianDate(d = new Date()) {
  return getTodayEthiopianDate(getBusinessDateObj(d));
}
