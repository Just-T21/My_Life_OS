import { describe, expect, it } from 'vitest';
import {
  buildLogIndex,
  computeHabitAnalytics,
  computeHabitStreaks,
  computeOverallAnalytics,
  computePrayerInsights,
  computePrayerQadaSummary,
  findRecentUnloggedPrayerDates,
  getDailySummary,
} from '../src/core/domain/analytics';
import { inferHabitFromTitle } from '../src/core/domain/smartClassifier';
import { evaluateAchievements } from '../src/core/domain/achievements';
import {
  computeStatusFromValue,
  evaluateHabitDay,
} from '../src/core/domain/evaluation';
import {
  isHabitDueOnDate,
  sortHabitsForDisplay,
} from '../src/core/domain/schedule';
import {
  computePrayerEndReminderTrigger,
  detectPrayerKey,
  getCairoPrayerTimes,
  getCityPrayerTimes,
  getDuhaWindow,
  inferPrayerTimingForNow,
  isHabitWindowExpired,
  resolveHabitTimeForDate,
} from '../src/core/domain/prayerTimes';
import { OfflineFirstCloudAdapter } from '../src/core/storage/offlineFirstCloud';
import { SyncMutation } from '../src/core/storage/indexedDb';
import { formatTimeForDisplay } from '../src/core/domain/date';
import { computeHiddenPatterns } from '../src/core/domain/patternInsights';
import { getWebPushSupport } from '../src/core/notifications/webPush';
import {
  calculateSleepHours,
  deriveOverallMoodFromPeriods,
  evaluateObjectiveDayPerformance,
  extractDailyReviewsFromLogs,
  toDailyReviewLog,
} from '../src/core/domain/dailyReview';
import { Habit, HabitLog } from '../src/core/types/domain';

function makeHabit(overrides: Partial<Habit> = {}): Habit {
  return {
    id: 'h1',
    title: 'قراءة',
    description: '',
    kind: 'habit',
    type: 'boolean',
    category: 'reading',
    icon: 'BookOpen',
    color: '#0f766e',
    targetValue: 1,
    targetUnit: 'مرة',
    scheduleType: 'daily',
    scheduleDays: [],
    weeklyTarget: 7,
    customIntervalDays: 1,
    startDate: '2026-12-01',
    reminderEnabled: false,
    sortOrder: 0,
    status: 'active',
    createdAt: '2026-12-01T08:00:00.000Z',
    updatedAt: '2026-12-01T08:00:00.000Z',
    ...overrides,
  };
}

function makeLog(overrides: Partial<HabitLog> = {}): HabitLog {
  return {
    id: `${overrides.habitId ?? 'h1'}_${overrides.date ?? '2026-12-01'}`,
    habitId: 'h1',
    date: '2026-12-01',
    status: 'completed',
    value: 1,
    targetSnapshot: 1,
    updatedAt: '2026-12-01T20:00:00.000Z',
    ...overrides,
  };
}

describe('Schedule & Due Date Engine', () => {
  it('excludes days before startDate and paused days', () => {
    const habit = makeHabit({ startDate: '2026-12-03', status: 'active' });
    expect(isHabitDueOnDate(habit, '2026-12-02')).toBe(false);
    expect(isHabitDueOnDate(habit, '2026-12-03')).toBe(true);

    const paused = makeHabit({
      startDate: '2026-12-01',
      status: 'paused',
      pausedAt: '2026-12-04T10:00:00.000Z',
    });
    expect(isHabitDueOnDate(paused, '2026-12-03')).toBe(true);
    expect(isHabitDueOnDate(paused, '2026-12-04')).toBe(false);
    expect(isHabitDueOnDate(paused, '2026-12-05')).toBe(false);
  });

  it('handles specific_days, custom interval, and one_time tasks accurately', () => {
    // 2026-12-05 is Saturday (day 6), 2026-12-06 is Sunday (day 0)
    const specific = makeHabit({
      startDate: '2026-12-01',
      scheduleType: 'specific_days',
      scheduleDays: [6, 2], // Saturday & Tuesday
    });
    expect(isHabitDueOnDate(specific, '2026-12-05')).toBe(true);
    expect(isHabitDueOnDate(specific, '2026-12-06')).toBe(false);

    const custom = makeHabit({
      startDate: '2026-12-01',
      scheduleType: 'custom',
      customIntervalDays: 3,
    });
    expect(isHabitDueOnDate(custom, '2026-12-01')).toBe(true);
    expect(isHabitDueOnDate(custom, '2026-12-02')).toBe(false);
    expect(isHabitDueOnDate(custom, '2026-12-04')).toBe(true);

    const oneTime = makeHabit({
      kind: 'one_time',
      scheduleType: 'one_time',
      startDate: '2026-12-01',
      dueDate: '2026-12-05',
    });
    expect(isHabitDueOnDate(oneTime, '2026-12-04')).toBe(false);
    expect(isHabitDueOnDate(oneTime, '2026-12-05')).toBe(true);
    expect(isHabitDueOnDate(oneTime, '2026-12-06')).toBe(false);
  });

  it('sorts manually or by timeOfDay', () => {
    const h1 = makeHabit({ id: 'a', sortOrder: 1, timeOfDay: '15:00' });
    const h2 = makeHabit({ id: 'b', sortOrder: 0, timeOfDay: '05:00' });
    const h3 = makeHabit({ id: 'c', sortOrder: 2, timeOfDay: undefined });

    expect(sortHabitsForDisplay([h1, h2, h3], 'manual').map((h) => h.id)).toEqual([
      'b',
      'a',
      'c',
    ]);
    expect(sortHabitsForDisplay([h1, h2, h3], 'time').map((h) => h.id)).toEqual([
      'b',
      'a',
      'c',
    ]);
  });
});

