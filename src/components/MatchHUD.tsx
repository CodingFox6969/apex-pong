import React from 'react';
import {
  Flame,
  Gauge,
  HelpCircle,
  Home,
  Pause,
  Play,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import { GameSettings, LiveHudState, MatchConfig } from '../types/game';
import { formatKeyCode } from '../data/presets';

interface MatchHUDProps {
  config: MatchConfig;
  settings: GameSettings;
  hud: LiveHudState;
  onToggleAudio: () => void;
  onTogglePause: () => void;
  onToggleTutorialSlowMo: () => void;
  onOpenHelp: () => void;
  onExitMatch: () => void;
}

export const MatchHUD: React.FC<MatchHUDProps> = ({
  config,
  settings,
  hud,
  onToggleAudio,
  onTogglePause,
  onToggleTutorialSlowMo,
  onOpenHelp,
  onExitMatch,
}) => {
  const zh = settings.language === 'zh';
  const kb = settings.keybinds;

  const isPlayerServing = hud.phase === 'serve_ready' && hud.server === 'player';

  const zoneLabel = (side: string, depth: string) => {
    if (zh) {
      const s = side === 'forehand' ? '正手位' : side === 'backhand' ? '反手位' : '中路';
      const d = depth === 'short' ? '台内短球' : depth === 'deep' ? '底线深球' : '中台';
      return `${s} · ${d}`;
    }
    const s = side === 'forehand' ? 'Forehand' : side === 'backhand' ? 'Backhand' : 'Middle';
    const d = depth === 'short' ? 'Short' : depth === 'deep' ? 'Deep' : 'Mid';
    return `${s} · ${d}`;
  };

  // Crosshair screen position reflects aim vector smoothly across the center region
  const crossLeftPct = 50 + hud.aimNormX * 26;
  const crossTopPct = 49 - hud.aimNormY * 18;

  const actionItems = isPlayerServing
    ? [
        { key: formatKeyCode(kb.push), label: zh ? '短下旋发球' : 'Short Backspin', highlight: true },
        { key: formatKeyCode(kb.lob), label: zh ? '急长奔球' : 'Fast Long Topspin', highlight: true },
        { key: formatKeyCode(kb.attack), label: zh ? '逆旋转侧旋' : 'Heavy Sidespin', highlight: true },
      ]
    : [
        {
          key: formatKeyCode(kb.attack),
          label: zh ? '暴冲 / 扣杀' : 'Loop / Smash',
          highlight: hud.recommendedShot === 'attack' || hud.isCharging,
        },
        {
          key: formatKeyCode(kb.push),
          label: zh ? '搓球 / 挡球' : 'Push / Block',
          highlight: hud.recommendedShot === 'push',
        },
        {
          key: formatKeyCode(kb.lob),
          label: zh ? '放高球 / 削球' : 'Lob / Chop',
          highlight: hud.recommendedShot === 'lob',
        },
        {
          key: formatKeyCode(kb.flick),
          label: zh ? '摆短 / 拧拉' : 'Drop / Flick',
          highlight: hud.recommendedShot === 'flick',
        },
        {
          key: formatKeyCode(kb.stepAround),
          label: zh ? '侧身 / 扑救' : 'Step-Around',
          highlight: hud.isSteppingAround,
        },
      ];

  const formatTagEn =
    hud.bestOf === 1 ? 'BO1' : hud.bestOf === 3 ? 'BO3' : 'BO5';
  const formatTagZh =
    hud.bestOf === 1 ? '一局定胜负' : hud.bestOf === 3 ? '三局两胜' : '五局三胜';

  return (
    <div className="hud-layer">
      {/* TOP-LEFT SCOREBOARD & LIVE TELEMETRY */}
      <div className="scoreboard-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6, gap: 6 }}>
          <span className="badge-pill badge-accent" style={{ fontSize: 10 }}>
            {config.mode === 'tutorial'
              ? zh ? '6 分教学局' : '6-PT TUTORIAL'
              : config.online
              ? zh ? `在线 1v1 · ${formatTagZh}` : `ONLINE 1v1 · ${formatTagEn}`
              : config.mode === 'tournament'
              ? zh ? `赛事 · ${formatTagZh}` : `CUP · ${formatTagEn}`
              : zh ? `${hud.pointsToWin}分 · ${formatTagZh}` : `${hud.pointsToWin} PT · ${formatTagEn}`}
          </span>
          <span className="font-mono" style={{ fontSize: 10.5, color: hud.isDeuce ? '#FF7A3D' : '#A8A29E' }}>
            {hud.isDeuce
              ? zh ? '平分决胜 DEUCE' : 'DEUCE · 1-SERVE'
              : zh ? `回合 ${hud.rallyCount} 拍` : `RALLY ${hud.rallyCount}`}
          </span>
        </div>

        {/* Sets + Current Points Summary Strip */}
        <div
          className="font-mono"
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '4px 8px',
            marginBottom: 6,
            borderRadius: 7,
            background: 'rgba(255,255,255,0.04)',
            border: '1px solid rgba(255,255,255,0.06)',
            fontSize: 10.5,
            color: '#D6D3D1',
          }}
        >
          <span>
            {zh
              ? `局分 ${hud.playerGamesWon}–${hud.cpuGamesWon} | ${hud.playerScore}–${hud.cpuScore}`
              : `Sets ${hud.playerGamesWon}–${hud.cpuGamesWon} | ${hud.playerScore}–${hud.cpuScore}`}
          </span>
          <span style={{ color: '#A8A29E' }}>
            {zh ? `第 ${hud.currentGameNumber} 局` : `G${hud.currentGameNumber}`}
          </span>
        </div>

        {/* Player Row */}
        <div className="score-row">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
            <div
              className="server-dot"
              style={{ opacity: hud.server === 'player' ? 1 : 0.12, flexShrink: 0 }}
              title="Server"
            />
            <span style={{ fontSize: 13, fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {config.playerAthlete.name}
            </span>
            <span className="font-mono" style={{ fontSize: 10, color: '#78716C' }}>
              {config.playerAthlete.region}
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
            {hud.bestOf > 1 && (
              <span
                className="font-mono"
                title={zh ? '已胜局数' : 'Games Won'}
                style={{
                  fontSize: 12,
                  fontWeight: 700,
                  color: '#FF7A3D',
                  background: 'rgba(255,122,61,0.14)',
                  border: '1px solid rgba(255,122,61,0.32)',
                  borderRadius: 5,
                  padding: '1px 6px',
                }}
              >
                {hud.playerGamesWon}
              </span>
            )}
            <span className="font-display" style={{ fontSize: 28, fontWeight: 700, color: '#FF7A3D', lineHeight: 1, minWidth: 26, textAlign: 'right' }}>
              {hud.playerScore}
            </span>
          </div>
        </div>

        {/* CPU Row */}
        <div className="score-row">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
            <div
              className="server-dot"
              style={{
                background: '#38BDF8',
                boxShadow: '0 0 10px #38BDF8',
                opacity: hud.server === 'cpu' ? 1 : 0.12,
                flexShrink: 0,
              }}
            />
            <span style={{ fontSize: 13, fontWeight: 600, color: '#D6D3D1', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {config.cpuAthlete.name}
            </span>
            <span className="font-mono" style={{ fontSize: 10, color: config.online ? '#34D399' : '#78716C' }}>
              {config.online ? 'P2' : 'CPU'}
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
            {hud.bestOf > 1 && (
              <span
                className="font-mono"
                title={zh ? '对手已胜局数' : 'CPU Games Won'}
                style={{
                  fontSize: 12,
                  fontWeight: 700,
                  color: '#A8A29E',
                  background: 'rgba(255,255,255,0.06)',
                  border: '1px solid rgba(255,255,255,0.12)',
                  borderRadius: 5,
                  padding: '1px 6px',
                }}
              >
                {hud.cpuGamesWon}
              </span>
            )}
            <span className="font-display" style={{ fontSize: 28, fontWeight: 700, color: '#E7E5E4', lineHeight: 1, minWidth: 26, textAlign: 'right' }}>
              {hud.cpuScore}
            </span>
          </div>
        </div>

        {/* LIVE SHOT TELEMETRY TICKER */}
        <div className="telemetry-ticker">
          {hud.lastTelemetry ? (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontWeight: 700, color: hud.lastTelemetry.hitBy === 'player' ? '#FF7A3D' : '#38BDF8' }}>
                  {hud.lastTelemetry.hitBy === 'player' ? 'P1' : config.online ? 'P2' : 'CPU'} ·{' '}
                  {zh ? hud.lastTelemetry.labelZh : hud.lastTelemetry.labelEn}
                </span>
                <span className="font-mono" style={{ color: '#F5F5F4', fontWeight: 700 }}>
                  {hud.lastTelemetry.speedKmh} km/h
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', color: '#A8A29E' }}>
                <span className="font-mono">
                  {hud.lastTelemetry.spinRpm} RPM ({hud.lastTelemetry.spinType})
                </span>
                <span>{zoneLabel(hud.lastTelemetry.zoneSide, hud.lastTelemetry.zoneDepth)}</span>
              </div>
            </>
          ) : (
            <div style={{ color: '#78716C' }}>
              {zh ? '等待发球 · 实时雷达遥测待命中' : 'Awaiting serve · Live spin & speed radar armed'}
            </div>
          )}
        </div>
      </div>

      {/* TOP-CENTER AIM TIP PILL */}
      <div className="hud-top-center-tip">
        {zh
          ? '移动鼠标控制落点：左右调线路，上推打深球，下拉打短球'
          : 'Move mouse to pick landing spot: Left/Right changes line, Up = Deep, Down = Short.'}
      </div>

      {/* TOP-RIGHT CONTROLS + SPEED/SPIN RADAR POP-UP */}
      <div className="hud-top-right">
        <div className="hud-interactive" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {settings.showFps && (
            <span
              className="badge-pill font-mono"
              style={{
                padding: '7px 10px',
                background: 'rgba(16,14,12,0.82)',
                color: hud.fps >= 50 ? '#34D399' : '#F59E0B',
              }}
            >
              {hud.fps} FPS
            </span>
          )}

          {config.mode === 'tutorial' && (
            <button
              className={hud.tutorialSlowMo ? 'btn-primary' : 'btn-secondary'}
              style={{ padding: '7px 11px', fontSize: 11 }}
              onClick={onToggleTutorialSlowMo}
            >
              <SlidersHorizontal size={13} />
              <span>
                {hud.tutorialSlowMo
                  ? zh ? '逐拍停球: 开' : 'Slow-Mo: ON'
                  : zh ? '逐拍停球: 关' : 'Slow-Mo: OFF'}
              </span>
            </button>
          )}

          <button
            className="btn-icon"
            style={{ background: 'rgba(16,14,12,0.82)' }}
            onClick={onToggleAudio}
            title={zh ? '静音切换' : 'Toggle Audio'}
          >
            {settings.sfxEnabled ? <Volume2 size={16} /> : <VolumeX size={16} color="#FB7185" />}
          </button>

          <button
            className="btn-icon"
            style={{ background: 'rgba(16,14,12,0.82)' }}
            onClick={onOpenHelp}
            title={zh ? '进阶技巧指南 (H)' : 'Tactical Guide (H)'}
          >
            <HelpCircle size={16} />
          </button>

          <button
            className="btn-icon"
            style={{ background: 'rgba(16,14,12,0.82)' }}
            onClick={onTogglePause}
            title={zh ? '暂停' : 'Pause'}
          >
            {hud.isPaused ? <Play size={16} color="#FF7A3D" /> : <Pause size={16} />}
          </button>

          <button
            className="btn-icon"
            style={{ background: 'rgba(16,14,12,0.82)' }}
            onClick={onExitMatch}
            title={zh ? '返回大厅' : 'Return to Lobby'}
          >
            <Home size={16} />
          </button>
        </div>

        {/* SPEED / SPIN RADAR POP-UP */}
        {hud.radarPopup && (
          <div className="radar-popup" key={hud.radarPopup.id}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 6, fontSize: 10, fontWeight: 700, color: '#FF7A3D', letterSpacing: '0.08em' }}>
              <Flame size={13} />
              <span>
                {hud.radarPopup.hitBy === 'player' ? 'P1' : config.online ? 'P2' : 'CPU'} ·{' '}
                {(zh ? hud.radarPopup.labelZh : hud.radarPopup.labelEn).toUpperCase()}
              </span>
            </div>
            <div className="font-mono" style={{ fontSize: 20, fontWeight: 700, color: '#FFFFFF', marginTop: 2 }}>
              {hud.radarPopup.speedKmh} km/h · {hud.radarPopup.spinRpm} RPM
            </div>
          </div>
        )}
      </div>

      {/* CENTER AIMING CROSSHAIR (+) */}
      <div
        className="crosshair-reticle"
        style={{
          left: `${crossLeftPct}%`,
          top: `${crossTopPct}%`,
        }}
      >
        <svg viewBox="0 0 36 36" width="32" height="32">
          <circle
            cx="18"
            cy="18"
            r="11"
            fill="none"
            stroke={hud.canHitNow ? '#FF7A3D' : 'rgba(255,255,255,0.45)'}
            strokeWidth={hud.canHitNow ? '2' : '1.3'}
          />
          {hud.isCharging && (
            <circle
              cx="18"
              cy="18"
              r="14"
              fill="none"
              stroke="#FF7A3D"
              strokeWidth="2.5"
              strokeDasharray={`${Math.round(hud.chargeRatio * 88)} 88`}
              transform="rotate(-90 18 18)"
            />
          )}
          <line x1="18" y1="6" x2="18" y2="14" stroke="#FFFFFF" strokeWidth="1.8" />
          <line x1="18" y1="22" x2="18" y2="30" stroke="#FFFFFF" strokeWidth="1.8" />
          <line x1="6" y1="18" x2="14" y2="18" stroke="#FFFFFF" strokeWidth="1.8" />
          <line x1="22" y1="18" x2="30" y2="18" stroke="#FFFFFF" strokeWidth="1.8" />
          <circle cx="18" cy="18" r="2" fill="#FF7A3D" />
        </svg>
      </div>

      {/* TUTORIAL PAUSE-BEFORE-HIT COACHING CALLOUT */}
      {hud.tutorialPauseActive && hud.tutorialTipEn && (
        <div
          style={{
            position: 'absolute',
            top: '28%',
            left: '50%',
            transform: 'translateX(-50%)',
            maxWidth: 520,
            padding: '14px 20px',
            borderRadius: 14,
            background: 'rgba(16, 14, 12, 0.92)',
            border: '1px solid #38BDF8',
            boxShadow: '0 0 32px rgba(56, 189, 248, 0.28)',
            textAlign: 'center',
          }}
        >
          <div style={{ fontSize: 11, fontWeight: 700, color: '#38BDF8', letterSpacing: '0.08em' }}>
            {zh ? '教学时机暂停 · DRILL COACHING' : 'TUTORIAL PAUSE-BEFORE-HIT'}
          </div>
          <div style={{ fontSize: 14, fontWeight: 600, marginTop: 6, color: '#F5F5F4', lineHeight: 1.45 }}>
            {zh ? hud.tutorialTipZh : hud.tutorialTipEn}
          </div>
        </div>
      )}

      {/* POINT SCORED BANNER */}
      {hud.pointBannerEn && (
        <div className="point-banner">
          {zh ? hud.pointBannerZh : hud.pointBannerEn}
        </div>
      )}

      {/* PAUSE OVERLAY */}
      {hud.isPaused && (
        <div className="modal-backdrop hud-interactive">
          <div className="glass-panel" style={{ padding: 28, width: 360, textAlign: 'center' }}>
            <div className="font-display" style={{ fontSize: 28, fontWeight: 700 }}>
              {zh ? '比赛已暂停' : 'MATCH PAUSED'}
            </div>
            <div style={{ fontSize: 12, color: '#A8A29E', marginTop: 6 }}>
              {hud.bestOf > 1
                ? `${zh ? '局分' : 'Sets'} ${hud.playerGamesWon}–${hud.cpuGamesWon} · `
                : ''}
              {config.playerAthlete.name} {hud.playerScore} - {hud.cpuScore} {config.cpuAthlete.name}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 22 }}>
              <button className="btn-primary" onClick={onTogglePause}>
                <Play size={15} />
                <span>{zh ? '继续比赛' : 'Resume Match'}</span>
              </button>
              <button className="btn-secondary" onClick={onOpenHelp}>
                <HelpCircle size={15} />
                <span>{zh ? '进阶技巧指南' : 'Tactical Guide'}</span>
              </button>
              <button className="btn-secondary" onClick={onExitMatch}>
                <Home size={15} />
                <span>{zh ? '退出至大厅' : 'Return to Lobby'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* BOTTOM DYNAMIC ACTION BAR + SITUATIONAL PROMPT + STAMINA */}
      <div className="hud-bottom-dock">
        <div className={`situational-bar ${hud.canHitNow ? 'strike-ready' : ''}`}>
          <Zap size={14} color={hud.canHitNow ? '#FF7A3D' : '#38BDF8'} />
          <span>{zh ? hud.promptZh : hud.promptEn}</span>
        </div>

        <div className="action-bar">
          {actionItems.map((item) => (
            <div
              key={item.key + item.label}
              className={`action-key-pill ${item.highlight ? 'highlighted' : ''}`}
            >
              <span className="keycap">{item.key}</span>
              <span style={{ fontWeight: 600, color: item.highlight ? '#FFFFFF' : '#D6D3D1' }}>
                {item.label}
              </span>
            </div>
          ))}
        </div>

        {/* Stamina & Charge Meter */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            width: '100%',
            maxWidth: 440,
            padding: '5px 12px',
            borderRadius: 10,
            background: 'rgba(16, 14, 12, 0.78)',
            border: '1px solid rgba(255,255,255,0.07)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flex: 1 }}>
            <Gauge size={13} color="#34D399" />
            <span style={{ fontSize: 10, fontWeight: 700, color: '#A8A29E', minWidth: 48 }}>
              {zh ? '体力' : 'STAMINA'}
            </span>
            <div className="stat-bar-track" style={{ flex: 1, height: 6 }}>
              <div
                className="stat-bar-fill"
                style={{
                  width: `${hud.stamina}%`,
                  background:
                    hud.stamina < 25
                      ? '#FB7185'
                      : 'linear-gradient(90deg, #10B981, #34D399)',
                }}
              />
            </div>
            <span className="font-mono" style={{ fontSize: 10, color: '#D6D3D1', width: 28 }}>
              {hud.stamina}
            </span>
          </div>

          {hud.isCharging && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, width: 130 }}>
              <span style={{ fontSize: 10, fontWeight: 700, color: '#FF7A3D' }}>
                {zh ? '蓄力' : 'LOOP'}
              </span>
              <div className="stat-bar-track" style={{ flex: 1, height: 6 }}>
                <div
                  className="stat-bar-fill"
                  style={{ width: `${Math.round(hud.chargeRatio * 100)}%` }}
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
