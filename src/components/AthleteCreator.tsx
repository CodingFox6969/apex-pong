import React, { useState } from 'react';
import { ArrowRight, Dices, Eye, Sparkles, X } from 'lucide-react';
import { Athlete, HairStyle, Language, PlaystyleId } from '../types/game';
import {
  BLADE_PRESETS,
  HAIR_COLORS,
  JERSEY_SWATCHES,
  PLAYSTYLE_ARCHETYPES,
  PLAYSTYLE_LIST,
  REGIONS,
  RUBBER_PRESETS,
  SHORTS_SWATCHES,
  SKIN_TONES,
} from '../data/presets';
import { ShowcaseViewport } from './ShowcaseViewport';
import { soundEngine } from '../audio/soundEngine';

interface AthleteCreatorProps {
  language: Language;
  unlockedGear: string[];
  onClose: () => void;
  onSaveAndPlay: (athlete: Athlete) => void;
}

const RANDOM_FIRST = ['Kai', 'Ren', 'Maya', 'Zhen', 'Lukas', 'Yuki', 'Theo', 'Sora', 'Chloe', 'Viktor', 'Hao', 'Nadia'];
const RANDOM_LAST = ['Wang', 'Tanaka', 'Kovacs', 'Silva', 'Morel', 'Choi', 'Svensson', 'Lin', 'Bauer', 'Kim'];
const HAIR_STYLES: HairStyle[] = ['short', 'spiky', 'sleek', 'ponytail'];

