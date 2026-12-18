import React, { useCallback, useEffect, useRef } from 'react';
import { Application, Container, Graphics, Texture, TilingSprite } from 'pixi.js';
import { GameLoop } from '@/core/GameLoop';
import { SpatialHashGrid } from '@/core/SpatialHashGrid';
import { TextureFactory } from '@/core/TextureFactory';
import { PlayerController } from '@/systems/PlayerController';
import { EnemyAI, EnemyInstance } from '@/systems/EnemyAI';
import {
  HitVisualEvent,
  EffectVisualEvent,
  SkillCastVisualEvent,
  SlashVisualEvent,
  WeaponSystem,
} from '@/systems/WeaponSystem';
import { WaveSpawner } from '@/systems/WaveSpawner';
import { ArenaGimmickSystem, GimmickTriggerCallbacks } from '@/systems/ArenaGimmickSystem';
import { SynergyBurstEvent } from '@/systems/SynergyResolver';
import { InkParticlePool } from '@/effects/InkParticlePool';
import { SwordTrail } from '@/effects/SwordTrail';
import { MartialArtFX } from '@/effects/MartialArtFX';
import { ArenaGimmickFX } from '@/effects/ArenaGimmickFX';
import { OVERDRIVE_THEMES, OverdriveFX, resolveOverdriveStyle } from '@/effects/OverdriveFX';
import { SwordsmanAnimator } from '@/effects/SwordsmanAnimator';
import {
  AUXILIARY_SKILLS,
  COMBAT_RULES,
  PLAYER_FEEL_RULES,
  HAPTIC_PATTERNS,
  DEFAULT_PRIMARY_WEAPON,
  PARRY_TIMING_RULES,
  PRIMARY_WEAPONS,
} from '@/data/martialArts';
import type { ElementType, MartialFxKind } from '@/data/martialArts';
import { BOSS_CUTIN_META } from '@/data/enemies';
import { getFactionBondTier, getWaveHanjiTheme, HanjiThemeId } from '@/data/factions';
import { WAVE_CLEAR_COINS } from '@/data/waves';
import { getWaveMutator } from '@/data/waveMutators';
import { BossAnimator } from '@/effects/BossAnimator';
import { EnemyAnimator } from '@/effects/EnemyAnimator';
import { EliteAffixFX } from '@/effects/EliteAffixFX';
import { SoundSynth } from '@/effects/SoundSynth';
import { Haptics } from '@/effects/Haptics';
import { RUN_START_WAVE, resolveFinalBossForRun, useGameStore } from '@/store/useGameStore';
import { IS_TEST_RUN, TEST_PARAMS } from '@/core/TestParams';
import { FpsMeter } from '@/ui/FpsMeter';
import { CombatHUD } from '@/ui/CombatHUD';
import { TavernOverlay } from '@/ui/TavernOverlay';
import { PauseOverlay } from '@/ui/PauseOverlay';
import { TitleOverlay } from '@/ui/TitleOverlay';
import { CodexOverlay } from '@/ui/CodexOverlay';
import { BossCutinOverlay } from '@/ui/BossCutinOverlay';

const ARENA_WIDTH = 2200;
const ARENA_HEIGHT = 2200;
/**
 * Phone camera: screens narrower than `maxDim` see `fitWidth` world px across (375px phone ≈ 0.51×),
 * never below `minScale`, so the hero stays small enough to read the crowd and the weapon's reach.
 */
const MOBILE_VIEW = { maxDim: 620, fitWidth: 740, minScale: 0.5 };

