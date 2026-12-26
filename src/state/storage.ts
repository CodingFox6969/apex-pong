import {
  DEFAULT_ATHLETES,
  DEFAULT_SETTINGS,
} from '../data/presets';
import {
  Athlete,
  CareerStats,
  GameSettings,
  MatchSetupPrefs,
  MatchSummary,
  TournamentBracket,
} from '../types/game';

const KEYS = {
  ATHLETES: 'apex_pong_athletes_v1',
  SELECTED_ATHLETE: 'apex_pong_selected_athlete_v1',
  SETTINGS: 'apex_pong_settings_v1',
  STATS: 'apex_pong_stats_v1',
  COINS: 'apex_pong_coins_v1',
  UNLOCKED_GEAR: 'apex_pong_unlocked_gear_v1',
  UNLOCKED_ACHIEVEMENTS: 'apex_pong_achievements_v1',
  TOURNAMENT: 'apex_pong_tournament_v1',
  MATCH_PREFS: 'apex_pong_match_prefs_v1',
};

export const DEFAULT_CAREER_STATS: CareerStats = {
  matchesPlayed: 0,
  matchesWon: 0,
  tournamentsWon: 0,
  totalShots: 0,
  longestRally: 0,
  topSpeedKmh: 0,
  peakSpinRpm: 0,
  totalWinners: 0,
  tutorialCompleted: false,
  rankingPoints: 1500,
};

function safeParse<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function loadAthletes(): Athlete[] {
  const saved = safeParse<Athlete[] | null>(localStorage.getItem(KEYS.ATHLETES), null);
  if (!saved || saved.length === 0) {
    return DEFAULT_ATHLETES.map((a) => ({ ...a }));
  }
  // Ensure defaults remain available alongside custom athletes
  const ids = new Set(saved.map((a) => a.id));
  const merged = [...saved];
  for (const def of DEFAULT_ATHLETES) {
    if (!ids.has(def.id)) {
      merged.push({ ...def });
    }
  }
  return merged;
}

export function saveAthletes(athletes: Athlete[]): void {
  localStorage.setItem(KEYS.ATHLETES, JSON.stringify(athletes));
}

export function loadSelectedAthleteId(athletes: Athlete[]): string {
  const id = localStorage.getItem(KEYS.SELECTED_ATHLETE);
  if (id && athletes.some((a) => a.id === id)) return id;
  return athletes[0]?.id ?? DEFAULT_ATHLETES[0].id;
}

export function saveSelectedAthleteId(id: string): void {
  localStorage.setItem(KEYS.SELECTED_ATHLETE, id);
}

export function loadSettings(): GameSettings {
  const saved = safeParse<Partial<GameSettings>>(localStorage.getItem(KEYS.SETTINGS), {});
  return {
    ...DEFAULT_SETTINGS,
    ...saved,
    keybinds: {
      ...DEFAULT_SETTINGS.keybinds,
      ...(saved.keybinds ?? {}),
    },
  };
}

export function saveSettings(settings: GameSettings): void {
  localStorage.setItem(KEYS.SETTINGS, JSON.stringify(settings));
}

export function loadCareerStats(): CareerStats {
  const saved = safeParse<Partial<CareerStats>>(localStorage.getItem(KEYS.STATS), {});
  return {
    ...DEFAULT_CAREER_STATS,
    ...saved,
  };
}

export function saveCareerStats(stats: CareerStats): void {
  localStorage.setItem(KEYS.STATS, JSON.stringify(stats));
}

export function loadCoins(): number {
  const raw = localStorage.getItem(KEYS.COINS);
  if (raw === null) return 600; // generous starting balance for shop preview
  const num = Number(raw);
  return Number.isFinite(num) ? num : 600;
}

export function saveCoins(coins: number): void {
  localStorage.setItem(KEYS.COINS, String(Math.max(0, Math.round(coins))));
}

export function loadUnlockedGear(): string[] {
  return safeParse<string[]>(localStorage.getItem(KEYS.UNLOCKED_GEAR), [
    'all_wood_control',
    'carbon_attack',
    'tacky_spin',
    'tensor_speed',
  ]);
}

export function saveUnlockedGear(ids: string[]): void {
  localStorage.setItem(KEYS.UNLOCKED_GEAR, JSON.stringify(Array.from(new Set(ids))));
}

export function loadUnlockedAchievements(): string[] {
  return safeParse<string[]>(localStorage.getItem(KEYS.UNLOCKED_ACHIEVEMENTS), []);
}

export function saveUnlockedAchievements(ids: string[]): void {
  localStorage.setItem(KEYS.UNLOCKED_ACHIEVEMENTS, JSON.stringify(Array.from(new Set(ids))));
}

export function loadTournament(): TournamentBracket | null {
  return safeParse<TournamentBracket | null>(localStorage.getItem(KEYS.TOURNAMENT), null);
}

export function saveTournament(bracket: TournamentBracket | null): void {
  if (!bracket) {
    localStorage.removeItem(KEYS.TOURNAMENT);
  } else {
    localStorage.setItem(KEYS.TOURNAMENT, JSON.stringify(bracket));
  }
}

export function recordMatchIntoCareer(
  stats: CareerStats,
  summary: MatchSummary
): CareerStats {
  const next: CareerStats = {
    ...stats,
    matchesPlayed: stats.matchesPlayed + 1,
    matchesWon: stats.matchesWon + (summary.won ? 1 : 0),
    totalShots: stats.totalShots + summary.totalShots,
    longestRally: Math.max(stats.longestRally, summary.longestRally),
    topSpeedKmh: Math.max(stats.topSpeedKmh, summary.topSpeedKmh),
    peakSpinRpm: Math.max(stats.peakSpinRpm, summary.peakSpinRpm),
    totalWinners: stats.totalWinners + summary.winners,
    tutorialCompleted:
      stats.tutorialCompleted || summary.mode === 'tutorial',
    rankingPoints: Math.max(
      900,
      stats.rankingPoints + (summary.won ? 45 + (summary.mode === 'tournament' ? 35 : 0) : -18)
    ),
  };
  saveCareerStats(next);
  return next;
}

export function loadMatchSetupPrefs(): MatchSetupPrefs {
  const saved = safeParse<Partial<MatchSetupPrefs>>(
    localStorage.getItem(KEYS.MATCH_PREFS),
    {}
  );
  const pointsToWin = saved.pointsToWin === 6 || saved.pointsToWin === 11 ? saved.pointsToWin : 11;
  const bestOf = saved.bestOf === 1 || saved.bestOf === 3 || saved.bestOf === 5 ? saved.bestOf : 1;
  return { pointsToWin, bestOf };
}

export function saveMatchSetupPrefs(prefs: MatchSetupPrefs): void {
  localStorage.setItem(KEYS.MATCH_PREFS, JSON.stringify(prefs));
}

export function resetAllLocalData(): void {
  Object.values(KEYS).forEach((k) => localStorage.removeItem(k));
}
