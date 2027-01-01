import { db } from '../data/db';
import { buildQuiz, prepareQuestion, type SessionConfig } from '../lib/quizBuilder';
import type { Question } from '../data/bank/types';
import { useGroupStore } from '../store/groupStore';
import { useEffect } from 'react';
import { NostrRoomTransport } from './groupTransport';
import type {
  GroupAnswerPayload,
  GroupHelloPayload,
  GroupPlayer,
  GroupScorePayload,
  GroupStartPayload,
  GroupStatePayload,
} from '../lib/groupTypes';

type WireMsg =
  | { _type: 'hello'; data: GroupHelloPayload }
  | { _type: 'state'; data: GroupStatePayload }
  | { _type: 'start'; data: GroupStartPayload }
  | { _type: 'answer'; data: GroupAnswerPayload }
  | { _type: 'scores'; data: GroupScorePayload }
  | { _type: 'ping'; data: { id: string; name: string } }
  | { _type: 'finished'; data: { id: string } }
  | { _type: 'leave'; data: { id: string } };

let transport: NostrRoomTransport | null = null;
let wiredRoomCode: string | null = null;
const hostAnswerSeen = new Set<string>();

function closeRoom() {
  if (transport) {
    try { transport.close(); } catch { /* ignore */ }
  }
  transport = null;
  wiredRoomCode = null;
}

function makePlayer(id: string, name: string, isHost: boolean): GroupPlayer {
  return { id, name: (name || 'Player').trim().slice(0, 24), isHost, ready: false, score: 0, correct: 0, answered: 0, combo: 0, finished: false, lastSeen: Date.now() };
}

function upsertPlayer(players: GroupPlayer[], player: GroupPlayer): GroupPlayer[] {
  const found = players.find((p) => p.id === player.id);
  if (!found) return [...players, player];
  return players.map((p) => (p.id === player.id ? { ...p, name: player.name || p.name, lastSeen: Date.now(), isHost: p.isHost || player.isHost } : p));
}

function buildState(): GroupStatePayload {
  const s = useGroupStore.getState();
  return {
    phase: s.phase,
    settings: s.settings,
    players: s.players,
    hostId: s.hostId,
    roomCode: s.roomCode,
    startedAt: s.startedAt || undefined,
    questionIds: s.questions.length ? s.questions.map((q) => q.id) : undefined,
    questions: s.questions.length ? s.questions : undefined,
  };
}

async function resolveQuestionsByIds(ids: string[]): Promise<Question[]> {
  const rows = await db.questions.bulkGet(ids);
  const byId = new Map(rows.filter(Boolean).map((q) => [q!.id, q! as Question]));
  const ordered: Question[] = [];
  for (const id of ids) {
    const q = byId.get(id);
    if (q) ordered.push(q);
  }
  return ordered;
}

function send(msg: WireMsg) {
  try { transport?.publish(msg); } catch { /* ignore */ }
}
function broadcastState() { send({ _type: 'state', data: buildState() }); }
function broadcastScores() { send({ _type: 'scores', data: { players: useGroupStore.getState().players } }); }

function hostApplyAnswer(payload: GroupAnswerPayload) {
  const st = useGroupStore.getState();
  if (!st.isHost) return;
  const key = `${payload.playerId}:${payload.questionId}`;
  if (hostAnswerSeen.has(key)) return;
  hostAnswerSeen.add(key);
  const players = st.players.map((p) => {
    if (p.id !== payload.playerId) return p;
    return {
      ...p,
      answered: p.answered + 1,
      correct: p.correct + (payload.correct ? 1 : 0),
      combo: payload.correct ? p.combo + 1 : 0,
      score: p.score + (payload.xp || 0),
      finished: (p.answered + 1) >= st.questions.length ? true : p.finished,
      lastSeen: Date.now(),
    };
  });
  useGroupStore.getState()._setPlayers(players);
  broadcastScores();
  maybeFinishAsHost(players);
  broadcastState();
}

function hostMarkFinished(playerId: string) {
  const st = useGroupStore.getState();
  if (!st.isHost) return;
  const players = st.players.map((p) => p.id === playerId ? { ...p, finished: true, lastSeen: Date.now() } : p);
  useGroupStore.getState()._setPlayers(players);
  maybeFinishAsHost(players);
  broadcastState();
}

