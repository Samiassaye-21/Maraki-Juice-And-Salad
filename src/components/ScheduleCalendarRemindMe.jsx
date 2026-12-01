import React, { useState, useMemo, useEffect } from 'react';
import {
  LayoutGrid,
  Calendar,
  Utensils,
  GraduationCap,
  Settings,
  LogOut,
  Search,
  ChevronLeft,
  ChevronRight,
  Plus,
  Clock,
  MapPin,
  X,
  Trash2,
  CheckCircle2,
  Sparkles,
  AlertCircle
} from 'lucide-react';
import { dbService } from '../lib/supabaseClient';

// Ethiopian calendar converter helper
const toEthiopianDate = (isoStr) => {
  try {
    const parts = isoStr.split('-');
    const gYear = parseInt(parts[0], 10);
    const gMonth = parseInt(parts[1], 10);
    const gDay = parseInt(parts[2], 10);
    
    // Ethiopian ኅዳር 2019 starts Nov 10, 2026 (ኅዳር 1 = Nov 10)
    if (gYear === 2026 && gMonth === 11) {
      if (gDay >= 10) {
        const ethDay = gDay - 9;
        return { year: 2019, month: 'ኅዳር', monthNum: 3, day: ethDay, formatted: `ኅዳር ${ethDay}፣ 2019 ዓ.ም` };
      } else {
        const ethDay = 21 + gDay; // Oct 30 = 30 days
        return { year: 2019, month: 'ጥቅምት', monthNum: 2, day: ethDay, formatted: `ጥቅምት ${ethDay}፣ 2019 ዓ.ም` };
      }
    } else if (gYear === 2026 && gMonth === 12) {
      if (gDay <= 9) {
        const ethDay = 21 + gDay;
        return { year: 2019, month: 'ኅዳር', monthNum: 3, day: ethDay, formatted: `ኅዳር ${ethDay}፣ 2019 ዓ.ም` };
      } else {
        const ethDay = gDay - 9;
        return { year: 2019, month: 'ታኅሣሥ', monthNum: 4, day: ethDay, formatted: `ታኅሣሥ ${ethDay}፣ 2019 ዓ.ም` };
      }
    }
    return { year: 2019, month: 'ኅዳር', monthNum: 3, day: 14, formatted: `ኅዳር 14፣ 2019 ዓ.ም` };
  } catch (e) {
    return { year: 2019, month: 'ኅዳር', monthNum: 3, day: 14, formatted: `ኅዳር 14፣ 2019 ዓ.ም` };
  }
};

