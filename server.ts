import http from 'http';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import express from 'express';
import { WebSocket, WebSocketServer } from 'ws';
import { createServer as createViteServer } from 'vite';

type TrialId = 'recon' | 'standard' | 'blackout';
type ThreatDifficulty = 'standard' | 'intense' | 'psychosis';
type PlayerLocation = 'room' | 'trial';

interface PlayerCustomization {
  headgear: 'bare' | 'gasmask' | 'welder' | 'bandages' | 'nvg';
  outfit: 'scrubs' | 'hazmat' | 'tactical' | 'striped' | 'jumpsuit';
  rig: 'light' | 'battery' | 'heavy' | 'minimal';
  gloves: 'bare' | 'rubber' | 'leather' | 'wraps';
  skinTone: string;
  accentColor: string;
}

interface PartyMember {
  id: string;
  username: string;
  customization: PlayerCustomization;
  location: PlayerLocation;
  x: number;
  y: number;
  z: number;
  yaw: number;
  crouching: boolean;
  sprinting: boolean;
  moving: boolean;
  flashlightOn: boolean;
  escaped: boolean;
  caught: boolean;
  ws: WebSocket;
}

interface Party {
  code: string;
  leaderId: string;
  trialId: TrialId;
  difficulty: ThreatDifficulty;
  phase: 'room' | 'playing';
  breakersActivated: Set<string>;
  members: Map<string, PartyMember>;
  createdAt: number;
}

interface ClientSession {
  id: string;
  ws: WebSocket;
  username: string;
  customization: PlayerCustomization;
  partyCode: string | null;
  alive: boolean;
}

const MAX_PARTY_SIZE = 4;
const VALID_TRIALS = new Set<TrialId>(['recon', 'standard', 'blackout']);
const VALID_DIFFS = new Set<ThreatDifficulty>(['standard', 'intense', 'psychosis']);
const VALID_HEADGEAR = new Set(['bare', 'gasmask', 'welder', 'bandages', 'nvg']);
const VALID_OUTFIT = new Set(['scrubs', 'hazmat', 'tactical', 'striped', 'jumpsuit']);
const VALID_RIG = new Set(['light', 'battery', 'heavy', 'minimal']);
const VALID_GLOVES = new Set(['bare', 'rubber', 'leather', 'wraps']);

const DEFAULT_CUSTOM: PlayerCustomization = {
  headgear: 'nvg',
  outfit: 'scrubs',
  rig: 'battery',
  gloves: 'leather',
  skinTone: '#c6a288',
  accentColor: '#9b4a2a',
};

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const parties = new Map<string, Party>();
const sessions = new Map<WebSocket, ClientSession>();

function sanitizeUsername(raw: unknown, fallback = 'Reagent'): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, ' ');
  if (cleaned.length < 2) return fallback;
  return cleaned.slice(0, 16);
}

function sanitizeHex(raw: unknown, fallback: string): string {
  if (typeof raw === 'string' && /^#[0-9a-fA-F]{6}$/.test(raw)) return raw;
  return fallback;
}

function sanitizeCustomization(raw: unknown): PlayerCustomization {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_CUSTOM };
  const obj = raw as Record<string, unknown>;
  return {
    headgear: VALID_HEADGEAR.has(String(obj.headgear))
      ? (obj.headgear as PlayerCustomization['headgear'])
      : DEFAULT_CUSTOM.headgear,
    outfit: VALID_OUTFIT.has(String(obj.outfit))
      ? (obj.outfit as PlayerCustomization['outfit'])
      : DEFAULT_CUSTOM.outfit,
    rig: VALID_RIG.has(String(obj.rig))
      ? (obj.rig as PlayerCustomization['rig'])
      : DEFAULT_CUSTOM.rig,
    gloves: VALID_GLOVES.has(String(obj.gloves))
      ? (obj.gloves as PlayerCustomization['gloves'])
      : DEFAULT_CUSTOM.gloves,
    skinTone: sanitizeHex(obj.skinTone, DEFAULT_CUSTOM.skinTone),
    accentColor: sanitizeHex(obj.accentColor, DEFAULT_CUSTOM.accentColor),
  };
}

function clampNum(raw: unknown, min: number, max: number, fallback = 0): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return fallback;
  return Math.max(min, Math.min(max, raw));
}

function generateCode(): string {
  for (let attempt = 0; attempt < 30; attempt++) {
    let code = '';
    for (let i = 0; i < 4; i++) {
      code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
    }
    if (!parties.has(code)) return code;
  }
  return crypto.randomBytes(2).toString('hex').toUpperCase();
}

