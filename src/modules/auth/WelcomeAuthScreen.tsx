import React, { useState } from 'react';
import { Cloud, HardDrive, LogIn, Sparkles, UserPlus } from 'lucide-react';
import { useApp } from '../../core/state/AppContext';

export const WelcomeAuthScreen: React.FC = () => {
  const { signInCloud, signUpCloud, enterGuestMode, habits } = useApp();

  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    if (!email.trim() || password.length < 6) {
      setErrorMsg('يرجى إدخال بريد إلكتروني صحيح وكلمة مرور من 6 أحرف على الأقل.');
      return;
    }

    setBusy(true);
    try {
      if (mode === 'signin') {
        await signInCloud(email.trim(), password);
      } else {
        await signUpCloud(email.trim(), password);
        setInfoMsg(
          'إذا لم يتم دخولك تلقائيًا، تحقق من بريدك الإلكتروني لتأكيد الحساب ثم اضغط تسجيل الدخول.'
        );
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر إتمام العملية، تأكد من البيانات.'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md space-y-5">
        {/* Brand Header */}
        <div className="text-center space-y-2">
          <div
            className="w-14 h-14 rounded-2xl mx-auto flex items-center justify-center font-bold text-xl shadow-sm"
            style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-fg)' }}
          >
            OS
          </div>
          <h1 className="text-2xl font-bold" style={{ color: 'var(--text-primary)' }}>
            MY LIFE OS
          </h1>
          <p className="text-sm" style={{ color: 'var(--text-muted)' }}>
            نظامك الهادئ لإدارة العادات اليومية والإنتاجية
          </p>
        </div>

        {/* Auth Card */}
        <div className="card-surface p-5 sm:p-6 space-y-4">
          <div
            className="grid grid-cols-2 gap-1.5 p-1 rounded-xl"
            style={{ backgroundColor: 'var(--bg-subtle)' }}
          >
            <button
              type="button"
              onClick={() => {
                setMode('signin');
                setErrorMsg(null);
                setInfoMsg(null);
              }}
              className="py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              style={{
                backgroundColor: mode === 'signin' ? 'var(--bg-surface)' : 'transparent',
                color: mode === 'signin' ? 'var(--text-primary)' : 'var(--text-muted)',
                boxShadow: mode === 'signin' ? 'var(--shadow-card)' : 'none',
              }}
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>تسجيل الدخول</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setErrorMsg(null);
                setInfoMsg(null);
              }}
              className="py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              style={{
                backgroundColor: mode === 'signup' ? 'var(--bg-surface)' : 'transparent',
                color: mode === 'signup' ? 'var(--text-primary)' : 'var(--text-muted)',
                boxShadow: mode === 'signup' ? 'var(--shadow-card)' : 'none',
              }}
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>حساب جديد</span>
            </button>
          </div>

          <div
            className="p-3 rounded-xl flex items-start gap-2.5 text-xs"
            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--text-secondary)' }}
          >
            <Cloud className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--accent)' }} />
            <span>
              سجّل بحسابك لربط الكمبيوتر والموبايل معًا ومزامنة عاداتك تلقائيًا في أي وقت.
              {habits.length > 0 && ' (ستُرفع بياناتك المحلية الحالية تلقائيًا عند الدخول).'}
            </span>
          </div>

          {errorMsg && (
            <div
              className="p-3 rounded-xl text-xs font-medium"
              style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}
            >
              {errorMsg}
            </div>
          )}

          {infoMsg && (
            <div
              className="p-3 rounded-xl text-xs font-medium"
              style={{ backgroundColor: 'var(--success-soft)', color: 'var(--success)' }}
            >
              {infoMsg}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3">
            <div>
              <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                البريد الإلكتروني
              </label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                required
                className="w-full px-3.5 py-2.5 rounded-xl text-sm border outline-none"
                style={{
                  backgroundColor: 'var(--bg-app)',
                  borderColor: 'var(--border-color)',
                  color: 'var(--text-primary)',
                }}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                كلمة المرور
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                required
                minLength={6}
                className="w-full px-3.5 py-2.5 rounded-xl text-sm border outline-none"
                style={{
                  backgroundColor: 'var(--bg-app)',
                  borderColor: 'var(--border-color)',
                  color: 'var(--text-primary)',
                }}
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="btn-primary w-full py-2.5 rounded-xl text-sm font-semibold cursor-pointer"
            >
              {busy
                ? 'جاري المتابعة...'
                : mode === 'signin'
                  ? 'دخول ومزامنة'
                  : 'إنشاء حساب وبدء المزامنة'}
            </button>
          </form>

          <div className="relative py-1">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t" style={{ borderColor: 'var(--border-color)' }} />
            </div>
            <div className="relative flex justify-center text-[11px]">
              <span
                className="px-2.5"
                style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--text-muted)' }}
              >
                أو
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={enterGuestMode}
            className="w-full py-2.5 px-4 rounded-xl text-xs font-semibold border flex items-center justify-center gap-2 hover:opacity-85 transition-opacity cursor-pointer"
            style={{
              borderColor: 'var(--border-color)',
              backgroundColor: 'var(--bg-app)',
              color: 'var(--text-secondary)',
            }}
          >
            <HardDrive className="w-4 h-4" />
            <span>الدخول كضيف (حفظ محلي على هذا الجهاز فقط)</span>
          </button>
        </div>

        <p className="text-center text-[11px] flex items-center justify-center gap-1" style={{ color: 'var(--text-muted)' }}>
          <Sparkles className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
          <span>يمكنك دائمًا تسجيل الدخول لاحقًا من صفحة الإعدادات.</span>
        </p>
      </div>
    </div>
  );
};
