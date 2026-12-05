import React from 'react';
import { MAX_AUX_SLOTS, useGameStore } from '@/store/useGameStore';
import { AUXILIARY_SKILLS, FACTIONS, PRIMARY_WEAPONS, getActiveFusions } from '@/data/martialArts';

/**
 * Pause menu (運氣調息). Opened from the HUD pause button, Esc/P, or automatically when the app
 * loses focus. Shows the run's weapon, 4 free-mix auxiliary slots, active 문파 융합 초식, and toggles.
 */
export const PauseOverlay: React.FC = () => {
  const {
    phase,
    paused,
    primaryWeaponId,
    equippedSkills,
    autoAttack,
    muted,
    toggleAutoAttack,
    toggleMute,
    resumeGame,
  } = useGameStore();

  if (phase !== 'COMBAT' || !paused) return null;
  const weapon = PRIMARY_WEAPONS[primaryWeaponId];
  const activeFusions = getActiveFusions(equippedSkills);

  return (
    <div className="tavern-overlay pause-overlay" role="dialog" aria-modal="true" aria-label="일시정지">
      <div className="tavern-paper pause-paper">
        <div className="pause-header">
          <div className="seal-badge">運氣調息</div>
          <h1>일시정지</h1>
        </div>

        <button type="button" className="ink-btn crimson pause-resume" onClick={resumeGame}>
          계속하기 (續行)
        </button>

        <div className="pause-section-title">
          주무기 · 장착 비급 ({equippedSkills.length}/{MAX_AUX_SLOTS})
        </div>
        <div className="pause-weapons">
          <div className="pause-weapon active">
            <span className="pause-weapon-name">
              {weapon?.school} {weapon?.name} <span className="pause-weapon-hanja">{weapon?.hanja}</span>
            </span>
            {weapon && (
              <span className="pause-weapon-desc">
                개성 「{weapon.passiveName}」: {weapon.passiveDesc}
              </span>
            )}
            <span className="pause-weapon-kit">
              {equippedSkills.length === 0
                ? '장착 비급 없음'
                : equippedSkills
                    .map((eq) => {
                      const def = AUXILIARY_SKILLS.find((a) => a.id === eq.skillId);
                      if (!def) return eq.skillId;
                      return `${def.name} ★${eq.star} (${FACTIONS[def.faction].name})`;
                    })
                    .join(' · ')}
            </span>
            {activeFusions.length > 0 && (
              <span className="pause-fusion-line">
                ⚡ 문파 융합: {activeFusions.map((f) => `${f.name}(${f.hanja})`).join(' · ')}
              </span>
            )}
          </div>
        </div>

        <button
          type="button"
          className={`pause-toggle ${autoAttack ? 'on' : ''}`}
          aria-pressed={autoAttack}
          onClick={toggleAutoAttack}
        >
          <span>자동베기</span>
          <span className="pause-toggle-state">{autoAttack ? 'ON · 바라보는 방향의 적을 자동 베기' : 'OFF · 직접 베기'}</span>
        </button>

        <button
          type="button"
          className={`pause-toggle ${muted ? '' : 'on'}`}
          aria-pressed={!muted}
          onClick={toggleMute}
        >
          <span>소리</span>
          <span className="pause-toggle-state">{muted ? 'OFF · 효과음 끔' : 'ON · 효과음 켬'}</span>
        </button>
      </div>
    </div>
  );
};
