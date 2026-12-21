export interface Env {
  PVP_LOBBY: DurableObjectNamespace;
}

interface ClientMeta {
  ws: WebSocket;
  mode: 'match' | 'host' | 'join';
  ruleset: string;
  roomId: string;
  role: 'host' | 'guest' | 'none';
  joinedAt: number;
}

interface RoomState {
  id: string;
  host: ClientMeta | null;
  guest: ClientMeta | null;
  isQuickMatch: boolean;
  createdAt: number;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const corsHeaders = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': '*',
    };

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders });
    }

    if (url.pathname.endsWith('/health')) {
      const id = env.PVP_LOBBY.idFromName('global-pvp-lobby-v1');
      const stub = env.PVP_LOBBY.get(id);
      const res = await stub.fetch(new Request('https://lobby/stats'));
      const data = await res.text();
      return new Response(data, {
        status: 200,
        headers: { 'Content-Type': 'application/json', ...corsHeaders },
      });
    }

    if (request.headers.get('Upgrade')?.toLowerCase() === 'websocket') {
      const id = env.PVP_LOBBY.idFromName('global-pvp-lobby-v1');
      const stub = env.PVP_LOBBY.get(id);
      return stub.fetch(request);
    }

    return new Response(
      JSON.stringify({ ok: true, service: 'swl-pvp-relay', ws: true }),
      { status: 200, headers: { 'Content-Type': 'application/json', ...corsHeaders } }
    );
  },
};

export class PvpLobbyDO {
  private queues = new Map<string, ClientMeta[]>();
  private rooms = new Map<string, RoomState>();
  private clients = new Map<WebSocket, ClientMeta>();

  constructor(private state: DurableObjectState) {}

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/stats') {
      const qStats: Record<string, number> = {};
      for (const [k, list] of this.queues.entries()) {
        const alive = list.filter((c) => c.ws.readyState === 1);
        this.queues.set(k, alive);
        qStats[k] = alive.length;
      }
      return new Response(
        JSON.stringify({
          ok: true,
          queues: qStats,
          rooms: this.rooms.size,
          clients: this.clients.size,
        }),
        { headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
      return new Response('Expected WebSocket', { status: 426 });
    }

    const pair = new WebSocketPair();
    const [clientWs, serverWs] = Object.values(pair);
    serverWs.accept();

    const mode = (url.searchParams.get('mode') || 'match') as 'match' | 'host' | 'join';
    const ruleset = (url.searchParams.get('ruleset') || 'classic').slice(0, 24);
    const code = (url.searchParams.get('code') || '').toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 24);

    const meta: ClientMeta = {
      ws: serverWs,
      mode,
      ruleset,
      roomId: code,
      role: 'none',
      joinedAt: Date.now(),
    };
    this.clients.set(serverWs, meta);

    serverWs.addEventListener('message', (evt) => {
      this.handleMessage(meta, evt.data);
    });

    const cleanup = () => {
      this.handleDisconnect(meta);
    };
    serverWs.addEventListener('close', cleanup);
    serverWs.addEventListener('error', cleanup);

    if (mode === 'match') {
      this.enqueueQuickMatch(meta);
    } else if (mode === 'host') {
      this.createCustomRoom(meta, code);
    } else if (mode === 'join') {
      this.joinCustomRoom(meta, code);
    }

