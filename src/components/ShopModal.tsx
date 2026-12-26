import React from 'react';
import { Check, Coins, ShoppingBag, X } from 'lucide-react';
import { Athlete, Language } from '../types/game';
import { BLADE_PRESETS, RUBBER_PRESETS } from '../data/presets';
import { soundEngine } from '../audio/soundEngine';

interface ShopModalProps {
  language: Language;
  coins: number;
  unlockedGear: string[];
  selectedAthlete: Athlete;
  onUnlockGear: (itemId: string, price: number) => void;
  onEquipGear: (kind: 'blade' | 'rubber', itemId: string) => void;
  onClose: () => void;
}

export const ShopModal: React.FC<ShopModalProps> = ({
  language,
  coins,
  unlockedGear,
  selectedAthlete,
  onUnlockGear,
  onEquipGear,
  onClose,
}) => {
  const zh = language === 'zh';

  return (
    <div className="modal-backdrop">
      <div className="modal-box" style={{ maxWidth: 860 }}>
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <ShoppingBag size={20} color="#FF7A3D" />
            <div>
              <div className="font-display" style={{ fontSize: 22, fontWeight: 700, lineHeight: 1 }}>
                {zh ? '专业器材商店 · PADDLE & RUBBER SHOP' : 'PADDLE & RUBBER PRO SHOP'}
              </div>
              <div style={{ fontSize: 11, color: '#A8A29E', marginTop: 2 }}>
                {zh ? `当前装配选手：${selectedAthlete.name}` : `Equipping onto: ${selectedAthlete.name}`}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className="coin-chip">
              <Coins size={14} />
              <span>{coins}</span>
            </div>
            <button className="btn-icon" onClick={onClose}>
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          {/* BLADES */}
          <div>
            <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 10, color: '#FF7A3D' }}>
              {zh ? '竞赛底板 (BLADES)' : 'PRO BLADES'}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10 }}>
              {BLADE_PRESETS.map((b) => {
                const owned = b.price === 0 || unlockedGear.includes(b.id);
                const equipped = selectedAthlete.equipment.bladeId === b.id;
                return (
                  <div
                    key={b.id}
                    className="glass-card"
                    style={{
                      padding: 14,
                      borderColor: equipped ? '#FF7A3D' : undefined,
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      gap: 10,
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: 14, fontWeight: 700 }}>{zh ? b.nameZh : b.nameEn}</span>
                        <span
                          style={{
                            width: 18,
                            height: 18,
                            borderRadius: 5,
                            background: b.woodColor,
                            border: `2px solid ${b.handleAccent}`,
                          }}
                        />
                      </div>
                      <p style={{ fontSize: 11.5, color: '#A8A29E', marginTop: 4 }}>
                        {zh ? b.descZh : b.descEn}
                      </p>
                      <div className="font-mono" style={{ fontSize: 11, color: '#FF7A3D', marginTop: 6 }}>
                        SPD {b.speedBonus >= 0 ? `+${b.speedBonus}` : b.speedBonus} · SPN +{b.spinBonus} · CTL +{b.controlBonus}
                      </div>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                      {equipped ? (
                        <span className="badge-pill badge-accent">
                          <Check size={12} /> {zh ? '已装配' : 'EQUIPPED'}
                        </span>
                      ) : owned ? (
                        <button
                          className="btn-secondary"
                          style={{ padding: '6px 14px', fontSize: 12 }}
                          onClick={() => {
                            soundEngine.playUiClick();
                            onEquipGear('blade', b.id);
                          }}
                        >
                          {zh ? '立即装配' : 'Equip'}
                        </button>
                      ) : (
                        <button
                          className="btn-primary"
                          style={{ padding: '6px 14px', fontSize: 12 }}
                          disabled={coins < b.price}
                          onClick={() => {
                            soundEngine.playUiClick();
                            onUnlockGear(b.id, b.price);
                          }}
                        >
                          <Coins size={13} />
                          <span>{b.price}</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* RUBBERS */}
          <div>
            <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 10, color: '#38BDF8' }}>
              {zh ? '专业套胶 (RUBBERS)' : 'ITTF PRO RUBBERS'}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 10 }}>
              {RUBBER_PRESETS.map((r) => {
                const owned = r.price === 0 || unlockedGear.includes(r.id);
                const equipped = selectedAthlete.equipment.rubberId === r.id;
                return (
                  <div
                    key={r.id}
                    className="glass-card"
                    style={{
                      padding: 14,
                      borderColor: equipped ? '#38BDF8' : undefined,
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      gap: 10,
                    }}
                  >
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontSize: 14, fontWeight: 700 }}>{zh ? r.nameZh : r.nameEn}</span>
                        <span
                          style={{
                            width: 16,
                            height: 16,
                            borderRadius: '50%',
                            background: r.forehandColor,
                            border: '2px solid rgba(255,255,255,0.4)',
                          }}
                        />
                      </div>
                      <p style={{ fontSize: 11.5, color: '#A8A29E', marginTop: 4 }}>
                        {zh ? r.descZh : r.descEn}
                      </p>
                      <div className="font-mono" style={{ fontSize: 11, color: '#38BDF8', marginTop: 6 }}>
                        SPD +{r.speedBonus} · SPN +{r.spinBonus} · CTL +{r.controlBonus}
                      </div>
                    </div>

                    <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                      {equipped ? (
                        <span className="badge-pill" style={{ color: '#38BDF8', borderColor: 'rgba(56,189,248,0.4)' }}>
                          <Check size={12} /> {zh ? '已装配' : 'EQUIPPED'}
                        </span>
                      ) : owned ? (
                        <button
                          className="btn-secondary"
                          style={{ padding: '6px 14px', fontSize: 12 }}
                          onClick={() => {
                            soundEngine.playUiClick();
                            onEquipGear('rubber', r.id);
                          }}
                        >
                          {zh ? '立即装配' : 'Equip'}
                        </button>
                      ) : (
                        <button
                          className="btn-primary"
                          style={{ padding: '6px 14px', fontSize: 12 }}
                          disabled={coins < r.price}
                          onClick={() => {
                            soundEngine.playUiClick();
                            onUnlockGear(r.id, r.price);
                          }}
                        >
                          <Coins size={13} />
                          <span>{r.price}</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