function sendJson(ws: WebSocket, payload: Record<string, unknown>): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function serializeParty(party: Party) {
  const members = Array.from(party.members.values()).map((m) => ({
    id: m.id,
    username: m.username,
    isLeader: m.id === party.leaderId,
    customization: m.customization,
    location: m.location,
    x: m.x,
    y: m.y,
    z: m.z,
    yaw: m.yaw,
    crouching: m.crouching,
    sprinting: m.sprinting,
    moving: m.moving,
    flashlightOn: m.flashlightOn,
    escaped: m.escaped,
    caught: m.caught,
  }));
  return {
    code: party.code,
    leaderId: party.leaderId,
    trialId: party.trialId,
    difficulty: party.difficulty,
    phase: party.phase,
    breakersActivated: Array.from(party.breakersActivated),
    members,
  };
}

function getPublicPartyList() {
  return Array.from(parties.values())
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 20)
    .map((p) => ({
      code: p.code,
      leaderUsername: p.members.get(p.leaderId)?.username ?? 'Unknown',
      memberCount: p.members.size,
      maxMembers: MAX_PARTY_SIZE,
      trialId: p.trialId,
      difficulty: p.difficulty,
      phase: p.phase,
    }));
}

function broadcastParty(party: Party, payload: Record<string, unknown>, excludeId?: string): void {
  const data = JSON.stringify(payload);
  for (const m of party.members.values()) {
    if (excludeId && m.id === excludeId) continue;
    if (m.ws.readyState === WebSocket.OPEN) {
      m.ws.send(data);
    }
  }
}

function broadcastPartyListAll(): void {
  const payload = JSON.stringify({ type: 'party_list', parties: getPublicPartyList() });
  for (const s of sessions.values()) {
    if (s.ws.readyState === WebSocket.OPEN) {
      s.ws.send(payload);
    }
  }
}

function leaveCurrentParty(session: ClientSession, notifySelf = false): void {
  if (!session.partyCode) return;
  const party = parties.get(session.partyCode);
  session.partyCode = null;
  if (!party) return;

  const removed = party.members.get(session.id);
  party.members.delete(session.id);

  if (notifySelf) {
    sendJson(session.ws, { type: 'party_left' });
  }

  if (party.members.size === 0) {
    parties.delete(party.code);
    broadcastPartyListAll();
    return;
  }

  // Automatically promote the next connected player if the leader leaves
  if (party.leaderId === session.id) {
    const next = party.members.values().next().value;
    if (next) party.leaderId = next.id;
  }

  broadcastParty(party, {
    type: 'member_left',
    id: session.id,
    username: removed?.username ?? session.username,
  });
  broadcastParty(party, {
    type: 'party_state',
    party: serializeParty(party),
  });
  broadcastPartyListAll();
}

function createRoomSpawnOffset(memberIndex: number): { x: number; z: number } {
  // Spread players cleanly around Sleep Room 04 center so nobody stacks on the same tile
  const offsets = [
    { x: 59.35, z: 0.15 },
    { x: 60.25, z: 0.55 },
    { x: 59.65, z: 1.15 },
    { x: 60.65, z: -0.25 },
  ];
  return offsets[memberIndex % offsets.length];
}

