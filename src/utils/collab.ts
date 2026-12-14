import Peer, { DataConnection } from 'peerjs';
import QRCode from 'qrcode';
import { Collaborator, SpaceStateData } from '../types/space';

const PEER_PREFIX = 'spaceplanner-v1-';

type CollabMessage =
  | { type: 'HELLO'; peer: Collaborator }
  | { type: 'PEERS'; peers: Collaborator[] }
  | { type: 'STATE_SYNC'; state: SpaceStateData; from: string };

export interface CollabCallbacks {
  onStatusChange: (status: 'idle' | 'connecting' | 'connected' | 'error', message?: string) => void;
  onPeersChange: (peers: Collaborator[]) => void;
  onRemoteState: (state: SpaceStateData, from: string) => void;
}

export function generateInviteCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return `SP-${code}`;
}

export function detectDeviceType(): 'mobile' | 'desktop' {
  if (typeof navigator === 'undefined') return 'desktop';
  return /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) ? 'mobile' : 'desktop';
}

export function buildShareUrl(inviteCode: string): string {
  const url = new URL(window.location.href);
  url.searchParams.set('room', inviteCode);
  return url.toString();
}

export async function generateQRCodeDataUrl(text: string): Promise<string> {
  return QRCode.toDataURL(text, {
    width: 220,
    margin: 2,
    color: { dark: '#0f172a', light: '#ffffff' },
  });
}

export class CollabManager {
  private peer: Peer | null = null;
  private connections = new Map<string, DataConnection>();
  private peersMap = new Map<string, Collaborator>();
  private callbacks: CollabCallbacks;
  private getState: () => SpaceStateData;

  public inviteCode: string | null = null;
  public isHost = false;
  public self: Collaborator;

  constructor(callbacks: CollabCallbacks, getState: () => SpaceStateData) {
    this.callbacks = callbacks;
    this.getState = getState;
    const device = detectDeviceType();
    const colors = ['#3b82f6', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6'];
    this.self = {
      id: `user-${Math.random().toString(36).slice(2, 7)}`,
      name: device === 'mobile' ? '모바일 스캐너' : '데스크톱 작업자',
      color: colors[Math.floor(Math.random() * colors.length)],
      device,
      isHost: false,
    };
  }

  public startHostSession(customCode?: string): string {
    this.disconnect();
    const code = (customCode || generateInviteCode()).toUpperCase();
    this.inviteCode = code;
    this.isHost = true;
    this.self.isHost = true;

    this.callbacks.onStatusChange('connecting', '공유 세션 생성 중...');
    const peer = new Peer(`${PEER_PREFIX}${code}`);
    this.peer = peer;

    peer.on('open', () => {
      this.peersMap.set(this.self.id, this.self);
      this.emitPeers();
      this.callbacks.onStatusChange('connected', `호스트 세션 활성 (${code})`);
    });

    peer.on('connection', (conn) => {
      this.attachConnection(conn);
    });

    peer.on('error', (err) => {
      this.callbacks.onStatusChange('error', `연결 오류: ${err.type || err.message}`);
    });

    return code;
  }

  public joinSession(rawCode: string): void {
    this.disconnect();
    const code = rawCode.trim().toUpperCase();
    if (!code) return;
    this.inviteCode = code;
    this.isHost = false;
    this.self.isHost = false;

    this.callbacks.onStatusChange('connecting', `세션 ${code}에 연결 중...`);
    const peer = new Peer();
    this.peer = peer;

    peer.on('open', () => {
      const conn = peer.connect(`${PEER_PREFIX}${code}`, { reliable: true });
      this.attachConnection(conn);
    });

    peer.on('error', (err) => {
      this.callbacks.onStatusChange('error', `세션 참여 실패 (${code}): ${err.type || err.message}`);
    });
  }

  private attachConnection(conn: DataConnection): void {
    conn.on('open', () => {
      this.connections.set(conn.peer, conn);
      conn.send({ type: 'HELLO', peer: this.self } satisfies CollabMessage);
      if (this.isHost) {
        // Send current workspace state immediately to newly joined collaborator
        conn.send({
          type: 'STATE_SYNC',
          state: this.getState(),
          from: this.self.id,
        } satisfies CollabMessage);
      } else {
        this.peersMap.set(this.self.id, this.self);
        this.emitPeers();
        this.callbacks.onStatusChange('connected', `세션 ${this.inviteCode}에 참여됨`);
      }
    });

    conn.on('data', (raw) => {
      const msg = raw as CollabMessage;
      if (!msg || typeof msg !== 'object') return;

      if (msg.type === 'HELLO') {
        this.peersMap.set(msg.peer.id, msg.peer);
        this.emitPeers();
        if (this.isHost) {
          this.broadcastPeers();
        }
      } else if (msg.type === 'PEERS') {
        this.peersMap.clear();
        for (const p of msg.peers) this.peersMap.set(p.id, p);
        this.peersMap.set(this.self.id, this.self);
        this.emitPeers();
      } else if (msg.type === 'STATE_SYNC') {
        this.callbacks.onRemoteState(msg.state, msg.from);
        // Host relays updates from one guest (e.g. mobile scanner) to all other guests
        if (this.isHost) {
          this.broadcastState(msg.state, conn.peer);
        }
      }
    });

    conn.on('close', () => {
      this.connections.delete(conn.peer);
      if (!this.isHost) {
        this.callbacks.onStatusChange('error', '호스트와의 연결이 종료되었습니다.');
      }
    });
  }

  public broadcastState(state: SpaceStateData, excludePeerId?: string): void {
    const payload: CollabMessage = { type: 'STATE_SYNC', state, from: this.self.id };
    for (const [peerId, conn] of this.connections.entries()) {
      if (peerId === excludePeerId) continue;
      if (conn.open) {
        conn.send(payload);
      }
    }
  }

  private broadcastPeers(): void {
    const payload: CollabMessage = {
      type: 'PEERS',
      peers: Array.from(this.peersMap.values()),
    };
    for (const conn of this.connections.values()) {
      if (conn.open) conn.send(payload);
    }
  }

  private emitPeers(): void {
    this.callbacks.onPeersChange(Array.from(this.peersMap.values()));
  }

  public disconnect(): void {
    for (const conn of this.connections.values()) {
      try {
        conn.close();
      } catch {
        // ignore
      }
    }
    this.connections.clear();
    this.peersMap.clear();
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // ignore
      }
      this.peer = null;
    }
    this.inviteCode = null;
    this.isHost = false;
    this.callbacks.onPeersChange([]);
    this.callbacks.onStatusChange('idle');
  }
}
