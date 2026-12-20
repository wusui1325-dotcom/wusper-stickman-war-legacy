import Peer, { DataConnection } from 'peerjs';
import {
  ArmyCommand,
  BiomeId,
  MultiplayerRuleset,
  OrderUnitType,
  SkinId,
} from '../types/game';

export type MultiplayerGuestAction =
  | { type: 'train'; unit: OrderUnitType }
  | { type: 'cancel'; unit: OrderUnitType }
  | { type: 'command'; cmd: ArmyCommand };

export interface MultiplayerStartPayload {
  biome: BiomeId;
  ruleset: MultiplayerRuleset;
  hostName: string;
  guestName: string;
  hostSkin: SkinId;
  guestSkin: SkinId;
}

export type MultiplayerPacket =
  | { k: 'h'; n: string; s: SkinId } // hello
  | { k: 'w'; n: string; b: BiomeId; r: MultiplayerRuleset; s: SkinId } // welcome
  | { k: 'st'; p: MultiplayerStartPayload } // start
  | { k: 'a'; q: number; a: MultiplayerGuestAction } // sequenced action
  | { k: 'ak'; q: number } // action ack
  | { k: 'sn'; d: unknown } // compressed snapshot / delta
  | { k: 'rk' } // request keyframe
  | { k: 'pg'; t: number } // ping
  | { k: 'po'; t: number } // pong
  | { k: 'en'; hw: boolean }; // battle_end

export type MpConnectionStatus =
  | 'idle'
  | 'connecting'
  | 'waiting'
  | 'connected'
  | 'playing'
  | 'reconnecting'
  | 'error'
  | 'disconnected';

export type NetQuality = 'good' | 'fair' | 'poor';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const PEER_PREFIX = 'swl-pvp-';
const MAX_BUFFERED_BYTES = 16384; // 16KB congestion backpressure guard

