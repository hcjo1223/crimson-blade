// 무공 이펙트 미리보기 (dev only — the production build bundles index.html only).
// `npm run dev` → /fx-preview.html?scale=0.51, then in the console e.g. __fx.plum(3) / __fx.line(3) / __fx.taiji(3) / __fx.volley(3) / __fx.nova(3) / __fx.sky(3) / __fx.fist(3) / __fx.swords(3) / __fx.palm(3);
// __fx.step(0.2) advances the simulation.
import { Application, Container, Texture, TilingSprite } from 'pixi.js';
import { TextureFactory } from '@/core/TextureFactory';
import { MartialArtFX, type ProjectileRenderView } from '@/effects/MartialArtFX';
import { SwordsmanAnimator } from '@/effects/SwordsmanAnimator';
import { AUXILIARY_SKILLS, PARRY_TIMING_RULES, PRIMARY_WEAPONS, SYNERGY_RULES, type AuxiliarySkillDef, type ElementType, type SynergyId } from '@/data/martialArts';
import { OverdriveFX } from '@/effects/OverdriveFX';
import { SwordTrail } from '@/effects/SwordTrail';
import { InkParticlePool } from '@/effects/InkParticlePool';
import type { StatusRenderView } from '@/effects/MartialArtFX';
import { EnemyAnimator, type EnemyRenderView } from '@/effects/EnemyAnimator';
import { ENEMY_DEFS, type EnemyArchetypeId } from '@/data/enemies';

const app = new Application();
await app.init({ resizeTo: document.getElementById('m')!, backgroundColor: 0xe8dfd1, antialias: true, resolution: 2, autoDensity: true });
document.getElementById('m')!.appendChild(app.canvas);
app.ticker.stop();
const world = new Container();
const scale = Number(new URLSearchParams(location.search).get('scale') ?? 0.51);
world.scale.set(scale);
app.stage.addChild(world);
world.addChild(new TilingSprite({ texture: Texture.from(TextureFactory.getHanjiCanvas()), width: 2000, height: 2000 }));
const ground = new Container();
const ents = new Container();
const top = new Container();
world.addChild(ground, ents, top);
const W = app.screen.width / scale;
const H = app.screen.height / scale;
const cx = W / 2;
const cy = H / 2;

// the real hero and real enemy sprites (each takes a white hit flash when an effect strikes it)
const heroX = cx - 90;
const heroY = cy + 40;
ents.sortableChildren = true;
const hero = new SwordsmanAnimator(ents, ground);
hero.root.zIndex = heroY;
const FOE_TYPES: EnemyArchetypeId[] = ['ENM_THUG', 'ENM_ASSASSIN', 'ENM_SHIELD', 'ENM_ARCHER', 'ENM_MAGE'];
const foes = [[20, -10], [60, 30], [-10, 40], [40, -50], [140, 10]].map(([dx, dy]) => ({ x: cx + dx, y: cy + dy }));
const foeViews: EnemyRenderView[] = foes.map((f, i) => {
  const def = ENEMY_DEFS[FOE_TYPES[i]];
  return {
    active: true, x: f.x, y: f.y, hp: 1, facingAngle: Math.atan2(heroY - f.y, heroX - f.x), state: 'CHASE' as const,
    stateTimer: 0, hitFlashTimer: 0, stunTimer: 0, def,
  };
});
const enemies = new EnemyAnimator(ents, foeViews.length);
enemies.prepare(FOE_TYPES);
/** an effect struck near a foe: the sprite flinches with its white flash, as when EnemyAI registers a hit */
const flashFoeAt = (x: number, y: number) => {
  for (const v of foeViews) if (Math.hypot(v.x - x, v.y - y) <= 24) v.hitFlashTimer = 0.12;
};
const stepFoes = (dt: number) => {
  for (const v of foeViews) {
    v.hitFlashTimer = Math.max(0, v.hitFlashTimer - dt);
    v.stunTimer = Math.max(0, v.stunTimer - dt);
  }
  enemies.update(dt, foeViews);
};

const fx = new MartialArtFX(ground, top, 180);
const realSpawnHit = fx.spawnHit.bind(fx);
fx.spawnHit = ((x: number, y: number, ...rest: unknown[]) => {
  flashFoeAt(x, y);
  return (realSpawnHit as (...a: unknown[]) => void)(x, y, ...rest);
}) as typeof fx.spawnHit;
// the rest of the combat FX stack, wired as App.tsx does (ink splats, brush trails, parry / overdrive brushwork)
const ink = new InkParticlePool(ground, top, 260, 200);
const trail = new SwordTrail(top, 32);
const od = new OverdriveFX(top);
let weapon = 'saber';
let odLeft = 0;
let statusFoes: readonly StatusRenderView[] = [];
fx.prepare(['FLAME_LOTUS', 'WIND_CRESCENT', 'WHIRLWIND', 'POISON_NEEDLE', 'FROST_NOVA', 'LIGHTNING_BOLT', 'THUNDER_ORB', 'INK_SWORD', 'FIREBALL', 'IMPERIAL_CHAIN', 'CROSSBOW_BOLT', 'BLOOD_SEAL', 'FROST_LOTUS'], ['BURN', 'WIND', 'CHILL', 'THUNDER']);
const skill = (id: string): AuxiliarySkillDef => AUXILIARY_SKILLS.find((d) => d.id === id)!;
const starRange = (star: number) => (star === 3 ? 1.38 : star === 2 ? 1.15 : 1);

