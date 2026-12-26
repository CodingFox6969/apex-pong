import React from 'react';
import { ChevronRight, RotateCcw, Trophy, X } from 'lucide-react';
import { Athlete, DifficultyId, Language, MatchConfig, TournamentBracket, TournamentMatch } from '../types/game';
import { PLAYSTYLE_ARCHETYPES, VENUE_PRESETS } from '../data/presets';
import { soundEngine } from '../audio/soundEngine';

export function createTournamentBracket(player: Athlete, allAthletes: Athlete[]): TournamentBracket {
  // Pick 7 opponents (cycling defaults if fewer than 7 others exist)
  const pool = allAthletes.filter((a) => a.id !== player.id);
  const opponents: Athlete[] = [];
  for (let i = 0; i < 7; i++) {
    const base = pool[i % pool.length] ?? player;
    opponents.push({
      ...base,
      id: `${base.id}_tour_${i}`,
      name: i < pool.length ? base.name : `${base.name} II`,
    });
  }

  const matches: TournamentMatch[] = [
    // Round 0: Quarterfinals (4 matches)
    { id: 'qf_0', round: 0, slot: 0, p1: player, p2: opponents[0], winnerId: null },
    { id: 'qf_1', round: 0, slot: 1, p1: opponents[1], p2: opponents[2], winnerId: null },
    { id: 'qf_2', round: 0, slot: 2, p1: opponents[3], p2: opponents[4], winnerId: null },
    { id: 'qf_3', round: 0, slot: 3, p1: opponents[5], p2: opponents[6], winnerId: null },
    // Round 1: Semifinals (2 matches)
    { id: 'sf_0', round: 1, slot: 0, p1: null, p2: null, winnerId: null },
    { id: 'sf_1', round: 1, slot: 1, p1: null, p2: null, winnerId: null },
    // Round 2: Final (1 match)
    { id: 'final_0', round: 2, slot: 0, p1: null, p2: null, winnerId: null },
  ];

  return {
    active: true,
    playerAthleteId: player.id,
    venueId: VENUE_PRESETS[0].id,
    matches,
    championId: null,
  };
}

export function advanceTournamentBracket(
  bracket: TournamentBracket,
  playerWon: boolean,
  scoreText: string
): TournamentBracket {
  const next: TournamentBracket = {
    ...bracket,
    matches: bracket.matches.map((m) => ({ ...m })),
  };

  // Find active player match
  const playerMatch = next.matches.find(
    (m) =>
      !m.winnerId &&
      (m.p1?.id === bracket.playerAthleteId || m.p2?.id === bracket.playerAthleteId)
  );
  if (!playerMatch || !playerMatch.p1 || !playerMatch.p2) return next;

  const round = playerMatch.round;
  playerMatch.winnerId = playerWon
    ? bracket.playerAthleteId
    : playerMatch.p1.id === bracket.playerAthleteId
    ? playerMatch.p2.id
    : playerMatch.p1.id;
  playerMatch.scoreText = scoreText;

  // Simulate all other unresolved matches in the same round
  for (const m of next.matches) {
    if (m.round === round && !m.winnerId && m.p1 && m.p2) {
      const p1Score = m.p1.stats.power + m.p1.stats.control + Math.random() * 25;
      const p2Score = m.p2.stats.power + m.p2.stats.control + Math.random() * 25;
      const winP1 = p1Score >= p2Score;
      m.winnerId = winP1 ? m.p1.id : m.p2.id;
      const loserPts = 5 + Math.floor(Math.random() * 5);
      m.scoreText = winP1 ? `11 - ${loserPts}` : `${loserPts} - 11`;
    }
  }

  // Populate next round slots
  const getWinner = (m: TournamentMatch): Athlete | null => {
    if (!m.winnerId) return null;
    if (m.p1?.id === m.winnerId) return m.p1;
    if (m.p2?.id === m.winnerId) return m.p2;
    return null;
  };

  if (round === 0) {
    const sf0 = next.matches.find((m) => m.id === 'sf_0')!;
    const sf1 = next.matches.find((m) => m.id === 'sf_1')!;
    sf0.p1 = getWinner(next.matches[0]);
    sf0.p2 = getWinner(next.matches[1]);
    sf1.p1 = getWinner(next.matches[2]);
    sf1.p2 = getWinner(next.matches[3]);
  } else if (round === 1) {
    const fin = next.matches.find((m) => m.id === 'final_0')!;
    fin.p1 = getWinner(next.matches[4]);
    fin.p2 = getWinner(next.matches[5]);
  } else if (round === 2) {
    next.championId = playerMatch.winnerId;
  }

  if (!playerWon) {
    // Player eliminated — finalize bracket display
    next.championId = playerMatch.winnerId;
  }

  return next;
}