function handleMessage(session: ClientSession, raw: string): void {
  let msg: Record<string, unknown>;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return;
    msg = parsed as Record<string, unknown>;
  } catch {
    return;
  }

  const type = String(msg.type || '');

  if (type === 'hello') {
    session.username = sanitizeUsername(msg.username, session.username);
    session.customization = sanitizeCustomization(msg.customization);
    sendJson(session.ws, { type: 'party_list', parties: getPublicPartyList() });
    return;
  }

  if (type === 'list_parties') {
    sendJson(session.ws, { type: 'party_list', parties: getPublicPartyList() });
    return;
  }

  if (type === 'update_profile') {
    if (msg.username !== undefined) {
      session.username = sanitizeUsername(msg.username, session.username);
    }
    if (msg.customization !== undefined) {
      session.customization = sanitizeCustomization(msg.customization);
    }
    if (session.partyCode) {
      const party = parties.get(session.partyCode);
      const member = party?.members.get(session.id);
      if (party && member) {
        member.username = session.username;
        member.customization = session.customization;
        broadcastParty(party, { type: 'party_state', party: serializeParty(party) });
        broadcastPartyListAll();
      }
    }
    return;
  }

  if (type === 'create_party') {
    leaveCurrentParty(session, false);
    session.username = sanitizeUsername(msg.username, session.username);
    session.customization = sanitizeCustomization(msg.customization);

    const trialId = VALID_TRIALS.has(msg.trialId as TrialId)
      ? (msg.trialId as TrialId)
      : 'standard';
    const difficulty = VALID_DIFFS.has(msg.difficulty as ThreatDifficulty)
      ? (msg.difficulty as ThreatDifficulty)
      : 'standard';

    const code = generateCode();
    const spawn = createRoomSpawnOffset(0);
    const member: PartyMember = {
      id: session.id,
      username: session.username,
      customization: session.customization,
      location: 'room',
      x: spawn.x,
      y: 0,
      z: spawn.z,
      yaw: -0.24,
      crouching: false,
      sprinting: false,
      moving: false,
      flashlightOn: false,
      escaped: false,
      caught: false,
      ws: session.ws,
    };
    const party: Party = {
      code,
      leaderId: session.id,
      trialId,
      difficulty,
      phase: 'room',
      breakersActivated: new Set(),
      members: new Map([[session.id, member]]),
      createdAt: Date.now(),
    };
    parties.set(code, party);
    session.partyCode = code;

    sendJson(session.ws, {
      type: 'party_state',
      party: serializeParty(party),
      joinedAsGuest: false,
    });
    broadcastPartyListAll();
    return;
  }

  if (type === 'join_party') {
    const code = String(msg.code || '')
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 6);
    const party = parties.get(code);
    if (!party) {
      sendJson(session.ws, { type: 'error', message: `Party "${code || '?'}" not found` });
      return;
    }
    if (session.partyCode === code) {
      sendJson(session.ws, {
        type: 'party_state',
        party: serializeParty(party),
        joinedAsGuest: party.leaderId !== session.id,
      });
      return;
    }
    if (party.members.size >= MAX_PARTY_SIZE) {
      sendJson(session.ws, { type: 'error', message: `Party ${code} is full (${MAX_PARTY_SIZE}/${MAX_PARTY_SIZE})` });
      return;
    }

    leaveCurrentParty(session, false);
    session.username = sanitizeUsername(msg.username, session.username);
    session.customization = sanitizeCustomization(msg.customization);

    const spawn = createRoomSpawnOffset(party.members.size);
    const member: PartyMember = {
      id: session.id,
      username: session.username,
      customization: session.customization,
      location: party.phase === 'playing' ? 'trial' : 'room',
      x: party.phase === 'playing' ? 0 : spawn.x,
      y: 0,
      z: party.phase === 'playing' ? 18 : spawn.z,
      yaw: -0.24,
      crouching: false,
      sprinting: false,
      moving: false,
      flashlightOn: party.phase === 'playing',
      escaped: false,
      caught: false,
      ws: session.ws,
    };
    party.members.set(session.id, member);
    session.partyCode = code;

    const snapshot = serializeParty(party);
    sendJson(session.ws, {
      type: 'party_state',
      party: snapshot,
      joinedAsGuest: true,
    });
    broadcastParty(
      party,
      { type: 'member_joined', id: session.id, username: session.username },
      session.id,
    );
    broadcastParty(party, { type: 'party_state', party: snapshot }, session.id);
    if (party.phase === 'playing') {
      sendJson(session.ws, {
        type: 'trial_started',
        trialId: party.trialId,
        difficulty: party.difficulty,
        breakersActivated: Array.from(party.breakersActivated),
      });
    }
    broadcastPartyListAll();
    return;
  }

  if (type === 'leave_party') {
    leaveCurrentParty(session, true);
    return;
  }

  const party = session.partyCode ? parties.get(session.partyCode) : null;
  if (!party) return;

  if (type === 'set_trial') {
    if (party.leaderId !== session.id) return;
    if (VALID_TRIALS.has(msg.trialId as TrialId)) {
      party.trialId = msg.trialId as TrialId;
    }
    if (VALID_DIFFS.has(msg.difficulty as ThreatDifficulty)) {
      party.difficulty = msg.difficulty as ThreatDifficulty;
    }
    broadcastParty(party, { type: 'party_state', party: serializeParty(party) });
    broadcastPartyListAll();
    return;
  }

  if (type === 'start_trial') {
    if (party.leaderId !== session.id) {
      sendJson(session.ws, { type: 'error', message: 'Only the party leader can deploy a trial' });
      return;
    }
    if (VALID_TRIALS.has(msg.trialId as TrialId)) {
      party.trialId = msg.trialId as TrialId;
    }
    if (VALID_DIFFS.has(msg.difficulty as ThreatDifficulty)) {
      party.difficulty = msg.difficulty as ThreatDifficulty;
    }
    party.phase = 'playing';
    party.breakersActivated.clear();
    for (const m of party.members.values()) {
      m.location = 'trial';
      m.escaped = false;
      m.caught = false;
    }
    broadcastParty(party, {
      type: 'trial_started',
      trialId: party.trialId,
      difficulty: party.difficulty,
      breakersActivated: [],
    });
    broadcastParty(party, { type: 'party_state', party: serializeParty(party) });
    broadcastPartyListAll();
    return;
  }

  if (type === 'return_room') {
    if (party.leaderId !== session.id) return;
    party.phase = 'room';
    party.breakersActivated.clear();
    let idx = 0;
    for (const m of party.members.values()) {
      const sp = createRoomSpawnOffset(idx++);
      m.location = 'room';
      m.x = sp.x;
      m.y = 0;
      m.z = sp.z;
      m.yaw = -0.24;
      m.escaped = false;
      m.caught = false;
    }
    const leaderName = party.members.get(party.leaderId)?.username ?? 'Leader';
    broadcastParty(party, {
      type: 'return_to_room',
      leaderId: party.leaderId,
      leaderUsername: leaderName,
    });
    broadcastParty(party, { type: 'party_state', party: serializeParty(party) });
    broadcastPartyListAll();
    return;
  }

  if (type === 'player_state') {
    const member = party.members.get(session.id);
    if (!member) return;
    member.x = clampNum(msg.x, -80, 120, member.x);
    member.y = clampNum(msg.y, -2, 8, 0);
    member.z = clampNum(msg.z, -80, 80, member.z);
    member.yaw = clampNum(msg.yaw, -1000, 1000, member.yaw);
    member.crouching = Boolean(msg.crouching);
    member.sprinting = Boolean(msg.sprinting);
    member.moving = Boolean(msg.moving);
    member.flashlightOn = Boolean(msg.flashlightOn);
    member.location = msg.location === 'trial' ? 'trial' : 'room';

    broadcastParty(
      party,
      {
        type: 'member_state',
        id: member.id,
        x: member.x,
        y: member.y,
        z: member.z,
        yaw: member.yaw,
        crouching: member.crouching,
        sprinting: member.sprinting,
        moving: member.moving,
        flashlightOn: member.flashlightOn,
        location: member.location,
      },
      session.id,
    );
    return;
  }

  if (type === 'breaker_activate') {
    if (party.phase !== 'playing') return;
    const breakerId = String(msg.breakerId || '').replace(/[^\w-]/g, '').slice(0, 32);
    if (!breakerId || party.breakersActivated.has(breakerId)) return;
    party.breakersActivated.add(breakerId);
    const req = party.trialId === 'recon' ? 2 : 3;
    broadcastParty(party, {
      type: 'breaker_updated',
      breakerId,
      breakersActivated: Array.from(party.breakersActivated),
      unlocked: party.breakersActivated.size >= req,
      activatedBy: session.username,
    });
    return;
  }

  if (type === 'escaped' || type === 'caught') {
    const member = party.members.get(session.id);
    if (!member) return;
    if (type === 'escaped') member.escaped = true;
    else member.caught = true;
    broadcastParty(party, { type: 'party_state', party: serializeParty(party) });
    return;
  }
}

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, parties: parties.size, players: sessions.size });
  });

  app.get('/api/parties', (_req, res) => {
    res.json({ parties: getPublicPartyList() });
  });

  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(process.cwd(), 'dist');

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    const id = crypto.randomBytes(6).toString('hex');
    const session: ClientSession = {
      id,
      ws,
      username: `Reagent ${id.slice(0, 3).toUpperCase()}`,
      customization: { ...DEFAULT_CUSTOM },
      partyCode: null,
      alive: true,
    };
    sessions.set(ws, session);
    sendJson(ws, { type: 'welcome', playerId: id });
    sendJson(ws, { type: 'party_list', parties: getPublicPartyList() });

    ws.on('pong', () => {
      session.alive = true;
    });

    ws.on('message', (data) => {
      handleMessage(session, String(data));
    });

    ws.on('close', () => {
      leaveCurrentParty(session, false);
      sessions.delete(ws);
    });

    ws.on('error', () => {
      leaveCurrentParty(session, false);
      sessions.delete(ws);
    });
  });

  // Periodic ping/pong heartbeat to purge dropped connections
  const heartbeat = setInterval(() => {
    for (const [ws, session] of sessions.entries()) {
      if (!session.alive) {
        leaveCurrentParty(session, false);
        sessions.delete(ws);
        ws.terminate();
        continue;
      }
      session.alive = false;
      ws.ping();
    }
  }, 25000);

  wss.on('close', () => clearInterval(heartbeat));

  const port = Number(process.env.PORT) || 3000;
  server.listen(port, '0.0.0.0', () => {
    console.log(`Ward Four server listening on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Ward Four server:', err);
  process.exit(1);
});
