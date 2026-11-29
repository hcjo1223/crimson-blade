import React, { useEffect, useRef } from 'react';
import { Application, Container, Graphics, TilingSprite } from 'pixi.js';
import { GameLoop } from '@/core/GameLoop';
import { SpatialHashGrid } from '@/core/SpatialHashGrid';
import { TextureFactory } from '@/core/TextureFactory';
import { PlayerController } from '@/systems/PlayerController';
import { EnemyAI } from '@/systems/EnemyAI';
import { WeaponSystem } from '@/systems/WeaponSystem';
import { WaveSpawner } from '@/systems/WaveSpawner';
import { InkParticlePool } from '@/effects/InkParticlePool';
import { SwordTrail } from '@/effects/SwordTrail';
import { useGameStore } from '@/store/useGameStore';
import { CombatHUD } from '@/ui/CombatHUD';
import { TavernOverlay } from '@/ui/TavernOverlay';
import { SynergyRule } from '@/data/martialArts';

const ARENA_WIDTH = 2200;
const ARENA_HEIGHT = 2200;

export const App: React.FC = () => {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const mountEl = containerRef.current;
    if (!mountEl) return;

    let destroyed = false;
    let app: Application | null = null;
    let gameLoop: GameLoop | null = null;

    const player = new PlayerController();
    const enemyAI = new EnemyAI(256);
    const grid = new SpatialHashGrid(ARENA_WIDTH, ARENA_HEIGHT, 120, 32, 256);
    const weaponSystem = new WeaponSystem();
    const waveSpawner = new WaveSpawner();

    let lastLoadedWave = 0;
    let hudSyncCounter = 0;
    let synergyBannerTimeout: number | null = null;

    const initPixi = async () => {
      const pixiApp = new Application();
      await pixiApp.init({
        resizeTo: mountEl,
        backgroundColor: 0xe8dfd1,
        antialias: true,
        autoDensity: true,
        resolution: window.devicePixelRatio || 1,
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
      const hanjiTex = TextureFactory.getHanjiTexture();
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

      const inkPool = new InkParticlePool(decalLayer, particleLayer, 260, 200);
      const swordTrail = new SwordTrail(slashLayer, 28);

      // Start Wave 1
      const initialStore = useGameStore.getState();
      player.reset(ARENA_WIDTH * 0.5, ARENA_HEIGHT * 0.5, initialStore.maxHp, initialStore.hp);
      waveSpawner.startWave(1, enemyAI, player, ARENA_WIDTH, ARENA_HEIGHT);
      lastLoadedWave = 1;

      let cameraOffsetX = 0;
      let cameraOffsetY = 0;

      const onUpdate = (dt: number) => {
        const store = useGameStore.getState();
        if (store.phase !== 'COMBAT') {
          return;
        }

        // Check if wave changed or game restarted
        if (store.currentWave !== lastLoadedWave) {
          lastLoadedWave = store.currentWave;
          if (store.currentWave === 1 && store.kills === 0) {
            inkPool.clearDecals();
          }
          player.reset(ARENA_WIDTH * 0.5, ARENA_HEIGHT * 0.5, store.maxHp, store.hp);
          weaponSystem.clearProjectiles();
          waveSpawner.startWave(store.currentWave, enemyAI, player, ARENA_WIDTH, ARENA_HEIGHT);
        }

        // Sync maxHp & heal changes from tavern
        player.maxHp = store.maxHp;

        const screenW = pixiApp.screen.width;
        const screenH = pixiApp.screen.height;
        cameraOffsetX = screenW * 0.5 - player.x;
        cameraOffsetY = screenH * 0.5 - player.y;

        player.update(
          dt,
          store.stats.moveSpeedMultiplier,
          store.stats.dashCooldownMultiplier,
          ARENA_WIDTH,
          ARENA_HEIGHT,
          cameraOffsetX,
          cameraOffsetY
        );

        let coinsEarned = 0;
        let killsEarned = 0;

        const handleEnemyKilled = (enemy: { def: { coinDrop: number } }) => {
          coinsEarned += enemy.def.coinDrop;
          killsEarned += 1;
          if (store.stats.vampirism > 0) {
            player.hp = Math.min(player.maxHp, player.hp + store.stats.vampirism);
          }
        };

        const handleHeavyHitStop = () => {
          gameLoop?.triggerHitStop(0.032);
        };

        const handleSynergyTriggered = (rule: SynergyRule) => {
          useGameStore.getState().triggerSynergyBanner(`【 오행상생 】 ${rule.hanja} (${rule.name}) 폭발!`);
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
          swordTrail,
          inkPool,
          handleEnemyKilled,
          handleHeavyHitStop,
          handleSynergyTriggered
        );

        enemyAI.update(
          dt,
          player,
          grid,
          () => {
            // Just Dodge (0.15s 흘리기 / 심안 발동)
            gameLoop?.triggerSlowMo(0.45, 0.25);
            useGameStore.getState().triggerJustDodgeBanner();
            inkPool.spawnBurst(player.x, player.y, 0xd97724, 18, 0, Math.PI * 2, 120, 320, false);
          },
          () => {
            // Player took damage
            gameLoop?.triggerHitStop(0.045);
            inkPool.spawnBurst(player.x, player.y, 0xb81d13, 14, 0, Math.PI * 2, 90, 250, true);
          }
        );

        inkPool.update(dt);
        swordTrail.update(dt);

        const waveCleared = waveSpawner.update(dt, enemyAI, player, ARENA_WIDTH, ARENA_HEIGHT);

        if (player.hp <= 0) {
          useGameStore.getState().syncCombatHud(
            0,
            player.maxHp,
            player.qi,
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
        worldContainer.position.set(cameraOffsetX, cameraOffsetY);
        dynamicGfx.clear();

        // 1. Draw Enemy Telegraph Warning Lines & Enemies
        for (let i = 0; i < enemyAI.maxEnemies; i++) {
          const e = enemyAI.pool[i];
          if (!e.active) continue;

          if (e.state === 'TELEGRAPH') {
            dynamicGfx.moveTo(e.x, e.y);
            dynamicGfx.lineTo(e.dashTargetX, e.dashTargetY);
            dynamicGfx.stroke({ width: e.def.radius * 1.1, color: 0xb81d13, alpha: 0.28 });

            dynamicGfx.moveTo(e.x, e.y);
            dynamicGfx.lineTo(e.dashTargetX, e.dashTargetY);
            dynamicGfx.stroke({ width: 2.5, color: 0xe03226, alpha: 0.85 });
          }

          // Enemy body (ink silhouette)
          const fillColor = e.hitFlashTimer > 0 ? 0xffffff : e.def.color;
          dynamicGfx.circle(e.x, e.y, e.def.radius);
          dynamicGfx.fill({ color: fillColor, alpha: 0.95 });
          dynamicGfx.stroke({
            width: e.def.isBoss ? 4 : 2,
            color: e.def.isBoss ? 0xb81d13 : 0x000000,
          });

          // Elemental status aura ring on enemy
          if (e.appliedElement !== 'NONE') {
            const elemColor =
              e.appliedElement === 'FIRE'
                ? 0xd94814
                : e.appliedElement === 'WIND'
                ? 0x3b7a57
                : e.appliedElement === 'ICE'
                ? 0x2b5b84
                : 0x9b5de5;
            dynamicGfx.circle(e.x, e.y, e.def.radius + 5);
            dynamicGfx.stroke({ width: 2.5, color: elemColor, alpha: 0.85 });
          }

          // Mini HP bar above hurt enemies
          if (e.hp < e.maxHp && !e.def.isBoss) {
            const barW = e.def.radius * 2;
            const ratio = Math.max(0, e.hp / e.maxHp);
            dynamicGfx.rect(e.x - barW * 0.5, e.y - e.def.radius - 10, barW, 4);
            dynamicGfx.fill({ color: 0x1a1817, alpha: 0.7 });
            dynamicGfx.rect(e.x - barW * 0.5, e.y - e.def.radius - 10, barW * ratio, 4);
            dynamicGfx.fill({ color: 0xb81d13, alpha: 0.95 });
          }
        }

        // 2. Draw Auxiliary Martial Art Projectiles
        for (let i = 0; i < weaponSystem.maxProjectiles; i++) {
          const p = weaponSystem.projectiles[i];
          if (!p.active) continue;

          dynamicGfx.circle(p.x, p.y, p.radius);
          dynamicGfx.fill({ color: p.color, alpha: 0.9 });
          dynamicGfx.circle(p.x, p.y, p.radius * 0.5);
          dynamicGfx.fill({ color: 0xfff5e4, alpha: 0.95 });
        }

        // 3. Draw Player (Swordsman in Ink & Crimson Cloak)
        if (player.justDodgeWindowRemaining > 0 || player.empoweredNextStrike) {
          dynamicGfx.circle(player.x, player.y, player.radius + 10);
          dynamicGfx.stroke({ width: 3, color: 0xd97724, alpha: 0.9 });
        }

        // Bamboo hat / Swordsman silhouette
        dynamicGfx.circle(player.x, player.y, player.radius);
        dynamicGfx.fill({ color: 0x1a1817 });
        dynamicGfx.stroke({ width: 3, color: 0xb81d13 });

        // Facing blade indicator
        const tipX = player.x + Math.cos(player.facingAngle) * (player.radius + 16);
        const tipY = player.y + Math.sin(player.facingAngle) * (player.radius + 16);
        dynamicGfx.moveTo(player.x, player.y);
        dynamicGfx.lineTo(tipX, tipY);
        dynamicGfx.stroke({ width: 3.5, color: 0xb81d13 });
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
    };

    const handleMouseDown = (e: MouseEvent) => {
      if (e.button === 0) {
        player.isMouseDown = true;
      }
    };

    const handleMouseUp = (e: MouseEvent) => {
      if (e.button === 0) {
        player.isMouseDown = false;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('mouseup', handleMouseUp);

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
      gameLoop?.stop();
      if (app) {
        app.destroy(true);
      }
    };
  }, []);

  return (
    <div className="app-root">
      <div ref={containerRef} className="game-canvas-container" />
      <CombatHUD />
      <TavernOverlay />
    </div>
  );
};

export default App;