describe('Habit Type Evaluation & Target Snapshot', () => {
  it('evaluates numeric, duration, and negative habits properly', () => {
    const water = makeHabit({ type: 'numeric', targetValue: 8, targetUnit: 'كوب' });
    expect(computeStatusFromValue(water, 0)).toBe('incomplete');
    expect(computeStatusFromValue(water, 4)).toBe('partial');
    expect(computeStatusFromValue(water, 8)).toBe('completed');

    const phone = makeHabit({ type: 'negative', targetValue: 2, targetUnit: 'مرة' });
    expect(computeStatusFromValue(phone, 0)).toBe('completed');
    expect(computeStatusFromValue(phone, 2)).toBe('completed');
    expect(computeStatusFromValue(phone, 3)).toBe('partial');
    expect(computeStatusFromValue(phone, 5)).toBe('incomplete');
  });

  it('preserves historical targetSnapshot when habit target changes later', () => {
    // Previously study goal was 30 min, user logged 20 min (partial).
    // Later user lowered study goal to 10 min. Past log must still reflect 20/30!
    const study = makeHabit({
      type: 'duration',
      targetValue: 10,
      targetUnit: 'دقيقة',
    });
    const oldLog = makeLog({
      date: '2026-12-01',
      status: 'partial',
      value: 20,
      targetSnapshot: 30,
    });
    const evalOld = evaluateHabitDay(study, oldLog);
    expect(evalOld.target).toBe(30);
    expect(evalOld.status).toBe('partial');
    expect(evalOld.displayProgressText).toContain('20 / 30');
  });
});

