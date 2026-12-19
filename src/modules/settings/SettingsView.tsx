import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  BellOff,
  BellRing,
  Cloud,
  Download,
  Info,
  Moon,
  Palette,
  Send,
  Sparkles,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import { ACCENT_PALETTES, FONT_OPTIONS } from '../../core/constants/defaults';
import { formatTimeForDisplay } from '../../core/domain/date';
import { PRAYER_CITIES } from '../../core/domain/prayerTimes';
import {
  getCurrentPushSubscription,
  getWebPushSupport,
  subscribeDeviceToWebPush,
  triggerTestWebPush,
  unsubscribeDeviceFromWebPush,
} from '../../core/notifications/webPush';
import { useApp } from '../../core/state/AppContext';
import {
  AccentPalette,
  BackupPayload,
  FontPreference,
  IntelligenceMode,
  PrayerCityId,
} from '../../core/types/domain';

export const SettingsView: React.FC = () => {
  const {
    settings,
    updateSettings,
    exportBackup,
    importBackup,
    clearAllData,
    cloudAuth,
    storageMode,
    isOnline,
    pendingSyncCount,
    signInCloud,
    signUpCloud,
    signOutCloud,
    syncCloudNow,
    uploadLocalToCloud,
    getSupabaseClient,
    notify,
  } = useApp();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [cloudEmail, setCloudEmail] = useState('');
  const [cloudPassword, setCloudPassword] = useState('');
  const [cloudBusy, setCloudBusy] = useState(false);

  const pushSupport = getWebPushSupport();
  const [pushSubscribed, setPushSubscribed] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [prayerEndMinutesDraft, setPrayerEndMinutesDraft] = useState(
    String(settings.prayerEndReminderMinutes ?? 20)
  );

  useEffect(() => {
    setPrayerEndMinutesDraft(String(settings.prayerEndReminderMinutes ?? 20));
  }, [settings.prayerEndReminderMinutes]);

  useEffect(() => {
    let active = true;
    if (pushSupport !== 'supported') {
      setPushSubscribed(false);
      return;
    }
    void getCurrentPushSubscription()
      .then((sub) => {
        if (active) setPushSubscribed(Boolean(sub));
      })
      .catch(() => {
        if (active) setPushSubscribed(false);
      });
    return () => {
      active = false;
    };
  }, [pushSupport, cloudAuth.connected]);

  const handleToggleDevicePush = async () => {
    const client = getSupabaseClient();
    if (!client || !cloudAuth.connected) {
      notify('يجب تسجيل الدخول بحسابك السحابي أولاً لتفعيل إشعارات الخلفية', 'error');
      return;
    }
    setPushBusy(true);
    try {
      if (pushSubscribed) {
        await unsubscribeDeviceFromWebPush(client);
        setPushSubscribed(false);
        notify('تم إيقاف إشعارات الخلفية على هذا الجهاز', 'info');
      } else {
        const cityTimeZone =
          PRAYER_CITIES[settings.prayerCity ?? 'cairo']?.timeZone ||
          Intl.DateTimeFormat().resolvedOptions().timeZone ||
          'Africa/Cairo';
        await subscribeDeviceToWebPush(client, cityTimeZone);
        setPushSubscribed(true);
        notify('تم تفعيل إشعارات الخلفية لهذا الجهاز بنجاح');
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذر تحديث حالة الإشعارات', 'error');
    } finally {
      setPushBusy(false);
    }
  };

  const handleTestPush = async () => {
    const client = getSupabaseClient();
    if (!client || !cloudAuth.connected) {
      notify('سجّل الدخول بحسابك السحابي أولاً لإرسال إشعار تجريبي', 'error');
      return;
    }
    setPushBusy(true);
    try {
      const res = await triggerTestWebPush(client);
      if (res.mode === 'edge') {
        notify('تم إرسال إشعار الخلفية الحقيقي بنجاح');
      } else {
        notify('تم إرسال إشعار تجريبي محلي من المتصفح (بانتظار رفع Edge Function)', 'info');
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذر إرسال الإشعار التجريبي', 'error');
    } finally {
      setPushBusy(false);
    }
  };

  const handleExport = async () => {
    const payload = await exportBackup();
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `my-life-os-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    notify('تم تصدير النسخة الاحتياطية بنجاح');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as BackupPayload;
      if (!Array.isArray(parsed.habits) || !Array.isArray(parsed.logs)) {
        throw new Error('ملف النسخة الاحتياطية غير صالح');
      }
      await importBackup(parsed);
    } catch (err) {
      notify(
        err instanceof Error ? err.message : 'فشل استيراد الملف',
        'error'
      );
    } finally {
      e.target.value = '';
    }
  };

  const handleCloudAction = async (mode: 'signin' | 'signup') => {
    setCloudBusy(true);
    try {
      if (mode === 'signin') {
        await signInCloud(cloudEmail, cloudPassword);
      } else {
        await signUpCloud(cloudEmail, cloudPassword);
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'تعذر الاتصال بالسحابة', 'error');
    } finally {
      setCloudBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold" style={{ color: 'var(--text-primary)' }}>
          الإعدادات والتخصيص
        </h1>
        <p className="text-xs sm:text-sm mt-0.5" style={{ color: 'var(--text-muted)' }}>
          تخصيص المظهر، الترتيب، النسخ الاحتياطي، وربط المزامنة السحابية بين الكمبيوتر والموبايل
        </p>
      </div>

      {/* Personalization */}
      <div className="card-surface p-4 sm:p-5 space-y-4">
        <h2 className="text-sm font-bold flex items-center gap-2">
          <Palette className="w-4 h-4" style={{ color: 'var(--accent)' }} />
          <span>المظهر والتفضيلات الشخصية</span>
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
              الاسم في رسالة الترحيب (اختياري)
            </label>
            <input
              type="text"
              value={settings.userName}
              onChange={(e) => void updateSettings({ userName: e.target.value })}
              placeholder="مثال: أحمد"
              className="w-full px-3.5 py-2 rounded-xl text-sm border outline-none"
              style={{
                backgroundColor: 'var(--bg-app)',
                borderColor: 'var(--border-color)',
                color: 'var(--text-primary)',
              }}
            />
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
              بداية الأسبوع
            </label>
            <select
              value={settings.weekStartsOn}
              onChange={(e) =>
                void updateSettings({
                  weekStartsOn: Number(e.target.value) as 6 | 0 | 1,
                })
              }
              className="w-full px-3.5 py-2 rounded-xl text-sm border outline-none"
              style={{
                backgroundColor: 'var(--bg-app)',
                borderColor: 'var(--border-color)',
                color: 'var(--text-primary)',
              }}
            >
              <option value={6}>السبت</option>
              <option value={0}>الأحد</option>
              <option value={1}>الإثنين</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
              مدينة مواقيت الصلاة
            </label>
            <select
              value={settings.prayerCity ?? 'cairo'}
              onChange={(e) =>
                void updateSettings({
                  prayerCity: e.target.value as PrayerCityId,
                })
              }
              className="w-full px-3.5 py-2 rounded-xl text-sm border outline-none"
              style={{
                backgroundColor: 'var(--bg-app)',
                borderColor: 'var(--border-color)',
                color: 'var(--text-primary)',
              }}
            >
              {(Object.keys(PRAYER_CITIES) as PrayerCityId[]).map((cid) => (
                <option key={cid} value={cid}>
                  {PRAYER_CITIES[cid].label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <label
          className="flex items-start justify-between gap-3 p-3 rounded-xl border cursor-pointer"
          style={{
            backgroundColor: 'var(--bg-app)',
            borderColor: 'var(--border-color)',
          }}
        >
          <div className="space-y-0.5">
            <div className="text-sm font-medium">
              اعتبار الصلوات السابقة غير المسجّلة ضمن القضاء
            </div>
            <div
              className="text-xs leading-relaxed"
              style={{ color: 'var(--text-secondary)' }}
            >
              يُحسب كل فرض فائت غير مسجّل تلقائيًا في «سجل القضاء» مع استمرار
              سؤالك عنه عند تسجيل صلاة اليوم حتى تؤكد أداءه أو قضاءه.
            </div>
          </div>
          <input
            type="checkbox"
            aria-label="اعتبار الصلوات السابقة غير المسجّلة ضمن القضاء"
            checked={Boolean(settings.countUnloggedPrayersAsQada)}
            onChange={(e) =>
              void updateSettings({
                countUnloggedPrayersAsQada: e.target.checked,
              })
            }
            className="mt-1 w-4 h-4 accent-[var(--accent)] cursor-pointer shrink-0"
          />
        </label>

        {/* Light / Dark (Per-device, not synced across devices) */}
        <div className="flex items-center justify-between gap-2 pt-2">
          <div>
            <span className="text-xs font-semibold block" style={{ color: 'var(--text-secondary)' }}>
              وضع الألوان
            </span>
            <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              يُحفظ لهذا الجهاز فقط بشكل مستقل عن بقية أجهزتك
            </span>
          </div>
          <div
            className="inline-flex p-1 rounded-xl border"
            style={{ backgroundColor: 'var(--bg-app)', borderColor: 'var(--border-color)' }}
          >
            <button
              type="button"
              onClick={() => void updateSettings({ theme: 'light' })}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              style={{
                backgroundColor: settings.theme === 'light' ? 'var(--accent)' : 'transparent',
                color: settings.theme === 'light' ? 'var(--accent-fg)' : 'var(--text-secondary)',
              }}
            >
              <Sun className="w-3.5 h-3.5" />
              <span>فاتح</span>
            </button>
            <button
              type="button"
              onClick={() => void updateSettings({ theme: 'dark' })}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              style={{
                backgroundColor: settings.theme === 'dark' ? 'var(--accent)' : 'transparent',
                color: settings.theme === 'dark' ? 'var(--accent-fg)' : 'var(--text-secondary)',
              }}
            >
              <Moon className="w-3.5 h-3.5" />
              <span>داكن</span>
            </button>
          </div>
        </div>

        {/* Accent Color */}
        <div className="space-y-2">
          <span className="text-xs font-semibold block" style={{ color: 'var(--text-secondary)' }}>
            اللون الأساسي للتطبيق
          </span>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(ACCENT_PALETTES) as AccentPalette[]).map((key) => {
              const pal = ACCENT_PALETTES[key];
              const active = settings.accentColor === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => void updateSettings({ accentColor: key })}
                  className="px-3 py-1.5 rounded-xl text-xs font-medium border flex items-center gap-2 cursor-pointer"
                  style={{
                    backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-app)',
                    borderColor: active ? pal.primary : 'var(--border-color)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <span
                    className="w-3.5 h-3.5 rounded-full"
                    style={{ backgroundColor: pal.primary }}
                  />
                  <span>{pal.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Arabic Font Selector */}
        <div className="space-y-2 pt-1">
          <span className="text-xs font-semibold block" style={{ color: 'var(--text-secondary)' }}>
            نوع الخط العربي
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {(Object.keys(FONT_OPTIONS) as FontPreference[]).map((fKey) => {
              const font = FONT_OPTIONS[fKey];
              const active = (settings.fontFamily ?? 'ibm') === fKey;
              return (
                <button
                  key={fKey}
                  type="button"
                  onClick={() => void updateSettings({ fontFamily: fKey })}
                  className="p-2.5 rounded-xl text-right border cursor-pointer transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-app)',
                    borderColor: active ? 'var(--accent)' : 'var(--border-color)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <div className="text-xs font-bold">{font.label}</div>
                  <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                    {font.description}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Time Format (12h / 24h) */}
        <div className="flex items-center justify-between gap-2 pt-2">
          <div>
            <span className="text-xs font-semibold block" style={{ color: 'var(--text-secondary)' }}>
              شكل التوقيت
            </span>
            <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              عرض أوقات الصلوات والعادات بنظام 12 ساعة (ص/م) أو 24 ساعة
            </span>
          </div>
          <div
            className="inline-flex p-1 rounded-xl border shrink-0"
            style={{ backgroundColor: 'var(--bg-app)', borderColor: 'var(--border-color)' }}
          >
            <button
              type="button"
              onClick={() => void updateSettings({ timeFormat: '12h' })}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
              style={{
                backgroundColor: settings.timeFormat === '12h' ? 'var(--accent)' : 'transparent',
                color: settings.timeFormat === '12h' ? 'var(--accent-fg)' : 'var(--text-secondary)',
              }}
            >
              12 ساعة
            </button>
            <button
              type="button"
              onClick={() => void updateSettings({ timeFormat: '24h' })}
              className="px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer"
              style={{
                backgroundColor: (settings.timeFormat ?? '24h') === '24h' ? 'var(--accent)' : 'transparent',
                color: (settings.timeFormat ?? '24h') === '24h' ? 'var(--accent-fg)' : 'var(--text-secondary)',
              }}
            >
              24 ساعة
            </button>
          </div>
        </div>
      </div>

      {/* Experience & Intelligence Mode (4 Modes to prevent overwhelm) */}
      <div className="card-surface p-4 sm:p-5 space-y-3">
        <div>
          <h2 className="text-sm font-bold flex items-center gap-2">
            <Sparkles className="w-4 h-4" style={{ color: 'var(--accent)' }} />
            <span>وضع تجربة التطبيق (مستوى الذكاء والتحليلات)</span>
          </h2>
          <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
            اختر الشكل الأنسب لك حتى لا تشعر بأي زحمة في الواجهة — يمكنك تغييره في أي وقت.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {(
            [
              {
                id: 'classic',
                title: 'الوضع البسيط المعتاد (الافتراضي)',
                desc: 'MY LIFE OS الكلاسيكي لتتبع العادات والصلوات والتقويم والإحصائيات الأساسية بدون المراجعة اليومية أو التحليلات المتقدمة.',
              },
              {
                id: 'patterns',
                title: 'تحليل البيانات الذكي فقط',
                desc: 'يفتح «المراجعة اليومية» ومحرك الأنماط المخفية الـ 8 وارتباط النوم والتقييم بدون أي AI.',
              },
              {
                id: 'ai',
                title: 'المساعد الذكي AI فقط',
                desc: 'يفتح «المراجعة اليومية» والتحليل الأسبوعي العميق بالذكاء الاصطناعي فقط بدون بطاقات الخوارزميات الإحصائية.',
              },
              {
                id: 'full',
                title: 'الوضع الكامل الذكي',
                desc: 'تفعيل «المراجعة اليومية» + محرك الأنماط المخفية الـ 8 + التحليل الأسبوعي بالـ AI معًا.',
              },
            ] as { id: IntelligenceMode; title: string; desc: string }[]
          ).map((modeOpt) => {
            const active = (settings.intelligenceMode ?? 'classic') === modeOpt.id;
            return (
              <button
                key={modeOpt.id}
                type="button"
                aria-pressed={active}
                onClick={() => void updateSettings({ intelligenceMode: modeOpt.id })}
                className="p-3 rounded-xl border text-right cursor-pointer transition-colors space-y-1"
                style={{
                  backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-app)',
                  borderColor: active ? 'var(--accent)' : 'var(--border-color)',
                  color: 'var(--text-primary)',
                }}
              >
                <div className="text-xs font-bold flex items-center justify-between gap-2">
                  <span>{modeOpt.title}</span>
                  {active && (
                    <span
                      className="text-[10px] px-2 py-0.5 rounded-full font-semibold"
                      style={{
                        backgroundColor: 'var(--accent)',
                        color: 'var(--accent-fg)',
                      }}
                    >
                      مفعّل
                    </span>
                  )}
                </div>
                <div className="text-[11px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                  {modeOpt.desc}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Reminders Settings (Real Web Push + Opt-in Daily Summary) */}
      <div className="card-surface p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h2 className="text-sm font-bold flex items-center gap-2">
            <Bell className="w-4 h-4" style={{ color: 'var(--accent)' }} />
            <span>الإشعارات والتذكيرات (اختياري)</span>
          </h2>
          <span
            className="text-[11px] px-2.5 py-0.5 rounded-full font-semibold"
            style={{
              backgroundColor: pushSubscribed ? 'var(--accent-soft)' : 'var(--bg-app)',
              color: pushSubscribed ? 'var(--accent)' : 'var(--text-muted)',
            }}
          >
            {pushSubscribed ? 'مفعّل على هذا الجهاز' : 'متوقف افتراضيًا'}
          </span>
        </div>

        {/* Device Web Push toggle */}
        <div
          className="p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          style={{
            backgroundColor: 'var(--bg-app)',
            borderColor: pushSubscribed ? 'var(--accent)' : 'var(--border-color)',
          }}
        >
          <div className="space-y-0.5">
            <div className="text-xs font-semibold flex items-center gap-1.5">
              {pushSubscribed ? (
                <BellRing className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
              ) : (
                <BellOff className="w-3.5 h-3.5" style={{ color: 'var(--text-muted)' }} />
              )}
              <span>إشعارات الخلفية لهذا الجهاز (Web Push)</span>
            </div>
            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {pushSupport === 'unsupported'
                ? 'المتصفح الحالي لا يدعم إشعارات الخلفية Web Push.'
                : pushSupport === 'missing_vapid'
                  ? 'مفتاح VITE_VAPID_PUBLIC_KEY غير مضاف بعد في إعدادات النشر.'
                  : !cloudAuth.connected
                    ? 'سجّل الدخول بحسابك السحابي بالأسفل لتفعيل اشتراك هذا الجهاز.'
                    : pushSubscribed
                      ? 'يصلك تنبيه بمواعيد الصلوات والمهام المفعّل لها تذكير حتى لو المتصفح مغلق.'
                      : 'مطفأ افتراضيًا — يمكنك تفعيله فقط على الأجهزة التي تريد استقبال الإشعارات عليها.'}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {pushSubscribed && (
              <button
                type="button"
                onClick={() => void handleTestPush()}
                disabled={pushBusy}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold border flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                style={{
                  borderColor: 'var(--border-color)',
                  color: 'var(--text-primary)',
                  backgroundColor: 'var(--bg-surface)',
                }}
              >
                <Send className="w-3.5 h-3.5" />
                <span>إرسال إشعار تجريبي</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleToggleDevicePush()}
              disabled={pushBusy || pushSupport !== 'supported' || !cloudAuth.connected}
              className="px-3.5 py-1.5 rounded-xl text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
              style={{
                backgroundColor: pushSubscribed ? '#dc2626' : 'var(--accent)',
              }}
            >
              {pushSubscribed ? 'إيقاف إشعارات هذا الجهاز' : 'تفعيل إشعارات هذا الجهاز (Web Push)'}
            </button>
          </div>
        </div>

        {/* Prayer-End Rescue Reminder (Opt-in, custom minutes 1..120) */}
        <div
          className="p-3 rounded-xl border space-y-2.5"
          style={{
            backgroundColor: 'var(--bg-app)',
            borderColor: settings.prayerEndReminderEnabled
              ? 'var(--accent)'
              : 'var(--border-color)',
          }}
        >
          <div className="flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-semibold">تنبيه قبل انتهاء وقت الصلاة</div>
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                تنبيه إنقاذ إذا لم تسجّل الصلاة (الفجر قبل الشروق، الضحى قبل الظهر بـ 15د، والعشاء قبل منتصف الليل الشرعي)
              </div>
            </div>
            <input
              type="checkbox"
              aria-label="تفعيل تنبيه قبل انتهاء وقت الصلاة"
              checked={Boolean(settings.prayerEndReminderEnabled)}
              onChange={(e) =>
                void updateSettings({
                  prayerEndReminderEnabled: e.target.checked,
                })
              }
              className="w-4 h-4 accent-[var(--accent)] cursor-pointer shrink-0"
            />
          </div>

          <div className="flex items-center justify-between gap-3 flex-wrap pt-1">
            <label
              htmlFor="prayer-end-minutes"
              className="text-xs font-medium"
              style={{ color: 'var(--text-secondary)' }}
            >
              التذكير قبل انتهاء الوقت بـ (دقيقة)
            </label>
            <div className="flex items-center gap-2">
              <input
                id="prayer-end-minutes"
                aria-label="عدد الدقائق قبل انتهاء وقت الصلاة"
                type="number"
                min={1}
                max={120}
                value={prayerEndMinutesDraft}
                onChange={(e) => {
                  const val = e.target.value;
                  setPrayerEndMinutesDraft(val);
                  if (val.trim() === '') return;
                  const parsed = Number(val);
                  if (Number.isFinite(parsed) && parsed >= 1 && parsed <= 120) {
                    void updateSettings({
                      prayerEndReminderMinutes: Math.round(parsed),
                    });
                  }
                }}
                onBlur={() => {
                  const parsed = Number(prayerEndMinutesDraft);
                  const clamped =
                    Number.isFinite(parsed) && prayerEndMinutesDraft.trim() !== ''
                      ? Math.max(1, Math.min(120, Math.round(parsed)))
                      : (settings.prayerEndReminderMinutes ?? 20);
                  setPrayerEndMinutesDraft(String(clamped));
                  if (clamped !== (settings.prayerEndReminderMinutes ?? 20)) {
                    void updateSettings({ prayerEndReminderMinutes: clamped });
                  }
                }}
                className="w-20 px-2.5 py-1 rounded-lg text-xs font-semibold border outline-none text-center tabular-nums"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-color)',
                  color: 'var(--text-primary)',
                }}
              />
              <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                دقيقة (الافتراضي 20)
              </span>
            </div>
          </div>

          {(() => {
            const mins = settings.prayerEndReminderMinutes ?? 20;
            if (mins % 5 === 0) return null;
            const lower5 = Math.max(5, Math.floor(mins / 5) * 5);
            const upper5 = Math.min(120, Math.ceil(mins / 5) * 5);
            return (
              <div
                className="p-2.5 rounded-lg text-[11px] space-y-2 border"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-color)',
                  color: 'var(--text-secondary)',
                }}
              >
                <div>
                  على نسخة الويب الحالية يتم الفحص كل 5 دقائق، لذا سيصلك التذكير أقرب ما يكون بين{' '}
                  <strong>{lower5}</strong> و<strong>{upper5}</strong> دقيقة قبل انتهاء الوقت. القيمة المحفوظة (
                  <strong>{mins} دقيقة</strong>) ستعمل بدقة تامة في تطبيق الموبايل الكامل (APK).
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => void updateSettings({ prayerEndReminderMinutes: lower5 })}
                    className="px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer"
                    style={{
                      borderColor: 'var(--border-color)',
                      color: 'var(--accent)',
                      backgroundColor: 'var(--accent-soft)',
                    }}
                  >
                    تقريب إلى {lower5} دقيقة
                  </button>
                  {upper5 !== lower5 && (
                    <button
                      type="button"
                      onClick={() => void updateSettings({ prayerEndReminderMinutes: upper5 })}
                      className="px-2.5 py-1 rounded-lg border text-[11px] font-semibold cursor-pointer"
                      style={{
                        borderColor: 'var(--border-color)',
                        color: 'var(--accent)',
                        backgroundColor: 'var(--accent-soft)',
                      }}
                    >
                      تقريب إلى {upper5} دقيقة
                    </button>
                  )}
                </div>
              </div>
            );
          })()}
        </div>

        <div className="flex items-center justify-between gap-3 pt-1">
          <div>
            <div className="text-xs font-semibold">تذكير يومي مجمّع</div>
            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              إرسال ملخص بالمهام المتبقية في الوقت المحدد يوميًا
            </div>
          </div>
          <div className="flex items-center gap-2">
            {settings.timeFormat === '12h' && (
              <span className="text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                {formatTimeForDisplay(settings.dailySummaryReminderTime, '12h')}
              </span>
            )}
            <input
              type="time"
              value={settings.dailySummaryReminderTime}
              onChange={(e) =>
                void updateSettings({ dailySummaryReminderTime: e.target.value })
              }
              className="px-2.5 py-1 rounded-lg text-xs border outline-none"
              style={{
                backgroundColor: 'var(--bg-app)',
                borderColor: 'var(--border-color)',
                color: 'var(--text-primary)',
              }}
            />
            <input
              type="checkbox"
              aria-label="تفعيل التذكير اليومي المجمع"
              checked={settings.dailySummaryReminderEnabled}
              onChange={(e) =>
                void updateSettings({
                  dailySummaryReminderEnabled: e.target.checked,
                })
              }
              className="w-4 h-4 accent-[var(--accent)] cursor-pointer"
            />
          </div>
        </div>

        <div
          className="p-3 rounded-xl text-xs flex items-start gap-2"
          style={{ backgroundColor: 'var(--bg-app)', color: 'var(--text-muted)' }}
        >
          <Info className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            كل الإشعارات اختيارية ومغلقة افتراضيًا. لتلقي تنبيه عند <strong>دخول موعد</strong> عادة أو صلاة، افتح «تخصيص» داخل العادة وفعّل «تذكير بإشعار عند موعد هذه العادة»؛ أما <strong>تنبيه قبل انتهاء وقت الصلاة</strong> بالأعلى فيعمل بشكل مستقل عن تنبيهات دخول الوقت. على الآيفون (iOS) يلزم تثبيت الموقع على الشاشة الرئيسية أولاً.
          </span>
        </div>
      </div>

      {/* Cloud Sync (Supabase Free Tier) */}
      <div className="card-surface p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between flex-wrap gap-2">
          <h2 className="text-sm font-bold flex items-center gap-2">
            <Cloud className="w-4 h-4" style={{ color: 'var(--accent)' }} />
            <span>المزامنة السحابية (الكمبيوتر ↔ الموبايل)</span>
          </h2>
          <span
            className="text-[11px] px-2.5 py-0.5 rounded-full font-semibold"
            style={{
              backgroundColor:
                storageMode === 'supabase' ? 'var(--success-soft)' : 'var(--bg-subtle)',
              color:
                storageMode === 'supabase' ? 'var(--success)' : 'var(--text-secondary)',
            }}
          >
            {storageMode === 'supabase'
              ? `متصل (${cloudAuth.email})`
              : 'وضع التخزين المحلي (IndexedDB)'}
          </span>
        </div>

        {cloudAuth.configured ? (
          cloudAuth.connected ? (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                {!isOnline
                  ? `أنت غير متصل بالإنترنت حاليًا — أي تعديلات تُحفظ محليًا${pendingSyncCount > 0 ? ` (${pendingSyncCount} في الانتظار)` : ''} وستُرفع تلقائيًا عند عودة الإنترنت.`
                  : pendingSyncCount > 0
                    ? `يوجد ${pendingSyncCount} تغييرات بانتظار المزامنة مع السحابة.`
                    : 'بياناتك متزامنة تلقائيًا عبر حسابك السحابي وتعمل حتى بدون إنترنت.'}
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void syncCloudNow()}
                  className="btn-primary px-3 py-2 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  مزامنة الآن
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (
                      window.confirm(
                        'سيتم استبدال البيانات السحابية بنسخة جهازك المحلي الحالية. هل تريد المتابعة؟'
                      )
                    ) {
                      void uploadLocalToCloud();
                    }
                  }}
                  className="px-3 py-2 rounded-xl text-xs font-semibold border cursor-pointer"
                  style={{ borderColor: 'var(--border-color)' }}
                >
                  رفع المحلي للسحابة
                </button>
                <button
                  type="button"
                  onClick={() => void signOutCloud()}
                  className="px-3 py-2 rounded-xl text-xs font-semibold border cursor-pointer"
                  style={{ borderColor: 'var(--border-color)' }}
                >
                  تسجيل الخروج
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="email"
                  value={cloudEmail}
                  onChange={(e) => setCloudEmail(e.target.value)}
                  placeholder="البريد الإلكتروني"
                  className="px-3 py-2 rounded-xl text-xs border outline-none"
                  style={{
                    backgroundColor: 'var(--bg-app)',
                    borderColor: 'var(--border-color)',
                    color: 'var(--text-primary)',
                  }}
                />
                <input
                  type="password"
                  value={cloudPassword}
                  onChange={(e) => setCloudPassword(e.target.value)}
                  placeholder="كلمة المرور"
                  className="px-3 py-2 rounded-xl text-xs border outline-none"
                  style={{
                    backgroundColor: 'var(--bg-app)',
                    borderColor: 'var(--border-color)',
                    color: 'var(--text-primary)',
                  }}
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={cloudBusy}
                  onClick={() => void handleCloudAction('signin')}
                  className="btn-primary px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
                >
                  تسجيل الدخول للمزامنة
                </button>
                <button
                  type="button"
                  disabled={cloudBusy}
                  onClick={() => void handleCloudAction('signup')}
                  className="px-4 py-2 rounded-xl text-xs font-semibold border cursor-pointer"
                  style={{ borderColor: 'var(--border-color)' }}
                >
                  إنشاء حساب جديد
                </button>
              </div>
            </div>
          )
        ) : (
          <div
            className="p-3 rounded-xl text-xs space-y-1.5 leading-relaxed"
            style={{ backgroundColor: 'var(--bg-app)', color: 'var(--text-muted)' }}
          >
            <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
              جاهز للربط المجاني مع Supabase في أي وقت:
            </div>
            <p>
              1. أنشئ مشروعًا مجانيًا على Supabase ونفّذ ملف{' '}
              <code className="px-1 py-0.5 rounded bg-black/5">supabase/schema.sql</code>.
            </p>
            <p>
              2. أضف <code className="px-1 py-0.5 rounded bg-black/5">VITE_SUPABASE_URL</code> و{' '}
              <code className="px-1 py-0.5 rounded bg-black/5">VITE_SUPABASE_ANON_KEY</code> في ملف <code className="px-1 py-0.5 rounded bg-black/5">.env</code> لتفعيل المزامنة بين الكمبيوتر والموبايل فورًا.
            </p>
          </div>
        )}
      </div>

      {/* Backup & Danger Zone */}
      <div className="card-surface p-4 sm:p-5 space-y-3">
        <h2 className="text-sm font-bold">النسخ الاحتياطي والبيانات</h2>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void handleExport()}
            className="px-4 py-2 rounded-xl text-xs font-semibold border flex items-center gap-1.5 cursor-pointer"
            style={{
              borderColor: 'var(--border-color)',
              backgroundColor: 'var(--bg-app)',
              color: 'var(--text-primary)',
            }}
          >
            <Download className="w-4 h-4" />
            <span>تصدير نسخة احتياطية (JSON)</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="px-4 py-2 rounded-xl text-xs font-semibold border flex items-center gap-1.5 cursor-pointer"
            style={{
              borderColor: 'var(--border-color)',
              backgroundColor: 'var(--bg-app)',
              color: 'var(--text-primary)',
            }}
          >
            <Upload className="w-4 h-4" />
            <span>استيراد نسخة احتياطية</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json"
            onChange={(e) => void handleImportFile(e)}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => {
              if (
                window.confirm(
                  'هل أنت متأكد من مسح جميع العادات والسجلات؟ لا يمكن التراجع عن هذا الإجراء.'
                )
              ) {
                void clearAllData();
              }
            }}
            className="px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            style={{
              backgroundColor: 'var(--danger-soft)',
              color: 'var(--danger)',
            }}
          >
            <Trash2 className="w-4 h-4" />
            <span>إعادة ضبط ومسح البيانات</span>
          </button>
        </div>
      </div>
    </div>
  );
};
