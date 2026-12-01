import { Container, Rectangle, Sprite, Texture } from 'pixi.js';
import * as pfx from '@/vendor/pixelfx/effects.js';
import type { PixelFxModule } from '@/vendor/pixelfx/effects.js';

/**
 * Pixel-art skill effects from pixelfx (https://github.com/patch-gg/pixelfx, MIT, vendored in
 * src/vendor/pixelfx). pixelfx draws effects in code, so nothing here loads an image file: at start-up
 * each effect is simulated once, its frames are composited into a canvas atlas, and the game plays
 * those frames on pooled sprites. update() only advances timers and swaps textures (Zero-GC).
 */
export type PixelFxKey =
  | 'fireball'
  | 'windDisc'
  | 'iceLance'
  | 'voltShot'
  | 'voltOrb'
  | 'fireRing'
  | 'tornado'
  | 'frostNova'
  | 'fireTornado'
  | 'iceShatter'
  | 'thunderclap'
  | 'blizzard'
  | 'zapHit'
  | 'hitSpark'
  | 'critHit';

interface BakeSpec {
  key: PixelFxKey;
  mod: PixelFxModule;
  opts?: Record<string, unknown>;
  /** Native time window to sample (one-shots). Loops always sample one full period. */
  t0?: number;
  t1?: number;
  /** Sampling rate of the baked frames. */
  fps: number;
  /** Glow strength when the light buffer is folded into colour (the paper background is bright). */
  light: number;
  /** Anchor on the centre of the drawn pixels instead of the effect's origin (hits, floating orbs). */
  centre?: boolean;
}

export interface BakedFx {
  frames: Texture[];
  fps: number;
  loop: boolean;
  anchorX: number;
  anchorY: number;
  /** Frame width in native pixels (for sizing against gameplay radii). */
  width: number;
}

const SPECS: readonly BakeSpec[] = [
  // projectiles (loops, played on the moving projectile sprites)
  { key: 'fireball', mod: pfx.fireball, fps: 20, light: 0.6 },
  { key: 'windDisc', mod: pfx.energyDisc, opts: { palette: pfx.PAL.leaf }, fps: 30, light: 0.5 },
  { key: 'iceLance', mod: pfx.iceLance, fps: 24, light: 0.55 },
  { key: 'voltShot', mod: pfx.plasmaShot, opts: { palette: pfx.PAL.arcane }, fps: 24, light: 0.55 },
  { key: 'voltOrb', mod: pfx.arcaneOrb, fps: 12, light: 0.5, centre: true },
  // casts around the hero
  { key: 'fireRing', mod: pfx.fireRing, t0: 0.2, t1: 1.6, fps: 14, light: 0.45 },
  { key: 'tornado', mod: pfx.tornado, fps: 12, light: 0.4 },
  { key: 'frostNova', mod: pfx.frostNova, t0: 0.3, t1: 1.7, fps: 14, light: 0.4 },
  // elemental synergies
  { key: 'fireTornado', mod: pfx.fireTornado, fps: 12, light: 0.5 },
  { key: 'iceShatter', mod: pfx.iceShatter, t0: 0.6, t1: 1.8, fps: 14, light: 0.45 },
  { key: 'thunderclap', mod: pfx.thunderclap, opts: { palette: pfx.PAL.fire }, t0: 0.05, t1: 1.1, fps: 14, light: 0.45 },
  { key: 'blizzard', mod: pfx.blizzardVortex, fps: 12, light: 0.45 },
  // hits
  { key: 'zapHit', mod: pfx.zapHit, opts: { palette: pfx.PAL.arcane }, t0: 0.03, t1: 0.6, fps: 24, light: 0.5, centre: true },
  { key: 'hitSpark', mod: pfx.hitSpark, t0: 0, t1: 0.45, fps: 30, light: 0.5, centre: true },
  { key: 'critHit', mod: pfx.critHit, t0: 0, t1: 0.55, fps: 24, light: 0.5, centre: true },
];

const SIM_STEP = 1 / 60;
const MAX_ATLAS = 4096;

