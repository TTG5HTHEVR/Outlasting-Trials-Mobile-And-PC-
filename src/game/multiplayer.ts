import {
  PartySnapshot,
  PlayerCustomization,
  PlayerLocation,
  PublicPartySummary,
  ThreatDifficulty,
  TrialId,
} from './types';

export interface MemberDelta {
  id: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  crouching: boolean;
  sprinting: boolean;
  moving: boolean;
  flashlightOn: boolean;
  location: PlayerLocation;
}

export interface MultiplayerHandlers {
  onConnectedChange?: (connected: boolean) => void;
  onWelcome?: (playerId: string) => void;
  onPartyState?: (party: PartySnapshot | null, joinedAsGuest?: boolean) => void;
  onPartyList?: (parties: PublicPartySummary[]) => void;
  onMemberState?: (delta: MemberDelta) => void;
  onMemberJoined?: (id: string, username: string) => void;
  onMemberLeft?: (id: string, username: string) => void;
  onTrialStarted?: (trialId: TrialId, difficulty: ThreatDifficulty, breakers: string[]) => void;
  onReturnToRoom?: (leaderId: string, leaderUsername: string) => void;
  onBreakerUpdated?: (breakerId: string, breakers: string[], unlocked: boolean, activatedBy: string) => void;
  onError?: (message: string) => void;
}

const USERNAME_KEY = 'ward_four_username';

export function loadSavedUsername(): string {
  try {
    const raw = localStorage.getItem(USERNAME_KEY);
    if (raw && raw.trim().length >= 2) return raw.trim().slice(0, 16);
  } catch {
    // ignore storage errors
  }
  const tag = Math.floor(100 + Math.random() * 899);
  return `Reagent ${tag}`;
}

