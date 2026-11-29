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
              <svg viewBox="0 0 100 100" className="portrait-svg" aria-hidden="true">
                <circle cx="50" cy="50" r="46" fill="#ebe2d4" stroke="#1a1817" strokeWidth="3.5" />
                <circle cx="50" cy="50" r="42" fill="none" stroke="#8a8075" strokeWidth="1" />
                {/* Flowing red headband/ribbon tail behind neck */}
                <path
                  d="M28,68 Q12,64 6,72 Q16,78 30,74 Z"
                  fill="#b81d13"
                  stroke="#1a1817"
                  strokeWidth="1.5"
                />
                {/* Long dark wind-blown hair */}
                <path
                  d="M24,42 Q12,58 16,80 L34,84 L68,84 L82,76 Q84,56 76,42 Z"
                  fill="#181615"
                />
                {/* Cross-collar black martial robe shoulders */}
                <path
                  d="M20,92 L32,72 L68,72 L80,92 Z"
                  fill="#24211f"
                  stroke="#12100f"
                  strokeWidth="2"
                />
                <path d="M40,72 L50,88 L60,72" fill="none" stroke="#e8dfd1" strokeWidth="2.5" />
                {/* Sharp face & chin */}
                <path
                  d="M35,44 L37,63 L50,74 L63,63 L65,44 Z"
                  fill="#e4cab0"
                  stroke="#1a1817"
                  strokeWidth="1.8"
                />
                {/* Intense brows & eyes */}
                <line x1="38" y1="49" x2="47" y2="52" stroke="#12100f" strokeWidth="2.4" />
                <line x1="62" y1="49" x2="53" y2="52" stroke="#12100f" strokeWidth="2.4" />
                <circle cx="43" cy="54" r="1.8" fill="#12100f" />
                <circle cx="57" cy="54" r="1.8" fill="#12100f" />
                <line x1="46" y1="66" x2="54" y2="66" stroke="#1a1817" strokeWidth="1.6" />
                {/* Conical Bamboo Hat (삿갓) */}
                <path
                  d="M50,14 L92,40 Q50,48 8,40 Z"
                  fill="#221f1d"
                  stroke="#0e0d0c"
                  strokeWidth="2.5"
                />
                {/* Woven bamboo ribs on hat */}
                <line x1="50" y1="15" x2="24" y2="41" stroke="#6e675f" strokeWidth="1.2" />
                <line x1="50" y1="15" x2="38" y2="43" stroke="#6e675f" strokeWidth="1.2" />
                <line x1="50" y1="15" x2="50" y2="44" stroke="#6e675f" strokeWidth="1.2" />
                <line x1="50" y1="15" x2="62" y2="43" stroke="#6e675f" strokeWidth="1.2" />
                <line x1="50" y1="15" x2="76" y2="41" stroke="#6e675f" strokeWidth="1.2" />
              </svg>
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

          {/* Right: Wave Box + Resources + Weapon Switcher */}
          <div className="hud-resources">
            <div className="hud-wave-banner">
              <div className="wave-title">{waveDef.title}</div>
              <div className="wave-timer">{waveTimeRemaining.toFixed(1)}초</div>
            </div>

            <div className="resource-box">
              <span className="coin-text">엽전 {coins}냥</span>
              <span>참살 {kills}</span>
            </div>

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
        </div>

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
          <span className="seal-hanja">심법/</span>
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
