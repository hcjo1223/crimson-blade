import React from 'react';
import { MAX_AUX_SLOTS, useGameStore } from '@/store/useGameStore';
import { AUXILIARY_SKILLS, PRIMARY_WEAPONS } from '@/data/martialArts';
import { WAVE_DEFS } from '@/data/waves';

export const CombatHUD: React.FC = () => {
  const {
    currentWave,
    waveTimeRemaining,
    hp,
    maxHp,
    qi,
    maxQi,
    overdriveActive,
    coins,
    kills,
    primaryWeaponId,
    equippedSkills,
    bossName,
    bossHp,
    bossMaxHp,
    justDodgeBannerTimer,
    synergyBannerText,
    setPrimaryWeapon,
  } = useGameStore();

  const waveDef = WAVE_DEFS[Math.min(WAVE_DEFS.length - 1, currentWave - 1)];
  const hpPercent = Math.max(0, Math.min(100, (hp / Math.max(1, maxHp)) * 100));
  const qiPercent = Math.max(0, Math.min(100, (qi / Math.max(1, maxQi)) * 100));
  const showJustDodge = Date.now() - justDodgeBannerTimer < 1100;

  return (
    <div className="combat-hud">
      <div>
        <div className="hud-top-bar">
          {/* Player Vitals (체력 & 진기 Overdrive) */}
          <div className="hud-vitals">
            <div className="vital-row">
              <div className="vital-label">
                <span>혈기 (體力)</span>
                <span>
                  {hp} / {maxHp}
                </span>
              </div>
              <div className="bar-track">
                <div className="bar-fill-hp" style={{ width: `${hpPercent}%` }} />
              </div>
            </div>

            <div className="vital-row">
              <div className="vital-label">
                <span>
                  진기 (心法開放){' '}
                  {overdriveActive ? '· [심법 개방 발동 중!]' : qi >= maxQi ? '· [Space/E 발동 가능!]' : ''}
                </span>
                <span>
                  {qi} / {maxQi}
                </span>
              </div>
              <div className="bar-track">
                <div
                  className="bar-fill-qi"
                  style={{
                    width: `${overdriveActive ? 100 : qiPercent}%`,
                    background:
                      overdriveActive || qi >= maxQi
                        ? 'linear-gradient(90deg, #d97724, #ffca3a)'
                        : undefined,
                  }}
                />
              </div>
            </div>
          </div>

          {/* Wave Banner */}
          <div className="hud-wave-banner">
            <div className="wave-title">{waveDef.title}</div>
            <div className="wave-timer">{waveTimeRemaining.toFixed(1)}초</div>
          </div>

          {/* Coins, Kills & Primary Weapon Switcher */}
          <div className="hud-resources">
            <div className="resource-box">
              <span className="coin-text">엽전: {coins}냥</span>
              <span>참살: {kills}명</span>
            </div>
            <div className="weapon-switcher">
              {Object.values(PRIMARY_WEAPONS).map((w, idx) => (
                <button
                  key={w.id}
                  type="button"
                  className={`weapon-btn ${primaryWeaponId === w.id ? 'active' : ''}`}
                  onClick={() => setPrimaryWeapon(w.id)}
                >
                  [{idx + 1}] {w.name}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Boss HP Bar */}
        {bossName && (
          <div className="boss-bar-container">
            <div className="boss-bar-header">
              <span>【 강적 출현 】 {bossName}</span>
              <span>
                {bossHp} / {bossMaxHp}
              </span>
            </div>
            <div className="boss-bar-track">
              <div
                className="boss-bar-fill"
                style={{ width: `${Math.max(0, Math.min(100, (bossHp / bossMaxHp) * 100))}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Calligraphic Center Stamp Notifications */}
      <div className="center-banner">
        {showJustDodge && <div className="just-dodge-stamp">心眼開眼 · 흘리기 반격 (+30% 진기)!</div>}
        {synergyBannerText && <div className="synergy-stamp">{synergyBannerText}</div>}
      </div>

      {/* Bottom Equipped Martial Arts (Max 3 Slots) & Controls */}
      <div className="hud-bottom-bar">
        <div className="equipped-skills-row">
          {Array.from({ length: MAX_AUX_SLOTS }).map((_, slotIdx) => {
            const eq = equippedSkills[slotIdx];
            const def = eq ? AUXILIARY_SKILLS.find((s) => s.id === eq.skillId) : null;
            if (!eq || !def) {
              return (
                <div key={`empty-${slotIdx}`} className="skill-slot" style={{ opacity: 0.55 }}>
                  <div className="skill-slot-header">
                    <span>비급 슬롯 {slotIdx + 1}</span>
                    <span>-</span>
                  </div>
                  <div className="skill-slot-name">미장착</div>
                </div>
              );
            }
            return (
              <div key={eq.skillId} className="skill-slot">
                <div className="skill-slot-header">
                  <span>{def.hanja}</span>
                  <span>{'★'.repeat(eq.star)}</span>
                </div>
                <div className="skill-slot-name">
                  {def.name} {eq.star === 3 ? '(極)' : `(${eq.count}/4)`}
                </div>
              </div>
            );
          })}
        </div>

        <div className="controls-guide">
          <div>
            <strong>[WASD]</strong> 이동 &nbsp;|&nbsp; <strong>[좌클릭]</strong> 주무기 초식 &nbsp;|&nbsp;{' '}
            <strong>[우클릭 / Shift]</strong> 경공 &amp; 0.15초 흘리기(120px 반격)
          </div>
          <div>
            <strong>[Space / E]</strong> 심법 개방 (진기 100% 시 5초 적 투사체 감속 &amp; 회전 검강) &nbsp;|&nbsp;{' '}
            <strong>[1/2/3]</strong> 주무기 교체
          </div>
        </div>
      </div>
    </div>
  );
};
