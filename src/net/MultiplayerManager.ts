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
  | { k: 'h'; n: string; s: SkinId; tok?: string } // hello (+ optional reconnect token)
  | { k: 'w'; n: string; b: BiomeId; r: MultiplayerRuleset; s: SkinId } // welcome
  | { k: 'mb' } // match busy (slot already matched/playing)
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
const PEER_PREFIX = 'swl-pvp-';
const MATCH_PREFIX = 'swl-mm-';
const MATCH_SLOTS = 16;
const MAX_BUFFERED_BYTES = 16384; // 16KB congestion backpressure guard

const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
];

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

  private peer: Peer | null = null;
  private conn: DataConnection | null = null;
  private pingTimer: number | null = null;
  private retryTimer: number | null = null;
  private reconnectTimer: number | null = null;
  private matchProbeTimer: number | null = null;
  private matchAutoStartTimer: number | null = null;
  private matchClockTimer: number | null = null;
  private matchRescanTimer: number | null = null;
  private probeConn: DataConnection | null = null;
  private reconnectAttempts = 0;
  private targetPeerId = '';
  private savedLocalName = '';
  private savedLocalSkin: SkinId = 'classic';
  private guestToken = '';
  private acceptedGuestToken = '';
  private matchStartAt = 0;
  private matchSessionSeq = 0;

  // Reliable sequenced action queue (prevents lost clicks on packet loss / jitter!)
  private nextActionSeq = 1;
  private lastHostHandledSeq = 0;
  private pendingActions = new Map<number, { action: MultiplayerGuestAction; sentAt: number; tries: number }>();

  public onStatusChange?: () => void;
  public onMatchTick?: () => void;
  public onQuickMatchReady?: (payload: MultiplayerStartPayload) => void;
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

  public getMatchElapsedSec(): number {
    if (!this.matchStartAt) return 0;
    return Math.max(0, Math.floor((Date.now() - this.matchStartAt) / 1000));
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

  private stopMatchTimers(): void {
    if (this.matchProbeTimer !== null) {
      window.clearTimeout(this.matchProbeTimer);
      this.matchProbeTimer = null;
    }
    if (this.matchAutoStartTimer !== null) {
      window.clearTimeout(this.matchAutoStartTimer);
      this.matchAutoStartTimer = null;
    }
    if (this.matchClockTimer !== null) {
      window.clearInterval(this.matchClockTimer);
      this.matchClockTimer = null;
    }
    this.stopBackScan();
  }

  private abortProbeConn(): void {
    if (this.probeConn) {
      try { this.probeConn.close(); } catch { /* ignore */ }
      this.probeConn = null;
    }
  }

  private stopBackScan(): void {
    if (this.matchRescanTimer !== null) {
      window.clearTimeout(this.matchRescanTimer);
      this.matchRescanTimer = null;
    }
    this.abortProbeConn();
  }

  /**
   * Global serverless 1v1 Quick Matchmaking over PeerJS deterministic queue slots.
   * Atomically claims an open slot or joins an already-waiting opponent in the same ruleset.
   */
  public startQuickMatch(
    playerName: string,
    biome: BiomeId,
    ruleset: MultiplayerRuleset,
    skin: SkinId
  ): void {
    this.destroy();
    const session = ++this.matchSessionSeq;
    this.isQuickMatch = true;
    this.savedLocalName = (playerName || '秩序指揮官').trim().slice(0, 14);
    this.savedLocalSkin = skin;
    this.lobbyBiome = biome;
    this.lobbyRuleset = ruleset;
    this.guestToken = generateSessionToken();
    this.acceptedGuestToken = '';
    this.matchStartAt = Date.now();
    this.matchSlot = 0;

    this.matchClockTimer = window.setInterval(() => {
      if (this.status === 'matching') this.onMatchTick?.();
    }, 1000);

    this.setStatus('matching', '正在連線配對佇列，搜尋對手...');
    this.tryMatchSlot(session, 0, 0);
  }

  private tryMatchSlot(session: number, slot: number, wraps: number): void {
    if (session !== this.matchSessionSeq) return;
    if (this.status !== 'matching') return;

    this.matchSlot = slot;
    const slotId = `${MATCH_PREFIX}${this.lobbyRuleset}-${slot}`;
    this.stopBackScan();
    this.disposePeerOnly();

    const peer = new Peer(slotId, { config: { iceServers: ICE_SERVERS } });
    this.peer = peer;
    let settled = false;

    peer.on('open', () => {
      if (session !== this.matchSessionSeq || settled) return;
      settled = true;
      this.role = 'host';
      this.targetPeerId = slotId;
      this.lastHostHandledSeq = 0;

      if (slot > 0) {
        this.setStatus('matching', `已進入全球配對佇列 #${slot + 1}，並持續回頭配對 #1～#${slot}...`);
        this.scheduleBackScan(session, slot, 0, 1200);
      } else {
        this.setStatus('matching', `已進入全球配對佇列 #1，等待對手加入...`);
      }

      peer.on('connection', (conn) => {
        if (session !== this.matchSessionSeq) {
          try { conn.close(); } catch { /* ignore */ }
          return;
        }
        // Reject extra matchmakers immediately when slot is already matched or playing
        const slotBusy =
          Boolean(this.conn && this.conn.open) ||
          this.status === 'matched' ||
          this.status === 'playing';
        if (slotBusy) {
          conn.on('open', () => {
            try { conn.send({ k: 'mb' } as MultiplayerPacket); } catch { /* ignore */ }
            window.setTimeout(() => { try { conn.close(); } catch { /* ignore */ } }, 80);
          });
          return;
        }

        // Abort any outgoing lower-slot back-scan so we don't double-match!
        this.stopBackScan();

        // If reconnecting mid-match, validate guest token before accepting!
        if (this.status === 'reconnecting') {
          let verified = false;
          conn.on('data', (raw) => {
            const pkt = raw as MultiplayerPacket;
            if (!verified) {
              if (pkt && pkt.k === 'h' && (!this.acceptedGuestToken || pkt.tok === this.acceptedGuestToken)) {
                verified = true;
                this.bindHostConnection(conn, this.savedLocalName, this.savedLocalSkin, true);
                this.handlePacket(pkt);
              } else {
                try { conn.send({ k: 'mb' } as MultiplayerPacket); } catch { /* ignore */ }
                window.setTimeout(() => { try { conn.close(); } catch { /* ignore */ } }, 80);
              }
              return;
            }
            this.handlePacket(pkt);
          });
          return;
        }

        this.bindHostConnection(conn, this.savedLocalName, this.savedLocalSkin, true);
      });
    });

    peer.on('error', (err) => {
      if (session !== this.matchSessionSeq || settled) return;
      settled = true;
      if (err.type === 'unavailable-id') {
        // Slot already occupied: probe as Guest to see if someone is waiting!
        this.probeOccupiedMatchSlot(session, slot, slotId, wraps);
      } else {
        // Transient network hiccup -> retry next slot after short backoff
        this.matchProbeTimer = window.setTimeout(() => {
          this.tryMatchSlot(session, (slot + 1) % MATCH_SLOTS, wraps + 1);
        }, 1600);
      }
    });
  }

  /**
   * When sitting in queue slot #2+, periodically probe lower slots (#1 .. #slot-1)
   * using the ALREADY OPEN Peer instance so two waiting players NEVER deadlock!
   */
  private scheduleBackScan(session: number, mySlot: number, scanSlot: number, delayMs: number): void {
    if (this.matchRescanTimer !== null) {
      window.clearTimeout(this.matchRescanTimer);
      this.matchRescanTimer = null;
    }
    this.matchRescanTimer = window.setTimeout(() => {
      this.matchRescanTimer = null;
      if (session !== this.matchSessionSeq || this.status !== 'matching') return;
      if (this.conn && this.conn.open) return;
      if (!this.peer || this.peer.destroyed || !this.peer.open) return;

      const targetSlot = scanSlot % mySlot;
      const targetId = `${MATCH_PREFIX}${this.lobbyRuleset}-${targetSlot}`;
      let decided = false;

      const nextScan = (waitMs = 3000) => {
        if (decided || session !== this.matchSessionSeq) return;
        decided = true;
        this.abortProbeConn();
        if (this.status === 'matching') {
          this.scheduleBackScan(session, mySlot, (targetSlot + 1) % mySlot, waitMs);
        }
      };

      const timeoutId = window.setTimeout(() => nextScan(3200), 4800);
      let conn: DataConnection;
      try {
        conn = this.peer.connect(targetId, { reliable: true });
      } catch {
        window.clearTimeout(timeoutId);
        nextScan(3200);
        return;
      }
      this.probeConn = conn;

      conn.on('open', () => {
        if (decided || session !== this.matchSessionSeq || this.status !== 'matching') {
          window.clearTimeout(timeoutId);
          try { conn.close(); } catch { /* ignore */ }
          return;
        }
        try {
          conn.send({
            k: 'h',
            n: this.savedLocalName,
            s: this.savedLocalSkin,
            tok: this.guestToken,
          } as MultiplayerPacket);
        } catch {
          window.clearTimeout(timeoutId);
          nextScan(2600);
        }
      });

      conn.on('data', (raw) => {
        const pkt = raw as MultiplayerPacket;
        if (!pkt || typeof pkt !== 'object') return;
        if (!decided) {
          if (pkt.k === 'mb') {
            window.clearTimeout(timeoutId);
            nextScan(2400);
            return;
          }
          if (pkt.k === 'w' && this.status === 'matching') {
            // MATCH FOUND via back-scan! Switch cleanly to Guest role.
            decided = true;
            window.clearTimeout(timeoutId);
            this.probeConn = null;
            if (this.matchRescanTimer !== null) {
              window.clearTimeout(this.matchRescanTimer);
              this.matchRescanTimer = null;
            }
            if (this.matchClockTimer !== null) {
              window.clearInterval(this.matchClockTimer);
              this.matchClockTimer = null;
            }
            this.conn = conn;
            this.role = 'guest';
            this.targetPeerId = targetId;
            this.reconnectAttempts = 0;
            this.startHeartbeat();
            this.handlePacket(pkt);
            return;
          }
        }
        if (this.conn === conn) {
          this.handlePacket(pkt);
        }
      });

      conn.on('close', () => {
        window.clearTimeout(timeoutId);
        if (!decided) {
          nextScan(2600);
          return;
        }
        if (this.conn === conn) {
          this.handleGuestConnClose();
        }
      });

      conn.on('error', () => {
        window.clearTimeout(timeoutId);
        if (!decided) nextScan(2600);
      });
    }, delayMs);
  }

  private probeOccupiedMatchSlot(session: number, slot: number, slotId: string, wraps: number): void {
    if (session !== this.matchSessionSeq || this.status !== 'matching') return;
    this.disposePeerOnly();
    this.setStatus('matching', `正在嘗試連線佇列 #${slot + 1} 的對手...`);

    const peer = new Peer({ config: { iceServers: ICE_SERVERS } });
    this.peer = peer;
    let decided = false;

    const advanceSlot = () => {
      if (decided || session !== this.matchSessionSeq) return;
      decided = true;
      if (this.matchProbeTimer !== null) {
        window.clearTimeout(this.matchProbeTimer);
        this.matchProbeTimer = null;
      }
      this.disposePeerOnly();
      const nextSlot = (slot + 1) % MATCH_SLOTS;
      const nextWraps = nextSlot === 0 ? wraps + 1 : wraps;
      const delay = nextSlot === 0 ? 1200 : 120;
      this.matchProbeTimer = window.setTimeout(() => {
        this.tryMatchSlot(session, nextSlot, nextWraps);
      }, delay);
    };

    // Generous 5.5s timeout so mobile/cross-network WebRTC handshakes complete cleanly!
    this.matchProbeTimer = window.setTimeout(() => advanceSlot(), 5500);

    peer.on('open', () => {
      if (decided || session !== this.matchSessionSeq) return;
      const conn = peer.connect(slotId, { reliable: true });
      this.conn = conn;

      conn.on('open', () => {
        if (decided || session !== this.matchSessionSeq) return;
        try {
          conn.send({
            k: 'h',
            n: this.savedLocalName,
            s: this.savedLocalSkin,
            tok: this.guestToken,
          } as MultiplayerPacket);
        } catch {
          advanceSlot();
        }
      });

      conn.on('data', (raw) => {
        const pkt = raw as MultiplayerPacket;
        if (!pkt || typeof pkt !== 'object') return;
        if (!decided) {
          if (pkt.k === 'mb') {
            advanceSlot();
            return;
          }
          if (pkt.k === 'w') {
            // MATCH FOUND as Guest!
            decided = true;
            if (this.matchProbeTimer !== null) {
              window.clearTimeout(this.matchProbeTimer);
              this.matchProbeTimer = null;
            }
            if (this.matchClockTimer !== null) {
              window.clearInterval(this.matchClockTimer);
              this.matchClockTimer = null;
            }
            this.role = 'guest';
            this.targetPeerId = slotId;
            this.reconnectAttempts = 0;
            this.startHeartbeat();
            this.handlePacket(pkt);
            return;
          }
        }
        this.handlePacket(pkt);
      });

      conn.on('close', () => {
        if (!decided) {
          advanceSlot();
          return;
        }
        this.handleGuestConnClose();
      });

      conn.on('error', () => {
        if (!decided) advanceSlot();
      });
    });

    peer.on('error', () => {
      if (!decided) advanceSlot();
    });
  }

  public hostRoom(
    hostName: string,
    biome: BiomeId,
    ruleset: MultiplayerRuleset,
    hostSkin: SkinId
  ): void {
    this.destroy();
    this.isQuickMatch = false;
    this.role = 'host';
    this.roomCode = generateRoomCode();
    this.targetPeerId = `${PEER_PREFIX}${this.roomCode}`;
    this.savedLocalName = (hostName || '秩序指揮官').trim().slice(0, 14);
    this.savedLocalSkin = hostSkin;
    this.lobbyBiome = biome;
    this.lobbyRuleset = ruleset;
    this.peerName = '';
    this.lastHostHandledSeq = 0;
    this.setStatus('connecting', '正在建立房間...');

    const peer = new Peer(this.targetPeerId, { config: { iceServers: ICE_SERVERS } });
    this.peer = peer;

    peer.on('open', () => {
      this.setStatus('waiting', `房間已建立，等待對手加入（代碼 ${this.roomCode}）`);
    });

    peer.on('connection', (conn) => {
      if (this.conn && this.conn.open) {
        conn.close();
        return;
      }
      this.bindHostConnection(conn, this.savedLocalName, hostSkin, false);
    });

    peer.on('error', (err) => {
      this.setStatus('error', `連線伺服器錯誤：${err.type || err.message}`);
    });
  }

  private bindHostConnection(
    conn: DataConnection,
    hostName: string,
    hostSkin: SkinId,
    isQuickMatch: boolean
  ): void {
    this.conn = conn;
    const onOpen = () => {
      this.startHeartbeat();
      this.send({
        k: 'w',
        n: hostName,
        b: this.lobbyBiome,
        r: this.lobbyRuleset,
        s: hostSkin,
      });
      if (this.status === 'playing' || this.status === 'reconnecting') {
        this.status = 'playing';
        this.onRequestKeyframe?.();
        this.onStatusChange?.();
      } else if (!isQuickMatch) {
        this.setStatus('connected', '對手已連線，準備開戰');
      }
    };
    if (conn.open) onOpen();
    else conn.on('open', onOpen);

    conn.on('data', (raw) => this.handlePacket(raw as MultiplayerPacket));
    conn.on('close', () => {
      if (this.conn !== conn) return;
      this.conn = null;
      this.stopHeartbeat();
      if (this.status === 'playing') {
        this.setStatus('reconnecting', '對手網路中斷，等待重新連線...');
        this.onDisconnect?.('對手網路不穩，等待重連...');
      } else if (this.isQuickMatch) {
        if (this.matchAutoStartTimer !== null) {
          window.clearTimeout(this.matchAutoStartTimer);
          this.matchAutoStartTimer = null;
        }
        this.peerName = '';
        this.setStatus('matching', `對手離開，重新等待配對（佇列 #${this.matchSlot + 1}）...`);
      } else {
        this.peerName = '';
        this.setStatus('waiting', `對手已離開，等待新對手加入（${this.roomCode}）`);
      }
    });
    conn.on('error', () => {
      if (this.conn === conn) this.setStatus('error', '連線發生錯誤');
    });
  }

  public joinRoom(roomCodeRaw: string, guestName: string, guestSkin: SkinId): void {
    const code = roomCodeRaw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (code.length !== 6) {
      this.setStatus('error', '請輸入 6 碼房間代碼');
      return;
    }
    this.destroy();
    this.isQuickMatch = false;
    this.role = 'guest';
    this.roomCode = code;
    this.targetPeerId = `${PEER_PREFIX}${code}`;
    this.savedLocalName = (guestName || '紅方指揮官').trim().slice(0, 14);
    this.savedLocalSkin = guestSkin;
    this.guestToken = generateSessionToken();
    this.reconnectAttempts = 0;
    this.peerName = '';
    this.setStatus('connecting', `正在連線至房間 ${code}...`);

    const peer = new Peer({ config: { iceServers: ICE_SERVERS } });
    this.peer = peer;

    peer.on('open', () => {
      this.connectGuestChannel();
    });

    peer.on('error', (err) => {
      const msg =
        err.type === 'peer-unavailable'
          ? `找不到房間 ${code}，請確認房主已建立房間`
          : `連線錯誤：${err.type || err.message}`;
      this.setStatus('error', msg);
    });
  }

  private connectGuestChannel(): void {
    if (!this.peer || this.peer.destroyed || !this.targetPeerId) return;
    const conn = this.peer.connect(this.targetPeerId, { reliable: true });
    this.conn = conn;
    conn.on('open', () => {
      this.reconnectAttempts = 0;
      this.startHeartbeat();
      this.send({ k: 'h', n: this.savedLocalName, s: this.savedLocalSkin, tok: this.guestToken });
      if (this.status === 'playing' || this.status === 'reconnecting') {
        this.status = 'playing';
        this.send({ k: 'rk' });
        this.onStatusChange?.();
      } else {
        this.setStatus('connected', `已連線房間 ${this.roomCode}，等待房主開始對戰...`);
      }
    });
    conn.on('data', (raw) => this.handlePacket(raw as MultiplayerPacket));
    conn.on('close', () => this.handleGuestConnClose());
    conn.on('error', () => {
      this.setStatus('error', '無法連線至該房間，請確認代碼是否正確');
    });
  }

  private handleGuestConnClose(): void {
    this.conn = null;
    this.stopHeartbeat();
    if ((this.status === 'playing' || this.status === 'reconnecting') && this.reconnectAttempts < 3) {
      this.reconnectAttempts++;
      this.setStatus('reconnecting', `網路波動，自動重連中 (${this.reconnectAttempts}/3)...`);
      this.reconnectTimer = window.setTimeout(() => {
        this.connectGuestChannel();
      }, 1800);
    } else {
      this.setStatus('disconnected', '與對手失去連線');
      this.onDisconnect?.('與對手斷開連線');
    }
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
    if (this.isCongested()) return;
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
      if (pkt.tok) this.acceptedGuestToken = pkt.tok;
      if (this.isQuickMatch && this.status === 'matching') {
        if (this.matchClockTimer !== null) {
          window.clearInterval(this.matchClockTimer);
          this.matchClockTimer = null;
        }
        this.setStatus('matched', `配對成功！對手「${this.peerName}」，即將自動開戰...`);
        const session = this.matchSessionSeq;
        this.matchAutoStartTimer = window.setTimeout(() => {
          if (session !== this.matchSessionSeq || this.status !== 'matched') return;
          this.onQuickMatchReady?.({
            biome: this.lobbyBiome,
            ruleset: this.lobbyRuleset,
            hostName: this.savedLocalName,
            guestName: this.peerName,
            hostSkin: this.savedLocalSkin,
            guestSkin: this.peerSkin,
          });
        }, 1100);
      } else if (this.status !== 'playing') {
        this.setStatus('connected', `對手「${this.peerName}」已加入房間`);
      }
    } else if (pkt.k === 'w') {
      this.peerName = pkt.n || '秩序指揮官';
      this.peerSkin = pkt.s || 'classic';
      this.lobbyBiome = pkt.b;
      this.lobbyRuleset = pkt.r;
      if (this.isQuickMatch && (this.status === 'matching' || this.status === 'connecting')) {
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
    } else if (pkt.k === 'sn') {
      this.onSnapshot?.(pkt.d);
    } else if (pkt.k === 'rk') {
      this.onRequestKeyframe?.();
    } else if (pkt.k === 'en') {
      this.onBattleEnd?.(pkt.hw);
    }
  }

  private disposePeerOnly(): void {
    try { this.conn?.close(); } catch { /* ignore */ }
    try { this.peer?.destroy(); } catch { /* ignore */ }
    this.conn = null;
    this.peer = null;
  }

  public destroy(): void {
    this.matchSessionSeq++;
    this.stopHeartbeat();
    this.stopMatchTimers();
    this.pendingActions.clear();
    this.disposePeerOnly();
    this.role = null;
    this.roomCode = '';
    this.targetPeerId = '';
    this.peerName = '';
    this.isQuickMatch = false;
    this.matchStartAt = 0;
    this.rttMs = 0;
    this.quality = 'good';
    this.status = 'idle';
    this.statusMessage = '';
  }
}
