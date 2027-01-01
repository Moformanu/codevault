import { useEffect, useState } from 'react';
import { HashRouter, Link, Route, Routes, useLocation } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { AlertTriangle, Loader2, RotateCcw } from 'lucide-react';
import { SEED_QUESTIONS } from './data/bank';
import { ensureSeeded } from './data/db';
import { useAppSettings } from './hooks/useAppSettings';
import { Layout } from './components/Layout';
import { Logo } from './components/Logo';
import { AmbientBackground } from './components/AmbientBackground';
import { Dashboard } from './pages/Dashboard';
import { PlayHub } from './pages/PlayHub';
import { QuizPage } from './pages/QuizPage';
import { ResultsPage } from './pages/ResultsPage';
import { CategoriesPage } from './pages/CategoriesPage';
import { CategoryPage } from './pages/CategoryPage';
import { NotesPage } from './pages/NotesPage';
import { BankPage } from './pages/BankPage';
import { AchievementsPage } from './pages/AchievementsPage';
import { StatsPage } from './pages/StatsPage';
import { SettingsPage } from './pages/SettingsPage';
import { GroupPlayPage } from './pages/GroupPlayPage';
import { GroupGamePage } from './pages/GroupGamePage';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [pathname]);
  return null;
}

function NotFound() {
  return (
    <div className="glass mx-auto mt-10 max-w-xl rounded-3xl p-8 text-center">
      <p className="font-mono text-5xl font-extrabold text-gradient">404</p>
      <h1 className="mt-3 text-2xl font-extrabold text-slate-50">That page is not in the vault.</h1>
      <p className="mt-2 text-sm leading-relaxed text-slate-400">The link may be outdated. Head back to the dashboard or jump into a quiz.</p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Link to="/" className="btn-primary">Back to dashboard</Link>
        <Link to="/play" className="btn-secondary">Play a quiz</Link>
      </div>
    </div>
  );
}

function Splash() {
  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden px-6">
      <AmbientBackground />
      <div className="glass relative w-full max-w-sm rounded-3xl p-8 text-center">
        <div className="flex justify-center"><Logo /></div>
        <div className="mt-8 flex items-center justify-center gap-2 text-xs font-semibold text-slate-400">
          <Loader2 className="h-4 w-4 animate-spin text-cyan-300" aria-hidden="true" /> Loading your vault…
        </div>
        <p className="mt-3 text-[11px] text-slate-600">Seeding {SEED_QUESTIONS.length} questions into local storage</p>
      </div>
    </div>
  );
}

function BootError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden px-6">
      <AmbientBackground />
      <div className="glass relative w-full max-w-md rounded-3xl p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-rose-400/25 bg-rose-500/10 text-rose-300">
          <AlertTriangle className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="mt-4 text-xl font-extrabold text-slate-50">Could not open your local vault</h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-400">{message}</p>
        <p className="mt-3 text-xs leading-relaxed text-slate-500">Make sure IndexedDB is enabled and you are not in a private window that blocks local storage.</p>
        <button type="button" className="btn-primary mt-6" onClick={onRetry}><RotateCcw className="h-4 w-4" aria-hidden="true" /> Try again</button>
      </div>
    </div>
  );
}

export default function App() {
  const settings = useAppSettings();
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    document.documentElement.classList.toggle('reduce-motion', settings.reduceMotion);
  }, [settings.reduceMotion]);

  useEffect(() => {
    let mounted = true;
    setError('');
    setReady(false);
    ensureSeeded()
      .then(() => { if (mounted) setReady(true); })
      .catch((reason: unknown) => {
        if (mounted) setError(reason instanceof Error ? reason.message : 'Local storage could not be opened.');
      });
    return () => { mounted = false; };
  }, [attempt]);

  if (error) return <BootError message={error} onRetry={() => setAttempt((value) => value + 1)} />;
  if (!ready) return <Splash />;

  return (
    <MotionConfig reducedMotion={settings.reduceMotion ? 'always' : 'never'}>
      <HashRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <ScrollToTop />
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<Dashboard />} />
            <Route path="play" element={<PlayHub />} />
            <Route path="group" element={<GroupPlayPage />} />
            <Route path="group/game" element={<GroupGamePage />} />
            <Route path="quiz" element={<QuizPage />} />
            <Route path="results" element={<ResultsPage />} />
            <Route path="categories" element={<CategoriesPage />} />
            <Route path="categories/:categoryId" element={<CategoryPage />} />
            <Route path="notes" element={<NotesPage />} />
            <Route path="bank" element={<BankPage />} />
            <Route path="achievements" element={<AchievementsPage />} />
            <Route path="stats" element={<StatsPage />} />
            <Route path="settings" element={<SettingsPage />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </HashRouter>
    </MotionConfig>
  );
}
