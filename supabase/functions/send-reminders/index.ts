import { createClient } from 'npm:@supabase/supabase-js@2';
import {
  CalculationMethod,
  CalculationParameters,
  Coordinates,
  Madhab,
  PrayerTimes,
  SunnahTimes,
} from 'npm:adhan@4.4.3';
import webpush from 'npm:web-push@3.6.7';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type, x-cron-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

type PrayerCityId =
  | 'cairo'
  | 'alexandria'
  | 'mansoura'
  | 'asyut'
  | 'makkah'
  | 'madinah'
  | 'riyadh'
  | 'dubai'
  | 'amman'
  | 'kuwait';

type PrayerKey = 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';

interface CityConfig {
  lat: number;
  lng: number;
  timeZone: string;
  method: () => CalculationParameters;
}

const PRAYER_CITIES: Record<PrayerCityId, CityConfig> = {
  cairo: {
    lat: 30.0444,
    lng: 31.2357,
    timeZone: 'Africa/Cairo',
    method: () => CalculationMethod.Egyptian(),
  },
  alexandria: {
    lat: 31.2001,
    lng: 29.9187,
    timeZone: 'Africa/Cairo',
    method: () => CalculationMethod.Egyptian(),
  },
  mansoura: {
    lat: 31.0409,
    lng: 31.3785,
    timeZone: 'Africa/Cairo',
    method: () => CalculationMethod.Egyptian(),
  },
  asyut: {
    lat: 27.1809,
    lng: 31.1837,
    timeZone: 'Africa/Cairo',
    method: () => CalculationMethod.Egyptian(),
  },
  makkah: {
    lat: 21.3891,
    lng: 39.8579,
    timeZone: 'Asia/Riyadh',
    method: () => CalculationMethod.UmmAlQura(),
  },
  madinah: {
    lat: 24.5247,
    lng: 39.5692,
    timeZone: 'Asia/Riyadh',
    method: () => CalculationMethod.UmmAlQura(),
  },
  riyadh: {
    lat: 24.7136,
    lng: 46.6753,
    timeZone: 'Asia/Riyadh',
    method: () => CalculationMethod.UmmAlQura(),
  },
  dubai: {
    lat: 25.2048,
    lng: 55.2708,
    timeZone: 'Asia/Dubai',
    method: () => CalculationMethod.Dubai(),
  },
  amman: {
    lat: 31.9454,
    lng: 35.9284,
    timeZone: 'Asia/Amman',
    method: () => CalculationMethod.MuslimWorldLeague(),
  },
  kuwait: {
    lat: 29.3759,
    lng: 47.9774,
    timeZone: 'Asia/Kuwait',
    method: () => CalculationMethod.Kuwait(),
  },
};

interface HabitPayload {
  id: string;
  title: string;
  kind?: string;
  status?: 'active' | 'paused';
  pausedAt?: string;
  startDate: string;
  dueDate?: string;
  scheduleType: 'daily' | 'specific_days' | 'weekly_count' | 'custom' | 'one_time';
  scheduleDays?: number[];
  customIntervalDays?: number;
  timeOfDay?: string;
  prayerKey?: PrayerKey;
  autoPrayerTime?: boolean;
  reminderEnabled?: boolean;
}

interface LogPayload {
  habitId: string;
  date: string;
  status: string;
}

interface SettingsPayload {
  prayerCity?: PrayerCityId;
  timeFormat?: '12h' | '24h';
  dailySummaryReminderEnabled?: boolean;
  dailySummaryReminderTime?: string;
  prayerEndReminderEnabled?: boolean;
  prayerEndReminderMinutes?: number;
}

interface SubscriptionRow {
  id: string;
  user_id: string;
  endpoint: string;
  subscription: webpush.PushSubscription;
  timezone: string;
  last_notified_map: Record<string, string> | null;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function getZonedNow(date: Date, timeZone: string): {
  dateKey: string;
  dayOfWeek: number;
  minutes: number;
} {
  let tz = timeZone || 'Africa/Cairo';
  try {
    new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(date);
  } catch {
    tz = 'Africa/Cairo';
  }

  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: tz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
  const year = get('year');
  const month = get('month');
  const day = get('day');
  const rawHour = get('hour');
  const hour = Number(rawHour === '24' ? '00' : rawHour);
  const minute = Number(get('minute'));
  const dateKey = `${year}-${month}-${day}`;
  const dayOfWeek = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day))).getUTCDay();

  return {
    dateKey,
    dayOfWeek,
    minutes: hour * 60 + minute,
  };
}

