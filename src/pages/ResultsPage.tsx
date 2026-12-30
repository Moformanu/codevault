import { useMemo, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Clock,
  Flame,
  Home,
  RotateCcw,
  Target,
  Trophy,
  XCircle,
  Zap,
} from 'lucide-react';
import { DIFFICULTY_META } from '../data/bank/types';
import { CATEGORY_MAP } from '../data/categories';
import { useLaunchQuiz } from '../hooks/useLaunchQuiz';
import { reviewConfig } from '../lib/quizBuilder';
import { accuracyPercent } from '../lib/scoring';
import { formatDuration, truncate } from '../lib/utils';
import { useSessionStore } from '../store/sessionStore';
import { CategoryIcon } from '../components/CategoryIcon';
import { ProgressBar } from '../components/ProgressBar';
import { RingProgress } from '../components/RingProgress';

const LETTERS = ['A', 'B', 'C', 'D'];

function rankFor(accuracy: number, correct: number): { title: string; line: string } {
  if (correct === 0) return { title: 'Fresh start', line: 'Every expert misses first. Your review queue is now doing its job.' };
  if (accuracy >= 90) return { title: 'Flawless run', line: 'Precision under pressure. That is senior-level recall.' };
  if (accuracy >= 75) return { title: 'Sharp shooting', line: 'Strong command of the material — a few edges left to polish.' };
  if (accuracy >= 60) return { title: 'Solid footing', line: 'The fundamentals are holding. Review the misses and run it back.' };
  if (accuracy >= 40) return { title: 'Building momentum', line: 'Good reps. The explanations below are your fastest path forward.' };
  return { title: 'Warming up', line: 'A tough set — but every miss is now queued for review.' };
}

