import {
  ArmyCommand,
  BiomeId,
  MultiplayerRuleset,
  OrderUnitType,
  SkinId,
  SpellId,
} from '../types/game';

export type MultiplayerGuestAction =
  | { type: 'train'; unit: OrderUnitType }
  | { type: 'cancel'; unit: OrderUnitType }
  | { type: 'command'; cmd: ArmyCommand }
  | { type: 'spell'; spell: SpellId }
  | { type: 'control'; unitId: number | null };

export interface MultiplayerStartPayload {
  biome: BiomeId;
  ruleset: MultiplayerRuleset;
  hostName: string;
  guestName: string;
  hostSkin: SkinId;
  guestSkin: SkinId;
}

export type MultiplayerPacket =
  | { k: 'sys_queued'; pos: number; ruleset: string }
  | { k: 'sys_hosted'; roomId: string }
  | { k: 'sys_paired'; role: 'host' | 'guest'; roomId: string }
  | { k: 'sys_peer_left' }
  | { k: 'sys_err'; msg: string }
  | { k: 'ka' }
  | { k: 'ka_ack' }
  | { k: 'h'; n: string; s: SkinId; tok?: string } // hello
  | { k: 'w'; n: string; b: BiomeId; r: MultiplayerRuleset; s: SkinId } // welcome
  | { k: 'st'; p: MultiplayerStartPayload } // start
  | { k: 'a'; q: number; a: MultiplayerGuestAction } // sequenced action
  | { k: 'ak'; q: number } // action ack
  | { k: 'ui'; d: number[] } // low-latency latest-state guest UC input
  | { k: 'sn'; d: unknown } // compressed snapshot / delta
  | { k: 'rk' } // request keyframe
  | { k: 'pg'; t: number } // ping
  | { k: 'po'; t: number } // pong
  | { k: 'en'; hw: boolean }; // battle_end

export type MpConnectionStatus =
  | 'idle'
  | 'connecting'
  | 'matching'
  | 'matched'
  | 'waiting'
  | 'connected'
  | 'playing'
  | 'reconnecting'
  | 'error'
  | 'disconnected';

export type NetQuality = 'good' | 'fair' | 'poor';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const MAX_BUFFERED_BYTES = 32768; // 32KB WebSocket backpressure guard
const FALLBACK_RELAY_WS = 'wss://swl-pvp-relay.wusui1325.workers.dev/ws';

function getRelayWsBaseUrl(): string {
  try {
    const loc = window.location;
    if (loc.hostname === 'stickman-war-legacy.wusper.com') {
      return `wss://${loc.host}/api/pvp/ws`;
    }
  } catch {
    // ignore
  }
  return FALLBACK_RELAY_WS;
}

export function generateRoomCode(): string {
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return out;
}

function generateSessionToken(): string {
  let out = '';
  for (let i = 0; i < 10; i++) {
    out += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return out;
}

export function getInviteRoomFromUrl(): string | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const raw = (params.get('room') || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    return raw.length === 6 ? raw : null;
  } catch {
    return null;
  }
}

export function buildInviteUrl(roomCode: string): string {
  const url = new URL(window.location.href);
  url.searchParams.set('room', roomCode);
  return url.toString();
}

export class MultiplayerManager {
  public role: 'host' | 'guest' | null = null;
  public roomCode = '';
  public status: MpConnectionStatus = 'idle';
  public statusMessage = '';
  public peerName = '';
  public peerSkin: SkinId = 'classic';
  public lobbyBiome: BiomeId = 'grass_hills';
  public lobbyRuleset: MultiplayerRuleset = 'classic';
  public isQuickMatch = false;
  public matchSlot = 0;

  // Live network telemetry & poor-network adaptation
  public rttMs = 0;
  public quality: NetQuality = 'good';
  public lastPacketAt = 0;

  private ws: WebSocket | null = null;
  private paired = false;
  private pingTimer: number | null = null;
  private retryTimer: number | null = null;
  private keepaliveTimer: number | null = null;
  private reconnectTimer: number | null = null;
  private matchAutoStartTimer: number | null = null;
  private matchClockTimer: number | null = null;
  private reconnectAttempts = 0;
  private savedLocalName = '';
  private savedLocalSkin: SkinId = 'classic';
  private guestToken = '';
  private matchStartAt = 0;
  private sessionSeq = 0;

  // Reliable sequenced action queue (prevents lost clicks on packet loss / jitter!)
  private nextActionSeq = 1;
  private lastHostHandledSeq = 0;
  private pendingActions = new Map<number, { action: MultiplayerGuestAction; sentAt: number; tries: number }>();

