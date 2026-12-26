import React from 'react';
import { Coins, Flame, Home, RotateCcw, Trophy, Zap } from 'lucide-react';
import { Language, MatchSummary } from '../types/game';
import { soundEngine } from '../audio/soundEngine';

interface PostMatchModalProps {
  language: Language;
  summary: MatchSummary;
  playerName: string;
  onRematch: () => void;
  onReturnLobby: () => void;
  onContinueTournament?: () => void;
}

export const PostMatchModal: React.FC<PostMatchModalProps> = ({
  language,
  summary,
  playerName,
  onRematch,
  onReturnLobby,
  onContinueTournament,
}) => {
  const zh = language === 'zh';

  const stats = [
    {
      label: zh ? '最长多拍回合' : 'Longest Rally',
      value: `${summary.longestRally} ${zh ? '拍' : 'shots'}`,
    },
    {
      label: zh ? '全场总击球数' : 'Total Shots',
      value: `${summary.totalShots}`,
    },
    {
      label: zh ? '制胜分 / 扣杀' : 'Winners / Smashes',
      value: `${summary.winners} / ${summary.smashes}`,
    },
    {
      label: zh ? '最高出球速度' : 'Top Ball Speed',
      value: `${summary.topSpeedKmh} km/h`,
      accent: '#FF7A3D',
    },
    {
      label: zh ? '峰值旋转转速' : 'Peak Spin RPM',
      value: `${summary.peakSpinRpm} RPM`,
      accent: '#38BDF8',
    },
    {
      label: zh ? '本场决胜币奖励' : 'Apex Coins Earned',
      value: `+${summary.coinsEarned}`,
      accent: '#FBBF24',
    },
  ];

  return (
    <div className="modal-backdrop">
      <div className="modal-box" style={{ maxWidth: 640 }}>
        <div
          style={{
            padding: '26px 24px 20px',
            textAlign: 'center',
            background: summary.won
              ? 'radial-gradient(circle at 50% 0%, rgba(255,122,61,0.28), transparent 70%)'
              : 'radial-gradient(circle at 50% 0%, rgba(56,189,248,0.16), transparent 70%)',
            borderBottom: '1px solid rgba(255,255,255,0.08)',
          }}
        >
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
            {summary.won ? (
              <Trophy size={24} color="#FF7A3D" />
            ) : (
              <Flame size={24} color="#38BDF8" />
            )}
            <span
              className="badge-pill"
              style={{
                color: summary.won ? '#FF7A3D' : '#38BDF8',
                borderColor: summary.won ? 'rgba(255,122,61,0.45)' : 'rgba(56,189,248,0.45)',
              }}
            >
              {summary.won
                ? zh ? '比赛胜利 · VICTORY' : 'VICTORY'
                : zh ? '比赛结束 · DEFEAT' : 'MATCH COMPLETE'}
            </span>
          </div>

          <div
            className="font-display"
            style={{ fontSize: 54, fontWeight: 700, letterSpacing: '0.06em', lineHeight: 1.05 }}
          >
            <span style={{ color: '#FF7A3D' }}>
              {summary.bestOf > 1 ? summary.playerGamesWon : summary.playerScore}
            </span>
            <span style={{ color: '#78716C', margin: '0 14px' }}>:</span>
            <span>{summary.bestOf > 1 ? summary.cpuGamesWon : summary.cpuScore}</span>
          </div>

          <div style={{ fontSize: 13, color: '#A8A29E', marginTop: 4 }}>
            {playerName} vs. {summary.cpuName}
            {summary.bestOf > 1 && (
              <span className="font-mono" style={{ marginLeft: 8, color: '#FF7A3D' }}>
                · {zh ? `${summary.bestOf}局${Math.ceil(summary.bestOf / 2)}胜` : `BO${summary.bestOf}`}
              </span>
            )}
          </div>

          {/* Game-by-Game Score Breakdown */}
          {summary.gameScores.length > 0 && (
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                flexWrap: 'wrap',
                justifyContent: 'center',
                gap: 6,
                marginTop: 10,
                padding: '5px 12px',
                borderRadius: 999,
                background: 'rgba(255,255,255,0.05)',
                border: '1px solid rgba(255,255,255,0.09)',
              }}
            >
              <span style={{ fontSize: 10.5, color: '#A8A29E', fontWeight: 600 }}>
                {zh ? '各局比分' : 'Games'}:
              </span>
              <span className="font-mono" style={{ fontSize: 12, fontWeight: 700, color: '#F5F5F4' }}>
                {summary.gameScores.map((g) => `${g.player}–${g.cpu}`).join(', ')}
              </span>
            </div>
          )}
        </div>

        <div className="modal-body">
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10 }}>
            {stats.map((st) => (
              <div
                key={st.label}
                className="glass-card"
                style={{
                  padding: '12px 14px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <span style={{ fontSize: 12, color: '#A8A29E' }}>{st.label}</span>
                <span
                  className="font-mono"
                  style={{ fontSize: 15, fontWeight: 700, color: st.accent ?? '#F5F5F4' }}
                >
                  {st.value}
                </span>
              </div>
            ))}
          </div>

          <div
            style={{
              marginTop: 14,
              padding: '10px 14px',
              borderRadius: 10,
              background: 'rgba(245,158,11,0.08)',
              border: '1px solid rgba(245,158,11,0.22)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontSize: 12,
              color: '#FDE68A',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <Coins size={15} />
              <span>
                {zh
                  ? '本场战绩已自动同步至生涯数据与全球排行榜！'
                  : 'Match telemetry saved to career stats & leaderboard!'}
              </span>
            </div>
            <Zap size={14} />
          </div>
        </div>

        <div className="modal-footer">
          <button
            className="btn-secondary"
            onClick={() => {
              soundEngine.playUiClick();
              onReturnLobby();
            }}
          >
            <Home size={15} />
            <span>{zh ? '返回大厅' : 'Return to Lobby'}</span>
          </button>

          <div style={{ display: 'flex', gap: 10 }}>
            {summary.mode === 'tournament' && onContinueTournament ? (
              <button
                className="btn-primary"
                onClick={() => {
                  soundEngine.playUiClick();
                  onContinueTournament();
                }}
              >
                <Trophy size={15} />
                <span>{zh ? '查看赛事签表' : 'View Bracket'}</span>
              </button>
            ) : (
              <button
                className="btn-primary"
                onClick={() => {
                  soundEngine.playUiClick();
                  onRematch();
                }}
              >
                <RotateCcw size={15} />
                <span>{zh ? '再来一局' : 'Rematch'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