function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export const AthleteCreator: React.FC<AthleteCreatorProps> = ({
  language,
  unlockedGear,
  onClose,
  onSaveAndPlay,
}) => {
  const zh = language === 'zh';
  const [tab, setTab] = useState<'profile' | 'playstyle' | 'appearance' | 'equipment'>('profile');
  const [focusFace, setFocusFace] = useState(false);

  const [draft, setDraft] = useState<Athlete>(() => {
    const style = PLAYSTYLE_ARCHETYPES.power_looper;
    return {
      id: `ath_custom_${Date.now()}`,
      name: 'Kai Wang',
      region: 'CHN',
      gender: 'male',
      dominantHand: 'right',
      grip: 'shakehand',
      playstyle: 'power_looper',
      heightCm: style.defaultHeightCm,
      stats: { ...style.baseStats },
      appearance: {
        jerseyColor: '#FF7A3D',
        shortsColor: '#171717',
        skinTone: '#ECC3A2',
        hairColor: '#18181B',
        hairStyle: 'spiky',
      },
      equipment: {
        bladeId: 'carbon_attack',
        rubberId: 'tacky_spin',
      },
      isCustom: true,
    };
  });

  const activeArchetype = PLAYSTYLE_ARCHETYPES[draft.playstyle];

  const handleSelectPlaystyle = (styleId: PlaystyleId) => {
    soundEngine.playUiClick();
    const arch = PLAYSTYLE_ARCHETYPES[styleId];
    setDraft((prev) => ({
      ...prev,
      playstyle: styleId,
      heightCm: prev.gender === 'female' ? arch.defaultHeightCm - 9 : arch.defaultHeightCm,
      stats: { ...arch.baseStats },
    }));
  };

  const handleRandomizeName = () => {
    soundEngine.playUiClick();
    setDraft((prev) => ({
      ...prev,
      name: `${pickRandom(RANDOM_FIRST)} ${pickRandom(RANDOM_LAST)}`,
    }));
  };

  const handleRandomizeAppearance = () => {
    soundEngine.playUiClick();
    setDraft((prev) => ({
      ...prev,
      appearance: {
        jerseyColor: pickRandom(JERSEY_SWATCHES),
        shortsColor: pickRandom(SHORTS_SWATCHES),
        skinTone: pickRandom(SKIN_TONES),
        hairColor: pickRandom(HAIR_COLORS),
        hairStyle: pickRandom(HAIR_STYLES),
      },
    }));
  };

  const handleSave = () => {
    soundEngine.playUiClick();
    const finalName = draft.name.trim() || 'Apex Striker';
    onSaveAndPlay({
      ...draft,
      name: finalName,
      id: `ath_custom_${Date.now()}`,
    });
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-box" style={{ maxWidth: 'min(1040px, 95vw)', height: '88vh' }}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <Sparkles size={20} color="#FF7A3D" />
            <div>
              <div className="font-display" style={{ fontSize: 22, fontWeight: 700, lineHeight: 1 }}>
                {zh ? '创建职业选手 · ATHLETE CREATOR' : 'CREATE ATHLETE · PRO STUDIO'}
              </div>
              <div style={{ fontSize: 11, color: '#A8A29E', marginTop: 2 }}>
                {zh ? '定制打法体系、握拍方式、外观造型与底板胶皮配置' : 'Customize archetype, grip style, appearance & blade/rubber feel'}
              </div>
            </div>
          </div>
          <button className="btn-icon" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div
          className="modal-body"
          style={{
            display: 'grid',
            gridTemplateColumns: 'minmax(230px, 34%) minmax(0, 1fr)',
            gap: 16,
            overflow: 'hidden',
            padding: 16,
          }}
        >
          {/* LEFT: LIVE 3D PREVIEW */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, minHeight: 0, minWidth: 0 }}>
            <div className="showcase-stage" style={{ flex: 1 }}>
              <ShowcaseViewport athlete={draft} focusFace={focusFace} />

              <div
                style={{
                  position: 'absolute',
                  top: 12,
                  left: 12,
                  right: 12,
                  display: 'flex',
                  justifyContent: 'space-between',
                }}
              >
                <button
                  className={focusFace ? 'btn-primary' : 'btn-secondary'}
                  style={{ padding: '6px 11px', fontSize: 11 }}
                  onClick={() => setFocusFace((f) => !f)}
                >
                  <Eye size={13} />
                  <span>{zh ? '面部特写' : 'Focus Face'}</span>
                </button>
                <button
                  className="btn-secondary"
                  style={{ padding: '6px 11px', fontSize: 11 }}
                  onClick={handleRandomizeAppearance}
                >
                  <Dices size={13} />
                  <span>{zh ? '随机外观' : 'Randomize Appearance'}</span>
                </button>
              </div>

              <div className="showcase-overlay-bottom" style={{ padding: '10px 12px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                  <span className="font-display" style={{ fontSize: 20, fontWeight: 700 }}>
                    {draft.name || 'Unnamed'}
                  </span>
                  <span className="font-mono" style={{ fontSize: 11, color: '#FF7A3D' }}>
                    {draft.heightCm} cm · {draft.region}
                  </span>
                </div>
                <div style={{ fontSize: 11, color: '#A8A29E', marginTop: 2 }}>
                  {zh ? activeArchetype.signatureZh : activeArchetype.signatureEn}
                </div>
                <div className="stat-grid-5">
                  {[
                    ['DEF', draft.stats.defense],
                    ['PWR', draft.stats.power],
                    ['SPD', draft.stats.speed],
                    ['CTL', draft.stats.control],
                    ['STA', draft.stats.stamina],
                  ].map(([k, v]) => (
                    <div className="stat-mini" key={String(k)}>
                      <div className="stat-mini-head">
                        <span>{k}</span>
                        <span className="stat-mini-val">{v}</span>
                      </div>
                      <div className="stat-bar-track">
                        <div className="stat-bar-fill" style={{ width: `${v}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT: 4 CONFIGURATION TABS */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14, minHeight: 0, minWidth: 0 }}>
            <div className="tab-strip" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 4 }}>
              {(
                [
                  ['profile', zh ? '基本资料' : 'Profile'],
                  ['playstyle', zh ? '打法体系' : 'Playstyle'],
                  ['appearance', zh ? '外观造型' : 'Appearance'],
                  ['equipment', zh ? '器材配置' : 'Equipment'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  className={`tab-btn ${tab === key ? 'active' : ''}`}
                  style={{ padding: '7px 6px', fontSize: 11.5, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}
                  onClick={() => {
                    soundEngine.playUiClick();
                    setTab(key);
                  }}
                >
                  {label}
                </button>
              ))}
            </div>

            <div style={{ flex: 1, overflowY: 'auto', paddingRight: 4 }}>
              {/* TAB 1: PROFILE */}
              {tab === 'profile' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  <div>
                    <label style={{ display: 'block', fontSize: 12, color: '#A8A29E', marginBottom: 6 }}>
                      {zh ? '选手姓名' : 'Athlete Name'}
                    </label>
                    <div style={{ display: 'flex', gap: 8 }}>
                      <input
                        className="input-field"
                        value={draft.name}
                        maxLength={22}
                        onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                      />
                      <button className="btn-secondary" onClick={handleRandomizeName} title="Randomize Name">
                        <Dices size={15} />
                      </button>
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                    <div>
                      <label style={{ display: 'block', fontSize: 12, color: '#A8A29E', marginBottom: 6 }}>
                        {zh ? '基础体型' : 'Base Model'}
                      </label>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                        {(['male', 'female'] as const).map((g) => (
                          <button
                            key={g}
                            className="glass-card"
                            style={{
                              padding: '10px',
                              textAlign: 'center',
                              fontWeight: 600,
                              fontSize: 13,
                              borderColor: draft.gender === g ? '#FF7A3D' : undefined,
                              background: draft.gender === g ? 'rgba(255,122,61,0.16)' : undefined,
                            }}
                            onClick={() =>
                              setDraft({
                                ...draft,
                                gender: g,
                                heightCm:
                                  g === 'female'
                                    ? activeArchetype.defaultHeightCm - 9
                                    : activeArchetype.defaultHeightCm,
                              })
                            }
                          >
                            {g === 'male' ? (zh ? '男子选手' : 'Male') : zh ? '女子选手' : 'Female'}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: 12, color: '#A8A29E', marginBottom: 6 }}>
                        {zh ? '代表国家/地区' : 'Region'}
                      </label>
                      <select
                        className="select-field"
                        value={draft.region}
                        onChange={(e) => setDraft({ ...draft, region: e.target.value })}
                      >
                        {REGIONS.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                    <div>
                      <label style={{ display: 'block', fontSize: 12, color: '#A8A29E', marginBottom: 6 }}>
                        {zh ? '持拍手' : 'Dominant Hand'}
                      </label>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                        {(['right', 'left'] as const).map((h) => (
                          <button
                            key={h}
                            className="glass-card"
                            style={{
                              padding: '10px',
                              fontWeight: 600,
                              fontSize: 13,
                              borderColor: draft.dominantHand === h ? '#FF7A3D' : undefined,
                              background: draft.dominantHand === h ? 'rgba(255,122,61,0.16)' : undefined,
                            }}
                            onClick={() => setDraft({ ...draft, dominantHand: h })}
                          >
                            {h === 'right' ? (zh ? '右手持拍' : 'Right') : zh ? '左手持拍' : 'Left'}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: 12, color: '#A8A29E', marginBottom: 6 }}>
                        {zh ? '握拍方式' : 'Grip Style'}
                      </label>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                        {(['shakehand', 'penhold'] as const).map((grip) => (
                          <button
                            key={grip}
                            className="glass-card"
                            style={{
                              padding: '10px',
                              fontWeight: 600,
                              fontSize: 13,
                              borderColor: draft.grip === grip ? '#FF7A3D' : undefined,
                              background: draft.grip === grip ? 'rgba(255,122,61,0.16)' : undefined,
                            }}
                            onClick={() => setDraft({ ...draft, grip })}
                          >
                            {grip === 'shakehand' ? (zh ? '横板 (Shakehand)' : 'Shakehand') : zh ? '直板 (Penhold)' : 'Penhold'}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 2: PLAYSTYLE (2x3 ARCHETYPE GRID) */}
              {tab === 'playstyle' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 10 }}>
                    {PLAYSTYLE_LIST.map((arch) => {
                      const active = draft.playstyle === arch.id;
                      return (
                        <button
                          key={arch.id}
                          className="glass-card"
                          onClick={() => handleSelectPlaystyle(arch.id)}
                          style={{
                            padding: 12,
                            textAlign: 'left',
                            borderColor: active ? arch.accentColor : undefined,
                            background: active ? 'rgba(255,122,61,0.14)' : undefined,
                          }}
                        >
                          <div style={{ fontSize: 13, fontWeight: 700, color: active ? arch.accentColor : '#F5F5F4' }}>
                            {zh ? arch.nameZh : arch.nameEn}
                          </div>
                          <div className="font-mono" style={{ fontSize: 10, color: '#A8A29E', marginTop: 4 }}>
                            {arch.defaultHeightCm} cm
                          </div>
                          <div style={{ fontSize: 11, color: '#D6D3D1', marginTop: 6, lineHeight: 1.35 }}>
                            {zh ? arch.shortDescZh : arch.shortDescEn}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="glass-card" style={{ padding: 14 }}>
                    <div style={{ fontSize: 11, color: '#FF7A3D', fontWeight: 700, textTransform: 'uppercase' }}>
                      {zh ? '招牌进攻参数' : 'Signature Telemetry Profile'}
                    </div>
                    <div className="font-mono" style={{ fontSize: 14, fontWeight: 700, marginTop: 4 }}>
                      {draft.heightCm} cm · {zh ? activeArchetype.signatureZh : activeArchetype.signatureEn}
                    </div>
                    <div style={{ fontSize: 12, color: '#A8A29E', marginTop: 4 }}>
                      {zh ? activeArchetype.shortDescZh : activeArchetype.shortDescEn}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 3: APPEARANCE */}
              {tab === 'appearance' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  <div>
                    <div style={{ fontSize: 12, color: '#A8A29E', marginBottom: 8 }}>
                      {zh ? '队服颜色' : 'Jersey Color'}
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                      {JERSEY_SWATCHES.map((c) => (
                        <button
                          key={c}
                          className={`swatch-btn ${draft.appearance.jerseyColor === c ? 'active' : ''}`}
                          style={{ background: c }}
                          onClick={() =>
                            setDraft({ ...draft, appearance: { ...draft.appearance, jerseyColor: c } })
                          }
                        />
                      ))}
                    </div>
                  </div>

                  <div>
                    <div style={{ fontSize: 12, color: '#A8A29E', marginBottom: 8 }}>
                      {zh ? '短裤颜色' : 'Shorts Color'}
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                      {SHORTS_SWATCHES.map((c) => (
                        <button
                          key={c}
                          className={`swatch-btn ${draft.appearance.shortsColor === c ? 'active' : ''}`}
                          style={{ background: c }}
                          onClick={() =>
                            setDraft({ ...draft, appearance: { ...draft.appearance, shortsColor: c } })
                          }
                        />
                      ))}
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
                    <div>
                      <div style={{ fontSize: 12, color: '#A8A29E', marginBottom: 8 }}>
                        {zh ? '肤色预设' : 'Skin Tone'}
                      </div>
                      <div style={{ display: 'flex', gap: 8 }}>
                        {SKIN_TONES.map((c) => (
                          <button
                            key={c}
                            className={`swatch-btn ${draft.appearance.skinTone === c ? 'active' : ''}`}
                            style={{ background: c }}
                            onClick={() =>
                              setDraft({ ...draft, appearance: { ...draft.appearance, skinTone: c } })
                            }
                          />
                        ))}
                      </div>
                    </div>

                    <div>
                      <div style={{ fontSize: 12, color: '#A8A29E', marginBottom: 8 }}>
                        {zh ? '发色预设' : 'Hair Color'}
                      </div>
                      <div style={{ display: 'flex', gap: 8 }}>
                        {HAIR_COLORS.map((c) => (
                          <button
                            key={c}
                            className={`swatch-btn ${draft.appearance.hairColor === c ? 'active' : ''}`}
                            style={{ background: c }}
                            onClick={() =>
                              setDraft({ ...draft, appearance: { ...draft.appearance, hairColor: c } })
                            }
                          />
                        ))}
                      </div>
                    </div>
                  </div>

                  <div>
                    <div style={{ fontSize: 12, color: '#A8A29E', marginBottom: 8 }}>
                      {zh ? '发型款式' : 'Hair Style'}
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
                      {HAIR_STYLES.map((hs) => (
                        <button
                          key={hs}
                          className="glass-card"
                          style={{
                            padding: '9px',
                            fontSize: 12,
                            fontWeight: 600,
                            textTransform: 'capitalize',
                            borderColor: draft.appearance.hairStyle === hs ? '#FF7A3D' : undefined,
                            background: draft.appearance.hairStyle === hs ? 'rgba(255,122,61,0.16)' : undefined,
                          }}
                          onClick={() =>
                            setDraft({ ...draft, appearance: { ...draft.appearance, hairStyle: hs } })
                          }
                        >
                          {hs}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* TAB 4: EQUIPMENT */}
              {tab === 'equipment' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  <div>
                    <div style={{ fontSize: 12, color: '#A8A29E', marginBottom: 8 }}>
                      {zh ? '底板选择 (Blade)' : 'Blade Selection'}
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8 }}>
                      {BLADE_PRESETS.map((blade) => {
                        const unlocked = blade.price === 0 || unlockedGear.includes(blade.id);
                        const active = draft.equipment.bladeId === blade.id;
                        return (
                          <button
                            key={blade.id}
                            className="glass-card"
                            disabled={!unlocked}
                            onClick={() =>
                              setDraft({ ...draft, equipment: { ...draft.equipment, bladeId: blade.id } })
                            }
                            style={{
                              padding: 11,
                              textAlign: 'left',
                              opacity: unlocked ? 1 : 0.45,
                              borderColor: active ? '#FF7A3D' : undefined,
                              background: active ? 'rgba(255,122,61,0.16)' : undefined,
                            }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                              <span style={{ fontSize: 12, fontWeight: 700 }}>
                                {zh ? blade.nameZh : blade.nameEn}
                              </span>
                              {!unlocked && (
                                <span className="badge-pill" style={{ fontSize: 9 }}>
                                  {zh ? '商店解锁' : 'SHOP'}
                                </span>
                              )}
                            </div>
                            <div style={{ fontSize: 11, color: '#A8A29E', marginTop: 4 }}>
                              {zh ? blade.descZh : blade.descEn}
                            </div>
                            <div className="font-mono" style={{ fontSize: 10, color: '#FF7A3D', marginTop: 6 }}>
                              SPD {blade.speedBonus >= 0 ? `+${blade.speedBonus}` : blade.speedBonus} · SPN +{blade.spinBonus} · CTL +{blade.controlBonus}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <div style={{ fontSize: 12, color: '#A8A29E', marginBottom: 8 }}>
                      {zh ? '胶皮配置 (Rubber)' : 'Rubber Selection'}
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8 }}>
                      {RUBBER_PRESETS.map((rubber) => {
                        const unlocked = rubber.price === 0 || unlockedGear.includes(rubber.id);
                        const active = draft.equipment.rubberId === rubber.id;
                        return (
                          <button
                            key={rubber.id}
                            className="glass-card"
                            disabled={!unlocked}
                            onClick={() =>
                              setDraft({ ...draft, equipment: { ...draft.equipment, rubberId: rubber.id } })
                            }
                            style={{
                              padding: 11,
                              textAlign: 'left',
                              opacity: unlocked ? 1 : 0.45,
                              borderColor: active ? '#FF7A3D' : undefined,
                              background: active ? 'rgba(255,122,61,0.16)' : undefined,
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                              <span
                                style={{
                                  width: 11,
                                  height: 11,
                                  borderRadius: '50%',
                                  background: rubber.forehandColor,
                                }}
                              />
                              <span style={{ fontSize: 12, fontWeight: 700 }}>
                                {zh ? rubber.nameZh : rubber.nameEn}
                              </span>
                            </div>
                            <div style={{ fontSize: 11, color: '#A8A29E', marginTop: 4 }}>
                              {zh ? rubber.descZh : rubber.descEn}
                            </div>
                            <div className="font-mono" style={{ fontSize: 10, color: '#38BDF8', marginTop: 6 }}>
                              SPD +{rubber.speedBonus} · SPN +{rubber.spinBonus} · CTL +{rubber.controlBonus}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="modal-footer">
          <button className="btn-secondary" onClick={onClose}>
            {zh ? '取消' : 'Cancel'}
          </button>
          <button className="btn-primary" onClick={handleSave}>
            <span>{zh ? '预览并出战 →' : 'Preview & Play →'}</span>
            <ArrowRight size={16} />
          </button>
        </div>
      </div>
    </div>
  );
};
