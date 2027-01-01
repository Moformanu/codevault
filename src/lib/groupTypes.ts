import type { Question } from '../data/bank/types';

export type GroupPhase = 'lobby' | 'playing' | 'results' | 'closed';

export interface GroupPlayer {
  id: string;
  name: string;
  isHost: boolean;
  ready: boolean;
  score: number;
  correct: number;
  answered: number;
  combo: number;
  finished: boolean;
  lastSeen: number;
}

export interface GroupRoomSettings {
  title: string;
  count: number;
  category: string; // CategoryId | 'all'
  difficulty: string; // Difficulty | 'all'
  timeLimitSec?: number;
}

export interface GroupStartPayload {
  settings: GroupRoomSettings;
  questionIds: string[];
  questions?: Question[];
  startedAt: number;
  hostId: string;
}

export interface GroupAnswerPayload {
  playerId: string;
  questionId: string;
  selectedIndex: number;
  correct: boolean;
  timeMs: number;
  xp: number;
}

export interface GroupHelloPayload {
  player: { id: string; name: string };
}

export interface GroupStatePayload {
  phase: GroupPhase;
  settings: GroupRoomSettings;
  players: GroupPlayer[];
  hostId: string;
  roomCode: string;
  startedAt?: number;
  questionIds?: string[];
  questions?: Question[];
}

export interface GroupScorePayload {
  players: GroupPlayer[];
}

export const DEFAULT_GROUP_SETTINGS: GroupRoomSettings = {
  title: 'Group Quiz',
  count: 10,
  category: 'all',
  difficulty: 'all',
};

export function makeRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i += 1) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

export function normalizeRoomCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
}

export function playerId(): string {
  const key = 'codevault-player-id';
  const existing = localStorage.getItem(key);
  if (existing) return existing;
  const id = `p_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;
  localStorage.setItem(key, id);
  return id;
}

export function playerNameDefault(): string {
  const stored = localStorage.getItem('codevault-player-name');
  if (stored && stored.trim()) return stored.trim().slice(0, 24);
  const animals = ['Falcon', 'Otter', 'Lynx', 'Panda', 'Wolf', 'Hawk', 'Fox', 'Raven', 'Tiger', 'Koala'];
  return `Player-${animals[Math.floor(Math.random() * animals.length)]}`;
}

export function savePlayerName(name: string): void {
  localStorage.setItem('codevault-player-name', name.trim().slice(0, 24));
}