describe('Streaks & Adherence Fairness', () => {
  it('never breaks streak on non-due rest days, skipped days, or unlogged today', () => {
    // Specific days: Sat (6) & Tue (2)
    // 2026-12-01 = Tue (due), 2026-12-05 = Sat (due), 2026-12-08 = Tue (due)
    const habit = makeHabit({
      startDate: '2026-12-01',
      scheduleType: 'specific_days',
      scheduleDays: [2, 6],
    });
    const logs: HabitLog[] = [
      makeLog({ date: '2026-12-01', status: 'completed' }),
      makeLog({ date: '2026-12-05', status: 'skipped' }),
      makeLog({ date: '2026-12-08', status: 'completed' }),
    ];
    const index = buildLogIndex(logs);
    const streaks = computeHabitStreaks(habit, index, '2026-12-09');
    expect(streaks.currentStreak).toBe(2);
    expect(streaks.longestStreak).toBe(2);

    // If today (2026-12-12 Sat) is due and not yet logged, yesterday's streak stays intact
    const streaksTodayUnlogged = computeHabitStreaks(habit, index, '2026-12-12');
    expect(streaksTodayUnlogged.currentStreak).toBe(2);
  });

  it('does not count unlogged or skipped days as failure in adherenceRate', () => {
    const habit = makeHabit({ startDate: '2026-12-01', scheduleType: 'daily' });
    const logs: HabitLog[] = [
      makeLog({ date: '2026-12-01', status: 'completed' }),
      makeLog({ date: '2026-12-02', status: 'skipped' }),
      // 2026-12-03 is unlogged
      makeLog({ date: '2026-12-04', status: 'completed' }),
    ];
    const index = buildLogIndex(logs);
    const stats = computeHabitAnalytics(
      habit,
      index,
      '2026-12-01',
      '2026-12-04',
      '2026-12-04'
    );
    expect(stats.dueDays).toBe(4);
    expect(stats.skippedDays).toBe(1);
    expect(stats.unloggedDays).toBe(1);
    expect(stats.completedDays).toBe(2);
    // 2 completed out of 2 logged actionable days = 100% adherence (no penalty for skip/unlogged)
    expect(stats.adherenceRate).toBe(100);
    // Coverage shows 2 logged out of 3 actionable due days = 67%
    expect(stats.loggingCoverageRate).toBe(67);
  });

  it('computes daily summary and overall period comparisons correctly', () => {
    const h1 = makeHabit({ id: 'h1', startDate: '2026-12-01' });
    const h2 = makeHabit({ id: 'h2', startDate: '2026-12-01' });
    const logs: HabitLog[] = [
      makeLog({ habitId: 'h1', date: '2026-12-05', status: 'completed' }),
      makeLog({ habitId: 'h2', date: '2026-12-05', status: 'partial', value: 1 }),
    ];
    const index = buildLogIndex(logs);
    const summary = getDailySummary([h1, h2], index, '2026-12-05');
    expect(summary.dueCount).toBe(2);
    expect(summary.completedCount).toBe(1);
    expect(summary.partialCount).toBe(1);
    expect(summary.completionRate).toBe(75);

    const overall = computeOverallAnalytics([h1, h2], logs, '2026-12-05');
    expect(overall.totalCompletions).toBe(1);
    expect(overall.adherenceRate).toBe(75);
  });

  it('unlocks achievements positively without penalty', () => {
    const h1 = makeHabit({ id: 'h1', startDate: '2026-12-01' });
    const logs: HabitLog[] = [
      makeLog({ habitId: 'h1', date: '2026-12-01', status: 'completed' }),
      makeLog({ habitId: 'h1', date: '2026-12-02', status: 'completed' }),
      makeLog({ habitId: 'h1', date: '2026-12-03', status: 'completed' }),
    ];
    const result = evaluateAchievements([h1], logs, [], '2026-12-03', 6);
    const keys = result.newlyUnlocked.map((u) => u.badgeKey);
    expect(keys).toContain('first_step');
    expect(keys).toContain('streak_3');
  });
});

describe('Cairo Automatic Prayer Times', () => {
  it('computes accurate chronological Cairo prayer times per date and handles seasons', () => {
    const winter = getCairoPrayerTimes('2026-12-05');
    const summer = getCairoPrayerTimes('2026-06-21');

    expect(winter.fajr < winter.dhuhr).toBe(true);
    expect(winter.dhuhr < winter.asr).toBe(true);
    expect(winter.asr < winter.maghrib).toBe(true);
    expect(winter.maghrib < winter.isha).toBe(true);

    // Cairo winter Fajr on Dec 5 ~05:0x, Maghrib ~16:5x
    expect(winter.fajr.startsWith('05:')).toBe(true);
    expect(winter.maghrib.startsWith('16:')).toBe(true);
    // Summer Maghrib in Cairo (with DST) is much later (~19:5x)
    expect(summer.maghrib > winter.maghrib).toBe(true);
  });

  it('auto-detects prayer habits and resolves live Cairo times unless disabled', () => {
    const legacyFajr = makeHabit({ title: 'صلاة الفجر', timeOfDay: '05:00' });
    expect(detectPrayerKey(legacyFajr)).toBe('fajr');

    const resolved = resolveHabitTimeForDate(legacyFajr, '2026-12-05');
    expect(resolved.isAutoCairoPrayer).toBe(true);
    expect(resolved.timeOfDay).toBe(getCairoPrayerTimes('2026-12-05').fajr);

    const manualOverride = makeHabit({
      title: 'صلاة الفجر',
      timeOfDay: '04:45',
      autoPrayerTime: false,
    });
    expect(resolveHabitTimeForDate(manualOverride, '2026-12-05').timeOfDay).toBe('04:45');
  });
});