function maybeFinishAsHost(players: GroupPlayer[]) {
  const st = useGroupStore.getState();
  if (st.phase !== 'playing') return;
  const allDone = players.length > 0 && players.every((p) => p.finished || (st.questions.length > 0 && p.answered >= st.questions.length));
  if (allDone) {
    useGroupStore.getState()._setPhase('results');
  }
}

function wireRoom(roomCode: string) {
  if (wiredRoomCode === roomCode && transport) return;
  closeRoom();
  const self = useGroupStore.getState().selfId;
  transport = new NostrRoomTransport(roomCode, self);
  wiredRoomCode = roomCode;

  transport.onPeerJoin(() => {
    useGroupStore.getState()._setConnection('connected');
    send({ _type: 'hello', data: { player: { id: self, name: useGroupStore.getState().playerName } } });
    const st = useGroupStore.getState();
    if (st.isHost) {
      broadcastState();
      broadcastScores();
    }
  });

  transport.onMessage((raw) => {
    const msg = raw as WireMsg;
    if (!msg || typeof msg !== 'object' || typeof (msg as any)._type !== 'string') return;
    const st = useGroupStore.getState();
    const selfId = st.selfId;

    switch (msg._type) {
      case 'hello': {
        if (!st.isHost) return;
        const incoming = makePlayer(msg.data.player.id, msg.data.player.name, msg.data.player.id === st.hostId);
        const next = upsertPlayer(st.players, incoming);
        useGroupStore.getState()._setPlayers(next);
        broadcastState();
        return;
      }
      case 'ping': {
        if (!st.isHost) return;
        const exists = st.players.find((p) => p.id === msg.data.id);
        const next = exists
          ? st.players.map((p) => p.id === msg.data.id ? { ...p, name: msg.data.name || p.name, lastSeen: Date.now() } : p)
          : upsertPlayer(st.players, makePlayer(msg.data.id, msg.data.name, msg.data.id === st.hostId));
        useGroupStore.getState()._setPlayers(next);
        return;
      }
      case 'state': {
        if (st.isHost) return;
        const data = msg.data;
        const hasSelf = data.players.some((p) => p.id === selfId);
        const players = hasSelf ? data.players : [...data.players, makePlayer(selfId, useGroupStore.getState().playerName, false)];
        useGroupStore.getState()._applyState({ ...data, players });
        useGroupStore.getState()._setConnection('connected');
        if (data.phase === 'playing' && data.questions && data.questions.length && useGroupStore.getState().questions.length === 0) {
          useGroupStore.getState()._startLocal({
            settings: data.settings,
            questionIds: data.questions.map((q) => q.id),
            startedAt: data.startedAt ?? Date.now(),
            hostId: data.hostId,
            questions: data.questions,
          }, data.questions);
        } else if (data.phase === 'playing' && data.questionIds && data.questionIds.length && useGroupStore.getState().questions.length === 0) {
          void (async () => {
            const qs = await resolveQuestionsByIds(data.questionIds!);
            if (qs.length) {
              useGroupStore.getState()._startLocal({ settings: data.settings, questionIds: data.questionIds!, startedAt: data.startedAt ?? Date.now(), hostId: data.hostId }, qs);
            } else {
              useGroupStore.getState()._setConnection('error', "Could not load the host's question set. Make sure you both use the same CodeVault version/bank.");
            }
          })();
        }
        if (data.phase === 'results') useGroupStore.getState()._setPhase('results');
        if (data.phase === 'lobby') {
          const cur = useGroupStore.getState();
          if (cur.phase !== 'lobby' || cur.questions.length) {
            useGroupStore.getState()._resetGame();
            useGroupStore.getState()._applyState({ ...data, players });
          }
        }
        return;
      }
      case 'start': {
        if (st.isHost) return;
        const data = msg.data;
        if (data.questions && data.questions.length) {
          useGroupStore.getState()._startLocal(data, data.questions);
          useGroupStore.getState()._setConnection('connected');
          return;
        }
        void (async () => {
          const qs = await resolveQuestionsByIds(data.questionIds);
          if (qs.length === 0) {
            useGroupStore.getState()._setConnection('error', "Could not load the host's question set. Make sure you both use the same CodeVault version/bank.");
            return;
          }
          useGroupStore.getState()._startLocal(data, qs);
          useGroupStore.getState()._setConnection('connected');
        })();
        return;
      }
      case 'answer':
        hostApplyAnswer(msg.data);
        return;
      case 'scores':
        if (!st.isHost) useGroupStore.getState()._applyScores(msg.data);
        return;
      case 'finished':
        hostMarkFinished(msg.data.id);
        return;
      case 'leave': {
        if (!st.isHost) return;
        const players = st.players.filter((p) => p.id !== msg.data.id);
        useGroupStore.getState()._setPlayers(players);
        broadcastState();
        return;
      }
    }
  });

  transport.connect();
}

