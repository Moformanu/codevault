import {
  Boxes,
  Cloud,
  Cpu,
  Database,
  FlaskConical,
  GitBranch,
  Globe,
  Layers,
  Network,
  Puzzle,
  Shield,
  Terminal,
  Workflow,
  type LucideIcon,
} from 'lucide-react';

const ICONS: Record<string, LucideIcon> = {
  cpu: Cpu,
  network: Network,
  layers: Layers,
  terminal: Terminal,
  globe: Globe,
  database: Database,
  workflow: Workflow,
  boxes: Boxes,
  cloud: Cloud,
  shield: Shield,
  flask: FlaskConical,
  git: GitBranch,
  puzzle: Puzzle,
};

export function CategoryIcon({
  icon,
  className = 'h-5 w-5',
}: {
  icon: string;
  className?: string;
}) {
  const Icon = ICONS[icon] ?? Layers;
  return <Icon className={className} aria-hidden="true" />;
}
