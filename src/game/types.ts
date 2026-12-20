export type GamePhase =
  | 'onboarding'
  | 'tutorial'
  | 'title'
  | 'waking'
  | 'room'
  | 'lobby'
  | 'customize'
  | 'playing'
  | 'paused'
  | 'note'
  | 'jumpscare'
  | 'dead'
  | 'escaped';

export const USERNAME_PRESETS: string[] = [
  'Reagent 409',
  'NightWatcher',
  'WardRunner',
  'AshVoss',
  'QuietSteps',
  'SubLevel04',
  'ColdStorage',
  'HollowJack',
  'RedLight',
  'EchoSeven',
  'DrMercer',
  'LastShift',
];

export type TrialId = 'recon' | 'standard' | 'blackout';
export type ThreatDifficulty = 'standard' | 'intense' | 'psychosis';

export interface TrialDefinition {
  id: TrialId;
  code: string;
  title: string;
  sector: string;
  summary: string;
  requiredBreakers: number;
  startBattery: number;
  drainMultiplier: number;
  lightMultiplier: number;
  entitySpeedMultiplier: number;
  entitySightMultiplier: number;
}

export const TRIAL_OPTIONS: TrialDefinition[] = [
  {
    id: 'recon',
    code: 'T-01',
    title: 'Silent Recovery',
    sector: 'East & West Wings',
    summary: 'Restore 2 breakers and reach the south exit. Emergency lights remain dim and battery lasts longer.',
    requiredBreakers: 2,
    startBattery: 1.0,
    drainMultiplier: 0.72,
    lightMultiplier: 1.25,
    entitySpeedMultiplier: 0.85,
    entitySightMultiplier: 0.82,
  },
  {
    id: 'standard',
    code: 'T-02',
    title: 'Kill the Power',
    sector: 'Sub-Level 4 · Full Ward',
    summary: 'Restore all 3 auxiliary breakers across Isolation, Cold Storage, and Boiler Room to unlock the fire exit.',
    requiredBreakers: 3,
    startBattery: 1.0,
    drainMultiplier: 1.0,
    lightMultiplier: 1.0,
    entitySpeedMultiplier: 1.0,
    entitySightMultiplier: 1.0,
  },
  {
    id: 'blackout',
    code: 'T-03',
    title: 'Blackout Protocol',
    sector: 'Sub-Level 4 · No Power',
    summary: 'Restore all 3 breakers in near-total darkness while Patient 409 hunts faster and drains your battery.',
    requiredBreakers: 3,
    startBattery: 0.78,
    drainMultiplier: 1.45,
    lightMultiplier: 0.35,
    entitySpeedMultiplier: 1.18,
    entitySightMultiplier: 1.22,
  },
];

export interface DifficultyOption {
  id: ThreatDifficulty;
  label: string;
  detail: string;
  speedMult: number;
  sightMult: number;
  drainMult: number;
}

export const DIFFICULTY_OPTIONS: DifficultyOption[] = [
  { id: 'standard', label: 'Standard', detail: 'Balanced patrol', speedMult: 1.0, sightMult: 1.0, drainMult: 1.0 },
  { id: 'intense', label: 'Intense', detail: 'Faster pursuit', speedMult: 1.14, sightMult: 1.18, drainMult: 1.15 },
  { id: 'psychosis', label: 'Psychosis', detail: 'Relentless stalker', speedMult: 1.28, sightMult: 1.35, drainMult: 1.32 },
];

export type CameraMode = 'bodycam' | 'cinema' | 'nightvision';
export type GraphicsQuality = 'auto' | 'performance' | 'ultra';

export type HeadgearStyle = 'bare' | 'gasmask' | 'welder' | 'bandages' | 'nvg';
export type OutfitStyle = 'scrubs' | 'hazmat' | 'tactical' | 'striped' | 'jumpsuit';
export type RigStyle = 'light' | 'battery' | 'heavy' | 'minimal';
export type GloveStyle = 'bare' | 'rubber' | 'leather' | 'wraps';

