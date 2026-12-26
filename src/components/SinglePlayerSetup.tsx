import React, { useState } from 'react';
import { ChevronRight, Shield, Swords, X } from 'lucide-react';
import {
  Athlete,
  BestOfFormat,
  DifficultyId,
  Language,
  MatchConfig,
  PointsPerGame,
} from '../types/game';
import { DIFFICULTY_TIERS, PLAYSTYLE_ARCHETYPES, VENUE_PRESETS } from '../data/presets';
import { loadMatchSetupPrefs, saveMatchSetupPrefs } from '../state/storage';
import { soundEngine } from '../audio/soundEngine';

interface SinglePlayerSetupProps {
  language: Language;
  athletes: Athlete[];
  defaultPlayerId: string;
  onClose: () => void;
  onStartMatch: (config: MatchConfig) => void;
}

export const SinglePlayerSetup: React.FC<SinglePlayerSetupProps> = ({
  language,
  athletes,
  defaultPlayerId,
  onClose,
  onStartMatch,
}) => {
  const zh = language === 'zh';
  const [playerId, setPlayerId] = useState(defaultPlayerId);
  const [cpuId, setCpuId] = useState(
    athletes.find((a) => a.id !== defaultPlayerId)?.id ?? athletes[0].id
  );
  const [venueId, setVenueId] = useState(VENUE_PRESETS[0].id);
  const initialPrefs = loadMatchSetupPrefs();
  const [pointsToWin, setPointsToWin] = useState<PointsPerGame>(initialPrefs.pointsToWin);
  const [bestOf, setBestOf] = useState<BestOfFormat>(initialPrefs.bestOf);
  const [difficulty, setDifficulty] = useState<DifficultyId>('club');

  const p1 = athletes.find((a) => a.id === playerId) ?? athletes[0];
  const cpu = athletes.find((a) => a.id === cpuId) ?? athletes[0];
  const activeTier = DIFFICULTY_TIERS.find((d) => d.id === difficulty) ?? DIFFICULTY_TIERS[2];

  const handleSelectPoints = (pts: PointsPerGame) => {
    soundEngine.playUiClick();
    setPointsToWin(pts);
    saveMatchSetupPrefs({ pointsToWin: pts, bestOf });
  };

  const handleSelectBestOf = (fmt: BestOfFormat) => {
    soundEngine.playUiClick();
    setBestOf(fmt);
    saveMatchSetupPrefs({ pointsToWin, bestOf: fmt });
  };

  const handleLaunch = () => {
    soundEngine.playUiClick();
    saveMatchSetupPrefs({ pointsToWin, bestOf });
    onStartMatch({
      mode: 'single',
      playerAthlete: p1,
      cpuAthlete: cpu,
      venueId,
      pointsToWin,
      bestOf,
      difficulty,
      tutorialSlowMo: false,
      speedMultiplier: 1.0,
      spinMultiplier: 1.0,
      unlimitedStamina: false,
    });
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-box" style={{ maxWidth: 940 }}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Swords size={20} color="#FF7A3D" />
            <div>
              <div className="font-display" style={{ fontSize: 22, fontWeight: 700, lineHeight: 1 }}>
                {zh ? '单人比赛设置 · SINGLE PLAYER SETUP' : 'SINGLE PLAYER MATCH SETUP'}
              </div>
              <div style={{ fontSize: 11, color: '#A8A29E', marginTop: 3 }}>
                {zh ? '每两分交换发球 · 领先两分获胜（ITTF 赛制）' : 'Win by 2 · Serve switches every 2 points (ITTF Regulation)'}
              </div>
            </div>
          </div>
          <button className="btn-icon" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          {/* P1 VS CPU SELECTOR */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', gap: 14, alignItems: 'center' }}>
            <div className="glass-card" style={{ padding: 14 }}>
              <div style={{ fontSize: 11, color: '#FF7A3D', fontWeight: 700, marginBottom: 8 }}>
                {zh ? 'P1 · 玩家出战选手' : 'P1 · YOUR ATHLETE'}
              </div>
              <select
                className="select-field"
                value={playerId}
                onChange={(e) => setPlayerId(e.target.value)}
              >
                {athletes.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.region}) — {zh ? PLAYSTYLE_ARCHETYPES[a.playstyle].nameZh : PLAYSTYLE_ARCHETYPES[a.playstyle].nameEn}
                  </option>
                ))}
              </select>
              <div style={{ display: 'flex', gap: 8, marginTop: 10, fontSize: 11, color: '#A8A29E' }}>
                <span>PWR <strong style={{ color: '#fff' }}>{p1.stats.power}</strong></span>
                <span>SPD <strong style={{ color: '#fff' }}>{p1.stats.speed}</strong></span>
                <span>CTL <strong style={{ color: '#fff' }}>{p1.stats.control}</strong></span>
                <span>DEF <strong style={{ color: '#fff' }}>{p1.stats.defense}</strong></span>
              </div>
            </div>

            <div className="font-display" style={{ fontSize: 26, fontWeight: 700, color: '#FF7A3D' }}>
              VS
            </div>

            <div className="glass-card" style={{ padding: 14 }}>
              <div style={{ fontSize: 11, color: '#38BDF8', fontWeight: 700, marginBottom: 8 }}>
                {zh ? 'CPU · 对手选手' : 'CPU · OPPONENT'}
              </div>
              <select
                className="select-field"
                value={cpuId}
                onChange={(e) => setCpuId(e.target.value)}
              >
                {athletes.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({a.region}) — {zh ? PLAYSTYLE_ARCHETYPES[a.playstyle].nameZh : PLAYSTYLE_ARCHETYPES[a.playstyle].nameEn}
                  </option>
                ))}
              </select>
              <div style={{ display: 'flex', gap: 8, marginTop: 10, fontSize: 11, color: '#A8A29E' }}>
                <span>PWR <strong style={{ color: '#fff' }}>{cpu.stats.power}</strong></span>
                <span>SPD <strong style={{ color: '#fff' }}>{cpu.stats.speed}</strong></span>
                <span>CTL <strong style={{ color: '#fff' }}>{cpu.stats.control}</strong></span>
                <span>DEF <strong style={{ color: '#fff' }}>{cpu.stats.defense}</strong></span>
              </div>
            </div>
          </div>

          {/* POINTS PER GAME + MATCH FORMAT (LEFT) & VENUE (RIGHT) */}
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.04fr) minmax(0, 1fr)', gap: 16 }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 0 }}>
              {/* Points per Game (6 / 11 only) */}
              <div>
                <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 8, color: '#D6D3D1' }}>
                  {zh ? '比赛分制' : 'Points per Game'}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
                  {([6, 11] as const).map((pts) => {
                    const selected = pointsToWin === pts;
                    return (
                      <button
                        key={pts}
                        className="glass-card"
                        onClick={() => handleSelectPoints(pts)}
                        style={{
                          padding: '11px 10px',
                          textAlign: 'center',
                          borderColor: selected ? '#FF7A3D' : undefined,
                          background: selected ? 'rgba(255,122,61,0.16)' : undefined,
                        }}
                      >
                        <div className="font-display" style={{ fontSize: 22, fontWeight: 700, lineHeight: 1.05 }}>
                          {pts}
                        </div>
                        <div style={{ fontSize: 10.5, color: selected ? '#FF7A3D' : '#A8A29E', marginTop: 2, fontWeight: 600 }}>
                          {zh ? `${pts} 分制` : `${pts} PTS`}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Match Format (Directly underneath Points per Game) */}
              <div>
                <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 8, color: '#D6D3D1' }}>
                  {zh ? '赛制选择' : 'Match Format'}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
                  {(
                    [
                      {
                        val: 1 as BestOfFormat,
                        titleEn: 'Single Elimination',
                        titleZh: '一局定胜负',
                        subEn: 'BO1 · 1 Win',
                        subZh: 'BO1 · 1 胜',
                      },
                      {
                        val: 3 as BestOfFormat,
                        titleEn: 'Best of 3',
                        titleZh: '三局两胜',
                        subEn: 'BO3 · First to 2',
                        subZh: 'BO3 · 先胜 2 局',
                      },
                      {
                        val: 5 as BestOfFormat,
                        titleEn: 'Best of 5',
                        titleZh: '五局三胜',
                        subEn: 'BO5 · First to 3',
                        subZh: 'BO5 · 先胜 3 局',
                      },
                    ] as const
                  ).map((opt) => {
                    const selected = bestOf === opt.val;
                    return (
                      <button
                        key={opt.val}
                        className="glass-card"
                        onClick={() => handleSelectBestOf(opt.val)}
                        style={{
                          padding: '10px 8px',
                          textAlign: 'center',
                          borderColor: selected ? '#FF7A3D' : undefined,
                          background: selected ? 'rgba(255,122,61,0.16)' : undefined,
                        }}
                      >
                        <div style={{ fontSize: 12, fontWeight: 700, color: '#F5F5F4', lineHeight: 1.2 }}>
                          {zh ? opt.titleZh : opt.titleEn}
                        </div>
                        <div
                          className="font-mono"
                          style={{ fontSize: 10, color: selected ? '#FF7A3D' : '#A8A29E', marginTop: 4 }}
                        >
                          {zh ? opt.subZh : opt.subEn}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column' }}>
              <div style={{ fontSize: 12, fontWeight: 700, marginBottom: 8, color: '#D6D3D1' }}>
                {zh ? '场馆与球台主题' : 'Venue & Table Theme'}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8, flex: 1 }}>
                {VENUE_PRESETS.map((v) => {
                  const selected = v.id === venueId;
                  return (
                    <button
                      key={v.id}
                      className="glass-card"
                      onClick={() => setVenueId(v.id)}
                      style={{
                        padding: '10px 12px',
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        textAlign: 'left',
                        borderColor: selected ? '#FF7A3D' : undefined,
                        background: selected ? 'rgba(255,122,61,0.14)' : undefined,
                      }}
                    >
                      <div
                        style={{
                          width: 30,
                          height: 22,
                          borderRadius: 5,
                          background: v.tableColor,
                          border: `2px solid ${v.lineColor}`,
                          flexShrink: 0,
                        }}
                      />
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 12, fontWeight: 700 }}>
                          {zh ? v.nameZh : v.nameEn}
                        </div>
                        <div style={{ fontSize: 10, color: '#A8A29E', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {zh ? v.subtitleZh : v.subtitleEn}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 6 AI DIFFICULTY TIERS */}
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: '#D6D3D1' }}>
                {zh ? 'AI 难度分级（6 档）' : 'AI Difficulty Tier (6 Tiers)'}
              </span>
              <span className="font-mono" style={{ fontSize: 11, color: '#FF7A3D' }}>
                ELO {activeTier.rating} · +{activeTier.rewardCoins} {zh ? '决胜币' : 'Coins'}
              </span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
              {DIFFICULTY_TIERS.map((tier) => {
                const active = tier.id === difficulty;
                return (
                  <button
                    key={tier.id}
                    className="glass-card"
                    onClick={() => setDifficulty(tier.id)}
                    style={{
                      padding: '10px 12px',
                      textAlign: 'left',
                      borderColor: active ? '#FF7A3D' : undefined,
                      background: active ? 'rgba(255,122,61,0.16)' : undefined,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span style={{ fontSize: 13, fontWeight: 700 }}>
                        {zh ? tier.nameZh : tier.nameEn}
                      </span>
                      <span className="font-mono" style={{ fontSize: 10, color: active ? '#FF7A3D' : '#78716C' }}>
                        {tier.rating}
                      </span>
                    </div>
                    <div style={{ fontSize: 11, color: '#A8A29E', marginTop: 4, lineHeight: 1.35 }}>
                      {zh ? tier.descZh : tier.descEn}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="modal-footer">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: '#A8A29E' }}>
            <Shield size={15} color="#FF7A3D" />
            <span>
              {zh
                ? '提示：移动鼠标控制落点，J 暴冲 / K 搓挡 / L 削高 / X 拧摆 / Space 侧身'
                : 'Tip: Move mouse to aim placement · J Loop · K Push/Block · L Lob/Chop · X Drop/Flick'}
            </span>
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <button className="btn-secondary" onClick={onClose}>
              {zh ? '返回大厅' : 'Cancel'}
            </button>
            <button className="btn-primary" onClick={handleLaunch}>
              <span>{zh ? '进入球馆开赛' : 'Start Match'}</span>
              <ChevronRight size={16} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