  public onStatusChange?: () => void;
  public onMatchTick?: () => void;
  public onQuickMatchReady?: (payload: MultiplayerStartPayload) => void;
  public onStartMatch?: (payload: MultiplayerStartPayload) => void;
  public onGuestAction?: (action: MultiplayerGuestAction) => void;
  public onGuestUcInput?: (data: number[]) => void;
  public onSnapshot?: (data: unknown) => void;
  public onRequestKeyframe?: () => void;
  public onBattleEnd?: (hostWon: boolean) => void;
  public onDisconnect?: (reason: string) => void;

  private setStatus(status: MpConnectionStatus, msg: string): void {
    this.status = status;
    this.statusMessage = msg;
    this.onStatusChange?.();
  }

  public getMatchElapsedSec(): number {
    if (!this.matchStartAt) return 0;
    return Math.max(0, Math.floor((Date.now() - this.matchStartAt) / 1000));
  }

  /** Adaptive snapshot interval: 20Hz on good (<90ms), 12.5Hz on fair, 6.6Hz on poor network! */
  public getSnapshotIntervalSec(): number {
    if (this.quality === 'poor') return 0.15;
    if (this.quality === 'fair') return 0.08;
    return 0.05;
  }

  /** Adaptive dead-reckoning prediction window for weak-network jitter smoothing */
  public getAdaptiveInterpWindowSec(): number {
    if (this.quality === 'poor') return 0.36;
    if (this.quality === 'fair') return 0.24;
    return 0.16;
  }

  /** Returns true when WebSocket send buffer is congested */
  public isCongested(): boolean {
    return Boolean(this.ws && this.ws.bufferedAmount > MAX_BUFFERED_BYTES);
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.lastPacketAt = performance.now();
    // Fast 350ms retransmit loop for reliable actions on weak/lossy networks
    this.retryTimer = window.setInterval(() => {
      if (!this.ws || this.ws.readyState !== WebSocket.OPEN || !this.paired) return;
      if (this.pendingActions.size === 0) return;
      const now = Date.now();
      for (const [seq, item] of this.pendingActions.entries()) {
        if (now - item.sentAt >= 350) {
          if (item.tries >= 8) {
            this.pendingActions.delete(seq);
          } else {
            item.sentAt = now;
            item.tries++;
            this.send({ k: 'a', q: seq, a: item.action });
          }
        }
      }
    }, 250);
    // 1000ms RTT probe & weak-network stall recovery
    this.pingTimer = window.setInterval(() => {
      if (!this.ws || this.ws.readyState !== WebSocket.OPEN || !this.paired) return;
      this.send({ k: 'pg', t: Date.now() });
      const silentMs = performance.now() - this.lastPacketAt;
      if (silentMs > 2600) {
        this.quality = 'poor';
        if (this.role === 'guest') this.send({ k: 'rk' });
      }
    }, 1000);
  }