export function saveUsername(name: string): string {
  const clean = name.replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, ' ').slice(0, 16);
  const finalName = clean.length >= 2 ? clean : 'Reagent';
  try {
    localStorage.setItem(USERNAME_KEY, finalName);
  } catch {
    // ignore
  }
  return finalName;
}

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private disposed = false;
  private reconnectTimer: number | null = null;
  private reconnectDelay = 900;
  private connected = false;
  private playerId: string | null = null;
  private lastParty: PartySnapshot | null = null;
  private username: string;
  private customization: PlayerCustomization;
  private handlers: MultiplayerHandlers;
  private lastSendAt = 0;

  constructor(
    username: string,
    customization: PlayerCustomization,
    handlers: MultiplayerHandlers,
  ) {
    this.username = username;
    this.customization = customization;
    this.handlers = handlers;
    this.connect();
  }

  public getPlayerId(): string | null {
    return this.playerId;
  }

  public getParty(): PartySnapshot | null {
    return this.lastParty;
  }

  public isConnected(): boolean {
    return this.connected;
  }

  public isLeader(): boolean {
    if (!this.lastParty || !this.playerId) return true;
    return this.lastParty.leaderId === this.playerId;
  }

  private connect(): void {
    if (this.disposed) return;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${protocol}//${window.location.host}/ws`;

    try {
      const ws = new WebSocket(url);
      this.ws = ws;

      ws.onopen = () => {
        if (this.disposed) {
          ws.close();
          return;
        }
        this.connected = true;
        this.reconnectDelay = 900;
        this.handlers.onConnectedChange?.(true);
        this.send({
          type: 'hello',
          username: this.username,
          customization: this.customization,
        });
      };

      ws.onmessage = (event) => {
        this.handleMessage(String(event.data));
      };

      ws.onclose = () => {
        if (this.disposed) return;
        this.connected = false;
        this.handlers.onConnectedChange?.(false);
        this.scheduleReconnect();
      };

      ws.onerror = () => {
        // Close event will trigger retry
      };
    } catch {
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect(): void {
    if (this.disposed || this.reconnectTimer !== null) return;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, this.reconnectDelay);
    this.reconnectDelay = Math.min(8000, Math.round(this.reconnectDelay * 1.6));
  }

  private send(payload: Record<string, unknown>): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify(payload));
  }

  private handleMessage(raw: string): void {
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return;
    }

    const type = String(msg.type || '');
    if (type === 'welcome') {
      this.playerId = String(msg.playerId || '');
      this.handlers.onWelcome?.(this.playerId);
      return;
    }
    if (type === 'party_state') {
      const party = (msg.party ?? null) as PartySnapshot | null;
      this.lastParty = party;
      this.handlers.onPartyState?.(party, Boolean(msg.joinedAsGuest));
      return;
    }
    if (type === 'party_left') {
      this.lastParty = null;
      this.handlers.onPartyState?.(null, false);
      return;
    }
    if (type === 'party_list') {
      this.handlers.onPartyList?.((msg.parties ?? []) as PublicPartySummary[]);
      return;
    }
    if (type === 'member_state') {
      this.handlers.onMemberState?.(msg as unknown as MemberDelta);
      return;
    }
    if (type === 'member_joined') {
      this.handlers.onMemberJoined?.(String(msg.id), String(msg.username));
      return;
    }
    if (type === 'member_left') {
      this.handlers.onMemberLeft?.(String(msg.id), String(msg.username));
      return;
    }
    if (type === 'trial_started') {
      this.handlers.onTrialStarted?.(
        msg.trialId as TrialId,
        msg.difficulty as ThreatDifficulty,
        (msg.breakersActivated ?? []) as string[],
      );
      return;
    }
    if (type === 'return_to_room') {
      this.handlers.onReturnToRoom?.(String(msg.leaderId), String(msg.leaderUsername));
      return;
    }
    if (type === 'breaker_updated') {
      this.handlers.onBreakerUpdated?.(
        String(msg.breakerId),
        (msg.breakersActivated ?? []) as string[],
        Boolean(msg.unlocked),
        String(msg.activatedBy ?? 'Teammate'),
      );
      return;
    }
    if (type === 'error') {
      this.handlers.onError?.(String(msg.message ?? 'Connection error'));
    }
  }

  public requestPartyList(): void {
    this.send({ type: 'list_parties' });
  }

  public updateProfile(username: string, customization: PlayerCustomization): void {
    this.username = username;
    this.customization = customization;
    this.send({ type: 'update_profile', username, customization });
  }

  public createParty(trialId: TrialId, difficulty: ThreatDifficulty): void {
    this.send({
      type: 'create_party',
      username: this.username,
      customization: this.customization,
      trialId,
      difficulty,
    });
  }

  public joinParty(code: string): void {
    this.send({
      type: 'join_party',
      code: code.trim().toUpperCase(),
      username: this.username,
      customization: this.customization,
    });
  }

  public leaveParty(): void {
    this.send({ type: 'leave_party' });
  }

  public setTrial(trialId: TrialId, difficulty: ThreatDifficulty): void {
    this.send({ type: 'set_trial', trialId, difficulty });
  }

  public startTrial(trialId: TrialId, difficulty: ThreatDifficulty): void {
    this.send({ type: 'start_trial', trialId, difficulty });
  }

  public returnPartyToRoom(): void {
    this.send({ type: 'return_room' });
  }

  public sendPlayerState(state: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    crouching: boolean;
    sprinting: boolean;
    moving: boolean;
    flashlightOn: boolean;
    location: PlayerLocation;
  }): void {
    if (!this.lastParty || !this.connected) return;
    const now = performance.now();
    if (now - this.lastSendAt < 65) return; // ~15Hz throttle
    this.lastSendAt = now;
    this.send({ type: 'player_state', ...state });
  }

  public sendBreakerActivated(breakerId: string): void {
    if (!this.lastParty || !this.connected) return;
    this.send({ type: 'breaker_activate', breakerId });
  }

  public sendEscaped(elapsedSeconds: number): void {
    if (!this.lastParty || !this.connected) return;
    this.send({ type: 'escaped', elapsedSeconds });
  }

  public sendCaught(): void {
    if (!this.lastParty || !this.connected) return;
    this.send({ type: 'caught' });
  }

  public dispose(): void {
    this.disposed = true;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }
}