describe('Smart Classifier & Non-Scoring Prayer Insights', () => {
  it('infers category, type, target, unit, icon, and prayerKey from title', () => {
    const study = inferHabitFromTitle('مذاكرة 20 دقيقة', '2026-12-05');
    expect(study.category).toBe('learning');
    expect(study.type).toBe('duration');
    expect(study.targetValue).toBe(20);
    expect(study.targetUnit).toBe('دقيقة');

    const read = inferHabitFromTitle('قراءة 5 صفحات', '2026-12-05');
    expect(read.category).toBe('reading');
    expect(read.type).toBe('numeric');
    expect(read.targetValue).toBe(5);
    expect(read.targetUnit).toBe('صفحة');

    const water = inferHabitFromTitle('شرب 8 أكواب ماء', '2026-12-05');
    expect(water.category).toBe('health');
    expect(water.type).toBe('numeric');
    expect(water.targetValue).toBe(8);
    expect(water.targetUnit).toBe('كوب');

    const reduce = inferHabitFromTitle('تقليل الهاتف', '2026-12-05');
    expect(reduce.type).toBe('negative');

    const fajr = inferHabitFromTitle('صلاة الفجر', '2026-12-05');
    expect(fajr.category).toBe('worship');
    expect(fajr.prayerKey).toBe('fajr');
    expect(fajr.autoPrayerTime).toBe(true);
  });

  it('tracks on_time/late and congregation/solo insights without reducing score', () => {
    const fajr = makeHabit({
      id: 'p_fajr',
      title: 'صلاة الفجر',
      category: 'worship',
      prayerKey: 'fajr',
      startDate: '2026-12-01',
    });
    const dhuhr = makeHabit({
      id: 'p_dhuhr',
      title: 'صلاة الظهر',
      category: 'worship',
      prayerKey: 'dhuhr',
      startDate: '2026-12-01',
    });

    const logs: HabitLog[] = [
      makeLog({
        habitId: 'p_fajr',
        date: '2026-12-05',
        status: 'completed',
        prayerTiming: 'late',
        prayerCongregation: 'solo',
      }),
      makeLog({
        habitId: 'p_dhuhr',
        date: '2026-12-05',
        status: 'completed',
        prayerTiming: 'on_time',
        prayerCongregation: 'congregation',
      }),
    ];

    const summary = getDailySummary([fajr, dhuhr], buildLogIndex(logs), '2026-12-05');
    expect(summary.completionRate).toBe(100);

    const overall = computeOverallAnalytics([fajr, dhuhr], logs, '2026-12-05');
    expect(overall.adherenceRate).toBe(100);

    const insights = computePrayerInsights([fajr, dhuhr], logs, '2026-12-01', '2026-12-05');
    expect(insights.totalCompletedPrayers).toBe(2);
    expect(insights.onTimeCount).toBe(1);
    expect(insights.lateCount).toBe(1);
    expect(insights.onTimeRate).toBe(50);
    expect(insights.lateRate).toBe(50);
    expect(insights.congregationCount).toBe(1);
    expect(insights.soloCount).toBe(1);
    expect(insights.congregationRate).toBe(50);
    expect(insights.soloRate).toBe(50);
    expect(insights.perPrayer.fajr.solo).toBe(1);
    expect(insights.perPrayer.fajr.late).toBe(1);
  });

  it('infers prayer timing window automatically for today and supports multiple cities', () => {
    // 2026-12-06 Cairo Fajr ~05:05, Sunrise ~06:36
    const onTimeFajr = new Date(2026, 11, 6, 5, 30, 0);
    const lateFajr = new Date(2026, 11, 6, 10, 0, 0);

    expect(inferPrayerTimingForNow('fajr', '2026-12-06', 'cairo', onTimeFajr)).toBe('on_time');
    expect(inferPrayerTimingForNow('fajr', '2026-12-06', 'cairo', lateFajr)).toBe('late');
    expect(inferPrayerTimingForNow('fajr', '2026-12-05', 'cairo', onTimeFajr)).toBeUndefined();

    const cairo = getCityPrayerTimes('2026-12-06', 'cairo');
    const makkah = getCityPrayerTimes('2026-12-06', 'makkah');
    expect(cairo.fajr).not.toBe(makkah.fajr);
  });

  it('computes Duha time window (15m before Dhuhr) and flags expiration after endTime', () => {
    const duhaHabit = makeHabit({ title: 'صلاة الضحى' });
    const window = getDuhaWindow('2026-12-06', 'cairo');
    const cairo = getCityPrayerTimes('2026-12-06', 'cairo');
    expect(window.start < window.end).toBe(true);
    const [dh, dm] = cairo.dhuhr.split(':').map(Number);
    const [eh, em] = window.end.split(':').map(Number);
    expect(dh * 60 + dm - (eh * 60 + em)).toBe(15);

    const duringDuha = new Date(2026, 11, 6, 9, 0, 0);
    const afterDuha = new Date(2026, 11, 6, 13, 0, 0);

    expect(
      isHabitWindowExpired(duhaHabit, '2026-12-06', 'cairo', duringDuha).expired
    ).toBe(false);
    expect(
      isHabitWindowExpired(duhaHabit, '2026-12-06', 'cairo', afterDuha).expired
    ).toBe(true);
  });

  it('computes exact prayer-end reminder triggers for Fajr, Duha, and Isha (Islamic midnight)', () => {
    const fajrTrigger = computePrayerEndReminderTrigger(
      { title: 'صلاة الفجر', prayerKey: 'fajr' },
      '2026-12-06',
      'cairo',
      23
    );
    expect(fajrTrigger).not.toBeNull();
    expect(
      fajrTrigger!.endMinutesFromDateStart - fajrTrigger!.triggerMinutesFromDateStart
    ).toBe(23);

    const duhaTrigger = computePrayerEndReminderTrigger(
      { title: 'صلاة الضحى' },
      '2026-12-06',
      'cairo',
      20
    );
    expect(duhaTrigger?.kind).toBe('duha');
    expect(duhaTrigger?.endTimeHHmm).toBe(getDuhaWindow('2026-12-06', 'cairo').end);

    const ishaSummerTrigger = computePrayerEndReminderTrigger(
      { title: 'صلاة العشاء', prayerKey: 'isha' },
      '2026-06-21',
      'cairo',
      23
    );
    expect(ishaSummerTrigger?.kind).toBe('isha');
    expect(
      ishaSummerTrigger!.endMinutesFromDateStart -
        ishaSummerTrigger!.triggerMinutesFromDateStart
    ).toBe(23);
  });
});