interface TournamentViewProps {
  language: Language;
  bracket: TournamentBracket;
  playerAthlete: Athlete;
  onResetBracket: () => void;
  onPlayMatch: (config: MatchConfig) => void;
  onClose: () => void;
}

const ROUND_DIFFICULTY: DifficultyId[] = ['club', 'regional', 'national'];
const ROUND_VENUES = ['ittf_obsidian', 'olympic_blue', 'cyber_ember'];

export const TournamentView: React.FC<TournamentViewProps> = ({
  language,
  bracket,
  playerAthlete,
  onResetBracket,
  onPlayMatch,
  onClose,
}) => {
  const zh = language === 'zh';

  const nextPlayerMatch = bracket.matches.find(
    (m) =>
      !m.winnerId &&
      m.p1 &&
      m.p2 &&
      (m.p1.id === bracket.playerAthleteId || m.p2.id === bracket.playerAthleteId)
  );

  const playerIsChampion = bracket.championId === bracket.playerAthleteId;
  const playerEliminated = Boolean(bracket.championId) && !playerIsChampion;

  const handleLaunchRound = () => {
    if (!nextPlayerMatch || !nextPlayerMatch.p1 || !nextPlayerMatch.p2) return;
    soundEngine.playUiClick();
    const cpu =
      nextPlayerMatch.p1.id === bracket.playerAthleteId
        ? nextPlayerMatch.p2
        : nextPlayerMatch.p1;
    onPlayMatch({
      mode: 'tournament',
      playerAthlete,
      cpuAthlete: cpu,
      venueId: ROUND_VENUES[nextPlayerMatch.round] ?? 'ittf_obsidian',
      pointsToWin: 11,
      bestOf: nextPlayerMatch.round === 2 ? 3 : 1,
      difficulty: ROUND_DIFFICULTY[nextPlayerMatch.round] ?? 'regional',
      tutorialSlowMo: false,
      speedMultiplier: 1.0,
      spinMultiplier: 1.0,
      unlimitedStamina: false,
      tournamentRound: nextPlayerMatch.round,
    });
  };

  const renderMatchCard = (m: TournamentMatch) => {
    const isNext = nextPlayerMatch?.id === m.id;
    const renderSlot = (ath: Athlete | null) => {
      const isWinner = Boolean(ath && m.winnerId === ath.id);
      const isPlayer = Boolean(ath && ath.id === bracket.playerAthleteId);
      return (
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '6px 9px',
            borderRadius: 7,
            background: isWinner
              ? 'rgba(255,122,61,0.18)'
              : isPlayer
              ? 'rgba(255,255,255,0.06)'
              : 'rgba(255,255,255,0.025)',
            borderLeft: isPlayer ? '3px solid #FF7A3D' : '3px solid transparent',
            fontSize: 12,
          }}
        >
          <span style={{ fontWeight: isPlayer || isWinner ? 700 : 500, color: ath ? '#F5F5F4' : '#78716C' }}>
            {ath ? ath.name : 'TBD'}
          </span>
          {ath && (
            <span className="font-mono" style={{ fontSize: 10, color: isWinner ? '#FF7A3D' : '#78716C' }}>
              {ath.region}
            </span>
          )}
        </div>
      );
    };

    return (
      <div
        key={m.id}
        className="glass-card"
        style={{
          padding: 9,
          display: 'flex',
          flexDirection: 'column',
          gap: 5,
          borderColor: isNext ? '#FF7A3D' : undefined,
          boxShadow: isNext ? '0 0 22px rgba(255,122,61,0.22)' : undefined,
        }}
      >
        {renderSlot(m.p1)}
        {renderSlot(m.p2)}
        {m.scoreText && (
          <div className="font-mono" style={{ fontSize: 10, color: '#A8A29E', textAlign: 'right' }}>
            {m.scoreText}
          </div>
        )}
      </div>
    );
  };

  const qf = bracket.matches.filter((m) => m.round === 0);
  const sf = bracket.matches.filter((m) => m.round === 1);
  const fin = bracket.matches.filter((m) => m.round === 2);

  return (
    <div className="modal-backdrop">
      <div className="modal-box" style={{ maxWidth: 980 }}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Trophy size={22} color="#F59E0B" />
            <div>
              <div className="font-display" style={{ fontSize: 22, fontWeight: 700, lineHeight: 1 }}>
                {zh ? '赛事中心 · APEX 冠军杯 (8强单败淘汰)' : 'TOURNAMENT CENTER · APEX GRAND CUP'}
              </div>
              <div style={{ fontSize: 11, color: '#A8A29E', marginTop: 2 }}>
                {zh
                  ? '3 轮单败淘汰赛 · 11分制 · 逐轮升级 AI 强度'
                  : '3-Round Single Elimination · 11-Point Format · Escalating AI Tiers'}
              </div>
            </div>
          </div>
          <button className="btn-icon" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {playerIsChampion && (
            <div
              className="glass-card"
              style={{
                padding: 16,
                borderColor: '#F59E0B',
                background: 'linear-gradient(135deg, rgba(245,158,11,0.2), rgba(20,16,14,0.9))',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <div>
                <div className="font-display" style={{ fontSize: 24, fontWeight: 700, color: '#FBBF24' }}>
                  {zh ? '🏆 恭喜夺得决胜冠军杯！' : '🏆 APEX GRAND CUP CHAMPION!'}
                </div>
                <div style={{ fontSize: 12, color: '#E7E5E4', marginTop: 2 }}>
                  {playerAthlete.name} · {zh ? PLAYSTYLE_ARCHETYPES[playerAthlete.playstyle].nameZh : PLAYSTYLE_ARCHETYPES[playerAthlete.playstyle].nameEn}
                </div>
              </div>
              <button className="btn-primary" onClick={onResetBracket}>
                <RotateCcw size={15} />
                <span>{zh ? '开启新赛季' : 'Start New Cup'}</span>
              </button>
            </div>
          )}

          {playerEliminated && (
            <div
              className="glass-card"
              style={{
                padding: 14,
                borderColor: 'rgba(251,113,133,0.45)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
              }}
            >
              <span style={{ fontSize: 13, color: '#FDA4AF' }}>
                {zh ? '本轮遗憾止步，重整旗鼓再战新一届冠军杯！' : 'Eliminated from this Cup — reset the bracket to compete again!'}
              </span>
              <button className="btn-secondary" onClick={onResetBracket}>
                <RotateCcw size={14} />
                <span>{zh ? '重新开赛' : 'New Bracket'}</span>
              </button>
            </div>
          )}

          {/* 3-COLUMN BRACKET TREE */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 18, alignItems: 'center' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div className="badge-pill" style={{ alignSelf: 'flex-start' }}>
                {zh ? '1/4 决赛 · CLUB AI' : 'QUARTERFINALS · CLUB AI'}
              </div>
              {qf.map(renderMatchCard)}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
              <div className="badge-pill" style={{ alignSelf: 'flex-start' }}>
                {zh ? '半决赛 · REGIONAL AI' : 'SEMIFINALS · REGIONAL AI'}
              </div>
              {sf.map(renderMatchCard)}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="badge-pill badge-accent" style={{ alignSelf: 'flex-start' }}>
                {zh ? '总决赛 · NATIONAL AI' : 'GRAND FINAL · NATIONAL AI'}
              </div>
              {fin.map(renderMatchCard)}
            </div>
          </div>
        </div>

        <div className="modal-footer">
          <button className="btn-secondary" onClick={onResetBracket}>
            <RotateCcw size={14} />
            <span>{zh ? '重置签表' : 'Reset Bracket'}</span>
          </button>

          <div style={{ display: 'flex', gap: 10 }}>
            <button className="btn-secondary" onClick={onClose}>
              {zh ? '返回大厅' : 'Close'}
            </button>
            {nextPlayerMatch && (
              <button className="btn-primary" onClick={handleLaunchRound}>
                <span>
                  {nextPlayerMatch.round === 0
                    ? zh ? '出战 1/4 决赛' : 'Play Quarterfinal'
                    : nextPlayerMatch.round === 1
                    ? zh ? '出战半决赛' : 'Play Semifinal'
                    : zh ? '出战总决赛' : 'Play Grand Final'}
                </span>
                <ChevronRight size={16} />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