interface FxPlayback {
  sprite: Sprite;
  active: boolean;
  fx: BakedFx | null;
  age: number;
  duration: number;
  followPlayer: boolean;
  offX: number;
  offY: number;
}

export class PixelFxBank {
  private readonly baked = new Map<PixelFxKey, BakedFx>();
  private readonly pool: FxPlayback[] = [];
  private cursor = 0;
  /** Total baked atlas pixels so far (for memory budgeting). */
  public atlasPixels = 0;
  /** Time spent baking so far, in ms. */
  public bakeMs = 0;

  private readonly topLayer: Container;
  private readonly groundLayer: Container;

  /** Effects bloom in `topLayer`; ground effects (fire ring, frost nova) lie in `groundLayer` under the characters. */
  constructor(topLayer: Container, groundLayer: Container, poolSize = 40) {
    this.topLayer = topLayer;
    this.groundLayer = groundLayer;
    for (let i = 0; i < poolSize; i++) {
      const sprite = new Sprite(Texture.EMPTY);
      sprite.visible = false;
      topLayer.addChild(sprite);
      this.pool.push({ sprite, active: false, fx: null, age: 0, duration: 1, followPlayer: false, offX: 0, offY: 0 });
    }
  }

  /**
   * Bakes the given effects now (call when a chapter loads, behind the transition), so the first cast
   * never stalls combat. Effects never prepared are baked on first use.
   */
  public prepare(keys: readonly PixelFxKey[]): void {
    for (let i = 0; i < keys.length; i++) this.get(keys[i]);
  }

  public get(key: PixelFxKey): BakedFx {
    let fx = this.baked.get(key);
    if (!fx) {
      const spec = SPECS.find((s) => s.key === key)!;
      const t0 = performance.now();
      const b = PixelFxBank.bake(spec);
      this.bakeMs += performance.now() - t0;
      this.atlasPixels += b.pixels;
      fx = b.fx;
      this.baked.set(key, fx);
    }
    return fx;
  }

  /** Frame of a looping effect at a given time (projectiles keep their own clocks). */
  public loopFrame(fx: BakedFx, time: number): Texture {
    const n = fx.frames.length;
    let i = Math.floor(time * fx.fps) % n;
    if (i < 0) i += n;
    return fx.frames[i];
  }

  /**
   * Plays an effect once at (x, y): one-shots stretch their frames over `duration`, loops repeat and
   * fade out over the last quarter. `scale` maps native pixels to world pixels.
   */
  public play(
    key: PixelFxKey,
    x: number,
    y: number,
    scale: number,
    duration: number,
    rotation = 0,
    flipX = false,
    followPlayer = false,
    playerX = 0,
    playerY = 0,
    onGround = false
  ): void {
    const fx = this.get(key);
    // free slot first; when every slot is busy, the oldest-started one is recycled
    let e = this.pool[this.cursor];
    for (let k = 0; k < this.pool.length; k++) {
      const c = this.pool[(this.cursor + k) % this.pool.length];
      if (!c.active) {
        e = c;
        break;
      }
    }
    this.cursor = (this.cursor + 1) % this.pool.length;
    e.active = true;
    e.fx = fx;
    e.age = 0;
    e.duration = duration;
    e.followPlayer = followPlayer;
    e.offX = x - playerX;
    e.offY = y - playerY;
    const sp = e.sprite;
    const layer = onGround ? this.groundLayer : this.topLayer;
    if (sp.parent !== layer) layer.addChild(sp);
    sp.texture = fx.frames[0];
    sp.anchor.set(fx.anchorX, fx.anchorY);
    sp.position.set(x, y);
    sp.rotation = rotation;
    sp.scale.set(flipX ? -scale : scale, scale);
    sp.alpha = 1;
    sp.visible = true;
  }

