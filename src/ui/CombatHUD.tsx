import React, { useEffect, useRef, useState } from 'react';
import { MAX_AUX_SLOTS, useGameStore } from '@/store/useGameStore';
import { AUXILIARY_SKILLS, FACTIONS, getActiveFusions } from '@/data/martialArts';
import { getActiveFactionBonds } from '@/data/factions';
import { WAVE_DEFS } from '@/data/waves';

export interface JoystickVectorCallback {
  (nx: number, ny: number): void;
}

interface CombatHUDProps {
  onJoystickChange: JoystickVectorCallback;
}

export const CombatHUD: React.FC<CombatHUDProps> = ({ onJoystickChange }) => {
  const {
    phase,
    paused,
    currentWave,
    waveTimeRemaining,
    enemiesRemaining,
    hp,
    maxHp,
    qi,
    maxQi,
    overdriveActive,
    mindEyeActive,
    parryHintActive,
    dashCooldownRatio,
    auxCd0,
    auxCd1,
    auxCd2,
    auxCd3,
    coins,
    kills,
    primaryWeaponId,
    equippedSkills,
    reputation,
    bossName,
    bossHp,
    bossMaxHp,
    bossPhase2Accent,
    impactFlash,
    justDodgeBannerTimer,
    justDodgeBannerText,
    synergyBannerText,
    pauseGame,
    triggerMobileDash,
    triggerMobileOverdrive,
  } = useGameStore();

  const joyTouchIdRef = useRef<number | null>(null);
  const [joyOrigin, setJoyOrigin] = useState<{ x: number; y: number } | null>(null);
  const [joyKnob, setJoyKnob] = useState<{ dx: number; dy: number }>({ dx: 0, dy: 0 });
  const MAX_JOY_RADIUS = 54;

  // Drop an in-progress joystick drag when the game pauses, so movement doesn't resume on its own
  useEffect(() => {
    if (!paused || joyTouchIdRef.current === null) return;
    joyTouchIdRef.current = null;
    setJoyOrigin(null);
    setJoyKnob({ dx: 0, dy: 0 });
    onJoystickChange(0, 0);
  }, [paused, onJoystickChange]);

  if (phase === 'TITLE') return null;

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (joyTouchIdRef.current !== null) return;
    const touch = e.changedTouches[0];
    if (!touch) return;
    joyTouchIdRef.current = touch.identifier;
    setJoyOrigin({ x: touch.clientX, y: touch.clientY });
    setJoyKnob({ dx: 0, dy: 0 });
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
        onJoystickChange(dx / MAX_JOY_RADIUS, dy / MAX_JOY_RADIUS);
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
        onJoystickChange(0, 0);
        break;
      }
    }
  };

  const waveDef = WAVE_DEFS[Math.max(0, Math.min(WAVE_DEFS.length - 1, currentWave - 1))];
  const hpPercent = Math.max(0, Math.min(100, (hp / Math.max(1, maxHp)) * 100));
  const qiPercent = Math.max(0, Math.min(100, (qi / Math.max(1, maxQi)) * 100));
  const showJustDodge = Date.now() - justDodgeBannerTimer < 1100;
  const overdriveReady = qi >= maxQi && !overdriveActive;
  const overdriveStyle = primaryWeaponId === 'fist' ? 'fist' : primaryWeaponId === 'spear' ? 'spear' : 'saber';
  const activeFusions = getActiveFusions(equippedSkills);
  const activeBonds = getActiveFactionBonds(reputation);
  const auxCds = [auxCd0, auxCd1, auxCd2, auxCd3];

  return (
    <div className="combat-hud">
      {/* Moment-of-Impact Sumi-e Contrast Flash & Giant Brush Seal Slam (패링/심법개방) */}
      {impactFlash && phase === 'COMBAT' && (
        <div
          key={impactFlash.id}
          className={`impact-flash-overlay kind-${impactFlash.kind}`}
          aria-hidden="true"
        >
          <div className={`impact-seal-slam kind-${impactFlash.kind} style-${impactFlash.style}`}>
            {impactFlash.seal}
          </div>
        </div>
      )}
      {/* Weapon-Specific Overdrive (심법개방) Screen-Edge Vignette */}
      {overdriveActive && phase === 'COMBAT' && (
        <div className={`overdrive-vignette weapon-${overdriveStyle}`} aria-hidden="true" />
      )}
      {/* Mind Eye (심안) Active Screen-Edge Crimson/Gold Vignette */}
      {mindEyeActive && phase === 'COMBAT' && (
        <div className="mind-eye-vignette" aria-hidden="true" />
      )}
      {/* Boss Phase 2 Awakening Screen-Edge Ink Wave */}
      {bossPhase2Accent && phase === 'COMBAT' && (
        <div
          className="boss-phase2-vignette"
          style={{ '--phase2-color': bossPhase2Accent } as React.CSSProperties}
          aria-hidden="true"
        />
      )}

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

      {/* Top Mobile Compact Bar with Circular Portrait */}
      <div className="hud-top-wrapper">
        <div className="hud-top-bar">
          {/* Left: Portrait + Vitals Box */}
          <div className="hud-hero-left">
            <div className={`hero-portrait-medallion ${mindEyeActive ? 'mind-eye-glow' : ''}`} title="무문 협객 (Sectless)">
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
                  <span>
                    혈기<span className="vital-hanja">(體力)</span>
                  </span>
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

          {/* Right: Pause + Clean Wave Box + Resources */}
          <div className="hud-resources">
            <div className="hud-wave-row">
              <button
                type="button"
                className="hud-pause-btn"
                aria-label="일시정지"
                onClick={() => pauseGame()}
              >
                <span aria-hidden="true" />
              </button>
              <div className="hud-wave-banner" title={waveDef.title}>
                <div className="wave-title">
                  {waveDef.wave === 12 ? '종장 · 결전' : `제${waveDef.wave}장`}
                </div>
                {waveTimeRemaining > 0 ? (
                  <div className="wave-timer">{waveTimeRemaining.toFixed(1)}초</div>
                ) : enemiesRemaining > 0 ? (
                  <div className="wave-timer mopup">잔당 {enemiesRemaining}명</div>
                ) : (
                  <div className="wave-timer mopup">장 돌파!</div>
                )}
              </div>
            </div>

            <div className="resource-box">
              <span className="coin-text">{coins}냥</span>
              <span>참살 {kills}</span>
            </div>
          </div>
        </div>

        {/* Second row: 4-slot auxiliary martial arts with live cooldown gauges + active 문파 융합 */}
        <div className="hud-sub-row">
          <div className="mobile-skill-strip slots-4">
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
              const faction = FACTIONS[def.faction];
              const cdRatio = auxCds[slotIdx] ?? 0;
              const isCooling = cdRatio > 0.02;
              return (
                <div
                  key={eq.skillId}
                  className={`skill-pill ${isCooling ? 'cooling' : 'ready'}`}
                  style={{ borderLeft: `3px solid ${faction.color}` }}
                  title={`${def.name} ★${eq.star}`}
                >
                  {/* Live cooldown veil sweeping from left to right */}
                  {isCooling && (
                    <span
                      className="skill-pill-cd-mask"
                      style={{ width: `${Math.round(cdRatio * 100)}%` }}
                      aria-hidden="true"
                    />
                  )}
                  <span className="skill-pill-stars">{'★'.repeat(eq.star)}</span>
                  <span className="skill-pill-name">{def.shortName}</span>
                </div>
              );
            })}
          </div>
          {(activeFusions.length > 0 || activeBonds.length > 0) && (
            <div className="hud-fusion-strip">
              {activeBonds.map((b) => {
                const f = FACTIONS[b.def.faction];
                return (
                  <span
                    key={b.def.faction}
                    className="hud-fusion-pill bond-pill"
                    style={{ borderColor: f.color, color: f.color, background: f.bg }}
                    title={`${b.def.name} (${b.tier === 2 ? b.def.tier2Desc : b.def.tier1Desc})`}
                  >
                    印 {b.def.shortLabel} {b.tier === 2 ? 'II' : 'I'}
                  </span>
                );
              })}
              {activeFusions.map((f) => (
                <span
                  key={f.id}
                  className="hud-fusion-pill"
                  style={{ borderColor: f.color, color: f.color }}
                >
                  ⚡ {f.name}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Mind Eye Active Indicator Pill */}
        {mindEyeActive && phase === 'COMBAT' && (
          <div className="mind-eye-ready-pill" role="status">
            ⚡ 심안 개방 · 다음 일격 파갑 일섬!
          </div>
        )}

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
        {showJustDodge && (
          <div className="just-dodge-stamp">{justDodgeBannerText}</div>
        )}
        {synergyBannerText && <div className="synergy-stamp">{synergyBannerText}</div>}
      </div>

      {/* Right-Thumb Mobile Action Seal Buttons (경공·패링 & 심법 개방) */}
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
          <span className="seal-key" aria-hidden="true">
            Space
          </span>
          <span className="seal-hanja">
            {overdriveActive
              ? overdriveStyle === 'fist'
                ? '金剛'
                : overdriveStyle === 'spear'
                  ? '雷槍'
                  : '劍域'
              : '心法'}
          </span>
          <span className="seal-kor">
            {overdriveActive
              ? overdriveStyle === 'fist'
                ? '금강불괴'
                : overdriveStyle === 'spear'
                  ? '뇌창폭풍'
                  : '패왕검역'
              : '심법개방'}
          </span>
          <span className="seal-sub">{qi}%</span>
        </button>

        <button
          type="button"
          className={`mobile-seal-btn dash-btn ${dashCooldownRatio > 0 ? 'on-cooldown' : ''} ${
            mindEyeActive ? 'mind-eye-btn' : ''
          } ${parryHintActive && dashCooldownRatio === 0 ? 'parry-hint-pulse' : ''}`}
          style={{ '--cd': dashCooldownRatio } as React.CSSProperties}
          onTouchStart={(e) => {
            e.preventDefault();
            e.stopPropagation();
            triggerMobileDash();
          }}
          onClick={() => triggerMobileDash()}
        >
          {/* Remaining cooldown as a dark wedge that shrinks clockwise */}
          <span className="seal-cooldown" aria-hidden="true" />
          <span className="seal-key" aria-hidden="true">
            Shift
          </span>
          <span className="seal-hanja">{parryHintActive && dashCooldownRatio === 0 ? '破招' : '輕功'}</span>
          <span className="seal-kor">
            {parryHintActive && dashCooldownRatio === 0
              ? '지금 패링!'
              : mindEyeActive
                ? '심안!'
                : '경공·패링'}
          </span>
          <span className="seal-sub">{mindEyeActive ? '파갑 연계' : '0.22초 반사'}</span>
        </button>
      </div>
    </div>
  );
};