export function useGroupRoom() {
  const roomCode = useGroupStore((s) => s.roomCode);
  const self = useGroupStore((s) => s.selfId);

  useEffect(() => {
    if (!roomCode) return;
    useGroupStore.getState()._setConnection('connecting');
    try {
      wireRoom(roomCode);
    } catch (err) {
      useGroupStore.getState()._setConnection('error', err instanceof Error ? err.message : 'Could not connect to the room.');
      return;
    }

    const announce = () => {
      send({ _type: 'hello', data: { player: { id: self, name: useGroupStore.getState().playerName } } });
      send({ _type: 'ping', data: { id: self, name: useGroupStore.getState().playerName } });
      try { transport?.announceJoin(); } catch { /* */ }
    };
    announce();
    const pingTimer = window.setInterval(announce, 5000);
    const connectedTimer = window.setTimeout(() => {
      const st = useGroupStore.getState();
      if (st.connection === 'connecting') st._setConnection('connected');
    }, 2500);

    return () => {
      window.clearInterval(pingTimer);
      window.clearTimeout(connectedTimer);
    };
  }, [roomCode, self]);
}

export function groupSendAnswer(payload: GroupAnswerPayload) {
  const st = useGroupStore.getState();
  if (st.isHost) { hostApplyAnswer(payload); return; }
  send({ _type: 'answer', data: payload });
}

export function groupSendFinished(playerId: string) {
  const st = useGroupStore.getState();
  if (st.isHost) { hostMarkFinished(playerId); return; }
  send({ _type: 'finished', data: { id: playerId } });
}

export async function hostStartGame(): Promise<string | null> {
  const st = useGroupStore.getState();
  if (!st.isHost) return 'Only the host can start the game.';
  hostAnswerSeen.clear();
  const config: SessionConfig = {
    mode: 'quick',
    title: st.settings.title || 'Group Quiz',
    subtitle: 'Group match',
    category: st.settings.category !== 'all' ? (st.settings.category as any) : undefined,
    difficulty: st.settings.difficulty !== 'all' ? (st.settings.difficulty as any) : undefined,
    count: st.settings.count,
  };
  const questions = await buildQuiz(config);
  if (questions.length === 0) return 'No questions available for this selection. Try "All domains" or a different difficulty.';
  const prepared = questions.map((q) => prepareQuestion(q, Math.random));
  const payload: GroupStartPayload = {
    settings: st.settings,
    questionIds: prepared.map((q) => q.id),
    questions: prepared,
    startedAt: Date.now(),
    hostId: st.hostId,
  };
  const players = st.players.map((p) => ({ ...p, score: 0, correct: 0, answered: 0, combo: 0, finished: false, ready: false }));
  useGroupStore.getState()._setPlayers(players);
  useGroupStore.getState()._startLocal(payload, prepared);
  send({ _type: 'start', data: payload });
  broadcastState();
  return null;
}

export function hostBroadcastState() {
  if (!useGroupStore.getState().isHost) return;
  broadcastState();
}

export function hostResetToLobby() {
  const st = useGroupStore.getState();
  if (!st.isHost) return;
  hostAnswerSeen.clear();
  useGroupStore.getState()._resetGame();
  broadcastState();
}

export function leaveGroupRoom() {
  const st = useGroupStore.getState();
  send({ _type: 'leave', data: { id: st.selfId } });
  closeRoom();
  hostAnswerSeen.clear();
  useGroupStore.getState().leaveRoom();
}
