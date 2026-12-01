// 무공 이펙트 미리보기 (dev only — the production build bundles index.html only).
// `npm run dev` → /fx-preview.html?scale=0.51, then in the console: __fx.plum(3); __fx.step(0.2)
import { Application, Container, Graphics, Texture, TilingSprite } from 'pixi.js';
import { TextureFactory } from '@/core/TextureFactory';
import { MartialArtFX } from '@/effects/MartialArtFX';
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
for (const [dx, dy] of [[20, -10], [60, 30], [-10, 40], [40, -50]]) ents.circle(cx + dx, cy + dy, 16).fill({ color: 0x7a1010, alpha: 0.7 });
const fx = new MartialArtFX(ground, top, 180);
fx.prepare(['FLAME_LOTUS'], ['BURN']);
const none: never[] = [];
(window as any).__fx = {
  plum(star: 1 | 2 | 3, echo = false) {
    const def = AUXILIARY_SKILLS.find((d) => d.id === 'fire_lotus')!;
    const r = def.range * (star === 3 ? 1.38 : star === 2 ? 1.15 : 1) * (echo ? 1.25 : 1);
    fx.spawnCast('FLAME_LOTUS', cx + 30, cy, -0.3, r, star, def.color, def.accentColor, 0, echo);
    fx.spawnEffect('PLUM', cx + 30, cy, star === 3 ? 1 : 0, 0, r);
  },
  step(sec: number) {
    const n = Math.round(sec * 60);
    for (let i = 0; i < n; i++) fx.update(1 / 60, cx - 90, cy + 40, none, none);
    app.render();
  },
};
(window as any).__ready = true;
