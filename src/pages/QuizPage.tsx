import { useCallback, useEffect, useRef, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Flame,
  Heart,
  Loader2,
  Sparkles,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import { DIFFICULTY_META } from '../data/bank/types';
import { CATEGORY_MAP } from '../data/categories';
import { useAppSettings } from '../hooks/useAppSettings';
import { recordAnswer } from '../lib/progress';
import { formatClock } from '../lib/utils';
import { playSound } from '../lib/sound';
import { useSessionStore } from '../store/sessionStore';
import { CategoryIcon } from '../components/CategoryIcon';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { ProgressBar } from '../components/ProgressBar';

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

export function QuizPage() {
  const navigate = useNavigate();
  const settings = useAppSettings();

  const config = useSessionStore((state) => state.config);
  const questions = useSessionStore((state) => state.questions);
  const index = useSessionStore((state) => state.index);
  const answers = useSessionStore((state) => state.answers);
  const status = useSessionStore((state) => state.status);
  const startedAt = useSessionStore((state) => state.startedAt);
  const lives = useSessionStore((state) => state.lives);
  const combo = useSessionStore((state) => state.combo);
  const xpEarned = useSessionStore((state) => state.xpEarned);
  const submit = useSessionStore((state) => state.submit);
  const next = useSessionStore((state) => state.next);
  const finish = useSessionStore((state) => state.finish);
  const reset = useSessionStore((state) => state.reset);

  const [now, setNow] = useState(() => Date.now());
  const [saving, setSaving] = useState(false);
  const [quitOpen, setQuitOpen] = useState(false);
  const completionSoundPlayed = useRef(false);

  const current = questions[index];
  const existingAnswer = current ? answers.find((answer) => answer.questionId === current.id) : undefined;
  const total = questions.length;
  const isLast = index >= total - 1;
  const outOfLives = config?.mode === 'survival' && lives <= 0;
  const timed = config?.mode === 'timed' && typeof config.timeLimitSec === 'number';
  const remainingMs = timed ? Math.max(0, config!.timeLimitSec! * 1000 - (now - startedAt)) : 0;

  // Navigate away when the run finishes; play a completion sound once.
  useEffect(() => {
    if (status !== 'finished') return;
    if (!completionSoundPlayed.current) {
      completionSoundPlayed.current = true;
      playSound('complete', settings.sound);
    }
    navigate('/results', { replace: true });
  }, [status, navigate, settings.sound]);

  // Tick the countdown only for Timed Rush.
  useEffect(() => {
    if (status !== 'active' || !timed) return;
    const timer = window.setInterval(() => setNow(Date.now()), 200);
    return () => window.clearInterval(timer);
  }, [status, timed]);

  // Finish automatically when the timer hits zero.
  useEffect(() => {
    if (status === 'active' && timed && remainingMs <= 0) {
      finish();
    }
  }, [status, timed, remainingMs, finish]);

  const handleSelect = useCallback(
    async (selectedIndex: number) => {
      if (!current || existingAnswer || saving || status !== 'active') return;
      const answer = submit(selectedIndex);
      if (!answer) return;
      playSound(answer.correct ? 'correct' : 'wrong', settings.sound);
      setSaving(true);
      try {
        await recordAnswer({
          question: current,
          selectedIndex,
          correct: answer.correct,
          mode: config?.mode ?? 'quick',
          timeMs: answer.timeMs,
          combo: answer.comboAfter,
          xp: answer.xp,
        });
      } finally {
        setSaving(false);
      }
    },
    [current, existingAnswer, saving, status, submit, settings.sound, config?.mode],
  );

  const handleNext = useCallback(() => {
    if (saving || !existingAnswer) return;
    playSound('click', settings.sound);
    next();
  }, [saving, existingAnswer, settings.sound, next]);

  // Keyboard: 1-4 to answer, Enter for next.
  useEffect(() => {
    if (status !== 'active') return;
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (quitOpen) return;
      if (event.key >= '1' && event.key <= '4') {
        event.preventDefault();
        void handleSelect(Number(event.key) - 1);
      } else if (event.key === 'Enter' && existingAnswer) {
        event.preventDefault();
        handleNext();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [status, handleSelect, handleNext, existingAnswer, quitOpen]);

  if (status === 'idle') return <Navigate to="/play" replace />;
  if (status === 'finished') return <Navigate to="/results" replace />;
  if (!config || !current) return <Navigate to="/play" replace />;

  const category = CATEGORY_MAP[current.category];
  const difficulty = DIFFICULTY_META[current.difficulty];
  const answeredCount = index + (existingAnswer ? 1 : 0);
  const progress = total > 0 ? (answeredCount / total) * 100 : 0;
  const lowTime = timed && remainingMs <= 15_000;

  const handleQuit = () => {
    setQuitOpen(false);
    reset();
    navigate('/play');
  };

  return (
    <div className="mx-auto max-w-4xl">
      {/* Top bar */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setQuitOpen(true)}
            className="rounded-xl border border-slate-800/80 bg-slate-900/50 p-2.5 text-slate-400 transition-colors hover:border-slate-700 hover:text-slate-100"
            aria-label="Quit this run"
          >
            <X className="h-[18px] w-[18px]" />
          </button>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500">{config.title}</p>
            <p className="text-sm font-bold text-slate-100">
              Question <span className="text-cyan-300">{index + 1}</span> of {total}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/20 bg-cyan-400/10 px-3 py-1.5 text-xs font-bold text-cyan-300">
            <Zap className="h-3.5 w-3.5" aria-hidden="true" /> {xpEarned} XP
          </span>
          <AnimatePresence>
            {combo >= 2 ? (
              <motion.span
                key={combo}
                initial={{ scale: 0.7, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.8, opacity: 0 }}
                className="inline-flex items-center gap-1.5 rounded-full border border-amber-400/25 bg-amber-400/10 px-3 py-1.5 text-xs font-bold text-amber-300"
              >
                <Flame className="h-3.5 w-3.5" aria-hidden="true" /> {combo}x combo
              </motion.span>
            ) : null}
          </AnimatePresence>
          {timed ? (
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold tabular-nums ${
                lowTime
                  ? 'animate-pulse border-rose-400/40 bg-rose-500/15 text-rose-300'
                  : 'border-slate-700/70 bg-slate-900/60 text-slate-200'
              }`}
            >
              <Clock className="h-3.5 w-3.5" aria-hidden="true" /> {formatClock(remainingMs / 1000)}
            </span>
          ) : null}
          {config.mode === 'survival' ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-rose-400/25 bg-rose-500/10 px-3 py-1.5" aria-label={`${lives} lives remaining`}>
              {[0, 1, 2].map((slot) => (
                <Heart
                  key={slot}
                  className={`h-3.5 w-3.5 ${slot < lives ? 'fill-rose-400 text-rose-400' : 'text-slate-700'}`}
                  aria-hidden="true"
                />
              ))}
            </span>
          ) : null}
        </div>
      </div>

      <ProgressBar value={progress} color={lowTime ? '#fb7185' : '#22d3ee'} height="h-2" />

      {/* Question card */}
      <motion.section
        key={current.id}
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
        className="glass relative mt-5 overflow-hidden rounded-3xl p-5 sm:p-8"
      >
        <div
          className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full opacity-[0.12] blur-3xl"
          style={{ background: category?.accent ?? '#22d3ee' }}
          aria-hidden="true"
        />
        <div className="relative flex flex-wrap items-center gap-2">
          <span
            className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold"
            style={{
              borderColor: `${category?.accent ?? '#22d3ee'}30`,
              background: `${category?.accent ?? '#22d3ee'}12`,
              color: category?.accent ?? '#22d3ee',
            }}
          >
            {category ? <CategoryIcon icon={category.icon} className="h-3.5 w-3.5" /> : null}
            {category?.name ?? current.category}
          </span>
          <span
            className="rounded-full px-2.5 py-1 text-[11px] font-semibold"
            style={{ background: `${difficulty.color}16`, color: difficulty.color }}
          >
            {difficulty.label} · {difficulty.xp} XP base
          </span>
          {current.source === 'notes' ? (
            <span className="chip border-violet-400/25 bg-violet-400/10 text-violet-200">
              <Sparkles className="h-3 w-3" aria-hidden="true" /> From your notes
            </span>
          ) : null}
          {current.source === 'manual' ? <span className="chip">Custom question</span> : null}
        </div>

        <h1 className="relative mt-5 whitespace-pre-line text-balance text-xl font-bold leading-relaxed text-slate-50 sm:text-[1.65rem] sm:leading-[1.45]">
          {current.prompt}
        </h1>

        <div className="relative mt-6 grid gap-3" role="group" aria-label="Answer options">
          {current.options.map((option, optionIndex) => {
            const isCorrectOption = optionIndex === current.answer;
            const isSelected = existingAnswer?.selectedIndex === optionIndex;
            const revealed = Boolean(existingAnswer);

            let tone = 'border-slate-800/80 bg-slate-900/45 text-slate-200 hover:border-cyan-400/40 hover:bg-cyan-400/[0.06]';
            let letterTone = 'border-slate-700/70 bg-slate-800/70 text-slate-400';
            if (revealed) {
              if (isCorrectOption) {
                tone = 'border-emerald-400/50 bg-emerald-400/10 text-emerald-50';
                letterTone = 'border-emerald-400/40 bg-emerald-400/20 text-emerald-200';
              } else if (isSelected) {
                tone = 'border-rose-400/50 bg-rose-500/10 text-rose-50';
                letterTone = 'border-rose-400/40 bg-rose-500/20 text-rose-200';
              } else {
                tone = 'border-slate-800/60 bg-slate-900/25 text-slate-500';
                letterTone = 'border-slate-800 bg-slate-900/50 text-slate-600';
              }
            }

            return (
              <button
                key={optionIndex}
                type="button"
                onClick={() => void handleSelect(optionIndex)}
                disabled={revealed || saving}
                aria-pressed={isSelected}
                className={`group flex w-full items-start gap-3 rounded-2xl border p-3.5 text-left transition-all duration-200 disabled:cursor-default sm:p-4 ${tone}`}
              >
                <span
                  className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border text-xs font-extrabold transition-colors ${letterTone}`}
                >
                  {OPTION_LETTERS[optionIndex]}
                </span>
                <span className="flex-1 pt-0.5 text-sm leading-relaxed sm:text-[15px]">{option}</span>
                {revealed && isCorrectOption ? (
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" aria-hidden="true" />
                ) : null}
                {revealed && isSelected && !isCorrectOption ? (
                  <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" aria-hidden="true" />
                ) : null}
                {!revealed ? (
                  <span className="mt-0.5 hidden h-6 w-6 shrink-0 items-center justify-center rounded-md border border-slate-700/60 text-[10px] font-semibold text-slate-500 sm:flex">
                    {optionIndex + 1}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        <AnimatePresence initial={false}>
          {existingAnswer ? (
            <motion.div
              key="feedback"
              initial={{ opacity: 0, y: 12, height: 0 }}
              animate={{ opacity: 1, y: 0, height: 'auto' }}
              exit={{ opacity: 0, y: 8 }}
              transition={{ duration: 0.28 }}
              className="relative mt-5 overflow-hidden"
            >
              <div
                className={`rounded-2xl border p-4 sm:p-5 ${
                  existingAnswer.correct
                    ? 'border-emerald-400/30 bg-emerald-400/[0.07]'
                    : 'border-rose-400/30 bg-rose-500/[0.07]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {existingAnswer.correct ? (
                      <CheckCircle2 className="h-5 w-5 text-emerald-400" aria-hidden="true" />
                    ) : (
                      <XCircle className="h-5 w-5 text-rose-400" aria-hidden="true" />
                    )}
                    <p className={`text-sm font-bold ${existingAnswer.correct ? 'text-emerald-200' : 'text-rose-200'}`}>
                      {existingAnswer.correct ? 'Correct — nicely done.' : 'Not quite — here is the reasoning.'}
                    </p>
                  </div>
                  {existingAnswer.xp > 0 ? (
                    <span className="inline-flex items-center gap-1 rounded-full border border-cyan-400/25 bg-cyan-400/10 px-2.5 py-1 text-xs font-bold text-cyan-200">
                      <Zap className="h-3.5 w-3.5" aria-hidden="true" /> +{existingAnswer.xp} XP
                    </span>
                  ) : null}
                </div>
                {!existingAnswer.correct ? (
                  <p className="mt-2 text-xs font-semibold text-slate-300">
                    Correct answer: {OPTION_LETTERS[current.answer]}. {current.options[current.answer]}
                  </p>
                ) : null}
                <p className="mt-2.5 text-sm leading-relaxed text-slate-300">{current.explanation}</p>
              </div>

              <div className="mt-4 flex flex-col-reverse items-stretch gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-center text-[11px] text-slate-500 sm:text-left">
                  <span className="kbd mr-1">Enter</span> to continue · <span className="kbd mx-1">1</span>–<span className="kbd ml-1">4</span> to answer
                </p>
                <button
                  type="button"
                  className="btn-primary btn-lg w-full sm:w-auto"
                  onClick={handleNext}
                  disabled={saving}
                >
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
                  {isLast || outOfLives ? 'Finish & see results' : 'Next question'}
                  {!saving ? <ArrowRight className="h-4 w-4" aria-hidden="true" /> : null}
                </button>
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </motion.section>

      {!existingAnswer ? (
        <p className="mt-4 text-center text-[11px] text-slate-600">
          <span className="kbd mr-1">1</span>–<span className="kbd mx-1">4</span> to answer ·{' '}
          {saving ? 'Saving your answer…' : 'Take your time — every miss joins your review queue.'}
        </p>
      ) : null}

      <ConfirmDialog
        open={quitOpen}
        title="Quit this run?"
        message="Your answered questions are already saved to your stats. Quitting will end this run and return you to the Play hub."
        confirmLabel="Quit run"
        cancelLabel="Keep playing"
        tone="danger"
        onConfirm={handleQuit}
        onClose={() => setQuitOpen(false)}
      />
    </div>
  );
}
