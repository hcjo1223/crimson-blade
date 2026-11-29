import React, { useCallback, useEffect, useRef } from 'react';
import { Application, Container, Graphics, Sprite, Texture, TilingSprite } from 'pixi.js';
import { GameLoop } from '@/core/GameLoop';
import { SpatialHashGrid } from '@/core/SpatialHashGrid';
import { TextureFactory } from '@/core/TextureFactory';
import { PlayerController } from '@/systems/PlayerController';
import { EnemyAI } from '@/systems/EnemyAI';
import { HitVisualEvent, SlashVisualEvent, WeaponSystem } from '@/systems/WeaponSystem';
import { WaveSpawner } from '@/systems/WaveSpawner';
import { SynergyBurstEvent } from '@/systems/SynergyResolver';
import { InkParticlePool } from '@/effects/InkParticlePool';
import { SwordTrail } from '@/effects/SwordTrail';
import { SoundSynth } from '@/effects/SoundSynth';
import { useGameStore } from '@/store/useGameStore';
import { CombatHUD } from '@/ui/CombatHUD';
import { TavernOverlay } from '@/ui/TavernOverlay';
import { TitleOverlay } from '@/ui/TitleOverlay';

const ARENA_WIDTH = 2200;
const ARENA_HEIGHT = 2200;

