import { create } from 'zustand';
import type { Question } from '../data/bank/types';
import {
  DEFAULT_GROUP_SETTINGS,
  type GroupAnswerPayload,
  type GroupPhase,
  type GroupPlayer,
  type GroupRoomSettings,
  type GroupScorePayload,
  type GroupStartPayload,
  type GroupStatePayload,
  makeRoomCode,
  normalizeRoomCode,
  playerId,
  playerNameDefault,
  savePlayerName,
} from '../lib/groupTypes';

export type GroupConnection = 'idle' | 'connecting' | 'connected' | 'error';

interface GroupState {
  connection: GroupConnection;
  phase: GroupPhase;
  roomCode: string;
  selfId: string;
  hostId: string;
  isHost: boolean;
  playerName: string;
  settings: GroupRoomSettings;
  players: GroupPlayer[];
  // gameplay
  questions: Question[];
  index: number;
  startedAt: number;
  answers: Record<string, { selectedIndex: number; correct: boolean; timeMs: number; xp: number }>;
  error: string | null;
  // actions
  setPlayerName: (name: string) => void;
  setSettings: (patch: Partial<GroupRoomSettings>) => void;
  createRoom: () => string;
  joinRoom: (code: string) => string;
  leaveRoom: () => void;
  // internal setters used by the room hook
  _setConnection: (c: GroupConnection, error?: string | null) => void;
  _setRoom: (room: { roomCode: string; hostId: string; isHost: boolean }) => void;
  _applyState: (state: GroupStatePayload) => void;
  _setPlayers: (players: GroupPlayer[]) => void;
  _applyScores: (payload: GroupScorePayload) => void;
  _startLocal: (payload: GroupStartPayload, questions: Question[]) => void;
  _setPhase: (phase: GroupPhase) => void;
  _recordLocalAnswer: (questionId: string, answer: { selectedIndex: number; correct: boolean; timeMs: number; xp: number }) => void;
  _next: () => void;
  _markFinished: (playerId: string) => void;
  _resetGame: () => void;
}

const myId = playerId();

function emptyPlayer(name: string, isHost: boolean): GroupPlayer {
  return {
    id: myId,
    name: name.trim().slice(0, 24) || 'Player',
    isHost,
    ready: false,
    score: 0,
    correct: 0,
    answered: 0,
    combo: 0,
    finished: false,
    lastSeen: Date.now(),
  };
}

export const useGroupStore = create<GroupState>((set, get) => ({
  connection: 'idle',
  phase: 'lobby',
  roomCode: '',
  selfId: myId,
  hostId: '',
  isHost: false,
  playerName: playerNameDefault(),
  settings: { ...DEFAULT_GROUP_SETTINGS },
  players: [],
  questions: [],
  index: 0,
  startedAt: 0,
  answers: {},
  error: null,

  setPlayerName: (name) => {
    const clean = name.trim().slice(0, 24) || 'Player';
    savePlayerName(clean);
    set({ playerName: clean });
  },
  setSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch } })),
  createRoom: () => {
    const code = makeRoomCode();
    const name = get().playerName;
    set({
      connection: 'connecting',
      phase: 'lobby',
      roomCode: code,
      hostId: myId,
      isHost: true,
      players: [emptyPlayer(name, true)],
      questions: [],
      index: 0,
      answers: {},
      startedAt: 0,
      error: null,
    });
    return code;
  },
  joinRoom: (raw) => {
    const code = normalizeRoomCode(raw);
    const name = get().playerName;
    set({
      connection: 'connecting',
      phase: 'lobby',
      roomCode: code,
      hostId: '',
      isHost: false,
      players: [emptyPlayer(name, false)],
      questions: [],
      index: 0,
      answers: {},
      startedAt: 0,
      error: null,
    });
    return code;
  },
  leaveRoom: () => set({
    connection: 'idle', phase: 'lobby', roomCode: '', hostId: '', isHost: false,
    players: [], questions: [], index: 0, answers: {}, startedAt: 0, error: null,
    settings: { ...DEFAULT_GROUP_SETTINGS },
  }),

  _setConnection: (connection, error = null) => set({ connection, error }),
  _setRoom: ({ roomCode, hostId, isHost }) => set({ roomCode, hostId, isHost }),
  _applyState: (state) => set((s) => ({
    phase: state.phase,
    settings: state.settings ?? s.settings,
    players: state.players ?? s.players,
    hostId: state.hostId ?? s.hostId,
    roomCode: state.roomCode ?? s.roomCode,
    startedAt: state.startedAt ?? s.startedAt,
    isHost: (state.hostId ?? s.hostId) === s.selfId,
  })),
  _setPlayers: (players) => set({ players }),
  _applyScores: (payload) => set((s) => {
    const byId = new Map(payload.players.map((p) => [p.id, p]));
    const merged = s.players.map((p) => ({ ...p, ...(byId.get(p.id) ?? {}) }));
    for (const p of payload.players) {
      if (!merged.some((m) => m.id === p.id)) merged.push(p);
    }
    return { players: merged.length ? merged : payload.players };
  }),
  _startLocal: (payload, questions) => set({
    phase: 'playing',
    settings: payload.settings,
    questions,
    index: 0,
    answers: {},
    startedAt: payload.startedAt,
    hostId: payload.hostId,
    isHost: payload.hostId === get().selfId,
  }),
  _setPhase: (phase) => set({ phase }),
  _recordLocalAnswer: (questionId, answer) => set((s) => ({ answers: { ...s.answers, [questionId]: answer } })),
  _next: () => set((s) => ({ index: Math.min(s.index + 1, Math.max(0, s.questions.length - 1)) })),
  _markFinished: (pid) => set((s) => ({ players: s.players.map((p) => p.id === pid ? { ...p, finished: true } : p) })),
  _resetGame: () => set((s) => ({
    phase: 'lobby',
    questions: [],
    index: 0,
    answers: {},
    startedAt: 0,
    players: s.players.map((p) => ({ ...p, score: 0, correct: 0, answered: 0, combo: 0, finished: false, ready: false })),
  })),
}));