    return new Response(null, { status: 101, webSocket: clientWs });
  }

  private safeSend(ws: WebSocket | null | undefined, data: unknown): boolean {
    if (!ws || ws.readyState !== 1) return false;
    try {
      ws.send(typeof data === 'string' ? data : JSON.stringify(data));
      return true;
    } catch {
      return false;
    }
  }

  private enqueueQuickMatch(meta: ClientMeta): void {
    const q = (this.queues.get(meta.ruleset) || []).filter(
      (c) => c.ws !== meta.ws && c.ws.readyState === 1 && c.roomId === ''
    );

    // Pop the first live waiting opponent in the same ruleset!
    while (q.length > 0) {
      const opp = q.shift()!;
      if (opp.ws.readyState !== 1) continue;

      const roomId = `MM-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
      opp.roomId = roomId;
      opp.role = 'host';
      meta.roomId = roomId;
      meta.role = 'guest';

      const room: RoomState = {
        id: roomId,
        host: opp,
        guest: meta,
        isQuickMatch: true,
        createdAt: Date.now(),
      };
      this.rooms.set(roomId, room);
      this.queues.set(meta.ruleset, q);

      // Notify BOTH players instantaneously!
      this.safeSend(opp.ws, { k: 'sys_paired', role: 'host', roomId });
      this.safeSend(meta.ws, { k: 'sys_paired', role: 'guest', roomId });
      return;
    }

    // No opponent waiting yet -> enter queue
    meta.roomId = '';
    meta.role = 'none';
    q.push(meta);
    this.queues.set(meta.ruleset, q);
    this.safeSend(meta.ws, { k: 'sys_queued', pos: q.length, ruleset: meta.ruleset });
  }

  private createCustomRoom(meta: ClientMeta, code: string): void {
    if (!code) {
      this.safeSend(meta.ws, { k: 'sys_err', msg: '無效的房間代碼' });
      try { meta.ws.close(1008, 'Invalid code'); } catch {}
      return;
    }
    const existing = this.rooms.get(code);
    if (existing && existing.host && existing.host.ws.readyState === 1) {
      // Allow host reconnect if same code, else close old stale host
      try { existing.host.ws.close(1000, 'Replaced'); } catch {}
    }

    meta.roomId = code;
    meta.role = 'host';
    const room: RoomState = existing
      ? { ...existing, host: meta }
      : { id: code, host: meta, guest: null, isQuickMatch: false, createdAt: Date.now() };
    this.rooms.set(code, room);

    this.safeSend(meta.ws, { k: 'sys_hosted', roomId: code });

    // If guest was already waiting/reconnecting in this room, pair immediately
    if (room.guest && room.guest.ws.readyState === 1) {
      this.safeSend(meta.ws, { k: 'sys_paired', role: 'host', roomId: code });
      this.safeSend(room.guest.ws, { k: 'sys_paired', role: 'guest', roomId: code });
    }
  }

  private joinCustomRoom(meta: ClientMeta, code: string): void {
    const room = this.rooms.get(code);
    if (!room || !room.host || room.host.ws.readyState !== 1) {
      this.safeSend(meta.ws, { k: 'sys_err', msg: `找不到房間 ${code}，請確認代碼或房主是否在線` });
      try { meta.ws.close(1008, 'Room not found'); } catch {}
      return;
    }
    if (room.guest && room.guest.ws !== meta.ws && room.guest.ws.readyState === 1) {
      this.safeSend(meta.ws, { k: 'sys_err', msg: `房間 ${code} 已滿員` });
      try { meta.ws.close(1008, 'Room full'); } catch {}
      return;
    }

    meta.roomId = code;
    meta.role = 'guest';
    room.guest = meta;

    this.safeSend(room.host.ws, { k: 'sys_paired', role: 'host', roomId: code });
    this.safeSend(meta.ws, { k: 'sys_paired', role: 'guest', roomId: code });
  }

  private handleMessage(meta: ClientMeta, data: string | ArrayBuffer): void {
    if (typeof data === 'string') {
      // Fast keepalive ping from client so Cloudflare WS never idles out
      if (data === '{"k":"ka"}' || data === 'ka') {
        this.safeSend(meta.ws, { k: 'ka_ack' });
        return;
      }
    }
    if (!meta.roomId) return;
    const room = this.rooms.get(meta.roomId);
    if (!room) return;
    const peer = meta.role === 'host' ? room.guest : room.host;
    if (peer && peer.ws.readyState === 1) {
      try {
        peer.ws.send(data);
      } catch {
        // Ignore broken pipe; close listener will clean up
      }
    }
  }

  private handleDisconnect(meta: ClientMeta): void {
    if (!this.clients.has(meta.ws)) return;
    this.clients.delete(meta.ws);

    // Remove from quick-match queue if still waiting
    const q = this.queues.get(meta.ruleset);
    if (q) {
      const filtered = q.filter((c) => c.ws !== meta.ws && c.ws.readyState === 1);
      if (filtered.length > 0) this.queues.set(meta.ruleset, filtered);
      else this.queues.delete(meta.ruleset);
    }

    // Notify peer if inside a room
    if (meta.roomId) {
      const room = this.rooms.get(meta.roomId);
      if (room) {
        if (room.host?.ws === meta.ws) {
          room.host = null;
          if (room.guest && room.guest.ws.readyState === 1) {
            this.safeSend(room.guest.ws, { k: 'sys_peer_left' });
          }
        } else if (room.guest?.ws === meta.ws) {
          room.guest = null;
          if (room.host && room.host.ws.readyState === 1) {
            this.safeSend(room.host.ws, { k: 'sys_peer_left' });
          }
        }
        if (!room.host && !room.guest) {
          this.rooms.delete(meta.roomId);
        }
      }
    }
  }
}
