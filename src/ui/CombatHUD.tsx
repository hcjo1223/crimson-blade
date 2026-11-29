import React, { useRef, useState } from 'react';
import { MAX_AUX_SLOTS, useGameStore } from '@/store/useGameStore';
import { AUXILIARY_SKILLS, PRIMARY_WEAPONS } from '@/data/martialArts';
import { WAVE_DEFS } from '@/data/waves';

export interface JoystickVectorCallback {
  (nx: number, ny: number, active: boolean): void;
}

interface CombatHUDProps {
  onJoystickChange: JoystickVectorCallback;
}

export const CombatHUD: React.FC<CombatHUDProps> = ({ onJoystickChange }) => {
  const {
    phase,
    currentWave,
    waveTimeRemaining,
    hp,
    maxHp,
    qi,
    maxQi,
    overdriveActive,
    dashCooldownRatio,
    autoAttack,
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
    toggleAutoAttack,
    triggerMobileDash,
    triggerMobileOverdrive,
  } = useGameStore();

  const joyTouchIdRef = useRef<number | null>(null);
  const [joyOrigin, setJoyOrigin] = useState<{ x: number; y: number } | null>(null);
  const [joyKnob, setJoyKnob] = useState<{ dx: number; dy: number }>({ dx: 0, dy: 0 });
  const MAX_JOY_RADIUS = 54;

  if (phase === 'TITLE') return null;

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (joyTouchIdRef.current !== null) return;
    const touch = e.changedTouches[0];
    if (!touch) return;
    joyTouchIdRef.current = touch.identifier;
    setJoyOrigin({ x: touch.clientX, y: touch.clientY });
    setJoyKnob({ dx: 0, dy: 0 });
    onJoystickChange(0, 0, true);
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (joyTouchIdRef.current === null || !joyOrigin) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      const t = e.changedTouches[i];
      if (t.identifier === joyTouchIdRef.current) {
        const rawDx = t.clientX - joyOrigin.x;
        const rawDy = t.clientY - joyOrigin.y;
        const dist = Math.hypot(rawDx, rawDy);
        const clamped = Math.min(MAX_JOY_RADIUS, dist);
        const angle = Math.atan2(rawDy, rawDx);
        const dx = Math.cos(angle) * clamped;
        const dy = Math.sin(angle) * clamped;
        setJoyKnob({ dx, dy });
        onJoystickChange(dx / MAX_JOY_RADIUS, dy / MAX_JOY_RADIUS, true);
        break;
      }
    }
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (joyTouchIdRef.current === null) return;
    for (let i = 0; i < e.changedTouches.length; i++) {
      if (e.changedTouches[i].identifier === joyTouchIdRef.current) {
        joyTouchIdRef.current = null;
        setJoyOrigin(null);
        setJoyKnob({ dx: 0, dy: 0 });
        onJoystickChange(0, 0, false);
        break;
      }
    }
  };

  const waveDef = WAVE_DEFS[Math.min(WAVE_DEFS.length - 1, currentWave - 1)];
  const hpPercent = Math.max(0, Math.min(100, (hp / Math.max(1, maxHp)) * 100));
  const qiPercent = Math.max(0, Math.min(100, (qi / Math.max(1, maxQi)) * 100));
  const showJustDodge = Date.now() - justDodgeBannerTimer < 1100;
  const overdriveReady = qi >= maxQi && !overdriveActive;

  return (
    <div className="combat-hud">
      {/* Left-half touch zone for floating Virtual Joystick */}
      <div
        className="mobile-joystick-zone"
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
      >
        {!joyOrigin && (
          <div className="joystick-hint-ring">
            <div className="joystick-hint-knob" />
            <span className="joystick-hint-text">이동 (드래그)</span>
          </div>
        )}

        {joyOrigin && (
          <div
            className="joystick-base-ring"
            style={{
              left: `${joyOrigin.x}px`,
              top: `${joyOrigin.y}px`,
            }}
          >
            <div
              className="joystick-thumb-knob"
              style={{
                transform: `translate(${joyKnob.dx}px, ${joyKnob.dy}px)`,
              }}
            />
          </div>
        )}
      </div>

      {/* Top Mobile Compact Bar with Circular Nameless Swordsman Portrait */}
      <div className="hud-top-wrapper">
        <div className="hud-top-bar">
          {/* Left: Portrait + Vitals Box */}
          <div className="hud-hero-left">
            <div className="hero-portrait-medallion" title="무명 협객 (Nameless Swordsman)">
              <img
                src="./hero-portrait.webp"
                className="portrait-img"
                alt=""
                draggable={false}
              />
            </div>

            <div className="hud-vitals">
              <div className="vital-row">
                <div className="vital-label">
                  <span>혈기(體力)</span>
                  <span>
                    {hp}/{maxHp}
                  </span>
                </div>
                <div className="bar-track">
                  <div className="bar-fill-hp" style={{ width: `${hpPercent}%` }} />
                </div>
              </div>

              <div className="vital-row">
                <div className="vital-label">
                  <span>
                    진기 {overdriveActive ? '· 개방 중!' : overdriveReady ? '· 개방 가능!' : ''}
                  </span>
                  <span>
                    {qi}/{maxQi}
                  </span>
                </div>
                <div className="bar-track">
                  <div
                    className="bar-fill-qi"
                    style={{
                      width: `${overdriveActive ? 100 : qiPercent}%`,
                      background:
                        overdriveActive || overdriveReady
                          ? 'linear-gradient(90deg, #d97724, #ffca3a)'
                          : undefined,
                    }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Right: Wave Box + Resources */}
          <div className="hud-resources">
            <div className="hud-wave-banner">
              <div className="wave-title">{waveDef.title}</div>
              <div className="wave-timer">{waveTimeRemaining.toFixed(1)}초</div>
            </div>

            <div className="resource-box">
              <span className="coin-text">엽전 {coins}냥</span>
              <span>참살 {kills}</span>
            </div>
          </div>
        </div>

        {/* Second row: equipped martial arts (left) + weapon / auto-attack switch (right) */}
        <div className="hud-sub-row">
          {/* Equipped 3-Slot Auxiliary Martial Arts Pill Strip */}
          <div className="mobile-skill-strip">
            {Array.from({ length: MAX_AUX_SLOTS }).map((_, slotIdx) => {
              const eq = equippedSkills[slotIdx];
              const def = eq ? AUXILIARY_SKILLS.find((s) => s.id === eq.skillId) : null;
              if (!eq || !def) {
                return (
                  <div key={`empty-${slotIdx}`} className="skill-pill empty">
                    <span>비급 {slotIdx + 1}</span>
                  </div>
                );
              }
              return (
                <div key={eq.skillId} className="skill-pill">
                  <span className="skill-pill-stars">{'★'.repeat(eq.star)}</span>
                  <span className="skill-pill-name">{def.name}</span>
                </div>
              );
            })}
          </div>

          {/* Primary weapon & auto-attack toggle */}
          <div className="weapon-switcher">
            {Object.values(PRIMARY_WEAPONS).map((w) => (
              <button
                key={w.id}
                type="button"
                className={`weapon-btn ${primaryWeaponId === w.id ? 'active' : ''}`}
                onClick={() => setPrimaryWeapon(w.id)}
              >
                {w.name}
              </button>
            ))}
            <button
              type="button"
              className={`weapon-btn ${autoAttack ? 'active' : ''}`}
              onClick={toggleAutoAttack}
            >
              {autoAttack ? '자동베기 ON' : '수동베기'}
            </button>
          </div>
        </div>

        {/* Boss HP Bar */}
        {bossName && (
          <div className="boss-bar-container">
            <div className="boss-bar-header">
              <span>【 강적 】 {bossName}</span>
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

      {/* Right-Thumb Mobile Action Seal Buttons (경공 흘리기 & 심법 개방) */}
      <div className="mobile-action-cluster">
        <button
          type="button"
          className={`mobile-seal-btn overdrive-btn ${
            overdriveReady ? 'ready-pulse' : ''
          } ${overdriveActive ? 'active-glow' : ''}`}
          disabled={!overdriveReady && !overdriveActive}
          onTouchStart={(e) => {
            e.preventDefault();
            e.stopPropagation();
            triggerMobileOverdrive();
          }}
          onClick={() => triggerMobileOverdrive()}
        >
          <span className="seal-hanja">心法</span>
          <span className="seal-kor">{overdriveActive ? '개방중' : '심법개방'}</span>
          <span className="seal-sub">{qi}%</span>
        </button>

        <button
          type="button"
          className={`mobile-seal-btn dash-btn ${dashCooldownRatio > 0 ? 'on-cooldown' : ''}`}
          onTouchStart={(e) => {
            e.preventDefault();
            e.stopPropagation();
            triggerMobileDash();
          }}
          onClick={() => triggerMobileDash()}
        >
          <span className="seal-hanja">輕功</span>
          <span className="seal-kor">경공·흘리기</span>
          <span className="seal-sub">0.15초 반격</span>
        </button>
      </div>
    </div>
  );
};
