import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { Question } from '../data/bank/types';
import { buildQuiz, type SessionConfig } from '../lib/quizBuilder';
import { xpForCorrectAnswer } from '../lib/scoring';

export type SessionStatus = 'idle' | 'active' | 'finished';

export interface SessionAnswer {
  questionId: string;
  selectedIndex: number;
  correct: boolean;
  timeMs: number;
  xp: number;
  comboAfter: number;
}

interface SessionState {
  config: SessionConfig | null;
  questions: Question[];
  index: number;
  answers: SessionAnswer[];
  status: SessionStatus;
  startedAt: number;
  questionStartedAt: number;
  finishedAt: number | null;
  lives: number;
  combo: number;
  bestCombo: number;
  xpEarned: number;
  loading: boolean;
  error: string | null;
  start: (config: SessionConfig) => Promise<boolean>;
  submit: (selectedIndex: number) => SessionAnswer | null;
  next: () => void;
  finish: () => void;
  reset: () => void;
}

const initialState = {
  config: null as SessionConfig | null,
  questions: [] as Question[],
  index: 0,
  answers: [] as SessionAnswer[],
  status: 'idle' as SessionStatus,
  startedAt: 0,
  questionStartedAt: 0,
  finishedAt: null as number | null,
  lives: 3,
  combo: 0,
  bestCombo: 0,
  xpEarned: 0,
  loading: false,
  error: null as string | null,
};

export const useSessionStore = create<SessionState>()(
  persist(
    (set, get) => ({
      ...initialState,

      start: async (config) => {
        set({ ...initialState, loading: true });
        try {
          const questions = await buildQuiz(config);
          if (questions.length === 0) {
            set({
              ...initialState,
              loading: false,
              error:
                config.mode === 'notes'
                  ? 'No questions from your notes yet. Head to Notes Studio and generate a set first.'
                  : config.mode === 'review'
                    ? 'Nothing to review. Answer a few questions and any misses will appear here.'
                    : 'No questions are available for this selection yet.',
            });
            return false;
          }
          const now = Date.now();
          set({
            ...initialState,
            config,
            questions,
            status: 'active',
            startedAt: now,
            questionStartedAt: now,
            lives: config.lives ?? 3,
            loading: false,
          });
          return true;
        } catch (error) {
          set({
            ...initialState,
            loading: false,
            error: error instanceof Error ? error.message : 'Could not start the quiz. Please try again.',
          });
          return false;
        }
      },

      submit: (selectedIndex) => {
        const state = get();
        if (state.status !== 'active' || !state.config) return null;
        const current = state.questions[state.index];
        if (!current) return null;
        if (state.answers.some((answer) => answer.questionId === current.id)) return null;

        const safeIndex = Math.max(0, Math.min(3, Math.round(selectedIndex)));
        const correct = safeIndex === current.answer;
        const comboAfter = correct ? state.combo + 1 : 0;
        const xp = correct ? xpForCorrectAnswer(current.difficulty, comboAfter) : 0;
        const timeMs = Math.max(0, Date.now() - state.questionStartedAt);
        const lives =
          state.config.mode === 'survival' && !correct ? Math.max(0, state.lives - 1) : state.lives;
        const answer: SessionAnswer = {
          questionId: current.id,
          selectedIndex: safeIndex,
          correct,
          timeMs,
          xp,
          comboAfter,
        };

        set({
          answers: [...state.answers, answer],
          combo: comboAfter,
          bestCombo: Math.max(state.bestCombo, comboAfter),
          xpEarned: state.xpEarned + xp,
          lives,
        });
        return answer;
      },

      next: () => {
        const state = get();
        if (state.status !== 'active' || !state.config) return;
        const isLast = state.index >= state.questions.length - 1;
        const outOfLives = state.config.mode === 'survival' && state.lives <= 0;
        if (isLast || outOfLives) {
          set({ status: 'finished', finishedAt: Date.now() });
          return;
        }
        set({ index: state.index + 1, questionStartedAt: Date.now() });
      },

      finish: () => {
        if (get().status === 'active') {
          set({ status: 'finished', finishedAt: Date.now() });
        }
      },

      reset: () => set({ ...initialState }),
    }),
    {
      name: 'codevault-session-v1',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({
        config: state.config,
        questions: state.questions,
        index: state.index,
        answers: state.answers,
        status: state.status,
        startedAt: state.startedAt,
        questionStartedAt: state.questionStartedAt,
        finishedAt: state.finishedAt,
        lives: state.lives,
        combo: state.combo,
        bestCombo: state.bestCombo,
        xpEarned: state.xpEarned,
      }),
    },
  ),
);
