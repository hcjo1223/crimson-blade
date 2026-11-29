import React from 'react';
import { useGameStore } from '@/store/useGameStore';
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
          {/* Player Vitals (체력 & 내공 진기) */}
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
                <span>내공 (眞氣 · 경공)</span>
                <span>
                  {qi} / {maxQi}
                </span>
              </div>
              <div className="bar-track">
                <div className="bar-fill-qi" style={{ width: `${qiPercent}%` }} />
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
        {showJustDodge && <div className="just-dodge-stamp">心眼開眼 · 흘리기 성공!</div>}
        {synergyBannerText && <div className="synergy-stamp">{synergyBannerText}</div>}
      </div>

      {/* Bottom Equipped Martial Arts & Controls */}
      <div className="hud-bottom-bar">
        <div className="equipped-skills-row">
          {equippedSkills.map((eq) => {
            const def = AUXILIARY_SKILLS.find((s) => s.id === eq.skillId);
            if (!def) return null;
            return (
              <div key={eq.skillId} className="skill-slot">
                <div className="skill-slot-header">
                  <span>{def.hanja}</span>
                  <span>{'★'.repeat(eq.star)}</span>
                </div>
                <div className="skill-slot-name">{def.name}</div>
              </div>
            );
          })}
        </div>

        <div className="controls-guide">
          <div>
            <strong>[WASD]</strong> 이동 &nbsp;|&nbsp; <strong>[마우스 좌클릭]</strong> 주무기 검기 발출
          </div>
          <div>
            <strong>[SPACE]</strong> 경공(대시) &amp; 0.15초 적 공격 흘리기(심안 반격) &nbsp;|&nbsp;{' '}
            <strong>[1/2/3]</strong> 주무기 교체
          </div>
        </div>
      </div>
    </div>
  );
};