describe('Offline-First Cloud Sync Queue', () => {
  it('saves locally when cloud fails with network error, queues mutation, and flushes on reconnect', async () => {
    const localHabits = new Map<string, Habit>();
    const localLogs = new Map<string, HabitLog>();
    const outbox: SyncMutation[] = [];
    const cloudLogs = new Map<string, HabitLog>();
    let cloudOnline = false;

    const fakeLocal = {
      mode: 'local' as const,
      getOutbox: async () => [...outbox],
      enqueueOutbox: async (m: SyncMutation) => {
        outbox.push(m);
        return outbox.length;
      },
      removeOutboxItem: async (id: string) => {
        const idx = outbox.findIndex((x) => x.id === id);
        if (idx >= 0) outbox.splice(idx, 1);
        return outbox.length;
      },
      clearOutbox: async () => {
        outbox.length = 0;
      },
      cacheSnapshot: async () => {},
      loadAll: async () => ({
        habits: [...localHabits.values()],
        logs: [...localLogs.values()],
        library: [],
        settings: {} as never,
        achievements: [],
      }),
      saveHabit: async (h: Habit) => {
        localHabits.set(h.id, h);
      },
      saveHabitsBulk: async () => {},
      deleteHabit: async () => {},
      saveLog: async (l: HabitLog) => {
        localLogs.set(l.id, l);
      },
      deleteLog: async () => {},
      saveLibraryItem: async () => {},
      deleteLibraryItem: async () => {},
      replaceLibrary: async () => {},
      saveSettings: async () => {},
      saveAchievements: async () => {},
      exportBackup: async () => ({} as never),
      importBackup: async () => ({} as never),
      clearAll: async () => ({} as never),
    };

    const fakeCloud = {
      mode: 'supabase' as const,
      loadAll: async () => {
        if (!cloudOnline) throw new Error('Failed to fetch');
        return {
          habits: [...localHabits.values()],
          logs: [...cloudLogs.values()],
          library: [],
          settings: {} as never,
          achievements: [],
        };
      },
      saveLog: async (l: HabitLog) => {
        if (!cloudOnline) throw new Error('Failed to fetch');
        cloudLogs.set(l.id, l);
      },
    };

    let pendingCount = 0;
    const adapter = new OfflineFirstCloudAdapter(
      fakeLocal as never,
      fakeCloud as never,
      (c) => {
        pendingCount = c;
      }
    );

    const log = makeLog({ habitId: 'h1', date: '2026-12-06', status: 'completed' });
    await adapter.saveLog(log);

    // Saved locally immediately & queued in outbox while offline
    expect(localLogs.get(log.id)).toEqual(log);
    expect(outbox.length).toBe(1);
    expect(pendingCount).toBe(1);
    expect(cloudLogs.size).toBe(0);

    // Internet returns -> flushOutbox syncs to cloud and empties queue
    cloudOnline = true;
    const res = await adapter.flushOutbox();
    expect(res.flushed).toBe(1);
    expect(res.remaining).toBe(0);
    expect(pendingCount).toBe(0);
    expect(cloudLogs.get(log.id)).toEqual(log);
  });
});

describe('Web Push Notification Helpers', () => {
  it('returns unsupported cleanly in non-browser / jsdom environments lacking PushManager', () => {
    expect(getWebPushSupport()).toBe('unsupported');
  });
});

