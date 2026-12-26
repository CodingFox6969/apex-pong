export type Language = 'en' | 'zh';

export type PlaystyleId =
  | 'power_looper'
  | 'close_table_speed'
  | 'control_placement'
  | 'modern_chopper'
  | 'short_game_specialist'
  | 'all_rounder';

export type DifficultyId =
  | 'beginner'
  | 'amateur'
  | 'club'
  | 'regional'
  | 'national'
  | 'super_tier';

export type GripStyle = 'shakehand' | 'penhold';
export type DominantHand = 'right' | 'left';
export type Gender = 'male' | 'female';
export type HairStyle = 'short' | 'spiky' | 'sleek' | 'ponytail';

export interface AthleteStats {
  defense: number;
  power: number;
  speed: number;
  control: number;
  stamina: number;
}

export interface AthleteAppearance {
  jerseyColor: string;
  shortsColor: string;
  skinTone: string;
  hairColor: string;
  hairStyle: HairStyle;
}

export interface AthleteEquipment {
  bladeId: string;
  rubberId: string;
}

export interface Athlete {
  id: string;
  name: string;
  region: string;
  gender: Gender;
  dominantHand: DominantHand;
  grip: GripStyle;
  playstyle: PlaystyleId;
  heightCm: number;
  stats: AthleteStats;
  appearance: AthleteAppearance;
  equipment: AthleteEquipment;
  isCustom?: boolean;
  title?: string;
}

export interface PlaystyleArchetype {
  id: PlaystyleId;
  nameEn: string;
  nameZh: string;
  shortDescEn: string;
  shortDescZh: string;
  defaultHeightCm: number;
  signatureEn: string;
  signatureZh: string;
  baseStats: AthleteStats;
  accentColor: string;
}

export interface BladePreset {
  id: string;
  nameEn: string;
  nameZh: string;
  descEn: string;
  descZh: string;
  speedBonus: number;
  controlBonus: number;
  spinBonus: number;
  price: number;
  woodColor: string;
  handleAccent: string;
}

export interface RubberPreset {
  id: string;
  nameEn: string;
  nameZh: string;
  descEn: string;
  descZh: string;
  speedBonus: number;
  spinBonus: number;
  controlBonus: number;
  price: number;
  forehandColor: string;
  backhandColor: string;
}

export interface VenuePreset {
  id: string;
  nameEn: string;
  nameZh: string;
  subtitleEn: string;
  subtitleZh: string;
  tableColor: string;
  tableApronColor: string;
  lineColor: string;
  floorColor: string;
  floorAccentColor: string;
  ambientTint: string;
  spotlightColor: string;
  badgeColor: string;
}

export interface DifficultyTier {
  id: DifficultyId;
  nameEn: string;
  nameZh: string;
  rating: number;
  descEn: string;
  descZh: string;
  reactionDelay: number; // seconds
  accuracy: number; // 0..1
  aggression: number; // 0..1
  spinHandling: number; // 0..1
  moveSpeed: number; // m/s
  errorRate: number; // 0..0.35
  rewardCoins: number;
}

export interface Keybinds {
  attack: string;
  push: string;
  lob: string;
  flick: string;
  stepAround: string;
  moveUp: string;
  moveDown: string;
  moveLeft: string;
  moveRight: string;
  help: string;
}

export interface GameSettings {
  language: Language;
  autoPositioning: boolean;
  landingIndicator: boolean;
  masterVolume: number;
  sfxEnabled: boolean;
  crowdEnabled: boolean;
  graphicsQuality: 'high' | 'medium' | 'low';
  showFps: boolean;
  mouseSensitivity: number;
  keybinds: Keybinds;
}

export type MatchMode = 'single' | 'tutorial' | 'tournament' | 'custom';
export type PointsPerGame = 6 | 11;
export type BestOfFormat = 1 | 3 | 5;
export type OnlineRole = 'host' | 'guest';

export interface OnlineMatchContext {
  role: OnlineRole;
  roomCode: string;
}

export interface GameScoreRecord {
  player: number;
  cpu: number;
}

export interface MatchSetupPrefs {
  pointsToWin: PointsPerGame;
  bestOf: BestOfFormat;
}

