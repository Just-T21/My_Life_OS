import { z } from 'zod';

export const habitCategorySchema = z.enum([
  'worship',
  'health',
  'fitness',
  'learning',
  'reading',
  'productivity',
  'self_care',
  'sleep',
  'relationships',
  'other',
]);

export const habitTypeSchema = z.enum(['boolean', 'numeric', 'duration', 'negative']);
export const habitKindSchema = z.enum(['habit', 'one_time']);
export const scheduleTypeSchema = z.enum([
  'daily',
  'specific_days',
  'weekly_count',
  'one_time',
  'custom',
]);

const dateRegex = /^\d{4}-\d{2}-\d{2}$/;
const timeRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

export const habitFormSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, 'يرجى إدخال اسم العادة أو المهمة')
      .max(80, 'الاسم طويل جدًا (الحد الأقصى 80 حرفًا)'),
    description: z.string().trim().max(240, 'الوصف طويل جدًا').default(''),
    kind: habitKindSchema.default('habit'),
    type: habitTypeSchema.default('boolean'),
    category: habitCategorySchema.default('productivity'),
    icon: z.string().trim().min(1).default('CheckCircle2'),
    color: z.string().trim().min(1).default('#0f766e'),
    targetValue: z.number().finite().min(0, 'القيمة يجب أن تكون 0 أو أكثر'),
    targetUnit: z.string().trim().max(24).default('مرة'),
    scheduleType: scheduleTypeSchema.default('daily'),
    scheduleDays: z.array(z.number().int().min(0).max(6)).default([]),
    weeklyTarget: z.number().int().min(1).max(7).default(3),
    customIntervalDays: z.number().int().min(1).max(90).default(2),
    dueDate: z.string().regex(dateRegex, 'تاريخ غير صالح').optional(),
    startDate: z.string().regex(dateRegex, 'تاريخ البداية غير صالح'),
    timeOfDay: z
      .string()
      .optional()
      .refine((v) => !v || timeRegex.test(v), 'صيغة الوقت غير صالحة (HH:mm)'),
    endTimeOfDay: z
      .string()
      .optional()
      .refine((v) => !v || timeRegex.test(v), 'صيغة وقت الانتهاء غير صالحة (HH:mm)'),
    prayerKey: z.enum(['fajr', 'dhuhr', 'asr', 'maghrib', 'isha']).optional(),
    autoPrayerTime: z.boolean().optional(),
    reminderEnabled: z.boolean().default(false),
    status: z.enum(['active', 'paused']).default('active'),
  })
  .superRefine((data, ctx) => {
    if (data.type !== 'negative' && data.type !== 'boolean' && data.targetValue < 1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['targetValue'],
        message: 'الهدف يجب أن يكون 1 على الأقل',
      });
    }
    if (data.kind === 'habit' && data.scheduleType === 'specific_days' && data.scheduleDays.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['scheduleDays'],
        message: 'اختر يومًا واحدًا على الأقل في الأسبوع',
      });
    }
  });

export type HabitFormInput = z.infer<typeof habitFormSchema>;

export const libraryItemFormSchema = z.object({
  title: z.string().trim().min(1, 'يرجى إدخال الاسم').max(80),
  description: z.string().trim().max(240).default(''),
  kind: habitKindSchema.default('habit'),
  type: habitTypeSchema.default('boolean'),
  category: habitCategorySchema.default('health'),
  icon: z.string().trim().min(1).default('Sparkles'),
  color: z.string().trim().min(1).default('#0f766e'),
  defaultTargetValue: z.number().finite().min(0).default(1),
  defaultTargetUnit: z.string().trim().max(24).default('مرة'),
  defaultScheduleType: scheduleTypeSchema.default('daily'),
  defaultScheduleDays: z.array(z.number().int().min(0).max(6)).default([]),
  defaultWeeklyTarget: z.number().int().min(1).max(7).default(3),
  defaultCustomIntervalDays: z.number().int().min(1).max(90).default(2),
  defaultTimeOfDay: z
    .string()
    .optional()
    .refine((v) => !v || timeRegex.test(v), 'صيغة الوقت غير صالحة'),
});

export type LibraryItemFormInput = z.infer<typeof libraryItemFormSchema>;