describe('Daily Review: Sleep, Mood & Anti-Underestimation Engine', () => {
  it('calculates sleep hours accurately across midnight and daytime naps', () => {
    expect(calculateSleepHours('23:30', '07:00')).toBe(7.5);
    expect(calculateSleepHours('02:00', '09:30')).toBe(7.5);
    expect(calculateSleepHours('14:00', '15:30')).toBe(1.5);
    expect(calculateSleepHours(undefined, '08:00')).toBeUndefined();
  });

  it('derives overall mood from expanded day periods and separates reviews from habit logs', () => {
    expect(
      deriveOverallMoodFromPeriods({ morning: 'great', evening: 'neutral' })
    ).toBe('good');

    const reviewLog = toDailyReviewLog({
      id: '__daily_review__2026-12-19',
      date: '2026-12-19',
      bedTime: '01:00',
      wakeTime: '08:30',
      sleepHours: 7.5,
      overallMood: 'good',
      selfRating: 6,
      updatedAt: '2026-12-19T10:00:00.000Z',
    });
    const normalLog = makeLog({ habitId: 'h1', date: '2026-12-19' });
    const split = extractDailyReviewsFromLogs([normalLog, reviewLog]);
    expect(split.habitLogs).toHaveLength(1);
    expect(split.dailyReviews).toHaveLength(1);
    expect(split.dailyReviews[0].sleepHours).toBe(7.5);
  });

  it('flags self-underestimation when actual habit, prayer, and sleep-resilience data outperform user rating', () => {
    const prayerHabit = makeHabit({
      id: 'h_fajr',
      title: 'صلاة الفجر',
      prayerKey: 'fajr',
      startDate: '2026-12-01',
    });
    const workHabit = makeHabit({
      id: 'h_work',
      title: 'مذاكرة',
      startDate: '2026-12-01',
    });
    const logs: HabitLog[] = [
      // Prior active baseline around 50%
      makeLog({ habitId: 'h_fajr', date: '2026-12-17', status: 'completed' }),
      makeLog({ habitId: 'h_work', date: '2026-12-17', status: 'incomplete' }),
      makeLog({ habitId: 'h_fajr', date: '2026-12-18', status: 'completed' }),
      makeLog({ habitId: 'h_work', date: '2026-12-18', status: 'incomplete' }),
      // Today: 100% completed, Fajr on time, despite only 5h sleep
      makeLog({
        habitId: 'h_fajr',
        date: '2026-12-19',
        status: 'completed',
        prayerTiming: 'on_time',
      }),
      makeLog({ habitId: 'h_work', date: '2026-12-19', status: 'completed' }),
    ];

    const analysis = evaluateObjectiveDayPerformance({
      dateKey: '2026-12-19',
      habits: [prayerHabit, workHabit],
      logs,
      review: {
        id: '__daily_review__2026-12-19',
        date: '2026-12-19',
        bedTime: '02:00',
        wakeTime: '07:00',
        sleepHours: 5,
        selfRating: 4,
        updatedAt: '2026-12-19T22:00:00.000Z',
      },
    });

    expect(analysis.hasHabitsData).toBe(true);
    expect(analysis.verdict).toBe('underestimated');
    expect(analysis.objectiveScore).toBeGreaterThanOrEqual(9);
    expect(analysis.gap).toBeGreaterThanOrEqual(5);
    expect(analysis.evidences.some((e) => e.includes('5 ساعات فقط'))).toBe(true);
  });

  it('formats times in 12h (ص/م) and 24h cleanly', () => {
    expect(formatTimeForDisplay('00:15', '12h')).toBe('12:15 ص');
    expect(formatTimeForDisplay('05:05', '12h')).toBe('5:05 ص');
    expect(formatTimeForDisplay('12:30', '12h')).toBe('12:30 م');
    expect(formatTimeForDisplay('16:55', '12h')).toBe('4:55 م');
    expect(formatTimeForDisplay('16:55', '24h')).toBe('16:55');
  });
});

