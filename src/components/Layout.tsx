import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { AnimatePresence, motion, useScroll, useSpring } from 'framer-motion';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  BarChart3,
  BookOpen,
  Flame,
  FolderOpen,
  LayoutDashboard,
  Layers,
  Library,
  Menu,
  Play,
  Settings,
  Trophy,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react';
import { db } from '../data/db';
import { useProgress } from '../hooks/useAppSettings';
import { getLevelInfo } from '../lib/scoring';
import { cn } from '../lib/utils';
import { Logo } from './Logo';
import { AmbientBackground } from './AmbientBackground';
import { Toaster } from './Toaster';

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
  badge?: number;
}

function ScrollProgress() {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, { stiffness: 180, damping: 30, mass: 0.2 });
  return (
    <motion.div
      aria-hidden="true"
      className="fixed left-0 right-0 top-0 z-[80] h-[2px] origin-left bg-gradient-to-r from-cyan-400 via-sky-400 to-violet-400"
      style={{ scaleX }}
    />
  );
}

const NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Home', icon: LayoutDashboard, end: true },
  { to: '/play', label: 'Play', icon: Play },
  { to: '/group', label: 'Group', icon: Users },
  { to: '/categories', label: 'Domains', icon: Layers },
  { to: '/notes', label: 'Notes', icon: FolderOpen },
  { to: '/bank', label: 'Bank', icon: Library },
  { to: '/stats', label: 'Stats', icon: BarChart3 },
  { to: '/achievements', label: 'Trophies', icon: Trophy },
];

function HudLink({ item, onNavigate, compact = false }: { item: NavItem; onNavigate?: () => void; compact?: boolean }) {
  return (
    <NavLink
      to={item.to}
      end={item.end}
      onClick={onNavigate}
      className={({ isActive }) =>
        cn(
          'relative flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold transition-all duration-200',
          compact ? 'w-full justify-start' : '',
          isActive
            ? 'bg-cyan-400/[0.1] text-cyan-100 shadow-[inset_0_0_0_1px_rgba(34,211,238,0.18)]'
            : 'text-slate-400 hover:bg-white/[0.04] hover:text-slate-100',
        )
      }
    >
      {({ isActive }) => (
        <>
          <item.icon className={cn('h-4 w-4 shrink-0', isActive ? 'text-cyan-300' : 'text-slate-500')} aria-hidden="true" />
          <span>{item.label}</span>
          {item.badge ? <span className="ml-auto rounded-full bg-cyan-500/10 px-1.5 py-0.5 text-[10px] text-cyan-300">{item.badge}</span> : null}
          {isActive && !compact ? (
            <motion.span layoutId="hud-active" className="absolute inset-x-2 -bottom-[9px] h-[2px] rounded-full bg-cyan-300/90" />
          ) : null}
        </>
      )}
    </NavLink>
  );
}

export function Layout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const progress = useProgress();
  const level = getLevelInfo(progress.xp);
  const reviewCount = useLiveQuery(() => db.reviewItems.count(), [], 0) ?? 0;
  const noteQuestionCount = useLiveQuery(() => db.questions.where('source').equals('notes').count(), [], 0) ?? 0;

  const navItems = NAV_ITEMS.map((item) =>
    item.to === '/notes' ? { ...item, badge: noteQuestionCount || undefined } : item,
  );

  useEffect(() => { setMobileOpen(false); }, [location.pathname]);

  return (
    <div className="min-h-screen">
      <ScrollProgress />
      <AmbientBackground />

      {/* Game HUD top bar */}
      <header className="sticky top-0 z-50 border-b border-white/[0.06] bg-[#05070f]/60 backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-[1600px] items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-2 text-slate-300 lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <NavLink to="/" aria-label="CodeVault home" className="flex items-center gap-2">
              <Logo compact />
              <div className="hidden sm:block">
                <p className="text-sm font-extrabold tracking-tight text-slate-100">CodeVault</p>
                <p className="text-[9px] font-bold uppercase tracking-[0.2em] text-slate-500">Trivia Arena</p>
              </div>
            </NavLink>
          </div>

          <nav className="hidden items-center gap-1 lg:flex" aria-label="Primary">
            {navItems.map((item) => <HudLink key={item.to} item={item} />)}
          </nav>

          <div className="flex items-center gap-2 sm:gap-3">
            {reviewCount > 0 ? (
              <NavLink to="/play" className="hidden rounded-full border border-rose-400/20 bg-rose-500/10 px-2.5 py-1 text-[10px] font-bold text-rose-200 sm:inline-flex">
                {reviewCount} due
              </NavLink>
            ) : null}
            <div className="hidden items-center gap-2 rounded-2xl border border-white/[0.07] bg-white/[0.03] px-3 py-1.5 md:flex">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-cyan-400/20 bg-cyan-400/10 text-xs font-extrabold text-cyan-200">
                {level.level}
              </div>
              <div className="min-w-[96px]">
                <div className="flex items-center justify-between text-[10px]">
                  <span className="font-semibold text-slate-300">{level.title}</span>
                  <span className="text-slate-500">{progress.xp} XP</span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-800/80">
                  <motion.div className="h-full rounded-full bg-gradient-to-r from-cyan-400 to-violet-400" initial={{ width: 0 }} animate={{ width: `${level.percent}%` }} transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }} />
                </div>
              </div>
            </div>
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/15 bg-amber-400/[0.08] px-2.5 py-1 text-xs font-semibold text-amber-300">
              <Flame className="h-3.5 w-3.5" aria-hidden="true" /> {progress.dailyStreak}
            </span>
            <NavLink to="/settings" className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-2 text-slate-400 transition hover:text-slate-100" aria-label="Settings">
              <Settings className="h-4 w-4" />
            </NavLink>
          </div>
        </div>
      </header>

      {/* Mobile menu */}
      <AnimatePresence>
        {mobileOpen ? (
          <div className="fixed inset-0 z-[70] lg:hidden">
            <motion.div className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setMobileOpen(false)} />
            <motion.div
              className="absolute inset-x-3 top-3 rounded-3xl border border-white/[0.08] bg-[#080b18]/95 p-4 shadow-2xl backdrop-blur-2xl"
              initial={{ opacity: 0, y: -20, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -16, scale: 0.98 }}
              transition={{ type: 'spring', stiffness: 380, damping: 30 }}
            >
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2"><Logo compact /><span className="text-sm font-extrabold text-slate-100">CodeVault</span></div>
                <button type="button" onClick={() => setMobileOpen(false)} className="rounded-xl p-2 text-slate-400 hover:bg-white/5"><X className="h-5 w-5" /></button>
              </div>
              <div className="grid gap-1 sm:grid-cols-2">
                {navItems.map((item) => <HudLink key={item.to} item={item} compact onNavigate={() => setMobileOpen(false)} />)}
                <HudLink item={{ to: '/settings', label: 'Settings', icon: Settings }} compact onNavigate={() => setMobileOpen(false)} />
              </div>
            </motion.div>
          </div>
        ) : null}
      </AnimatePresence>

      <main className="relative z-10 mx-auto w-full max-w-[1600px] px-4 pb-20 pt-6 sm:px-6 lg:px-8 lg:pt-8">
        <AnimatePresence mode="wait">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
          >
            <Outlet />
          </motion.div>
        </AnimatePresence>
      </main>

      <Toaster />
    </div>
  );
}

