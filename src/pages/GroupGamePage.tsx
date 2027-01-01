import { useCallback, useEffect, useMemo, useState } from 'react';
import { Navigate, Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, Clock, Crown, Loader2, Trophy, Users, XCircle, Zap } from 'lucide-react';
import { DIFFICULTY_META } from '../data/bank/types';
import { CATEGORY_MAP } from '../data/categories';
import { useAppSettings } from '../hooks/useAppSettings';
import { recordAnswer } from '../lib/progress';
import { playSound } from '../lib/sound';
import { xpForCorrectAnswer } from '../lib/scoring';
import { useGroupStore } from '../store/groupStore';
import { useGroupRoom, groupSendAnswer, groupSendFinished, hostResetToLobby, leaveGroupRoom } from '../lib/groupRoom';
import { CategoryIcon } from '../components/CategoryIcon';
import { ProgressBar } from '../components/ProgressBar';

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

export function GroupGamePage() {
  useGroupRoom();
  const settings = useAppSettings();
  const phase = useGroupStore((s) => s.phase);
  const roomCode = useGroupStore((s) => s.roomCode);
  const isHost = useGroupStore((s) => s.isHost);
  const selfId = useGroupStore((s) => s.selfId);
  const players = useGroupStore((s) => s.players);
  const questions = useGroupStore((s) => s.questions);
  const index = useGroupStore((s) => s.index);
  const answers = useGroupStore((s) => s.answers);
  const configSettings = useGroupStore((s) => s.settings);
  const next = useGroupStore((s) => s._next);
  const recordLocal = useGroupStore((s) => s._recordLocalAnswer);
  const markFinished = useGroupStore((s) => s._markFinished);

  const [saving, setSaving] = useState(false);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(t);
  }, []);

  const current = questions[index];
  const existing = current ? answers[current.id] : undefined;
  const total = questions.length;
  const answeredCount = Object.keys(answers).length;
  const allDone = total > 0 && answeredCount >= total;

  const myPlayer = players.find((p) => p.id === selfId);
  const sortedPlayers = useMemo(() => [...players].sort((a, b) => b.score - a.score || b.correct - a.correct), [players]);

  const handleSelect = useCallback(async (selectedIndex: number) => {
    if (!current || existing || saving || phase !== 'playing') return;
    const correct = selectedIndex === current.answer;
    const comboAfter = correct ? ((myPlayer?.combo ?? 0) + 1) : 0; // local estimate; host is authoritative for scoreboard
    const xp = correct ? xpForCorrectAnswer(current.difficulty, comboAfter) : 0;
    const answer = { selectedIndex, correct, timeMs: 0, xp };
    recordLocal(current.id, answer);
    playSound(correct ? 'correct' : 'wrong', settings.sound);
    setSaving(true);
    try {
      // record to personal stats too
      await recordAnswer({
        question: current,
        selectedIndex,
        correct,
        mode: 'group',
        timeMs: 0,
        combo: comboAfter,
        xp,
      });
    } finally {
      setSaving(false);
    }
    // send to room (host applies / relays)
    groupSendAnswer({ playerId: selfId, questionId: current.id, selectedIndex, correct, timeMs: 0, xp });
  }, [current, existing, saving, phase, myPlayer?.combo, recordLocal, settings.sound, selfId]);

  const handleNext = () => {
    if (!existing) return;
    if (index >= total - 1) {
      markFinished(selfId);
      groupSendFinished(selfId);
      // local view switches to waiting/results based on store phase; host will flip to results when all done
      return;
    }
    next();
  };

  useEffect(() => {
    if (phase === 'playing' && allDone) {
      markFinished(selfId);
      groupSendFinished(selfId);
    }
  }, [phase, allDone, markFinished, selfId]);

  if (!roomCode) return <Navigate to="/group" replace />;

  if (phase === 'lobby') {
    return <Navigate to="/group" replace />;
  }

  if (phase === 'results') {
    return (
      <div className="mx-auto max-w-4xl">
        <div className="glass rounded-3xl p-6 sm:p-8">
          <p className="section-label">Group results</p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-50">Scoreboard</h1>
          <p className="mt-2 text-sm text-slate-400">{configSettings.title} · {total} questions · Room {roomCode}</p>

          <div className="mt-6 space-y-3">
            {sortedPlayers.map((p, i) => {
              const isMe = p.id === selfId;
              return (
                <div key={p.id} className={`flex items-center justify-between rounded-2xl border px-4 py-3 ${isMe ? 'border-cyan-400/30 bg-cyan-400/[0.07]' : 'border-slate-800/70 bg-slate-900/35'}`}>
                  <div className="flex items-center gap-3">
                    <div className={`flex h-9 w-9 items-center justify-center rounded-xl text-sm font-extrabold ${i === 0 ? 'bg-amber-400/15 text-amber-200' : 'bg-slate-800 text-slate-300'}`}>
                      {i === 0 ? <Crown className="h-4 w-4" /> : i + 1}
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-slate-100">{p.name} {isMe ? <span className="text-slate-500">(you)</span> : null}</p>
                      <p className="text-[11px] text-slate-500">{p.correct}/{p.answered} correct</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="font-mono text-lg font-extrabold text-cyan-200">{p.score}</p>
                    <p className="text-[10px] uppercase tracking-[0.14em] text-slate-500">XP</p>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-7 flex flex-wrap gap-3">
            {isHost ? (
              <button type="button" className="btn-primary" onClick={() => hostResetToLobby()}>Back to lobby</button>
            ) : (
              <Link to="/group" className="btn-primary">Back to lobby</Link>
            )}
            <button type="button" className="btn-secondary" onClick={() => { leaveGroupRoom(); }}>Leave room</button>
            <Link to="/" className="btn-ghost">Dashboard</Link>
          </div>
        </div>
      </div>
    );
  }

  // playing
  if (!current) {
    return (
      <div className="glass mx-auto max-w-lg rounded-3xl p-8 text-center">
        <Loader2 className="mx-auto h-6 w-6 animate-spin text-cyan-300" />
        <p className="mt-3 text-sm text-slate-400">Loading group quiz...</p>
      </div>
    );
  }

  if (allDone) {
    return (
      <div className="mx-auto max-w-4xl">
        <div className="glass rounded-3xl p-6 sm:p-8">
          <p className="section-label">Group quiz</p>
          <h1 className="mt-2 text-2xl font-extrabold text-slate-50">You&apos;re done!</h1>
          <p className="mt-2 text-sm text-slate-400">Waiting for other players to finish...</p>
          <div className="mt-6 space-y-2">
            {sortedPlayers.map((p) => (
              <div key={p.id} className="flex items-center justify-between rounded-2xl border border-slate-800/70 bg-slate-900/35 px-4 py-3">
                <span className="text-sm font-semibold text-slate-100">{p.name} {p.id === selfId ? '(you)' : ''}</span>
                <span className="text-xs text-slate-400">{p.answered}/{total} answered · <span className="font-semibold text-cyan-200">{p.score} XP</span></span>
              </div>
            ))}
          </div>
          <p className="mt-5 text-xs text-slate-500">{isHost ? 'Results will appear when everyone finishes.' : 'The host will show results when everyone finishes.'}</p>
        </div>
      </div>
    );
  }

  const category = CATEGORY_MAP[current.category];
  const difficulty = DIFFICULTY_META[current.difficulty];
  const progress = total > 0 ? (answeredCount / total) * 100 : 0;

  return (
    <div className="mx-auto max-w-5xl">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500">{configSettings.title} · Room {roomCode}</p>
          <p className="text-sm font-bold text-slate-100">Question <span className="text-cyan-300">{index + 1}</span> of {total}</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-400/20 bg-cyan-400/10 px-3 py-1.5 text-xs font-bold text-cyan-300"><Users className="h-3.5 w-3.5" /> {players.length} players</span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-400/20 bg-violet-400/10 px-3 py-1.5 text-xs font-bold text-violet-200"><Trophy className="h-3.5 w-3.5" /> {myPlayer?.score ?? 0} XP</span>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_280px]">
        <div>
          <ProgressBar value={progress} color="#22d3ee" height="h-2" />
          <motion.section key={current.id} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }} className="glass relative mt-5 overflow-hidden rounded-3xl p-5 sm:p-8">
            <div className="relative flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold" style={{ borderColor: `${category?.accent ?? '#22d3ee'}30`, background: `${category?.accent ?? '#22d3ee'}12`, color: category?.accent ?? '#22d3ee' }}>
                {category ? <CategoryIcon icon={category.icon} className="h-3.5 w-3.5" /> : null}
                {category?.name ?? current.category}
              </span>
              <span className="rounded-full px-2.5 py-1 text-[11px] font-semibold" style={{ background: `${difficulty.color}16`, color: difficulty.color }}>{difficulty.label}</span>
            </div>

            <h1 className="relative mt-5 whitespace-pre-line text-balance text-xl font-bold leading-relaxed text-slate-50 sm:text-[1.65rem] sm:leading-[1.45]">{current.prompt}</h1>

            <div className="relative mt-6 grid gap-3" role="group" aria-label="Answer options">
              {current.options.map((option, optionIndex) => {
                const isCorrectOption = optionIndex === current.answer;
                const isSelected = existing?.selectedIndex === optionIndex;
                const revealed = Boolean(existing);
                let tone = 'border-slate-800/80 bg-slate-900/45 text-slate-200 hover:border-cyan-400/40 hover:bg-cyan-400/[0.06]';
                let letterTone = 'border-slate-700/70 bg-slate-800/70 text-slate-400';
                if (revealed) {
                  if (isCorrectOption) { tone = 'border-emerald-400/50 bg-emerald-400/10 text-emerald-50'; letterTone = 'border-emerald-400/40 bg-emerald-400/20 text-emerald-200'; }
                  else if (isSelected) { tone = 'border-rose-400/50 bg-rose-500/10 text-rose-50'; letterTone = 'border-rose-400/40 bg-rose-500/20 text-rose-200'; }
                  else { tone = 'border-slate-800/60 bg-slate-900/25 text-slate-500'; letterTone = 'border-slate-800 bg-slate-900/50 text-slate-600'; }
                }
                return (
                  <button key={optionIndex} type="button" onClick={() => void handleSelect(optionIndex)} disabled={revealed || saving} className={`group flex w-full items-start gap-3 rounded-2xl border p-3.5 text-left transition-all duration-200 disabled:cursor-default sm:p-4 ${tone}`}>
                    <span className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border text-xs font-extrabold ${letterTone}`}>{OPTION_LETTERS[optionIndex]}</span>
                    <span className="flex-1 pt-0.5 text-sm leading-relaxed sm:text-[15px]">{option}</span>
                    {revealed && isCorrectOption ? <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" /> : null}
                    {revealed && isSelected && !isCorrectOption ? <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" /> : null}
                  </button>
                );
              })}
            </div>

            <AnimatePresence initial={false}>
              {existing ? (
                <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="relative mt-5">
                  <div className={`rounded-2xl border p-4 ${existing.correct ? 'border-emerald-400/30 bg-emerald-400/[0.07]' : 'border-rose-400/30 bg-rose-500/[0.07]'}`}>
                    <p className={`text-sm font-bold ${existing.correct ? 'text-emerald-200' : 'text-rose-200'}`}>{existing.correct ? 'Correct!' : 'Not quite.'}</p>
                    {!existing.correct ? <p className="mt-1 text-xs font-semibold text-slate-300">Correct answer: {OPTION_LETTERS[current.answer]}. {current.options[current.answer]}</p> : null}
                    <p className="mt-2 text-sm leading-relaxed text-slate-300">{current.explanation}</p>
                  </div>
                  <div className="mt-4 flex justify-end">
                    <button type="button" className="btn-primary" onClick={handleNext}>
                      {index >= total - 1 ? 'Finish' : 'Next question'}
                    </button>
                  </div>
                </motion.div>
              ) : null}
            </AnimatePresence>
          </motion.section>
        </div>

        <aside className="glass rounded-3xl p-5 h-fit">
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-cyan-300" />
            <p className="text-sm font-bold text-slate-100">Live scoreboard</p>
          </div>
          <div className="mt-4 space-y-2">
            {sortedPlayers.map((p, i) => (
              <div key={p.id} className={`flex items-center justify-between rounded-xl border px-3 py-2 ${p.id === selfId ? 'border-cyan-400/25 bg-cyan-400/[0.06]' : 'border-slate-800/70 bg-slate-900/30'}`}>
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-slate-100">{i === 0 ? '👑 ' : ''}{p.name}{p.id === selfId ? ' (you)' : ''}</p>
                  <p className="text-[10px] text-slate-500">{p.answered}/{total} answered</p>
                </div>
                <span className="font-mono text-sm font-bold text-cyan-200">{p.score}</span>
              </div>
            ))}
          </div>
          <p className="mt-4 text-[10px] leading-relaxed text-slate-500">Scores sync live between players in this room.</p>
        </aside>
      </div>
    </div>
  );
}