export function generateRoomCode(): string {
  let out = '';
  for (let i = 0; i < 6; i++) {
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

  // Live network telemetry & poor-network adaptation
  public rttMs = 0;
  public quality: NetQuality = 'good';
  public lastPacketAt = 0;

  private peer: Peer | null = null;
  private conn: DataConnection | null = null;
  private pingTimer: number | null = null;
  private retryTimer: number | null = null;
  private reconnectTimer: number | null = null;
  private reconnectAttempts = 0;
  private savedGuestName = '';
  private savedGuestSkin: SkinId = 'classic';

  // Reliable sequenced action queue (prevents lost clicks on packet loss / jitter!)
  private nextActionSeq = 1;
  private lastHostHandledSeq = 0;
  private pendingActions = new Map<number, { action: MultiplayerGuestAction; sentAt: number; tries: number }>();

  public onStatusChange?: () => void;
  public onStartMatch?: (payload: MultiplayerStartPayload) => void;
  public onGuestAction?: (action: MultiplayerGuestAction) => void;
  public onSnapshot?: (data: unknown) => void;
  public onRequestKeyframe?: () => void;
  public onBattleEnd?: (hostWon: boolean) => void;
  public onDisconnect?: (reason: string) => void;

  private setStatus(status: MpConnectionStatus, msg: string): void {
    this.status = status;
    this.statusMessage = msg;
    this.onStatusChange?.();
  }

  /** Adaptive snapshot interval: 16Hz on good, 10Hz on fair, 6Hz on poor network! */
  public getSnapshotIntervalSec(): number {
    if (this.quality === 'poor') return 0.166;
    if (this.quality === 'fair') return 0.10;
    return 0.062;
  }

  /** Returns true when WebRTC DataChannel send buffer is congested (skip frame to avoid lag buildup) */
  public isCongested(): boolean {
    const dc = (this.conn as any)?.dataChannel as RTCDataChannel | undefined;
    return Boolean(dc && dc.bufferedAmount > MAX_BUFFERED_BYTES);
  }

  private startHeartbeat(): void {
    this.stopHeartbeat();
    this.lastPacketAt = performance.now();
    this.pingTimer = window.setInterval(() => {
      if (!this.conn || !this.conn.open) return;
      this.send({ k: 'pg', t: Date.now() });
      // Resend unacked actions if >600ms elapsed (poor network protection)
      const now = Date.now();
      for (const [seq, item] of this.pendingActions.entries()) {
        if (now - item.sentAt >= 600) {
          if (item.tries >= 5) {
            this.pendingActions.delete(seq);
          } else {
            item.sentAt = now;
            item.tries++;
            this.send({ k: 'a', q: seq, a: item.action });
          }
        }
      }
      // Detect silent stall (>3.2s without any packet -> degrade quality & ask Host for Keyframe)
      const silentMs = performance.now() - this.lastPacketAt;
      if (silentMs > 3200) {
        this.quality = 'poor';
        if (this.role === 'guest') this.send({ k: 'rk' });
      }
    }, 1200);
  }

  private stopHeartbeat(): void {
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    if (this.retryTimer !== null) {
      window.clearTimeout(this.retryTimer);
      this.retryTimer = null;
    }
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  public hostRoom(
    hostName: string,
    biome: BiomeId,
    ruleset: MultiplayerRuleset,
    hostSkin: SkinId
  ): void {
    this.destroy();
    this.role = 'host';
    this.roomCode = generateRoomCode();
    this.lobbyBiome = biome;
    this.lobbyRuleset = ruleset;
    this.peerName = '';
    this.lastHostHandledSeq = 0;
    this.setStatus('connecting', '正在建立房間...');

    const peer = new Peer(`${PEER_PREFIX}${this.roomCode}`, {
      config: {
        iceServers: [
          { urls: 'stun:stun.l.google.com:19302' },
          { urls: 'stun:stun1.l.google.com:19302' },
          { urls: 'stun:stun2.l.google.com:19302' },
        ],
      },
    });
    this.peer = peer;

    peer.on('open', () => {
      this.setStatus('waiting', `房間已建立，等待對手加入（代碼 ${this.roomCode}）`);
    });

    peer.on('connection', (conn) => {
      if (this.conn && this.conn.open) {
        conn.close();
        return;
      }
      this.conn = conn;
      conn.on('open', () => {
        this.startHeartbeat();
        this.send({
          k: 'w',
          n: hostName,
          b: this.lobbyBiome,
          r: this.lobbyRuleset,
          s: hostSkin,
        });
        if (this.status === 'playing') {
          // Guest reconnected mid-match: push fresh full keyframe immediately!
          this.onRequestKeyframe?.();
        } else {
          this.setStatus('connected', '對手已連線，準備開戰');
        }
      });
      conn.on('data', (raw) => this.handlePacket(raw as MultiplayerPacket));
      conn.on('close', () => {
        this.conn = null;
        this.stopHeartbeat();
        if (this.status === 'playing') {
          this.setStatus('reconnecting', '對手網路中斷，等待重新連線...');
          this.onDisconnect?.('對手網路不穩，等待重連...');
        } else {
          this.peerName = '';
          this.setStatus('waiting', `對手已離開，等待新對手加入（${this.roomCode}）`);
        }
      });
      conn.on('error', () => {
        this.setStatus('error', '連線發生錯誤');
      });
    });

    peer.on('error', (err) => {
      this.setStatus('error', `連線伺服器錯誤：${err.type || err.message}`);
    });
  }

  public joinRoom(roomCodeRaw: string, guestName: string, guestSkin: SkinId): void {
    const code = roomCodeRaw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length !== 6) {
      this.setStatus('error', '請輸入 6 碼房間代碼');
      return;
    }
    this.destroy();
    this.role = 'guest';
    this.roomCode = code;
    this.savedGuestName = guestName;
    this.savedGuestSkin = guestSkin;
    this.reconnectAttempts = 0;
    this.peerName = '';
    this.setStatus('connecting', `正在連線至房間 ${code}...`);

    const peer = new Peer({
      config: {
        iceServers: [
          { urls: 'stun:stun.l.google.com:19302' },
          { urls: 'stun:stun1.l.google.com:19302' },
          { urls: 'stun:stun2.l.google.com:19302' },
        ],
      },
    });
    this.peer = peer;

    peer.on('open', () => {
      this.connectGuestChannel(code, guestName, guestSkin);
    });

    peer.on('error', (err) => {
      const msg =
        err.type === 'peer-unavailable'
          ? `找不到房間 ${code}，請確認房主已建立房間`
          : `連線錯誤：${err.type || err.message}`;
      this.setStatus('error', msg);
    });
  }

  private connectGuestChannel(code: string, guestName: string, guestSkin: SkinId): void {
    if (!this.peer || this.peer.destroyed) return;
    const conn = this.peer.connect(`${PEER_PREFIX}${code}`, { reliable: true });
    this.conn = conn;
    conn.on('open', () => {
      this.reconnectAttempts = 0;
      this.startHeartbeat();
      this.send({ k: 'h', n: guestName, s: guestSkin });
      if (this.status === 'playing' || this.status === 'reconnecting') {
        this.status = 'playing';
        this.send({ k: 'rk' });
        this.onStatusChange?.();
      } else {
        this.setStatus('connected', `已連線房間 ${code}，等待房主開始對戰...`);
      }
    });
    conn.on('data', (raw) => this.handlePacket(raw as MultiplayerPacket));
    conn.on('close', () => {
      this.conn = null;
      this.stopHeartbeat();
      if ((this.status === 'playing' || this.status === 'reconnecting') && this.reconnectAttempts < 3) {
        this.reconnectAttempts++;
        this.setStatus('reconnecting', `網路波動，自動重連中 (${this.reconnectAttempts}/3)...`);
        this.reconnectTimer = window.setTimeout(() => {
          this.connectGuestChannel(this.roomCode, this.savedGuestName, this.savedGuestSkin);
        }, 1800);
      } else {
        this.setStatus('disconnected', '與房主失去連線');
        this.onDisconnect?.('與房主斷開連線');
      }
    });
    conn.on('error', () => {
      this.setStatus('error', '無法連線至該房間，請確認代碼是否正確');
    });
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

  public sendSnapshot(data: unknown): void {
    if (this.isCongested()) return; // Drop stale frame on congested link instead of bloating latency!
    this.send({ k: 'sn', d: data });
  }

  public sendBattleEnd(hostWon: boolean): void {
    this.send({ k: 'en', hw: hostWon });
  }

  private send(pkt: MultiplayerPacket): void {
    if (this.conn && this.conn.open) {
      try {
        this.conn.send(pkt);
      } catch {
        // Ignore transient errors
      }
    }
  }

  private handlePacket(pkt: MultiplayerPacket): void {
    if (!pkt || typeof pkt !== 'object') return;
    this.lastPacketAt = performance.now();

    if (pkt.k === 'pg') {
      this.send({ k: 'po', t: pkt.t });
    } else if (pkt.k === 'po') {
      const sample = Math.max(1, Date.now() - pkt.t);
      this.rttMs = this.rttMs === 0 ? sample : Math.round(this.rttMs * 0.65 + sample * 0.35);
      this.quality = this.rttMs < 120 ? 'good' : this.rttMs < 280 ? 'fair' : 'poor';
    } else if (pkt.k === 'h') {
      this.peerName = pkt.n || '紅方指揮官';
      this.peerSkin = pkt.s || 'classic';
      if (this.status !== 'playing') {
        this.setStatus('connected', `對手「${this.peerName}」已加入房間`);
      }
    } else if (pkt.k === 'w') {
      this.peerName = pkt.n || '秩序指揮官';
      this.peerSkin = pkt.s || 'classic';
      this.lobbyBiome = pkt.b;
      this.lobbyRuleset = pkt.r;
      if (this.status !== 'playing') {
        this.setStatus('connected', `已加入「${this.peerName}」的房間，等待房主開戰...`);
      }
    } else if (pkt.k === 'st') {
      this.status = 'playing';
      this.pendingActions.clear();
      this.onStartMatch?.(pkt.p);
    } else if (pkt.k === 'a') {
      // Acknowledge immediately & deduplicate retries!
      this.send({ k: 'ak', q: pkt.q });
      if (pkt.q > this.lastHostHandledSeq) {
        this.lastHostHandledSeq = pkt.q;
        this.onGuestAction?.(pkt.a);
      }
    } else if (pkt.k === 'ak') {
      this.pendingActions.delete(pkt.q);
    } else if (pkt.k === 'sn') {
      this.onSnapshot?.(pkt.d);
    } else if (pkt.k === 'rk') {
      this.onRequestKeyframe?.();
    } else if (pkt.k === 'en') {
      this.onBattleEnd?.(pkt.hw);
    }
  }

  public destroy(): void {
    this.stopHeartbeat();
    this.pendingActions.clear();
    try {
      this.conn?.close();
    } catch {
      // ignore
    }
    try {
      this.peer?.destroy();
    } catch {
      // ignore
    }
    this.conn = null;
    this.peer = null;
    this.role = null;
    this.roomCode = '';
    this.peerName = '';
    this.rttMs = 0;
    this.quality = 'good';
    this.status = 'idle';
    this.statusMessage = '';
  }
}
