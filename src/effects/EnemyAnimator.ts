import { Container, Rectangle, Sprite, Texture, TextureSource } from "pixi.js";
import type { EnemyArchetypeId } from "@/data/enemies";
import {
  CLIP_LAYOUT,
  EnemyClip,
  FIGURE_HEIGHT,
  FRAMES_PER_TYPE,
  LIVE_FRAMES,
  paintFrame,
} from "./EnemySpritePainter";

/** Minimal view of an enemy that the animator needs (structurally matches EnemyInstance). */
export interface EnemyRenderView {
  active: boolean;
  x: number;
  y: number;
  hp: number;
  facingAngle: number;
  state: "CHASE" | "TELEGRAPH" | "EXECUTE" | "RECOVER";
  stateTimer: number;
  hitFlashTimer: number;
  stunTimer: number;
  def: {
    id: EnemyArchetypeId;
    radius: number;
    isBoss?: boolean;
    telegraphTime: number;
    executeTime: number;
    recoverTime: number;
  };
}

/**
 * Enemy x/y is the collision-circle center; the figure stands with its feet this far below it
 * (fraction of the collision radius), so the body overlaps the hitbox like the hero does.
 */
const FEET_DROP_RATIO = 0.8;

const CELL = 140;
/** Feet anchor inside a cell; every pose is drawn facing right around this point. */
const FOOT_X = 62;
const FOOT_Y = 124;

const TYPE_ORDER: readonly EnemyArchetypeId[] = [
  "ENM_THUG",
  "ENM_ASSASSIN",
  "ENM_ARCHER",
  "ENM_SHIELD",
  "ENM_BOMBER",
  "ENM_MAGE",
];
const CLIP_ORDER: readonly EnemyClip[] = [
  "WALK",
  "WINDUP",
  "STRIKE",
  "RECOVER",
  "HURT",
  "STUN",
  "DEATH",
];

/** On-screen scale per archetype (heavier units read bigger). Index matches TYPE_ORDER. */
const TYPE_SCALE: readonly number[] = [0.9, 0.88, 0.9, 1.1, 0.98, 0.95];
/** Walk-cycle speed (frames per second over the 8-frame stride) per archetype. */
const TYPE_WALK_FPS: readonly number[] = [12, 16, 11, 8, 11, 8];

const WALK_START = CLIP_LAYOUT.WALK.start;
const WINDUP_START = CLIP_LAYOUT.WINDUP.start;
const STRIKE_START = CLIP_LAYOUT.STRIKE.start;
const RECOVER_START = CLIP_LAYOUT.RECOVER.start;
const HURT_START = CLIP_LAYOUT.HURT.start;
const STUN_START = CLIP_LAYOUT.STUN.start;
const DEATH_START = CLIP_LAYOUT.DEATH.start;
const DEATH_COUNT = CLIP_LAYOUT.DEATH.count;

/** How long a hit keeps the flinch pose, and how much of that is the white flash. */
const HURT_TIME = 0.22;
const HURT_FLASH_TIME = 0.07;
const DEATH_FPS = 12;
/** Seconds the corpse stays after the fall, then it fades out over CORPSE_FADE. */
const CORPSE_HOLD = 0.55;
const CORPSE_FADE = 0.6;
const MAX_CORPSES = 48;

interface Corpse {
  sprite: Sprite;
  type: number;
  age: number;
}

/**
 * Procedural ink-wash sprites for the six regular sect enemies (docs/concept/enemy-*.jpg).
 *
 * Each archetype row has 24 frames: walk ×8, wind-up ×3, strike ×3, recover ×2, hurt ×2,
 * stun ×2, death ×4 (see EnemySpritePainter). The sheet is painted once at start-up, plus a white
 * silhouette sheet of the live frames for hit flashes. update() only swaps textures/transforms on
 * pre-allocated sprites and typed arrays, so it allocates nothing (Zero-GC).
 */
export class EnemyAnimator {
  private readonly frames: Texture[] = []; // [type * FRAMES_PER_TYPE + frame]
  private readonly flashFrames: Texture[] = []; // [type * LIVE_FRAMES + frame]
  private readonly sprites: Sprite[] = [];
  private readonly corpses: Corpse[] = [];
  private corpseCursor = 0;

  // Per enemy-slot animation state
  private readonly walkPhase: Float32Array;
  private readonly hurtTimer: Float32Array;
  private readonly lastFlash: Float32Array;
  private readonly wasActive: Uint8Array;
  private animTime = 0;

