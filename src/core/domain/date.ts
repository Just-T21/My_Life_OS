/**
 * Local-timezone safe YYYY-MM-DD date utilities.
 * Never use toISOString().slice(0, 10) for local calendar dates because UTC offsets shift days.
 */

export function formatDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseDateKey(dateKey: string): Date {
  const [year, month, day] = dateKey.split('-').map(Number);
  return new Date(year, month - 1, day, 12, 0, 0, 0);
}

export function getTodayKey(now: Date = new Date()): string {
  return formatDateKey(now);
}

export function addDays(dateKey: string, delta: number): string {
  const date = parseDateKey(dateKey);
  date.setDate(date.getDate() + delta);
  return formatDateKey(date);
}

export function diffDays(fromDateKey: string, toDateKey: string): number {
  const from = parseDateKey(fromDateKey);
  const to = parseDateKey(toDateKey);
  const msPerDay = 24 * 60 * 60 * 1000;
  return Math.round((to.getTime() - from.getTime()) / msPerDay);
}

export function getDayOfWeek(dateKey: string): number {
  return parseDateKey(dateKey).getDay();
}

export function getDateRange(startDateKey: string, endDateKey: string): string[] {
  if (startDateKey > endDateKey) return [];
  const days: string[] = [];
  let cursor = startDateKey;
  while (cursor <= endDateKey) {
    days.push(cursor);
    cursor = addDays(cursor, 1);
  }
  return days;
}

export function getWeekStartKey(dateKey: string, weekStartsOn: 6 | 0 | 1 = 6): string {
  const dow = getDayOfWeek(dateKey);
  const offset = (dow - weekStartsOn + 7) % 7;
  return addDays(dateKey, -offset);
}

export function getWeekDays(dateKey: string, weekStartsOn: 6 | 0 | 1 = 6): string[] {
  const start = getWeekStartKey(dateKey, weekStartsOn);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

export function getMonthDays(year: number, monthIndexZeroBased: number): string[] {
  const firstDay = new Date(year, monthIndexZeroBased, 1, 12, 0, 0, 0);
  const lastDay = new Date(year, monthIndexZeroBased + 1, 0, 12, 0, 0, 0);
  return getDateRange(formatDateKey(firstDay), formatDateKey(lastDay));
}

export function getMonthKey(dateKey: string): string {
  return dateKey.slice(0, 7);
}

export function getWeekPeriodKey(dateKey: string, weekStartsOn: 6 | 0 | 1 = 6): string {
  return `W:${getWeekStartKey(dateKey, weekStartsOn)}`;
}

const ARABIC_DAYS = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const ARABIC_DAYS_SHORT = ['أحد', 'إثن', 'ثلا', 'أرب', 'خمي', 'جمع', 'سبت'];
const ARABIC_MONTHS = [
  'يناير',
  'فبراير',
  'مارس',
  'أبريل',
  'مايو',
  'يونيو',
  'يوليو',
  'أغسطس',
  'سبتمبر',
  'أكتوبر',
  'نوفمبر',
  'ديسمبر',
];

export function formatArabicDateFull(dateKey: string): string {
  const d = parseDateKey(dateKey);
  const dayName = ARABIC_DAYS[d.getDay()];
  const dayNum = d.getDate();
  const monthName = ARABIC_MONTHS[d.getMonth()];
  const year = d.getFullYear();
  return `${dayName}، ${dayNum} ${monthName} ${year}`;
}

export function formatArabicDayMonth(dateKey: string): string {
  const d = parseDateKey(dateKey);
  return `${d.getDate()} ${ARABIC_MONTHS[d.getMonth()]}`;
}

export function formatArabicMonthYear(year: number, monthIndexZeroBased: number): string {
  return `${ARABIC_MONTHS[monthIndexZeroBased]} ${year}`;
}

export function getArabicDayShort(dayIndex: number): string {
  return ARABIC_DAYS_SHORT[dayIndex] ?? '';
}

export function getArabicDayName(dayIndex: number): string {
  return ARABIC_DAYS[dayIndex] ?? '';
}

export function getGreetingArabic(now: Date = new Date()): string {
  const hour = now.getHours();
  if (hour >= 4 && hour < 12) return 'صباح الخير';
  if (hour >= 12 && hour < 17) return 'طاب يومك';
  if (hour >= 17 && hour < 21) return 'مساء الخير';
  return 'مساء الهدوء';
}

/**
 * Formats an HH:mm 24-hour string according to user preference ('24h' or '12h' Arabic ص/م).
 */
export function formatTimeForDisplay(
  hhmm?: string,
  timeFormat: '12h' | '24h' = '24h'
): string {
  if (!hhmm) return '';
  if (timeFormat === '24h') return hhmm;
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm.trim());
  if (!match) return hhmm;
  const hour24 = Number(match[1]);
  const minute = match[2];
  const suffix = hour24 >= 12 ? 'م' : 'ص';
  const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
  return `${hour12}:${minute} ${suffix}`;
}