describe('Conflict-Free Hidden Patterns Mining Engine', () => {
  it('stays silent on tiny samples instead of fabricating noisy insights', () => {
    const h1 = makeHabit({ id: 'h1', title: 'قراءة', startDate: '2026-12-15' });
    const logs = [makeLog({ habitId: 'h1', date: '2026-12-18', status: 'completed' })];
    const report = computeHiddenPatterns({
      habits: [h1],
      logs,
      dailyReviews: [],
      today: '2026-12-19',
    });
    expect(report.activeDaysCount).toBe(1);
    expect(report.readyForDeepPatterns).toBe(false);
    expect(report.insights).toHaveLength(0);
  });

  it('detects sleep threshold and domino effect cleanly when statistically supported', () => {
    const hFajr = makeHabit({
      id: 'h_fajr',
      title: 'صلاة الفجر',
      prayerKey: 'fajr',
      timeOfDay: '05:10',
      startDate: '2026-12-01',
    });
    const hStudy = makeHabit({
      id: 'h_study',
      title: 'مذاكرة',
      timeOfDay: '20:00',
      startDate: '2026-12-01',
    });

    const logs: HabitLog[] = [];
    const reviews = [];

    // 10 active days: 5 healthy sleep (7.5h) -> both completed; 5 short sleep (5h) -> both fail
    for (let day = 5; day <= 14; day++) {
      const date = `2026-12-${String(day).padStart(2, '0')}`;
      const goodDay = day % 2 === 0;
      logs.push(
        makeLog({
          habitId: 'h_fajr',
          date,
          status: goodDay ? 'completed' : 'incomplete',
          prayerTiming: goodDay ? 'on_time' : undefined,
        }),
        makeLog({
          habitId: 'h_study',
          date,
          status: goodDay ? 'completed' : 'incomplete',
        })
      );
      reviews.push({
        id: `__daily_review__${date}`,
        date,
        bedTime: goodDay ? '23:30' : '02:00',
        wakeTime: '07:00',
        sleepHours: goodDay ? 7.5 : 5,
        selfRating: goodDay ? 8 : 3,
        updatedAt: `${date}T22:00:00.000Z`,
      });
    }

    const report = computeHiddenPatterns({
      habits: [hFajr, hStudy],
      logs,
      dailyReviews: reviews,
      today: '2026-12-15',
      lookbackDays: 30,
    });

    expect(report.activeDaysCount).toBe(10);
    expect(report.readyForDeepPatterns).toBe(true);
    expect(report.insights.some((i) => i.category === 'domino')).toBe(true);
    expect(report.insights.some((i) => i.category === 'sleep_threshold')).toBe(true);
    expect(report.sleepComparison.healthyAvgRate).toBe(100);
    expect(report.sleepComparison.shortAvgRate).toBe(0);
  });
});

describe('Prayer Qada Tracker & Recent Unlogged Finder', () => {
  it('counts only obligatory incomplete prayers for Qada (excluding Duha) and finds recent unlogged days', () => {
    const asr = makeHabit({
      id: 'h_asr',
      title: 'صلاة العصر',
      prayerKey: 'asr',
      startDate: '2026-12-16',
    });
    const duha = makeHabit({
      id: 'h_duha',
      title: 'صلاة الضحى',
      startDate: '2026-12-16',
    });
    const logs: HabitLog[] = [
      makeLog({ habitId: 'h_asr', date: '2026-12-16', status: 'incomplete' }),
      makeLog({ habitId: 'h_asr', date: '2026-12-17', status: 'completed' }),
      // 2026-12-18 is unlogged for Asr
      makeLog({ habitId: 'h_duha', date: '2026-12-18', status: 'incomplete' }),
    ];

    const logIndex = buildLogIndex(logs);
    expect(findRecentUnloggedPrayerDates(asr, logIndex, '2026-12-19', 3)).toEqual([
      '2026-12-18',
    ]);
    // Duha is Sunnah -> never triggers Qada catch-up popup
    expect(findRecentUnloggedPrayerDates(duha, logIndex, '2026-12-19', 3)).toEqual([]);

    const qada = computePrayerQadaSummary([asr, duha], logs, '2026-12-19');
    expect(qada.totalMissed).toBe(1);
    expect(qada.missedByPrayer.asr).toBe(1);
    expect(qada.totalUnloggedPast).toBe(1);
    expect(qada.unloggedPastEntries[0].date).toBe('2026-12-18');

    // Opt-in preference: count past unlogged obligatory prayers automatically in Qada
    const qadaWithUnlogged = computePrayerQadaSummary(
      [asr, duha],
      logs,
      '2026-12-19',
      true
    );
    expect(qadaWithUnlogged.totalMissed).toBe(2);
    expect(qadaWithUnlogged.missedByPrayer.asr).toBe(2);
    expect(qadaWithUnlogged.missedEntries.map((e) => e.source)).toEqual([
      'unlogged',
      'missed',
    ]);
    // Still flagged as unlogged so catch-up prompt remains functional
    expect(findRecentUnloggedPrayerDates(asr, logIndex, '2026-12-19', 3)).toEqual([
      '2026-12-18',
    ]);
  });
});

