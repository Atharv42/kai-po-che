export type ThemeId = 'ahmedabad' | 'delhi' | 'jaipur';
export type GameMode = 'quick_duel' | 'career' | 'battle_royale' | 'chhat_duel';
export type ScreenState = 'title' | 'career' | 'shop' | 'studio' | 'friends_lobby' | 'playing' | 'paused' | 'result';
export type KitePatternStyle = 'diamond' | 'stripes' | 'sunburst' | 'polka' | 'tricolor';
export type KiteTailStyle = 'ribbon' | 'tassels' | 'lantern';

export interface CustomKiteDesign {
  primaryColor: string;
  secondaryColor: string;
  pattern: KitePatternStyle;
  tailStyle: KiteTailStyle;
  slogan: string;
}
export type KiteId = 'aadhi' | 'patang' | 'guddi' | 'tukkal';
export type ManjhaId = 'saddi' | 'surti' | 'bareilly';
export type FirkiId = 'bamboo' | 'steel' | 'lac';
export type ControlTactic = 'neutral' | 'kheech' | 'dheel';
export type AIPersonality = 'aggressive' | 'tactician' | 'drifter' | 'ace';

export interface Vec2 {
  x: number;
  y: number;
}

export interface KiteSpec {
  id: KiteId;
  name: string;
  hindiTag: string;
  description: string;
  cost: number;
  mass: number;
  turnRate: number;
  lift: number;
  drag: number;
  stability: number;
  kheechBoost: number;
  dheelDrift: number;
  scale: number;
  hasLantern: boolean;
  stats: {
    agility: number;
    lift: number;
    stability: number;
    speed: number;
  };
  palette: {
    primary: string;
    secondary: string;
    accent: string;
    tail: string;
  };
}

export interface ManjhaSpec {
  id: ManjhaId;
  name: string;
  origin: string;
  description: string;
  cost: number;
  sharpness: number;
  tensileLimit: number;
  windDrag: number;
  heatRate: number;
  color: string;
  glintColor: string;
  stats: {
    sharpness: number;
    strength: number;
    drag: number;
  };
}

export interface FirkiSpec {
  id: FirkiId;
  name: string;
  description: string;
  cost: number;
  lapetSpeed: number;
  maxLineLength: number;
  slackReleaseSpeed: number;
  accentColor: string;
  stats: {
    lapet: number;
    length: number;
    dheelFlow: number;
  };
}

export type ObjectiveType =
  | 'cuts'
  | 'dheel_wins'
  | 'loot'
  | 'pech_wins'
  | 'no_self_snap';

export interface StageObjective {
  id: string;
  type: ObjectiveType;
  label: string;
  target: number;
}

export interface CareerStage {
  id: string;
  index: number;
  city: string;
  title: string;
  subtitle: string;
  themeId: ThemeId;
  aiCount: number;
  respawnWaves: number;
  aiSkill: number;
  aiPersonalities: AIPersonality[];
  windBaseStrength: number;
  gustMultiplier: number;
  rewardCoins: number;
  objectives: StageObjective[];
  callout: string;
}

export interface PlayerProgress {
  version: number;
  coins: number;
  unlockedKites: KiteId[];
  unlockedManjha: ManjhaId[];
  unlockedFirki: FirkiId[];
  equippedKite: KiteId;
  equippedManjha: ManjhaId;
  equippedFirki: FirkiId;
  completedStages: Record<string, { stars: number; bestScore: number }>;
  highScore: number;
  totalCuts: number;
  totalLoots: number;
  battleRoyaleWins: number;
  muted: boolean;
}

export interface KiteString {
  points: Vec2[];
  prevPoints: Vec2[];
  anchor: Vec2;
  activeLength: number;
  targetLength: number;
  maxLength: number;
  segmentCount: number;
  tension: number; // 0..1
  slackVelocity: number; // + pulling in, - releasing out
  cutIndex: number | null;
  cutTailPoints: Vec2[];
  stubPoints: Vec2[];
  stubLife: number;
  vibration: number;
}

export interface KiteEntity {
  id: string;
  name: string;
  isPlayer: boolean;
  kiteId: KiteId;
  manjhaId: ManjhaId;
  firkiId: FirkiId;
  spec: KiteSpec;
  manjha: ManjhaSpec;
  firki: FirkiSpec;
  colors: {
    primary: string;
    secondary: string;
    accent: string;
    tail: string;
  };
  customDesign?: CustomKiteDesign;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number; // radians, nose direction
  angVel: number;
  tailPoints: Vec2[];
  lanternAngle: number;
  lanternAngVel: number;
  string: KiteString;
  tactic: ControlTactic;
  tacticTime: number;
  steerInput: number; // -1..1
  lineIntegrity: number; // 0..100
  tensionHeat: number; // 0..1 (over-pull risk)
  isCut: boolean;
  cutTimer: number;
  isLooted: boolean;
  lootClaimTimer: number;
  tumbleSpin: number;
  alive: boolean;
  aiPersonality: AIPersonality;
  aiSkill: number;
  aiThinkTimer: number;
  aiTargetX: number;
  aiTargetY: number;
  aiDesiredTactic: ControlTactic;
  aiPechReactionTimer: number;
  aiLastPechChoice: ControlTactic;
  activePechId: string | null;
  pechCooldowns: Record<string, number>;
  respawnTimer: number;
  outOfZoneTimer: number;
  flashTimer: number;
}