function formatHHmmInZone(date: Date, timeZone: string): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const hour = parts.find((p) => p.type === 'hour')?.value ?? '00';
  const minute = parts.find((p) => p.type === 'minute')?.value ?? '00';
  return `${hour === '24' ? '00' : hour}:${minute}`;
}

function addMinutesToHHmm(hhmm: string, deltaMinutes: number): string {
  const [h, m] = hhmm.split(':').map(Number);
  const total = (((h * 60 + m + deltaMinutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}

function hhmmToMinutes(hhmm?: string): number | null {
  if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return null;
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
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

function addDaysToDateKey(dateKey: string, deltaDays: number): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return dt.toISOString().slice(0, 10);
}

function formatTimeForDisplay(hhmm?: string, timeFormat: '12h' | '24h' = '24h'): string {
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

function getCityPrayerTimes(
  dateKey: string,
  cityId: PrayerCityId
): Record<PrayerKey | 'sunrise' | 'middleOfTheNight', string> & {
  middleOfTheNightCrossesMidnight: boolean;
} {
  const city = PRAYER_CITIES[cityId] ?? PRAYER_CITIES.cairo;
  const [y, m, d] = dateKey.split('-').map(Number);
  const date = new Date(y, m - 1, d, 12, 0, 0);
  const params = city.method();
  params.madhab = Madhab.Shafi;
  const times = new PrayerTimes(new Coordinates(city.lat, city.lng), date, params);
  const sunnah = new SunnahTimes(times);
  const midnightDateKey = formatDateKeyInZone(sunnah.middleOfTheNight, city.timeZone);

  return {
    fajr: formatHHmmInZone(times.fajr, city.timeZone),
    sunrise: formatHHmmInZone(times.sunrise, city.timeZone),
    dhuhr: formatHHmmInZone(times.dhuhr, city.timeZone),
    asr: formatHHmmInZone(times.asr, city.timeZone),
    maghrib: formatHHmmInZone(times.maghrib, city.timeZone),
    isha: formatHHmmInZone(times.isha, city.timeZone),
    middleOfTheNight: formatHHmmInZone(sunnah.middleOfTheNight, city.timeZone),
    middleOfTheNightCrossesMidnight: midnightDateKey > dateKey,
  };
}

function detectPrayerKey(habit: HabitPayload): PrayerKey | undefined {
  if (habit.prayerKey) return habit.prayerKey;
  const normalized = habit.title.trim().toLowerCase();
  if (normalized.includes('فجر') || normalized.includes('fajr')) return 'fajr';
  if (normalized.includes('ظهر') || normalized.includes('dhuhr')) return 'dhuhr';
  if (normalized.includes('عصر') || normalized.includes('asr')) return 'asr';
  if (normalized.includes('مغرب') || normalized.includes('maghrib')) return 'maghrib';
  if (normalized.includes('عشاء') || normalized.includes('isha')) return 'isha';
  return undefined;
}

function isDuhaHabit(habit: HabitPayload): boolean {
  const normalized = habit.title.trim().toLowerCase();
  return normalized.includes('ضحى') || normalized.includes('duha');
}

function isHabitDueOnDate(habit: HabitPayload, dateKey: string, dayOfWeek: number): boolean {
  if (dateKey < habit.startDate) return false;
  if (habit.status === 'paused') {
    if (!habit.pausedAt) return false;
    return dateKey < habit.pausedAt.slice(0, 10);
  }
  if (habit.kind === 'one_time' || habit.scheduleType === 'one_time') {
    return dateKey === (habit.dueDate || habit.startDate);
  }
  switch (habit.scheduleType) {
    case 'daily':
    case 'weekly_count':
      return true;
    case 'specific_days':
      return Array.isArray(habit.scheduleDays) && habit.scheduleDays.includes(dayOfWeek);
    case 'custom': {
      const interval = Math.max(1, habit.customIntervalDays || 1);
      const startMs = Date.parse(`${habit.startDate}T00:00:00Z`);
      const targetMs = Date.parse(`${dateKey}T00:00:00Z`);
      const delta = Math.round((targetMs - startMs) / 86_400_000);
      return delta >= 0 && delta % interval === 0;
    }
    default:
      return true;
  }
}

function isWithinWindow(nowMinutes: number, targetMinutes: number, windowMinutes = 10): boolean {
  return nowMinutes >= targetMinutes && nowMinutes < targetMinutes + windowMinutes;
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? serviceRoleKey;
    const vapidPublicKey = Deno.env.get('VAPID_PUBLIC_KEY');
    const vapidPrivateKey = Deno.env.get('VAPID_PRIVATE_KEY');
    const vapidSubject = Deno.env.get('VAPID_SUBJECT') || 'mailto:notifications@mylifeos.app';
    const cronSecret = Deno.env.get('CRON_SECRET');

    if (!supabaseUrl || !serviceRoleKey || !vapidPublicKey || !vapidPrivateKey) {
      return jsonResponse(
        { error: 'Missing required environment secrets for Web Push' },
        500
      );
    }

    webpush.setVapidDetails(vapidSubject, vapidPublicKey, vapidPrivateKey);
    const admin = createClient(supabaseUrl, serviceRoleKey);

    const body = (await req.json().catch(() => ({}))) as { test?: boolean };

    // 1) Interactive Test Push from SettingsView (authenticated user JWT)
    if (body.test) {
      const authHeader = req.headers.get('Authorization') ?? '';
      const token = authHeader.replace(/^Bearer\s+/i, '').trim();
      if (!token) {
        return jsonResponse({ error: 'Unauthorized' }, 401);
      }

      const authClient = createClient(supabaseUrl, anonKey || serviceRoleKey);
      const { data: userData, error: userErr } = await authClient.auth.getUser(token);
      if (userErr || !userData.user) {
        return jsonResponse({ error: 'Invalid user session' }, 401);
      }

      const { data: subs, error: subsErr } = await admin
        .from('push_subscriptions')
        .select('*')
        .eq('user_id', userData.user.id);

      if (subsErr) {
        return jsonResponse({ error: subsErr.message }, 500);
      }

      const rows = (subs ?? []) as SubscriptionRow[];
      let sent = 0;

      for (const sub of rows) {
        try {
          await webpush.sendNotification(
            sub.subscription,
            JSON.stringify({
              title: 'MY LIFE OS — إشعار تجريبي',
              body: 'تم ربط إشعارات الخلفية بنجاح! ستصلك تنبيهاتك حتى لو المتصفح مغلق.',
              url: '/',
              tag: 'my-life-os-test',
            })
          );
          sent += 1;
        } catch (err) {
          const statusCode = (err as { statusCode?: number })?.statusCode;
          if (statusCode === 404 || statusCode === 410) {
            await admin.from('push_subscriptions').delete().eq('id', sub.id);
          }
        }
      }

      return jsonResponse({ mode: 'test', sent, total: rows.length });
    }

    // 2) Scheduled Cron Dispatch
    const incomingCronSecret = req.headers.get('x-cron-secret');
    const authBearer = (req.headers.get('Authorization') ?? '')
      .replace(/^Bearer\s+/i, '')
      .trim();

    const authorizedCron =
      (cronSecret && incomingCronSecret === cronSecret) ||
      authBearer === serviceRoleKey;

    if (!authorizedCron) {
      return jsonResponse({ error: 'Unauthorized cron caller' }, 401);
    }

    const { data: allSubs, error: allSubsErr } = await admin
      .from('push_subscriptions')
      .select('*');

    if (allSubsErr) {
      return jsonResponse({ error: allSubsErr.message }, 500);
    }

    const subscriptions = (allSubs ?? []) as SubscriptionRow[];
    if (subscriptions.length === 0) {
      return jsonResponse({ mode: 'cron', sent: 0, users: 0 });
    }

    const subsByUser = new Map<string, SubscriptionRow[]>();
    for (const sub of subscriptions) {
      const list = subsByUser.get(sub.user_id) ?? [];
      list.push(sub);
      subsByUser.set(sub.user_id, list);
    }

    const now = new Date();
    let totalSent = 0;
    let totalDeleted = 0;

    for (const [userId, userSubs] of subsByUser.entries()) {
      const [settingsRes, habitsRes, logsRes] = await Promise.all([
        admin
          .from('user_settings')
          .select('payload')
          .eq('user_id', userId)
          .maybeSingle(),
        admin.from('habits').select('payload').eq('user_id', userId),
        admin
          .from('habit_logs')
          .select('payload')
          .eq('user_id', userId)
          .gte('log_date', new Date(now.getTime() - 2 * 86_400_000).toISOString().slice(0, 10)),
      ]);

      const settings = (settingsRes.data?.payload ?? {}) as SettingsPayload;
      const cityId: PrayerCityId =
        settings.prayerCity && PRAYER_CITIES[settings.prayerCity]
          ? settings.prayerCity
          : 'cairo';

      const habits = (habitsRes.data ?? []).map((r) => r.payload as HabitPayload);
      const logs = (logsRes.data ?? []).map((r) => r.payload as LogPayload);
      const doneOrSkippedByDate = new Set<string>();
      for (const log of logs) {
        if (log.status === 'completed' || log.status === 'skipped') {
          doneOrSkippedByDate.add(`${log.habitId}_${log.date}`);
        }
      }

      for (const sub of userSubs) {
        const timeZone =
          sub.timezone || PRAYER_CITIES[cityId]?.timeZone || 'Africa/Cairo';
        const zoned = getZonedNow(now, timeZone);
        const prevDateKey = addDaysToDateKey(zoned.dateKey, -1);
        const prayerTimes = getCityPrayerTimes(zoned.dateKey, cityId);
        const timeFormat = settings.timeFormat === '12h' ? '12h' : '24h';

        const prevMap = sub.last_notified_map ?? {};
        const nextMap: Record<string, string> = {};
        for (const [k, v] of Object.entries(prevMap)) {
          if (k.startsWith(zoned.dateKey) || k.startsWith(prevDateKey)) {
            nextMap[k] = v;
          }
        }

        const dueHabits = habits.filter((h) =>
          isHabitDueOnDate(h, zoned.dateKey, zoned.dayOfWeek)
        );
        const remainingHabits = dueHabits.filter(
          (h) => !doneOrSkippedByDate.has(`${h.id}_${zoned.dateKey}`)
        );

        const messages: Array<{ key: string; title: string; body: string; tag: string }> = [];

        // A) Scheduled start-time reminder (opt-in per habit)
        for (const habit of remainingHabits) {
          if (!habit.reminderEnabled) continue;

          const pKey = detectPrayerKey(habit);
          let targetHHmm = habit.timeOfDay;
          if (pKey && habit.autoPrayerTime !== false) {
            targetHHmm = prayerTimes[pKey];
          } else if (isDuhaHabit(habit) && habit.autoPrayerTime !== false) {
            targetHHmm = addMinutesToHHmm(prayerTimes.sunrise, 15);
          }

          const targetMin = hhmmToMinutes(targetHHmm);
          if (targetMin === null || !isWithinWindow(zoned.minutes, targetMin, 10)) {
            continue;
          }

          const dedupeKey = `${zoned.dateKey}:habit:${habit.id}`;
          if (nextMap[dedupeKey]) continue;

          const displayTime = formatTimeForDisplay(targetHHmm, timeFormat);
          messages.push({
            key: dedupeKey,
            title: pKey ? `حان الآن موعد ${habit.title}` : `تذكير: ${habit.title}`,
            body: displayTime ? `الموعد المحدد: ${displayTime} — MY LIFE OS` : 'MY LIFE OS',
            tag: `habit-${habit.id}-${zoned.dateKey}`,
          });
        }

        // B) Independent Prayer-End Rescue Reminder (opt-in in Settings, any 1..120m before end)
        if (settings.prayerEndReminderEnabled) {
          const minsBefore = Math.max(
            1,
            Math.min(120, Math.round(settings.prayerEndReminderMinutes ?? 20))
          );

          const evaluatePrayerEnd = (
            habit: HabitPayload,
            targetDateKey: string,
            endHHmm: string,
            endMinutesFromStart: number,
            currentMinRelativeToTargetDate: number
          ) => {
            const triggerMin = endMinutesFromStart - minsBefore;
            if (
              currentMinRelativeToTargetDate >= triggerMin &&
              currentMinRelativeToTargetDate < endMinutesFromStart &&
              currentMinRelativeToTargetDate < triggerMin + 10
            ) {
              const dedupeKey = `${targetDateKey}:ending:${habit.id}`;
              if (nextMap[dedupeKey]) return;
              const remainingMin = Math.max(
                1,
                endMinutesFromStart - currentMinRelativeToTargetDate
              );
              const displayEnd = formatTimeForDisplay(endHHmm, timeFormat);
              messages.push({
                key: dedupeKey,
                title: `اقترب خروج وقت ${habit.title}`,
                body: `متبقي حوالي ${remainingMin} دقيقة على انتهاء الوقت (${displayEnd}) — MY LIFE OS`,
                tag: `prayer-end-${habit.id}-${targetDateKey}`,
              });
            }
          };

          for (const habit of remainingHabits) {
            const pKey = detectPrayerKey(habit);
            const duha = !pKey && isDuhaHabit(habit);
            if (!pKey && !duha) continue;

            let endHHmm: string;
            let crossesMidnight = false;
            if (duha) {
              endHHmm = addMinutesToHHmm(prayerTimes.dhuhr, -15);
            } else {
              switch (pKey!) {
                case 'fajr':
                  endHHmm = prayerTimes.sunrise;
                  break;
                case 'dhuhr':
                  endHHmm = prayerTimes.asr;
                  break;
                case 'asr':
                  endHHmm = prayerTimes.maghrib;
                  break;
                case 'maghrib':
                  endHHmm = prayerTimes.isha;
                  break;
                case 'isha':
                  endHHmm = prayerTimes.middleOfTheNight;
                  crossesMidnight = prayerTimes.middleOfTheNightCrossesMidnight;
                  break;
              }
            }

            const baseEndMin = hhmmToMinutes(endHHmm);
            if (baseEndMin === null) continue;
            const endMin = baseEndMin + (crossesMidnight ? 1440 : 0);
            evaluatePrayerEnd(habit, zoned.dateKey, endHHmm, endMin, zoned.minutes);
          }

          // Check yesterday's Isha after midnight (00:00-02:59) if its Islamic midnight crossed 00:00
          if (zoned.minutes < 180) {
            const prevDayOfWeek = (zoned.dayOfWeek + 6) % 7;
            const prevTimes = getCityPrayerTimes(prevDateKey, cityId);
            const prevEndBase = hhmmToMinutes(prevTimes.middleOfTheNight);
            if (prevTimes.middleOfTheNightCrossesMidnight && prevEndBase !== null) {
              const prevDueIsha = habits.filter(
                (h) =>
                  detectPrayerKey(h) === 'isha' &&
                  isHabitDueOnDate(h, prevDateKey, prevDayOfWeek) &&
                  !doneOrSkippedByDate.has(`${h.id}_${prevDateKey}`)
              );
              for (const habit of prevDueIsha) {
                evaluatePrayerEnd(
                  habit,
                  prevDateKey,
                  prevTimes.middleOfTheNight,
                  prevEndBase + 1440,
                  zoned.minutes + 1440
                );
              }
            }
          }
        }

        if (settings.dailySummaryReminderEnabled && remainingHabits.length > 0) {
          const summaryMin = hhmmToMinutes(settings.dailySummaryReminderTime || '21:00');
          if (summaryMin !== null && isWithinWindow(zoned.minutes, summaryMin, 10)) {
            const dedupeKey = `${zoned.dateKey}:summary`;
            if (!nextMap[dedupeKey]) {
              messages.push({
                key: dedupeKey,
                title: 'ملخص يومك — MY LIFE OS',
                body: `يتبقى لديك ${remainingHabits.length} مهام لليوم، تصفح قائمة اليوم لإكمالها.`,
                tag: `summary-${zoned.dateKey}`,
              });
            }
          }
        }

        let deleted = false;
        let mapChanged = false;

        for (const msg of messages) {
          try {
            await webpush.sendNotification(
              sub.subscription,
              JSON.stringify({
                title: msg.title,
                body: msg.body,
                url: '/',
                tag: msg.tag,
              })
            );
            nextMap[msg.key] = now.toISOString();
            mapChanged = true;
            totalSent += 1;
          } catch (err) {
            const statusCode = (err as { statusCode?: number })?.statusCode;
            if (statusCode === 404 || statusCode === 410) {
              await admin.from('push_subscriptions').delete().eq('id', sub.id);
              deleted = true;
              totalDeleted += 1;
              break;
            }
          }
        }

        if (!deleted && mapChanged) {
          await admin
            .from('push_subscriptions')
            .update({
              last_notified_map: nextMap,
              updated_at: now.toISOString(),
            })
            .eq('id', sub.id);
        }
      }
    }

    return jsonResponse({
      mode: 'cron',
      users: subsByUser.size,
      sent: totalSent,
      deleted: totalDeleted,
    });
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Unexpected server error' },
      500
    );
  }
});
