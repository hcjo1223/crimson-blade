import React from 'react';
import { useGameStore } from '@/store/useGameStore';
import { PRIMARY_WEAPONS } from '@/data/martialArts';

/**
 * Pause menu (運氣調息). Opened from the HUD pause button, Esc/P, or automatically when the app
 * loses focus. Also hosts the primary-weapon switch and auto-attack toggle, which used to sit in
 * the combat HUD where they took screen space and were easy to hit by accident on a phone.
 */
export const PauseOverlay: React.FC = () => {
  const {
    phase,
    paused,
    primaryWeaponId,
    autoAttack,
    muted,
    setPrimaryWeapon,
    toggleAutoAttack,
    toggleMute,
    resumeGame,
  } = useGameStore();

  if (phase !== 'COMBAT' || !paused) return null;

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

        <div className="pause-section-title">주무기 초식</div>
        <div className="pause-weapons">
          {Object.values(PRIMARY_WEAPONS).map((w) => (
            <button
              key={w.id}
              type="button"
              className={`pause-weapon ${primaryWeaponId === w.id ? 'active' : ''}`}
              aria-pressed={primaryWeaponId === w.id}
              onClick={() => setPrimaryWeapon(w.id)}
            >
              <span className="pause-weapon-name">
                {w.name} <span className="pause-weapon-hanja">{w.hanja}</span>
              </span>
              <span className="pause-weapon-desc">{w.description}</span>
            </button>
          ))}
        </div>

        <button
          type="button"
          className={`pause-toggle ${autoAttack ? 'on' : ''}`}
          aria-pressed={autoAttack}
          onClick={toggleAutoAttack}
        >
          <span>자동베기</span>
          <span className="pause-toggle-state">{autoAttack ? 'ON · 가장 가까운 적을 자동 조준' : 'OFF · 직접 조준'}</span>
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
