import React, { useEffect, useState } from 'react';
import { useGameStore } from '@/store/useGameStore';
import { PRIMARY_WEAPONS } from '@/data/martialArts';
import { SoundSynth } from '@/effects/SoundSynth';

/**
 * Main Title Screen (`혈검행 / 血劍行: Path of the Blood Blade`)
 * Plays a sequential intro animation (background -> calligraphy -> seal -> crimson slash -> menu reveal after intro completes).
 */
export const TitleOverlay: React.FC = () => {
  const { phase, primaryWeaponId, muted, setPrimaryWeapon, startGameFromTitle, toggleMute } = useGameStore();
  const [introDone, setIntroDone] = useState(false);
  const [slashTriggered, setSlashTriggered] = useState(false);

  useEffect(() => {
    if (phase !== 'TITLE') {
      setIntroDone(false);
      setSlashTriggered(false);
      return;
    }

    // Play sword slash sound & visual flash at 1.45s during the title intro sequence
    const slashTimer = window.setTimeout(() => {
      setSlashTriggered(true);
      SoundSynth.playSlash();
    }, 1450);

    // Reveal the weapon selector & start button only AFTER the 2.4s intro animation finishes
    const menuTimer = window.setTimeout(() => {
      setIntroDone(true);
    }, 2400);

    return () => {
      window.clearTimeout(slashTimer);
      window.clearTimeout(menuTimer);
    };
  }, [phase]);

  if (phase !== 'TITLE') return null;

  return (
    <div
      className="title-overlay"
      onClick={() => {
        // Allow tapping during intro to fast-forward straight to menu reveal
        if (!introDone) {
          setSlashTriggered(true);
          setIntroDone(true);
        }
      }}
    >
      {/* Animated Title Illustration Layer */}
      <div className="title-cinematic-stage">
        <img
          src="./title-bg.gif"
          alt="혈검행 (血劍行: Path of the Blood Blade) 메인 타이틀"
          className="title-bg-gif title-anim-poster"
          draggable={false}
        />

        {/* Animated Diagonal Crimson Sword Slash Flash Overlay */}
        <svg
          className={`title-slash-vfx ${slashTriggered ? 'active' : ''}`}
          viewBox="0 0 360 640"
          preserveAspectRatio="xMidYMid slice"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="intro-slash-beam" x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#fff5eb" stopOpacity="0" />
              <stop offset="35%" stopColor="#ff4d3d" stopOpacity="0.95" />
              <stop offset="55%" stopColor="#ffffff" stopOpacity="1" />
              <stop offset="80%" stopColor="#b81d13" stopOpacity="0.9" />
              <stop offset="100%" stopColor="#7a0d07" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path
            className="slash-beam-path"
            d="M 35,515 Q 195,380 355,220"
            stroke="url(#intro-slash-beam)"
            strokeWidth="12"
            strokeLinecap="round"
            fill="none"
          />
        </svg>

        {/* Subtle floating ink/blood embers */}
        <div className={`title-ink-embers ${slashTriggered ? 'visible' : ''}`}>
          <span className="ember e1" />
          <span className="ember e2" />
          <span className="ember e3" />
          <span className="ember e4" />
          <span className="ember e5" />
        </div>
      </div>

      {/* Bottom Interactive Weapon Selector & Start Action — Only Appears AFTER Intro Finishes */}
      <div className="title-content-wrapper">
        <div />
        <div
          className={`title-action-panel ${introDone ? 'menu-visible' : 'menu-hidden'}`}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            className="title-mute-btn"
            aria-pressed={!muted}
            onClick={toggleMute}
          >
            {muted ? '소리 꺼짐' : '소리 켜짐'}
          </button>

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
          <p className="title-weapon-desc">{PRIMARY_WEAPONS[primaryWeaponId]?.description}</p>

          <button
            type="button"
            className="title-start-btn"
            disabled={!introDone}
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
