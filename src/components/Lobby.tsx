import React, { useEffect, useState } from 'react';
import {
  Award,
  BookOpen,
  Coins,
  Globe,
  GraduationCap,
  Home,
  Plus,
  Settings,
  ShoppingBag,
  Sparkles,
  Swords,
  Trophy,
  Users,
} from 'lucide-react';
import { Athlete, CareerStats, GameSettings } from '../types/game';
import { LOBBY_TIPS, PLAYSTYLE_ARCHETYPES } from '../data/presets';
import { ShowcaseViewport } from './ShowcaseViewport';
import { soundEngine } from '../audio/soundEngine';

interface LobbyProps {
  athletes: Athlete[];
  selectedAthlete: Athlete;
  settings: GameSettings;
  coins: number;
  career: CareerStats;
  onSelectAthlete: (id: string) => void;
  onToggleLanguage: () => void;
  onOpenSinglePlayer: () => void;
  onStartTutorial: () => void;
  onOpenTournament: () => void;
  onOpenCustomMatch: () => void;
  onOpenCreator: () => void;
  onOpenSettings: () => void;
  onOpenGuide: () => void;
  onOpenShop: () => void;
  onOpenRankings: () => void;
  onOpenAchievements: () => void;
}

export const Lobby: React.FC<LobbyProps> = ({
  athletes,
  selectedAthlete,
  settings,
  coins,
  career,
  onSelectAthlete,
  onToggleLanguage,
  onOpenSinglePlayer,
  onStartTutorial,
  onOpenTournament,
  onOpenCustomMatch,
  onOpenCreator,
  onOpenSettings,
  onOpenGuide,
  onOpenShop,
  onOpenRankings,
  onOpenAchievements,
}) => {
  const zh = settings.language === 'zh';
  const [tipIdx, setTipIdx] = useState(0);

  useEffect(() => {
    const id = setInterval(() => {
      setTipIdx((prev) => (prev + 1) % LOBBY_TIPS.length);
    }, 6500);
    return () => clearInterval(id);
  }, []);

  const archetype = PLAYSTYLE_ARCHETYPES[selectedAthlete.playstyle];
  const tip = LOBBY_TIPS[tipIdx];

  const statRows: { label: string; value: number }[] = [
    { label: zh ? '防守' : 'DEF', value: selectedAthlete.stats.defense },
    { label: zh ? '力量' : 'PWR', value: selectedAthlete.stats.power },
    { label: zh ? '速度' : 'SPD', value: selectedAthlete.stats.speed },
    { label: zh ? '控旋' : 'CTL', value: selectedAthlete.stats.control },
    { label: zh ? '体力' : 'STA', value: selectedAthlete.stats.stamina },
  ];

  const click = (fn: () => void) => () => {
    soundEngine.playUiClick();
    fn();
  };

  return (
    <div className="app-shell">
      {/* TOP BAR */}
      <header className="top-bar">
        <div className="brand-lockup">
          <div className="brand-emblem">AP</div>
          <div>
            <div className="brand-title">APEX PONG</div>
            <div className="brand-sub">决胜乒坛 · PRO 3D SIM</div>
          </div>
        </div>

        <div className="tip-pill" title={zh ? tip.zh : tip.en}>
          <Sparkles size={14} color="#FF7A3D" style={{ flexShrink: 0 }} />
          <span>{zh ? tip.zh : tip.en}</span>
        </div>

        <div className="top-actions">
          <div className="coin-chip" title={zh ? '决胜币' : 'Apex Coins'}>
            <Coins size={14} />
            <span>{coins}</span>
          </div>

          <button className="btn-secondary" onClick={click(onOpenShop)} style={{ padding: '7px 12px' }}>
            <ShoppingBag size={15} color="#FF7A3D" />
            <span>{zh ? '器材商店' : 'Gear Shop'}</span>
          </button>

          <button
            className="btn-icon"
            onClick={click(onToggleLanguage)}
            title={zh ? 'Switch to English' : '切换中文'}
          >
            <Globe size={16} />
          </button>

          <button
            className="btn-icon"
            onClick={click(onOpenSettings)}
            title={zh ? '游戏设置' : 'Settings'}
          >
            <Settings size={16} />
          </button>

          <div className="profile-badge">
            <div
              className="profile-avatar"
              style={{ background: selectedAthlete.appearance.jerseyColor }}
            >
              {selectedAthlete.name.slice(0, 2).toUpperCase()}
            </div>
            <div style={{ lineHeight: 1.15 }}>
              <div style={{ fontSize: 12, fontWeight: 700 }}>{selectedAthlete.name}</div>
              <div className="font-mono" style={{ fontSize: 10, color: '#A8A29E' }}>
                {career.rankingPoints} PTS
              </div>
            </div>
          </div>
        </div>
      </header>

      {/* MAIN CONTENT */}
      <main className="lobby-main">
        {/* LEFT PANEL: 3D ATHLETE SHOWCASE */}
        <section className="showcase-column">
          <div className="showcase-stage">
            <ShowcaseViewport athlete={selectedAthlete} />

            <div className="showcase-overlay-top">
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <span className="badge-pill badge-accent">
                  {selectedAthlete.region} · {zh ? archetype.nameZh : archetype.nameEn}
                </span>
                <h1
                  className="font-display"
                  style={{ fontSize: 32, fontWeight: 700, letterSpacing: '0.02em', lineHeight: 1 }}
                >
                  {selectedAthlete.name}
                </h1>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 5 }}>
                <span className="badge-pill">
                  {selectedAthlete.dominantHand === 'right'
                    ? zh ? '右手' : 'Right-Hand'
                    : zh ? '左手' : 'Left-Hand'}
                </span>
                <span className="badge-pill">
                  {selectedAthlete.grip === 'shakehand'
                    ? zh ? '横板' : 'Shakehand'
                    : zh ? '直板' : 'Penhold'}
                </span>
                <span className="badge-pill font-mono">{selectedAthlete.heightCm} cm</span>
              </div>
            </div>

            <div className="showcase-overlay-bottom">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontSize: 11, color: '#A8A29E', fontWeight: 600 }}>
                  {zh ? archetype.signatureZh : archetype.signatureEn}
                </span>
                <span style={{ fontSize: 10, color: '#78716C' }}>
                  {zh ? '拖动可360°旋转视角' : 'Drag model to rotate'}
                </span>
              </div>

              <div className="stat-grid-5">
                {statRows.map((s) => (
                  <div className="stat-mini" key={s.label}>
                    <div className="stat-mini-head">
                      <span>{s.label}</span>
                      <span className="stat-mini-val">{s.value}</span>
                    </div>
                    <div className="stat-bar-track">
                      <div className="stat-bar-fill" style={{ width: `${s.value}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* ATHLETE CAROUSEL + CREATE BUTTON */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
            <div className="athlete-carousel" style={{ flex: 1, minWidth: 0 }}>
              {athletes.map((ath) => {
                const active = ath.id === selectedAthlete.id;
                return (
                  <button
                    key={ath.id}
                    className={`athlete-chip ${active ? 'active' : ''}`}
                    onClick={click(() => onSelectAthlete(ath.id))}
                  >
                    <div
                      className="profile-avatar"
                      style={{
                        width: 26,
                        height: 26,
                        fontSize: 11,
                        background: ath.appearance.jerseyColor,
                      }}
                    >
                      {ath.region}
                    </div>
                    <div style={{ lineHeight: 1.2 }}>
                      <div style={{ fontSize: 12, fontWeight: 700, whiteSpace: 'nowrap' }}>
                        {ath.name}
                      </div>
                      <div style={{ fontSize: 10, color: '#A8A29E' }}>
                        {zh
                          ? PLAYSTYLE_ARCHETYPES[ath.playstyle].nameZh
                          : PLAYSTYLE_ARCHETYPES[ath.playstyle].nameEn}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            <button
              className="btn-primary"
              onClick={click(onOpenCreator)}
              style={{ padding: '11px 14px', fontSize: 12, flexShrink: 0, height: '100%' }}
            >
              <Plus size={15} />
              <span>{zh ? '创建选手' : 'Create Athlete'}</span>
            </button>
          </div>
        </section>

        {/* RIGHT PANEL: 2x2 MODE GRID */}
        <section className="modes-column">
          <div className="mode-grid-2x2">
            {/* 1. SINGLE PLAYER */}
            <button
              className="mode-card mode-card-primary"
              style={{ '--card-glow': 'rgba(255, 122, 61, 0.28)' } as React.CSSProperties}
              onClick={click(onOpenSinglePlayer)}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div className="mode-icon-box" style={{ background: 'rgba(255,122,61,0.16)', borderColor: 'rgba(255,122,61,0.4)' }}>
                  <Swords size={22} color="#FF7A3D" />
                </div>
                <span className="badge-pill badge-accent">
                  {zh ? '核心对战' : 'PLAYABLE · 6 TIERS'}
                </span>
              </div>

              <div>
                <div className="mode-title">
                  {zh ? '单人比赛' : 'Single Player'}
                </div>
                <div style={{ fontSize: 12, color: '#FF7A3D', fontWeight: 600, marginTop: 2 }}>
                  {zh ? 'Single Player Match' : '单人比赛 · P1 vs CPU'}
                </div>
                <p className="mode-sub">
                  {zh
                    ? '自选选手、球馆主题、6/11分赛制、多局制（一局/三局两胜/五局三胜）与 6 档 AI 强度。'
                    : 'Choose matchups, ITTF arenas, 6/11-point BO1/BO3/BO5 formats, and 6 AI tiers from Beginner to Super-Tier.'}
                </p>
              </div>
            </button>

            {/* 2. 6-POINT TUTORIAL & DRILLS */}
            <button
              className="mode-card"
              style={{ '--card-glow': 'rgba(56, 189, 248, 0.22)' } as React.CSSProperties}
              onClick={click(onStartTutorial)}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div className="mode-icon-box" style={{ background: 'rgba(56,189,248,0.14)', borderColor: 'rgba(56,189,248,0.35)' }}>
                  <GraduationCap size={22} color="#38BDF8" />
                </div>
                <span className="badge-pill" style={{ color: '#38BDF8', borderColor: 'rgba(56,189,248,0.3)' }}>
                  {zh ? '逐拍停球教学' : 'SLOW-MO DRILLS'}
                </span>
              </div>

              <div>
                <div className="mode-title">
                  {zh ? '6 分教学局' : '6-Point Tutorial'}
                </div>
                <div style={{ fontSize: 12, color: '#38BDF8', fontWeight: 600, marginTop: 2 }}>
                  {zh ? 'Tutorial & Drills · 一局定胜负' : '6 分教学局 · 节奏与落点精讲'}
                </div>
                <p className="mode-sub">
                  {zh
                    ? '6分制一局定胜负，支持逐拍停球/慢动作提示，快速掌握拉弧圈、摆短、拧拉与发球落点控制。'
                    : 'Guided 6-point single-game match with toggleable Slow-Mo / Pause-Before-Hit coaching on spin, timing & placement.'}
                </p>
              </div>
            </button>

            {/* 3. TOURNAMENT CENTER */}
            <button
              className="mode-card"
              style={{ '--card-glow': 'rgba(245, 158, 11, 0.22)' } as React.CSSProperties}
              onClick={click(onOpenTournament)}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div className="mode-icon-box" style={{ background: 'rgba(245,158,11,0.14)', borderColor: 'rgba(245,158,11,0.35)' }}>
                  <Trophy size={22} color="#F59E0B" />
                </div>
                <span className="badge-pill" style={{ color: '#F59E0B', borderColor: 'rgba(245,158,11,0.3)' }}>
                  {zh ? '8强淘汰赛' : '3-ROUND BRACKET'}
                </span>
              </div>

              <div>
                <div className="mode-title">
                  {zh ? '赛事中心' : 'Tournament Center'}
                </div>
                <div style={{ fontSize: 12, color: '#F59E0B', fontWeight: 600, marginTop: 2 }}>
                  {zh ? 'Apex Grand Cup' : '赛事中心 · 三轮单败淘汰'}
                </div>
                <p className="mode-sub">
                  {zh
                    ? '挑战 8 人单败淘汰赛（1/4决赛 → 半决赛 → 总决赛），逐轮迎战更强 AI 争夺冠军奖杯。'
                    : 'Playable 3-round single-elimination championship bracket with escalating AI tiers and trophy rewards.'}
                </p>
              </div>
            </button>

            {/* 4. CUSTOM MATCH / ONLINE LOBBY */}
            <button
              className="mode-card"
              style={{ '--card-glow': 'rgba(167, 139, 250, 0.22)' } as React.CSSProperties}
              onClick={click(onOpenCustomMatch)}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <div className="mode-icon-box" style={{ background: 'rgba(167,139,250,0.14)', borderColor: 'rgba(167,139,250,0.35)' }}>
                  <Users size={22} color="#A78BFA" />
                </div>
                <span className="badge-pill" style={{ color: '#A78BFA', borderColor: 'rgba(167,139,250,0.3)' }}>
                  {zh ? '在线 1v1 · P2P' : 'ONLINE 1v1 · P2P'}
                </span>
              </div>

              <div>
                <div className="mode-title">
                  {zh ? '约战大厅' : 'Custom Lobby'}
                </div>
                <div style={{ fontSize: 12, color: '#A78BFA', fontWeight: 600, marginTop: 2 }}>
                  {zh ? 'Online 1v1 · 房号/链接邀请' : '约战大厅 · 实时联机 / AI补位'}
                </div>
                <p className="mode-sub">
                  {zh
                    ? '创建房间生成房号与邀请链接，通过 WebRTC 与好友实时 1v1 对战，或自定义物理参数由 AI 补位开赛。'
                    : 'Host or join a live PeerJS WebRTC 1v1 room with a room code or invite link — or launch anytime with AI fill.'}
                </p>
              </div>
            </button>
          </div>
        </section>
      </main>

      {/* BOTTOM NAVIGATION BAR */}
      <footer className="bottom-nav">
        <div className="bottom-nav-links">
          <button className="nav-tab active">
            <Home size={15} />
            <span>{zh ? '主页大厅' : 'Home'}</span>
          </button>
          <button className="nav-tab" onClick={click(onOpenRankings)}>
            <Trophy size={15} />
            <span>{zh ? '排行榜' : 'Rankings'}</span>
          </button>
          <button className="nav-tab" onClick={click(onOpenAchievements)}>
            <Award size={15} />
            <span>{zh ? '成就殿堂' : 'Achievements'}</span>
          </button>
          <button className="nav-tab" onClick={click(onOpenGuide)}>
            <BookOpen size={15} color="#FF7A3D" />
            <span>{zh ? '新手指南 / 进阶技巧' : "Beginner's Guide"}</span>
          </button>
        </div>

        <div className="font-mono" style={{ fontSize: 11, color: '#78716C' }}>
          {zh
            ? `生涯战绩 ${career.matchesWon}胜 ${career.matchesPlayed - career.matchesWon}负 · 最高球速 ${career.topSpeedKmh || 0} km/h`
            : `RECORD ${career.matchesWon}W-${career.matchesPlayed - career.matchesWon}L · TOP SPEED ${career.topSpeedKmh || 0} KM/H`}
        </div>
      </footer>
    </div>
  );
};
