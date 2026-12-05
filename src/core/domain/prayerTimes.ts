import { CalculationMethod, Coordinates, Madhab, PrayerTimes } from 'adhan';
import { Habit, PrayerKey } from '../types/domain';
import { getTodayKey, parseDateKey } from './date';

/** Cairo, Egypt coordinates (30.0444° N, 31.2357° E) */
export const CAIRO_COORDINATES = new Coordinates(30.0444, 31.2357);

export interface DailyPrayerTimes {
  fajr: string;
  sunrise: string;
  dhuhr: string;
  asr: string;
  maghrib: string;
  isha: string;
}

const cairoTimeFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Africa/Cairo',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});

function formatCairoHHmm(date: Date): string {
  const parts = cairoTimeFormatter.formatToParts(date);
  const hour = parts.find((p) => p.type === 'hour')?.value ?? '00';
  const minute = parts.find((p) => p.type === 'minute')?.value ?? '00';
  return `${hour === '24' ? '00' : hour}:${minute}`;
}

/**
 * Calculates daily prayer times for Cairo using the Egyptian General Authority of Survey method
 * (Fajr 19.5°, Isha 17.5°, Standard Asr) and Africa/Cairo timezone (auto-handles DST).
 */
export function getCairoPrayerTimes(
  dateKey: string = getTodayKey()
): DailyPrayerTimes {
  const date = parseDateKey(dateKey);
  const params = CalculationMethod.Egyptian();
  params.madhab = Madhab.Shafi;

  const times = new PrayerTimes(CAIRO_COORDINATES, date, params);

  return {
    fajr: formatCairoHHmm(times.fajr),
    sunrise: formatCairoHHmm(times.sunrise),
    dhuhr: formatCairoHHmm(times.dhuhr),
    asr: formatCairoHHmm(times.asr),
    maghrib: formatCairoHHmm(times.maghrib),
    isha: formatCairoHHmm(times.isha),
  };
}

export const PRAYER_LABELS_AR: Record<PrayerKey, string> = {
  fajr: 'صلاة الفجر',
  dhuhr: 'صلاة الظهر',
  asr: 'صلاة العصر',
  maghrib: 'صلاة المغرب',
  isha: 'صلاة العشاء',
};

/**
 * Detects if a habit represents one of the five daily prayers (explicitly via prayerKey
 * or by Arabic/English prayer name so existing saved habits update automatically).
 */
export function detectPrayerKey(
  habit: Pick<Habit, 'prayerKey' | 'title'>
): PrayerKey | undefined {
  if (habit.prayerKey) return habit.prayerKey;
  const normalized = habit.title.trim().toLowerCase();
  if (normalized.includes('فجر') || normalized.includes('fajr')) return 'fajr';
  if (normalized.includes('ظهر') || normalized.includes('dhuhr')) return 'dhuhr';
  if (normalized.includes('عصر') || normalized.includes('asr')) return 'asr';
  if (normalized.includes('مغرب') || normalized.includes('maghrib')) return 'maghrib';
  if (normalized.includes('عشاء') || normalized.includes('isha')) return 'isha';
  return undefined;
}

export function resolveHabitTimeForDate(
  habit: Pick<Habit, 'prayerKey' | 'autoPrayerTime' | 'timeOfDay' | 'title'>,
  dateKey: string = getTodayKey()
): { timeOfDay: string | undefined; isAutoCairoPrayer: boolean; prayerKey?: PrayerKey } {
  const prayerKey = detectPrayerKey(habit);
  if (prayerKey && habit.autoPrayerTime !== false) {
    const cairoTimes = getCairoPrayerTimes(dateKey);
    return {
      timeOfDay: cairoTimes[prayerKey],
      isAutoCairoPrayer: true,
      prayerKey,
    };
  }
  return {
    timeOfDay: habit.timeOfDay,
    isAutoCairoPrayer: false,
    prayerKey,
  };
}
