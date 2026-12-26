import React, { useMemo, useState } from 'react';
import { BookOpen, Clock, Flame, GraduationCap, Keyboard, X } from 'lucide-react';
import { Language } from '../types/game';
import { ADVANCED_GUIDE_TIPS, GuideTip } from '../data/presets';
import { soundEngine } from '../audio/soundEngine';

interface GuideModalProps {
  language: Language;
  onClose: () => void;
  onOpenSettings: () => void;
  onStartTutorial: () => void;
}

type CategoryKey = GuideTip['category'];

export const GuideModal: React.FC<GuideModalProps> = ({
  language,
  onClose,
  onOpenSettings,
  onStartTutorial,
}) => {
  const zh = language === 'zh';
  const [category, setCategory] = useState<CategoryKey>('mid_far');
  const tipsInCategory = useMemo(
    () => ADVANCED_GUIDE_TIPS.filter((t) => t.category === category),
    [category]
  );
  const [selectedTipId, setSelectedTipId] = useState<string>(tipsInCategory[0].id);

  const activeTip =
    tipsInCategory.find((t) => t.id === selectedTipId) ?? tipsInCategory[0];

  const switchCategory = (nextCat: CategoryKey) => {
    soundEngine.playUiClick();
    setCategory(nextCat);
    const first = ADVANCED_GUIDE_TIPS.find((t) => t.category === nextCat);
    if (first) setSelectedTipId(first.id);
  };

  const pathD = activeTip.pathPoints
    .map(([x, y], idx) => `${idx === 0 ? 'M' : 'L'} ${x} ${y}`)
    .join(' ');

  return (
    <div className="modal-backdrop">
      <div className="modal-box" style={{ maxWidth: 920 }}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <BookOpen size={20} color="#FF7A3D" />
            <div>
              <div className="font-display" style={{ fontSize: 22, fontWeight: 700, lineHeight: 1 }}>
                {zh ? '新手指南 / 进阶技巧' : 'ADVANCED TECHNIQUES GUIDE · 进阶技巧'}
              </div>
              <div style={{ fontSize: 11, color: '#A8A29E', marginTop: 2 }}>
                {zh ? '三大战术体系 · 落点线路、体力管理与出手时机精讲' : 'Master spin counters, short-game flicks & step-around footwork'}
              </div>
            </div>
          </div>
          <button className="btn-icon" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* 3 TACTICAL CATEGORY TABS */}
          <div className="tab-strip">
            {(
              [
                ['mid_far', zh ? '中远台相持' : 'Mid/Far-Table Rally'],
                ['short_game', zh ? '台内短球与拧拉' : 'Short-Game & Flicks'],
                ['close_table', zh ? '近台攻防转换' : 'Close-Table Offense/Defense'],
              ] as const
            ).map(([cat, label]) => (
              <button
                key={cat}
                className={`tab-btn ${category === cat ? 'active' : ''}`}
                style={{ flex: 1 }}
                onClick={() => switchCategory(cat)}
              >
                {label}
              </button>
            ))}
          </div>

          {/* SUB-TABS PER CATEGORY */}
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {tipsInCategory.map((t) => {
              const active = t.id === activeTip.id;
              return (
                <button
                  key={t.id}
                  className="btn-secondary"
                  style={{
                    padding: '7px 14px',
                    fontSize: 12,
                    borderColor: active ? t.accent : undefined,
                    background: active ? 'rgba(255,122,61,0.16)' : undefined,
                    color: active ? '#fff' : '#A8A29E',
                  }}
                  onClick={() => {
                    soundEngine.playUiClick();
                    setSelectedTipId(t.id);
                  }}
                >
                  {zh ? t.titleZh : t.titleEn}
                </button>
              );
            })}
          </div>

          {/* DIAGRAM + TACTICAL ADVICE */}
          <div style={{ display: 'grid', gridTemplateColumns: '260px 1fr', gap: 18 }}>
            <div
              className="glass-card"
              style={{ padding: 12, display: 'flex', flexDirection: 'column', alignItems: 'center' }}
            >
              <svg
                viewBox="0 0 240 340"
                style={{
                  width: '100%',
                  maxWidth: 235,
                  borderRadius: 12,
                  background: '#120F0D',
                  border: '1px solid rgba(255,255,255,0.08)',
                }}
              >
                {/* Court mat */}
                <rect x="12" y="12" width="216" height="316" rx="8" fill="#2A1816" opacity="0.65" />
                {/* Regulation table */}
                <rect x="44" y="64" width="152" height="212" rx="4" fill="#1B2D42" stroke="#F4F4F5" strokeWidth="2.2" />
                {/* Center line */}
                <line x1="120" y1="64" x2="120" y2="276" stroke="rgba(255,255,255,0.28)" strokeWidth="1" />
                {/* Net line */}
                <line x1="34" y1="170" x2="206" y2="170" stroke="#F5F5F4" strokeWidth="2.5" strokeDasharray="5 3" />

                {/* Dotted Ball Trajectory */}
                <path
                  d={pathD}
                  fill="none"
                  stroke={activeTip.accent}
                  strokeWidth="2.8"
                  strokeDasharray="6 4"
                  strokeLinecap="round"
                />

                {/* Target Bounce Ring */}
                <circle
                  cx={activeTip.bouncePoint[0]}
                  cy={activeTip.bouncePoint[1]}
                  r="11"
                  fill="rgba(255,255,255,0.14)"
                  stroke="#FFFFFF"
                  strokeWidth="2"
                />
                <circle cx={activeTip.bouncePoint[0]} cy={activeTip.bouncePoint[1]} r="4" fill={activeTip.accent} />

                {/* Opponent Dot */}
                <circle
                  cx={activeTip.cpuPos[0]}
                  cy={activeTip.cpuPos[1]}
                  r="10"
                  fill="#38BDF8"
                  stroke="#fff"
                  strokeWidth="1.5"
                />
                <text
                  x={activeTip.cpuPos[0]}
                  y={activeTip.cpuPos[1] - 15}
                  fill="#38BDF8"
                  fontSize="10"
                  fontWeight="700"
                  textAnchor="middle"
                >
                  CPU
                </text>

                {/* Player Dot */}
                <circle
                  cx={activeTip.playerPos[0]}
                  cy={activeTip.playerPos[1]}
                  r="10"
                  fill="#FF7A3D"
                  stroke="#fff"
                  strokeWidth="1.8"
                />
                <text
                  x={activeTip.playerPos[0]}
                  y={activeTip.playerPos[1] + 22}
                  fill="#FF7A3D"
                  fontSize="10"
                  fontWeight="700"
                  textAnchor="middle"
                >
                  YOU
                </text>
              </svg>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h2 className="font-display" style={{ fontSize: 26, fontWeight: 700 }}>
                  {zh ? activeTip.titleZh : activeTip.titleEn}
                </h2>
                <span className="badge-pill badge-accent font-mono" style={{ fontSize: 12 }}>
                  {activeTip.keyBadge}
                </span>
              </div>

              <p style={{ fontSize: 13.5, lineHeight: 1.65, color: '#E7E5E4' }}>
                {zh ? activeTip.summaryZh : activeTip.summaryEn}
              </p>

              <div className="glass-card" style={{ padding: 13, display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                <Clock size={17} color="#38BDF8" style={{ flexShrink: 0, marginTop: 2 }} />
                <div>
                  <div style={{ fontSize: 11, fontWeight: 700, color: '#38BDF8', textTransform: 'uppercase' }}>
                    {zh ? '击球时机要点' : 'Timing & Execution'}
                  </div>
                  <div style={{ fontSize: 12.5, color: '#D6D3D1', marginTop: 3 }}>
                    {zh ? activeTip.timingZh : activeTip.timingEn}
                  </div>
                </div>
              </div>

              <div className="glass-card" style={{ padding: 13, display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                <Flame size={17} color="#FF7A3D" style={{ flexShrink: 0, marginTop: 2 }} />
                <div>
                  <div style={{ fontSize: 11, fontWeight: 700, color: '#FF7A3D', textTransform: 'uppercase' }}>
                    {zh ? '体力与战术衔接' : 'Stamina & Follow-Up'}
                  </div>
                  <div style={{ fontSize: 12.5, color: '#D6D3D1', marginTop: 3 }}>
                    {zh ? activeTip.staminaZh : activeTip.staminaEn}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="modal-footer">
          <button
            className="btn-secondary"
            onClick={() => {
              soundEngine.playUiClick();
              onClose();
              onOpenSettings();
            }}
          >
            <Keyboard size={15} />
            <span>{zh ? '键位设置' : 'Keybind Settings'}</span>
          </button>

          <button
            className="btn-primary"
            onClick={() => {
              soundEngine.playUiClick();
              onClose();
              onStartTutorial();
            }}
          >
            <GraduationCap size={16} />
            <span>{zh ? '开启 6 分制教学局实战' : 'Start 6-Point Tutorial Match'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
