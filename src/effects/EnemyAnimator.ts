import { ELITE_RULES } from '@/data/eliteAffixes';
import { Container, Rectangle, Sprite, Texture } from "pixi.js";
import type { EnemyArchetypeId } from "@/data/enemies";
import {
  CLIP_LAYOUT,
  EnemyClip,
  EnemyView,
  FIGURE_HEIGHT,
  FRAMES_PER_TYPE,
  LIVE_FRAMES,
  VIEW_FRAMES,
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
  /** 화상 / 결빙 tint the body (EnemyAI's instances carry it; views without it stay untinted) */
  statusEffect?: 'NONE' | 'BURN' | 'CHILL';
  /** 정예 사도: elites (non-zero mask) stand a little larger */
  affixMask?: number;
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
/** Hit-flash silhouettes are only on screen for a few frames, so they are baked at half size. */
const FLASH_SCALE = 0.5;
const FLASH_CELL = CELL * FLASH_SCALE;
const SHEET_COLS = 8;

const CLIP_ORDER: readonly EnemyClip[] = ["WALK", "WINDUP", "STRIKE", "RECOVER", "HURT", "STUN", "DEATH"];

/** On-screen scale per archetype (heavier units read bigger). Index matches TYPE_ORDER. */
const TYPE_SCALE: readonly number[] = [0.9, 0.88, 0.9, 1.1, 0.98, 0.95];
/** Walk-cycle speed (frames per second over the 8-frame stride) per archetype. */
const TYPE_WALK_FPS: readonly number[] = [12, 16, 11, 8, 11, 8];

/**
 * Cells of one archetype's sheet: the full side view (24), then the 3/4 front and back views (16 each).
 * Flash cells: the side view's live frames (20), then front and back (16 each).
 */
const MAIN_FRONT = FRAMES_PER_TYPE;
const MAIN_BACK = FRAMES_PER_TYPE + VIEW_FRAMES;
const MAIN_CELLS = FRAMES_PER_TYPE + VIEW_FRAMES * 2;
const FLASH_FRONT = LIVE_FRAMES;
const FLASH_BACK = LIVE_FRAMES + VIEW_FRAMES;
const FLASH_CELLS = LIVE_FRAMES + VIEW_FRAMES * 2;

const VIEW_SIDE = 0;
const VIEW_FRONT = 1;
const VIEW_BACK = 2;
/** |sin| of the facing above which the 3/4 views replace the side view (22.5°). */
const VIEW_SIN = 0.383;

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
/** Status tints (multiplied over the ink): 화상 warms the body to ember, 결빙 cools it to ice. */
const BURN_TINT = 0xffa078;
const CHILL_TINT = 0x9cc8ff;

interface Corpse {
  sprite: Sprite;
  type: number;
  age: number;
}

/**
 * Procedural ink-wash sprites for the six regular sect enemies (docs/concept/enemy-*.jpg), in 2.5D:
 * a side view with every clip (walk ×8, wind-up ×3, strike ×3, recover ×2, hurt ×2, stun ×2,
 * death ×4) plus 3/4 front and back views of the walk / wind-up / strike / recover frames; mirroring
 * them gives eight directions. Each archetype's sheet is painted when a chapter that fields it loads
 * (prepare()). update() only swaps textures/transforms on pre-allocated sprites and typed arrays, so
 * it allocates nothing (Zero-GC).
 */
export class EnemyAnimator {
  /** Per archetype: main cells (MAIN_CELLS) and half-size flash cells (FLASH_CELLS), or null until baked. */
  private readonly frames: (Texture[] | null)[] = [null, null, null, null, null, null];
  private readonly flashFrames: (Texture[] | null)[] = [null, null, null, null, null, null];
  private readonly sprites: Sprite[] = [];
  private readonly corpses: Corpse[] = [];
  private corpseCursor = 0;

  // Per enemy-slot animation state
  private readonly walkPhase: Float32Array;
  private readonly hurtTimer: Float32Array;
  private readonly lastFlash: Float32Array;
  private readonly wasActive: Uint8Array;
  private readonly viewOf: Uint8Array;
  private animTime = 0;

  constructor(parentLayer: Container, maxEnemies: number) {
    this.walkPhase = new Float32Array(maxEnemies);
    this.hurtTimer = new Float32Array(maxEnemies);
    this.lastFlash = new Float32Array(maxEnemies);
    this.wasActive = new Uint8Array(maxEnemies);
    this.viewOf = new Uint8Array(maxEnemies);
    for (let i = 0; i < maxEnemies; i++) {
      this.walkPhase[i] = (i * 1.7) % 8;
      const sp = new Sprite(Texture.EMPTY);
      sp.anchor.set(FOOT_X / CELL, FOOT_Y / CELL);
      sp.visible = false;
      parentLayer.addChild(sp);
      this.sprites.push(sp);
    }
    for (let i = 0; i < MAX_CORPSES; i++) {
      const sp = new Sprite(Texture.EMPTY);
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

  /** Paints the sheets of the archetypes a chapter fields (call while the chapter loads). */
  public prepare(ids: readonly EnemyArchetypeId[]): void {
    for (let i = 0; i < ids.length; i++) {
      const t = EnemyAnimator.typeIndex(ids[i]);
      if (t >= 0) this.ensure(t);
    }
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
          this.spawnCorpse(t, e.x, e.y + e.def.radius * FEET_DROP_RATIO, sp.scale.x);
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
      const main = this.frames[t] ?? this.ensure(t);
      const flashCells = this.flashFrames[t]!;

      // A rising hit-flash timer means a fresh hit
      if (e.hitFlashTimer > this.lastFlash[i] + 0.001) this.hurtTimer[i] = HURT_TIME;
      this.lastFlash[i] = e.hitFlashTimer;
      if (this.hurtTimer[i] > 0) this.hurtTimer[i] -= dt;
      const hurt = this.hurtTimer[i];

      let frame: number;
      if (e.stunTimer > 0) {
        frame = STUN_START + (Math.floor(this.animTime * 3 + i * 0.5) & 1);
      } else if (e.state === "TELEGRAPH") {
        frame = WINDUP_START + EnemyAnimator.progressFrame(e.stateTimer, e.def.telegraphTime, 3);
      } else if (e.state === "EXECUTE") {
        frame = STRIKE_START + EnemyAnimator.progressFrame(e.stateTimer, e.def.executeTime, 3);
      } else if (hurt > 0) {
        frame = HURT_START + (hurt > HURT_TIME * 0.5 ? 0 : 1);
      } else if (e.state === "RECOVER") {
        frame = RECOVER_START + EnemyAnimator.progressFrame(e.stateTimer, e.def.recoverTime, 2);
      } else {
        let ph = this.walkPhase[i] + dt * TYPE_WALK_FPS[t];
        if (ph >= 8) ph -= 8;
        this.walkPhase[i] = ph;
        frame = WALK_START + (ph | 0);
      }

      // 2.5D view from the facing: heading down shows the 3/4 front, heading up the 3/4 back.
      // Strikes keep the view they wound up in, so a lunge doesn't flip mid-swing.
      const c = Math.cos(e.facingAngle);
      const s = Math.sin(e.facingAngle);
      if (e.state === "CHASE" || e.state === "RECOVER") {
        this.viewOf[i] = s > VIEW_SIN ? VIEW_FRONT : s < -VIEW_SIN ? VIEW_BACK : VIEW_SIDE;
      }
      const view = frame < VIEW_FRAMES ? this.viewOf[i] : VIEW_SIDE;

      const flash = hurt > HURT_TIME - HURT_FLASH_TIME;
      const scale = e.affixMask ? TYPE_SCALE[t] * ELITE_RULES.spriteScale : TYPE_SCALE[t];
      const dir = c >= 0 ? 1 : -1;
      if (flash) {
        sp.texture = flashCells[(view === VIEW_FRONT ? FLASH_FRONT : view === VIEW_BACK ? FLASH_BACK : 0) + frame];
        sp.scale.set((scale / FLASH_SCALE) * dir, scale / FLASH_SCALE);
        sp.tint = 0xffffff;
      } else {
        sp.texture = main[(view === VIEW_FRONT ? MAIN_FRONT : view === VIEW_BACK ? MAIN_BACK : 0) + frame];
        sp.scale.set(scale * dir, scale);
        sp.tint = e.statusEffect === 'BURN' ? BURN_TINT : e.statusEffect === 'CHILL' ? CHILL_TINT : 0xffffff;
      }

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

  private spawnCorpse(type: number, x: number, feetY: number, scaleX: number): void {
    const main = this.frames[type];
    if (!main) return;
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
    sp.texture = main[DEATH_START];
    const dir = scaleX < 0 ? -1 : 1;
    sp.scale.set(TYPE_SCALE[type] * dir, TYPE_SCALE[type]);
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
      const main = this.frames[c.type]!;
      if (c.age < fallTime) {
        const f = Math.min(DEATH_COUNT - 1, Math.floor(c.age * DEATH_FPS));
        sp.texture = main[DEATH_START + f];
        sp.alpha = 1;
      } else {
        sp.texture = main[DEATH_START + DEATH_COUNT - 1];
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
  private static progressFrame(timer: number, total: number, count: number): number {
    const prog = total > 0 ? 1 - timer / total : 1;
    const f = Math.floor(prog * count);
    return f < 0 ? 0 : f >= count ? count - 1 : f;
  }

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

  // ───────────────────────────── Sheet building (chapter load only) ─────────────────────────────

  /** Paints one archetype's sheet and flash sheet if they aren't baked yet; returns its main cells. */
  private ensure(t: number): Texture[] {
    const have = this.frames[t];
    if (have) return have;
    const { main, flash } = EnemyAnimator.buildTypeSheets(t);
    const src = Texture.from(main).source;
    const fsrc = Texture.from(flash).source;
    const cells: Texture[] = [];
    for (let i = 0; i < MAIN_CELLS; i++) {
      cells.push(
        new Texture({
          source: src,
          frame: new Rectangle((i % SHEET_COLS) * CELL, Math.floor(i / SHEET_COLS) * CELL, CELL, CELL),
        }),
      );
    }
    const fcells: Texture[] = [];
    for (let i = 0; i < FLASH_CELLS; i++) {
      fcells.push(
        new Texture({
          source: fsrc,
          frame: new Rectangle(
            (i % SHEET_COLS) * FLASH_CELL,
            Math.floor(i / SHEET_COLS) * FLASH_CELL,
            FLASH_CELL,
            FLASH_CELL,
          ),
        }),
      );
    }
    this.frames[t] = cells;
    this.flashFrames[t] = fcells;
    return cells;
  }

  /** Main sheet (side + 3/4 front + 3/4 back) and the half-size white silhouettes of its live cells. */
  public static buildTypeSheets(t: number): { main: HTMLCanvasElement; flash: HTMLCanvasElement } {
    const main = document.createElement("canvas");
    main.width = CELL * SHEET_COLS;
    main.height = CELL * Math.ceil(MAIN_CELLS / SHEET_COLS);
    const ctx = main.getContext("2d")!;
    const flash = document.createElement("canvas");
    flash.width = FLASH_CELL * SHEET_COLS;
    flash.height = FLASH_CELL * Math.ceil(FLASH_CELLS / SHEET_COLS);
    const fctx = flash.getContext("2d")!;

    const mk = (): HTMLCanvasElement => {
      const c = document.createElement("canvas");
      c.width = CELL;
      c.height = CELL;
      return c;
    };
    const cell = mk();
    const cctx = cell.getContext("2d")!;
    const scratch = mk();
    const sil = mk();
    const white = mk();
    const wctx = white.getContext("2d")!;

    const put = (mainIdx: number, flashIdx: number): void => {
      ctx.drawImage(cell, (mainIdx % SHEET_COLS) * CELL, Math.floor(mainIdx / SHEET_COLS) * CELL);
      if (flashIdx < 0) return;
      wctx.globalCompositeOperation = "source-over";
      wctx.clearRect(0, 0, CELL, CELL);
      wctx.drawImage(cell, 0, 0);
      wctx.globalCompositeOperation = "source-in";
      wctx.fillStyle = "#fff4ea";
      wctx.fillRect(0, 0, CELL, CELL);
      fctx.drawImage(
        white,
        (flashIdx % SHEET_COLS) * FLASH_CELL,
        Math.floor(flashIdx / SHEET_COLS) * FLASH_CELL,
        FLASH_CELL,
        FLASH_CELL,
      );
    };

    for (let c = 0; c < CLIP_ORDER.length; c++) {
      const clip = CLIP_ORDER[c];
      const { start, count } = CLIP_LAYOUT[clip];
      for (let f = 0; f < count; f++) {
        const idx = start + f;
        cctx.clearRect(0, 0, CELL, CELL);
        paintFrame(cctx, scratch, sil, t, clip, f, FOOT_X, FOOT_Y, "SIDE");
        put(idx, idx < LIVE_FRAMES ? idx : -1);
        if (idx < VIEW_FRAMES) {
          const views: readonly EnemyView[] = ["FRONT", "BACK"];
          for (let v = 0; v < 2; v++) {
            cctx.clearRect(0, 0, CELL, CELL);
            paintFrame(cctx, scratch, sil, t, clip, f, FOOT_X, FOOT_Y, views[v]);
            put((v === 0 ? MAIN_FRONT : MAIN_BACK) + idx, (v === 0 ? FLASH_FRONT : FLASH_BACK) + idx);
          }
        }
      }
    }
    return { main, flash };
  }
}