export const App: React.FC = () => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<PlayerController>(new PlayerController());

  const handleJoystickChange = useCallback((nx: number, ny: number) => {
    playerRef.current.setJoystickVector(nx, ny);
  }, []);

  useEffect(() => {
    const mountEl = containerRef.current;
    if (!mountEl) return;

    let destroyed = false;
    let app: Application | null = null;
    let gameLoop: GameLoop | null = null;

    const player = playerRef.current;
    const enemyAI = new EnemyAI(256);
    const grid = new SpatialHashGrid(ARENA_WIDTH, ARENA_HEIGHT, 120, 64, 256);
    const weaponSystem = new WeaponSystem();
    const waveSpawner = new WaveSpawner();
    const arenaGimmicks = new ArenaGimmickSystem();
    // 실기기 점검용 프레임 측정기 (`?fps=1`일 때만)
    const fpsMeter = TEST_PARAMS.showFps ? new FpsMeter(() => enemyAI.activeCount) : null;
    fpsMeter?.start();
    // Dev builds only (stripped from production): lets automated balance runs read the fight and keep the hero
    // alive, e.g. from Playwright — window.__game.player.hp = 9999
    if (import.meta.env.DEV) {
      (window as unknown as { __game: unknown }).__game = {
        player,
        enemyAI,
        weaponSystem,
        waveSpawner,
        arenaGimmicks,
      };
    }

    let lastLoadedWave = 0;

    /** Chapter-clear coins for the loaded chapter (장 변이 갈림길 routes multiply WAVE_CLEAR_COINS). */

    let waveClearCoins = WAVE_CLEAR_COINS;
    let hudSyncCounter = 0;
    let lastSyncedParryHint = false;
    let synergyBannerTimeout: number | null = null;
    /**
     * Banner priority (one banner slot is shared): a banner never replaces a higher-priority one that is
     * still showing, so a routine 파갑 일섬 / 오행상생 call-out can't wipe an ambush or phase-2 warning.
     * 3 = 경고 (난입·혼전·보스 강림·2페이즈), 2 = 전장 사건 (기믹), 1 = 전투 연출 (파갑·상생·심법 개방).
     */
    let bannerPriority = 0;
    /** 파갑 일섬 banner is a tutorial cue: shown once per run. */
    let armorBreakBannerShown = false;
    const showBanner = (text: string, priority: number, durationMs: number, playSound: boolean) => {
      if (priority < bannerPriority) return;
      if (playSound) SoundSynth.playSynergy();
      bannerPriority = priority;
      useGameStore.getState().triggerSynergyBanner(text);
      if (synergyBannerTimeout !== null) window.clearTimeout(synergyBannerTimeout);
      synergyBannerTimeout = window.setTimeout(() => {
        bannerPriority = 0;
        synergyBannerTimeout = null;
        useGameStore.getState().triggerSynergyBanner('');
      }, durationMs);
    };
    /** Warnings from the wave spawner (ambush / 혼전의 밤) and boss arrivals. Hoisted: no per-frame closure. */
    const showWaveEventBanner = (text: string) => showBanner(text, 3, 2600, true);
    let bossPhase2Timeout: number | null = null;
    let impactFlashTimeout: number | null = null;
    const effectiveStats = { ...useGameStore.getState().stats };
    let cameraShakeTime = 0;
    let cameraShakeTotal = 0;
    let cameraShakeIntensity = 0;

    /**
     * Shakes decay linearly to zero over their duration. A new shake keeps whichever is stronger *right now*
     * (the old shake's decayed amplitude or the new one), so a big hit never leaves every later shake stuck at its size.
     */
    const triggerCameraShake = (duration: number, intensity: number) => {
      const currentAmp = cameraShakeTime > 0 && cameraShakeTotal > 0
        ? cameraShakeIntensity * (cameraShakeTime / cameraShakeTotal)
        : 0;
      cameraShakeIntensity = Math.max(currentAmp, intensity);
      cameraShakeTime = Math.max(cameraShakeTime, duration);
      cameraShakeTotal = cameraShakeTime;
    };

    const initPixi = async () => {
      const pixiApp = new Application();
      await pixiApp.init({
        resizeTo: mountEl,
        backgroundColor: 0xe8dfd1,
        antialias: true,
        autoDensity: true,
        resolution: Math.min(2, window.devicePixelRatio || 1),
      });

      if (destroyed) {
        pixiApp.destroy(true);
        return;
      }

      app = pixiApp;
      mountEl.appendChild(pixiApp.canvas);

      // World hierarchy
      const worldContainer = new Container();
      const decalLayer = new Container();
      const afterimageLayer = new Container();
      const skillGroundLayer = new Container();
      const entityLayer = new Container();
      const slashLayer = new Container();
      const skillFxLayer = new Container();
      const particleLayer = new Container();

      // Rice-paper background (3 faction themes cached once) + arena border
      const hanjiTextures: Record<HanjiThemeId, Texture> = {
        blood: Texture.from(TextureFactory.getHanjiThemeCanvas('blood')),
        orthodox: Texture.from(TextureFactory.getHanjiThemeCanvas('orthodox')),
        imperial: Texture.from(TextureFactory.getHanjiThemeCanvas('imperial')),
      };
      const bgTiling = new TilingSprite({
        texture: hanjiTextures.blood,
        width: ARENA_WIDTH,
        height: ARENA_HEIGHT,
      });

      const borderGfx = new Graphics();
      let appliedThemeId: HanjiThemeId | null = null;
      const applyArenaTheme = (waveNum: number) => {
        const theme = getWaveHanjiTheme(waveNum);
        if (appliedThemeId === theme.id) return;
        appliedThemeId = theme.id;
        bgTiling.texture = hanjiTextures[theme.id];
        borderGfx.clear();
        borderGfx.rect(40, 40, ARENA_WIDTH - 80, ARENA_HEIGHT - 80);
        borderGfx.stroke({ width: 6, color: theme.outerBorderColor, alpha: 0.78 });
        borderGfx.rect(52, 52, ARENA_WIDTH - 104, ARENA_HEIGHT - 104);
        borderGfx.stroke({ width: 2.5, color: theme.innerBorderColor, alpha: 0.62 });
        if (theme.hasFormationGrid) {
          // Subtle grand arena formation rings at center (금빛 진법 / 황실 결계)
          const cx = ARENA_WIDTH * 0.5;
          const cy = ARENA_HEIGHT * 0.5;
          borderGfx.circle(cx, cy, 420);
          borderGfx.stroke({ width: 2, color: theme.innerBorderColor, alpha: 0.22 });
          borderGfx.circle(cx, cy, 760);
          borderGfx.stroke({ width: 1.5, color: theme.innerBorderColor, alpha: 0.16 });
        }
      };
      applyArenaTheme(1);

      worldContainer.addChild(bgTiling);
      worldContainer.addChild(borderGfx);
      worldContainer.addChild(decalLayer);
      worldContainer.addChild(afterimageLayer);
      worldContainer.addChild(skillGroundLayer);
      worldContainer.addChild(entityLayer);
      worldContainer.addChild(slashLayer);
      worldContainer.addChild(skillFxLayer);
      worldContainer.addChild(particleLayer);
      pixiApp.stage.addChild(worldContainer);

      const dynamicGfx = new Graphics();
      dynamicGfx.zIndex = -100000;
      entityLayer.sortableChildren = true;
      entityLayer.addChild(dynamicGfx);

      // Above-sprite overlay graphics (golden parry stars, melee strike sweeps)
      const overlayGfx = new Graphics();
      slashLayer.addChild(overlayGfx);

      // Multi-State 2.5D Nameless Swordsman Character Animator (걷기 · 회피 · 3단 공격 · 무공)
      const swordsmanAnimator = new SwordsmanAnimator(entityLayer, afterimageLayer);

      // Procedural concept-art bosses (흑혈도 좌호법 · 천마혈존), depth-sorted against the hero by y
      const bossAnimator = new BossAnimator(entityLayer);
      const enemyAnimator = new EnemyAnimator(entityLayer, enemyAI.maxEnemies);
      // 정예 사도: affix seals over the head (above the sprites) and dashed rings under the feet
      const eliteFx = new EliteAffixFX(skillGroundLayer, slashLayer);

      const inkPool = new InkParticlePool(decalLayer, particleLayer, 260, 200);
      const swordTrail = new SwordTrail(slashLayer, 32);
      // 무공 이펙트: per-skill projectiles, AoE blooms, synergy explosions, elemental hit sparks
      // reused buffers for martialFx.prepare() at chapter load
      const prepKinds: MartialFxKind[] = [];
      const prepElements: ElementType[] = [];
      const martialFx = new MartialArtFX(
        skillGroundLayer,
        skillFxLayer,
        weaponSystem.maxProjectiles
      );
      const arenaGimmickFx = new ArenaGimmickFX(skillGroundLayer, entityLayer, slashLayer);
      const overdriveFx = new OverdriveFX(slashLayer);
      const showImpactFlash = (
        kind: 'parry' | 'overdrive',
        style: 'saber' | 'fist' | 'spear',
        seal: string
      ) => {
        useGameStore.getState().triggerImpactFlash(kind, style, seal);
        if (impactFlashTimeout !== null) window.clearTimeout(impactFlashTimeout);
        impactFlashTimeout = window.setTimeout(() => {
          useGameStore.getState().clearImpactFlash();
        }, kind === 'overdrive' ? 540 : 380);
      };

      // Start Wave 1
      const initialStore = useGameStore.getState();
      player.reset(ARENA_WIDTH * 0.5, ARENA_HEIGHT * 0.5, initialStore.maxHp, initialStore.hp);
      waveSpawner.startWave(1, enemyAI, player, ARENA_WIDTH, ARENA_HEIGHT);
      lastLoadedWave = 1;

      let cameraOffsetX = 0;
      let cameraOffsetY = 0;
      let worldScale = 1.0;
      /** Zero-GC internal cooldown (s) between vampirism on-kill heals. */
      let vampCooldown = 0;

      // ── Per-frame state the hoisted callbacks read (Zero-GC: no closures are created inside onUpdate) ──
      let store = useGameStore.getState();
      let weaponDef = PRIMARY_WEAPONS[store.primaryWeaponId] || PRIMARY_WEAPONS[DEFAULT_PRIMARY_WEAPON];
      let coinsEarned = 0;
      let killsEarned = 0;

      const handleDashStarted = () => {
        SoundSynth.playDash();
        swordsmanAnimator.triggerDash(player.facingAngle);
        inkPool.spawnBurst(
          player.x,
          player.y,
          0x1a1817,
          10,
          player.facingAngle + Math.PI,
          0.9,
          70,
          210,
          false
        );
      };

      const handleOverdriveStarted = () => {
        const style = resolveOverdriveStyle(store.primaryWeaponId);
        const theme = OVERDRIVE_THEMES[style];
        SoundSynth.playOverdrive(store.primaryWeaponId);
        swordsmanAnimator.triggerSkillCast();
        gameLoop?.triggerHitStop(0.085);
        triggerCameraShake(0.3, 9);
        showImpactFlash('overdrive', style, theme.sealHanja);
        martialFx.spawnAwaken(store.primaryWeaponId, player.x, player.y);
        inkPool.spawnBurst(player.x, player.y, theme.primaryColor, 28, 0, Math.PI * 2, 130, 400, false);
        inkPool.spawnBurst(player.x, player.y, theme.accentColor, 16, 0, Math.PI * 2, 110, 340, false);
        showBanner(theme.banner, 1, 2600, true);
      };

      const handleEnemyKilled = (enemy: EnemyInstance) => {
        coinsEarned += enemy.def.coinDrop + enemy.bonusCoins;
        // 정예 사도: 원한 ring of shots / 분열 split, whatever killed it
        if (enemy.affixMask !== 0) enemyAI.triggerEliteDeath(enemy.affixMask, enemy.x, enemy.y);
        killsEarned += 1;
        if (player.hp > 0 && store.stats.vampirism > 0 && !store.stats.vampirismBlocked && vampCooldown <= 0) {
          player.hp = Math.min(player.maxHp, player.hp + store.stats.vampirism);
          vampCooldown = COMBAT_RULES.vampirismCooldown;
        }
      };

      const gimmickCbs: GimmickTriggerCallbacks = {
        onKegExplode: (kx, ky, kr) => {
          SoundSynth.playSynergy();
          gameLoop?.triggerHitStop(0.05);
          triggerCameraShake(0.26, 9);
          arenaGimmickFx.spawnKegExplosion(kx, ky, kr);
          inkPool.spawnBurst(kx, ky, 0xd94814, 28, 0, Math.PI * 2, 140, 410, true);
          inkPool.spawnBurst(kx, ky, 0x1a1817, 18, 0, Math.PI * 2, 90, 280, true);
        },
        onGoldArrayActivated: (gx, gy) => {
          SoundSynth.playJustDodge();
          triggerCameraShake(0.14, 4);
          arenaGimmickFx.spawnGoldArrayBurst(gx, gy);
          inkPool.spawnBurst(gx, gy, 0xffca3a, 28, 0, Math.PI * 2, 110, 360, false);
          showBanner('【 금빛 진법석 】 6초간 공격속도 +25% · 진기 +25 회복!', 2, 2600, true);
        },
        onCartDestroyed: (cx, cy, bonusCoins, healHp) => {
          coinsEarned += bonusCoins;
          SoundSynth.playCoin();
          gameLoop?.triggerHitStop(0.04);
          triggerCameraShake(0.2, 7);
          arenaGimmickFx.spawnCartShatter(cx, cy);
          inkPool.spawnBurst(cx, cy, 0xb983ff, 22, 0, Math.PI * 2, 100, 320, false);
          inkPool.spawnBurst(cx, cy, 0xffca3a, 18, 0, Math.PI * 2, 110, 340, false);
          showBanner(`【 황실 군수 수레 탈취 】 엽전 +${bonusCoins}냥 · 혈기 +${healHp}!`, 2, 2600, true);
        },
        onEnemyKilled: handleEnemyKilled,
      };

      const handleSlashVisual = (ev: SlashVisualEvent) => {
        if (ev.kind === 'PRIMARY' || ev.kind === 'ARMOR_BREAK') {
          arenaGimmicks.onPrimarySlash(
            ev.x,
            ev.y,
            ev.angle,
            ev.radius,
            ev.arcAngle,
            Math.round(weaponDef.damage * store.stats.attackMultiplier),
            player,
            enemyAI,
            grid,
            store.stats.attackMultiplier,
            gimmickCbs
          );
        }
        if (ev.kind === 'COUNTER') {
          // Weapon-specific pixel parry FX (도 X자 이중 베기 / 권 금강 방벽 / 창 360° 회전)
          swordsmanAnimator.triggerSlash(ev.angle, 2);
          martialFx.spawnWeaponParry(ev.weaponId, ev.x, ev.y, ev.angle);
          return;
        }
        if (ev.kind === 'AURA') {
          // Overdrive 0.095s omni-directional weapon flurry (픽셀 평타 난무)
          martialFx.spawnSlash('PRIMARY', ev.weaponId, ev.x, ev.y, ev.angle, ev.radius * 0.92, ev.comboStep);
          return;
        }
        if (ev.kind === 'ARMOR_BREAK') {
          SoundSynth.playFinisher();
          Haptics.pulse(HAPTIC_PATTERNS.armorBreak);
          swordsmanAnimator.triggerSlash(ev.angle, 2);
          // Weapon-specific pixel finisher for 파갑 일섬 (破甲一閃): 도 내려찍기 / 권 철퇴 강타 / 창 관통 찌르기
          martialFx.spawnArmorBreak(ev.weaponId, ev.x, ev.y, ev.angle, ev.radius);
          inkPool.spawnBurst(ev.x, ev.y, 0xd91c12, 16, ev.angle, ev.arcAngle * 0.7, 150, 420, true);
          useGameStore.getState().incrementArmorBreak();
          if (!armorBreakBannerShown) {
            armorBreakBannerShown = true;
            showBanner('【 파갑 일섬 (破甲一閃) 】 방패 관통 확정 치명타!', 1, 2600, true);
          }
          return;
        }
        SoundSynth.playSlash();
        if (ev.arcAngle >= Math.PI * 1.95) {
          swordsmanAnimator.triggerSkillCast();
        } else {
          swordsmanAnimator.triggerSlash(ev.angle, ev.kind === 'PRIMARY' ? ev.comboStep : -1);
        }
        // weapon swings are pixelfx arcs; anything else falls back to the brush trail
        if (!martialFx.spawnSlash(ev.kind, ev.weaponId, ev.x, ev.y, ev.angle, ev.radius, ev.comboStep)) {
          swordTrail.spawnSlash(ev.x, ev.y, ev.angle, ev.radius, ev.arcAngle, ev.color, ev.duration);
        }
      };

      const handleEffectVisual = (ev: EffectVisualEvent) => {
        martialFx.spawnEffect(ev.kind, ev.x, ev.y, ev.x2, ev.y2, ev.radius);
      };

      const handleSkillCast = (ev: SkillCastVisualEvent) => {
        if (ev.isBurst && !ev.isEcho) {
          SoundSynth.playSlash();
          swordsmanAnimator.triggerSkillCast();
        }
        martialFx.spawnCast(
          ev.fx,
          ev.x,
          ev.y,
          ev.angle,
          ev.radius,
          ev.star,
          ev.color,
          ev.accentColor,
          ev.duration,
          ev.isEcho
        );
      };

      const handleHitVisual = (ev: HitVisualEvent) => {
        if (ev.isFinisher) {
          SoundSynth.playFinisher();
        } else {
          SoundSynth.playHit(ev.isCrit);
        }
        martialFx.spawnHit(ev.x, ev.y, ev.angle, ev.element, ev.isCrit || ev.isFinisher, ev.fx);
        inkPool.spawnBurst(ev.x, ev.y, 0xb81d13, 6, ev.angle, Math.PI * 0.55, 80, 260, true);
        inkPool.spawnBurst(ev.x, ev.y, 0x1a1817, 4, ev.angle, Math.PI * 0.7, 60, 200, true);
        if (ev.isFinisher) {
          // 마무리 일격: a long blood spray along the push direction
          inkPool.spawnBurst(ev.x, ev.y, 0xb81d13, 10, ev.angle, Math.PI * 0.35, 180, 420, true);
        }
        if (ev.isKill) {
          inkPool.spawnBurst(ev.x, ev.y, 0xb81d13, 14, ev.angle, Math.PI, 100, 340, true);
        }
      };

      const handleHeavyHitStop = (duration: number, shakeDuration: number, shakeIntensity: number) => {
        gameLoop?.triggerHitStop(duration);
        if (shakeDuration > 0) triggerCameraShake(shakeDuration, shakeIntensity);
      };

      const handleSynergyTriggered = (ev: SynergyBurstEvent) => {
        SoundSynth.playSynergy();
        swordsmanAnimator.triggerSkillCast();
        triggerCameraShake(0.18, 7);
        inkPool.spawnBurst(
          ev.x,
          ev.y,
          ev.rule.color,
          22,
          ev.angle,
          Math.PI * 2,
          120,
          380,
          true
        );
        martialFx.spawnSynergy(
          ev.rule.id,
          ev.x,
          ev.y,
          ev.angle,
          ev.rule.aoeRadius,
          ev.rule.color
        );

        showBanner(`【 오행상생 】 ${ev.rule.hanja} (${ev.rule.name}) 폭발!`, 1, 1200, false);
      };

      const handleJustDodge = (reflectedCount: number) => {
        const style = resolveOverdriveStyle(store.primaryWeaponId);
        SoundSynth.playParryClang(reflectedCount);
        Haptics.pulse(HAPTIC_PATTERNS.parry);
        swordsmanAnimator.triggerSlash(player.facingAngle);
        gameLoop?.triggerHitStop(PARRY_TIMING_RULES.parryHitStop);
        triggerCameraShake(0.22, 9);
        showImpactFlash('parry', style, '破招');
        useGameStore
          .getState()
          .triggerJustDodgeBanner(
            reflectedCount > 0
              ? `破招反擊 · 탄막 반사 ×${reflectedCount}! 심안 개방 (+30% 진기)`
              : '破招反擊 · 패링 성공! 심안 개방 (+30% 진기)'
          );
        inkPool.spawnBurst(player.x, player.y, 0xffca3a, 24, 0, Math.PI * 2, 140, 380, false);
        inkPool.spawnBurst(player.x, player.y, 0xd91c12, 12, 0, Math.PI * 2, 110, 300, false);
      };

      const handlePlayerHit = () => {
        SoundSynth.playHit(false);
        Haptics.pulse(HAPTIC_PATTERNS.hit);
        swordsmanAnimator.triggerHurt();
        gameLoop?.triggerHitStop(0.04);
        triggerCameraShake(0.2, 8);
        useGameStore.getState().markWaveDamaged();
        inkPool.spawnBurst(player.x, player.y, 0xb81d13, 14, 0, Math.PI * 2, 90, 250, true);
      };

      const handleBomberExplode = (bx: number, by: number, bradius: number) => {
        SoundSynth.playSynergy();
        triggerCameraShake(0.2, 7);
        swordTrail.spawnSlash(bx, by, 0, bradius, Math.PI * 2, 0xb81d13, 0.25);
        inkPool.spawnBurst(bx, by, 0xb81d13, 24, 0, Math.PI * 2, 110, 350, true);
      };

      const handleBossPhase2 = (boss: EnemyInstance) => {
        const meta = BOSS_CUTIN_META[boss.def.id];
        const accentColor = meta?.accentColor ?? 0xb81d13;
        const accentHex = meta?.accentHex ?? '#b81d13';
        SoundSynth.playBossPhase2();
        Haptics.pulse(HAPTIC_PATTERNS.bossPhase2);
        gameLoop?.triggerHitStop(0.12);
        triggerCameraShake(0.38, 11);
        swordTrail.spawnSlash(boss.x, boss.y, 0, 210, Math.PI * 2, accentColor, 0.42);
        inkPool.spawnBurst(boss.x, boss.y, accentColor, 36, 0, Math.PI * 2, 150, 460, true);
        inkPool.spawnBurst(boss.x, boss.y, 0x1a1817, 22, 0, Math.PI * 2, 100, 320, true);
        showWaveEventBanner(meta?.phase2Quote ?? `【 2페이즈 각성 】 ${boss.def.name}의 살기가 폭발합니다!`);
        useGameStore.getState().setBossPhase2Accent(accentHex);
        if (bossPhase2Timeout !== null) window.clearTimeout(bossPhase2Timeout);
        bossPhase2Timeout = window.setTimeout(() => {
          useGameStore.getState().setBossPhase2Accent(null);
        }, 1800);
      };

      const onUpdate = (dt: number) => {
        store = useGameStore.getState();
        // Repaint the hero when the primary weapon changes (no-op otherwise). Picking happens on the
        // title / tavern screens, so the one-off repaint never lands mid-fight.
        weaponDef = PRIMARY_WEAPONS[store.primaryWeaponId] || PRIMARY_WEAPONS[DEFAULT_PRIMARY_WEAPON];
        swordsmanAnimator.setWeapon(weaponDef.heroStyle);
        if (store.phase !== 'COMBAT' || store.paused || store.bossCutinId !== null) {
          // Outside combat (tavern, title, result): force a full arena reload when combat resumes,
          // so a restart into the same chapter number still resets the field.
          if (store.phase !== 'COMBAT') lastLoadedWave = -1;
          return;
        }

        const prevX = player.x;
        const prevY = player.y;
        if (vampCooldown > 0) {
          vampCooldown = Math.max(0, vampCooldown - dt);
        }

        // Consume mobile touch action button events
        const mobileActions = store.consumeMobileActions();
        if (mobileActions.dash) player.requestDash();
        if (mobileActions.overdrive) player.requestOverdrive();
        player.autoAttackEnabled = store.autoAttack;

        if (cameraShakeTime > 0) {
          cameraShakeTime = Math.max(0, cameraShakeTime - dt);
          if (cameraShakeTime === 0) cameraShakeIntensity = 0;
        }

        // Check if wave changed or game restarted
        if (store.currentWave !== lastLoadedWave) {
          lastLoadedWave = store.currentWave;
          vampCooldown = 0;
          applyArenaTheme(store.currentWave);
          enemyAI.enemySpeedMult = store.waveMods.enemySpeedMult;
          enemyAI.spawnHpMult = store.waveMods.enemyHpMult;
          enemyAI.statusDecayRate = 1 / Math.max(0.5, store.stats.statusDurationMultiplier);
          if (store.currentWave === RUN_START_WAVE && store.kills === 0) {
            // Fresh run: nothing from the previous run (Qi, cooldowns, guards, queued inputs) may carry over.
            inkPool.clearDecals();
            player.resetRun();
            weaponSystem.resetRun();
            armorBreakBannerShown = false;
          }
          enemyAnimator.clearCorpses();
          bossAnimator.clear();
          player.reset(ARENA_WIDTH * 0.5, ARENA_HEIGHT * 0.5, store.maxHp, store.hp);
          player.orthodoxTier = getFactionBondTier(store.reputation.ORTHODOX ?? 0);
          weaponSystem.clearProjectiles();
          martialFx.clear();
          eliteFx.clear();
          arenaGimmickFx.clear();
          overdriveFx.clear();
          const mutator = getWaveMutator(store.waveMods.mutatorId);
          waveClearCoins = Math.round(WAVE_CLEAR_COINS * (mutator ? mutator.coinMult : 1));
          arenaGimmicks.resetForWave(
            store.currentWave,
            player.x,
            player.y,
            ARENA_WIDTH,
            ARENA_HEIGHT,
            mutator && mutator.gimmickOverride ? mutator.gimmickOverride : null,
            mutator ? mutator.gimmickRateMult : 1
          );
          const wave12Boss =
            store.currentWave === 12
              ? store.finalBossId ?? resolveFinalBossForRun(store.reputation, store.dealsAccepted)
              : undefined;
          waveSpawner.startWave(
            store.currentWave,
            enemyAI,
            player,
            ARENA_WIDTH,
            ARENA_HEIGHT,
            store.waveMods.ambushFaction,
            showWaveEventBanner,
            wave12Boss,
            mutator
          );
          // Combine stage-based enemy attack scaling with envoy/curse modifiers
          enemyAI.enemyAtkMult = waveSpawner.currentWaveDef.atkMultiplier * store.waveMods.enemyAtkMult;
          bossAnimator.prepare(waveSpawner.activeBossId);
          enemyAnimator.prepare(waveSpawner.spawnPool);
          // Bake the pixelfx skill effects this loadout can show, behind the chapter transition
          prepKinds.length = 0;
          prepElements.length = 0;
          for (const eq of store.equippedSkills) {
            const def = AUXILIARY_SKILLS.find((a) => a.id === eq.skillId);
            if (!def) continue;
            prepKinds.push(def.fx);
            prepElements.push(def.element);
          }
          martialFx.prepare(prepKinds, prepElements);
          martialFx.prepareWeapon(store.primaryWeaponId);
          if (waveSpawner.activeBossId && BOSS_CUTIN_META[waveSpawner.activeBossId]) {
            SoundSynth.playBossIntro();
            useGameStore.getState().triggerBossCutin(waveSpawner.activeBossId);
            return;
          } else if (wave12Boss === 'BOSS_SWORD_SAINT') {
            showWaveEventBanner('【 정파 심판 】 구파일방 대장로 · 검선이 마도를 처단하러 강림합니다!');
          } else if (wave12Boss === 'BOSS_IMPERIAL_CHIEF') {
            showWaveEventBanner('【 토사구팽 】 황실 금의위 총통 · 백면수라가 강림합니다!');
          }
        }

        player.maxHp = store.maxHp;

        const screenW = pixiApp.screen.width;
        const screenH = pixiApp.screen.height;
        const minDim = Math.min(screenW, screenH);
        worldScale = minDim < MOBILE_VIEW.maxDim ? Math.max(MOBILE_VIEW.minScale, minDim / MOBILE_VIEW.fitWidth) : 1.0;

        let shakeX = 0;
        let shakeY = 0;
        if (cameraShakeTime > 0 && cameraShakeTotal > 0) {
          const amp = cameraShakeIntensity * (cameraShakeTime / cameraShakeTotal);
          shakeX = (Math.random() - 0.5) * 2 * amp;
          shakeY = (Math.random() - 0.5) * 2 * amp;
        }
        cameraOffsetX = screenW * 0.5 - player.x * worldScale + shakeX;
        cameraOffsetY = screenH * 0.5 - player.y * worldScale + shakeY;

        player.update(
          dt,
          // 한기 elites slow the hero inside their aura (last frame's EnemyAI pass)
          store.stats.moveSpeedMultiplier * enemyAI.playerSlowMult,
          store.stats.dashCooldownReduction,
          ARENA_WIDTH,
          ARENA_HEIGHT,
          cameraOffsetX,
          cameraOffsetY,
          handleDashStarted,
          handleOverdriveStarted
        );

        coinsEarned = 0;
        killsEarned = 0;

        // Zero-GC effective stats copy (applies 금빛 진법석 +25% attack speed buff cleanly)
        Object.assign(effectiveStats, store.stats);
        if (arenaGimmicks.goldArrayBuffRemaining > 0) {
          effectiveStats.attackSpeedMultiplier = store.stats.attackSpeedMultiplier + 0.25;
        }

        weaponSystem.update(
          dt,
          player,
          store.primaryWeaponId,
          store.equippedSkills,
          effectiveStats,
          enemyAI,
          grid,
          handleSlashVisual,
          handleHitVisual,
          handleEnemyKilled,
          handleHeavyHitStop,
          handleSynergyTriggered,
          handleSkillCast,
          handleEffectVisual
        );

        arenaGimmicks.update(
          dt,
          player,
          weaponSystem.projectiles,
          enemyAI,
          grid,
          ARENA_WIDTH,
          ARENA_HEIGHT,
          store.stats.attackMultiplier,
          gimmickCbs
        );

        enemyAI.playerAtkMult = store.stats.attackMultiplier;
        enemyAI.update(
          dt,
          player,
          grid,
          handleJustDodge,
          handlePlayerHit,
          handleEnemyKilled,
          handleBomberExplode,
          handleBossPhase2
        );

        // Update 2.5D Nameless Swordsman multi-frame animation
        const movedDist = Math.hypot(player.x - prevX, player.y - prevY);
        const isMoving = movedDist > 0.4;
        const isDashing = player.dashTimeRemaining > 0;
        swordsmanAnimator.update(
          dt,
          player.x,
          player.y,
          isMoving,
          isDashing,
          player.overdriveRemaining > 0,
          player.justDodgeWindowRemaining > 0,
          player.facingAngle
        );
        swordsmanAnimator.root.zIndex = player.y;
        // 피격 무적 중 깜빡임 (PLAYER_FEEL_RULES.hitBlinkIntervalSec)
        swordsmanAnimator.root.alpha =
          player.hitInvulnRemaining > 0 &&
          Math.floor(player.hitInvulnRemaining / PLAYER_FEEL_RULES.hitBlinkIntervalSec) % 2 === 0
            ? 0.35
            : 1;
        arenaGimmickFx.update(dt);
        overdriveFx.update(dt, store.primaryWeaponId, player.x, player.y, player.overdriveRemaining);

        // Passed even after the boss falls, so its death clip can play out
        bossAnimator.update(dt, waveSpawner.activeBoss);
        enemyAnimator.update(dt, enemyAI.pool);
        eliteFx.update(dt, enemyAI.pool);

        inkPool.update(dt);
        swordTrail.update(dt);
        martialFx.update(dt, player.x, player.y, weaponSystem.projectiles, enemyAI.pool, player.guardRemaining);

        const waveCleared = waveSpawner.update(
          dt,
          enemyAI,
          player,
          ARENA_WIDTH,
          ARENA_HEIGHT,
          showWaveEventBanner
        );
        const dashRatio = player.dashCooldownRemaining / player.dashCooldownTotal;

        if (player.hp <= 0 && IS_TEST_RUN) {
          // `?ch=N` 테스트 런: 쓰러지지 않고 체력을 다시 채워 후반 장 화면·프레임을 계속 볼 수 있게 합니다.
          player.hp = player.maxHp;
        }
        if (player.hp <= 0) {
          useGameStore.getState().syncCombatHud(
            0,
            player.maxHp,
            player.qi,
            player.overdriveRemaining > 0,
            dashRatio,
            waveSpawner.timeRemaining,
            store.coins + coinsEarned,
            store.kills + killsEarned,
            null,
            0,
            1,
            enemyAI.activeCount
          );
          useGameStore.getState().triggerDefeat();
          return;
        }

        if (waveCleared) {
          useGameStore.getState().syncCombatHud(
            player.hp,
            player.maxHp,
            player.qi,
            player.overdriveRemaining > 0,
            dashRatio,
            0,
            store.coins + coinsEarned + waveClearCoins,
            store.kills + killsEarned,
            null,
            0,
            1,
            enemyAI.activeCount
          );
          useGameStore.getState().completeWave();
          return;
        }

        hudSyncCounter++;
        const parryHintChanged = enemyAI.parryHintActive !== lastSyncedParryHint;
        if (coinsEarned > 0 || killsEarned > 0 || parryHintChanged || hudSyncCounter >= 4) {
          hudSyncCounter = 0;
          lastSyncedParryHint = enemyAI.parryHintActive;
          const boss = waveSpawner.activeBoss;
          const bossActive = boss && boss.active;
          const eqs = store.equippedSkills;
          const cd0 = eqs[0] ? weaponSystem.getAuxCooldownRatio(eqs[0].skillId, eqs[0].star) : 0;
          const cd1 = eqs[1] ? weaponSystem.getAuxCooldownRatio(eqs[1].skillId, eqs[1].star) : 0;
          const cd2 = eqs[2] ? weaponSystem.getAuxCooldownRatio(eqs[2].skillId, eqs[2].star) : 0;
          const cd3 = eqs[3] ? weaponSystem.getAuxCooldownRatio(eqs[3].skillId, eqs[3].star) : 0;
          useGameStore.getState().syncCombatHud(
            player.hp,
            player.maxHp,
            player.qi,
            player.overdriveRemaining > 0,
            dashRatio,
            waveSpawner.timeRemaining,
            store.coins + coinsEarned,
            store.kills + killsEarned,
            bossActive ? boss.def.name : null,
            bossActive ? boss.hp : 0,
            bossActive ? boss.maxHp : 1,
            enemyAI.activeCount,
            player.mindEyeRemaining > 0,
            cd0,
            cd1,
            cd2,
            cd3,
            enemyAI.parryHintActive
          );
        }
      };

      const onRender = () => {
        worldContainer.scale.set(worldScale);
        worldContainer.position.set(cameraOffsetX, cameraOffsetY);
        dynamicGfx.clear();
        overlayGfx.clear();

        const nowSec = performance.now() * 0.001;

        // 0.0 Draw Arena Interactive Objects & Burst VFX (화약 술독 / 금빛 진법석 / 황실 군수 수레)
        arenaGimmickFx.render(dynamicGfx, overlayGfx, arenaGimmicks.pool, nowSec);

        // 0. Draw Blood Hazard Zones (upgraded calligraphic blood sigil circles)
        for (let i = 0; i < enemyAI.maxHazards; i++) {
          const h = enemyAI.hazardZones[i];
          if (!h.active) continue;

          if (h.delayRemaining > 0) {
            const ratio = 1 - Math.max(0, h.delayRemaining / 1.2);
            const nearBoom = h.delayRemaining <= 0.3;
            dynamicGfx.circle(h.x, h.y, h.radius);
            dynamicGfx.fill({ color: nearBoom ? 0xffca3a : 0xb81d13, alpha: nearBoom ? 0.2 : 0.12 });
            dynamicGfx.stroke({ width: nearBoom ? 3.2 : 2.5, color: nearBoom ? 0xffca3a : 0xb81d13, alpha: 0.9 });
            dynamicGfx.circle(h.x, h.y, h.radius * 0.84);
            dynamicGfx.stroke({ width: 1.4, color: 0x1a1817, alpha: 0.45 });
            // 4 rotating cardinal sigil ticks
            for (let t = 0; t < 4; t++) {
              const a = nowSec * 1.8 + t * (Math.PI * 0.5);
              dynamicGfx
                .moveTo(h.x + Math.cos(a) * (h.radius * 0.72), h.y + Math.sin(a) * (h.radius * 0.72))
                .lineTo(h.x + Math.cos(a) * (h.radius + 4), h.y + Math.sin(a) * (h.radius + 4))
                .stroke({ width: 2.2, color: nearBoom ? 0xfff8dc : 0xe03226, alpha: 0.85 });
            }
            // Expanding inner detonation core
            dynamicGfx.circle(h.x, h.y, Math.max(8, h.radius * ratio));
            dynamicGfx.fill({ color: nearBoom ? 0xff6b35 : 0xb81d13, alpha: 0.34 });
          } else {
            dynamicGfx.circle(h.x, h.y, h.radius);
            dynamicGfx.fill({ color: 0x8f160e, alpha: 0.4 });
            dynamicGfx.circle(h.x, h.y, h.radius);
            dynamicGfx.stroke({ width: 2.5, color: 0x1a1817, alpha: 0.65 });
            dynamicGfx.circle(h.x, h.y, h.radius * 0.65);
            dynamicGfx.stroke({ width: 1.5, color: 0xd94814, alpha: 0.65 });
          }
        }

        // 0.5 Draw BOSS_BLOOD_LORD Phase 2 Rotating Cross Laser
        if (enemyAI.bossLaserActive) {
          for (let arm = 0; arm < 4; arm++) {
            const armAngle = enemyAI.bossLaserAngle + arm * (Math.PI * 0.5);
            const endX = enemyAI.bossLaserX + Math.cos(armAngle) * 520;
            const endY = enemyAI.bossLaserY + Math.sin(armAngle) * 520;
            dynamicGfx.moveTo(enemyAI.bossLaserX, enemyAI.bossLaserY);
            dynamicGfx.lineTo(endX, endY);
            dynamicGfx.stroke({ width: 14, color: enemyAI.bossLaserColor, alpha: 0.38 });
            dynamicGfx.moveTo(enemyAI.bossLaserX, enemyAI.bossLaserY);
            dynamicGfx.lineTo(endX, endY);
            dynamicGfx.stroke({ width: 4, color: 0xfff3e0, alpha: 0.9 });
          }
        }

        // 1. Draw Enemy Telegraph Attack Paths (melee cleave fans, dash/ranged corridors, bomber rings) & Enemies
        for (let i = 0; i < enemyAI.maxEnemies; i++) {
          const e = enemyAI.pool[i];
          if (!e.active) continue;

          if (e.state === 'TELEGRAPH') {
            const inParryFlash = e.stateTimer <= PARRY_TIMING_RULES.parryTelegraphFlashSec;
            const progress = 1 - Math.max(0, Math.min(1, e.stateTimer / Math.max(0.05, e.def.telegraphTime)));

            if (e.def.isBomber) {
              dynamicGfx.circle(e.x, e.y, 110);
              dynamicGfx.fill({ color: inParryFlash ? 0xffca3a : 0xb81d13, alpha: inParryFlash ? 0.24 : 0.16 });
              dynamicGfx.stroke({ width: inParryFlash ? 3.2 : 2, color: inParryFlash ? 0xffca3a : 0xe03226, alpha: 0.92 });
              dynamicGfx.circle(e.x, e.y, 110 * progress);
              dynamicGfx.fill({ color: inParryFlash ? 0xffca3a : 0xe03226, alpha: inParryFlash ? 0.32 : 0.24 });
            } else if (e.def.meleeArc) {
              // 근거리 적(혈교 졸개 · 철갑 역졸): 선명한 부채꼴 베기 예고 + 차오르는 파동 + 중심 화살표
              const reach = e.def.attackRange + 14;
              const halfArc = e.def.meleeArc * 0.5;
              const startA = e.attackAngle - halfArc;
              const endA = e.attackAngle + halfArc;
              const baseFill = inParryFlash ? 0xffca3a : 0xb81d13;
              const rimColor = inParryFlash ? 0xffca3a : 0xe03226;

              // Outer danger fan
              dynamicGfx
                .moveTo(e.x, e.y)
                .arc(e.x, e.y, reach, startA, endA)
                .lineTo(e.x, e.y)
                .fill({ color: baseFill, alpha: inParryFlash ? 0.28 : 0.16 });
              // Expanding inner charge wave (times the exact parry impact!)
              const chargeR = Math.max(12, reach * progress);
              dynamicGfx
                .moveTo(e.x, e.y)
                .arc(e.x, e.y, chargeR, startA, endA)
                .lineTo(e.x, e.y)
                .fill({ color: inParryFlash ? 0xffe066 : 0xe03226, alpha: inParryFlash ? 0.42 : 0.28 });
              // Crisp fan border
              dynamicGfx
                .moveTo(e.x, e.y)
                .arc(e.x, e.y, reach, startA, endA)
                .lineTo(e.x, e.y)
                .stroke({ width: inParryFlash ? 3.5 : 2.2, color: rimColor, alpha: 0.95 });
              // Center strike direction arrow
              const tipX = e.x + Math.cos(e.attackAngle) * reach;
              const tipY = e.y + Math.sin(e.attackAngle) * reach;
              dynamicGfx.moveTo(e.x, e.y).lineTo(tipX, tipY);
              dynamicGfx.stroke({ width: inParryFlash ? 3 : 2, color: inParryFlash ? 0xfff8dc : 0xffdf8c, alpha: 0.85 });
            } else if (!e.def.isBloodMage) {
              // 돌진/원거리/보스 직선 경로 + 차오르는 진행 바 + 화살촉
              const lx = e.dashTargetX - e.x;
              const ly = e.dashTargetY - e.y;
              const laneW = Math.max(18, e.def.radius * 1.15);
              dynamicGfx.moveTo(e.x, e.y).lineTo(e.dashTargetX, e.dashTargetY);
              dynamicGfx.stroke({
                width: laneW,
                color: inParryFlash ? 0xffca3a : 0xb81d13,
                alpha: inParryFlash ? 0.34 : 0.2,
              });
              // Charging progress bar sweeping toward target
              dynamicGfx.moveTo(e.x, e.y).lineTo(e.x + lx * progress, e.y + ly * progress);
              dynamicGfx.stroke({
                width: laneW * 0.72,
                color: inParryFlash ? 0xffe066 : 0xe03226,
                alpha: inParryFlash ? 0.46 : 0.3,
              });
              // Center spine + arrowhead
              dynamicGfx.moveTo(e.x, e.y).lineTo(e.dashTargetX, e.dashTargetY);
              dynamicGfx.stroke({
                width: inParryFlash ? 3.5 : 2.4,
                color: inParryFlash ? 0xfff8dc : 0xe03226,
                alpha: 0.94,
              });
            }

            // Above-sprite Golden 4-point parry star cue (머리 위 황금 패링 섬광!)
            if (inParryFlash) {
              const headY =
                (e.def.isBoss
                  ? e.y - e.def.radius * 1.55
                  : EnemyAnimator.feetY(e.y, e.def.radius) - EnemyAnimator.headOffset(e.def.id)) - 14;
              const sLen = e.def.isBoss ? 22 : 16;
              overlayGfx.circle(e.x, headY, e.def.isBoss ? 14 : 10);
              overlayGfx.fill({ color: 0xffca3a, alpha: 0.32 });
              overlayGfx.stroke({ width: 2.5, color: 0xffca3a, alpha: 0.96 });
              overlayGfx.moveTo(e.x - sLen, headY).lineTo(e.x + sLen, headY);
              overlayGfx.moveTo(e.x, headY - sLen).lineTo(e.x, headY + sLen);
              overlayGfx.stroke({ width: 3, color: 0xfff8dc, alpha: 0.98 });
            }
          } else if (e.state === 'EXECUTE' && e.def.meleeArc) {
            // Brief crimson blade-sweep arc during melee EXECUTE so the strike itself is clearly visible
            const reach = e.def.attackRange + 14;
            const halfArc = e.def.meleeArc * 0.5;
            const alpha = Math.max(0.15, Math.min(0.85, e.stateTimer / Math.max(0.05, e.def.executeTime)));
            const r1 = reach * 0.92;
            const a1 = e.attackAngle - halfArc;
            const r2 = reach * 0.95;
            const a2 = e.attackAngle - halfArc * 0.85;
            overlayGfx
              .moveTo(e.x + Math.cos(a1) * r1, e.y + Math.sin(a1) * r1)
              .arc(e.x, e.y, r1, a1, e.attackAngle + halfArc)
              .stroke({ width: 8, color: 0xb81d13, alpha: alpha * 0.72, cap: 'round' });
            overlayGfx
              .moveTo(e.x + Math.cos(a2) * r2, e.y + Math.sin(a2) * r2)
              .arc(e.x, e.y, r2, a2, e.attackAngle + halfArc * 0.85)
              .stroke({ width: 3, color: 0xfff3e0, alpha: alpha * 0.92, cap: 'round' });
          }

          if (e.def.id === 'BOSS_BLOOD_LORD') {
            dynamicGfx.circle(e.x, e.y, 95);
            dynamicGfx.stroke({ width: 1.5, color: 0xd97724, alpha: 0.4 });
          }

          // Bosses are drawn by BossAnimator, regular enemies by EnemyAnimator (ink-wash sprites).
          // Here we only paint the ground shadow under each regular enemy's feet.
          const feetY = e.def.isBoss ? e.y : EnemyAnimator.feetY(e.y, e.def.radius);
          if (!e.def.isBoss) {
            dynamicGfx.ellipse(e.x, feetY, e.def.radius * 1.15, e.def.radius * 0.42);
            dynamicGfx.fill({ color: 0x1a1817, alpha: 0.32 });
            if (e.isEliteAmbush) {
              dynamicGfx.ellipse(e.x, feetY, e.def.radius + 9, (e.def.radius + 9) * 0.45);
              dynamicGfx.stroke({ width: 3, color: e.ambushColor || 0x6b3fa0, alpha: 0.92 });
            } else if (e.factionTag !== 0) {
              // 혼전의 밤: gold ring = 구파일방(1), crimson ring = 혈천교(2)
              const fCol = e.factionTag === 1 ? 0xb8860b : 0xb81d13;
              dynamicGfx.ellipse(e.x, feetY, e.def.radius + 5, (e.def.radius + 5) * 0.44);
              dynamicGfx.stroke({ width: 2, color: fCol, alpha: 0.78 });
            }
          }

          if (e.def.frontShieldReduction) {
            const shieldR = e.def.radius + 4;
            const startA = e.facingAngle - Math.PI / 3;
            const endA = e.facingAngle + Math.PI / 3;
            dynamicGfx.moveTo(
              e.x + Math.cos(startA) * shieldR,
              e.y + Math.sin(startA) * shieldR
            );
            dynamicGfx.arc(e.x, e.y, shieldR, startA, endA);
            dynamicGfx.stroke({ width: 4.5, color: 0xd97724, alpha: 0.9 });
          }

          if (e.statusEffect !== 'NONE') {
            const elemColor = e.statusEffect === 'BURN' ? 0xd94814 : 0x2b5b84;
            dynamicGfx.ellipse(e.x, feetY, e.def.radius + 7, (e.def.radius + 7) * 0.45);
            dynamicGfx.stroke({ width: 2.5, color: elemColor, alpha: 0.85 });
          }
          if (e.stunTimer > 0) {
            dynamicGfx.ellipse(e.x, feetY, e.def.radius + 10, (e.def.radius + 10) * 0.45);
            dynamicGfx.stroke({ width: 2.5, color: 0xffca3a, alpha: 0.95 });
          }

          if (e.hp < e.maxHp && !e.def.isBoss) {
            const barW = e.def.radius * 2;
            const ratio = Math.max(0, e.hp / e.maxHp);
            const barY = feetY - EnemyAnimator.headOffset(e.def.id);
            dynamicGfx.rect(e.x - barW * 0.5, barY, barW, 4);
            dynamicGfx.fill({ color: 0x1a1817, alpha: 0.7 });
            dynamicGfx.rect(e.x - barW * 0.5, barY, barW * ratio, 4);
            dynamicGfx.fill({ color: 0xb81d13, alpha: 0.95 });
          }
        }

        // 1.5 Draw Enemy Projectiles (golden parryable halo near hero & blazing reflected gold streaks!)
        for (let i = 0; i < enemyAI.maxEnemyProjectiles; i++) {
          const ep = enemyAI.enemyProjectiles[i];
          if (!ep.active) continue;

          if (ep.reflected) {
            const spd = Math.hypot(ep.vx, ep.vy) || 1;
            const tailX = ep.x - (ep.vx / spd) * 34;
            const tailY = ep.y - (ep.vy / spd) * 34;
            dynamicGfx.moveTo(tailX, tailY).lineTo(ep.x, ep.y);
            dynamicGfx.stroke({ width: 7, color: 0xffca3a, alpha: 0.72, cap: 'round' });
            dynamicGfx.moveTo(tailX + (ep.vx / spd) * 8, tailY + (ep.vy / spd) * 8).lineTo(ep.x, ep.y);
            dynamicGfx.stroke({ width: 3, color: 0xfff8dc, alpha: 0.96, cap: 'round' });
            dynamicGfx.circle(ep.x, ep.y, ep.radius);
            dynamicGfx.fill({ color: 0xffd54f, alpha: 0.96 });
            dynamicGfx.stroke({ width: 2, color: 0xb81d13 });
          } else {
            const pdx = ep.x - player.x;
            const pdy = ep.y - player.y;
            if (pdx * pdx + pdy * pdy <= 135 * 135) {
              dynamicGfx.circle(ep.x, ep.y, ep.radius + 5);
              dynamicGfx.stroke({ width: 2, color: 0xffca3a, alpha: 0.85 });
            }
            dynamicGfx.circle(ep.x, ep.y, ep.radius);
            dynamicGfx.fill({ color: ep.color, alpha: 0.92 });
            dynamicGfx.stroke({ width: 1.5, color: 0x1a1817 });
          }
        }

        // 2. Player projectiles are rendered by MartialArtFX (per-skill sprites & trails)

        // 3. Mind Eye (심안) Ready Ring (Overdrive infinite flurry runs on pure sumi-e sprites on slashLayer)
        if (player.mindEyeRemaining > 0) {
          dynamicGfx.circle(player.x, player.y, 44);
          dynamicGfx.stroke({ width: 3.5, color: 0xd91c12, alpha: 0.85 });
          dynamicGfx.circle(player.x, player.y, 54);
          dynamicGfx.stroke({ width: 2, color: 0xffca3a, alpha: 0.75 });
        }

        // 4. Outland Poison Fog (이방의 독안개): subtle jade mist perimeter around player
        if (useGameStore.getState().waveMods.fogActive) {
          dynamicGfx.circle(player.x, player.y, 330);
          dynamicGfx.stroke({ width: 95, color: 0x1d4d3a, alpha: 0.24 });
          dynamicGfx.circle(player.x, player.y, 440);
          dynamicGfx.stroke({ width: 140, color: 0x133326, alpha: 0.34 });
        }

        // 5. 잔당 소탕 방향 표시: once the chapter timer is up, point at the nearest straggler off screen
        if (waveSpawner.timeRemaining <= 0 && enemyAI.activeCount > 0 && useGameStore.getState().phase === 'COMBAT') {
          let bestD = Infinity;
          let bestX = 0;
          let bestY = 0;
          for (let i = 0; i < enemyAI.maxEnemies; i++) {
            const e = enemyAI.pool[i];
            if (!e.active) continue;
            const dx = e.x - player.x;
            const dy = e.y - player.y;
            const d = dx * dx + dy * dy;
            if (d < bestD) {
              bestD = d;
              bestX = dx;
              bestY = dy;
            }
          }
          // Only when it is outside ~80% of the half screen (in world units)
          const halfView = (Math.min(pixiApp.screen.width, pixiApp.screen.height) * 0.5 * 0.8) / worldScale;
          if (bestD < Infinity && bestD > halfView * halfView) {
            const d = Math.sqrt(bestD);
            const ux = bestX / d;
            const uy = bestY / d;
            const pulse = 0.65 + 0.35 * Math.sin(nowSec * 7);
            const tipX = player.x + ux * 118;
            const tipY = player.y + uy * 118;
            const baseX = player.x + ux * 92;
            const baseY = player.y + uy * 92;
            overlayGfx.moveTo(tipX, tipY);
            overlayGfx.lineTo(baseX - uy * 13, baseY + ux * 13);
            overlayGfx.lineTo(baseX + uy * 13, baseY - ux * 13);
            overlayGfx.closePath();
            overlayGfx.fill({ color: 0xd91c12, alpha: 0.9 * pulse });
            overlayGfx.stroke({ width: 2, color: 0x1a1817, alpha: 0.85 * pulse });
          }
        }
      };

      gameLoop = new GameLoop(onUpdate, onRender);
      gameLoop.start();
    };

    initPixi();

    // Pause whenever the player can't be looking at the game (app switch, call, notification shade)
    const pauseForInterruption = () => {
      player.clearInput();
      useGameStore.getState().pauseGame();
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') pauseForInterruption();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Escape' || e.code === 'KeyP') {
        const s = useGameStore.getState();
        if (s.phase === 'COMBAT') {
          if (s.paused) s.resumeGame();
          else pauseForInterruption();
        }
        return;
      }
      const st = useGameStore.getState();
      if (st.paused) return;
      if (st.phase === 'COMBAT' && (e.code === 'Space' || e.code === 'Enter')) {
        // A button focused by an earlier click (e.g. pause) would otherwise be "pressed" by Space and re-pause.
        e.preventDefault();
        if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
      }
      player.onKeyDown(e.code);
      if (e.code === 'Digit1') useGameStore.getState().setPrimaryWeapon('saber');
      if (e.code === 'Digit2') useGameStore.getState().setPrimaryWeapon('fist');
      if (e.code === 'Digit3') useGameStore.getState().setPrimaryWeapon('spear');
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      player.onKeyUp(e.code);
    };

    // Phones fire emulated mouse events after a tap; ignore them so a tap on a button
    // doesn't turn the swordsman toward the button.
    let lastTouchTime = -Infinity;
    const handleTouchStart = () => {
      lastTouchTime = performance.now();
    };
    const isTouchEmulatedMouse = () => performance.now() - lastTouchTime < 1000;

    const handleMouseMove = (e: MouseEvent) => {
      if (isTouchEmulatedMouse()) return;
      player.mouseAimDirty = true;
      player.mouseScreenX = e.clientX;
      player.mouseScreenY = e.clientY;
      player.hasMouseMoved = true;
    };

    const handleMouseDown = (e: MouseEvent) => {
      if (isTouchEmulatedMouse()) return;
      if (e.button === 0) {
        player.isMouseDown = true;
      } else if (e.button === 2) {
        player.isRightMouseDown = true;
      }
    };

    const handleMouseUp = (e: MouseEvent) => {
      if (e.button === 0) {
        player.isMouseDown = false;
      } else if (e.button === 2) {
        player.isRightMouseDown = false;
      }
    };

    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('mouseup', handleMouseUp);
    window.addEventListener('contextmenu', handleContextMenu);
    window.addEventListener('touchstart', handleTouchStart, { capture: true, passive: true });
    window.addEventListener('blur', pauseForInterruption);
    window.addEventListener('pagehide', pauseForInterruption);
    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      destroyed = true;
      if (synergyBannerTimeout !== null) {
        window.clearTimeout(synergyBannerTimeout);
      }
      if (bossPhase2Timeout !== null) {
        window.clearTimeout(bossPhase2Timeout);
      }
      if (impactFlashTimeout !== null) {
        window.clearTimeout(impactFlashTimeout);
      }
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('mouseup', handleMouseUp);
      window.removeEventListener('contextmenu', handleContextMenu);
      window.removeEventListener('touchstart', handleTouchStart, { capture: true });
      window.removeEventListener('blur', pauseForInterruption);
      window.removeEventListener('pagehide', pauseForInterruption);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      gameLoop?.stop();
      fpsMeter?.destroy();
      if (app) {
        app.destroy(true);
      }
    };
  }, []);

  return (
    <div className="app-root">
      <div ref={containerRef} className="game-canvas-container" />
      <TitleOverlay />
      <CombatHUD onJoystickChange={handleJoystickChange} />
      <BossCutinOverlay />
      <PauseOverlay />
      <TavernOverlay />
      <CodexOverlay />
    </div>
  );
};

export default App;