export interface PlayerCustomization {
  headgear: HeadgearStyle;
  outfit: OutfitStyle;
  rig: RigStyle;
  gloves: GloveStyle;
  skinTone: string;
  accentColor: string;
}

export const DEFAULT_CUSTOMIZATION: PlayerCustomization = {
  headgear: 'nvg',
  outfit: 'scrubs',
  rig: 'battery',
  gloves: 'leather',
  skinTone: '#c6a288',
  accentColor: '#9b4a2a',
};

export const SKIN_TONES: Array<{ label: string; hex: string }> = [
  { label: 'Fair', hex: '#d8bc9f' },
  { label: 'Light', hex: '#c6a288' },
  { label: 'Tan', hex: '#a97f62' },
  { label: 'Brown', hex: '#7c553e' },
  { label: 'Deep', hex: '#4f3526' },
];

export const ACCENT_COLORS: Array<{ label: string; hex: string }> = [
  { label: 'Rust', hex: '#9b4a2a' },
  { label: 'Amber', hex: '#b68928' },
  { label: 'Olive', hex: '#586246' },
  { label: 'Slate', hex: '#4a5a68' },
  { label: 'Bone', hex: '#c4bca9' },
];

export const HEADGEAR_OPTIONS: Array<{ id: HeadgearStyle; label: string }> = [
  { id: 'bare', label: 'Bare' },
  { id: 'nvg', label: 'NVG Rig' },
  { id: 'gasmask', label: 'Gas Mask' },
  { id: 'welder', label: 'Welder Visor' },
  { id: 'bandages', label: 'Bandages' },
];

export const OUTFIT_OPTIONS: Array<{ id: OutfitStyle; label: string }> = [
  { id: 'scrubs', label: 'Scrubs' },
  { id: 'hazmat', label: 'Hazmat' },
  { id: 'tactical', label: 'Tactical' },
  { id: 'striped', label: 'Asylum' },
  { id: 'jumpsuit', label: 'Jumpsuit' },
];

export const RIG_OPTIONS: Array<{ id: RigStyle; label: string }> = [
  { id: 'minimal', label: 'Minimal' },
  { id: 'light', label: 'Straps' },
  { id: 'battery', label: 'Battery Rig' },
  { id: 'heavy', label: 'Heavy Harness' },
];

export const GLOVE_OPTIONS: Array<{ id: GloveStyle; label: string }> = [
  { id: 'bare', label: 'Bare' },
  { id: 'rubber', label: 'Surgical' },
  { id: 'leather', label: 'Leather' },
  { id: 'wraps', label: 'Taped' },
];

export interface NoteDocument {
  id: string;
  header: string;
  date: string;
  subject: string;
  body: string[];
  stamp?: string;
}

export interface HudState {
  phase: GamePhase;
  breakersOn: number;
  totalBreakers: number;
  battery: number; // 0..1
  stamina: number; // 0..1
  flashlightOn: boolean;
  nightVisionOn: boolean;
  crouching: boolean;
  hiding: boolean;
  threatLevel: number; // 0..1 proximity/terror intensity
  promptKey: string | null;
  promptLabel: string | null;
  activeNote: NoteDocument | null;
  elapsedSeconds: number;
  pointerLocked: boolean;
  statusMessage: string | null;
  batteriesCollected: number;
  notesRead: number;
  totalNotes: number;
  caughtCount: number;
  bestEscapeSeconds: number | null;
  performanceMode: boolean;
  activeTrialId: TrialId;
  activeDifficulty: ThreatDifficulty;
  wakeBlink: number; // 0 = eyes open, 1 = eyes closed
  tutorialStep: number; // 0..6
  tutorialTotal: number;
  tutorialLabel: string | null;
}

export type PlayerLocation = 'room' | 'trial';

