import React, { useRef, useState } from 'react';
import {
  Bell,
  Cloud,
  Download,
  Info,
  Moon,
  Palette,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import { ACCENT_PALETTES, FONT_OPTIONS } from '../../core/constants/defaults';
import { PRAYER_CITIES } from '../../core/domain/prayerTimes';
import { useApp } from '../../core/state/AppContext';
import {
  AccentPalette,
  BackupPayload,
  FontPreference,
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
    notify,
  } = useApp();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [cloudEmail, setCloudEmail] = useState('');
  const [cloudPassword, setCloudPassword] = useState('');
  const [cloudBusy, setCloudBusy] = useState(false);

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

        {/* Light / Dark */}
        <div className="flex items-center justify-between pt-2">
          <span className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
            وضع الألوان
          </span>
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
      </div>

      {/* Reminders Settings (Honest technical notice) */}
      <div className="card-surface p-4 sm:p-5 space-y-3">
        <h2 className="text-sm font-bold flex items-center gap-2">
          <Bell className="w-4 h-4" style={{ color: 'var(--accent)' }} />
          <span>تفضيلات التذكيرات (بنية جاهزة للتوسع)</span>
        </h2>

        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-xs font-semibold">تذكير يومي مجمّع</div>
            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              حفظ وقت التذكير اليومي المفضل في ملف إعداداتك
            </div>
          </div>
          <div className="flex items-center gap-2">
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
            ملاحظة تقنية: التطبيق حاليًا يحفظ تفضيلات التذكير وأوقاتها فقط دون إرسال إشعارات خارج المتصفح. لتفعيل إشعارات حقيقية في الخلفية مستقبلاً يلزم إضافة Service Worker + Web Push VAPID وربط صلاحية Notification API في المتصفح.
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