// minimal projectile sim: straight flight, pierce everything, a hit visual per foe passed
type Proj = ProjectileRenderView & { life: number; hit: Set<number>; element: ElementType; home?: number; homeX?: number; homeY?: number; freeze?: boolean; orbitA?: number; orbitR?: number; steerIdx?: number; steerT?: number; speed?: number; pierce?: number; pool?: number; stomp?: number; blast?: number };
const pools: { x: number; y: number; r: number; life: number; tick: number }[] = [];
const projs: Proj[] = [];
const none: never[] = [];
// repeating cast (auras recast on cooldown while the previous one is still fading)
let guard = 0;
let repeat: null | { every: number; next: number; cast: () => void } = null;

const simStep = (dt: number) => {
  for (const z of pools) {
    if (z.life <= 0) continue;
    z.life -= dt;
    z.tick -= dt;
    if (z.tick <= 0) { z.tick = 0.4; fx.spawnEffect('POOL_TICK', z.x, z.y, 0, 0, z.r); }
  }
  if (repeat) {
    repeat.next -= dt;
    if (repeat.next <= 0) {
      repeat.next += repeat.every;
      repeat.cast();
    }
  }
  for (const p of projs) {
    if (!p.active) continue;
    if (p.pool !== undefined) {
      // 혈천파쇄권 lob: flies over everything, opens a pool where it lands
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.age += dt;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        fx.spawnEffect('ORB_BLAST', p.x, p.y, 1, 0, p.pool * 0.85);
        fx.spawnEffect('POOL', p.x, p.y, 2.2, Math.atan2(p.vy, p.vx), p.pool);
        pools.push({ x: p.x, y: p.y, r: p.pool, life: 2.2, tick: 0.4 });
      }
      continue;
    }
    if (p.fx === 'BLOOD_SEAL') {
      // 혈마강시진 jiangshi (mirrors WeaponSystem.stepJiangshi): rise, then hop at the nearest foe and stomp
      p.age += dt;
      if (p.arcU < 0) {
        p.arcU += dt / 0.34;
        if (p.arcU < 0) continue;
        p.arcU = 0;
        let best = Infinity, tx = p.x + p.vx * 30, ty = p.y + p.vy * 30;
        // the dummies here do not get shoved away as in the game, so skip the ones already stomped
        foes.forEach((f, i) => { const d = Math.hypot(f.x - p.x, f.y - p.y); if (!p.hit.has(i) && d < best) { best = d; tx = f.x; ty = f.y; } });
        const d = Math.hypot(tx - p.x, ty - p.y) || 1;
        const hop = Math.min(92, d);
        p.vx = ((tx - p.x) / d) * hop / 0.34;
        p.vy = ((ty - p.y) / d) * hop / 0.34;
      }
      p.arcU += dt / 0.34;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.arcU >= 1) {
        p.arcU = -0.12 / 0.34;
        fx.spawnEffect('STOMP', p.x, p.y, p.star, 0, p.stomp!);
        foes.forEach((f, i) => { if (Math.hypot(f.x - p.x, f.y - p.y) <= p.stomp! + 16) { p.hit.add(i); fx.spawnHit(f.x, f.y, Math.atan2(f.y - p.y, f.x - p.x), 'BURN', false); } });
        const sp = Math.hypot(p.vx, p.vy) || 1;
        p.vx = (p.vx / sp) * 0.001;
        p.vy = (p.vy / sp) * 0.001;
        if (--p.pierce! <= 0) {
          p.active = false;
          fx.spawnCast('BLOOD_SEAL', p.x, p.y, 0, p.blast!, 2, p.color, p.accentColor, 0.45);
          for (const f of foes) if (Math.hypot(f.x - p.x, f.y - p.y) <= p.blast! + 16) fx.spawnHit(f.x, f.y, Math.atan2(f.y - p.y, f.x - p.x), 'BURN', false);
        }
      }
      continue;
    }
    if (p.orbitT > 0) {
      // 어검술: circle the hero, then launch at the nearest foe (mirrors WeaponSystem's orbit + launchOrbitSword)
      p.orbitT -= dt;
      p.age += dt;
      p.orbitA! += 5.2 * dt;
      p.x = heroX + Math.cos(p.orbitA!) * p.orbitR!;
      p.y = heroY - 18 + Math.sin(p.orbitA!) * p.orbitR! * 0.55;
      p.vx = -Math.sin(p.orbitA!);
      p.vy = Math.cos(p.orbitA!) * 0.55;
      if (p.orbitT <= 0) {
        // leave along the tangent at orbit speed, then bend toward the nearest foe (WeaponSystem.steerSword)
        let best = Infinity, tgt = -1;
        foes.forEach((f, i) => { const d = Math.hypot(f.x - p.x, f.y - p.y); if (d < best) { best = d; tgt = i; } });
        const tl = Math.hypot(p.vx, p.vy) || 1;
        p.vx = (p.vx / tl) * 5.2 * p.orbitR!;
        p.vy = (p.vy / tl) * 5.2 * p.orbitR!;
        p.steerIdx = tgt;
        p.steerT = 0.42;
      }
      continue;
    }
    if (p.steerT !== undefined && p.steerT > 0) {
      p.steerT -= dt;
      const f = p.steerIdx! >= 0 ? foes[p.steerIdx!] : undefined;
      const cur = Math.atan2(p.vy, p.vx);
      const want = f ? Math.atan2(f.y - p.y, f.x - p.x) : cur;
      let diff = want - cur;
      if (diff > Math.PI) diff -= Math.PI * 2;
      else if (diff < -Math.PI) diff += Math.PI * 2;
      const a = cur + Math.max(-11 * dt, Math.min(11 * dt, diff));
      let sp = Math.hypot(p.vx, p.vy);
      sp += (p.speed! - sp) * Math.min(1, 7 * dt);
      if (p.steerT <= 0) sp = p.speed!;
      p.vx = Math.cos(a) * sp;
      p.vy = Math.sin(a) * sp;
    }
    if (p.home !== undefined) {
      // 만천화우 thrown needle: steer at its foe (or its spot on the floor) and land (WeaponSystem.stepThrownNeedle)
      const f = p.home >= 0 ? foes[p.home] : { x: p.homeX!, y: p.homeY! };
      const sp = Math.hypot(p.vx, p.vy);
      p.age += dt;
      const d = Math.hypot(f.x - p.x, f.y - p.y);
      if (d > sp * dt) {
        p.vx = ((f.x - p.x) / d) * sp;
        p.vy = ((f.y - p.y) / d) * sp;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        const flown = p.age * sp;
        p.arcU = flown / (flown + d - sp * dt);
      } else {
        p.active = false;
        const struck = p.home >= 0 ? f : foes.find((e) => Math.hypot(e.x - f.x, e.y - f.y) <= 22 + 16);
        if (struck) {
          fx.spawnHit(struck.x, struck.y, Math.atan2(p.vy, p.vx), p.element, false, p.fx);
          fx.spawnEffect('VENOM', struck.x, struck.y, p.freeze ? 1 : 0, 0, 16);
        } else fx.spawnEffect('VENOM', f.x, f.y, 0, 0, 12);
      }
      continue;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.age += dt;
    p.life -= dt;
    if (p.life <= 0) {
      p.active = false;
      // 천잠빙화검 ★3 finisher flowers end in a frost blast (WeaponSystem.endProjectile → blastAt CHILL)
      if (p.blast && p.fx === 'FROST_LOTUS') fx.spawnEffect('ORB_BLAST', p.x, p.y, 2, 0, p.blast);
    }
    foes.forEach((f, i) => {
      if (p.hit.has(i) || Math.hypot(f.x - p.x, f.y - p.y) > 16 + p.radius) return;
      p.hit.add(i);
      const hitFx = p.fx === 'INK_SWORD' || p.fx === 'WIND_CRESCENT' || p.fx === 'CROSSBOW_BOLT' || p.fx === 'GOLD_DRAGON' ? p.fx : null;
      fx.spawnHit(f.x, f.y, Math.atan2(p.vy, p.vx), p.element, false, hitFx);
      if (p.pierce !== undefined && --p.pierce <= 0) p.active = false;
    });
  }
};

