import {
  CalculationMethod,
  CalculationParameters,
  Coordinates,
  Madhab,
  PrayerTimes,
  SunnahTimes,
} from 'adhan';
import { Habit, PrayerCityId, PrayerKey, PrayerTiming } from '../types/domain';
import { getTodayKey, parseDateKey } from './date';

export interface PrayerCityConfig {
  id: PrayerCityId;
  label: string;
  lat: number;
  lng: number;
  timeZone: string;
  method: () => CalculationParameters;
}

export const PRAYER_CITIES: Record<PrayerCityId, PrayerCityConfig> = {
  cairo: {
    id: 'cairo',
    label: 'القاهرة، مصر',
    lat: 30.0444,
    lng: 31.2357,
    timeZone: 'Africa/Cairo',
    method: () => CalculationMethod.Egyptian(),
  },
  alexandria: {
    id: 'alexandria',
    label: 'الإسكندرية، مصر',
    lat: 31.2001,
    lng: 29.9187,
    timeZone: 'Africa/Cairo',
    method: () => CalculationMethod.Egyptian(),
  },
  mansoura: {
    id: 'mansoura',
    label: 'المنصورة، مصر',
    lat: 31.0409,
    lng: 31.3785,
    timeZone: 'Africa/Cairo',
    method: () => CalculationMethod.Egyptian(),
  },
  asyut: {
    id: 'asyut',
    label: 'أسيوط، مصر',
    lat: 27.1809,
    lng: 31.1837,
    timeZone: 'Africa/Cairo',
    method: () => CalculationMethod.Egyptian(),
  },
  makkah: {
    id: 'makkah',
    label: 'مكة المكرمة',
    lat: 21.3891,
    lng: 39.8579,
    timeZone: 'Asia/Riyadh',
    method: () => CalculationMethod.UmmAlQura(),
  },
  madinah: {
    id: 'madinah',
    label: 'المدينة المنورة',
    lat: 24.5247,
    lng: 39.5692,
    timeZone: 'Asia/Riyadh',
    method: () => CalculationMethod.UmmAlQura(),
  },
  riyadh: {
    id: 'riyadh',
    label: 'الرياض',
    lat: 24.7136,
    lng: 46.6753,
    timeZone: 'Asia/Riyadh',
    method: () => CalculationMethod.UmmAlQura(),
  },
  dubai: {
    id: 'dubai',
    label: 'دبي',
    lat: 25.2048,
    lng: 55.2708,
    timeZone: 'Asia/Dubai',
    method: () => CalculationMethod.Dubai(),
  },
  amman: {
    id: 'amman',
    label: 'عمّان',
    lat: 31.9454,
    lng: 35.9284,
    timeZone: 'Asia/Amman',
    method: () => CalculationMethod.MuslimWorldLeague(),
  },
  kuwait: {
    id: 'kuwait',
    label: 'الكويت',
    lat: 29.3759,
    lng: 47.9774,
    timeZone: 'Asia/Kuwait',
    method: () => CalculationMethod.Kuwait(),
  },
};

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

function formatHHmmInZone(date: Date, timeZone: string): string {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const parts = formatter.formatToParts(date);
  const hour = parts.find((p) => p.type === 'hour')?.value ?? '00';
  const minute = parts.find((p) => p.type === 'minute')?.value ?? '00';
  return `${hour === '24' ? '00' : hour}:${minute}`;
}

/**
 * Calculates daily prayer times for a configured city (defaults to Cairo / Egyptian Survey method).
 */
export function getCityPrayerTimes(
  dateKey: string = getTodayKey(),
  cityId: PrayerCityId = 'cairo'
): DailyPrayerTimes {
  const city = PRAYER_CITIES[cityId] ?? PRAYER_CITIES.cairo;
  const date = parseDateKey(dateKey);
  const params = city.method();
  params.madhab = Madhab.Shafi;

  const times = new PrayerTimes(new Coordinates(city.lat, city.lng), date, params);

  return {
    fajr: formatHHmmInZone(times.fajr, city.timeZone),
    sunrise: formatHHmmInZone(times.sunrise, city.timeZone),
    dhuhr: formatHHmmInZone(times.dhuhr, city.timeZone),
    asr: formatHHmmInZone(times.asr, city.timeZone),
    maghrib: formatHHmmInZone(times.maghrib, city.timeZone),
    isha: formatHHmmInZone(times.isha, city.timeZone),
  };
}

