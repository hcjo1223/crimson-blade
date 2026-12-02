// 무공 이펙트 미리보기 (dev only — the production build bundles index.html only).
// `npm run dev` → /fx-preview.html?scale=0.51, then in the console e.g. __fx.plum(3) / __fx.line(3); __fx.step(0.2)
import { Application, Container, Graphics, Texture, TilingSprite } from 'pixi.js';
import { TextureFactory } from '@/core/TextureFactory';
import { MartialArtFX, type ProjectileRenderView } from '@/effects/MartialArtFX';
import { AUXILIARY_SKILLS } from '@/data/martialArts';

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
const ents = new Graphics();
const top = new Container();
world.addChild(ground, ents, top);
const W = app.screen.width / scale;
const H = app.screen.height / scale;
const cx = W / 2;
const cy = H / 2;
// stand-ins for scale: hero (ink) and a few enemies (red)
ents.circle(cx - 90, cy + 40, 14).fill(0x1a1817);
const foes = [[20, -10], [60, 30], [-10, 40], [40, -50], [140, 10]].map(([dx, dy]) => ({ x: cx + dx, y: cy + dy }));
for (const f of foes) ents.circle(f.x, f.y, 16).fill({ color: 0x7a1010, alpha: 0.7 });
const heroX = cx - 90;
const heroY = cy + 40;
const skill = (id: string) => AUXILIARY_SKILLS.find((d) => d.id === id)!;
// minimal projectile sim: straight flight, pierce everything, a hit visual per foe passed
type Proj = ProjectileRenderView & { life: number; hit: Set<number>; element: 'WIND' | 'BURN' | 'CHILL' | 'THUNDER' | 'NONE' };
const projs: Proj[] = [];
const fx = new MartialArtFX(ground, top, 180);
fx.prepare(['FLAME_LOTUS', 'WIND_CRESCENT'], ['BURN', 'WIND']);
const none: never[] = [];
const simStep = (dt: number) => {
  for (const p of projs) {
    if (!p.active) continue;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.age += dt;
    p.life -= dt;
    if (p.life <= 0) p.active = false;
    foes.forEach((f, i) => {
      if (p.hit.has(i) || Math.hypot(f.x - p.x, f.y - p.y) > 16 + p.radius) return;
      p.hit.add(i);
      fx.spawnHit(f.x, f.y, Math.atan2(p.vy, p.vx), p.element, false);
    });
  }
};
(window as any).__fx = {
  plum(star: 1 | 2 | 3, echo = false) {
    const def = skill('fire_lotus');
    const r = def.range * (star === 3 ? 1.38 : star === 2 ? 1.15 : 1) * (echo ? 1.25 : 1);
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
        const p = {
          active: true, x: heroX, y: heroY, vx: Math.cos(a) * def.projectileSpeed, vy: Math.sin(a) * def.projectileSpeed,
          radius: star === 3 ? 16 : 12, color: def.color, accentColor: def.accentColor, fx: def.fx, star, age: 0,
          seed: Math.random(), life: def.range / def.projectileSpeed, hit: new Set<number>(), element: def.element,
        } as Proj;
        projs.push(p);
      }
  },
  step(sec: number) {
    const n = Math.round(sec * 60);
    for (let i = 0; i < n; i++) {
      simStep(1 / 60);
      fx.update(1 / 60, heroX, heroY, projs, none);
    }
    app.render();
  },
};
(window as any).__ready = true;