(window as any).__fx = {
  /** 이십사수매화검법 (FINISHER_BURST) */
  plum(star: 1 | 2 | 3, echo = false) {
    const def = skill('fire_lotus');
    const r = def.range * starRange(star) * (echo ? 1.25 : 1);
    fx.spawnCast('FLAME_LOTUS', cx + 30, cy, -0.3, r, star, def.color, def.accentColor, 0, echo);
    fx.spawnEffect('PLUM', cx + 30, cy, star === 3 ? 1 : 0, 0, r);
  },
  /** 무영쾌검·일섬 (MOVE_LINE): ★2 two parallel flashes, ★3 a cross of four */
  line(star: 1 | 2 | 3, angle = -0.12) {
    const def = skill('wind_blade');
    const dirs = star === 3 ? 4 : 1;
    const per = star === 2 ? 2 : 1;
    fx.spawnCast('WIND_CRESCENT', heroX, heroY, angle, 12, star, def.color, def.accentColor);
    for (let d = 0; d < dirs; d++)
      for (let c = 0; c < per; c++) {
        const a = angle + d * (Math.PI / 2) + (c - (per - 1) * 0.5) * 0.09;
        projs.push({
          active: true, x: heroX, y: heroY, vx: Math.cos(a) * def.projectileSpeed, vy: Math.sin(a) * def.projectileSpeed,
          radius: star === 3 ? 16 : 12, color: def.color, accentColor: def.accentColor, fx: def.fx, star, age: 0,
          seed: Math.random(), life: def.range / def.projectileSpeed, hit: new Set<number>(), element: def.element,
          arcD0: 0, arcU: 0, orbitT: 0,
        });
      }
  },
  /** 만천화우 (DISTINCT_VOLLEY): needles thrown up and poured onto distinct foes (nearest first); ★3 six that paralyse */
  volley(star: 1 | 2 | 3) {
    const def = skill('ice_needle');
    const n = star === 3 ? def.evo!.count3! : def.count + (star === 2 ? 1 : 0);
    const order = foes.map((_, i) => i).sort((a, b) => Math.hypot(foes[a].x - heroX, foes[a].y - heroY) - Math.hypot(foes[b].x - heroX, foes[b].y - heroY));
    const first = foes[order[0]];
    fx.spawnCast(def.fx, heroX, heroY, Math.atan2(first.y - heroY, first.x - heroX), star === 3 ? 13 : 10, star, def.color, def.accentColor);
    // the first needle drops onto the nearest foe, the rest rain down on the floor round it (WeaponSystem.castVolley)
    const spread = star === 3 ? 110 : 85;
    for (let c = 0; c < n; c++) {
      let hx = first.x;
      let hy = first.y;
      if (c > 0) {
        const a = Math.random() * Math.PI * 2;
        const r = spread * Math.sqrt(0.08 + 0.92 * Math.random());
        hx += Math.cos(a) * r;
        hy += Math.sin(a) * r * 0.75;
      }
      const a = Math.atan2(hy - heroY, hx - heroX);
      const sp = def.projectileSpeed * (1 - c * 0.035);
      projs.push({
        active: true, x: heroX, y: heroY, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        radius: star === 3 ? 13 : 10, color: def.color, accentColor: def.accentColor, fx: def.fx, star, age: 0,
        seed: Math.random(), life: 3, hit: new Set<number>(), element: def.element,
        home: c === 0 ? order[0] : -1, homeX: hx, homeY: hy, freeze: star === 3, arcD0: Math.hypot(hx - heroX, hy - heroY), arcU: 0, orbitT: 0,
      });
    }
  },
  /** 현무빙갑 (REACTIVE_NOVA): shell bursts into a frost wave; ★3 roots foes in range and raises the 3 s guard */
  nova(star: 1 | 2 | 3) {
    const def = skill('ice_prison');
    const r = def.range * starRange(star);
    fx.spawnCast(def.fx, heroX, heroY, 0, r, star, def.color, def.accentColor);
    for (const f of foes) {
      if (Math.hypot(f.x - heroX, f.y - heroY) > r) continue;
      fx.spawnHit(f.x, f.y, Math.atan2(f.y - heroY, f.x - heroX), 'CHILL', false);
      if (star === 3) fx.spawnEffect('ROOT', f.x, f.y, def.evo!.root3!, 0, 16);
    }
    if (star === 3) guard = def.evo!.guardDuration3!;
  },
  /** 혈천파쇄권 (LOB_POOL): a palm thrown at the densest foe (★3: two more meteors round it, staggered) */
  palm(star: 1 | 2 | 3) {
    const def = skill('fire_palm');
    const evo = def.evo!;
    const poolR = star === 3 ? evo.poolRadius3! : evo.poolRadius!;
    const c = foes[0];
    const meteors = star === 3 ? evo.meteors3! : 1;
    for (let m = 0; m < meteors; m++) {
      let tx = c.x, ty = c.y;
      if (m > 0) { const a = (m / (meteors - 1)) * Math.PI * 2 + 0.6; tx += Math.cos(a) * poolR * 0.9; ty += Math.sin(a) * poolR * 0.9; }
      const dist = Math.max(20, Math.hypot(tx - heroX, ty - heroY));
      const ang = Math.atan2(ty - heroY, tx - heroX);
      if (m === 0) fx.spawnCast(def.fx, heroX, heroY, ang, 13, star, def.color, def.accentColor);
      const life = dist / def.projectileSpeed + m * 0.12;
      projs.push({
        active: true, x: heroX, y: heroY, vx: Math.cos(ang) * def.projectileSpeed, vy: Math.sin(ang) * def.projectileSpeed,
        radius: star === 3 ? 15 : 12, color: def.color, accentColor: def.accentColor, fx: def.fx, star, age: 0,
        seed: Math.random(), life, hit: new Set<number>(), element: def.element,
        arcD0: life * def.projectileSpeed, arcU: 0, orbitT: 0, pool: poolR,
      });
    }
  },
  /** 어검술·묵룡 (ORBIT_SWORDS): swords circle the hero, then launch one by one at the nearest foe */
  swords(star: 1 | 2 | 3) {
    const def = skill('ink_shadow');
    const evo = def.evo!;
    const n = star === 3 ? evo.count3! : def.count + (star === 2 ? 1 : 0);
    const r = evo.orbitRadius! * (star === 3 ? 1.25 : 1);
    fx.spawnCast(def.fx, heroX, heroY, 0.3, star === 3 ? 14 : 11, star, def.color, def.accentColor);
    for (let k = 0; k < n; k++) {
      const a = 0.3 + (k / n) * Math.PI * 2;
      projs.push({
        active: true, x: heroX + Math.cos(a) * r, y: heroY - 18 + Math.sin(a) * r * 0.55, vx: 0, vy: 0,
        radius: star === 3 ? 14 : 11, color: def.color, accentColor: def.accentColor, fx: def.fx, star, age: 0,
        seed: Math.random(), life: def.range / def.projectileSpeed + evo.orbitTime! + k * 0.07, hit: new Set<number>(), element: def.element,
        arcD0: 0, arcU: 0, orbitT: evo.orbitTime! + k * 0.07, orbitA: a, orbitR: r, speed: def.projectileSpeed,
        pierce: star === 3 ? 99 : evo.basePierce! + (star === 2 ? 1 : 0),
      });
    }
  },
  /** 백보신권·뇌전 (CHAIN): punch into the nearest foe, then hop to the nearest unhit (★3: 7 hops + blue blast) */
  fist(star: 1 | 2 | 3) {
    const def = skill('lightning_chain');
    const evo = def.evo!;
    const hops = star === 3 ? evo.jumps3! : evo.jumps! + (star === 2 ? 1 : 0);
    let cx = heroX, cy = heroY - 20;
    const hit = new Set<number>();
    for (let h = 0; h < hops; h++) {
      const r = h === 0 ? def.range : evo.chainRange!;
      let best = -1, bd = r;
      foes.forEach((f, i) => { const d = Math.hypot(f.x - cx, f.y - cy); if (!hit.has(i) && d < bd) { bd = d; best = i; } });
      if (best < 0) break;
      hit.add(best);
      const f = foes[best];
      if (h === 0) fx.spawnCast(def.fx, heroX, heroY, Math.atan2(f.y - cy, f.x - cx), 10, star, def.color, def.accentColor);
      fx.spawnEffect('CHAIN', cx, cy, f.x, f.y, h === 0 ? 1 : 2);
      fx.spawnHit(f.x, f.y, Math.atan2(f.y - cy, f.x - cx), 'THUNDER', false, 'THUNDER_ORB');
      cx = f.x; cy = f.y;
    }
    if (star === 3) fx.spawnEffect('ORB_BLAST', cx, cy, 0, 0, evo.blastRadius3!);
  },
  /** 구천뇌격 (SKY_STRIKE): bolts on the nearest foes (★2 two, ★3 three), ★3 each forking to three more */
  sky(star: 1 | 2 | 3) {
    const def = skill('lightning_step');
    const n = star === 3 ? 3 : star === 2 ? 2 : 1;
    const order = foes.map((_, i) => i).sort((a, b) => Math.hypot(foes[a].x - heroX, foes[a].y - heroY) - Math.hypot(foes[b].x - heroX, foes[b].y - heroY));
    for (let t = 0; t < n; t++) {
      const f = foes[order[t]];
      fx.spawnEffect('SKY_BOLT', f.x + 30, f.y - 300, f.x, f.y, 16);
      fx.spawnHit(f.x, f.y, Math.PI / 2, 'THUNDER', false);
      if (star === 3) for (const o of foes) if (o !== f && Math.hypot(o.x - f.x, o.y - f.y) < 170) fx.spawnEffect('CHAIN', f.x, f.y, o.x, o.y, 0);
    }
    fx.spawnCast(def.fx, heroX, heroY, -Math.PI / 2, 0, star, def.color, def.accentColor);
  },
  /** 태극혜검진 (AURA): recast on its real cooldown, each cast lingering for its 4 ticks; ★3 deflects a few shots */
  taiji(star: 1 | 2 | 3) {
    const def = skill('wind_vortex');
    const r = def.range * starRange(star);
    const evo = def.evo!;
    const dur = (evo.ticks ?? 1) * (evo.tickInterval ?? 0) + 0.2;
    const cast = () => {
      fx.spawnCast('WHIRLWIND', heroX, heroY, 0, r, star, def.color, def.accentColor, dur);
      for (const f of foes) if (Math.hypot(f.x - heroX, f.y - heroY) <= r) fx.spawnHit(f.x, f.y, Math.atan2(f.y - heroY, f.x - heroX), 'WIND', false);
      if (star === 3) for (let k = 0; k < 2; k++) fx.spawnEffect('DEFLECT', heroX + (Math.random() - 0.5) * r, heroY + (Math.random() - 0.5) * r * 0.6, 0, 0, 22);
    };
    cast();
    repeat = { every: def.cooldown / (star === 3 ? 1.35 : star === 2 ? 1.15 : 1), next: 0, cast };
    repeat.next = repeat.every;
  },
  /** clears every effect and repeating cast, for a clean capture */
  reset() {
    repeat = null;
    projs.length = 0;
    pools.length = 0;
    guard = 0;
    odLeft = 0;
    statusFoes = [];
    for (const v of foeViews) { v.hitFlashTimer = 0; v.stunTimer = 0; v.statusEffect = 'NONE'; }
    fx.clear();
    od.clear();
    ink.clearDecals();
    (window as any).__fx.step(1.5);
    fx.clear();
    od.clear();
  },
  /** 주무기 연타 1타 (step 0 · 1 · 2 = 3타 마무리), as App.handleSlashVisual + the hits WeaponSystem reports */
  primary(w: string, step: 0 | 1 | 2) {
    weapon = w;
    const def = PRIMARY_WEAPONS[w];
    hero.setWeapon(def.heroStyle);
    const a = Math.atan2(foes[0].y - heroY, foes[0].x - heroX);
    hero.triggerSlash(a, step);
    fx.spawnSlash('PRIMARY', w, heroX, heroY, a, def.range, step);
    for (const f of foes) {
      const d = Math.hypot(f.x - heroX, f.y - heroY);
      const da = Math.abs(Math.atan2(Math.sin(Math.atan2(f.y - heroY, f.x - heroX) - a), Math.cos(Math.atan2(f.y - heroY, f.x - heroX) - a)));
      if (d > def.range || da > def.arcAngle / 2) continue;
      const ha = Math.atan2(f.y - heroY, f.x - heroX);
      fx.spawnHit(f.x, f.y, ha, 'NONE', step === 2);
      ink.spawnBurst(f.x, f.y, 0xb81d13, 6, ha, Math.PI * 0.55, 80, 260, true);
      ink.spawnBurst(f.x, f.y, 0x1a1817, 4, ha, Math.PI * 0.7, 60, 200, true);
    }
  },
  /** 1박자 패링 성공 (App.handleJustDodge + the COUNTER slash; the DOM 破招 flash is not drawn here) */
  parry(w: string, aim?: number) {
    weapon = w;
    hero.setWeapon(PRIMARY_WEAPONS[w].heroStyle);
    const a = aim ?? Math.atan2(foes[0].y - heroY, foes[0].x - heroX);
    hero.triggerSlash(a, 2);
    fx.spawnWeaponParry(w, heroX, heroY, a);
    ink.spawnBurst(heroX, heroY, 0xffca3a, 24, 0, Math.PI * 2, 140, 380, false);
    ink.spawnBurst(heroX, heroY, 0xd91c12, 12, 0, Math.PI * 2, 110, 300, false);
    void PARRY_TIMING_RULES;
  },
  /** 2박자 파갑 일섬 (App.handleSlashVisual ARMOR_BREAK) */
  armorBreak(w: string, aim?: number) {
    weapon = w;
    const def = PRIMARY_WEAPONS[w];
    hero.setWeapon(def.heroStyle);
    const a = aim ?? Math.atan2(foes[0].y - heroY, foes[0].x - heroX);
    const reach = def.range * PARRY_TIMING_RULES.armorBreakRangeMult;
    const arc = Math.min(Math.PI * 1.35, def.arcAngle * 1.35);
    hero.triggerSlash(a, 2);
    fx.spawnArmorBreak(w, heroX, heroY, a, reach);
    ink.spawnBurst(heroX, heroY, 0xd91c12, 16, a, arc * 0.7, 150, 420, true);
    for (const f of foes) fx.spawnHit(f.x, f.y, Math.atan2(f.y - heroY, f.x - heroX), 'NONE', true);
  },
  /** 심법 개방: activation seal + the 0.095 s 360° flurry (App: martialFx.spawnAwaken, AURA slashes) */
  overdrive(w: string) {
    weapon = w;
    hero.setWeapon(PRIMARY_WEAPONS[w].heroStyle);
    fx.spawnAwaken(w, heroX, heroY);
    odLeft = 5;
    const radius = w === 'spear' ? 166 : w === 'fist' ? 138 : 148;
    let k = 0;
    const cast = () => {
      if (odLeft <= 0) return;
      k++;
      const f = foes[k % foes.length];
      const a = k % 3 === 0 ? k * 2.39996 : Math.atan2(f.y - heroY, f.x - heroX);
      fx.spawnSlash('PRIMARY', w, heroX, heroY, a, radius * 0.92, k % 3);
    };
    cast();
    repeat = { every: 0.095, next: 0.095, cast };
  },
  /** 금의포박쇄 (CHAIN_WHIRL): steel chains whirl round the hero, batting the foes in reach every tick (★3 red-hot) */
  chain(star: 1 | 2 | 3) {
    const def = skill('imperial_chain');
    const evo = def.evo!;
    const strands = star === 3 ? evo.count3! : def.count;
    const R = def.range * starRange(star);
    fx.spawnCast(def.fx, heroX, heroY, strands, R, star, def.color, def.accentColor, evo.whirlTime!);
    let left = Math.round(evo.whirlTime! / evo.tickInterval!);
    const tick = () => {
      for (const f of foes) {
        if (Math.hypot(f.x - heroX, f.y - heroY) > R + 16) continue;
        fx.spawnHit(f.x, f.y, Math.atan2(f.y - heroY, f.x - heroX), 'CHILL', false, 'IMPERIAL_CHAIN');
      }
      if (--left <= 0) repeat = null;
    };
    repeat = { every: evo.tickInterval!, next: 0.05, cast: tick };
  },
  /** 어림파진창 (RAPID_VOLLEY): a burst of piercing bolts along the facing; ★3 the last bolt bursts */
  crossbow(star: 1 | 2 | 3) {
    const def = skill('imperial_crossbow');
    const evo = def.evo!;
    const total = star === 3 ? evo.count3! : def.count;
    const base = Math.atan2(foes[0].y - heroY, foes[0].x - heroX);
    fx.spawnCast(def.fx, heroX, heroY, base, 14, star, def.color, def.accentColor);
    let i = 0;
    const fire = () => {
      if (i > total || (i === total && star !== 3)) { repeat = null; return; }
      if (i === total) {
        // ★3: the golden dragon (WeaponSystem.fireGoldDragon)
        const sp = evo.dragonSpeed3!;
        fx.spawnCast(def.fx, heroX, heroY, base, -1, star, def.color, def.accentColor);
        projs.push({
          active: true, x: heroX, y: heroY, vx: Math.cos(base) * sp, vy: Math.sin(base) * sp,
          radius: evo.dragonRadius3!, color: def.color, accentColor: def.accentColor, fx: 'GOLD_DRAGON', star, age: 0,
          seed: Math.random(), life: (def.range * 1.1) / sp, hit: new Set<number>(), element: def.element,
          arcD0: 0, arcU: 0, orbitT: 0, pierce: 99,
        });
        i++;
        return;
      }
      const a = base + (i === 1 ? -0.035 : i === 2 ? 0.035 : 0);
      projs.push({
        active: true, x: heroX, y: heroY, vx: Math.cos(a) * def.projectileSpeed, vy: Math.sin(a) * def.projectileSpeed,
        radius: 11, color: def.color, accentColor: def.accentColor, fx: def.fx, star, age: 0,
        seed: Math.random(), life: def.range / def.projectileSpeed, hit: new Set<number>(), element: def.element,
        arcD0: 0, arcU: 0, orbitT: 0, pierce: star === 3 ? evo.pierce3! : evo.basePierce! + (star === 2 ? 1 : 0),
      });
      i++;
    };
    fire();
    repeat = { every: evo.volleyGap3!, next: evo.volleyGap3!, cast: fire };
  },
  /** 천잠빙화검 (SWING_BLOSSOM): in the stance every primary swing throws a ring of ice flowers round the hero */
  lotus(star: 1 | 2 | 3) {
    const def = skill('outland_frost_lotus');
    const evo = def.evo!;
    const n = star === 3 ? evo.perSwing3! : evo.perSwing! + (star === 2 ? 1 : 0);
    const w = PRIMARY_WEAPONS[weapon] ? weapon : 'saber';
    hero.setWeapon(PRIMARY_WEAPONS[w].heroStyle);
    fx.spawnCast(def.fx, heroX, heroY, 0, 96, star, def.color, def.accentColor);
    let swing = 0;
    let phase = 0;
    const ring = () => {
      const facing = Math.atan2(foes[0].y - heroY, foes[0].x - heroX);
      const step = (swing % 3) as 0 | 1 | 2;
      if (swing > 0) {
        hero.triggerSlash(facing, step);
        fx.spawnSlash('PRIMARY', w, heroX, heroY, facing, PRIMARY_WEAPONS[w].range, step);
      }
      phase += 0.62;
      const a0 = facing + phase;
      for (let c = 0; c < n; c++) {
        const a = a0 + (c * Math.PI * 2) / n;
        projs.push({
          active: true, x: heroX + Math.cos(a) * 26, y: heroY - 14 + Math.sin(a) * 20,
          vx: Math.cos(a) * def.projectileSpeed, vy: Math.sin(a) * def.projectileSpeed,
          radius: star === 3 ? 17 : 14, color: def.color, accentColor: def.accentColor, fx: def.fx, star, age: 0,
          seed: Math.random(), life: (def.range * starRange(star)) / def.projectileSpeed, hit: new Set<number>(), element: def.element,
          arcD0: 0, arcU: 0, orbitT: 0, pierce: 99, blast: star === 3 && step === 2 ? evo.blastRadius3 : undefined,
        });
      }
      if (++swing > 6) repeat = null;
    };
    ring();
    repeat = { every: 0.36, next: 0.36, cast: ring };
  },
  /** 혈마강시진 (CORPSE_SEAL): blood-seal blast on the nearest foe (★1 110 / ★2 128 / ★3 155 px) */
  corpse(star: 1 | 2 | 3) {
    const def = skill('blood_corpse_nova');
    const evo = def.evo!;
    const a = Math.atan2(foes[0].y - heroY, foes[0].x - heroX);
    const blast = star === 3 ? evo.blastRadius3! : star === 2 ? 128 : 110;
    fx.spawnCast('BLOOD_SEAL', heroX, heroY, a, blast, star, def.color, def.accentColor, 0);
    projs.push({
      active: true, x: heroX + Math.cos(a) * 38, y: heroY + Math.sin(a) * 38 * 0.6, vx: Math.cos(a), vy: Math.sin(a),
      radius: 16, color: def.color, accentColor: def.accentColor, fx: def.fx, star, age: 0,
      seed: Math.random(), life: 99, hit: new Set<number>(), element: def.element,
      arcD0: 0, arcU: -0.42 / 0.34, orbitT: 0, blast,
      pierce: star === 3 ? evo.hops3! : evo.hops! + (star === 2 ? 1 : 0),
      stomp: evo.stompRadius! * (star === 3 ? 1.24 : star === 2 ? 1.1 : 1),
    });
  },
  /** 오행 상생 폭발 (App.handleSynergyTriggered) at the middle foe */
  synergy(id: SynergyId) {
    const rule = SYNERGY_RULES.find((r) => r.id === id)!;
    const f = foes[0];
    const a = Math.atan2(f.y - heroY, f.x - heroX);
    hero.triggerSkillCast();
    ink.spawnBurst(f.x, f.y, rule.color, 22, a, Math.PI * 2, 120, 380, true);
    fx.spawnSynergy(rule.id, f.x, f.y, a, rule.aoeRadius, rule.color);
  },
  /** element-tinted hit sparks on each foe (NONE · BURN · CHILL · THUNDER · WIND, the last one a crit) */
  hits() {
    const els: ElementType[] = ['NONE', 'BURN', 'CHILL', 'THUNDER', 'WIND'];
    foes.forEach((f, i) => fx.spawnHit(f.x, f.y, Math.atan2(f.y - heroY, f.x - heroX), els[i], i === 4));
  },
  /** status ambience on the foes: 화상 · 빙결 · 기절 */
  status() {
    statusFoes = foes.map((f, i) => ({
      active: true, x: f.x, y: f.y, statusEffect: (['BURN', 'CHILL', 'NONE', 'BURN', 'CHILL'] as const)[i],
      stunTimer: i === 2 ? 3 : 0, def: { id: FOE_TYPES[i], radius: ENEMY_DEFS[FOE_TYPES[i]].radius },
    }));
    foeViews.forEach((v, i) => (v.statusEffect = statusFoes[i].statusEffect));
    foeViews[2].stunTimer = 3;
  },
  /** pixelfx pieces added for 혈마강시진 · 천잠빙화검 ★3 · 패링 성공, all at once */
  newfx() {
    repeat = null;
    const seal = skill('blood_corpse_nova');
    fx.spawnCast('BLOOD_SEAL', foes[4].x, foes[4].y, 0, 155, 2, seal.color, seal.accentColor);
    fx.spawnEffect('ORB_BLAST', foes[3].x, foes[3].y - 40, 2, 0, 115);
  },
  /** baked pixelfx atlas pixels per key (texture memory ≈ pixels × 4 bytes) */
  atlas(keys: string[]) {
    const bank = (fx as any).pixel;
    const out: Record<string, string> = {};
    for (const k of keys) {
      bank.baked.delete(k);
      const before = bank.atlasPixels;
      const ms = bank.bakeMs;
      bank.get(k);
      out[k] = `${((bank.atlasPixels - before) * 4 / 1048576).toFixed(1)}MB ${(bank.bakeMs - ms).toFixed(0)}ms`;
    }
    return out;
  },
  /** baked frame geometry per key: native width × height, anchor (0-1), frame count */
  geom(keys: string[]) {
    const bank = (fx as any).pixel;
    const out: Record<string, string> = {};
    for (const k of keys) {
      const b = bank.get(k);
      const t = b.frames[0];
      out[k] = `${t.width}x${t.height} anchor ${b.anchorX.toFixed(2)},${b.anchorY.toFixed(2)} frames ${b.frames.length}`;
    }
    return out;
  },
  /** ms per frame for fx.update alone and for the full render, over `frames` frames of the current scene */
  bench(frames = 240) {
    let upd = 0;
    let ren = 0;
    for (let i = 0; i < frames; i++) {
      simStep(1 / 60);
      const t0 = performance.now();
      fx.update(1 / 60, heroX, heroY, projs, none, guard);
      const t1 = performance.now();
      app.render();
      ren += performance.now() - t1;
      upd += t1 - t0;
    }
    return { update: +(upd / frames).toFixed(3), render: +(ren / frames).toFixed(3) };
  },
  step(sec: number) {
    const n = Math.round(sec * 60);
    for (let i = 0; i < n; i++) {
      simStep(1 / 60);
      hero.update(1 / 60, heroX, heroY, false, false, false, false, 0);
      stepFoes(1 / 60);
      guard = Math.max(0, guard - 1 / 60);
      odLeft = Math.max(0, odLeft - 1 / 60);
      fx.update(1 / 60, heroX, heroY, projs, statusFoes.length ? statusFoes : none, guard);
      ink.update(1 / 60);
      trail.update(1 / 60);
      od.update(1 / 60, weapon, heroX, heroY, odLeft);
    }
    app.render();
  },
};
(window as any).__ready = true;