  constructor(parentLayer: Container, maxEnemies: number) {
    const sheet = EnemyAnimator.buildSheet();
    const src = Texture.from(sheet).source;
    for (let t = 0; t < TYPE_ORDER.length; t++) {
      for (let f = 0; f < FRAMES_PER_TYPE; f++) {
        this.frames.push(EnemyAnimator.cellTexture(src, f, t));
      }
    }
    const flash = EnemyAnimator.makeFlashSheet(sheet);
    const flashSrc = Texture.from(flash).source;
    for (let t = 0; t < TYPE_ORDER.length; t++) {
      for (let f = 0; f < LIVE_FRAMES; f++) {
        this.flashFrames.push(EnemyAnimator.cellTexture(flashSrc, f, t));
      }
    }

    this.walkPhase = new Float32Array(maxEnemies);
    this.hurtTimer = new Float32Array(maxEnemies);
    this.lastFlash = new Float32Array(maxEnemies);
    this.wasActive = new Uint8Array(maxEnemies);
    for (let i = 0; i < maxEnemies; i++) {
      this.walkPhase[i] = (i * 1.7) % 8;
      const sp = new Sprite(this.frames[0]);
      sp.anchor.set(FOOT_X / CELL, FOOT_Y / CELL);
      sp.visible = false;
      parentLayer.addChild(sp);
      this.sprites.push(sp);
    }
    for (let i = 0; i < MAX_CORPSES; i++) {
      const sp = new Sprite(this.frames[DEATH_START]);
      sp.anchor.set(FOOT_X / CELL, FOOT_Y / CELL);
      sp.visible = false;
      parentLayer.addChild(sp);
      this.corpses.push({ sprite: sp, type: 0, age: -1 });
    }
  }

  /** Screen y of the figure's feet for an enemy whose collision center is at y. */
  public static feetY(y: number, radius: number): number {
    return y + radius * FEET_DROP_RATIO;
  }

  /** Height above the feet where the HP bar should sit for this archetype. */
  public static headOffset(id: EnemyArchetypeId): number {
    const t = EnemyAnimator.typeIndex(id);
    if (t < 0) return 40;
    return FIGURE_HEIGHT[t] * TYPE_SCALE[t] + (t === 5 ? 16 : 6);
  }

  /** Removes fallen bodies (new chapter / restart). */
  public clearCorpses(): void {
    for (let i = 0; i < MAX_CORPSES; i++) {
      this.corpses[i].age = -1;
      this.corpses[i].sprite.visible = false;
    }
    this.wasActive.fill(0);
  }

  public update(dt: number, pool: readonly EnemyRenderView[]): void {
    this.animTime += dt;
    const n = Math.min(pool.length, this.sprites.length);
    for (let i = 0; i < n; i++) {
      const e = pool[i];
      const sp = this.sprites[i];
      const t = !e.def.isBoss ? EnemyAnimator.typeIndex(e.def.id) : -1;

      if (!e.active || t < 0) {
        // Killed this frame → leave a falling body behind (self-destructing bombers have hp > 0)
        if (this.wasActive[i] === 1 && t >= 0 && e.hp <= 0) {
          this.spawnCorpse(
            t,
            e.x,
            e.y + e.def.radius * FEET_DROP_RATIO,
            sp.scale.x,
          );
        }
        this.wasActive[i] = 0;
        sp.visible = false;
        continue;
      }
      if (this.wasActive[i] === 0) {
        this.hurtTimer[i] = 0;
        this.lastFlash[i] = 0;
      }
      this.wasActive[i] = 1;

      // A rising hit-flash timer means a fresh hit
      if (e.hitFlashTimer > this.lastFlash[i] + 0.001)
        this.hurtTimer[i] = HURT_TIME;
      this.lastFlash[i] = e.hitFlashTimer;
      if (this.hurtTimer[i] > 0) this.hurtTimer[i] -= dt;
      const hurt = this.hurtTimer[i];

      let frame: number;
      if (e.stunTimer > 0) {
        frame = STUN_START + (Math.floor(this.animTime * 3 + i * 0.5) & 1);
      } else if (e.state === "TELEGRAPH") {
        frame =
          WINDUP_START +
          EnemyAnimator.progressFrame(e.stateTimer, e.def.telegraphTime, 3);
      } else if (e.state === "EXECUTE") {
        frame =
          STRIKE_START +
          EnemyAnimator.progressFrame(e.stateTimer, e.def.executeTime, 3);
      } else if (hurt > 0) {
        frame = HURT_START + (hurt > HURT_TIME * 0.5 ? 0 : 1);
      } else if (e.state === "RECOVER") {
        frame =
          RECOVER_START +
          EnemyAnimator.progressFrame(e.stateTimer, e.def.recoverTime, 2);
      } else {
        let ph = this.walkPhase[i] + dt * TYPE_WALK_FPS[t];
        if (ph >= 8) ph -= 8;
        this.walkPhase[i] = ph;
        frame = WALK_START + (ph | 0);
      }

      const flash = hurt > HURT_TIME - HURT_FLASH_TIME;
      sp.texture = flash
        ? this.flashFrames[t * LIVE_FRAMES + frame]
        : this.frames[t * FRAMES_PER_TYPE + frame];

      const scale = TYPE_SCALE[t];
      const dir = Math.cos(e.facingAngle) >= 0 ? 1 : -1;
      sp.scale.set(scale * dir, scale);

      let lift = 0;
      if (t === 5) {
        // 혈마 주술사 hovers above the ground
        lift = 8 + Math.sin(this.animTime * 2.4 + i) * 3;
      }
      sp.position.set(e.x, e.y + e.def.radius * FEET_DROP_RATIO - lift);
      sp.zIndex = e.y;
      sp.alpha = 1;
      sp.visible = true;
    }

    this.updateCorpses(dt);
  }