  private stopHeartbeat(): void {
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    if (this.retryTimer !== null) {
      window.clearInterval(this.retryTimer);
      this.retryTimer = null;
    }
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private startKeepalive(): void {
    this.stopKeepalive();
    this.keepaliveTimer = window.setInterval(() => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        try {
          this.ws.send('{"k":"ka"}');
        } catch {
          // ignore
        }
      }
    }, 15000);
  }

  private stopKeepalive(): void {
    if (this.keepaliveTimer !== null) {
      window.clearInterval(this.keepaliveTimer);
      this.keepaliveTimer = null;
    }
  }

  private stopMatchTimers(): void {
    if (this.matchAutoStartTimer !== null) {
      window.clearTimeout(this.matchAutoStartTimer);
      this.matchAutoStartTimer = null;
    }
    if (this.matchClockTimer !== null) {
      window.clearInterval(this.matchClockTimer);
      this.matchClockTimer = null;
    }
  }

  private closeWsOnly(): void {
    this.paired = false;
    this.stopKeepalive();
    if (this.ws) {
      const old = this.ws;
      this.ws = null;
      try {
        old.onopen = null;
        old.onmessage = null;
        old.onerror = null;
        old.onclose = null;
        old.close();
      } catch {
        // ignore
      }
    }
  }

  private openSocket(
    session: number,
    query: string,
    onOpenMsg?: string,
    useFallback = false
  ): void {
    if (session !== this.sessionSeq) return;
    this.closeWsOnly();

    const base = useFallback ? FALLBACK_RELAY_WS : getRelayWsBaseUrl();
    const url = `${base}?${query}`;
    let openedOnce = false;

    let ws: WebSocket;
    try {
      ws = new WebSocket(url);
    } catch {
      this.setStatus('error', '無法建立 WebSocket 連線，請檢查網路設定');
      return;
    }
    this.ws = ws;

    ws.onopen = () => {
      if (session !== this.sessionSeq || this.ws !== ws) return;
      openedOnce = true;
      this.reconnectAttempts = 0;
      this.startKeepalive();
      if (onOpenMsg) {
        this.setStatus(this.status, onOpenMsg);
      }
    };

    ws.onmessage = (evt) => {
      if (session !== this.sessionSeq || this.ws !== ws) return;
      if (typeof evt.data !== 'string') return;
      let pkt: MultiplayerPacket;
      try {
        pkt = JSON.parse(evt.data) as MultiplayerPacket;
      } catch {
        return;
      }
      this.handlePacket(session, pkt);
    };

    ws.onerror = () => {
      if (session !== this.sessionSeq || this.ws !== ws) return;
      if (!openedOnce && !useFallback && base !== FALLBACK_RELAY_WS) {
        // Auto-fallback to workers.dev relay if custom domain route had a transient hiccup
        this.openSocket(session, query, onOpenMsg, true);
      }
    };

    ws.onclose = () => {
      if (session !== this.sessionSeq || this.ws !== ws) return;
      this.ws = null;
      this.paired = false;
      this.stopHeartbeat();
      this.stopKeepalive();

      if (this.status === 'error' || this.status === 'idle') return;

      // Auto-reconnect up to 8 times with fast backoff on weak mobile/Wi-Fi networks
      if ((this.status === 'playing' || this.status === 'reconnecting') && this.roomCode && this.role && this.reconnectAttempts < 8) {
        this.reconnectAttempts++;
        this.setStatus('reconnecting', `弱網波動，自動重連中 (${this.reconnectAttempts}/8)...`);
        const reconnectQuery =
          this.role === 'host'
            ? `mode=host&code=${encodeURIComponent(this.roomCode)}`
            : `mode=join&code=${encodeURIComponent(this.roomCode)}`;
        const backoffMs = Math.min(3200, 700 + this.reconnectAttempts * 350);
        this.reconnectTimer = window.setTimeout(() => {
          this.openSocket(session, reconnectQuery);
        }, backoffMs);
        return;
      }

      if (this.status === 'matching' && this.reconnectAttempts < 3) {
        this.reconnectAttempts++;
        this.setStatus('matching', '連線中斷，正在重新進入配對佇列...');
        this.reconnectTimer = window.setTimeout(() => {
          this.openSocket(session, `mode=match&ruleset=${encodeURIComponent(this.lobbyRuleset)}`);
        }, 1200);
        return;
      }

      this.setStatus('disconnected', '與伺服器失去連線');
      this.onDisconnect?.('與對手斷開連線');
    };
  }

  /**
   * Instant Server-Side 1v1 Quick Matchmaking over Cloudflare Durable Objects WebSocket.
   * Zero WebRTC NAT failures, zero PeerJS ghost slots, works on all mobile/WiFi networks.
   */
  public startQuickMatch(
    playerName: string,
    biome: BiomeId,
    ruleset: MultiplayerRuleset,
    skin: SkinId
  ): void {
    this.destroy();
    const session = ++this.sessionSeq;
    this.isQuickMatch = true;
    this.savedLocalName = (playerName || '秩序指揮官').trim().slice(0, 14);
    this.savedLocalSkin = skin;
    this.lobbyBiome = biome;
    this.lobbyRuleset = ruleset;
    this.guestToken = generateSessionToken();
    this.matchStartAt = Date.now();
    this.matchSlot = 0;

    this.matchClockTimer = window.setInterval(() => {
      if (this.status === 'matching') this.onMatchTick?.();
    }, 1000);

    this.setStatus('matching', '正在連線全球配對伺服器...');
    this.openSocket(session, `mode=match&ruleset=${encodeURIComponent(ruleset)}`);
  }

  public hostRoom(
    hostName: string,
    biome: BiomeId,
    ruleset: MultiplayerRuleset,
    hostSkin: SkinId
  ): void {
    this.destroy();
    const session = ++this.sessionSeq;
    this.isQuickMatch = false;
    this.role = 'host';
    this.roomCode = generateRoomCode();
    this.savedLocalName = (hostName || '秩序指揮官').trim().slice(0, 14);
    this.savedLocalSkin = hostSkin;
    this.lobbyBiome = biome;
    this.lobbyRuleset = ruleset;
    this.peerName = '';
    this.lastHostHandledSeq = 0;
    this.setStatus('connecting', '正在建立房間...');
    this.openSocket(session, `mode=host&code=${encodeURIComponent(this.roomCode)}`);
  }

  public joinRoom(roomCodeRaw: string, guestName: string, guestSkin: SkinId): void {
    const code = roomCodeRaw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length !== 6) {
      this.setStatus('error', '請輸入 6 碼房間代碼');
      return;
    }
    this.destroy();
    const session = ++this.sessionSeq;
    this.isQuickMatch = false;
    this.role = 'guest';
    this.roomCode = code;
    this.savedLocalName = (guestName || '紅方指揮官').trim().slice(0, 14);
    this.savedLocalSkin = guestSkin;
    this.guestToken = generateSessionToken();
    this.reconnectAttempts = 0;
    this.peerName = '';
    this.setStatus('connecting', `正在連線至房間 ${code}...`);
    this.openSocket(session, `mode=join&code=${encodeURIComponent(code)}`);
  }

  public sendStartMatch(payload: MultiplayerStartPayload): void {
    this.status = 'playing';
    this.lastHostHandledSeq = 0;
    this.send({ k: 'st', p: payload });
    this.onStatusChange?.();
  }

  public sendGuestAction(action: MultiplayerGuestAction): void {
    const seq = this.nextActionSeq++;
    this.pendingActions.set(seq, { action, sentAt: Date.now(), tries: 1 });
    this.send({ k: 'a', q: seq, a: action });
  }

  /** Low-latency unreliable latest-state UC input packet (bypasses reliable queue to minimize latency) */
  public sendGuestUcInput(data: number[]): void {
    if (this.isCongested()) return;
    this.send({ k: 'ui', d: data });
  }

  public sendSnapshot(data: unknown, force = false): void {
    if (!force && this.isCongested()) return;
    this.send({ k: 'sn', d: data });
  }

  public sendBattleEnd(hostWon: boolean): void {
    this.send({ k: 'en', hw: hostWon });
  }

  private send(pkt: MultiplayerPacket): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify(pkt));
      } catch {
        // Ignore transient errors
      }
    }
  }

  private handlePacket(session: number, pkt: MultiplayerPacket): void {
    if (!pkt || typeof pkt !== 'object') return;
    if (pkt.k === 'ka_ack') return;

    this.lastPacketAt = performance.now();

    // ---- Server-side Lobby Control Packets ----
    if (pkt.k === 'sys_queued') {
      this.matchSlot = Math.max(0, (pkt.pos || 1) - 1);
      this.setStatus('matching', `已進入全球即時配對佇列，正在等待同規則對手...`);
      return;
    }
    if (pkt.k === 'sys_hosted') {
      this.roomCode = pkt.roomId;
      this.setStatus('waiting', `房間已建立，等待對手加入（代碼 ${this.roomCode}）`);
      return;
    }
    if (pkt.k === 'sys_err') {
      this.setStatus('error', pkt.msg || '連線失敗');
      this.closeWsOnly();
      return;
    }
    if (pkt.k === 'sys_paired') {
      this.paired = true;
      this.role = pkt.role;
      this.roomCode = pkt.roomId;
      this.startHeartbeat();

      if (this.role === 'host') {
        this.send({
          k: 'w',
          n: this.savedLocalName,
          b: this.lobbyBiome,
          r: this.lobbyRuleset,
          s: this.savedLocalSkin,
        });
        if (this.status === 'playing' || this.status === 'reconnecting') {
          this.status = 'playing';
          this.onRequestKeyframe?.();
          this.onStatusChange?.();
        } else if (!this.isQuickMatch) {
          this.setStatus('connected', '對手已連線，準備開戰');
        }
      } else {
        this.send({
          k: 'h',
          n: this.savedLocalName,
          s: this.savedLocalSkin,
          tok: this.guestToken,
        });
        if (this.status === 'playing' || this.status === 'reconnecting') {
          this.status = 'playing';
          this.send({ k: 'rk' });
          this.onStatusChange?.();
        } else if (!this.isQuickMatch) {
          this.setStatus('connected', `已連線房間 ${this.roomCode}，等待房主開始對戰...`);
        }
      }
      return;
    }
    if (pkt.k === 'sys_peer_left') {
      this.paired = false;
      this.stopHeartbeat();
      if (this.status === 'playing') {
        this.setStatus('reconnecting', '對手斷線，等待重新連線...');
        this.onDisconnect?.('對手已離線');
      } else if (this.isQuickMatch) {
        if (this.matchAutoStartTimer !== null) {
          window.clearTimeout(this.matchAutoStartTimer);
          this.matchAutoStartTimer = null;
        }
        this.peerName = '';
        this.setStatus('matching', '對手離開，重新進入配對佇列...');
        this.openSocket(session, `mode=match&ruleset=${encodeURIComponent(this.lobbyRuleset)}`);
      } else if (this.role === 'host') {
        this.peerName = '';
        this.setStatus('waiting', `對手已離開，等待新對手加入（${this.roomCode}）`);
      } else {
        this.setStatus('disconnected', '房主已關閉房間');
        this.onDisconnect?.('房主已離開房間');
      }
      return;
    }

    // ---- Game Protocol Packets ----
    if (pkt.k === 'pg') {
      this.send({ k: 'po', t: pkt.t });
    } else if (pkt.k === 'po') {
      const sample = Math.max(1, Date.now() - pkt.t);
      this.rttMs = this.rttMs === 0 ? sample : Math.round(this.rttMs * 0.65 + sample * 0.35);
      this.quality = this.rttMs < 95 ? 'good' : this.rttMs < 220 ? 'fair' : 'poor';
    } else if (pkt.k === 'h') {
      this.peerName = pkt.n || '紅方指揮官';
      this.peerSkin = pkt.s || 'classic';
      if (this.isQuickMatch && (this.status === 'matching' || this.status === 'connecting' || this.status === 'matched')) {
        if (this.matchClockTimer !== null) {
          window.clearInterval(this.matchClockTimer);
          this.matchClockTimer = null;
        }
        if (this.matchAutoStartTimer !== null) {
          window.clearTimeout(this.matchAutoStartTimer);
          this.matchAutoStartTimer = null;
        }
        this.setStatus('matched', `配對成功！對手「${this.peerName}」，即將自動開戰...`);
        this.matchAutoStartTimer = window.setTimeout(() => {
          this.matchAutoStartTimer = null;
          if (session !== this.sessionSeq || this.status !== 'matched') return;
          this.onQuickMatchReady?.({
            biome: this.lobbyBiome,
            ruleset: this.lobbyRuleset,
            hostName: this.savedLocalName,
            guestName: this.peerName,
            hostSkin: this.savedLocalSkin,
            guestSkin: this.peerSkin,
          });
        }, 700);
      } else if (this.status !== 'playing') {
        this.setStatus('connected', `對手「${this.peerName}」已加入房間`);
      }
    } else if (pkt.k === 'w') {
      this.peerName = pkt.n || '秩序指揮官';
      this.peerSkin = pkt.s || 'classic';
      this.lobbyBiome = pkt.b;
      this.lobbyRuleset = pkt.r;
      if (this.isQuickMatch && (this.status === 'matching' || this.status === 'connecting')) {
        if (this.matchClockTimer !== null) {
          window.clearInterval(this.matchClockTimer);
          this.matchClockTimer = null;
        }
        this.setStatus('matched', `配對成功！對手「${this.peerName}」，即將自動開戰...`);
      } else if (this.status !== 'playing') {
        this.setStatus('connected', `已加入「${this.peerName}」的房間，等待房主開戰...`);
      }
    } else if (pkt.k === 'st') {
      this.status = 'playing';
      this.pendingActions.clear();
      this.onStartMatch?.(pkt.p);
    } else if (pkt.k === 'a') {
      this.send({ k: 'ak', q: pkt.q });
      if (pkt.q > this.lastHostHandledSeq) {
        this.lastHostHandledSeq = pkt.q;
        this.onGuestAction?.(pkt.a);
      }
    } else if (pkt.k === 'ak') {
      this.pendingActions.delete(pkt.q);
    } else if (pkt.k === 'ui') {
      if (Array.isArray(pkt.d)) this.onGuestUcInput?.(pkt.d);
    } else if (pkt.k === 'sn') {
      this.onSnapshot?.(pkt.d);
    } else if (pkt.k === 'rk') {
      this.onRequestKeyframe?.();
    } else if (pkt.k === 'en') {
      this.onBattleEnd?.(pkt.hw);
    }
  }

  public destroy(): void {
    this.sessionSeq++;
    this.stopHeartbeat();
    this.stopKeepalive();
    this.stopMatchTimers();
    this.pendingActions.clear();
    this.closeWsOnly();
    this.role = null;
    this.roomCode = '';
    this.peerName = '';
    this.isQuickMatch = false;
    this.matchStartAt = 0;
    this.rttMs = 0;
    this.quality = 'good';
    this.status = 'idle';
    this.statusMessage = '';
  }
}
