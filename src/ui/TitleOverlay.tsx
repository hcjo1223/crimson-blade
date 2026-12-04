import React, { useEffect, useState } from 'react';
import { innateSkillOf, useGameStore } from '@/store/useGameStore';
import { useMetaStore } from '@/store/useMetaStore';
import { FACTIONS, PRIMARY_WEAPONS } from '@/data/martialArts';
import { getRealmTier } from '@/data/meta';
import { SoundSynth } from '@/effects/SoundSynth';

/**
 * Main Title Screen (`무문 / 無門 · Sectless`)
 * Plays a sequential intro animation (background -> calligraphy -> seal -> crimson slash -> menu reveal after intro completes).
 */
export const TitleOverlay: React.FC = () => {
  const { phase, primaryWeaponId, muted, setPrimaryWeapon, startGameFromTitle, toggleMute } = useGameStore();
  const { realmLevel, fame, setCodexOpen } = useMetaStore();
  const [introDone, setIntroDone] = useState(false);
  const [slashTriggered, setSlashTriggered] = useState(false);
  // 'title': logo + small "게임 시작" button; 'select': weapon picker & 출진 sheet
  const [screen, setScreen] = useState<'title' | 'select'>('title');

  useEffect(() => {
    if (phase !== 'TITLE') {
      setIntroDone(false);
      setSlashTriggered(false);
      setScreen('title');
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

  const innate = innateSkillOf(primaryWeaponId);
  const innateFaction = FACTIONS[innate.faction];
  const currentRealm = getRealmTier(realmLevel);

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
          src="./title-bg-pixel.png"
          alt=""
          className="title-bg-gif title-bg-pixel title-anim-poster"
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
        {/* Logo is HTML text: the pixel background art carries no lettering */}
        <header className="title-logo" aria-label="무문 (無門 / Sectless) — 문파가 없기에, 강호의 모든 비급을 훔쳐 섞는다">
          <div className="title-logo-row">
            <h1 className="title-logo-main" aria-hidden="true">무문</h1>
            <span className="title-logo-seal" aria-hidden="true">無門</span>
          </div>
          <p className="title-logo-eng" aria-hidden="true">SECTLESS</p>
          <p className="title-logo-sub" aria-hidden="true">문파가 없기에, 강호의 모든 비급을 훔쳐 섞는다</p>
        </header>
        {/* Title screen: start button + 무문록 (codex & realm) */}
        <div
          className={`title-action-panel ${introDone && screen === 'title' ? 'menu-visible' : 'menu-hidden'}`}
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            className="title-enter-btn"
            disabled={!introDone || screen !== 'title'}
            onClick={() => setScreen('select')}
          >
            게임 시작
          </button>
          <button
            type="button"
            className="title-codex-btn"
            disabled={!introDone || screen !== 'title'}
            onClick={() => setCodexOpen(true)}
          >
            무문록 · {currentRealm.name} ({fame} 명성)
          </button>
        </div>
      </div>

      {/* Select screen: dimmed background + bottom sheet with weapon picker & 출진 */}
      <div
        className={`title-select-screen ${screen === 'select' ? 'open' : ''}`}
        aria-hidden={screen !== 'select'}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="title-select-sheet" role="dialog" aria-label="주무기 선택">
          <div className="title-select-header">
            <button type="button" className="title-back-btn" onClick={() => setScreen('title')}>
              ← 돌아가기
            </button>
            <button
              type="button"
              className="title-mute-btn"
              aria-pressed={!muted}
              onClick={toggleMute}
            >
              {muted ? '소리 꺼짐' : '소리 켜짐'}
            </button>
          </div>

          <h2 className="title-select-heading">
            <span className="title-select-hanja">主武器</span>
            주무기 선택
          </h2>

          <div className="title-weapon-picker">
            {Object.values(PRIMARY_WEAPONS).map((w) => (
              <button
                key={w.id}
                type="button"
                className={`title-weapon-chip ${primaryWeaponId === w.id ? 'selected' : ''}`}
                onClick={() => setPrimaryWeapon(w.id)}
              >
                <span className="chip-hanja">{w.school}</span>
                <span className="chip-name">{w.name}</span>
              </button>
            ))}
          </div>
          <p className="title-weapon-desc">
            {PRIMARY_WEAPONS[primaryWeaponId]?.description}
            <span className="title-weapon-kit">
              전용 초식(★1 시작): {innate.name} ({innateFaction.name}) · 나머지 3칸은 4대 진영 비급 자유 조합 &amp; 문파 융합
            </span>
          </p>

          <button
            type="button"
            className="title-start-btn"
            disabled={screen !== 'select'}
            onClick={startGameFromTitle}
          >
            <span className="start-seal-mark">出陣</span>
            <span className="start-main-text">강호 출진</span>
          </button>
        </div>
      </div>
    </div>
  );
};
