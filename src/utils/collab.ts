import Peer, { DataConnection } from 'peerjs';
import QRCode from 'qrcode';
import { Collaborator, SpaceStateData } from '../types/space';

const PEER_PREFIX = 'spaceplanner-v1-';

type CollabMessage =
  | {
      type: 'HELLO';
      peer: Collaborator;
      localUpdatedAt?: number;
      localSessionCode?: string;
    }
  | { type: 'PEERS'; peers: Collaborator[] }
  | { type: 'STATE_SYNC'; state: SpaceStateData; from: string; reason?: string }
  | { type: 'REQUEST_NEWER_STATE' }
  | { type: 'HOST_LEAVING' };

export interface CollabCallbacks {
  onStatusChange: (status: 'idle' | 'connecting' | 'connected' | 'error', message?: string) => void;
  onPeersChange: (peers: Collaborator[]) => void;
  onRemoteState: (state: SpaceStateData, from: string, notice?: string) => void;
  onRoleChange?: (isHost: boolean) => void;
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
  private manualDisconnect = false;
  private failoverTimer: ReturnType<typeof setTimeout> | null = null;
  private hostRetryCount = 0;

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
      joinedAt: Date.now(),
    };
  }

  private clearFailoverTimer(): void {
    if (this.failoverTimer) {
      clearTimeout(this.failoverTimer);
      this.failoverTimer = null;
    }
  }

  public startHostSession(customCode?: string, isFailoverPromotion = false): string {
    this.clearFailoverTimer();
    this.teardownPeerOnly();
    this.manualDisconnect = false;

    const code = (customCode || generateInviteCode()).toUpperCase();
    this.inviteCode = code;
    this.isHost = true;
    this.self.isHost = true;
    this.self.joinedAt = this.self.joinedAt || Date.now();
    this.callbacks.onRoleChange?.(true);

    this.callbacks.onStatusChange(
      'connecting',
      isFailoverPromotion
        ? `호스트 승계 중 (${code})...`
        : '공유 세션 생성 중...'
    );

    const peer = new Peer(`${PEER_PREFIX}${code}`);
    this.peer = peer;

    peer.on('open', () => {
      this.hostRetryCount = 0;
      this.peersMap.clear();
      this.peersMap.set(this.self.id, this.self);
      this.emitPeers();
      this.callbacks.onStatusChange(
        'connected',
        isFailoverPromotion
          ? `호스트 자동 승계 완료 (${code}) · 공동 작업 유지됨`
          : `호스트 세션 활성 (${code})`
      );
    });

    peer.on('connection', (conn) => {
      this.attachConnection(conn);
    });

    peer.on('error', (err) => {
      // During failover, the departing host's PeerJS ID may take ~1s to expire on the signaling server
      if (isFailoverPromotion && err.type === 'unavailable-id' && this.hostRetryCount < 5) {
        this.hostRetryCount++;
        this.failoverTimer = setTimeout(() => {
          this.startHostSession(code, true);
        }, 900);
        return;
      }
      this.callbacks.onStatusChange('error', `연결 오류: ${err.type || err.message}`);
    });

    return code;
  }

  public joinSession(rawCode: string, isReconnect = false): void {
    this.clearFailoverTimer();
    this.teardownPeerOnly();
    this.manualDisconnect = false;

    const code = rawCode.trim().toUpperCase();
    if (!code) return;
    this.inviteCode = code;
    this.isHost = false;
    this.self.isHost = false;
    this.self.joinedAt = this.self.joinedAt || Date.now();
    this.callbacks.onRoleChange?.(false);

    this.callbacks.onStatusChange(
      'connecting',
      isReconnect
        ? `새 호스트(${code})에 자동 재연결 중...`
        : `세션 ${code}에 연결 중...`
    );

    const peer = new Peer();
    this.peer = peer;

    peer.on('open', () => {
      const conn = peer.connect(`${PEER_PREFIX}${code}`, { reliable: true });
      this.attachConnection(conn);
    });

    peer.on('error', (err) => {
      if (isReconnect && err.type === 'peer-unavailable' && this.hostRetryCount < 4) {
        this.hostRetryCount++;
        this.failoverTimer = setTimeout(() => {
          this.joinSession(code, true);
        }, 1200);
        return;
      }
      this.callbacks.onStatusChange(
        'error',
        `세션 참여 실패 (${code}): ${err.type || err.message}`
      );
    });
  }

  private attachConnection(conn: DataConnection): void {
    conn.on('open', () => {
      this.hostRetryCount = 0;
      this.connections.set(conn.peer, conn);
      const localState = this.getState();
      conn.send({
        type: 'HELLO',
        peer: this.self,
        localUpdatedAt: localState.updatedAt ?? 0,
        localSessionCode: localState.sessionCode,
      } satisfies CollabMessage);

      if (!this.isHost) {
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
          const hostState = this.getState();
          const hostTs = hostState.updatedAt ?? 0;
          const guestTs = msg.localUpdatedAt ?? 0;

          // Smart Timestamp Sync:
          // If a returning collaborator from the SAME session worked later than the host,
          // request their newer state instead of overwriting their work!
          if (
            this.inviteCode &&
            msg.localSessionCode === this.inviteCode &&
            guestTs > hostTs + 1500
          ) {
            conn.send({ type: 'REQUEST_NEWER_STATE' } satisfies CollabMessage);
          } else {
            conn.send({
              type: 'STATE_SYNC',
              state: { ...hostState, sessionCode: this.inviteCode ?? hostState.sessionCode },
              from: this.self.id,
            } satisfies CollabMessage);
          }
        }
      } else if (msg.type === 'REQUEST_NEWER_STATE') {
        // Host asked for our newer saved version (e.g., we worked later yesterday!)
        const newer = this.getState();
        conn.send({
          type: 'STATE_SYNC',
          state: { ...newer, sessionCode: this.inviteCode ?? newer.sessionCode },
          from: this.self.id,
          reason: '더 최신 작업물(늦게까지 작업한 버전)으로 자동 동기화되었습니다.',
        } satisfies CollabMessage);
      } else if (msg.type === 'PEERS') {
        this.peersMap.clear();
        for (const p of msg.peers) this.peersMap.set(p.id, p);
        this.peersMap.set(this.self.id, this.self);
        this.emitPeers();
      } else if (msg.type === 'STATE_SYNC') {
        this.callbacks.onRemoteState(msg.state, msg.from, msg.reason);
        // Host relays updates from one guest to all other guests
        if (this.isHost) {
          this.broadcastState(msg.state, conn.peer, msg.reason);
        }
      } else if (msg.type === 'HOST_LEAVING') {
        if (!this.isHost) {
          this.initiateHostFailover();
        }
      }
    });

    conn.on('close', () => {
      this.connections.delete(conn.peer);
      if (this.manualDisconnect) return;

      if (this.isHost) {
        // Remove disconnected guest from peer list if possible & rebroadcast
        this.broadcastPeers();
      } else {
        // Host unexpectedly disconnected -> trigger automatic host failover!
        this.initiateHostFailover();
      }
    });
  }

  /**
   * Deterministic Host Failover:
   * Sorts all remaining non-host peers by (joinedAt, id).
   * - The first peer automatically becomes the new Host using the SAME invite code.
   * - All other peers automatically reconnect to the new Host after a short delay.
   */
  private initiateHostFailover(): void {
    if (this.manualDisconnect || !this.inviteCode || this.failoverTimer) return;
    const code = this.inviteCode;

    const candidates = Array.from(this.peersMap.values())
      .filter((p) => !p.isHost)
      .sort((a, b) => {
        const diff = (a.joinedAt ?? 0) - (b.joinedAt ?? 0);
        return diff !== 0 ? diff : a.id.localeCompare(b.id);
      });

    // If self is first in line (or peer list only has self), promote to Host!
    const isNextHost = candidates.length === 0 || candidates[0].id === this.self.id;

    if (isNextHost) {
      this.callbacks.onStatusChange(
        'connecting',
        `기존 호스트 종료 감지 · 새 호스트로 자동 승계 중 (${code})...`
      );
      this.failoverTimer = setTimeout(() => {
        this.failoverTimer = null;
        this.hostRetryCount = 0;
        this.startHostSession(code, true);
      }, 850);
    } else {
      this.callbacks.onStatusChange(
        'connecting',
        `호스트 변경 중 · 새 호스트(${code})에 자동 재연결 대기...`
      );
      this.failoverTimer = setTimeout(() => {
        this.failoverTimer = null;
        this.hostRetryCount = 0;
        this.joinSession(code, true);
      }, 2100);
    }
  }

  public broadcastState(state: SpaceStateData, excludePeerId?: string, reason?: string): void {
    const payload: CollabMessage = {
      type: 'STATE_SYNC',
      state: { ...state, sessionCode: this.inviteCode ?? state.sessionCode },
      from: this.self.id,
      reason,
    };
    for (const [peerId, conn] of this.connections.entries()) {
      if (peerId === excludePeerId) continue;
      if (conn.open) {
        conn.send(payload);
      }
    }
  }

  /**
   * Called on window beforeunload / pagehide:
   * Immediately sends the latest local state to peers and notifies HOST_LEAVING
   * so failover happens cleanly without losing the final edit.
   */
  public prepareExit(): void {
    const latest = this.getState();
    this.broadcastState(latest);
    if (this.isHost) {
      for (const conn of this.connections.values()) {
        if (conn.open) {
          try {
            conn.send({ type: 'HOST_LEAVING' } satisfies CollabMessage);
          } catch {
            // ignore
          }
        }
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

  private teardownPeerOnly(): void {
    for (const conn of this.connections.values()) {
      try {
        conn.close();
      } catch {
        // ignore
      }
    }
    this.connections.clear();
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // ignore
      }
      this.peer = null;
    }
  }

  public disconnect(): void {
    this.manualDisconnect = true;
    this.clearFailoverTimer();
    this.prepareExit();
    this.teardownPeerOnly();
    this.peersMap.clear();
    this.inviteCode = null;
    this.isHost = false;
    this.callbacks.onPeersChange([]);
    this.callbacks.onRoleChange?.(false);
    this.callbacks.onStatusChange('idle');
  }
}
