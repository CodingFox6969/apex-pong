import Peer, { DataConnection } from 'peerjs';
import {
  Athlete,
  BestOfFormat,
  GameScoreRecord,
  OnlineRole,
  PointsPerGame,
  ShotType,
  SpinCategory,
} from '../types/game';

export interface LobbySettingsPayload {
  venueId: string;
  pointsToWin: PointsPerGame;
  bestOf: BestOfFormat;
  speedMultiplier: number;
  spinMultiplier: number;
  unlimitedStamina: boolean;
}

export interface ShotPacket {
  type: 'shot';
  hitPosition: [number, number, number];
  launchVelocity: [number, number, number];
  spinVector: [number, number, number];
  shotType: ShotType;
  isServe: boolean;
  targetX: number;
  targetZ: number;
  speedKmh: number;
  spinRpm: number;
  spinType: SpinCategory;
  labelEn: string;
  labelZh: string;
  isRadarHighlight: boolean;
  isForehand: boolean;
  swingPower: number;
  rallyCount: number;
  timestamp: number;
}

export interface PosePacket {
  type: 'pose';
  x: number;
  z: number;
  timestamp: number;
}

export interface PointAwardPacket {
  type: 'point_award';
  winnerRole: OnlineRole;
  reasonEn: string;
  reasonZh: string;
  hostScore: number;
  guestScore: number;
  hostGames: number;
  guestGames: number;
  gameScores: GameScoreRecord[]; // stored as { player: hostPts, cpu: guestPts }
  currentGameNumber: number;
  nextServerRole: OnlineRole;
  phase: 'point_over' | 'game_over' | 'match_over';
  bannerEn: string;
  bannerZh: string;
}

export interface MatchStartPacket extends LobbySettingsPayload {
  type: 'match_start';
  hostAthlete: Athlete;
  guestAthlete: Athlete;
}

export type PeerMessage =
  | { type: 'hello'; athlete: Athlete }
  | ({ type: 'lobby_settings' } & LobbySettingsPayload)
  | MatchStartPacket
  | ShotPacket
  | PosePacket
  | PointAwardPacket
  | { type: 'rematch' }
  | { type: 'leave' };

export type PeerConnectionStatus =
  | 'idle'
  | 'registering'
  | 'hosting'
  | 'connecting'
  | 'connected'
  | 'error';

