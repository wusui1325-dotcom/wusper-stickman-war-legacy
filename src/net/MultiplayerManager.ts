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
  | { kind: 'hello'; guestName: string; guestSkin: SkinId }
  | { kind: 'welcome'; hostName: string; biome: BiomeId; ruleset: MultiplayerRuleset; hostSkin: SkinId }
  | { kind: 'start'; payload: MultiplayerStartPayload }
  | { kind: 'action'; action: MultiplayerGuestAction }
  | { kind: 'snapshot'; data: unknown }
  | { kind: 'battle_end'; hostWon: boolean };

export type MpConnectionStatus =
  | 'idle'
  | 'connecting'
  | 'waiting'
  | 'connected'
  | 'playing'
  | 'error'
  | 'disconnected';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const PEER_PREFIX = 'swl-pvp-';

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

  private peer: Peer | null = null;
  private conn: DataConnection | null = null;

  public onStatusChange?: () => void;
  public onStartMatch?: (payload: MultiplayerStartPayload) => void;
  public onGuestAction?: (action: MultiplayerGuestAction) => void;
  public onSnapshot?: (data: unknown) => void;
  public onBattleEnd?: (hostWon: boolean) => void;
  public onDisconnect?: (reason: string) => void;

  private setStatus(status: MpConnectionStatus, msg: string): void {
    this.status = status;
    this.statusMessage = msg;
    this.onStatusChange?.();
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
    this.setStatus('connecting', '正在建立房間...');

    const peer = new Peer(`${PEER_PREFIX}${this.roomCode}`, {
      config: {
        iceServers: [
          { urls: 'stun:stun.l.google.com:19302' },
          { urls: 'stun:stun1.l.google.com:19302' },
        ],
      },
    });
    this.peer = peer;

    peer.on('open', () => {
      this.setStatus('waiting', `房間已建立！等待對手加入 (${this.roomCode})`);
    });

    peer.on('connection', (conn) => {
      if (this.conn && this.conn.open) {
        conn.close();
        return;
      }
      this.conn = conn;
      conn.on('open', () => {
        this.send({
          kind: 'welcome',
          hostName,
          biome: this.lobbyBiome,
          ruleset: this.lobbyRuleset,
          hostSkin,
        });
        this.setStatus('connected', '對手已連線！準備開戰');
      });
      conn.on('data', (raw) => this.handlePacket(raw as MultiplayerPacket));
      conn.on('close', () => {
        this.conn = null;
        if (this.status === 'playing') {
          this.setStatus('disconnected', '對手已斷線');
          this.onDisconnect?.('對手已離開對戰');
        } else {
          this.peerName = '';
          this.setStatus('waiting', `對手已離開，等待新對手加入 (${this.roomCode})`);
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
    this.peerName = '';
    this.setStatus('connecting', `正在連線至房間 ${code}...`);

    const peer = new Peer({
      config: {
        iceServers: [
          { urls: 'stun:stun.l.google.com:19302' },
          { urls: 'stun:stun1.l.google.com:19302' },
        ],
      },
    });
    this.peer = peer;

    peer.on('open', () => {
      const conn = peer.connect(`${PEER_PREFIX}${code}`, { reliable: true });
      this.conn = conn;
      conn.on('open', () => {
        this.send({ kind: 'hello', guestName, guestSkin });
        this.setStatus('connected', `已連線房間 ${code}，等待房主開始對戰...`);
      });
      conn.on('data', (raw) => this.handlePacket(raw as MultiplayerPacket));
      conn.on('close', () => {
        this.conn = null;
        this.setStatus('disconnected', '與房主失去連線');
        this.onDisconnect?.('與房主斷開連線');
      });
      conn.on('error', () => {
        this.setStatus('error', '無法連線至該房間，請確認代碼是否正確');
      });
    });

    peer.on('error', (err) => {
      const msg =
        err.type === 'peer-unavailable'
          ? `找不到房間 ${code}，請確認房主已建立房間`
          : `連線錯誤：${err.type || err.message}`;
      this.setStatus('error', msg);
    });
  }

  public sendStartMatch(payload: MultiplayerStartPayload): void {
    this.status = 'playing';
    this.send({ kind: 'start', payload });
    this.onStatusChange?.();
  }

  public sendGuestAction(action: MultiplayerGuestAction): void {
    this.send({ kind: 'action', action });
  }

  public sendSnapshot(data: unknown): void {
    this.send({ kind: 'snapshot', data });
  }

  public sendBattleEnd(hostWon: boolean): void {
    this.send({ kind: 'battle_end', hostWon });
  }

  private send(pkt: MultiplayerPacket): void {
    if (this.conn && this.conn.open) {
      try {
        this.conn.send(pkt);
      } catch {
        // Ignore transient send errors on closing channels
      }
    }
  }

  private handlePacket(pkt: MultiplayerPacket): void {
    if (!pkt || typeof pkt !== 'object') return;
    if (pkt.kind === 'hello') {
      this.peerName = pkt.guestName || 'Guest';
      this.peerSkin = pkt.guestSkin || 'classic';
      this.setStatus('connected', `對手「${this.peerName}」已加入房間！`);
    } else if (pkt.kind === 'welcome') {
      this.peerName = pkt.hostName || 'Host';
      this.peerSkin = pkt.hostSkin || 'classic';
      this.lobbyBiome = pkt.biome;
      this.lobbyRuleset = pkt.ruleset;
      this.setStatus('connected', `已加入「${this.peerName}」的房間，等待房主開戰...`);
    } else if (pkt.kind === 'start') {
      this.status = 'playing';
      this.onStartMatch?.(pkt.payload);
    } else if (pkt.kind === 'action') {
      this.onGuestAction?.(pkt.action);
    } else if (pkt.kind === 'snapshot') {
      this.onSnapshot?.(pkt.data);
    } else if (pkt.kind === 'battle_end') {
      this.onBattleEnd?.(pkt.hostWon);
    }
  }

  public destroy(): void {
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
    this.status = 'idle';
    this.statusMessage = '';
  }
}