  private spawnCorpse(
    type: number,
    x: number,
    feetY: number,
    scaleX: number,
  ): void {
    // Prefer a free slot; when all are busy, recycle the oldest in ring order
    let c = this.corpses[this.corpseCursor];
    for (let k = 0; k < MAX_CORPSES; k++) {
      const cand = this.corpses[(this.corpseCursor + k) % MAX_CORPSES];
      if (cand.age < 0) {
        c = cand;
        break;
      }
    }
    this.corpseCursor = (this.corpseCursor + 1) % MAX_CORPSES;
    c.type = type;
    c.age = 0;
    const sp = c.sprite;
    sp.texture = this.frames[type * FRAMES_PER_TYPE + DEATH_START];
    sp.scale.set(scaleX === 0 ? TYPE_SCALE[type] : scaleX, TYPE_SCALE[type]);
    sp.position.set(x, feetY);
    sp.zIndex = feetY - 40; // lying bodies sit under the living
    sp.alpha = 1;
    sp.visible = true;
  }

  private updateCorpses(dt: number): void {
    const fallTime = DEATH_COUNT / DEATH_FPS;
    for (let i = 0; i < MAX_CORPSES; i++) {
      const c = this.corpses[i];
      if (c.age < 0) continue;
      c.age += dt;
      const sp = c.sprite;
      if (c.age < fallTime) {
        const f = Math.min(DEATH_COUNT - 1, Math.floor(c.age * DEATH_FPS));
        sp.texture = this.frames[c.type * FRAMES_PER_TYPE + DEATH_START + f];
        sp.alpha = 1;
      } else {
        sp.texture =
          this.frames[c.type * FRAMES_PER_TYPE + DEATH_START + DEATH_COUNT - 1];
        const fade = c.age - fallTime - CORPSE_HOLD;
        if (fade >= CORPSE_FADE) {
          c.age = -1;
          sp.visible = false;
          continue;
        }
        sp.alpha = fade > 0 ? 1 - fade / CORPSE_FADE : 1;
      }
    }
  }

  /** Maps a count-down state timer onto one of `count` frames (0 at state start). */
  private static progressFrame(
    timer: number,
    total: number,
    count: number,
  ): number {
    const prog = total > 0 ? 1 - timer / total : 1;
    const f = Math.floor(prog * count);
    return f < 0 ? 0 : f >= count ? count - 1 : f;
  }

  // ───────────────────────────── Sheet building (init only) ─────────────────────────────

  private static typeIndex(id: EnemyArchetypeId): number {
    switch (id) {
      case "ENM_THUG":
        return 0;
      case "ENM_ASSASSIN":
        return 1;
      case "ENM_ARCHER":
        return 2;
      case "ENM_SHIELD":
        return 3;
      case "ENM_BOMBER":
        return 4;
      case "ENM_MAGE":
        return 5;
      default:
        return -1;
    }
  }

  private static cellTexture(
    source: TextureSource,
    col: number,
    row: number,
  ): Texture {
    return new Texture({
      source,
      frame: new Rectangle(col * CELL, row * CELL, CELL, CELL),
    });
  }

  /** Paints all 6 × 24 frames into one sheet (one row per archetype). Exposed for previews. */
  public static buildSheet(): HTMLCanvasElement {
    const sheet = document.createElement("canvas");
    sheet.width = CELL * FRAMES_PER_TYPE;
    sheet.height = CELL * TYPE_ORDER.length;
    const ctx = sheet.getContext("2d")!;

    const cell = document.createElement("canvas");
    cell.width = CELL;
    cell.height = CELL;
    const cctx = cell.getContext("2d")!;
    const scratch = document.createElement("canvas");
    scratch.width = CELL;
    scratch.height = CELL;
    const sil = document.createElement("canvas");
    sil.width = CELL;
    sil.height = CELL;

    for (let t = 0; t < TYPE_ORDER.length; t++) {
      for (let c = 0; c < CLIP_ORDER.length; c++) {
        const clip = CLIP_ORDER[c];
        const { start, count } = CLIP_LAYOUT[clip];
        for (let f = 0; f < count; f++) {
          cctx.clearRect(0, 0, CELL, CELL);
          paintFrame(cctx, scratch, sil, t, clip, f, FOOT_X, FOOT_Y);
          ctx.drawImage(cell, (start + f) * CELL, t * CELL);
        }
      }
    }
    return sheet;
  }

  /** White silhouettes of the live (non-death) frames, for the hit flash. */
  private static makeFlashSheet(src: HTMLCanvasElement): HTMLCanvasElement {
    const c = document.createElement("canvas");
    c.width = CELL * LIVE_FRAMES;
    c.height = src.height;
    const ctx = c.getContext("2d")!;
    ctx.drawImage(src, 0, 0);
    ctx.globalCompositeOperation = "source-in";
    ctx.fillStyle = "#fff4ea";
    ctx.fillRect(0, 0, c.width, c.height);
    return c;
  }
}