  public update(dt: number, playerX: number, playerY: number): void {
    for (let i = 0; i < this.pool.length; i++) {
      const e = this.pool[i];
      if (!e.active) continue;
      e.age += dt;
      const fx = e.fx!;
      if (e.age >= e.duration) {
        e.active = false;
        e.sprite.visible = false;
        continue;
      }
      const n = fx.frames.length;
      let f: number;
      if (fx.loop) {
        f = Math.floor(e.age * fx.fps) % n;
        const fadeFrom = e.duration * 0.75;
        e.sprite.alpha = e.age > fadeFrom ? 1 - (e.age - fadeFrom) / (e.duration - fadeFrom) : 1;
      } else {
        f = Math.min(n - 1, Math.floor((e.age / e.duration) * n));
      }
      e.sprite.texture = fx.frames[f];
      if (e.followPlayer) e.sprite.position.set(playerX + e.offX, playerY + e.offY);
    }
  }

  public clear(): void {
    for (let i = 0; i < this.pool.length; i++) {
      this.pool[i].active = false;
      this.pool[i].sprite.visible = false;
    }
  }

  // ───────────────────────────── baking (start-up only) ─────────────────────────────

  private static bake(spec: BakeSpec): { fx: BakedFx; pixels: number } {
    const meta = spec.mod.meta;
    const [w, h] = meta.size;
    const [ox, oy] = meta.origin;
    const frame = pfx.createFrame(w, h);
    const inst = pfx.createFx(spec.mod, { ...(spec.opts ?? {}), x: ox, y: oy, actor: false });
    const D = meta.duration;
    const loop = meta.loop;

    // advance to the start of the window: loops run one full period first so their particles settle
    const start = loop ? D : (spec.t0 ?? 0);
    const end = loop ? D * 2 : Math.min(D, spec.t1 ?? D);
    let t = 0;
    while (t + SIM_STEP <= start) {
      inst.update(SIM_STEP);
      t += SIM_STEP;
    }
    if (start > t) {
      inst.update(start - t);
      t = start;
    }

    const count = Math.max(1, Math.round((end - start) * spec.fps));
    const step = (end - start) / count;
    const images: ImageData[] = [];
    let minX = w;
    let minY = h;
    let maxX = -1;
    let maxY = -1;
    for (let i = 0; i < count; i++) {
      pfx.clearFrame(frame);
      inst.draw(frame);
      const img = new ImageData(w, h);
      pfx.composite(frame, img.data, null, spec.light);
      const d = img.data;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          if (d[(y * w + x) * 4 + 3] > 8) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
      images.push(img);
      inst.update(step);
    }
    if (maxX < 0) {
      minX = 0;
      minY = 0;
      maxX = 1;
      maxY = 1;
    }
    // pad one pixel so nearest-neighbour edges never bleed between atlas cells
    minX = Math.max(0, minX - 1);
    minY = Math.max(0, minY - 1);
    maxX = Math.min(w - 1, maxX + 1);
    maxY = Math.min(h - 1, maxY + 1);
    const cw = maxX - minX + 1;
    const ch = maxY - minY + 1;
    const cols = Math.max(1, Math.min(count, Math.floor(MAX_ATLAS / cw)));
    const rows = Math.ceil(count / cols);
    const atlas = document.createElement('canvas');
    atlas.width = cols * cw;
    atlas.height = rows * ch;
    const actx = atlas.getContext('2d')!;
    for (let i = 0; i < count; i++) {
      const cx = (i % cols) * cw;
      const cy = Math.floor(i / cols) * ch;
      actx.putImageData(images[i], cx - minX, cy - minY, minX, minY, cw, ch);
    }

    const source = Texture.from(atlas).source;
    source.scaleMode = 'nearest';
    const frames: Texture[] = [];
    for (let i = 0; i < count; i++) {
      frames.push(
        new Texture({ source, frame: new Rectangle((i % cols) * cw, Math.floor(i / cols) * ch, cw, ch) })
      );
    }
    const ax = spec.centre ? 0.5 : (ox - minX) / cw;
    const ay = spec.centre ? 0.5 : (oy - minY) / ch;
    return {
      fx: { frames, fps: spec.fps, loop, anchorX: ax, anchorY: ay, width: cw },
      pixels: atlas.width * atlas.height,
    };
  }
}
