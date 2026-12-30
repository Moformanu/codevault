import { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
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
  X,
  type LucideIcon,
} from 'lucide-react';
import { db } from '../data/db';
import { useProgress } from '../hooks/useAppSettings';
import { getLevelInfo } from '../lib/scoring';
import { cn } from '../lib/utils';
import { Logo } from './Logo';
import { ProgressBar } from './ProgressBar';
import { AmbientBackground } from './AmbientBackground';
import { Toaster } from './Toaster';

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
  badge?: number;
}

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const progress = useProgress();
  const level = getLevelInfo(progress.xp);
  const reviewCount = useLiveQuery(() => db.reviewItems.count(), [], 0) ?? 0;
  const noteQuestionCount = useLiveQuery(() => db.questions.where('source').equals('notes').count(), [], 0) ?? 0;

  const sections: Array<{ label: string; items: NavItem[] }> = [
    {
      label: 'Explore',
      items: [
        { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
        { to: '/play', label: 'Play', icon: Play },
        { to: '/categories', label: 'Categories', icon: Layers },
        { to: '/notes', label: 'Notes Studio', icon: FolderOpen, badge: noteQuestionCount || undefined },
      ],
    },
    {
      label: 'Progress',
      items: [
        { to: '/bank', label: 'Question Bank', icon: Library },
        { to: '/stats', label: 'Statistics', icon: BarChart3 },
        { to: '/achievements', label: 'Achievements', icon: Trophy },
      ],
    },
  ];

  return (
    <div className="flex h-full flex-col">
      <div className="px-5 pb-6 pt-6">
        <NavLink to="/" onClick={onNavigate} aria-label="CodeVault home">
          <Logo />
        </NavLink>
      </div>

      <nav className="flex-1 space-y-6 overflow-y-auto px-3 pb-4" aria-label="Primary">
        {sections.map((section) => (
          <div key={section.label}>
            <p className="section-label mb-2 px-3">{section.label}</p>
            <div className="space-y-1">
              {section.items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={onNavigate}
                  className={({ isActive }) =>
                    cn(
                      'group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all duration-200',
                      isActive
                        ? 'bg-gradient-to-r from-cyan-400/15 via-sky-400/10 to-transparent text-white shadow-[inset_0_0_0_1px_rgba(34,211,238,0.16)]'
                        : 'text-slate-400 hover:bg-white/[0.04] hover:text-slate-100',
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      {isActive ? (
                        <motion.span
                          layoutId="nav-active-bar"
                          className="absolute left-0 top-1/2 h-6 w-[3px] -translate-y-1/2 rounded-r-full bg-cyan-300 shadow-[0_0_12px_rgba(34,211,238,0.9)]"
                        />
                      ) : null}
                      <item.icon
                        className={cn(
                          'h-[18px] w-[18px] shrink-0 transition-colors',
                          isActive ? 'text-cyan-300' : 'text-slate-500 group-hover:text-slate-300',
                        )}
                        aria-hidden="true"
                      />
                      <span className="flex-1">{item.label}</span>
                      {item.to === '/play' && reviewCount > 0 ? (
                        <span className="rounded-full bg-rose-500/15 px-2 py-0.5 text-[10px] font-bold text-rose-300">
                          {reviewCount} due
                        </span>
                      ) : null}
                      {item.badge ? (
                        <span className="rounded-full bg-cyan-500/10 px-2 py-0.5 text-[10px] font-bold text-cyan-300">
                          {item.badge}
                        </span>
                      ) : null}
                    </>
                  )}
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </nav>

      <div className="px-3 pb-3">
        <NavLink
          to="/settings"
          onClick={onNavigate}
          className={({ isActive }) =>
            cn(
              'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all',
              isActive ? 'bg-white/[0.07] text-white' : 'text-slate-400 hover:bg-white/[0.04] hover:text-slate-100',
            )
          }
        >
          <Settings className="h-[18px] w-[18px] text-slate-500" aria-hidden="true" />
          Settings
        </NavLink>
      </div>

      <div className="px-3 pb-5">
        <div className="relative overflow-hidden rounded-2xl border border-slate-700/50 bg-gradient-to-br from-slate-800/70 to-slate-950/70 p-4">
          <div className="pointer-events-none absolute -right-10 -top-10 h-28 w-28 rounded-full bg-cyan-500/15 blur-2xl" aria-hidden="true" />
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500">Level {level.level}</p>
              <p className="mt-0.5 text-sm font-bold text-slate-100">{level.title}</p>
            </div>
            <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-cyan-400/25 bg-cyan-400/10 text-sm font-extrabold text-cyan-300">
              {level.level}
            </div>
          </div>
          <ProgressBar value={level.percent} color="#22d3ee" className="mt-3" />
          <div className="mt-2 flex items-center justify-between text-[11px] text-slate-500">
            <span>{level.xpIntoLevel} / {level.xpForNextLevel} XP</span>
            <span className="inline-flex items-center gap-1 text-amber-300/90">
              <Flame className="h-3.5 w-3.5" aria-hidden="true" />
              {progress.dailyStreak}d
            </span>
          </div>
        </div>
        <p className="mt-3 text-center text-[10px] text-slate-600">
          <BookOpen className="mr-1 inline h-3 w-3" aria-hidden="true" />
          Local-first · your data stays with you
        </p>
      </div>
    </div>
  );
}

export function Layout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const progress = useProgress();
  const level = getLevelInfo(progress.xp);

  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  return (
    <div className="min-h-screen">
      <AmbientBackground />

      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[268px] border-r border-slate-800/60 bg-[#070912]/80 backdrop-blur-2xl lg:block">
        <SidebarContent />
      </aside>

      {/* Mobile drawer */}
      <AnimatePresence>
        {mobileOpen ? (
          <div className="fixed inset-0 z-50 lg:hidden">
            <motion.div
              className="absolute inset-0 bg-slate-950/70 backdrop-blur-sm"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileOpen(false)}
              aria-hidden="true"
            />
            <motion.aside
              className="absolute inset-y-0 left-0 w-[280px] border-r border-slate-800/70 bg-[#070912] shadow-2xl"
              initial={{ x: -300 }}
              animate={{ x: 0 }}
              exit={{ x: -300 }}
              transition={{ type: 'spring', stiffness: 380, damping: 36 }}
              aria-label="Mobile navigation"
            >
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="absolute right-3 top-4 z-10 rounded-xl p-2 text-slate-400 hover:bg-white/5 hover:text-white"
                aria-label="Close navigation"
              >
                <X className="h-5 w-5" />
              </button>
              <SidebarContent onNavigate={() => setMobileOpen(false)} />
            </motion.aside>
          </div>
        ) : null}
      </AnimatePresence>

      <div className="lg:pl-[268px]">
        {/* Mobile top bar */}
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-slate-800/60 bg-[#04050d]/80 px-4 py-3 backdrop-blur-xl lg:hidden">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="rounded-xl border border-slate-800/70 bg-slate-900/60 p-2 text-slate-300"
              aria-label="Open navigation menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <NavLink to="/" aria-label="CodeVault home">
              <Logo compact />
            </NavLink>
            <span className="text-sm font-extrabold tracking-tight text-slate-100">CodeVault</span>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1 rounded-full border border-amber-400/20 bg-amber-400/10 px-2.5 py-1 font-semibold text-amber-300">
              <Flame className="h-3.5 w-3.5" aria-hidden="true" /> {progress.dailyStreak}
            </span>
            <span className="rounded-full border border-cyan-400/20 bg-cyan-400/10 px-2.5 py-1 font-semibold text-cyan-300">
              Lv {level.level}
            </span>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1480px] px-4 pb-20 pt-6 sm:px-6 lg:px-10 lg:pt-9 xl:px-12">
          <Outlet />
        </main>
      </div>

      <Toaster />
    </div>
  );
}
