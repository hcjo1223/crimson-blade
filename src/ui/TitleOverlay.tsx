import React, { useEffect, useState } from 'react';
import { innateSkillOf, useGameStore } from '@/store/useGameStore';
import { useMetaStore } from '@/store/useMetaStore';
import { FACTIONS, PRIMARY_WEAPONS } from '@/data/martialArts';
import { getRealmTier } from '@/data/meta';
import { SoundSynth } from '@/effects/SoundSynth';

/**
 * Main Title Screen (`무문 / 無門 · Sectless`)
 * Decluttered Mobile-First layout:
 * - Top-right utility bar: [무문록 · 경지] + [음향] so the hero silhouette below stays unobstructed.
 * - Compact horizontal calligraphy lockup (`무문 無門`) framing the diagonal crimson slash.
 * - Single bottom CTA (`강호 출진`) revealing the weapon-select sheet.
 */
export const TitleOverlay: React.FC = () => {
  const { phase, primaryWeaponId, muted, setPrimaryWeapon, startGameFromTitle, toggleMute } = useGameStore();
  const { realmLevel, fame, activeCurses, setCodexOpen } = useMetaStore();
  const [introDone, setIntroDone] = useState(false);
  const [slashTriggered, setSlashTriggered] = useState(false);
  const [screen, setScreen] = useState<'title' | 'select'>('title');

  useEffect(() => {
    if (phase !== 'TITLE') {
      setIntroDone(false);
      setSlashTriggered(false);
      setScreen('title');
      return;
    }

    const slashTimer = window.setTimeout(() => {
      setSlashTriggered(true);
      SoundSynth.playSlash();
    }, 1200);

    const menuTimer = window.setTimeout(() => {
      setIntroDone(true);
    }, 2000);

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

      {/* Top Utility Bar (무문록 + 음향 토글) — keeps bottom hero silhouette clean */}
      <div
        className={`title-top-bar ${introDone && screen === 'title' ? 'menu-visible' : 'menu-hidden'}`}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          className="title-util-chip"
          disabled={!introDone || screen !== 'title'}
          onClick={() => setCodexOpen(true)}
        >
          <span className="util-seal">錄</span>
          <span>무문록 · {currentRealm.name}</span>
          {fame > 0 && <span className="util-fame">{fame}</span>}
        </button>
        <button
          type="button"
          className="title-util-chip icon-only"
          aria-pressed={!muted}
          aria-label={muted ? '효과음 켜기' : '효과음 끄기'}
          disabled={!introDone || screen !== 'title'}
          onClick={toggleMute}
        >
          {muted ? '음소거' : '음향 ON'}
        </button>
      </div>

      {/* Clean Logo + Single Bottom CTA */}
      <div className="title-content-wrapper title-clean-layout">
        <header className="title-logo title-logo-clean" aria-label="무문 (無門 / Sectless) — 문파가 없기에, 강호의 모든 비급을 훔쳐 섞는다">
          <div className="title-logo-row horizontal">
            <h1 className="title-logo-main horizontal" aria-hidden="true">무문</h1>
            <span className="title-logo-seal" aria-hidden="true">無門</span>
          </div>
          <p className="title-logo-eng" aria-hidden="true">SECTLESS</p>
          <p className="title-logo-sub" aria-hidden="true">문파가 없기에, 강호의 모든 비급을 훔쳐 섞는다</p>
        </header>

        <div
          className={`title-action-panel title-single-cta ${introDone && screen === 'title' ? 'menu-visible' : 'menu-hidden'}`}
          onClick={(e) => e.stopPropagation()}
        >
          {activeCurses.length > 0 && (
            <div className="title-curse-badge">혈교의 저주 {activeCurses.length}단계 적용 중</div>
          )}
          <button
            type="button"
            className="title-enter-btn"
            disabled={!introDone || screen !== 'title'}
            onClick={() => setScreen('select')}
          >
            강호 출진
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
              className="title-back-btn"
              onClick={() => setCodexOpen(true)}
            >
              무문록 · {currentRealm.name}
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
            <span className="title-weapon-passive">
              고유 개성 「{PRIMARY_WEAPONS[primaryWeaponId]?.passiveName}」:{" "}
              {PRIMARY_WEAPONS[primaryWeaponId]?.passiveDesc}
            </span>
            <span className="title-weapon-kit">
              전용 초식(★1): <strong>{innate.name}</strong> ({innateFaction.name}) · 남은 3칸은 4대 진영 자유 조합
            </span>
          </p>

          <button
            type="button"
            className="title-start-btn"
            disabled={screen !== 'select'}
            onClick={startGameFromTitle}
          >
            <span className="start-seal-mark">出陣</span>
            <span className="start-main-text">잔월객잔으로 입장</span>
          </button>
        </div>
      </div>
    </div>
  );
};
