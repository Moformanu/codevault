import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { useLiveQuery } from 'dexie-react-hooks';
import { ArrowRight, BookOpen, Layers, Trophy } from 'lucide-react';
import { db } from '../data/db';
import { CATEGORIES } from '../data/categories';
import { accuracyPercent, masteryLabel, masteryPercent } from '../lib/scoring';
import { formatNumber, formatPercent } from '../lib/utils';
import { CategoryIcon } from '../components/CategoryIcon';
import { PageHeader } from '../components/PageHeader';
import { ProgressBar } from '../components/ProgressBar';

export function CategoriesPage() {
  const categoryStats = useLiveQuery(() => db.categoryStats.toArray(), [], []);
  const questions = useLiveQuery(() => db.questions.toArray(), [], []);

  const statByCategory = useMemo(
    () => new Map(categoryStats.map((stat) => [stat.category, stat])),
    [categoryStats],
  );
  const countByCategory = useMemo(() => {
    const counts = new Map<string, number>();
    for (const question of questions) counts.set(question.category, (counts.get(question.category) ?? 0) + 1);
    return counts;
  }, [questions]);

  const averageMastery = Math.round(
    CATEGORIES.reduce((sum, category) => sum + masteryPercent(statByCategory.get(category.id)), 0) / CATEGORIES.length,
  );
  const started = CATEGORIES.filter((category) => (statByCategory.get(category.id)?.answered ?? 0) > 0).length;
  const mastered = CATEGORIES.filter((category) => masteryPercent(statByCategory.get(category.id)) >= 90).length;
  const totalAnswered = categoryStats.reduce((sum, stat) => sum + stat.answered, 0);

  return (
    <div>
      <PageHeader
        eyebrow="Categories"
        title="Thirteen domains. One vault."
        description="Every domain carries its own mastery score, accuracy history and question bank. Go deep on one specialty or sweep across the stack."
      />

      <section className="glass mb-6 overflow-hidden rounded-3xl p-5 sm:p-6">
        <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
          <div>
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-cyan-300" aria-hidden="true" />
              <p className="section-label">Overall mastery</p>
            </div>
            <div className="mt-3 flex items-end gap-3">
              <span className="text-4xl font-extrabold tracking-tight text-slate-50">{averageMastery}%</span>
              <span className="pb-1 text-sm text-slate-400">across all domains</span>
            </div>
            <ProgressBar value={averageMastery} color="#22d3ee" className="mt-4" height="h-2.5" />
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-slate-400">
              Mastery blends accuracy with volume: ten correct answers at 100% reaches full mastery in a domain. It is a
              measure of practice, not a single lucky run.
            </p>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-2xl border border-slate-800/70 bg-slate-900/35 p-4">
              <BookOpen className="h-4 w-4 text-cyan-300" aria-hidden="true" />
              <p className="mt-3 text-2xl font-extrabold text-slate-50">{started}<span className="text-sm text-slate-500">/{CATEGORIES.length}</span></p>
              <p className="mt-0.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">Domains started</p>
            </div>
            <div className="rounded-2xl border border-slate-800/70 bg-slate-900/35 p-4">
              <Trophy className="h-4 w-4 text-amber-300" aria-hidden="true" />
              <p className="mt-3 text-2xl font-extrabold text-slate-50">{mastered}</p>
              <p className="mt-0.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">Mastered</p>
            </div>
            <div className="rounded-2xl border border-slate-800/70 bg-slate-900/35 p-4">
              <span className="inline-flex h-4 items-center text-emerald-300">◈</span>
              <p className="mt-3 text-2xl font-extrabold text-slate-50">{formatNumber(totalAnswered)}</p>
              <p className="mt-0.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">Answers logged</p>
            </div>
          </div>
        </div>
      </section>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {CATEGORIES.map((category, index) => {
          const stat = statByCategory.get(category.id);
          const mastery = masteryPercent(stat);
          const accuracy = accuracyPercent(stat?.correct ?? 0, stat?.answered ?? 0);
          return (
            <motion.div
              key={category.id}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: Math.min(index * 0.035, 0.3), ease: [0.22, 1, 0.36, 1] }}
            >
              <Link
                to={`/categories/${category.id}`}
                className="glass card-hover group relative flex h-full flex-col overflow-hidden rounded-3xl p-5"
              >
                <div
                  className="pointer-events-none absolute -right-16 -top-16 h-40 w-40 rounded-full opacity-[0.18] blur-3xl transition-opacity duration-300 group-hover:opacity-30"
                  style={{ background: category.accent }}
                  aria-hidden="true"
                />
                <div className="relative flex items-start gap-3">
                  <div
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border"
                    style={{ background: `${category.accent}16`, borderColor: `${category.accent}32`, color: category.accent }}
                  >
                    <CategoryIcon icon={category.icon} className="h-5 w-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h2 className="text-base font-bold leading-snug text-slate-50">{category.name}</h2>
                    <p className="mt-0.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      {formatNumber(countByCategory.get(category.id) ?? 0)} questions
                    </p>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-slate-600 transition-all group-hover:translate-x-0.5 group-hover:text-slate-300" aria-hidden="true" />
                </div>
                <p className="relative mt-3 flex-1 text-xs leading-relaxed text-slate-400">{category.description}</p>
                <div className="relative mt-4">
                  <div className="mb-1.5 flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-slate-400">{masteryLabel(mastery)}</span>
                    <span className="font-bold" style={{ color: category.accent }}>{mastery}% mastery</span>
                  </div>
                  <ProgressBar value={mastery} color={category.accent} height="h-1.5" />
                </div>
                <div className="relative mt-3 flex items-center gap-4 border-t border-slate-800/70 pt-3 text-[11px] text-slate-500">
                  <span>{stat?.answered ? `${formatNumber(stat.answered)} answered` : 'No attempts yet'}</span>
                  {stat?.answered ? <span>{formatPercent(accuracy)} accuracy</span> : null}
                </div>
              </Link>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
