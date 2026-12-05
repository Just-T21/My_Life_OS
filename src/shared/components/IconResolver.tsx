import React from 'react';
import {
  Activity,
  Award,
  BedDouble,
  BookOpen,
  Briefcase,
  CheckCircle2,
  CircleDot,
  CloudSun,
  Coffee,
  Crown,
  Droplets,
  Dumbbell,
  Flame,
  Footprints,
  GraduationCap,
  Heart,
  HeartPulse,
  Layers,
  ListChecks,
  Moon,
  PenTool,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Sun,
  Sunrise,
  Sunset,
  Target,
  Timer,
  Trophy,
  Users,
  Zap,
} from 'lucide-react';

export const ICON_MAP = {
  CheckCircle2,
  Sunrise,
  Sun,
  CloudSun,
  Sunset,
  Moon,
  Droplets,
  BookOpen,
  GraduationCap,
  Dumbbell,
  Footprints,
  HeartPulse,
  Heart,
  Smartphone,
  Target,
  ListChecks,
  Sparkles,
  BedDouble,
  Users,
  Coffee,
  Timer,
  Briefcase,
  PenTool,
  Activity,
  Flame,
  Award,
  Crown,
  Zap,
  ShieldCheck,
  Trophy,
  Layers,
  CircleDot,
} as const;

export type IconName = keyof typeof ICON_MAP;

export const HABIT_ICON_OPTIONS: { name: IconName; label: string }[] = [
  { name: 'CheckCircle2', label: 'صح' },
  { name: 'Sunrise', label: 'فجر' },
  { name: 'Sun', label: 'شمس' },
  { name: 'CloudSun', label: 'عصر' },
  { name: 'Sunset', label: 'مغرب' },
  { name: 'Moon', label: 'مساء' },
  { name: 'BookOpen', label: 'قراءة' },
  { name: 'GraduationCap', label: 'مذاكرة' },
  { name: 'Droplets', label: 'ماء' },
  { name: 'Dumbbell', label: 'رياضة' },
  { name: 'Footprints', label: 'مشي' },
  { name: 'HeartPulse', label: 'صحة' },
  { name: 'Smartphone', label: 'هاتف' },
  { name: 'Target', label: 'هدف' },
  { name: 'ListChecks', label: 'مهام' },
  { name: 'Sparkles', label: 'عناية' },
  { name: 'BedDouble', label: 'نوم' },
  { name: 'Users', label: 'علاقات' },
  { name: 'Timer', label: 'وقت' },
  { name: 'Coffee', label: 'استراحة' },
];

export const HABIT_COLOR_OPTIONS = [
  '#0f766e',
  '#0ea5e9',
  '#4f46e5',
  '#8b5cf6',
  '#10b981',
  '#f97316',
  '#e11d48',
  '#eab308',
  '#64748b',
];

export const HabitIcon: React.FC<{
  name: string;
  className?: string;
  style?: React.CSSProperties;
}> = ({ name, className = 'w-5 h-5', style }) => {
  const Component = ICON_MAP[name as IconName] ?? CircleDot;
  return <Component className={className} style={style} />;
};