describe('Offline-First Incremental Delta Sync', () => {
  it('pulls full snapshot once, uses incremental loadDelta afterwards, reconciles deletions, and resets on user switch', async () => {
    const habit1 = makeHabit({ id: 'h1', title: 'صلاة الفجر', prayerKey: 'fajr' });
    const log1 = makeLog({
      habitId: 'h1',
      date: '2026-12-20',
      status: 'completed',
      updatedAt: '2026-12-20T05:30:00.000Z',
    });

    const localHabits = new Map<string, Habit>();
    const localLogs = new Map<string, HabitLog>();
    let syncState: { userId: string; lastSyncAt: string; lastReconcileAt?: string } | null = null;

    let currentUserId = 'user_a';
    const cloudHabits = new Map<string, Habit>([[habit1.id, habit1]]);
    const cloudLogs = new Map<string, HabitLog>([[log1.id, log1]]);

    let fullLoadCalls = 0;
    let deltaLoadCalls = 0;
    let fetchIdsCalls = 0;

    const buildLocalSnap = () => ({
      habits: [...localHabits.values()],
      logs: [...localLogs.values()],
      library: [],
      settings: {} as never,
      achievements: [],
    });

    const fakeLocal = {
      mode: 'local' as const,
      getOutbox: async () => [],
      getSyncState: async () => syncState,
      setSyncState: async (next: typeof syncState) => {
        syncState = next;
      },
      cacheSnapshot: async (snap: ReturnType<typeof buildLocalSnap>) => {
        localHabits.clear();
        localLogs.clear();
        for (const h of snap.habits) localHabits.set(h.id, h);
        for (const l of snap.logs) localLogs.set(l.id, l);
      },
      applyDelta: async (input: {
        habits?: Habit[];
        logs?: HabitLog[];
        validRemoteIds?: {
          habitIds: Set<string>;
          logIds: Set<string>;
          libraryIds: Set<string>;
          achievementIds: Set<string>;
        };
      }) => {
        for (const h of input.habits ?? []) localHabits.set(h.id, h);
        for (const l of input.logs ?? []) localLogs.set(l.id, l);
        if (input.validRemoteIds) {
          for (const k of [...localHabits.keys()]) {
            if (!input.validRemoteIds.habitIds.has(k)) localHabits.delete(k);
          }
          for (const k of [...localLogs.keys()]) {
            if (!input.validRemoteIds.logIds.has(k)) localLogs.delete(k);
          }
        }
        return buildLocalSnap();
      },
      loadAll: async () => buildLocalSnap(),
    };

    const fakeCloud = {
      mode: 'supabase' as const,
      getCurrentUserId: async () => currentUserId,
      loadAll: async () => {
        fullLoadCalls += 1;
        return {
          habits: [...cloudHabits.values()],
          logs: [...cloudLogs.values()],
          library: [],
          settings: {} as never,
          achievements: [],
        };
      },
      loadDelta: async (sinceIso: string) => {
        deltaLoadCalls += 1;
        const cutoff = new Date(Date.parse(sinceIso) - 5000).toISOString();
        return {
          habits: [...cloudHabits.values()].filter((h) => h.updatedAt > cutoff),
          logs: [...cloudLogs.values()].filter((l) => l.updatedAt > cutoff),
          library: [],
          achievements: [],
        };
      },
      fetchRemoteIds: async () => {
        fetchIdsCalls += 1;
        return {
          habitIds: new Set(cloudHabits.keys()),
          logIds: new Set(cloudLogs.keys()),
          libraryIds: new Set<string>(),
          achievementIds: new Set<string>(),
        };
      },
    };

    const adapter = new OfflineFirstCloudAdapter(fakeLocal as never, fakeCloud as never);

    // 1. Initial boot -> full load
    const snap1 = await adapter.loadAll();
    expect(fullLoadCalls).toBe(1);
    expect(deltaLoadCalls).toBe(0);
    expect(fetchIdsCalls).toBe(0);
    expect(snap1.logs).toHaveLength(1);

    // 2. Remote device adds a second log -> incremental loadDelta pulls only the new row
    const log2 = makeLog({
      habitId: 'h1',
      date: '2026-12-26',
      status: 'completed',
      updatedAt: new Date(Date.now() + 1000).toISOString(),
    });
    cloudLogs.set(log2.id, log2);

    const snap2 = await adapter.loadAll();
    expect(fullLoadCalls).toBe(1);
    expect(deltaLoadCalls).toBe(1);
    expect(fetchIdsCalls).toBe(0);
    expect(snap2.logs.map((l) => l.date).sort()).toEqual(['2026-12-20', '2026-12-26']);

    // 3. Remote device deletes log1 -> reconcileIds cleans it without full loadAll
    cloudLogs.delete(log1.id);
    const snap3 = await adapter.loadAll({ reconcileIds: true });
    expect(fullLoadCalls).toBe(1);
    expect(deltaLoadCalls).toBe(2);
    expect(fetchIdsCalls).toBe(1);
    expect(snap3.logs.map((l) => l.date)).toEqual(['2026-12-26']);

    // 4. Switching user automatically resets sync cursor and does a full load
    currentUserId = 'user_b';
    await adapter.loadAll();
    expect(fullLoadCalls).toBe(2);
  });
});