export interface PechState {
  id: string;
  kiteAId: string;
  kiteBId: string;
  segA: number;
  segB: number;
  x: number;
  y: number;
  angleDiff: number; // 0..pi/2 normalized sharpness
  relativeSpeed: number;
  balance: number; // -1 (B winning) .. 1 (A winning)
  aDamagePerSec: number;
  bDamagePerSec: number;
  dheelCounterSide: 'A' | 'B' | null;
  sparkTimer: number;
  duration: number;
  aDheelTime: number;
  bDheelTime: number;
  aKheechTime: number;
  bKheechTime: number;
  disengageTimer: number;
  tensionWarningA: number;
  tensionWarningB: number;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  kind: 'spark' | 'confetti' | 'smoke' | 'firework' | 'ring';
  rot: number;
  rotSpeed: number;
  gravity: number;
}

export interface Firework {
  x: number;
  y: number;
  vx: number;
  vy: number;
  targetY: number;
  color: string;
  exploded: boolean;
}

export interface BannerEvent {
  id: number;
  text: string;
  subtext?: string;
  tone: 'gold' | 'teal' | 'rose' | 'indigo';
  life: number;
  maxLife: number;
}

export interface FloatingCallout {
  id: number;
  x: number;
  y: number;
  text: string;
  senderName: string;
  isPlayer: boolean;
  life: number;
  maxLife: number;
}

export interface WindState {
  angle: number; // radians, direction wind blows TOWARD
  speed: number; // px/sec-equivalent wind power (40..170)
  baseAngle: number;
  baseSpeed: number;
  gustIntensity: number; // 0..1
  gustPhase: number;
  time: number;
  safeZone?: {
    x: number;
    y: number;
    radius: number;
    targetRadius: number;
    minRadius: number;
    shrinkRate: number;
  };
}

export interface MatchStats {
  cuts: number;
  dheelWins: number;
  pechWins: number;
  loots: number;
  selfSnaps: number;
  score: number;
  coinsEarned: number;
  durationSec: number;
  placement: number;
  totalKites: number;
  longestPechSec?: number;
}

export interface ObjectiveProgress {
  id: string;
  label: string;
  current: number;
  target: number;
  completed: boolean;
  failed?: boolean;
}

export interface MatchResult {
  victory: boolean;
  mode: GameMode;
  stageId?: string;
  stageTitle?: string;
  themeId: ThemeId;
  reason: string;
  stats: MatchStats;
  objectives: ObjectiveProgress[];
  starsEarned: number;
  newHighScore: boolean;
  multiplayer?: {
    roomCode: string;
    format: 'single' | 'bo3';
    myName: string;
    opponentName: string;
    myRounds: number;
    opponentRounds: number;
    longestPechSec: number;
    myRematchReady: boolean;
    opponentRematchReady: boolean;
    opponentConnected: boolean;
    winningDesign?: CustomKiteDesign;
    winningKiteId?: KiteId;
  };
  cardKiteId?: KiteId;
  cardDesign?: CustomKiteDesign;
}

export interface HUDSnapshot {
  screen: ScreenState;
  mode: GameMode;
  themeId: ThemeId;
  stageTitle?: string;
  windAngleDeg: number;
  windSpeedKnots: number;
  gustIntensity: number;
  aliveCount: number;
  totalKites: number;
  score: number;
  coins: number;
  matchCoins: number;
  cuts: number;
  loots: number;
  lineLengthRatio: number; // 0..1
  lineIntegrity: number; // 0..100
  tension: number; // 0..1
  tensionHeat: number; // 0..1
  playerTactic: ControlTactic;
  outOfZone: boolean;
  zoneRadiusRatio: number;
  activePech: {
    opponentName: string;
    playerIntegrity: number;
    opponentIntegrity: number;
    playerHeat: number;
    opponentHeat: number;
    playerTactic: ControlTactic;
    opponentTactic: ControlTactic;
    dheelCounter: 'player' | 'opponent' | null;
    angleDeg: number;
    frictionPct: number;
  } | null;
  objectives: ObjectiveProgress[];
  banner: BannerEvent | null;
  cutCamActive: boolean;
  muted: boolean;
  result: MatchResult | null;
  showHints: boolean;
  multiplayer?: {
    roomCode: string;
    pingMs: number;
    myName: string;
    opponentName: string;
    myRounds: number;
    opponentRounds: number;
    maxWins: number;
    roundNumber: number;
    countdownSec: number;
    disconnectCountdownSec: number;
    opponentDisconnected: boolean;
    calloutCooldown: number;
  } | null;
}

export interface InputState {
  left: boolean;
  right: boolean;
  kheech: boolean;
  dheel: boolean;
  pointerActive: boolean;
  pointerWorldX: number;
  pointerWorldY: number;
  touchSteer: number; // -1..1
}
