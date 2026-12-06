import { HabitCategory, HabitType, PrayerKey } from '../types/domain';
import {
  detectPrayerKey,
  getCairoPrayerTimes,
  getDuhaWindow,
  isDuhaHabit,
} from './prayerTimes';

export interface SmartHabitInference {
  category: HabitCategory;
  type: HabitType;
  targetValue: number;
  targetUnit: string;
  icon: string;
  color: string;
  prayerKey?: PrayerKey;
  autoPrayerTime: boolean;
  timeOfDay?: string;
  endTimeOfDay?: string;
  confidence: 'high' | 'default';
}

const ARABIC_WORD_NUMBERS: Record<string, number> = {
  صفحة: 1,
  صفحتين: 2,
  صفحتان: 2,
  كوب: 1,
  كوبين: 2,
  كوبان: 2,
  ساعة: 60,
  ساعتين: 120,
  ساعتان: 120,
  ربع: 15,
  نص: 30,
  نصف: 30,
  مرة: 1,
  مرتين: 2,
};

function normalizeDigits(text: string): string {
  const arabicIndic = '٠١٢٣٤٥٦٧٨٩';
  return text.replace(/[٠-٩]/g, (d) => String(arabicIndic.indexOf(d)));
}

function extractNumber(text: string): number | null {
  const normalized = normalizeDigits(text);
  const match = normalized.match(/\b(\d+)\b/);
  if (match) {
    const val = Number(match[1]);
    if (Number.isFinite(val) && val > 0) return val;
  }
  for (const [word, num] of Object.entries(ARABIC_WORD_NUMBERS)) {
    if (text.includes(word)) return num;
  }
  return null;
}

/**
 * Automatically infers category, measurement type, target, unit, icon, color,
 * and Cairo prayer linkage from a habit/task title in Arabic or English.
 */
