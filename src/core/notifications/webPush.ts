import { SupabaseClient } from '@supabase/supabase-js';

export type WebPushSupportState =
  | 'supported'
  | 'unsupported'
  | 'missing_vapid';

export function getVapidPublicKey(): string | undefined {
  const key = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined;
  return key?.trim() || undefined;
}

export function getWebPushSupport(): WebPushSupportState {
  if (
    typeof window === 'undefined' ||
    !('serviceWorker' in navigator) ||
    !('PushManager' in window) ||
    !('Notification' in window)
  ) {
    return 'unsupported';
  }
  if (!getVapidPublicKey()) {
    return 'missing_vapid';
  }
  return 'supported';
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

async function hashEndpoint(endpoint: string): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const data = new TextEncoder().encode(endpoint);
    const digest = await crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest))
      .slice(0, 12)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return String(endpoint.length) + '_' + endpoint.slice(-12).replace(/[^a-zA-Z0-9]/g, '');
}

export async function getCurrentPushSubscription(): Promise<PushSubscription | null> {
  if (getWebPushSupport() !== 'supported') return null;
  const reg = await navigator.serviceWorker.getRegistration();
  if (!reg) return null;
  return reg.pushManager.getSubscription();
}

export async function subscribeDeviceToWebPush(
  client: SupabaseClient,
  timeZone: string = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Africa/Cairo'
): Promise<PushSubscription> {
  const support = getWebPushSupport();
  if (support === 'unsupported') {
    throw new Error('المتصفح الحالي لا يدعم إشعارات الخلفية Web Push');
  }
  if (support === 'missing_vapid') {
    throw new Error('مفتاح VITE_VAPID_PUBLIC_KEY غير مضاف في الإعدادات');
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    throw new Error('تم رفض صلاحية الإشعارات من المتصفح');
  }

  const registration = await navigator.serviceWorker.ready;
  let subscription = await registration.pushManager.getSubscription();
  if (!subscription) {
    const publicKey = getVapidPublicKey()!;
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey),
    });
  }

  const { data: userData, error: userErr } = await client.auth.getUser();
  if (userErr || !userData.user) {
    throw new Error('يجب تسجيل الدخول بحسابك السحابي أولاً لتفعيل إشعارات الخلفية');
  }

  const json = subscription.toJSON();
  const id = `${userData.user.id}_${await hashEndpoint(subscription.endpoint)}`;

  const { error } = await client.from('push_subscriptions').upsert({
    id,
    user_id: userData.user.id,
    endpoint: subscription.endpoint,
    subscription: json,
    timezone: timeZone,
    updated_at: new Date().toISOString(),
  });

  if (error) {
    throw new Error(error.message || 'تعذر حفظ اشتراك الإشعارات في قاعدة البيانات');
  }

  return subscription;
}

export async function unsubscribeDeviceFromWebPush(
  client: SupabaseClient
): Promise<void> {
  const sub = await getCurrentPushSubscription();
  if (!sub) return;

  const endpoint = sub.endpoint;
  await sub.unsubscribe();

  const { data: userData } = await client.auth.getUser();
  if (userData.user) {
    const id = `${userData.user.id}_${await hashEndpoint(endpoint)}`;
    await client
      .from('push_subscriptions')
      .delete()
      .eq('user_id', userData.user.id)
      .eq('id', id);
  }
}

export async function triggerTestWebPush(
  client: SupabaseClient
): Promise<{ sent: number; mode: 'edge' | 'local' }> {
  const { data, error } = await client.functions.invoke('send-reminders', {
    body: { test: true },
  });

  if (!error && data && typeof data.sent === 'number' && data.sent > 0) {
    return { sent: data.sent, mode: 'edge' };
  }

  // Fallback local Service Worker notification if Edge Function isn't deployed yet
  if (
    typeof window !== 'undefined' &&
    'Notification' in window &&
    Notification.permission === 'granted' &&
    'serviceWorker' in navigator
  ) {
    const reg = await navigator.serviceWorker.ready;
    await reg.showNotification('MY LIFE OS — إشعار تجريبي', {
      body: error
        ? 'الإشعار المحلي يعمل! (لتشغيل الخلفية والموقع مغلق، تأكد من نشر Edge Function).'
        : 'الإشعارات تعمل بنجاح على هذا الجهاز.',
      icon: '/icon-192.png',
      dir: 'rtl',
      lang: 'ar',
    });
    return { sent: 1, mode: 'local' };
  }

  throw new Error(
    error?.message || 'تعذر إرسال الإشعار التجريبي. تأكد من تفعيل الإشعارات ونشر الدالة.'
  );
}