export function getCairoPrayerTimes(
  dateKey: string = getTodayKey()
): DailyPrayerTimes {
  return getCityPrayerTimes(dateKey, 'cairo');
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

export function isDuhaHabit(habit: Pick<Habit, 'title'>): boolean {
  const normalized = habit.title.trim().toLowerCase();
  return normalized.includes('ضحى') || normalized.includes('duha');
}

function addMinutesToHHmm(hhmm: string, deltaMinutes: number): string {
  const [h, m] = hhmm.split(':').map(Number);
  const total = ((h * 60 + m + deltaMinutes) % (24 * 60) + 24 * 60) % (24 * 60);
  const nextH = String(Math.floor(total / 60)).padStart(2, '0');
  const nextM = String(total % 60).padStart(2, '0');
  return `${nextH}:${nextM}`;
}

export function getDuhaWindow(
  dateKey: string = getTodayKey(),
  cityId: PrayerCityId = 'cairo'
): { start: string; end: string } {
  const times = getCityPrayerTimes(dateKey, cityId);
  return {
    start: addMinutesToHHmm(times.sunrise, 15),
    end: addMinutesToHHmm(times.dhuhr, -15),
  };
}

export function resolveHabitTimeForDate(
  habit: Pick<Habit, 'prayerKey' | 'autoPrayerTime' | 'timeOfDay' | 'endTimeOfDay' | 'title'>,
  dateKey: string = getTodayKey(),
  cityId: PrayerCityId = 'cairo'
): {
  timeOfDay: string | undefined;
  endTimeOfDay: string | undefined;
  isAutoCairoPrayer: boolean;
  prayerKey?: PrayerKey;
  isDuha?: boolean;
} {
  const prayerKey = detectPrayerKey(habit);
  if (prayerKey && habit.autoPrayerTime !== false) {
    const times = getCityPrayerTimes(dateKey, cityId);
    return {
      timeOfDay: times[prayerKey],
      endTimeOfDay: habit.endTimeOfDay,
      isAutoCairoPrayer: true,
      prayerKey,
    };
  }
  if (isDuhaHabit(habit) && habit.autoPrayerTime !== false) {
    const duha = getDuhaWindow(dateKey, cityId);
    return {
      timeOfDay: duha.start,
      endTimeOfDay: duha.end,
      isAutoCairoPrayer: true,
      isDuha: true,
    };
  }
  return {
    timeOfDay: habit.timeOfDay,
    endTimeOfDay: habit.endTimeOfDay,
    isAutoCairoPrayer: false,
    prayerKey,
  };
}

export function isHabitWindowExpired(
  habit: Pick<Habit, 'prayerKey' | 'autoPrayerTime' | 'timeOfDay' | 'endTimeOfDay' | 'title'>,
  dateKey: string,
  cityId: PrayerCityId = 'cairo',
  now: Date = new Date()
): { expired: boolean; endTimeOfDay?: string } {
  const resolved = resolveHabitTimeForDate(habit, dateKey, cityId);
  if (!resolved.endTimeOfDay) return { expired: false };

  const today = getTodayKey(now);
  if (dateKey < today) {
    return { expired: true, endTimeOfDay: resolved.endTimeOfDay };
  }
  if (dateKey > today) {
    return { expired: false, endTimeOfDay: resolved.endTimeOfDay };
  }

  const city = PRAYER_CITIES[cityId] ?? PRAYER_CITIES.cairo;
  const currentHHmm = formatHHmmInZone(now, city.timeZone);
  return {
    expired: currentHHmm >= resolved.endTimeOfDay,
    endTimeOfDay: resolved.endTimeOfDay,
  };
}

/**
 * Infers whether a prayer checked off today at `now` falls within its valid time window ('on_time')
 * or after its window ended ('late'). Returns undefined if checked before the prayer's start time
 * or when logging for a non-today date.
 */
export function inferPrayerTimingForNow(
  prayerKey: PrayerKey,
  dateKey: string,
  cityId: PrayerCityId = 'cairo',
  now: Date = new Date()
): PrayerTiming | undefined {
  const today = getTodayKey(now);
  if (dateKey !== today) return undefined;

  const city = PRAYER_CITIES[cityId] ?? PRAYER_CITIES.cairo;
  const currentHHmm = formatHHmmInZone(now, city.timeZone);
  const times = getCityPrayerTimes(dateKey, cityId);

  switch (prayerKey) {
    case 'fajr':
      if (currentHHmm < times.fajr) return undefined;
      return currentHHmm < times.sunrise ? 'on_time' : 'late';
    case 'dhuhr':
      if (currentHHmm < times.dhuhr) return undefined;
      return currentHHmm < times.asr ? 'on_time' : 'late';
    case 'asr':
      if (currentHHmm < times.asr) return undefined;
      return currentHHmm < times.maghrib ? 'on_time' : 'late';
    case 'maghrib':
      if (currentHHmm < times.maghrib) return undefined;
      return currentHHmm < times.isha ? 'on_time' : 'late';
    case 'isha':
      if (currentHHmm < times.isha) return undefined;
      return 'on_time';
  }
}

export interface PrayerEndTrigger {
  kind: PrayerKey | 'duha';
  endTimeHHmm: string;
  triggerTimeHHmm: string;
  crossesMidnight: boolean;
  /** Minutes from 00:00 of `dateKey` (>= 1440 if Islamic midnight crosses into next day) */
  endMinutesFromDateStart: number;
  triggerMinutesFromDateStart: number;
  /** Exact epoch timestamp (ms) ready for native APK LocalNotifications scheduling */
  exactTriggerTimestampMs: number;
}

function formatDateKeyInZone(date: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '00';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

function hhmmToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

/**
 * Computes the exact pre-expiration reminder trigger for any prayer or Duha habit
 * (Fajr -> Sunrise, Duha -> Dhuhr - 15m, Dhuhr -> Asr, Asr -> Maghrib,
 * Maghrib -> Isha, Isha -> Islamic Midnight).
 * Preserves exact user-selected minutes (e.g. 23m) for native APK precision.
 */
export function computePrayerEndReminderTrigger(
  habit: Pick<Habit, 'prayerKey' | 'title'>,
  dateKey: string = getTodayKey(),
  cityId: PrayerCityId = 'cairo',
  minutesBeforeEnd: number = 20
): PrayerEndTrigger | null {
  const pKey = detectPrayerKey(habit);
  const duha = !pKey && isDuhaHabit(habit);
  if (!pKey && !duha) return null;

  const clampedMinutes = Math.max(1, Math.min(120, Math.round(minutesBeforeEnd || 20)));
  const city = PRAYER_CITIES[cityId] ?? PRAYER_CITIES.cairo;
  const date = parseDateKey(dateKey);
  const params = city.method();
  params.madhab = Madhab.Shafi;
  const times = new PrayerTimes(new Coordinates(city.lat, city.lng), date, params);
  const sunnah = new SunnahTimes(times);

  let endDate: Date;
  if (duha) {
    endDate = new Date(times.dhuhr.getTime() - 15 * 60_000);
  } else {
    switch (pKey!) {
      case 'fajr':
        endDate = times.sunrise;
        break;
      case 'dhuhr':
        endDate = times.asr;
        break;
      case 'asr':
        endDate = times.maghrib;
        break;
      case 'maghrib':
        endDate = times.isha;
        break;
      case 'isha':
        endDate = sunnah.middleOfTheNight;
        break;
    }
  }

  const endTimeHHmm = formatHHmmInZone(endDate, city.timeZone);
  const exactTriggerTimestampMs = endDate.getTime() - clampedMinutes * 60_000;
  const triggerTimeHHmm = formatHHmmInZone(new Date(exactTriggerTimestampMs), city.timeZone);

  const endDateKey = formatDateKeyInZone(endDate, city.timeZone);
  const crossesMidnight = endDateKey > dateKey;
  const endMinutesFromDateStart =
    hhmmToMinutes(endTimeHHmm) + (crossesMidnight ? 24 * 60 : 0);

  return {
    kind: pKey ?? 'duha',
    endTimeHHmm,
    triggerTimeHHmm,
    crossesMidnight,
    endMinutesFromDateStart,
    triggerMinutesFromDateStart: endMinutesFromDateStart - clampedMinutes,
    exactTriggerTimestampMs,
  };
}