export interface PeerSessionState {
  status: PeerConnectionStatus;
  role: OnlineRole | null;
  roomCode: string;
  remoteAthlete: Athlete | null;
  syncedLobbySettings: LobbySettingsPayload | null;
  errorMessage: string | null;
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 6;
const MAX_HOST_RETRIES = 5;

export function generateRoomCode(): string {
  const bytes = new Uint8Array(CODE_LENGTH);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < CODE_LENGTH; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let suffix = '';
  for (let i = 0; i < CODE_LENGTH; i++) {
    suffix += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return `APX-${suffix}`;
}

export function normalizeRoomCode(raw: string): string {
  const cleaned = raw.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
  if (!cleaned) return '';
  if (cleaned.startsWith('APX-')) return cleaned;
  if (/^[A-Z0-9]{6}$/.test(cleaned) || /^\d{4}$/.test(cleaned)) {
    return `APX-${cleaned}`;
  }
  if (cleaned.startsWith('APX') && cleaned.length >= 7) {
    return `APX-${cleaned.slice(3)}`;
  }
  return cleaned;
}

export function roomCodeToPeerId(roomCode: string): string {
  return `apex-pong-${normalizeRoomCode(roomCode)}`;
}

type StateListener = (state: PeerSessionState) => void;
type MessageListener = (msg: PeerMessage) => void;

class PeerSessionManager {
  private peer: Peer | null = null;
  private conn: DataConnection | null = null;
  private localAthlete: Athlete | null = null;
  private hostSettings: LobbySettingsPayload | null = null;
  private stateListeners = new Set<StateListener>();
  private messageListeners = new Set<MessageListener>();

  private state: PeerSessionState = {
    status: 'idle',
    role: null,
    roomCode: '',
    remoteAthlete: null,
    syncedLobbySettings: null,
    errorMessage: null,
  };

  constructor() {
    if (typeof window !== 'undefined') {
      window.addEventListener('beforeunload', () => {
        if (this.peer && !this.peer.destroyed) {
          try {
            this.peer.destroy();
          } catch {
            // ignore
          }
        }
      });
    }
  }

  public getState(): PeerSessionState {
    return this.state;
  }

  public isConnected(): boolean {
    return this.state.status === 'connected' && Boolean(this.conn?.open);
  }

  public subscribeState(fn: StateListener): () => void {
    this.stateListeners.add(fn);
    fn(this.state);
    return () => {
      this.stateListeners.delete(fn);
    };
  }

  public subscribeMessage(fn: MessageListener): () => void {
    this.messageListeners.add(fn);
    return () => {
      this.messageListeners.delete(fn);
    };
  }

  private setState(partial: Partial<PeerSessionState>): void {
    this.state = { ...this.state, ...partial };
    this.stateListeners.forEach((fn) => fn(this.state));
  }

  private emitMessage(msg: PeerMessage): void {
    this.messageListeners.forEach((fn) => fn(msg));
  }

  public updateLocalAthlete(athlete: Athlete): void {
    this.localAthlete = athlete;
    if (this.conn?.open) {
      this.send({ type: 'hello', athlete });
    }
  }

  public updateHostLobbySettings(settings: LobbySettingsPayload): void {
    this.hostSettings = settings;
    if (this.state.role === 'host' && this.conn?.open) {
      this.send({ type: 'lobby_settings', ...settings });
    }
  }

  /**
   * Destroys any previous PeerJS instance, generates a fresh 6-char alphanumeric
   * room code, and silently retries up to 5 times on `unavailable-id` before
   * revealing the final available code in the UI.
   */
  public hostNewRoom(
    athlete: Athlete,
    initialSettings: LobbySettingsPayload
  ): void {
    this.disconnect(true);
    this.localAthlete = athlete;
    this.hostSettings = initialSettings;

    this.setState({
      status: 'registering',
      role: 'host',
      roomCode: '',
      remoteAthlete: null,
      syncedLobbySettings: initialSettings,
      errorMessage: null,
    });

    this.attemptHostRegistration(1);
  }

  private attemptHostRegistration(attempt: number): void {
    const code = generateRoomCode();
    const peerId = roomCodeToPeerId(code);
    const peer = new Peer(peerId, { debug: 0 });
    this.peer = peer;

    peer.on('open', () => {
      if (this.peer !== peer) return;
      this.setState({
        status: 'hosting',
        role: 'host',
        roomCode: code,
        errorMessage: null,
      });
    });

    peer.on('connection', (incoming) => {
      if (this.peer !== peer) return;
      if (this.conn && this.conn.open) {
        incoming.close();
        return;
      }
      this.attachConnection(incoming, 'host');
    });

    peer.on('error', (err: { type?: string; message?: string }) => {
      if (this.peer !== peer) return;
      if (err?.type === 'unavailable-id') {
        try {
          peer.destroy();
        } catch {
          // ignore
        }
        this.peer = null;

        if (attempt < MAX_HOST_RETRIES) {
          this.attemptHostRegistration(attempt + 1);
          return;
        }
        this.setState({
          status: 'error',
          roomCode: '',
          errorMessage: 'Could not reserve a unique room code after 5 attempts. Click New Code to retry.',
        });
        return;
      }
      this.setState({
        status: 'error',
        errorMessage: err?.message || 'PeerJS signaling connection error.',
      });
    });
  }

  /** Connects as Guest to Host Peer ID `apex-pong-<roomCode>` */
  public joinRoom(rawRoomCode: string, athlete: Athlete): void {
    const code = normalizeRoomCode(rawRoomCode);
    if (!code) {
      this.setState({ status: 'error', errorMessage: 'Please enter a valid room code.' });
      return;
    }

    this.disconnect(false);
    this.localAthlete = athlete;

    this.setState({
      status: 'connecting',
      role: 'guest',
      roomCode: code,
      remoteAthlete: null,
      syncedLobbySettings: null,
      errorMessage: null,
    });

    const peer = new Peer({ debug: 0 });
    this.peer = peer;

    const targetPeerId = roomCodeToPeerId(code);
    let settled = false;

    const timeout = window.setTimeout(() => {
      if (!settled && this.peer === peer && this.state.status === 'connecting') {
        this.setState({
          status: 'error',
          errorMessage: `Timed out connecting to room ${code}. Check that the host lobby is open.`,
        });
      }
    }, 12000);

    peer.on('open', () => {
      if (this.peer !== peer) return;
      const conn = peer.connect(targetPeerId, { reliable: true, serialization: 'json' });
      this.attachConnection(conn, 'guest', () => {
        settled = true;
        window.clearTimeout(timeout);
      });
    });

    peer.on('error', (err: { type?: string; message?: string }) => {
      if (this.peer !== peer) return;
      settled = true;
      window.clearTimeout(timeout);
      const friendly =
        err?.type === 'peer-unavailable'
          ? `Room ${code} was not found. Make sure the host has the lobby open.`
          : err?.message || 'Could not connect to peer.';
      this.setState({ status: 'error', errorMessage: friendly });
    });
  }

  private attachConnection(
    conn: DataConnection,
    role: OnlineRole,
    onOpenCb?: () => void
  ): void {
    this.conn = conn;

    conn.on('open', () => {
      if (this.conn !== conn) return;
      onOpenCb?.();
      this.setState({
        status: 'connected',
        role,
        errorMessage: null,
      });

      if (this.localAthlete) {
        this.send({ type: 'hello', athlete: this.localAthlete });
      }
      if (role === 'host' && this.hostSettings) {
        this.send({ type: 'lobby_settings', ...this.hostSettings });
      }
    });

    conn.on('data', (raw) => {
      if (this.conn !== conn) return;
      const msg = raw as PeerMessage;
      if (!msg || typeof msg !== 'object' || !('type' in msg)) return;

      if (msg.type === 'hello') {
        this.setState({ remoteAthlete: msg.athlete });
      } else if (msg.type === 'lobby_settings') {
        this.setState({
          syncedLobbySettings: {
            venueId: msg.venueId,
            pointsToWin: msg.pointsToWin,
            bestOf: msg.bestOf,
            speedMultiplier: msg.speedMultiplier,
            spinMultiplier: msg.spinMultiplier,
            unlimitedStamina: msg.unlimitedStamina,
          },
        });
      } else if (msg.type === 'leave') {
        this.handleRemoteClosed();
        this.emitMessage(msg);
        return;
      }

      this.emitMessage(msg);
    });

    conn.on('close', () => {
      if (this.conn !== conn) return;
      this.handleRemoteClosed();
    });

    conn.on('error', () => {
      if (this.conn !== conn) return;
      this.handleRemoteClosed();
    });
  }

  private handleRemoteClosed(): void {
    this.conn = null;
    if (this.state.role === 'host' && this.peer && !this.peer.destroyed) {
      // Host keeps room open waiting for a new friend!
      this.setState({
        status: 'hosting',
        remoteAthlete: null,
        errorMessage: null,
      });
    } else {
      this.setState({
        status: 'error',
        remoteAthlete: null,
        errorMessage: 'Opponent disconnected from the room.',
      });
    }
    this.emitMessage({ type: 'leave' });
  }

  public send(msg: PeerMessage): boolean {
    if (!this.conn || !this.conn.open) return false;
    try {
      this.conn.send(msg);
      return true;
    } catch {
      return false;
    }
  }

  public disconnect(notifyPeer = true): void {
    if (notifyPeer && this.conn?.open) {
      try {
        this.conn.send({ type: 'leave' } as PeerMessage);
      } catch {
        // ignore
      }
    }
    if (this.conn) {
      try {
        this.conn.close();
      } catch {
        // ignore
      }
      this.conn = null;
    }
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // ignore
      }
      this.peer = null;
    }
    this.setState({
      status: 'idle',
      role: null,
      roomCode: '',
      remoteAthlete: null,
      syncedLobbySettings: null,
      errorMessage: null,
    });
  }
}

export const peerSession = new PeerSessionManager();
