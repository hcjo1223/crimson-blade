import React from 'react';
import { useGameStore } from '@/store/useGameStore';
import { PRIMARY_WEAPONS } from '@/data/martialArts';

/**
 * Main Title Screen (`혈검행 / 血劍行: Path of the Blood Blade`)
 * Displays the user's animated ink-wash & crimson-blade GIF (`./title-bg.gif`)
 * with interactive primary weapon selection and start button at the bottom.
 */
export const TitleOverlay: React.FC = () => {
  const { phase, primaryWeaponId, setPrimaryWeapon, startGameFromTitle } = useGameStore();

  if (phase !== 'TITLE') return null;

  return (
    <div className="title-overlay">
      {/* Full-screen Animated Title GIF Background */}
      <img
        src="./title-bg.gif"
        alt="혈검행 (血劍行: Path of the Blood Blade) 메인 타이틀 애니메이션"
        className="title-bg-gif"
        draggable={false}
      />

      {/* Bottom Interactive Weapon Selector & Start Action */}
      <div className="title-content-wrapper">
        <div />
        <div className="title-action-panel">
          <div className="title-weapon-picker">
            {Object.values(PRIMARY_WEAPONS).map((w) => (
              <button
                key={w.id}
                type="button"
                className={`title-weapon-chip ${primaryWeaponId === w.id ? 'selected' : ''}`}
                onClick={() => setPrimaryWeapon(w.id)}
              >
                <span className="chip-hanja">{w.hanja}</span>
                <span className="chip-name">{w.name}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            className="title-start-btn"
            onClick={startGameFromTitle}
          >
            <span className="start-seal-mark">出陣</span>
            <span className="start-main-text">강호 출진 (터치하여 시작)</span>
          </button>
        </div>
      </div>
    </div>
  );
};