export interface MatchConfig {
  mode: MatchMode;
  playerAthlete: Athlete;
  cpuAthlete: Athlete;
  venueId: string;
  pointsToWin: PointsPerGame;
  bestOf: BestOfFormat;
  difficulty: DifficultyId;
  tutorialSlowMo: boolean;
  speedMultiplier: number;
  spinMultiplier: number;
  unlimitedStamina: boolean;
  tournamentRound?: number;
  online?: OnlineMatchContext;
}

export type ShotType =
  | 'serve_short_backspin'
  | 'serve_fast_topspin'
  | 'serve_heavy_sidespin'
  | 'counter_drive'
  | 'power_loop'
  | 'flat_smash'
  | 'backspin_push'
  | 'active_block'
  | 'defensive_lob'
  | 'deep_chop'
  | 'short_drop'
  | 'banana_flick';

export type SpinCategory = 'topspin' | 'backspin' | 'sidespin' | 'flat';

export interface ShotTelemetry {
  id: number;
  hitBy: 'player' | 'cpu';
  shotType: ShotType;
  labelEn: string;
  labelZh: string;
  speedKmh: number;
  spinRpm: number;
  spinType: SpinCategory;
  zoneSide: 'forehand' | 'backhand' | 'middle';
  zoneDepth: 'short' | 'mid' | 'deep';
  isRadarHighlight: boolean;
}

export type MatchPhase =
  | 'serve_ready'
  | 'serve_toss'
  | 'rally'
  | 'point_over'
  | 'game_over'
  | 'match_over';

export interface LiveHudState {
  phase: MatchPhase;
  playerScore: number;
  cpuScore: number;
  playerGamesWon: number;
  cpuGamesWon: number;
  currentGameNumber: number;
  bestOf: BestOfFormat;
  gameScores: GameScoreRecord[];
  pointsToWin: PointsPerGame;
  server: 'player' | 'cpu';
  isDeuce: boolean;
  rallyCount: number;
  stamina: number; // 0..100
  chargeRatio: number; // 0..1
  isCharging: boolean;
  isSteppingAround: boolean;
  promptEn: string;
  promptZh: string;
  pointBannerEn: string | null;
  pointBannerZh: string | null;
  lastTelemetry: ShotTelemetry | null;
  radarPopup: ShotTelemetry | null;
  aimNormX: number; // -1..1
  aimNormY: number; // -1..1
  fps: number;
  isPaused: boolean;
  tutorialPauseActive: boolean;
  tutorialTipEn: string | null;
  tutorialTipZh: string | null;
  tutorialSlowMo: boolean;
  canHitNow: boolean;
  recommendedShot: 'attack' | 'push' | 'lob' | 'flick' | 'serve' | null;
}

export interface MatchSummary {
  won: boolean;
  playerScore: number;
  cpuScore: number;
  playerGamesWon: number;
  cpuGamesWon: number;
  bestOf: BestOfFormat;
  pointsToWin: PointsPerGame;
  gameScores: GameScoreRecord[];
  longestRally: number;
  totalShots: number;
  winners: number;
  smashes: number;
  topSpeedKmh: number;
  peakSpinRpm: number;
  coinsEarned: number;
  mode: MatchMode;
  difficulty: DifficultyId;
  cpuName: string;
  tournamentRound?: number;
  isOnline1v1?: boolean;
}

export interface CareerStats {
  matchesPlayed: number;
  matchesWon: number;
  tournamentsWon: number;
  totalShots: number;
  longestRally: number;
  topSpeedKmh: number;
  peakSpinRpm: number;
  totalWinners: number;
  tutorialCompleted: boolean;
  rankingPoints: number;
}

export interface LeaderboardEntry {
  id: string;
  name: string;
  region: string;
  playstyle: PlaystyleId;
  points: number;
  winRate: number;
  isPlayer?: boolean;
}

export interface AchievementDef {
  id: string;
  titleEn: string;
  titleZh: string;
  descEn: string;
  descZh: string;
  rewardCoins: number;
  target: number;
  metric: keyof CareerStats;
}

export interface TournamentMatch {
  id: string;
  round: 0 | 1 | 2; // 0=QF, 1=SF, 2=Final
  slot: number;
  p1: Athlete | null;
  p2: Athlete | null;
  winnerId: string | null;
  scoreText?: string;
}

export interface TournamentBracket {
  active: boolean;
  playerAthleteId: string;
  venueId: string;
  matches: TournamentMatch[];
  championId: string | null;
}
