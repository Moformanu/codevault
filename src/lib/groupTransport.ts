/**
 * Minimal no-dependency room transport using public Nostr relays as a message bus.
 * This is not perfect P2P; messages are relayed via public WebSocket relays.
 * Good enough for small trivia rooms (tiny JSON payloads).
 */
export type RoomMessageHandler = (msg: any, fromPeerId: string) => void;

interface RelaySocket {
  url: string;
  ws: WebSocket | null;
  ready: boolean;
  queue: string[];
}

const RELAYS = [
  'wss://relay.snort.social',
  'wss://nos.lol',
  'wss://relay.damus.io',
];

function uid(): string {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

export class NostrRoomTransport {
  private roomCode: string;
  private selfId: string;
  private relays: RelaySocket[] = [];
  private subId: string;
  private handlers: RoomMessageHandler[] = [];
  private peerJoinHandlers: Array<(peerId: string) => void> = [];
  private closed = false;
  private seen = new Set<string>();

  constructor(roomCode: string, selfId: string) {
    this.roomCode = roomCode;
    this.selfId = selfId;
    this.subId = 'cv' + Math.random().toString(36).slice(2, 10);
  }

  onMessage(handler: RoomMessageHandler) { this.handlers.push(handler); }
  onPeerJoin(handler: (peerId: string) => void) { this.peerJoinHandlers.push(handler); }

  connect() {
    this.relays = RELAYS.map((url) => ({ url, ws: null, ready: false, queue: [] as string[] }));
    for (const relay of this.relays) this.openRelay(relay);
  }

  private openRelay(relay: RelaySocket) {
    if (this.closed) return;
    try {
      const ws = new WebSocket(relay.url);
      relay.ws = ws;
      ws.onopen = () => {
        relay.ready = true;
        // subscribe to room messages
        const filter = { kinds: [20001], '#d': [`codevault-${this.roomCode}`], since: Math.floor(Date.now() / 1000) - 60 * 30 };
        ws.send(JSON.stringify(['REQ', this.subId, filter]));
        // flush queue
        for (const msg of relay.queue) ws.send(msg);
        relay.queue = [];
      };
      ws.onmessage = (ev) => {
        try {
          const data = JSON.parse(String(ev.data));
          if (!Array.isArray(data)) return;
          if (data[0] === 'EVENT' && data[2] && typeof data[2] === 'object') {
            const event = data[2];
            if (event.kind !== 20001) return;
            const tags = Array.isArray(event.tags) ? event.tags : [];
            const dTag = tags.find((t: any) => Array.isArray(t) && t[0] === 'd');
            if (!dTag || dTag[1] !== `codevault-${this.roomCode}`) return;
            const id = String(event.id || '');
            if (!id || this.seen.has(id)) return;
            this.seen.add(id);
            if (this.seen.size > 500) {
              const first = this.seen.values().next().value;
              if (first) this.seen.delete(first);
            }
            const content = String(event.content || '');
            let payload: any;
            try { payload = JSON.parse(content); } catch { return; }
            if (!payload || typeof payload !== 'object') return;
            const from = String(payload._from || '');
            if (!from || from === this.selfId) return;
            if (payload._type === '__join') {
              for (const h of this.peerJoinHandlers) h(from);
              return;
            }
            for (const h of this.handlers) h(payload, from);
          }
        } catch { /* ignore */ }
      };
      ws.onclose = () => {
        relay.ready = false;
        relay.ws = null;
        if (!this.closed) setTimeout(() => this.openRelay(relay), 3000);
      };
      ws.onerror = () => { /* onclose will handle */ };
    } catch {
      if (!this.closed) setTimeout(() => this.openRelay(relay), 3000);
    }
  }

  publish(payload: any) {
    if (this.closed) return;
    const body = JSON.stringify({ ...payload, _from: this.selfId, _ts: Date.now() });
    // Nostr ephemeral event (kind 20001)
    const event: any = {
      id: uid() + uid(),
      pubkey: this.selfId.padEnd(64, '0').slice(0, 64),
      created_at: Math.floor(Date.now() / 1000),
      kind: 20001,
      tags: [['d', `codevault-${this.roomCode}`]],
      content: body,
      sig: ''.padEnd(128, '0'),
    };
    const msg = JSON.stringify(['EVENT', event]);
    for (const relay of this.relays) {
      if (relay.ready && relay.ws && relay.ws.readyState === WebSocket.OPEN) {
        try { relay.ws.send(msg); } catch { relay.queue.push(msg); }
      } else {
        relay.queue.push(msg);
        if (relay.queue.length > 50) relay.queue.shift();
      }
    }
  }

  announceJoin() {
    this.publish({ _type: '__join' });
  }

  close() {
    this.closed = true;
    for (const relay of this.relays) {
      try {
        if (relay.ws && relay.ws.readyState === WebSocket.OPEN) {
          relay.ws.send(JSON.stringify(['CLOSE', this.subId]));
          relay.ws.close();
        }
      } catch { /* ignore */ }
      relay.ws = null;
      relay.ready = false;
    }
  }
}