export function ResultsPage() {
  const navigate = useNavigate();
  const { launch, loading } = useLaunchQuiz();
  const config = useSessionStore((state) => state.config);
  const questions = useSessionStore((state) => state.questions);
  const answers = useSessionStore((state) => state.answers);
  const status = useSessionStore((state) => state.status);
  const startedAt = useSessionStore((state) => state.startedAt);
  const finishedAt = useSessionStore((state) => state.finishedAt);
  const bestCombo = useSessionStore((state) => state.bestCombo);
  const xpEarned = useSessionStore((state) => state.xpEarned);
  const lives = useSessionStore((state) => state.lives);
  const [expanded, setExpanded] = useState<string | null>(null);

  const answeredQuestions = useMemo(
    () => answers.map((answer) => ({ answer, question: questions.find((q) => q.id === answer.questionId) })).filter((row) => Boolean(row.question)),
    [answers, questions],
  );

  if (status !== 'finished' || !config) return <Navigate to="/play" replace />;

  const total = questions.length;
  const answered = answers.length;
  const correct = answers.filter((answer) => answer.correct).length;
  const wrong = answered - correct;
  const unanswered = Math.max(0, total - answered);
  const accuracy = accuracyPercent(correct, answered);
  const durationMs = Math.max(0, (finishedAt ?? Date.now()) - startedAt);
  const avgSeconds = answered > 0 ? Math.round(answers.reduce((sum, answer) => sum + answer.timeMs, 0) / answered / 1000) : 0;
  const rank = rankFor(accuracy, correct);
  const timedOut = config.mode === 'timed' && unanswered > 0;
  const survivalEnded = config.mode === 'survival' && lives <= 0 && answered < total;

  const restart = () => void launch(config);

  return (
    <div className="mx-auto max-w-5xl">
      <motion.section
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        className="glass relative overflow-hidden rounded-3xl p-6 sm:p-8"
      >
        <div className="pointer-events-none absolute -right-24 -top-28 h-80 w-80 rounded-full bg-cyan-400/15 blur-3xl" aria-hidden="true" />
        <div className="pointer-events-none absolute -bottom-32 -left-16 h-72 w-72 rounded-full bg-violet-500/15 blur-3xl" aria-hidden="true" />
        <div className="relative grid items-center gap-8 lg:grid-cols-[1.4fr_auto]">
          <div>
            <p className="section-label">{config.title} · Complete</p>
            <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-50 sm:text-5xl">{rank.title}</h1>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-slate-400 sm:text-base">{rank.line}</p>
            {timedOut ? (
              <p className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-amber-400/25 bg-amber-400/10 px-3 py-1 text-xs font-semibold text-amber-200">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" /> Time expired with {unanswered} question{unanswered === 1 ? '' : 's'} left on the board.
              </p>
            ) : null}
            {survivalEnded ? (
              <p className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-rose-400/25 bg-rose-500/10 px-3 py-1 text-xs font-semibold text-rose-200">
                <Flame className="h-3.5 w-3.5" aria-hidden="true" /> Out of lives after {answered} question{answered === 1 ? '' : 's'}.
              </p>
            ) : null}
            <div className="mt-7 flex flex-wrap gap-3">
              <button type="button" className="btn-primary btn-lg" onClick={restart} disabled={loading}>
                <RotateCcw className="h-[18px] w-[18px]" aria-hidden="true" /> Play again
              </button>
              {wrong > 0 ? (
                <button type="button" className="btn-secondary btn-lg" onClick={() => void launch(reviewConfig())} disabled={loading}>
                  <Target className="h-[18px] w-[18px]" aria-hidden="true" /> Review misses
                </button>
              ) : null}
              <Link to="/play" className="btn-secondary btn-lg">
                New run <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link to="/" className="btn-ghost btn-lg">
                <Home className="h-4 w-4" aria-hidden="true" /> Dashboard
              </Link>
            </div>
          </div>
          <div className="flex flex-col items-center justify-self-center">
            <RingProgress
              value={accuracy}
              size={180}
              stroke={13}
              color={accuracy >= 75 ? '#34d399' : accuracy >= 50 ? '#22d3ee' : '#fb7185'}
              ariaLabel={`${Math.round(accuracy)} percent accuracy`}
            >
              <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500">Accuracy</span>
              <span className="text-5xl font-extrabold leading-none text-slate-50">{Math.round(accuracy)}%</span>
              <span className="mt-1 text-xs font-semibold text-slate-400">{correct} of {answered} correct</span>
            </RingProgress>
          </div>
        </div>
      </motion.section>

      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          { label: 'XP earned', value: `+${xpEarned}`, icon: Zap, accent: '#22d3ee' },
          { label: 'Correct', value: `${correct}`, icon: CheckCircle2, accent: '#34d399' },
          { label: 'Best combo', value: `${bestCombo}x`, icon: Flame, accent: '#fbbf24' },
          { label: 'Avg. time', value: `${avgSeconds}s`, icon: Clock, accent: '#a78bfa' },
        ].map((item, index) => (
          <motion.div
            key={item.label}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, delay: 0.1 + index * 0.05 }}
            className="glass-soft rounded-2xl p-4"
          >
            <item.icon className="h-4 w-4" style={{ color: item.accent }} aria-hidden="true" />
            <p className="mt-2.5 text-2xl font-extrabold text-slate-50">{item.value}</p>
            <p className="mt-0.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">{item.label}</p>
          </motion.div>
        ))}
      </div>

      <section className="glass mt-5 rounded-3xl p-5 sm:p-6">
        <div className="mb-1 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="section-label">Run breakdown</p>
            <h2 className="mt-1 text-xl font-bold text-slate-50">Question by question</h2>
          </div>
          <div className="flex items-center gap-3 text-[11px] text-slate-500">
            <span>Run time {formatDuration(durationMs)}</span>
            {unanswered > 0 ? <span>{unanswered} unanswered</span> : null}
          </div>
        </div>
        {answeredQuestions.length === 0 ? (
          <p className="mt-5 rounded-2xl border border-slate-800/70 bg-slate-900/30 p-5 text-sm text-slate-400">
            No answers were recorded in this run. Head back to the Play hub and start fresh.
          </p>
        ) : (
          <div className="mt-4 space-y-2.5">
            {answeredQuestions.map(({ answer, question }, rowIndex) => {
              if (!question) return null;
              const category = CATEGORY_MAP[question.category];
              const difficulty = DIFFICULTY_META[question.difficulty];
              const open = expanded === question.id;
              return (
                <div
                  key={`${question.id}-${rowIndex}`}
                  className={`overflow-hidden rounded-2xl border transition-colors ${
                    answer.correct ? 'border-emerald-400/20 bg-emerald-400/[0.035]' : 'border-rose-400/20 bg-rose-500/[0.035]'
                  }`}
                >
                  <button
                    type="button"
                    className="flex w-full items-start gap-3 p-3.5 text-left sm:p-4"
                    onClick={() => setExpanded(open ? null : question.id)}
                    aria-expanded={open}
                  >
                    {answer.correct ? (
                      <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" aria-hidden="true" />
                    ) : (
                      <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" aria-hidden="true" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium leading-relaxed text-slate-200">{truncate(question.prompt, 180)}</p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[10px] font-semibold">
                        <span className="inline-flex items-center gap-1" style={{ color: category?.accent }}>
                          {category ? <CategoryIcon icon={category.icon} className="h-3 w-3" /> : null}
                          {category?.shortName ?? question.category}
                        </span>
                        <span style={{ color: difficulty.color }}>{difficulty.label}</span>
                        <span className={answer.correct ? 'text-emerald-400' : 'text-rose-400'}>{answer.correct ? `+${answer.xp} XP` : 'Missed'}</span>
                        <span className="text-slate-600">{Math.round(answer.timeMs / 1000)}s</span>
                      </div>
                    </div>
                    <ChevronDown className={`mt-1 h-4 w-4 shrink-0 text-slate-500 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
                  </button>
                  {open ? (
                    <div className="border-t border-slate-800/60 px-4 pb-4 pt-3 sm:px-5">
                      <ul className="grid gap-2 sm:grid-cols-2">
                        {question.options.map((option, optionIndex) => {
                          const isCorrect = optionIndex === question.answer;
                          const isSelected = optionIndex === answer.selectedIndex;
                          return (
                            <li
                              key={optionIndex}
                              className={`rounded-xl border px-3 py-2 text-xs leading-relaxed ${
                                isCorrect
                                  ? 'border-emerald-400/35 bg-emerald-400/10 text-emerald-100'
                                  : isSelected
                                    ? 'border-rose-400/35 bg-rose-500/10 text-rose-100'
                                    : 'border-slate-800 bg-slate-900/40 text-slate-400'
                              }`}
                            >
                              <span className="mr-2 font-bold">{LETTERS[optionIndex]}.</span>
                              {option}
                              {isSelected ? <span className="ml-2 text-[10px] font-bold uppercase tracking-wider opacity-70">your pick</span> : null}
                              {isCorrect ? <span className="ml-2 text-[10px] font-bold uppercase tracking-wider opacity-70">correct</span> : null}
                            </li>
                          );
                        })}
                      </ul>
                      <p className="mt-3 rounded-xl border border-slate-800/70 bg-slate-950/40 px-3 py-2.5 text-xs leading-relaxed text-slate-300">
                        <span className="font-semibold text-slate-100">Explanation: </span>
                        {question.explanation}
                      </p>
                      {question.source === 'notes' && question.sourceNote ? (
                        <p className="mt-2 text-[11px] text-slate-500">Source: {question.sourceNote}</p>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800/70 bg-slate-900/30 px-4 py-3 text-xs text-slate-500">
        <span className="inline-flex items-center gap-1.5"><Trophy className="h-3.5 w-3.5 text-amber-300" aria-hidden="true"> </Trophy>Every answered question is already saved to your stats and achievements.</span>
        <span>Missed questions are waiting in Review Mistakes.</span>
      </div>
    </div>
  );
}
