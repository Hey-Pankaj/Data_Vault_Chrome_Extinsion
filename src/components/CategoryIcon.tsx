import {
  BookOpen,
  Briefcase,
  Code2,
  CreditCard,
  FolderKanban,
  Globe,
  GraduationCap,
  Heart,
  Home,
  KeyRound,
  Layers,
  MapPin,
  Phone,
  Shield,
  Sparkles,
  User,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

const ICON_MAP: Record<string, LucideIcon> = {
  User,
  Phone,
  MapPin,
  GraduationCap,
  Briefcase,
  Sparkles,
  FolderKanban,
  Globe,
  Code2,
  BookOpen,
  Home,
  Heart,
  Layers,
  Shield,
  KeyRound,
  CreditCard,
};

export const CATEGORY_ICON_OPTIONS = [
  'FolderKanban',
  'Sparkles',
  'Globe',
  'Code2',
  'BookOpen',
  'Home',
  'Layers',
  'Shield',
] as const;

interface CategoryIconProps {
  name: string;
  className?: string;
}

export function CategoryIcon({ name, className = 'h-4 w-4' }: CategoryIconProps) {
  const Icon = ICON_MAP[name] ?? FolderKanban;
  return <Icon className={className} />;
}
