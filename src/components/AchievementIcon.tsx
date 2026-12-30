import {
  Award,
  Brain,
  Crown,
  Flame,
  Layers,
  Medal,
  Notebook,
  Shield,
  Sparkles,
  Target,
  TrendingUp,
  Wand2,
  Zap,
  type LucideIcon,
} from 'lucide-react';

const ICONS: Record<string, LucideIcon> = {
  sparkles: Sparkles,
  flame: Flame,
  shield: Shield,
  target: Target,
  zap: Zap,
  crown: Crown,
  layers: Layers,
  brain: Brain,
  notebook: Notebook,
  wand: Wand2,
  trending: TrendingUp,
  medal: Medal,
};

export function AchievementIcon({
  icon,
  className = 'h-5 w-5',
}: {
  icon: string;
  className?: string;
}) {
  const Icon = ICONS[icon] ?? Award;
  return <Icon className={className} aria-hidden="true" />;
}
