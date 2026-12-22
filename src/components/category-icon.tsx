import {
  Brain,
  Briefcase,
  CalendarDays,
  Camera,
  Car,
  Dumbbell,
  Flower2,
  Scissors,
  Smile,
  Sparkles,
  Stethoscope,
  type LucideIcon,
} from "lucide-react";

export const CATEGORY_ICONS: Record<string, LucideIcon> = {
  scissors: Scissors,
  sparkles: Sparkles,
  stethoscope: Stethoscope,
  smile: Smile,
  brain: Brain,
  "flower-2": Flower2,
  dumbbell: Dumbbell,
  car: Car,
  camera: Camera,
  briefcase: Briefcase,
  calendar: CalendarDays,
};

export const CATEGORY_ICON_NAMES = Object.keys(CATEGORY_ICONS);

export function CategoryIcon({ name, className }: { name?: string | null; className?: string }) {
  const Icon = CATEGORY_ICONS[name ?? "calendar"] ?? CalendarDays;
  return <Icon className={className} strokeWidth={1.75} aria-hidden />;
}
