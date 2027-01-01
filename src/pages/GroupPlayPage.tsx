import { useEffect, useMemo, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Copy, DoorOpen, Link2, Loader2, Play, Settings2, Users, Wifi, WifiOff } from 'lucide-react';
import { CATEGORIES } from '../data/categories';
import { DIFFICULTIES, DIFFICULTY_META } from '../data/bank/types';
import { useGroupStore } from '../store/groupStore';
import { useGroupRoom, hostStartGame, hostBroadcastState, leaveGroupRoom } from '../lib/groupRoom';
import { cn } from '../lib/utils';
import { PageHeader } from '../components/PageHeader';

export function GroupPlayPage() {
  useGroupRoom();
  const navigate = useNavigate();
  const connection = useGroupStore((s) => s.connection);
  const phase = useGroupStore((s) => s.phase);
  const roomCode = useGroupStore((s) => s.roomCode);
  const isHost = useGroupStore((s) => s.isHost);
  const playerName = useGroupStore((s) => s.playerName);
  const players = useGroupStore((s) => s.players);
  const settings = useGroupStore((s) => s.settings);
  const error = useGroupStore((s) => s.error);
  const setPlayerName = useGroupStore((s) => s.setPlayerName);
  const setSettings = useGroupStore((s) => s.setSettings);
  const createRoom = useGroupStore((s) => s.createRoom);
  const joinRoom = useGroupStore((s) => s.joinRoom);

  const [joinCode, setJoinCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState('');

  const inRoom = Boolean(roomCode);

  const shareLink = useMemo(() => {
    if (!roomCode) return '';
    const url = new URL(window.location.href);
    url.hash = `/group?room=${roomCode}`;
    return url.toString();
  }, [roomCode]);

  // auto-fill code from invite link
  useEffect(() => {
    try {
      const hash = window.location.hash || '';
      const m = hash.match(/[?&]room=([A-Z0-9]+)/i);
      if (m && !useGroupStore.getState().roomCode) {
        setJoinCode(m[1].toUpperCase());
      }
    } catch { /* ignore */ }
  }, []);

  useEffect(() => {
    if (phase === 'playing' && roomCode) {
      navigate('/group/game', { replace: true });
    }
  }, [phase, roomCode, navigate]);

  const handleCreate = () => {
    setLocalError('');
    const code = createRoom();
    setJoinCode(code);
  };

  const handleJoin = () => {
    setLocalError('');
    const code = joinRoom(joinCode);
    if (!code) { setLocalError('Enter a room code.'); return; }
  };

  const handleStart = async () => {
    setBusy(true);
    setLocalError('');
    const err = await hostStartGame();
    setBusy(false);
    if (err) setLocalError(err);
    else navigate('/group/game');
  };

  const copy = async (text: string) => {
    try { await navigator.clipboard.writeText(text); } catch { /* ignore */ }
  };

  return (
    <div>
      <PageHeader
        eyebrow="Group Play"
        title="Play together."
        description="Create a room code and share it, or join a friend's room. Everyone gets the same questions in real time. Works online (peer-to-peer) with no account."
        actions={
          inRoom ? (
            <button type="button" className="btn-secondary" onClick={() => { leaveGroupRoom(); }}>
              <DoorOpen className="h-4 w-4" /> Leave room
            </button>
          ) : (
            <Link to="/play" className="btn-secondary">Back to Play</Link>
          )
        }
      />

      {(error || localError) ? (
        <div className="mb-5 rounded-2xl border border-rose-400/25 bg-rose-500/10 px-4 py-3 text-sm text-rose-200" role="alert">
          {localError || error}
        </div>
      ) : null}

      {!inRoom ? (
        <div className="grid gap-5 lg:grid-cols-2">
          <section className="glass rounded-3xl p-5 sm:p-6">
            <p className="section-label">Your name</p>
            <h2 className="mt-1 text-xl font-bold text-slate-50">How should others see you?</h2>
            <input className="input mt-4" value={playerName} onChange={(e) => setPlayerName(e.target.value)} maxLength={24} placeholder="Your display name" />
            <p className="mt-2 text-xs text-slate-500">Stored only on this device.</p>

            <div className="mt-6 border-t border-slate-800/70 pt-5">
              <p className="section-label">Create a room</p>
              <p className="mt-1 text-sm text-slate-400">You&apos;ll be the host. Share the room code with friends.</p>
              <button type="button" className="btn-primary mt-4" onClick={handleCreate}>
                <Users className="h-4 w-4" /> Create room
              </button>
            </div>
          </section>

          <section className="glass rounded-3xl p-5 sm:p-6">
            <p className="section-label">Join a room</p>
            <h2 className="mt-1 text-xl font-bold text-slate-50">Got a room code?</h2>
            <p className="mt-1 text-sm text-slate-400">Enter the 6-character code from the host.</p>
            <div className="mt-4 flex gap-3">
              <input className="input font-mono uppercase tracking-[0.2em]" value={joinCode} onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8))} placeholder="ABC123" maxLength={8} />
              <button type="button" className="btn-primary" onClick={handleJoin} disabled={!joinCode.trim()}>
                <Link2 className="h-4 w-4" /> Join
              </button>
            </div>

            <div className="mt-6 rounded-2xl border border-slate-800/70 bg-slate-900/30 p-4">
              <p className="text-sm font-semibold text-slate-100">How it works</p>
              <ul className="mt-2 space-y-1.5 text-xs leading-relaxed text-slate-400">
                <li>• Online room by code (no account, no game server to set up).</li>
                <li>• Everyone must have CodeVault open to join.</li>
                <li>• Host picks the quiz settings; everyone plays the same questions.</li>
                <li>• Best for sharing a code with friends over chat. Not Bluetooth.</li>
              </ul>
            </div>
          </section>
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[1.1fr_0.9fr]">
          <section className="glass rounded-3xl p-5 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="section-label">Room lobby</p>
                <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-slate-50">
                  Code: <span className="font-mono text-cyan-300">{roomCode}</span>
                </h2>
                <p className="mt-1 text-sm text-slate-400">Share this code so others can join.</p>
              </div>
              <div className={cn('inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-semibold',
                connection === 'connected' ? 'border-emerald-400/25 bg-emerald-400/10 text-emerald-200' :
                connection === 'error' ? 'border-rose-400/25 bg-rose-500/10 text-rose-200' :
                'border-amber-400/25 bg-amber-400/10 text-amber-200')}>
                {connection === 'connected' ? <Wifi className="h-3.5 w-3.5" /> : connection === 'error' ? <WifiOff className="h-3.5 w-3.5" /> : <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {connection === 'connected' ? 'Connected' : connection === 'error' ? 'Connection issue' : 'Connecting...'}
              </div>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              <button type="button" className="btn-secondary btn-sm" onClick={() => void copy(roomCode)}><Copy className="h-3.5 w-3.5" /> Copy code</button>
              <button type="button" className="btn-secondary btn-sm" onClick={() => void copy(shareLink)}><Link2 className="h-3.5 w-3.5" /> Copy invite link</button>
            </div>

            <div className="mt-6">
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold text-slate-100">Players ({players.length})</p>
                <span className="text-xs text-slate-500">{isHost ? 'You are the host' : 'Waiting for host to start'}</span>
              </div>
              <div className="mt-3 space-y-2">
                {players.map((p) => (
                  <div key={p.id} className="flex items-center justify-between rounded-2xl border border-slate-800/70 bg-slate-900/35 px-4 py-3">
                    <div className="flex items-center gap-3">
                      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-cyan-400/10 text-sm font-bold text-cyan-200">
                        {p.name.slice(0, 1).toUpperCase()}
                      </div>
                      <div>
                        <p className="text-sm font-semibold text-slate-100">{p.name} {p.id === useGroupStore.getState().selfId ? <span className="text-slate-500">(you)</span> : null}</p>
                        <p className="text-[11px] text-slate-500">{p.isHost ? 'Host' : 'Player'}</p>
                      </div>
                    </div>
                    <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" aria-label="present" />
                  </div>
                ))}
                {players.length === 0 ? <p className="text-sm text-slate-500">No players yet.</p> : null}
              </div>
            </div>
          </section>

          <section className="glass rounded-3xl p-5 sm:p-6">
            <div className="flex items-center gap-2">
              <Settings2 className="h-4 w-4 text-cyan-300" />
              <p className="section-label">Match settings</p>
            </div>
            <h2 className="mt-1 text-xl font-bold text-slate-50">Quiz setup</h2>
            <p className="mt-1 text-sm text-slate-400">{isHost ? 'Choose what everyone will play.' : 'The host controls these settings.'}</p>

            <div className="mt-5 space-y-4">
              <label>
                <span className="label">Room title</span>
                <input className="input" value={settings.title} disabled={!isHost} onChange={(e) => { setSettings({ title: e.target.value }); hostBroadcastState(); }} maxLength={40} />
              </label>
              <label>
                <span className="label">Domain</span>
                <select className="input" value={settings.category} disabled={!isHost} onChange={(e) => { setSettings({ category: e.target.value }); hostBroadcastState(); }}>
                  <option value="all">All domains</option>
                  {CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </label>
              <label>
                <span className="label">Difficulty</span>
                <select className="input" value={settings.difficulty} disabled={!isHost} onChange={(e) => { setSettings({ difficulty: e.target.value }); hostBroadcastState(); }}>
                  <option value="all">Any difficulty</option>
                  {DIFFICULTIES.map((d) => <option key={d} value={d}>{DIFFICULTY_META[d].label}</option>)}
                </select>
              </label>
              <label>
                <span className="label">Questions</span>
                <select className="input" value={settings.count} disabled={!isHost} onChange={(e) => { setSettings({ count: Number(e.target.value) }); hostBroadcastState(); }}>
                  {[5, 10, 15, 20].map((n) => <option key={n} value={n}>{n} questions</option>)}
                </select>
              </label>
            </div>

            <div className="mt-6 border-t border-slate-800/70 pt-5">
              {isHost ? (
                <button type="button" className="btn-primary w-full" onClick={() => void handleStart()} disabled={!players.length || busy}>
                  {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
                  {busy ? 'Starting...' : 'Start group game'}
                </button>
              ) : (
                <div className="rounded-2xl border border-slate-800/70 bg-slate-900/30 px-4 py-3 text-sm text-slate-400">
                  <div className="flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin text-cyan-300" /> Waiting for the host to start the game...</div>
                </div>
              )}
              <p className="mt-3 text-[11px] leading-relaxed text-slate-500">Tip: this uses a lightweight public relay for room messages (no account). Some networks may block it; if players can&apos;t connect, try the same Wi-Fi or a different network.</p>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