export default function ScheduleCalendarRemindMe({
  recurringExpenses = [],
  purchasePlans = [],
  salaryPlans = [],
  actualExpenses = [],
  dayCloses = [],
  sentOrders = [],
  onNavigateTab,
  onInitiatePayment,
  onOpenSettings,
  onOpenKitchen
}) {
  // Navigation & View Modes
  const [viewMode, setViewMode] = useState('month'); // 'month' | 'week' | 'day'
  const [selectedDate, setSelectedDate] = useState('2026-11-23'); // Default ኅዳር 14 (Nov 23)
  const [searchQuery, setSearchQuery] = useState('');
  
  // Right Panel Reminder / Event Form State
  const [eventType, setEventType] = useState('Remainders'); // 'Remainders' | 'Event' | 'Custom'
  const [eventTitle, setEventTitle] = useState('');
  const [fromTime, setFromTime] = useState('11.00 am');
  const [toTime, setToTime] = useState('-- : --');
  const [eventLocation, setEventLocation] = useState('');
  const [isRightPanelOpen, setIsRightPanelOpen] = useState(true);

  // Custom Reminders / Events Store
  const [customReminders, setCustomReminders] = useState(() => {
    try {
      const saved = localStorage.getItem('maraki_schedule_reminders');
      if (saved) return JSON.parse(saved);
    } catch (e) {}
    // Seed sample events to mirror the aesthetic of the reference RemindMe image
    return [
      { id: 'rem-1', title: 'Prepare XXN', date: '2026-11-12', ethDay: 3, fromTime: '09.00 am', toTime: '11.00 am', location: 'Kitchen Station', type: 'Remainders', color: 'peach' },
      { id: 'rem-2', title: 'BBQ 20.00-24.00', date: '2026-11-10', ethDay: 1, fromTime: '08.00 pm', toTime: '12.00 am', location: 'Maraki Patio', type: 'Event', color: 'peach' },
      { id: 'rem-3', title: 'Classroom 10:00', date: '2026-11-14', ethDay: 5, fromTime: '10.00 am', toTime: '11.30 am', location: 'Training Room', type: 'Event', color: 'yellow' },
      { id: 'rem-4', title: 'Exam 10.00-11.00', date: '2026-11-16', ethDay: 7, fromTime: '10.00 am', toTime: '11.00 am', location: 'Main Branch', type: 'Remainders', color: 'pink' },
      { id: 'rem-5', title: 'Presentation 08.00', date: '2026-11-19', ethDay: 10, fromTime: '08.00 am', toTime: '09.30 am', location: 'Office', type: 'Event', color: 'purple' },
      { id: 'rem-6', title: 'Start Intern', date: '2026-11-22', ethDay: 13, fromTime: '09.00 am', toTime: '05.00 pm', location: 'Bar Counter', type: 'Remainders', color: 'pink' },
      { id: 'rem-7', title: 'Exam 09:00-13:00', date: '2026-11-29', ethDay: 20, fromTime: '09.00 am', toTime: '01.00 pm', location: 'CBE Branch', type: 'Event', color: 'yellow' },
      { id: 'rem-8', title: 'Meeting 11:00-12:00', date: '2026-12-03', ethDay: 24, fromTime: '11.00 am', toTime: '12.00 pm', location: 'Manager Room', type: 'Event', color: 'pink' },
      { id: 'rem-9', title: 'Exam 10:00-11:00', date: '2026-12-04', ethDay: 25, fromTime: '10.00 am', toTime: '11.00 am', location: 'Mercato Office', type: 'Remainders', color: 'coral' }
    ];
  });

  useEffect(() => {
    localStorage.setItem('maraki_schedule_reminders', JSON.stringify(customReminders));
    dbService.saveAppState('maraki_schedule_reminders', customReminders);
  }, [customReminders]);

  useEffect(() => {
    const handleRemoteSync = () => {
      try {
        const saved = localStorage.getItem('maraki_schedule_reminders');
        if (saved) setCustomReminders(JSON.parse(saved));
      } catch (e) {}
    };
    window.addEventListener('maraki-supabase-synced', handleRemoteSync);
    return () => window.removeEventListener('maraki-supabase-synced', handleRemoteSync);
  }, []);

  // Handle Add New Event / Reminder
  const handleAddReminder = (e) => {
    if (e) e.preventDefault();
    const finalTitle = eventTitle.trim() || `${eventType} Task`;
    const ethInfo = toEthiopianDate(selectedDate);
    const chosenColor = eventType === 'Remainders' ? 'pink' : eventType === 'Event' ? 'peach' : 'purple';

    const newReminder = {
      id: `rem-${Date.now()}`,
      title: finalTitle,
      date: selectedDate,
      ethDay: ethInfo.day,
      fromTime: fromTime || '09.00 am',
      toTime: toTime || '-- : --',
      location: eventLocation.trim() || 'Maraki Juice & Salad',
      type: eventType,
      color: chosenColor
    };

    setCustomReminders(prev => [newReminder, ...prev]);
    setEventTitle('');
    setEventLocation('');
  };

  const handleDeleteReminder = (id) => {
    setCustomReminders(prev => prev.filter(r => r.id !== id));
  };

  // Build 35 Calendar Cells for ኅዳር 2019 (Nov 10 to Dec 9, 2026)
  const calendarGrid = useMemo(() => {
    const cells = [];
    // Previous month (ጥቅምት) padding: Sunday Nov 8 (29), Monday Nov 9 (30)
    cells.push({ dayNum: 29, isCurrentMonth: false, isoDate: '2026-11-08', gregDateStr: 'Nov 8', dayOfWeek: 'Sun' });
    cells.push({ dayNum: 30, isCurrentMonth: false, isoDate: '2026-11-09', gregDateStr: 'Nov 9', dayOfWeek: 'Mon' });

    // Days 1 to 30 of ኅዳር 2019
    const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    for (let d = 1; d <= 30; d++) {
      const gDate = new Date(2026, 10, 10 + (d - 1));
      const year = gDate.getFullYear();
      const month = String(gDate.getMonth() + 1).padStart(2, '0');
      const day = String(gDate.getDate()).padStart(2, '0');
      const isoDate = `${year}-${month}-${day}`;
      const dayOfWeek = dayNames[gDate.getDay()];
      const gregDateStr = `${gDate.toLocaleString('default', { month: 'short' })} ${gDate.getDate()}`;

      // Filter events occurring on this date
      const dayReminders = customReminders.filter(r => r.date === isoDate);
      const dayBills = recurringExpenses.filter(r => r.nextDueDate === isoDate);
      const dayPurchases = purchasePlans.filter(p => p.deliveryDate === isoDate);
      const daySalaries = salaryPlans.filter(s => s.dueMonth === 'ኅዳር 2019' && d === 22);
      const dayExpensesList = actualExpenses.filter(e => e.date === isoDate);
      const daySales = sentOrders
        .filter(o => o.createdAt && o.createdAt.startsWith(isoDate))
        .reduce((sum, o) => sum + (o.totalAmount || 0), 0);

      cells.push({
        dayNum: d,
        isCurrentMonth: true,
        isoDate,
        dayOfWeek,
        gregDateStr,
        reminders: dayReminders,
        bills: dayBills,
        purchases: dayPurchases,
        salaries: daySalaries,
        expensesList: dayExpensesList,
        daySales
      });
    }

    // Next month (ታኅሣሥ) padding: to complete 35 cells (need 3 more cells)
    cells.push({ dayNum: 1, isCurrentMonth: false, isoDate: '2026-12-10', gregDateStr: 'Dec 10', dayOfWeek: 'Thu' });
    cells.push({ dayNum: 2, isCurrentMonth: false, isoDate: '2026-12-11', gregDateStr: 'Dec 11', dayOfWeek: 'Fri' });
    cells.push({ dayNum: 3, isCurrentMonth: false, isoDate: '2026-12-12', gregDateStr: 'Dec 12', dayOfWeek: 'Sat' });

    return cells;
  }, [customReminders, recurringExpenses, purchasePlans, salaryPlans, actualExpenses, sentOrders]);

  // Selected Day Details
  const selectedDayCell = useMemo(() => {
    return calendarGrid.find(c => c.isoDate === selectedDate && c.isCurrentMonth) || {
      dayNum: 14,
      isoDate: selectedDate,
      reminders: [],
      bills: [],
      purchases: [],
      salaries: [],
      expensesList: [],
      daySales: 0
    };
  }, [calendarGrid, selectedDate]);

  // Color mapper helper for monochrome/semantic chips
  const getChipStyle = (color) => {
    switch (color) {
      case 'peach':
      case 'yellow':
        return 'bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300 hover:bg-amber-100';
      case 'pink':
      case 'coral':
        return 'bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300 hover:bg-rose-100';
      case 'mint':
        return 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100';
      case 'purple':
      default:
        return 'bg-zinc-100 dark:bg-zinc-800 border-zinc-200 dark:border-zinc-700 text-zinc-900 dark:text-zinc-100 hover:bg-zinc-200';
    }
  };

  const ethDateObj = toEthiopianDate(selectedDate);

  return (
    <div className="w-full bg-zinc-50 dark:bg-zinc-950 p-2 sm:p-4 rounded-lg text-zinc-900 dark:text-zinc-100 font-sans">
      
      {/* MAIN SHELL CONTAINER (MONOCHROME ERP CARD) */}
      <div className="bg-white dark:bg-zinc-900 rounded-lg border border-zinc-200 dark:border-zinc-800 overflow-hidden flex flex-col md:flex-row">
        
        {/* ============================================================== */}
        {/* 1. LEFT SIDEBAR NAVIGATION (MONOCHROME ERP)                    */}
        {/* ============================================================== */}
        <aside className="w-full md:w-52 lg:w-56 bg-zinc-50/70 dark:bg-zinc-900 p-4 md:p-5 border-b md:border-b-0 md:border-r border-zinc-200 dark:border-zinc-800 flex flex-col justify-between shrink-0">
          
          <div className="space-y-6">
            {/* BRAND LOGO */}
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="w-7 h-7 rounded-md bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 flex items-center justify-center text-xs font-black">
                  M
                </span>
                <div>
                  <span className="text-sm font-black text-zinc-950 dark:text-white tracking-tight block leading-none">MARAKI</span>
                  <span className="text-[10px] font-medium text-zinc-500 block">Operations Schedule</span>
                </div>
              </div>
            </div>

            {/* NAV MENU ITEMS */}
            <nav className="space-y-1">
              <button
                type="button"
                onClick={() => onNavigateTab && onNavigateTab('home')}
                className="w-full flex items-center gap-3 px-3 py-2 rounded-md text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              >
                <LayoutGrid className="w-4 h-4" />
                <span>Dashboard</span>
              </button>

              <button
                type="button"
                className="w-full flex items-center gap-3 px-3 py-2 rounded-md text-xs font-semibold bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 transition-colors"
              >
                <Calendar className="w-4 h-4" />
                <span>Full Schedule</span>
              </button>

              <button
                type="button"
                onClick={() => onOpenKitchen && onOpenKitchen()}
                className="w-full flex items-center gap-3 px-3 py-2 rounded-md text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              >
                <Utensils className="w-4 h-4" />
                <span>Kitchen POS</span>
              </button>

              <button
                type="button"
                onClick={() => onOpenSettings && onOpenSettings()}
                className="w-full flex items-center gap-3 px-3 py-2 rounded-md text-xs font-medium text-zinc-600 dark:text-zinc-400 hover:text-zinc-950 dark:hover:text-white hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors"
              >
                <Settings className="w-4 h-4" />
                <span>Settings</span>
              </button>
            </nav>
          </div>

          <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 mt-4">
            <button
              type="button"
              onClick={() => {
                if (window.confirm('ከስርአቱ መውጣት ይፈልጋሉ? (Log out?)')) {
                  localStorage.removeItem('maraki_owner_authenticated');
                  window.location.reload();
                }
              }}
              className="flex items-center gap-2.5 px-3 py-2 rounded-md text-xs font-medium text-zinc-500 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors w-full"
            >
              <LogOut className="w-4 h-4" />
              <span>Log out</span>
            </button>
          </div>
        </aside>

        {/* ============================================================== */}
        {/* 2. CENTER & RIGHT WORKSPACE                                    */}
        {/* ============================================================== */}
        <div className="flex-1 flex flex-col xl:flex-row bg-white dark:bg-zinc-900">
          
          {/* MAIN CALENDAR COLUMN */}
          <main className="flex-1 p-4 sm:p-6 space-y-5">
            
            {/* TOP HEADER & SEARCH BAR */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              <div>
                <h1 className="text-lg sm:text-xl font-semibold text-zinc-950 dark:text-white tracking-tight">
                  Schedule &amp; Shift Calendar
                </h1>
                <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Full monthly view of shift obligations, purchases, reminders, and daily sales
                </p>
              </div>

              <div className="flex items-center gap-2">
                <div className="relative flex items-center w-full sm:w-64">
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search events, bills, shifts..."
                    className="w-full h-9 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-md pl-3 pr-9 text-xs text-zinc-900 dark:text-white placeholder:text-zinc-400 outline-none focus:border-zinc-950 dark:focus:border-white transition-colors"
                  />
                  <Search className="w-3.5 h-3.5 text-zinc-400 absolute right-3 pointer-events-none" />
                </div>
              </div>
            </div>

            {/* CONTROLS ROW: [Month | Week | Day]  +  Month Title  +  + Add */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              
              <div className="flex items-center bg-zinc-100 dark:bg-zinc-800 p-1 rounded-md border border-zinc-200 dark:border-zinc-700">
                {['Month', 'Week', 'Day'].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setViewMode(m.toLowerCase())}
                    className={`px-3 py-1 rounded text-xs font-medium transition-colors ${
                      viewMode === m.toLowerCase()
                        ? 'bg-zinc-950 dark:bg-white text-white dark:text-zinc-950'
                        : 'text-zinc-600 dark:text-zinc-300 hover:text-zinc-950 dark:hover:text-white'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <div>
                  <h2 className="text-sm sm:text-base font-semibold text-zinc-950 dark:text-white leading-tight">
                    ኅዳር 2019 ዓ.ም
                  </h2>
                  <span className="text-[11px] text-zinc-500 dark:text-zinc-400 block">
                    Nov 10 – Dec 9, 2026 (Full 30 Days)
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setIsRightPanelOpen(true);
                  setEventTitle('');
                }}
                className="px-3.5 h-9 rounded-md bg-zinc-950 dark:bg-white hover:bg-zinc-800 dark:hover:bg-zinc-200 text-white dark:text-zinc-950 text-xs font-medium flex items-center gap-1.5 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Event</span>
              </button>

            </div>

            {/* ============================================================ */}
            {/* 3. FULL CALENDAR GRID (ALL 35 CELLS VISIBLE, NO TRUNCATION)  */}
            {/* ============================================================ */}
            <div className="border border-zinc-200 dark:border-zinc-800 rounded-md overflow-hidden">
              
              <div className="grid grid-cols-7 text-center py-2.5 bg-zinc-50 dark:bg-zinc-800/70 border-b border-zinc-200 dark:border-zinc-800 font-medium text-xs text-zinc-500 dark:text-zinc-400">
                <div>Sun</div>
                <div>Mon</div>
                <div>Tue</div>
                <div>Wed</div>
                <div>Thu</div>
                <div>Fri</div>
                <div>Sat</div>
              </div>

              <div className="grid grid-cols-7 auto-rows-fr divide-x divide-y divide-zinc-200 dark:divide-zinc-800 bg-white dark:bg-zinc-900">
                {calendarGrid.map((cell, idx) => {
                  const isSelected = selectedDate === cell.isoDate && cell.isCurrentMonth;

                  if (!cell.isCurrentMonth) {
                    return (
                      <div
                        key={idx}
                        className="min-h-[88px] sm:min-h-[105px] p-2 bg-zinc-50/50 dark:bg-zinc-950/40 text-zinc-300 dark:text-zinc-600 text-xs font-medium select-none"
                      >
                        <span className="text-[11px] block text-right pr-1 tabular-nums">{cell.dayNum}</span>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={idx}
                      onClick={() => {
                        setSelectedDate(cell.isoDate);
                        setIsRightPanelOpen(true);
                      }}
                      className={`min-h-[88px] sm:min-h-[105px] p-1.5 sm:p-2 transition-colors cursor-pointer flex flex-col justify-between group hover:bg-zinc-50 dark:hover:bg-zinc-800/50 ${
                        isSelected ? 'bg-zinc-100/80 dark:bg-zinc-800/80 ring-2 ring-inset ring-zinc-950 dark:ring-white' : ''
                      }`}
                    >
                      <div className="flex items-center justify-end">
                        <span
                          className={`text-xs font-semibold w-6 h-6 rounded-md flex items-center justify-center tabular-nums transition-colors ${
                            isSelected
                              ? 'bg-zinc-950 dark:bg-white text-white dark:text-zinc-950'
                              : 'text-zinc-700 dark:text-zinc-300'
                          }`}
                        >
                          {cell.dayNum}
                        </span>
                      </div>

                      <div className="space-y-1 mt-1">
                        {cell.reminders.map((rem) => (
                          <div
                            key={rem.id}
                            className={`px-1.5 py-0.5 rounded border text-[10px] font-medium truncate ${getChipStyle(rem.color)}`}
                            title={`${rem.title} (${rem.fromTime})`}
                          >
                            <span className="truncate">{rem.title}</span>
                          </div>
                        ))}

                        {cell.bills.map((b) => (
                          <div
                            key={b.id}
                            className="px-1.5 py-0.5 rounded border text-[10px] font-medium truncate bg-amber-50 dark:bg-amber-950/30 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-300"
                            title={`${b.name} (${b.amount} ETB)`}
                          >
                            <span className="truncate">{b.name}</span>
                          </div>
                        ))}

                        {cell.purchases.map((p) => (
                          <div
                            key={p.id}
                            className="px-1.5 py-0.5 rounded border text-[10px] font-medium truncate bg-zinc-100 dark:bg-zinc-800 border-zinc-200 dark:border-zinc-700 text-zinc-800 dark:text-zinc-200"
                            title={`${p.itemName} (${p.estimatedTotal} ETB)`}
                          >
                            <span className="truncate">🍏 {p.itemName}</span>
                          </div>
                        ))}

                        {cell.salaries.length > 0 && (
                          <div
                            className="px-1.5 py-0.5 rounded border text-[10px] font-medium truncate bg-rose-50 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300"
                            title="Staff Salaries"
                          >
                            <span className="truncate">👥 ደመወዝ</span>
                          </div>
                        )}

                        {cell.daySales > 0 && (
                          <div
                            className="px-1.5 py-0.5 rounded border text-[10px] font-semibold truncate tabular-nums bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300"
                            title={`Sales: +${cell.daySales} ETB`}
                          >
                            <span className="truncate">+{cell.daySales.toLocaleString()} ETB</span>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

            </div>

          </main>

          {/* ============================================================== */}
          {/* 3. RIGHT PANEL (EVENT/REMINDER CREATOR & MINI CALENDAR)        */}
          {/* ============================================================== */}
          {isRightPanelOpen && (
            <aside className="w-full xl:w-80 bg-zinc-50 dark:bg-zinc-900/80 p-5 border-t xl:border-t-0 xl:border-l border-zinc-200 dark:border-zinc-800 flex flex-col justify-between space-y-5">
              
              <div className="space-y-4">
                
                <div className="flex items-center justify-between pb-2 border-b border-zinc-200 dark:border-zinc-800">
                  <span className="text-xs font-semibold text-zinc-950 dark:text-white">New Event / Reminder</span>
                  <button
                    type="button"
                    onClick={() => setIsRightPanelOpen(false)}
                    className="w-6 h-6 rounded-md bg-zinc-200 dark:bg-zinc-800 hover:bg-zinc-300 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 flex items-center justify-center transition-colors"
                    title="Close Panel"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* For Selector */}
                <div className="space-y-1.5">
                  <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 block">Type</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setEventType('Remainders')}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium border transition-colors ${
                        eventType === 'Remainders'
                          ? 'bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 border-zinc-950 dark:border-white'
                          : 'bg-white dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700'
                      }`}
                    >
                      Reminders
                    </button>
                    <button
                      type="button"
                      onClick={() => setEventType('Event')}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium border transition-colors ${
                        eventType === 'Event'
                          ? 'bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 border-zinc-950 dark:border-white'
                          : 'bg-white dark:bg-zinc-800 text-zinc-700 dark:text-zinc-300 border-zinc-200 dark:border-zinc-700'
                      }`}
                    >
                      Event
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const custom = prompt('Enter custom tag name:');
                        if (custom) setEventType(custom);
                      }}
                      className="px-2.5 py-1.5 rounded-md text-xs font-medium border border-dashed border-zinc-300 dark:border-zinc-700 text-zinc-500 hover:text-zinc-900 dark:hover:text-white transition-colors"
                    >
                      +
                    </button>
                  </div>
                </div>

                {/* Title Input */}
                <div className="space-y-1">
                  <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 block">Title</span>
                  <input
                    type="text"
                    value={eventTitle}
                    onChange={(e) => setEventTitle(e.target.value)}
                    placeholder="Enter event or reminder title..."
                    className="w-full h-9 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-md px-3 text-xs text-zinc-900 dark:text-white placeholder:text-zinc-400 outline-none focus:border-zinc-950 dark:focus:border-white"
                  />
                </div>

                {/* Time and Date Section */}
                <div className="space-y-2">
                  <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 block">Time and Date</span>
                  
                  <div className="flex items-center gap-2">
                    <div className="flex-1 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-md p-2 flex items-center justify-between text-xs">
                      <div>
                        <span className="text-[9px] text-zinc-400 block">From</span>
                        <span className="font-medium text-zinc-800 dark:text-zinc-200">{fromTime}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const t = prompt('Set From Time:', fromTime);
                          if (t) setFromTime(t);
                        }}
                        className="text-zinc-400 hover:text-zinc-700 dark:hover:text-white text-xs"
                      >
                        ×
                      </button>
                    </div>

                    <div className="flex-1 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-md p-2 flex items-center justify-between text-xs">
                      <div>
                        <span className="text-[9px] text-zinc-400 block">To</span>
                        <span className="font-medium text-zinc-800 dark:text-zinc-200">{toTime}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const t = prompt('Set To Time:', '02.00 pm');
                          if (t) setToTime(t);
                        }}
                        className="text-zinc-400 hover:text-zinc-700 dark:hover:text-white text-xs"
                      >
                        ×
                      </button>
                    </div>
                  </div>

                  {/* FULL INTERACTIVE MINI CALENDAR (NON-SCROLLABLE, ALL DAYS VISIBLE) */}
                  <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-md p-3 space-y-1">
                    <div className="grid grid-cols-7 text-center font-medium text-[10px] text-zinc-400 py-1">
                      <div>Su</div><div>Mo</div><div>Tu</div><div>We</div><div>Th</div><div>Fr</div><div>Sa</div>
                    </div>

                    <div className="grid grid-cols-7 text-center text-[11px]">
                      {calendarGrid.map((cell, mIdx) => {
                        const isMiniSelected = selectedDate === cell.isoDate && cell.isCurrentMonth;

                        if (!cell.isCurrentMonth) {
                          return (
                            <span key={mIdx} className="text-zinc-300 dark:text-zinc-600 py-1 tabular-nums">
                              {cell.dayNum}
                            </span>
                          );
                        }

                        return (
                          <button
                            key={mIdx}
                            type="button"
                            onClick={() => setSelectedDate(cell.isoDate)}
                            className={`py-1 rounded-md text-[11px] font-medium tabular-nums flex items-center justify-center transition-colors ${
                              isMiniSelected
                                ? 'bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 font-semibold'
                                : 'text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                            }`}
                          >
                            {cell.dayNum}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                </div>

                {/* Location Input */}
                <div className="space-y-1">
                  <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 block">Location</span>
                  <input
                    type="text"
                    value={eventLocation}
                    onChange={(e) => setEventLocation(e.target.value)}
                    placeholder="Enter location / station..."
                    className="w-full h-9 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-md px-3 text-xs text-zinc-900 dark:text-white placeholder:text-zinc-400 outline-none focus:border-zinc-950 dark:focus:border-white"
                  />
                </div>

                <button
                  type="button"
                  onClick={handleAddReminder}
                  className="w-full h-10 rounded-md bg-zinc-950 dark:bg-white hover:bg-zinc-800 dark:hover:bg-zinc-200 text-white dark:text-zinc-950 text-xs font-semibold transition-colors"
                >
                  + Add Event / Reminder
                </button>

              </div>

              {/* SELECTED DATE FULL SCHEDULE & AUDIT LIST (NO TRUNCATION) */}
              <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-zinc-950 dark:text-white">
                    {ethDateObj.formatted}
                  </span>
                  <span className="text-[10px] text-zinc-500 font-medium tabular-nums">
                    {selectedDayCell.reminders.length + selectedDayCell.bills.length + selectedDayCell.purchases.length} Items
                  </span>
                </div>

                <div className="space-y-1.5 text-xs">
                  {selectedDayCell.reminders.map((rem) => (
                    <div
                      key={rem.id}
                      className="p-2 rounded-md bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <span className="font-medium text-zinc-900 dark:text-white block truncate">{rem.title}</span>
                        <span className="text-[10px] text-zinc-500 block">{rem.fromTime} • {rem.location}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteReminder(rem.id)}
                        className="text-zinc-400 hover:text-rose-600 p-1 shrink-0"
                        title="Delete reminder"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}

                  {selectedDayCell.bills.map((b) => (
                    <div
                      key={b.id}
                      className="p-2 rounded-md bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <span className="font-medium text-amber-900 dark:text-amber-200 block truncate">🏢 {b.name}</span>
                        <span className="text-[10px] text-amber-700 dark:text-amber-400 block tabular-nums">{b.amount} ETB</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onInitiatePayment && onInitiatePayment('bill', b, b.amount)}
                        className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline shrink-0"
                      >
                        Pay →
                      </button>
                    </div>
                  ))}

                  {selectedDayCell.reminders.length === 0 && selectedDayCell.bills.length === 0 && (
                    <div className="text-center py-3 text-zinc-400 text-[11px]">
                      No events logged for this date.
                    </div>
                  )}
                </div>

              </div>

            </aside>
          )}

        </div>

      </div>

    </div>
  );
}
