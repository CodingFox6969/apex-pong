import React, { useEffect, useState } from 'react';
import { BookOpen, Keyboard, RotateCcw, Settings, Trash2, Volume2, X } from 'lucide-react';
import { GameSettings, Keybinds } from '../types/game';
import { DEFAULT_SETTINGS, formatKeyCode } from '../data/presets';
import { soundEngine } from '../audio/soundEngine';

interface SettingsModalProps {
  settings: GameSettings;
  onUpdate: (next: GameSettings) => void;
  onClose: () => void;
  onOpenGuide: () => void;
  onResetAllData: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  settings,
  onUpdate,
  onClose,
  onOpenGuide,
  onResetAllData,
}) => {
  const zh = settings.language === 'zh';
  const [tab, setTab] = useState<'controls' | 'graphics' | 'account'>('controls');
  const [rebindingKey, setRebindingKey] = useState<keyof Keybinds | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    if (!rebindingKey) return;
    const onKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code === 'Escape') {
        setRebindingKey(null);
        return;
      }
      onUpdate({
        ...settings,
        keybinds: {
          ...settings.keybinds,
          [rebindingKey]: e.code,
        },
      });
      setRebindingKey(null);
      soundEngine.playUiClick();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [rebindingKey, settings, onUpdate]);

  const keybindRows: { id: keyof Keybinds; en: string; zh: string }[] = [
    { id: 'attack', en: 'Attack / Power Loop / Smash', zh: '暴冲 / 弧圈 / 扣杀' },
    { id: 'push', en: 'Backspin Push / Active Block', zh: '搓球 / 近台挡球' },
    { id: 'lob', en: 'Defensive Lob / Deep Chop', zh: '放高球 / 远台削球' },
    { id: 'flick', en: 'Short Drop / Banana Flick', zh: '摆短 / 台内拧拉' },
    { id: 'stepAround', en: 'Step-Around Pivot / Lunge', zh: '侧身抢攻 / 扑救' },
    { id: 'help', en: 'In-Match Tactical Guide', zh: '赛中打开技巧指南' },
  ];

  return (
    <div className="modal-backdrop">
      <div className="modal-box" style={{ maxWidth: 860 }}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Settings size={20} color="#FF7A3D" />
            <div className="font-display" style={{ fontSize: 22, fontWeight: 700 }}>
              {zh ? '游戏设置 · SETTINGS' : 'GAME SETTINGS'}
            </div>
          </div>

          <div className="tab-strip">
            <button
              className={`tab-btn ${tab === 'controls' ? 'active' : ''}`}
              onClick={() => setTab('controls')}
            >
              {zh ? '操作控制' : 'Controls'}
            </button>
            <button
              className={`tab-btn ${tab === 'graphics' ? 'active' : ''}`}
              onClick={() => setTab('graphics')}
            >
              {zh ? '画面与音效' : 'Graphics & Audio'}
            </button>
            <button
              className={`tab-btn ${tab === 'account' ? 'active' : ''}`}
              onClick={() => setTab('account')}
            >
              {zh ? '数据与语言' : 'Account / Data'}
            </button>
          </div>

          <button className="btn-icon" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          {/* TAB 1: CONTROLS */}
          {tab === 'controls' && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 270px', gap: 18 }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                {/* Auto-Positioning Toggle */}
                <div
                  className="glass-card"
                  style={{
                    padding: 14,
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 14,
                  }}
                >
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 700 }}>
                      {zh ? '辅助跑位 (Auto-Positioning)' : 'Auto-Positioning (辅助跑位)'}
                    </div>
                    <div style={{ fontSize: 11, color: '#A8A29E', marginTop: 3 }}>
                      {zh
                        ? '自动追踪来球最佳击球点，按下 WASD 时立即切换为手动控制。'
                        : 'Smoothly tracks incoming ball footwork; pressing WASD yields to manual control immediately.'}
                    </div>
                  </div>
                  <button
                    className={`toggle-switch ${settings.autoPositioning ? 'on' : ''}`}
                    onClick={() =>
                      onUpdate({ ...settings, autoPositioning: !settings.autoPositioning })
                    }
                  >
                    <div className="toggle-thumb" />
                  </button>
                </div>

                {/* Landing Spot Indicator Toggle */}
                <div
                  className="glass-card"
                  style={{
                    padding: 14,
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 14,
                  }}
                >
                  <div>
                    <div style={{ fontSize: 13, fontWeight: 700 }}>
                      {zh ? '落点提示 (Landing Spot Indicator)' : 'Landing Spot Indicator (落点提示)'}
                    </div>
                    <div style={{ fontSize: 11, color: '#A8A29E', marginTop: 3 }}>
                      {zh
                        ? '在球台投射清晰发光白环，实时标示对手来球的预测弹跳落点与旋转色环。'
                        : 'Projects a crisp glowing white ring on the table marking the predicted bounce point.'}
                    </div>
                  </div>
                  <button
                    className={`toggle-switch ${settings.landingIndicator ? 'on' : ''}`}
                    onClick={() =>
                      onUpdate({ ...settings, landingIndicator: !settings.landingIndicator })
                    }
                  >
                    <div className="toggle-thumb" />
                  </button>
                </div>

                {/* Keybind Customization */}
                <div className="glass-card" style={{ padding: 14 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 13, fontWeight: 700 }}>
                      <Keyboard size={15} color="#FF7A3D" />
                      <span>{zh ? '自定义键位绑定' : 'Custom Keybindings'}</span>
                    </div>
                    <button
                      className="btn-secondary"
                      style={{ padding: '4px 10px', fontSize: 11 }}
                      onClick={() =>
                        onUpdate({ ...settings, keybinds: { ...DEFAULT_SETTINGS.keybinds } })
                      }
                    >
                      <RotateCcw size={12} />
                      <span>{zh ? '恢复默认' : 'Reset'}</span>
                    </button>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    {keybindRows.map((row) => {
                      const listening = rebindingKey === row.id;
                      return (
                        <div
                          key={row.id}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            padding: '7px 10px',
                            borderRadius: 8,
                            background: 'rgba(255,255,255,0.03)',
                            border: '1px solid rgba(255,255,255,0.06)',
                          }}
                        >
                          <span style={{ fontSize: 11, color: '#D6D3D1' }}>
                            {zh ? row.zh : row.en}
                          </span>
                          <button
                            className="keycap"
                            style={{
                              borderColor: listening ? '#FF7A3D' : undefined,
                              color: listening ? '#FF7A3D' : '#fff',
                            }}
                            onClick={() => setRebindingKey(row.id)}
                          >
                            {listening ? '...' : formatKeyCode(settings.keybinds[row.id])}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* SIDE-BY-SIDE VISUAL TACTICAL DIAGRAM */}
              <div
                className="glass-card"
                style={{
                  padding: 14,
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                }}
              >
                <div>
                  <div style={{ fontSize: 12, fontWeight: 700, color: '#FF7A3D', marginBottom: 4 }}>
                    {zh ? '辅助机制示意图' : 'Assist Mechanics Diagram'}
                  </div>
                  <div style={{ fontSize: 11, color: '#A8A29E', marginBottom: 10 }}>
                    {zh
                      ? '实时展示来球轨迹、预测白环落点与自动步法追踪。'
                      : 'Visualizes ball arc, white landing ring & auto-footwork arrow.'}
                  </div>

                  <svg
                    viewBox="0 0 220 270"
                    style={{
                      width: '100%',
                      borderRadius: 10,
                      background: '#13100E',
                      border: '1px solid rgba(255,255,255,0.08)',
                    }}
                  >
                    {/* Table top-down */}
                    <rect x="36" y="28" width="148" height="196" rx="4" fill="#1B2D42" stroke="#F4F4F5" strokeWidth="2" />
                    <line x1="110" y1="28" x2="110" y2="224" stroke="rgba(255,255,255,0.3)" strokeWidth="1" />
                    {/* Net */}
                    <line x1="26" y1="126" x2="194" y2="126" stroke="#FF7A3D" strokeWidth="2.5" strokeDasharray="4 3" />
                    {/* CPU Dot */}
                    <circle cx="80" cy="18" r="7" fill="#38BDF8" />
                    {/* Ball Trajectory */}
                    <path
                      d="M 80 24 Q 130 105 144 182"
                      fill="none"
                      stroke="#F5F5F4"
                      strokeWidth="2"
                      strokeDasharray="5 4"
                    />
                    {/* Glowing White Landing Ring */}
                    {settings.landingIndicator && (
                      <g>
                        <circle cx="144" cy="182" r="13" fill="rgba(255,255,255,0.12)" stroke="#FFFFFF" strokeWidth="2.2" />
                        <circle cx="144" cy="182" r="5" fill="#FF7A3D" />
                      </g>
                    )}
                    {/* Player Dot + Auto Footwork Arrow */}
                    <circle cx="98" cy="244" r="8" fill="#FF7A3D" opacity="0.45" />
                    {settings.autoPositioning && (
                      <g>
                        <line x1="108" y1="244" x2="138" y2="244" stroke="#34D399" strokeWidth="2.5" />
                        <polygon points="145,244 136,239 136,249" fill="#34D399" />
                      </g>
                    )}
                    <circle cx="152" cy="244" r="8" fill="#FF7A3D" stroke="#fff" strokeWidth="1.5" />
                    <text x="110" y="264" fill="#A8A29E" fontSize="9" textAnchor="middle">
                      {zh ? '白环 = 落点提示 · 绿箭头 = 辅助跑位' : 'Ring = Bounce · Arrow = Auto-Footwork'}
                    </text>
                  </svg>
                </div>

                <button
                  className="btn-secondary"
                  style={{ width: '100%', marginTop: 12 }}
                  onClick={() => {
                    onClose();
                    onOpenGuide();
                  }}
                >
                  <BookOpen size={14} color="#FF7A3D" />
                  <span>{zh ? '打开进阶技巧指南' : 'Advanced Techniques Guide'}</span>
                </button>
              </div>
            </div>
          )}

          {/* TAB 2: GRAPHICS & AUDIO */}
          {tab === 'graphics' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="glass-card" style={{ padding: 16 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                  <Volume2 size={16} color="#FF7A3D" />
                  <span style={{ fontSize: 14, fontWeight: 700 }}>{zh ? '音频与音效' : 'Audio & Sound Effects'}</span>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 13 }}>{zh ? '主音量' : 'Master Volume'}</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, width: 240 }}>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={Math.round(settings.masterVolume * 100)}
                        onChange={(e) =>
                          onUpdate({ ...settings, masterVolume: Number(e.target.value) / 100 })
                        }
                        style={{ flex: 1, accentColor: '#FF7A3D' }}
                      />
                      <span className="font-mono" style={{ width: 38, fontSize: 12 }}>
                        {Math.round(settings.masterVolume * 100)}%
                      </span>
                    </div>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 13 }}>{zh ? '击球与弹台合成音效' : 'Paddle & Table Bounce SFX'}</span>
                    <button
                      className={`toggle-switch ${settings.sfxEnabled ? 'on' : ''}`}
                      onClick={() => onUpdate({ ...settings, sfxEnabled: !settings.sfxEnabled })}
                    >
                      <div className="toggle-thumb" />
                    </button>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 13 }}>{zh ? '制胜分观众欢呼声' : 'Stadium Crowd Applause'}</span>
                    <button
                      className={`toggle-switch ${settings.crowdEnabled ? 'on' : ''}`}
                      onClick={() => onUpdate({ ...settings, crowdEnabled: !settings.crowdEnabled })}
                    >
                      <div className="toggle-thumb" />
                    </button>
                  </div>
                </div>
              </div>

              <div className="glass-card" style={{ padding: 16 }}>
                <div style={{ fontSize: 14, fontWeight: 700, marginBottom: 12 }}>
                  {zh ? '画面与瞄准灵敏度' : 'Graphics & Aim Sensitivity'}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 13 }}>{zh ? '3D 渲染画质' : '3D Render Quality'}</span>
                    <div className="tab-strip">
                      {(['low', 'medium', 'high'] as const).map((q) => (
                        <button
                          key={q}
                          className={`tab-btn ${settings.graphicsQuality === q ? 'active' : ''}`}
                          onClick={() => onUpdate({ ...settings, graphicsQuality: q })}
                        >
                          {q.toUpperCase()}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 13 }}>{zh ? '鼠标落点灵敏度' : 'Mouse Aim Sensitivity'}</span>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, width: 240 }}>
                      <input
                        type="range"
                        min={60}
                        max={160}
                        value={Math.round(settings.mouseSensitivity * 100)}
                        onChange={(e) =>
                          onUpdate({ ...settings, mouseSensitivity: Number(e.target.value) / 100 })
                        }
                        style={{ flex: 1, accentColor: '#FF7A3D' }}
                      />
                      <span className="font-mono" style={{ width: 42, fontSize: 12 }}>
                        {settings.mouseSensitivity.toFixed(1)}x
                      </span>
                    </div>
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 13 }}>{zh ? '显示实时 FPS 计数器' : 'Show Live FPS Counter'}</span>
                    <button
                      className={`toggle-switch ${settings.showFps ? 'on' : ''}`}
                      onClick={() => onUpdate({ ...settings, showFps: !settings.showFps })}
                    >
                      <div className="toggle-thumb" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: ACCOUNT / DATA */}
          {tab === 'account' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="glass-card" style={{ padding: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ fontSize: 14, fontWeight: 700 }}>{zh ? '界面语言 (Language)' : 'Interface Language'}</div>
                  <div style={{ fontSize: 12, color: '#A8A29E', marginTop: 3 }}>
                    {zh ? '随时在英文专业术语与中文界面间切换。' : 'Switch cleanly between English and Chinese UI labels.'}
                  </div>
                </div>
                <div className="tab-strip">
                  <button
                    className={`tab-btn ${settings.language === 'en' ? 'active' : ''}`}
                    onClick={() => onUpdate({ ...settings, language: 'en' })}
                  >
                    English
                  </button>
                  <button
                    className={`tab-btn ${settings.language === 'zh' ? 'active' : ''}`}
                    onClick={() => onUpdate({ ...settings, language: 'zh' })}
                  >
                    中文
                  </button>
                </div>
              </div>

              <div className="glass-card" style={{ padding: 16 }}>
                <div style={{ fontSize: 14, fontWeight: 700, color: '#FB7185' }}>
                  {zh ? '本地存档管理' : 'Local Storage Data'}
                </div>
                <div style={{ fontSize: 12, color: '#A8A29E', marginTop: 4 }}>
                  {zh
                    ? '自建选手、比赛战绩、决胜币与设置均保存在浏览器 localStorage 中。'
                    : 'Created athletes, match statistics, gear unlocks, and settings are persisted locally in localStorage.'}
                </div>

                <div style={{ marginTop: 14 }}>
                  {!confirmReset ? (
                    <button
                      className="btn-secondary"
                      style={{ borderColor: 'rgba(251,113,133,0.45)', color: '#FB7185' }}
                      onClick={() => setConfirmReset(true)}
                    >
                      <Trash2 size={14} />
                      <span>{zh ? '清除全部本地数据' : 'Reset All Local Data'}</span>
                    </button>
                  ) : (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <span style={{ fontSize: 12, color: '#FB7185' }}>
                        {zh ? '确认重置所有选手与战绩？' : 'Confirm wiping all custom athletes & career stats?'}
                      </span>
                      <button
                        className="btn-primary"
                        style={{ background: '#E11D48', color: '#fff', padding: '7px 14px' }}
                        onClick={() => {
                          onResetAllData();
                          setConfirmReset(false);
                        }}
                      >
                        {zh ? '确认重置' : 'Yes, Reset'}
                      </button>
                      <button className="btn-secondary" onClick={() => setConfirmReset(false)}>
                        {zh ? '取消' : 'Cancel'}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="modal-footer">
          <span style={{ fontSize: 11, color: '#78716C' }}>
            {zh ? '所有修改自动保存生效' : 'All changes save automatically'}
          </span>
          <button className="btn-primary" onClick={onClose}>
            {zh ? '完成' : 'Done'}
          </button>
        </div>
      </div>
    </div>
  );
};