export const App: React.FC = () => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const playerRef = useRef<PlayerController>(new PlayerController());

  const handleJoystickChange = useCallback((nx: number, ny: number, active: boolean) => {
    playerRef.current.setJoystickVector(nx, ny, active);
  }, []);

  useEffect(() => {
    const mountEl = containerRef.current;
    if (!mountEl) return;

    let destroyed = false;
    let app: Application | null = null;
    let gameLoop: GameLoop | null = null;

    const player = playerRef.current;
    const enemyAI = new EnemyAI(256);
    const grid = new SpatialHashGrid(ARENA_WIDTH, ARENA_HEIGHT, 120, 32, 256);
    const weaponSystem = new WeaponSystem();
    const waveSpawner = new WaveSpawner();

    let lastLoadedWave = 0;
    let hudSyncCounter = 0;
    let synergyBannerTimeout: number | null = null;
    let cameraShakeTime = 0;
    let cameraShakeIntensity = 0;
    let elapsedTime = 0;
    let bladeQiSparkTimer = 0;

    // Two trailing crimson waist sash points in world coordinates for flowing cloth physics
    const sashTrailA = Array.from({ length: 7 }, () => ({ x: 1100, y: 1100 }));
    const sashTrailB = Array.from({ length: 6 }, () => ({ x: 1100, y: 1100 }));

    const triggerCameraShake = (duration: number, intensity: number) => {
      cameraShakeTime = Math.max(cameraShakeTime, duration);
      cameraShakeIntensity = Math.max(cameraShakeIntensity, intensity);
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
      const entityLayer = new Container();
      const slashLayer = new Container();
      const particleLayer = new Container();

      // Rice-paper background + arena border
      const hanjiTex = Texture.from(TextureFactory.getHanjiCanvas());
      const bgTiling = new TilingSprite({
        texture: hanjiTex,
        width: ARENA_WIDTH,
        height: ARENA_HEIGHT,
      });

      const borderGfx = new Graphics();
      borderGfx.rect(40, 40, ARENA_WIDTH - 80, ARENA_HEIGHT - 80);
      borderGfx.stroke({ width: 6, color: 0x1a1817, alpha: 0.75 });
      borderGfx.rect(52, 52, ARENA_WIDTH - 104, ARENA_HEIGHT - 104);
      borderGfx.stroke({ width: 2, color: 0xb81d13, alpha: 0.55 });

      worldContainer.addChild(bgTiling);
      worldContainer.addChild(borderGfx);
      worldContainer.addChild(decalLayer);
      worldContainer.addChild(entityLayer);
      worldContainer.addChild(slashLayer);
      worldContainer.addChild(particleLayer);
      pixiApp.stage.addChild(worldContainer);

      const dynamicGfx = new Graphics();
      entityLayer.addChild(dynamicGfx);

      // Nameless Swordsman (무명 협객) Top-Down Sprite
      const swordsmanTex = Texture.from(TextureFactory.getSwordsmanCanvas());
      const playerSprite = new Sprite(swordsmanTex);
      // Anchor at (72/160, 80/160) = (0.45, 0.5) where the bamboo hat center is drawn
      playerSprite.anchor.set(0.45, 0.5);
      entityLayer.addChild(playerSprite);

      // Foreground graphics above player sprite for crimson blade tip Qi aura
      const playerOverlayGfx = new Graphics();
      entityLayer.addChild(playerOverlayGfx);

      const inkPool = new InkParticlePool(decalLayer, particleLayer, 260, 200);
      const swordTrail = new SwordTrail(slashLayer, 32);

      // Start Wave 1
      const initialStore = useGameStore.getState();
      player.reset(ARENA_WIDTH * 0.5, ARENA_HEIGHT * 0.5, initialStore.maxHp, initialStore.hp);
      for (let i = 0; i < sashTrailA.length; i++) {
        sashTrailA[i].x = player.x;
        sashTrailA[i].y = player.y;
      }
      for (let i = 0; i < sashTrailB.length; i++) {
        sashTrailB[i].x = player.x;
        sashTrailB[i].y = player.y;
      }
      waveSpawner.startWave(1, enemyAI, player, ARENA_WIDTH, ARENA_HEIGHT);
      lastLoadedWave = 1;

      let cameraOffsetX = 0;
      let cameraOffsetY = 0;
      let worldScale = 1.0;

      const onUpdate = (dt: number) => {
        const store = useGameStore.getState();
        if (store.phase !== 'COMBAT') {
          return;
        }

        elapsedTime += dt;

        // Consume mobile touch action button events
        const mobileActions = store.consumeMobileActions();
        if (mobileActions.dash) player.requestDash();
        if (mobileActions.overdrive) player.requestOverdrive();
        player.autoAttackEnabled = store.autoAttack;

        if (cameraShakeTime > 0) {
          cameraShakeTime = Math.max(0, cameraShakeTime - dt);
        }

        // Check if wave changed or game restarted
        if (store.currentWave !== lastLoadedWave) {
          lastLoadedWave = store.currentWave;
          if (store.currentWave === 1 && store.kills === 0) {
            inkPool.clearDecals();
          }
          player.reset(ARENA_WIDTH * 0.5, ARENA_HEIGHT * 0.5, store.maxHp, store.hp);
          for (let i = 0; i < sashTrailA.length; i++) {
            sashTrailA[i].x = player.x;
            sashTrailA[i].y = player.y;
          }
          for (let i = 0; i < sashTrailB.length; i++) {
            sashTrailB[i].x = player.x;
            sashTrailB[i].y = player.y;
          }
          weaponSystem.clearProjectiles();
          waveSpawner.startWave(store.currentWave, enemyAI, player, ARENA_WIDTH, ARENA_HEIGHT);
        }

        player.maxHp = store.maxHp;

        const screenW = pixiApp.screen.width;
        const screenH = pixiApp.screen.height;
        const minDim = Math.min(screenW, screenH);
        worldScale = minDim < 620 ? Math.max(0.68, minDim / 680) : 1.0;

        let shakeX = 0;
        let shakeY = 0;
        if (cameraShakeTime > 0) {
          shakeX = (Math.random() - 0.5) * 2 * cameraShakeIntensity;
          shakeY = (Math.random() - 0.5) * 2 * cameraShakeIntensity;
        }
        cameraOffsetX = screenW * 0.5 - player.x * worldScale + shakeX;
        cameraOffsetY = screenH * 0.5 - player.y * worldScale + shakeY;

        // Find nearest enemy angle for mobile Auto-Aim
        let nearestAngle: number | null = null;
        let minDistSq = 460 * 460;
        for (let i = 0; i < enemyAI.maxEnemies; i++) {
          const e = enemyAI.pool[i];
          if (!e.active) continue;
          const dx = e.x - player.x;
          const dy = e.y - player.y;
          const dSq = dx * dx + dy * dy;
          if (dSq < minDistSq) {
            minDistSq = dSq;
            nearestAngle = Math.atan2(dy, dx);
          }
        }

        player.update(
          dt,
          store.stats.moveSpeedMultiplier,
          store.stats.dashCooldownMultiplier,
          ARENA_WIDTH,
          ARENA_HEIGHT,
          cameraOffsetX,
          cameraOffsetY,
          nearestAngle,
          () => {
            SoundSynth.playDash();
          },
          () => {
            SoundSynth.playJustDodge();
            triggerCameraShake(0.22, 6);
            inkPool.spawnBurst(player.x, player.y, 0xd97724, 24, 0, Math.PI * 2, 120, 360, false);
          }
        );

        // Update flowing Crimson Waist Sash (허리의 붉은 띠) & Blade Tip Crimson Qi Sparks (검끝의 혈빛 검기)
        const cosA = Math.cos(player.facingAngle);
        const sinA = Math.sin(player.facingAngle);
        // Sash knot is at local (-14, +14) relative to center
        const knotX = player.x + -14 * cosA - 14 * sinA;
        const knotY = player.y + -14 * sinA + 14 * cosA;

        sashTrailA[0].x = knotX;
        sashTrailA[0].y = knotY;
        for (let i = 1; i < sashTrailA.length; i++) {
          const prev = sashTrailA[i - 1];
          const curr = sashTrailA[i];
          const windX = -cosA * 4.8 + Math.sin(elapsedTime * 7 + i * 0.9) * 1.6;
          const windY = -sinA * 4.8 + Math.cos(elapsedTime * 7 + i * 0.9) * 1.6;
          curr.x += (prev.x + windX - curr.x) * Math.min(1, dt * 22);
          curr.y += (prev.y + windY - curr.y) * Math.min(1, dt * 22);
        }

        sashTrailB[0].x = knotX;
        sashTrailB[0].y = knotY;
        for (let i = 1; i < sashTrailB.length; i++) {
          const prev = sashTrailB[i - 1];
          const curr = sashTrailB[i];
          const windX = (-cosA - sinA * 0.35) * 4.2 + Math.cos(elapsedTime * 8 + i) * 1.5;
          const windY = (-sinA + cosA * 0.35) * 4.2 + Math.sin(elapsedTime * 8 + i) * 1.5;
          curr.x += (prev.x + windX - curr.x) * Math.min(1, dt * 20);
          curr.y += (prev.y + windY - curr.y) * Math.min(1, dt * 20);
        }

        // Emit subtle crimson/ink Qi droplets from the sword tip (검끝에서 뿜어져 나오는 혈빛 검기)
        bladeQiSparkTimer -= dt;
        if (bladeQiSparkTimer <= 0) {
          bladeQiSparkTimer = 0.055;
          // Sword tip is at local (+76, +2)
          const tipWorldX = player.x + 76 * cosA - 2 * sinA;
          const tipWorldY = player.y + 76 * sinA + 2 * cosA;
          const color = Math.random() < 0.72 ? 0xb81d13 : 0x1a1817;
          inkPool.spawnBurst(
            tipWorldX,
            tipWorldY,
            color,
            1,
            player.facingAngle + Math.PI,
            1.1,
            25,
            75,
            false
          );
        }

        let coinsEarned = 0;
        let killsEarned = 0;

        const handleEnemyKilled = (enemy: { def: { coinDrop: number } }) => {
          coinsEarned += enemy.def.coinDrop;
          killsEarned += 1;
          if (store.stats.vampirism > 0) {
            player.hp = Math.min(player.maxHp, player.hp + store.stats.vampirism);
          }
        };

        const handleSlashVisual = (ev: SlashVisualEvent) => {
          SoundSynth.playSlash();
          swordTrail.spawnSlash(
            ev.x,
            ev.y,
            ev.angle,
            ev.radius,
            ev.arcAngle,
            ev.color,
            ev.duration
          );
        };

        const handleHitVisual = (ev: HitVisualEvent) => {
          SoundSynth.playHit(ev.isCrit);
          inkPool.spawnBurst(ev.x, ev.y, 0xb81d13, 6, ev.angle, Math.PI * 0.55, 80, 260, true);
          inkPool.spawnBurst(ev.x, ev.y, 0x1a1817, 4, ev.angle, Math.PI * 0.7, 60, 200, true);
          if (ev.isKill) {
            inkPool.spawnBurst(ev.x, ev.y, 0xb81d13, 14, ev.angle, Math.PI, 100, 340, true);
          }
        };

        const handleHeavyHitStop = (duration: number) => {
          gameLoop?.triggerHitStop(duration);
          triggerCameraShake(0.12, 5);
        };

        const handleSynergyTriggered = (ev: SynergyBurstEvent) => {
          SoundSynth.playSynergy();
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
          if (ev.rule.id === 'ice_wind_blizzard') {
            swordTrail.spawnSlash(
              ev.x,
              ev.y,
              ev.angle,
              ev.rule.aoeRadius,
              Math.PI * 0.75,
              ev.rule.color,
              0.28
            );
          } else {
            swordTrail.spawnSlash(
              ev.x,
              ev.y,
              0,
              ev.rule.aoeRadius,
              Math.PI * 2,
              ev.rule.color,
              0.25
            );
          }

          useGameStore
            .getState()
            .triggerSynergyBanner(`【 오행상생 】 ${ev.rule.hanja} (${ev.rule.name}) 폭발!`);
          if (synergyBannerTimeout !== null) {
            window.clearTimeout(synergyBannerTimeout);
          }
          synergyBannerTimeout = window.setTimeout(() => {
            useGameStore.getState().triggerSynergyBanner('');
          }, 1200);
        };

        weaponSystem.update(
          dt,
          player,
          store.primaryWeaponId,
          store.equippedSkills,
          store.stats,
          enemyAI,
          grid,
          handleSlashVisual,
          handleHitVisual,
          handleEnemyKilled,
          handleHeavyHitStop,
          handleSynergyTriggered
        );

        enemyAI.update(
          dt,
          player,
          grid,
          () => {
            SoundSynth.playJustDodge();
            gameLoop?.triggerHitStop(0.04);
            triggerCameraShake(0.18, 6);
            useGameStore.getState().triggerJustDodgeBanner();
            inkPool.spawnBurst(player.x, player.y, 0xd97724, 18, 0, Math.PI * 2, 120, 320, false);
          },
          () => {
            SoundSynth.playHit(false);
            gameLoop?.triggerHitStop(0.04);
            triggerCameraShake(0.2, 8);
            inkPool.spawnBurst(player.x, player.y, 0xb81d13, 14, 0, Math.PI * 2, 90, 250, true);
          },
          handleEnemyKilled,
          (bx, by, bradius) => {
            SoundSynth.playSynergy();
            triggerCameraShake(0.2, 7);
            swordTrail.spawnSlash(bx, by, 0, bradius, Math.PI * 2, 0xb81d13, 0.25);
            inkPool.spawnBurst(bx, by, 0xb81d13, 24, 0, Math.PI * 2, 110, 350, true);
          }
        );

        inkPool.update(dt);
        swordTrail.update(dt);

        const waveCleared = waveSpawner.update(dt, enemyAI, player, ARENA_WIDTH, ARENA_HEIGHT);
        const dashRatio = player.dashCooldownRemaining / player.dashCooldownTotal;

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
            1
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
            store.coins + coinsEarned + 25,
            store.kills + killsEarned,
            null,
            0,
            1
          );
          useGameStore.getState().completeWave();
          return;
        }

        hudSyncCounter++;
        if (coinsEarned > 0 || killsEarned > 0 || hudSyncCounter >= 4) {
          hudSyncCounter = 0;
          const boss = waveSpawner.activeBoss;
          const bossActive = boss && boss.active;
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
            bossActive ? boss.maxHp : 1
          );
        }
      };

      const onRender = () => {
        worldContainer.scale.set(worldScale);
        worldContainer.position.set(cameraOffsetX, cameraOffsetY);
        dynamicGfx.clear();
        playerOverlayGfx.clear();

        // 0. Draw Blood Hazard Zones
        for (let i = 0; i < enemyAI.maxHazards; i++) {
          const h = enemyAI.hazardZones[i];
          if (!h.active) continue;

          if (h.delayRemaining > 0) {
            const ratio = 1 - Math.max(0, h.delayRemaining / 1.2);
            dynamicGfx.circle(h.x, h.y, h.radius);
            dynamicGfx.stroke({ width: 2.5, color: 0xb81d13, alpha: 0.8 });
            dynamicGfx.circle(h.x, h.y, h.radius * ratio);
            dynamicGfx.fill({ color: 0xb81d13, alpha: 0.28 });
          } else {
            dynamicGfx.circle(h.x, h.y, h.radius);
            dynamicGfx.fill({ color: 0x8f160e, alpha: 0.42 });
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
            dynamicGfx.stroke({ width: 14, color: 0xb81d13, alpha: 0.35 });
            dynamicGfx.moveTo(enemyAI.bossLaserX, enemyAI.bossLaserY);
            dynamicGfx.lineTo(endX, endY);
            dynamicGfx.stroke({ width: 4, color: 0xfff3e0, alpha: 0.9 });
          }
        }

        // 1. Draw Enemy Telegraph Warning Lines & Enemies
        for (let i = 0; i < enemyAI.maxEnemies; i++) {
          const e = enemyAI.pool[i];
          if (!e.active) continue;

          if (e.state === 'TELEGRAPH') {
            if (e.def.isBomber) {
              dynamicGfx.circle(e.x, e.y, 110);
              dynamicGfx.fill({ color: 0xb81d13, alpha: 0.22 });
              dynamicGfx.stroke({ width: 2, color: 0xe03226, alpha: 0.85 });
            } else if (!e.def.isBloodMage) {
              dynamicGfx.moveTo(e.x, e.y);
              dynamicGfx.lineTo(e.dashTargetX, e.dashTargetY);
              dynamicGfx.stroke({ width: e.def.radius * 1.1, color: 0xb81d13, alpha: 0.28 });

              dynamicGfx.moveTo(e.x, e.y);
              dynamicGfx.lineTo(e.dashTargetX, e.dashTargetY);
              dynamicGfx.stroke({ width: 2.5, color: 0xe03226, alpha: 0.85 });
            }
          }

          if (e.def.id === 'BOSS_BLOOD_LORD') {
            dynamicGfx.circle(e.x, e.y, 95);
            dynamicGfx.stroke({ width: 1.5, color: 0xd97724, alpha: 0.4 });
          }

          const fillColor = e.hitFlashTimer > 0 ? 0xffffff : e.def.color;
          dynamicGfx.circle(e.x, e.y, e.def.radius);
          dynamicGfx.fill({ color: fillColor, alpha: 0.95 });
          dynamicGfx.stroke({
            width: e.def.isBoss ? 4 : 2,
            color: e.def.isBoss ? 0xb81d13 : 0x000000,
          });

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
            dynamicGfx.circle(e.x, e.y, e.def.radius + 5);
            dynamicGfx.stroke({ width: 2.5, color: elemColor, alpha: 0.85 });
          }
          if (e.stunTimer > 0) {
            dynamicGfx.circle(e.x, e.y, e.def.radius + 8);
            dynamicGfx.stroke({ width: 2.5, color: 0xffca3a, alpha: 0.95 });
          }

          if (e.hp < e.maxHp && !e.def.isBoss) {
            const barW = e.def.radius * 2;
            const ratio = Math.max(0, e.hp / e.maxHp);
            dynamicGfx.rect(e.x - barW * 0.5, e.y - e.def.radius - 10, barW, 4);
            dynamicGfx.fill({ color: 0x1a1817, alpha: 0.7 });
            dynamicGfx.rect(e.x - barW * 0.5, e.y - e.def.radius - 10, barW * ratio, 4);
            dynamicGfx.fill({ color: 0xb81d13, alpha: 0.95 });
          }
        }

        // 1.5 Draw Enemy Projectiles
        for (let i = 0; i < enemyAI.maxEnemyProjectiles; i++) {
          const ep = enemyAI.enemyProjectiles[i];
          if (!ep.active) continue;

          dynamicGfx.circle(ep.x, ep.y, ep.radius);
          dynamicGfx.fill({ color: ep.color, alpha: 0.92 });
          dynamicGfx.stroke({ width: 1.5, color: 0x1a1817 });
        }

        // 2. Draw Player Projectiles
        for (let i = 0; i < weaponSystem.maxProjectiles; i++) {
          const p = weaponSystem.projectiles[i];
          if (!p.active) continue;

          dynamicGfx.circle(p.x, p.y, p.radius);
          dynamicGfx.fill({ color: p.color, alpha: 0.9 });
          dynamicGfx.circle(p.x, p.y, p.radius * 0.5);
          dynamicGfx.fill({ color: 0xfff5e4, alpha: 0.95 });
        }

        // 3. Draw Nameless Swordsman (무명 협객: 삿갓, 검은 무복, 붉은 허리띠, 검끝의 혈빛 검기)
        if (player.overdriveRemaining > 0) {
          dynamicGfx.circle(player.x, player.y, 135);
          dynamicGfx.stroke({ width: 2, color: 0xd97724, alpha: 0.45 });
        }
        if (player.justDodgeWindowRemaining > 0) {
          dynamicGfx.circle(player.x, player.y, player.radius + 14);
          dynamicGfx.stroke({ width: 3.5, color: 0xd97724, alpha: 0.95 });
        }

        // Flowing Crimson Waist Sash Ribbons (허리의 붉은 띠 두 가닥이 바람에 흩날리는 연출)
        dynamicGfx.moveTo(sashTrailA[0].x, sashTrailA[0].y);
        for (let i = 1; i < sashTrailA.length; i++) {
          dynamicGfx.lineTo(sashTrailA[i].x, sashTrailA[i].y);
        }
        dynamicGfx.stroke({ width: 5, color: 0xb81d13, alpha: 0.92 });

        dynamicGfx.moveTo(sashTrailB[0].x, sashTrailB[0].y);
        for (let i = 1; i < sashTrailB.length; i++) {
          dynamicGfx.lineTo(sashTrailB[i].x, sashTrailB[i].y);
        }
        dynamicGfx.stroke({ width: 3.5, color: 0xd4261a, alpha: 0.88 });

        // Update Nameless Swordsman Sprite position & rotation
        playerSprite.position.set(player.x, player.y);
        playerSprite.rotation = player.facingAngle;

        // Pulsing Crimson Sword-Tip Qi Flame (검끝에서 타오르는 혈빛 검기 하이라이트)
        const cosA = Math.cos(player.facingAngle);
        const sinA = Math.sin(player.facingAngle);
        const tipWorldX = player.x + 76 * cosA - 2 * sinA;
        const tipWorldY = player.y + 76 * sinA + 2 * cosA;
        const midBladeX = player.x + 44 * cosA + 8 * sinA;
        const midBladeY = player.y + 44 * sinA - 8 * cosA;

        const pulse = 0.75 + Math.sin(elapsedTime * 16) * 0.25;
        playerOverlayGfx.circle(tipWorldX, tipWorldY, 9 * pulse);
        playerOverlayGfx.fill({ color: 0xe03226, alpha: 0.42 * pulse });
        playerOverlayGfx.circle(tipWorldX, tipWorldY, 4 * pulse);
        playerOverlayGfx.fill({ color: 0xfff0ed, alpha: 0.9 });

        // Animated blood-qi tendril curling around the blade tip
        const waveOffset = Math.sin(elapsedTime * 14) * 7;
        const ctrlX = (midBladeX + tipWorldX) * 0.5 - sinA * waveOffset;
        const ctrlY = (midBladeY + tipWorldY) * 0.5 + cosA * waveOffset;
        playerOverlayGfx.moveTo(midBladeX, midBladeY);
        playerOverlayGfx.quadraticCurveTo(ctrlX, ctrlY, tipWorldX, tipWorldY);
        playerOverlayGfx.stroke({ width: 2.5, color: 0xb81d13, alpha: 0.85 });
      };

      gameLoop = new GameLoop(onUpdate, onRender);
      gameLoop.start();
    };

    initPixi();

    const handleKeyDown = (e: KeyboardEvent) => {
      player.onKeyDown(e.code);
      if (e.code === 'Digit1') useGameStore.getState().setPrimaryWeapon('crimson_sword');
      if (e.code === 'Digit2') useGameStore.getState().setPrimaryWeapon('heavy_saber');
      if (e.code === 'Digit3') useGameStore.getState().setPrimaryWeapon('hidden_dagger');
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      player.onKeyUp(e.code);
    };

    const handleMouseMove = (e: MouseEvent) => {
      player.mouseScreenX = e.clientX;
      player.mouseScreenY = e.clientY;
      player.hasMouseMoved = true;
    };

    const handleMouseDown = (e: MouseEvent) => {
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

    return () => {
      destroyed = true;
      if (synergyBannerTimeout !== null) {
        window.clearTimeout(synergyBannerTimeout);
      }
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('mouseup', handleMouseUp);
      window.removeEventListener('contextmenu', handleContextMenu);
      gameLoop?.stop();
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
      <TavernOverlay />
    </div>
  );
};

export default App;
