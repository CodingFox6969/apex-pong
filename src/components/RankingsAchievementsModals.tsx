import React from 'react';
import { Award, CheckCircle2, Coins, Trophy, X } from 'lucide-react';
import { Athlete, CareerStats, Language } from '../types/game';
import {
  ACHIEVEMENTS,
  NPC_LEADERBOARD,
  PLAYSTYLE_ARCHETYPES,
} from '../data/presets';

/* === RANKINGS MODAL === */
export const RankingsModal: React.FC<{
  language: Language;
  selectedAthlete: Athlete;
  career: CareerStats;
  onClose: () => void;
}> = ({ language, selectedAthlete, career, onClose }) => {
  const zh = language === 'zh';
  const winRate =
    career.matchesPlayed > 0
      ? Math.round((career.matchesWon / career.matchesPlayed) * 100)
      : 0;

  const board = [
    ...NPC_LEADERBOARD,
    {
      id: 'player_entry',
      name: `${selectedAthlete.name} (YOU)`,
      region: selectedAthlete.region,
      playstyle: selectedAthlete.playstyle,
      points: career.rankingPoints,
      winRate,
      isPlayer: true,
    },
  ].sort((a, b) => b.points - a.points);

  return (
    <div className="modal-backdrop">
      <div className="modal-box" style={{ maxWidth: 780 }}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Trophy size={20} color="#FF7A3D" />
            <div className="font-display" style={{ fontSize: 22, fontWeight: 700 }}>
              {zh ? '全球实力排行榜 · APEX RANKINGS' : 'GLOBAL PRO RANKINGS'}
            </div>
          </div>
          <button className="btn-icon" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {board.map((row, idx) => (
            <div
              key={row.id}
              className="glass-card"
              style={{
                padding: '10px 14px',
                display: 'grid',
                gridTemplateColumns: '42px 1fr 130px 90px 80px',
                alignItems: 'center',
                borderColor: row.isPlayer ? '#FF7A3D' : undefined,
                background: row.isPlayer ? 'rgba(255,122,61,0.16)' : undefined,
              }}
            >
              <span
                className="font-display"
                style={{
                  fontSize: 20,
                  fontWeight: 700,
                  color: idx < 3 ? '#F59E0B' : '#A8A29E',
                }}
              >
                #{idx + 1}
              </span>
              <div>
                <div style={{ fontSize: 13, fontWeight: 700 }}>{row.name}</div>
                <div style={{ fontSize: 10, color: '#A8A29E' }}>{row.region}</div>
              </div>
              <span style={{ fontSize: 11, color: '#D6D3D1' }}>
                {zh
                  ? PLAYSTYLE_ARCHETYPES[row.playstyle].nameZh
                  : PLAYSTYLE_ARCHETYPES[row.playstyle].nameEn}
              </span>
              <span className="font-mono" style={{ fontSize: 12, color: '#34D399' }}>
                {row.winRate}% WR
              </span>
              <span className="font-mono" style={{ fontSize: 13, fontWeight: 700, textAlign: 'right', color: '#FF7A3D' }}>
                {row.points}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

/* === ACHIEVEMENTS MODAL === */
export const AchievementsModal: React.FC<{
  language: Language;
  career: CareerStats;
  unlockedIds: string[];
  onClose: () => void;
}> = ({ language, career, unlockedIds, onClose }) => {
  const zh = language === 'zh';

  return (
    <div className="modal-backdrop">
      <div className="modal-box" style={{ maxWidth: 820 }}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Award size={20} color="#FF7A3D" />
            <div className="font-display" style={{ fontSize: 22, fontWeight: 700 }}>
              {zh ? '成就殿堂 · ACHIEVEMENTS' : 'CAREER ACHIEVEMENTS'}
            </div>
          </div>
          <button className="btn-icon" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="modal-body" style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 12 }}>
          {ACHIEVEMENTS.map((ach) => {
            const rawVal = career[ach.metric];
            const current = typeof rawVal === 'boolean' ? (rawVal ? 1 : 0) : Number(rawVal);
            const done = unlockedIds.includes(ach.id) || current >= ach.target;
            const pct = Math.min(100, Math.round((current / ach.target) * 100));

            return (
              <div
                key={ach.id}
                className="glass-card"
                style={{
                  padding: 14,
                  borderColor: done ? '#34D399' : undefined,
                  background: done ? 'rgba(52,211,153,0.09)' : undefined,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 14, fontWeight: 700 }}>
                    {zh ? ach.titleZh : ach.titleEn}
                  </span>
                  {done ? (
                    <CheckCircle2 size={17} color="#34D399" />
                  ) : (
                    <span className="coin-chip" style={{ padding: '3px 8px', fontSize: 11 }}>
                      <Coins size={11} /> +{ach.rewardCoins}
                    </span>
                  )}
                </div>
                <div style={{ fontSize: 11.5, color: '#A8A29E', marginTop: 4 }}>
                  {zh ? ach.descZh : ach.descEn}
                </div>
                <div style={{ marginTop: 10 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: '#A8A29E', marginBottom: 4 }}>
                    <span>{zh ? '进度' : 'Progress'}</span>
                    <span className="font-mono">
                      {Math.min(current, ach.target)} / {ach.target}
                    </span>
                  </div>
                  <div className="stat-bar-track">
                    <div
                      className="stat-bar-fill"
                      style={{
                        width: `${pct}%`,
                        background: done ? '#34D399' : undefined,
                      }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
