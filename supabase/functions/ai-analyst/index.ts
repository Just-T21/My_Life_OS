import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const AI_COOLDOWN_HABIT_ID = '__ai_analyst_cooldown__';
const COOLDOWN_DAYS = 7;

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function isUserAdmin(email?: string | null, userId?: string): boolean {
  const adminEmailsRaw = Deno.env.get('ADMIN_EMAILS') ?? '';
  const adminIdsRaw = Deno.env.get('ADMIN_USER_IDS') ?? '';
  const allowedEmails = adminEmailsRaw
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  const allowedIds = adminIdsRaw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  if (email && allowedEmails.includes(email.toLowerCase())) return true;
  if (userId && allowedIds.includes(userId)) return true;
  return false;
}

async function callAiProvider(prompt: string): Promise<{ text: string; provider: string }> {
  const geminiKey = Deno.env.get('GEMINI_API_KEY')?.trim();
  const groqKey = Deno.env.get('GROQ_API_KEY')?.trim();

  if (geminiKey) {
    const model = Deno.env.get('GEMINI_MODEL') || 'gemini-2.5-flash';
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(geminiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.4, maxOutputTokens: 900 },
        }),
      }
    );
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data?.error?.message || `Gemini HTTP ${res.status}`);
    }
    const text =
      data?.candidates?.[0]?.content?.parts
        ?.map((p: { text?: string }) => p.text ?? '')
        .join('')
        .trim() || '';
    if (!text) throw new Error('Empty response from Gemini');
    return { text, provider: `Gemini (${model})` };
  }

  if (groqKey) {
    const model = Deno.env.get('GROQ_MODEL') || 'qwen/qwen3-32b';
    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${groqKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.4,
        max_tokens: 900,
        messages: [
          {
            role: 'system',
            content:
              'أنت محلل سلوكي وعلمي دقيق باللغة العربية المصرية الهادئة. اعتمد فقط على الأرقام والملاحظات المعطاة ولا تخترع أي إحصائيات جديدة.',
          },
          { role: 'user', content: prompt },
        ],
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data?.error?.message || `Groq HTTP ${res.status}`);
    }
    const text = String(data?.choices?.[0]?.message?.content ?? '').trim();
    if (!text) throw new Error('Empty response from Groq');
    return { text, provider: `Groq (${model})` };
  }

  throw new Error('No AI provider secret configured (GEMINI_API_KEY or GROQ_API_KEY)');
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL');
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    const anonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? serviceRoleKey;

    if (!supabaseUrl || !serviceRoleKey) {
      return jsonResponse({ error: 'Missing Supabase server configuration' }, 500);
    }

    const authHeader = req.headers.get('Authorization') ?? '';
    const token = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (!token) {
      return jsonResponse({ error: 'Unauthorized' }, 401);
    }

    const authClient = createClient(supabaseUrl, anonKey || serviceRoleKey);
    const { data: userData, error: userErr } = await authClient.auth.getUser(token);
    if (userErr || !userData.user) {
      return jsonResponse({ error: 'Invalid session' }, 401);
    }

    const user = userData.user;
    const isAdmin = isUserAdmin(user.email, user.id);
    const configured = Boolean(
      Deno.env.get('GEMINI_API_KEY')?.trim() || Deno.env.get('GROQ_API_KEY')?.trim()
    );

    const admin = createClient(supabaseUrl, serviceRoleKey);
    const cooldownId = `${AI_COOLDOWN_HABIT_ID}_${user.id}`;
    const { data: cooldownRow } = await admin
      .from('habit_logs')
      .select('updated_at')
      .eq('user_id', user.id)
      .eq('id', cooldownId)
      .maybeSingle();

    let cooldownDaysLeft = 0;
    if (!isAdmin && cooldownRow?.updated_at) {
      const elapsedMs = Date.now() - Date.parse(cooldownRow.updated_at);
      const remainingMs = COOLDOWN_DAYS * 86_400_000 - elapsedMs;
      if (remainingMs > 0) {
        cooldownDaysLeft = Math.ceil(remainingMs / 86_400_000);
      }
    }

    const body = (await req.json().catch(() => ({}))) as {
      action?: 'status' | 'analyze';
      activeDaysCount?: number;
      insights?: Array<{ title: string; summary: string; sampleSize: number }>;
      recentReviews?: Array<{
        date: string;
        sleepHours?: number;
        mood?: string;
        selfRating?: number;
        note?: string;
      }>;
    };

    if (body.action === 'status' || !body.action) {
      return jsonResponse({
        configured,
        isAdmin,
        cooldownDaysLeft,
      });
    }

    if (!configured) {
      return jsonResponse({ error: 'لم يتم تفعيل مفتاح AI على الخادم بعد' }, 400);
    }

    if (!isAdmin && cooldownDaysLeft > 0) {
      return jsonResponse(
        { error: `التحليل العميق متاح مرة أسبوعيًا (متبقي ${cooldownDaysLeft} أيام)` },
        429
      );
    }

    if ((body.activeDaysCount ?? 0) < 14) {
      return jsonResponse(
        { error: 'يلزم 14 يومًا فعّالاً على الأقل لتشغيل التحليل العميق' },
        400
      );
    }

    const prompt = [
      'لديك خلاصة أنماط إحصائية حقيقية ومحققة من تطبيق متابعة العادات والصلوات والنوم لمستخدم واحد، بالإضافة إلى ملاحظاته المسجلة خلال آخر أسبوعين.',
      'المطلوب منك بالعربية الواضحة والهادئة:',
      '1) ربط الأرقام المكتشفة بالملاحظات النصية لاستنتاج السبب الخفي وراء تكرار هذه الأنماط (لا تخترع أي أرقام غير المذكورة).',
      '2) لو لاحظت قسوة في تقييمه لنفسه مقارنة بالأرقام، نبّهه بدليل ملموس.',
      '3) اقترح تعديلين عمليين محددين وقابلين للتنفيذ خلال الأسبوع القادم فقط.',
      '',
      `عدد الأيام الفعالة: ${body.activeDaysCount}`,
      `الأنماط الإحصائية:\n${JSON.stringify(body.insights ?? [], null, 2)}`,
      `مراجعات الأيام الأخيرة:\n${JSON.stringify(body.recentReviews ?? [], null, 2)}`,
    ].join('\n');

    const aiRes = await callAiProvider(prompt);

    if (!isAdmin) {
      const nowIso = new Date().toISOString();
      await admin.from('habit_logs').upsert({
        id: cooldownId,
        user_id: user.id,
        habit_id: AI_COOLDOWN_HABIT_ID,
        log_date: nowIso.slice(0, 10),
        payload: {
          id: cooldownId,
          habitId: AI_COOLDOWN_HABIT_ID,
          date: nowIso.slice(0, 10),
          status: 'unlogged',
          value: 0,
          targetSnapshot: 0,
          updatedAt: nowIso,
        },
        updated_at: nowIso,
      });
    }

    return jsonResponse({
      analysis: aiRes.text,
      provider: aiRes.provider,
      isAdmin,
    });
  } catch (err) {
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Unexpected server error' },
      500
    );
  }
});