export interface PartyMemberInfo {
  id: string;
  username: string;
  isLeader: boolean;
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
}

export interface PartySnapshot {
  code: string;
  leaderId: string;
  trialId: TrialId;
  difficulty: ThreatDifficulty;
  phase: 'room' | 'playing';
  breakersActivated: string[];
  members: PartyMemberInfo[];
}

export interface PublicPartySummary {
  code: string;
  leaderUsername: string;
  memberCount: number;
  maxMembers: number;
  trialId: TrialId;
  difficulty: ThreatDifficulty;
  phase: 'room' | 'playing';
}

export interface GameSettings {
  cameraMode: CameraMode;
  graphics: GraphicsQuality;
  sensitivity: number; // 0.3..2.0
  volume: number; // 0..1
  muted: boolean;
}

export const INITIAL_HUD_STATE: HudState = {
  phase: 'title',
  breakersOn: 0,
  totalBreakers: 3,
  battery: 1,
  stamina: 1,
  flashlightOn: true,
  nightVisionOn: false,
  crouching: false,
  hiding: false,
  threatLevel: 0,
  promptKey: null,
  promptLabel: null,
  activeNote: null,
  elapsedSeconds: 0,
  pointerLocked: false,
  statusMessage: null,
  batteriesCollected: 0,
  notesRead: 0,
  totalNotes: 4,
  caughtCount: 0,
  bestEscapeSeconds: null,
  performanceMode: false,
  activeTrialId: 'standard',
  activeDifficulty: 'standard',
  wakeBlink: 0,
  tutorialStep: 0,
  tutorialTotal: 7,
  tutorialLabel: null,
};

export const NOTE_DOCUMENTS: Record<string, NoteDocument> = {
  note_intake: {
    id: 'note_intake',
    header: 'St. Jude State Annex · Sub-Level 4',
    date: 'October 14, 1979',
    subject: 'Night Shift Transfer Order',
    body: [
      'Flooding on sub-level four knocked out the south stairwell interlock again. Maintenance isolated three auxiliary breakers before evacuating the east wing.',
      'To release the fire exit doors, restore Breaker 1 in the Isolation Wing (west), Breaker 2 in Cold Storage (northeast), and Breaker 3 in the Boiler Room (northwest).',
      'If you hear dragging in the pipes, kill your beam and get inside a steel locker. Do not run past Room 4-C.',
    ],
    stamp: 'PRIORITY',
  },
  note_isolation: {
    id: 'note_isolation',
    header: 'Ward Four Incident Log · Room 4-C',
    date: 'October 18, 1979',
    subject: 'Unaccounted Restraint Failure',
    body: [
      '02:14 — Patient 409 slipped the canvas cuffs during the brownout. Orderly checked the corridor with a halogen lantern; only wet footprints led toward the exam theater.',
      '02:31 — Do not shine the beam directly into his face from down the hall. He stops when he realizes you can see him. That is when he starts moving faster.',
    ],
    stamp: 'SEALED',
  },
  note_morgue: {
    id: 'note_morgue',
    header: 'Facility Maintenance Memo',
    date: 'October 20, 1979',
    subject: 'Cold Storage Condenser',
    body: [
      'Drainage pump failed at midnight. Standing water across the main hall is conducting faint glare from the emergency lamps — watch for movement in the reflections before rounding corners.',
      'Spare alkaline cells were left on the exam cart and beside the security desk.',
    ],
  },
  note_boiler: {
    id: 'note_boiler',
    header: 'Shift Handover · Scrap Paper',
    date: 'Undated',
    subject: 'To Whoever Comes Down Next',
    body: [
      'I flipped the last switch and the whole basement screamed. Emergency lighting flipped amber and I heard the heavy steel latch clack behind the reception desk.',
      'It stays in the boiler shadows when the pressure drops. Run south as soon as all three lights on the exit panel turn green.',
    ],
  },
};