export function inferHabitFromTitle(
  rawTitle: string,
  dateKey?: string
): SmartHabitInference {
  const title = rawTitle.trim();
  const lower = title.toLowerCase();

  // 1. Check 5 daily prayers first
  const prayerKey = detectPrayerKey({ title });
  if (prayerKey) {
    const prayerIcons: Record<PrayerKey, string> = {
      fajr: 'Sunrise',
      dhuhr: 'Sun',
      asr: 'CloudSun',
      maghrib: 'Sunset',
      isha: 'Moon',
    };
    return {
      category: 'worship',
      type: 'boolean',
      targetValue: 1,
      targetUnit: 'مرة',
      icon: prayerIcons[prayerKey],
      color: '#0f766e',
      prayerKey,
      autoPrayerTime: true,
      timeOfDay: getCairoPrayerTimes(dateKey)[prayerKey],
      confidence: 'high',
    };
  }

  // 1b. Check Duha prayer (time-windowed worship)
  if (isDuhaHabit({ title })) {
    const duha = getDuhaWindow(dateKey);
    return {
      category: 'worship',
      type: 'boolean',
      targetValue: 1,
      targetUnit: 'مرة',
      icon: 'Sun',
      color: '#0f766e',
      autoPrayerTime: true,
      timeOfDay: duha.start,
      endTimeOfDay: duha.end,
      confidence: 'high',
    };
  }

  // 2. Category + Icon + Color rules
  let category: HabitCategory = 'productivity';
  let icon = 'CheckCircle2';
  let color = '#0f766e';
  let confidence: 'high' | 'default' = 'default';

  const matchesAny = (keywords: string[]) =>
    keywords.some((kw) => lower.includes(kw));

  if (
    matchesAny([
      'صلاة',
      'صلاه',
      'قرآن',
      'قران',
      'أذكار',
      'اذكار',
      'تسبيح',
      'ذكر',
      'وتر',
      'ضحى',
      'صدقة',
      'صيام',
      'دعاء',
      'مسجد',
      'تلاوة',
      'حفظ',
    ])
  ) {
    category = 'worship';
    icon = 'Moon';
    color = '#0f766e';
    confidence = 'high';
  } else if (
    matchesAny([
      'ماء',
      'مياه',
      'شرب',
      'دواء',
      'فيتامين',
      'صحة',
      'اكل',
      'أكل',
      'فطار',
      'سعرات',
      'وزن',
    ])
  ) {
    category = 'health';
    icon = lower.includes('ماء') || lower.includes('مياه') ? 'Droplets' : 'HeartPulse';
    color = lower.includes('ماء') || lower.includes('مياه') ? '#0ea5e9' : '#10b981';
    confidence = 'high';
  } else if (
    matchesAny([
      'رياضة',
      'رياضه',
      'جيم',
      'تمرين',
      'مشي',
      'جري',
      'سباحة',
      'ضغط',
      'كارديو',
      'gym',
      'workout',
      'walk',
      'run',
    ])
  ) {
    category = 'fitness';
    icon = lower.includes('مشي') || lower.includes('walk') ? 'Footprints' : 'Dumbbell';
    color = '#f97316';
    confidence = 'high';
  } else if (
    matchesAny([
      'قراءة',
      'قراءه',
      'اقرأ',
      'كتاب',
      'صفحة',
      'صفحت',
      'رواية',
      'مقال',
      'read',
      'book',
    ])
  ) {
    category = 'reading';
    icon = 'BookOpen';
    color = '#8b5cf6';
    confidence = 'high';
  } else if (
    matchesAny([
      'مذاكرة',
      'مذاكره',
      'دراسة',
      'دراسه',
      'تعلم',
      'تعلّم',
      'كورس',
      'برمجة',
      'إنجليزي',
      'انجليزي',
      'محاضرة',
      'مراجعة',
      'واجب',
      'study',
      'learn',
      'code',
    ])
  ) {
    category = 'learning';
    icon = 'GraduationCap';
    color = '#4f46e5';
    confidence = 'high';
  } else if (matchesAny(['نوم', 'استيقاظ', 'صحو', 'قيلولة', 'sleep'])) {
    category = 'sleep';
    icon = 'BedDouble';
    color = '#3b82f6';
    confidence = 'high';
  } else if (
    matchesAny([
      'أهل',
      'اهل',
      'عائلة',
      'عائله',
      'أمي',
      'امي',
      'أبي',
      'ابي',
      'والد',
      'صديق',
      'زيارة',
      'اتصال',
      'صلة',
      'family',
    ])
  ) {
    category = 'relationships';
    icon = 'Users';
    color = '#eab308';
    confidence = 'high';
  } else if (
    matchesAny([
      'عناية',
      'عنايه',
      'بشرة',
      'أسنان',
      'اسنان',
      'استحمام',
      'تأمل',
      'تنفس',
      'نظافة',
    ])
  ) {
    category = 'self_care';
    icon = 'Sparkles';
    color = '#ec4899';
    confidence = 'high';
  } else if (
    matchesAny([
      'هاتف',
      'موبايل',
      'تليفون',
      'سوشيال',
      'تدخين',
      'سجاير',
      'قهوة',
      'تصفح',
      'phone',
    ])
  ) {
    category = 'productivity';
    icon = 'Smartphone';
    color = '#e11d48';
    confidence = 'high';
  } else if (
    matchesAny([
      'تخطيط',
      'عمل',
      'شغل',
      'مهمة',
      'مشروع',
      'تركيز',
      'بريد',
      'ترتيب',
      'work',
      'plan',
    ])
  ) {
    category = 'productivity';
    icon = 'ListChecks';
    color = '#0ea5e9';
    confidence = 'high';
  }

  // 3. Measurement Type + Target + Unit inference
  let type: HabitType = 'boolean';
  let targetValue = 1;
  let targetUnit = 'مرة';

  const isNegative = matchesAny([
    'تقليل',
    'عدم',
    'بدون',
    'ترك',
    'إيقاف',
    'ايقاف',
    'منع',
    'تجنب',
    'stop',
    'quit',
    'reduce',
  ]);

  const extractedNum = extractNumber(title);
  const hasDurationUnit = matchesAny([
    'دقيقة',
    'دقايق',
    'دقائق',
    'ساعة',
    'ساعات',
    'ساعتين',
    'min',
    'minute',
    'hour',
  ]);
  const hasNumericUnit = matchesAny([
    'صفحة',
    'صفحات',
    'صفحتين',
    'كوب',
    'أكواب',
    'اكواب',
    'لتر',
    'مرة',
    'مرات',
    'مرتين',
    'آية',
    'ايه',
    'آيات',
    'جزء',
    'ركعة',
    'ركعات',
    'خطوة',
    'كيلو',
    'page',
    'cup',
  ]);

  if (isNegative) {
    type = 'negative';
    targetValue = extractedNum ?? 0;
    targetUnit = 'مرة';
  } else if (hasDurationUnit) {
    type = 'duration';
    if (lower.includes('ساعة') && !lower.includes('نصف') && !lower.includes('نص')) {
      targetValue = extractedNum && extractedNum < 10 ? extractedNum * 60 : 60;
    } else if (lower.includes('نصف ساعة') || lower.includes('نص ساعة')) {
      targetValue = 30;
    } else if (lower.includes('ربع ساعة')) {
      targetValue = 15;
    } else {
      targetValue = extractedNum ?? 15;
    }
    targetUnit = 'دقيقة';
  } else if (hasNumericUnit || (extractedNum !== null && extractedNum > 1)) {
    type = 'numeric';
    targetValue = extractedNum ?? 2;
    if (matchesAny(['صفحة', 'صفحات', 'صفحتين', 'page'])) targetUnit = 'صفحة';
    else if (matchesAny(['كوب', 'أكواب', 'اكواب', 'cup'])) targetUnit = 'كوب';
    else if (lower.includes('لتر')) targetUnit = 'لتر';
    else if (matchesAny(['آية', 'ايه', 'آيات'])) targetUnit = 'آية';
    else if (matchesAny(['ركعة', 'ركعات'])) targetUnit = 'ركعة';
    else if (lower.includes('كيلو')) targetUnit = 'كيلو';
    else targetUnit = 'مرة';
  }

  return {
    category,
    type,
    targetValue,
    targetUnit,
    icon,
    color,
    autoPrayerTime: false,
    confidence,
  };
}
