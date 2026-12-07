import { Container, Sprite, Texture } from 'pixi.js';

export type OverdriveWeaponStyle = 'saber' | 'fist' | 'spear';

export interface OverdriveThemeMeta {
  title: string;
  hanja: string;
  sealHanja: string;
  banner: string;
  radius: number;
  primaryColor: number;
  accentColor: number;
  knockback: number;
}

export const OVERDRIVE_THEMES: Record<OverdriveWeaponStyle, OverdriveThemeMeta> = {
  saber: {
    title: '패왕검역',
    hanja: '霸王劍域',
    sealHanja: '劍域',
    banner: '【 패왕검역 (霸王劍域) 】 사방 무한 발도 검기 난무!',
    radius: 148,
    primaryColor: 0xb81d13,
    accentColor: 0xffd54f,
    knockback: 115,
  },
  fist: {
    title: '금강불괴',
    hanja: '金剛不壞',
    sealHanja: '金剛',
    banner: '【 금강불괴 (金剛不壞) 】 사방 무한 나한 정권 난무!',
    radius: 138,
    primaryColor: 0xd99b26,
    accentColor: 0xfff5cc,
    knockback: 210,
  },
  spear: {
    title: '뇌창폭풍',
    hanja: '雷槍暴風',
    sealHanja: '雷槍',
    banner: '【 뇌창폭풍 (雷槍暴風) 】 사방 무한 쾌창 찌르기 난무!',
    radius: 166,
    primaryColor: 0x257485,
    accentColor: 0xb8f6ff,
    knockback: 135,
  },
};

export function resolveOverdriveStyle(weaponId: string): OverdriveWeaponStyle {
  if (weaponId === 'fist') return 'fist';
  if (weaponId === 'spear') return 'spear';
  return 'saber';
}

interface FxSpriteSlot {
  sprite: Sprite;
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  rotSpeed: number;
  sx0: number;
  sy0: number;
  sx1: number;
  sy1: number;
  age: number;
  maxAge: number;
  alpha0: number;
}

const MAX_SLOTS = 56;
const TAU = Math.PI * 2;

function bakeCanvasTex(
  w: number,
  h: number,
  paint: (ctx: CanvasRenderingContext2D) => void
): Texture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  paint(ctx);
  const tex = Texture.from(c);
  tex.source.scaleMode = 'nearest';
  return tex;
}

/**
 * Sumi-e Dry-Brush & Pixel-Art VFX Engine for Weapon-Specific Parry & Overdrive Infinite Flurry (Zero-GC).
 * Zero geometric circles/octagons/straight vectors — every effect uses pre-baked organic brush-stroke textures:
 * - Parry:
 *   - saber: crossed X sumi-e ink-crimson blade flash
 *   - fist:  omni-directional golden-ink Arhat palm shockwave rupture
 *   - spear: 360° azure-ink staff spin sweep + 3 piercing spear-wind streaks
 * - Overdrive (5s):
 *   - Activation blast + rapid 0.095s 360° infinite weapon flurry around the hero + flowing organic ink wisps
 */
export class OverdriveFX {
  private readonly saberSlashTex: Texture;
  private readonly saberXTex: Texture;
  private readonly fistPalmTex: Texture;
  private readonly fistRuptureTex: Texture;
  private readonly spearThrustTex: Texture;
  private readonly spearSpinTex: Texture;
  private readonly inkWispTex: Texture;

  private readonly slots: FxSpriteSlot[] = [];
  private wispTimer = 0;

  constructor(slashLayer: Container) {
    this.saberSlashTex = this.bakeSaberBrushSlash();
    this.saberXTex = this.bakeSaberParryX();
    this.fistPalmTex = this.bakeFistPalmBurst();
    this.fistRuptureTex = this.bakeFistParryRupture();
    this.spearThrustTex = this.bakeSpearThrustStreak();
    this.spearSpinTex = this.bakeSpearParrySpin();
    this.inkWispTex = this.bakeInkWisp();

    for (let i = 0; i < MAX_SLOTS; i++) {
      const sp = new Sprite(this.saberSlashTex);
      sp.anchor.set(0.5, 0.5);
      sp.visible = false;
      slashLayer.addChild(sp);
      this.slots.push({
        sprite: sp,
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        rotSpeed: 0,
        sx0: 1,
        sy0: 1,
        sx1: 1,
        sy1: 1,
        age: 0,
        maxAge: 0.25,
        alpha0: 1,
      });
    }
  }

  public clear(): void {
    this.wispTimer = 0;
    for (let i = 0; i < MAX_SLOTS; i++) {
      this.slots[i].active = false;
      this.slots[i].sprite.visible = false;
    }
  }

  private emit(
    tex: Texture,
    x: number,
    y: number,
    angle: number,
    vx: number,
    vy: number,
    sx0: number,
    sy0: number,
    sx1: number,
    sy1: number,
    maxAge: number,
    rotSpeed = 0,
    tint = 0xffffff,
    alpha0 = 1,
    anchorX = 0.5,
    anchorY = 0.5
  ): void {
    for (let i = 0; i < MAX_SLOTS; i++) {
      const s = this.slots[i];
      if (s.active) continue;
      s.active = true;
      s.x = x;
      s.y = y;
      s.vx = vx;
      s.vy = vy;
      s.rotSpeed = rotSpeed;
      s.sx0 = sx0;
      s.sy0 = sy0;
      s.sx1 = sx1;
      s.sy1 = sy1;
      s.age = 0;
      s.maxAge = maxAge;
      s.alpha0 = alpha0;
      s.sprite.texture = tex;
      s.sprite.anchor.set(anchorX, anchorY);
      s.sprite.position.set(x, y);
      s.sprite.rotation = angle;
      s.sprite.scale.set(sx0, sy0);
      s.sprite.tint = tint;
      s.sprite.alpha = alpha0;
      s.sprite.visible = true;
      return;
    }
  }

  /** Weapon-specific Parry Counter VFX (검 X자 발도 / 권 전방위 금강 장풍 파열 / 창 360° 회전 막기+관통 창풍) */
  public spawnParryCounter(weaponId: string, x: number, y: number, facingAngle: number): void {
    const style = resolveOverdriveStyle(weaponId);

    if (style === 'saber') {
      // Crossed X sumi-e ink-crimson parry flash + twin razor arcs
      this.emit(this.saberXTex, x, y - 6, facingAngle * 0.25, 0, 0, 1.15, 1.15, 2.05, 2.05, 0.34, 0.45, 0xffffff, 1);
      this.emit(
        this.saberSlashTex,
        x + Math.cos(facingAngle) * 26,
        y + Math.sin(facingAngle) * 26,
        facingAngle,
        Math.cos(facingAngle) * 90,
        Math.sin(facingAngle) * 90,
        1.25,
        1.25,
        1.75,
        1.5,
        0.26,
        0.8
      );
      this.emit(
        this.saberSlashTex,
        x - Math.cos(facingAngle) * 22,
        y - Math.sin(facingAngle) * 22,
        facingAngle + Math.PI,
        -Math.cos(facingAngle) * 75,
        -Math.sin(facingAngle) * 75,
        1.1,
        -1.1,
        1.55,
        -1.35,
        0.24,
        -0.8
      );
    } else if (style === 'fist') {
      // Omni-directional golden-ink Arhat shockwave rupture + 6 radial palm blasts
      this.emit(this.fistRuptureTex, x, y, 0, 0, 0, 0.85, 0.85, 2.15, 2.15, 0.36, 1.4, 0xffffff, 1);
      for (let k = 0; k < 6; k++) {
        const a = facingAngle + (k * TAU) / 6;
        this.emit(
          this.fistPalmTex,
          x + Math.cos(a) * 28,
          y + Math.sin(a) * 28,
          a,
          Math.cos(a) * 240,
          Math.sin(a) * 240,
          0.75,
          0.75,
          1.35,
          1.35,
          0.3,
          0
        );
      }
    } else {
      // 360° azure-ink staff spin deflection + 3 blazing piercing spear-wind streaks
      this.emit(this.spearSpinTex, x, y, facingAngle, 0, 0, 1.0, 1.0, 2.05, 2.05, 0.36, 7.5, 0xffffff, 1);
      for (let k = 0; k < 3; k++) {
        const a = facingAngle + (k * TAU) / 3;
        this.emit(
          this.spearThrustTex,
          x + Math.cos(a) * 18,
          y + Math.sin(a) * 18,
          a,
          Math.cos(a) * 320,
          Math.sin(a) * 320,
          1.1,
          1.15,
          1.65,
          0.85,
          0.28,
          0,
          0xffffff,
          1,
          0.12,
          0.5
        );
      }
    }
  }

  /** Dramatic 1-shot activation explosion when Overdrive starts */
  public spawnActivation(weaponId: string, x: number, y: number): void {
    const style = resolveOverdriveStyle(weaponId);
    if (style === 'saber') {
      this.emit(this.saberXTex, x, y - 6, 0, 0, 0, 1.4, 1.4, 2.7, 2.7, 0.44, 0.6);
      for (let k = 0; k < 4; k++) {
        const a = (k * TAU) / 4 + 0.35;
        this.emit(
          this.saberSlashTex,
          x + Math.cos(a) * 36,
          y + Math.sin(a) * 36,
          a,
          Math.cos(a) * 160,
          Math.sin(a) * 160,
          1.2,
          k % 2 ? -1.2 : 1.2,
          1.9,
          k % 2 ? -1.6 : 1.6,
          0.32,
          k % 2 ? -1.4 : 1.4
        );
      }
    } else if (style === 'fist') {
      this.emit(this.fistRuptureTex, x, y, 0, 0, 0, 1.0, 1.0, 2.65, 2.65, 0.46, 1.8);
      for (let k = 0; k < 6; k++) {
        const a = (k * TAU) / 6;
        this.emit(
          this.fistPalmTex,
          x + Math.cos(a) * 32,
          y + Math.sin(a) * 32,
          a,
          Math.cos(a) * 280,
          Math.sin(a) * 280,
          0.95,
          0.95,
          1.6,
          1.6,
          0.34,
          0
        );
      }
    } else {
      this.emit(this.spearSpinTex, x, y, 0, 0, 0, 1.2, 1.2, 2.55, 2.55, 0.44, 8.5);
      for (let k = 0; k < 6; k++) {
        const a = (k * TAU) / 6;
        this.emit(
          this.spearThrustTex,
          x + Math.cos(a) * 20,
          y + Math.sin(a) * 20,
          a,
          Math.cos(a) * 340,
          Math.sin(a) * 340,
          1.15,
          1.2,
          1.85,
          0.85,
          0.32,
          0,
          0xffffff,
          1,
          0.1,
          0.5
        );
      }
    }
  }

  /**
   * Omni-Directional Infinite Basic-Attack Flurry strike (fires every ~0.095s during Overdrive!).
   * No geometric shapes — crisp dry-brush weapon strokes flying out in all directions around the hero!
   */
  public spawnFlurryStrike(
    weaponId: string,
    x: number,
    y: number,
    angle: number,
    reach: number,
    step: number
  ): void {
    const style = resolveOverdriveStyle(weaponId);
    const flip = step % 2 === 0 ? 1 : -1;

    if (style === 'saber') {
      // Rapid 360° crimson-ink crescent saber cuts around hero
      const dist = reach * 0.44;
      this.emit(
        this.saberSlashTex,
        x + Math.cos(angle) * dist,
        y + Math.sin(angle) * dist,
        angle,
        Math.cos(angle) * 115,
        Math.sin(angle) * 115,
        1.05,
        1.05 * flip,
        1.52,
        1.32 * flip,
        0.2,
        flip * 1.6
      );
    } else if (style === 'fist') {
      // Rapid 360° golden-ink Arhat palm / straight-punch shock bursts
      const dist = reach * 0.35;
      this.emit(
        this.fistPalmTex,
        x + Math.cos(angle) * dist,
        y + Math.sin(angle) * dist,
        angle,
        Math.cos(angle) * 290,
        Math.sin(angle) * 290,
        0.72,
        0.72 * flip,
        1.34,
        1.34 * flip,
        0.22,
        0
      );
    } else {
      // Rapid 360° azure-ink razor spear lunges
      const dist = 16;
      this.emit(
        this.spearThrustTex,
        x + Math.cos(angle) * dist,
        y + Math.sin(angle) * dist,
        angle,
        Math.cos(angle) * 340,
        Math.sin(angle) * 340,
        0.95,
        0.95 * flip,
        1.52,
        0.72 * flip,
        0.19,
        0,
        0xffffff,
        1,
        0.1,
        0.5
      );
    }
  }

  public update(
    dt: number,
    weaponId: string,
    px: number,
    py: number,
    overdriveRemaining: number
  ): void {
    // Organic flowing ink wisps swirling loosely around hero during Overdrive (no static circles!)
    if (overdriveRemaining > 0) {
      this.wispTimer -= dt;
      if (this.wispTimer <= 0) {
        this.wispTimer = 0.06;
        const style = resolveOverdriveStyle(weaponId);
        const tint = style === 'fist' ? 0xe0a82e : style === 'spear' ? 0x3b9fb3 : 0xb81d13;
        const a = Math.random() * TAU;
        const r = 18 + Math.random() * 24;
        const tang = a + Math.PI * 0.5;
        this.emit(
          this.inkWispTex,
          px + Math.cos(a) * r,
          py - 6 + Math.sin(a) * r * 0.7,
          tang,
          Math.cos(tang) * 95,
          Math.sin(tang) * 65 - 24,
          0.95,
          0.95,
          1.45,
          0.55,
          0.26,
          2.2,
          Math.random() < 0.38 ? 0x1a1817 : tint,
          0.68
        );
      }
    }

    for (let i = 0; i < MAX_SLOTS; i++) {
      const s = this.slots[i];
      if (!s.active) continue;
      s.age += dt;
      if (s.age >= s.maxAge) {
        s.active = false;
        s.sprite.visible = false;
        continue;
      }
      const u = s.age / s.maxAge;
      const ease = 1 - (1 - u) * (1 - u);
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vx *= Math.exp(-3.2 * dt);
      s.vy *= Math.exp(-3.2 * dt);
      s.sprite.position.set(s.x, s.y);
      s.sprite.rotation += s.rotSpeed * dt;
      s.sprite.scale.set(
        s.sx0 + (s.sx1 - s.sx0) * ease,
        s.sy0 + (s.sy1 - s.sy0) * ease
      );
      s.sprite.alpha = s.alpha0 * (u < 0.2 ? 1 : (1 - u) / 0.8);
    }
  }

  // ──────────────────── Sumi-e Dry-Brush & Pixel Texture Bakers (Run Once) ────────────────────

  /** Rough dry-brush crimson+ink saber crescent slash with jagged bristles & ink droplets */
  private bakeSaberBrushSlash(): Texture {
    return bakeCanvasTex(96, 68, (ctx) => {
      const cx = 30;
      const cy = 34;
      // Outer ragged dry-ink bristle crescent
      for (let step = 0; step <= 44; step++) {
        const t = step / 44;
        const a = -1.18 + t * 2.36;
        const taper = Math.sin(t * Math.PI);
        const jitter = Math.sin(step * 2.7) * 2.4;
        const r = 46 + jitter;
        const w = Math.max(2, Math.round(taper * 15));
        const x = Math.round(cx + Math.cos(a) * r);
        const y = Math.round(cy + Math.sin(a) * r * 0.78);
        ctx.fillStyle = 'rgba(26, 24, 23, 0.88)';
        ctx.fillRect(x - w, y - Math.round(w * 0.5), w + 2, w);
        // Crimson inner blade body
        const cw = Math.max(2, Math.round(taper * 10));
        ctx.fillStyle = '#c41e14';
        ctx.fillRect(x - cw + 2, y - Math.round(cw * 0.45), cw, cw);
        // Razor cream-white cutting highlight
        if (taper > 0.25) {
          ctx.fillStyle = '#fff5d6';
          ctx.fillRect(x + 1, y - 1, 3, 3);
        }
        // Trailing ink splatter dots
        if (step % 5 === 0) {
          ctx.fillStyle = step % 10 === 0 ? '#b81d13' : '#1a1817';
          ctx.fillRect(x - w - 5 - (step % 4), y + ((step % 3) - 1) * 3, 3, 3);
        }
      }
    });
  }

  /** Crossed X sumi-e ink-crimson blade flash for saber Parry */
  private bakeSaberParryX(): Texture {
    return bakeCanvasTex(112, 112, (ctx) => {
      const cx = 56;
      const cy = 56;
      const drawStroke = (angle: number) => {
        for (let i = -44; i <= 44; i += 2) {
          const u = 1 - Math.abs(i) / 46;
          const thick = Math.max(2, Math.round(u * 13));
          const j = Math.sin(i * 0.65) * 1.8;
          const bx = Math.round(cx + Math.cos(angle) * i - Math.sin(angle) * j);
          const by = Math.round(cy + Math.sin(angle) * i + Math.cos(angle) * j);
          ctx.fillStyle = 'rgba(26, 24, 23, 0.9)';
          ctx.fillRect(bx - thick, by - thick, thick * 2, thick * 2);
          const ct = Math.max(1, Math.round(u * 8));
          ctx.fillStyle = '#d91c12';
          ctx.fillRect(bx - ct, by - ct, ct * 2, ct * 2);
          if (u > 0.2) {
            const wt = Math.max(1, Math.round(u * 3));
            ctx.fillStyle = '#fff8dc';
            ctx.fillRect(bx - wt, by - wt, wt * 2, wt * 2);
          }
        }
      };
      drawStroke(Math.PI * 0.22);
      drawStroke(-Math.PI * 0.28);
      // Golden steel-clash center glint + ink droplets
      ctx.fillStyle = '#ffca3a';
      ctx.fillRect(cx - 10, cy - 2, 20, 4);
      ctx.fillRect(cx - 2, cy - 10, 4, 20);
      ctx.fillStyle = '#fffbe6';
      ctx.fillRect(cx - 5, cy - 5, 10, 10);
      for (let k = 0; k < 12; k++) {
        const a = (k * TAU) / 12 + 0.2;
        const d = 26 + (k % 3) * 11;
        ctx.fillStyle = k % 3 === 0 ? '#ffca3a' : k % 2 === 0 ? '#1a1817' : '#b81d13';
        ctx.fillRect(Math.round(cx + Math.cos(a) * d), Math.round(cy + Math.sin(a) * d), 3, 3);
      }
    });
  }

  /** Sumi-e golden-ink Arhat palm impact burst (pixelated dry-brush fist wave) */
  private bakeFistPalmBurst(): Texture {
    return bakeCanvasTex(72, 72, (ctx) => {
      const cx = 36;
      const cy = 36;
      // Forward-facing ragged ink-gold palm shock cone
      for (let step = 0; step <= 26; step++) {
        const t = step / 26;
        const a = -0.95 + t * 1.9;
        const taper = Math.sin(t * Math.PI);
        const r = 20 + Math.sin(step * 2.1) * 2;
        const x = Math.round(cx + Math.cos(a) * r);
        const y = Math.round(cy + Math.sin(a) * r);
        const sz = Math.max(2, Math.round(taper * 10));
        ctx.fillStyle = 'rgba(26, 24, 23, 0.82)';
        ctx.fillRect(x - sz, y - Math.round(sz * 0.6), sz * 2, sz + 2);
        ctx.fillStyle = '#e0a21e';
        ctx.fillRect(x - sz + 2, y - Math.round(sz * 0.4), sz * 2 - 3, sz - 1);
        if (taper > 0.35) {
          ctx.fillStyle = '#fff8dc';
          ctx.fillRect(x, y - 2, 4, 4);
        }
      }
      // Golden fist/palm core mark in center
      ctx.fillStyle = '#1a1817';
      ctx.fillRect(cx - 8, cy - 9, 14, 18);
      ctx.fillStyle = '#ffca3a';
      ctx.fillRect(cx - 6, cy - 7, 10, 14);
      ctx.fillStyle = '#fffbe6';
      ctx.fillRect(cx - 3, cy - 4, 5, 8);
      // 4 finger knuckle strike notches
      for (let f = -1; f <= 2; f++) {
        ctx.fillStyle = '#ffdf78';
        ctx.fillRect(cx + 5, cy - 7 + f * 4, 5, 2);
      }
    });
  }

  /** Jagged radial dry-brush golden-ink shockwave rupture for fist Parry */
  private bakeFistParryRupture(): Texture {
    return bakeCanvasTex(128, 128, (ctx) => {
      const cx = 64;
      const cy = 64;
      // 16 uneven dry-brush golden-ink shock rays + broken ink ring fragments (zero smooth circle!)
      for (let k = 0; k < 16; k++) {
        const a = (k * TAU) / 16 + (k % 2 ? 0.08 : -0.05);
        const len = 36 + (k % 3) * 10;
        for (let r = 16; r <= len; r += 3) {
          const u = 1 - (r - 16) / (len - 14);
          const w = Math.max(2, Math.round(u * 8));
          const px = Math.round(cx + Math.cos(a) * r);
          const py = Math.round(cy + Math.sin(a) * r);
          ctx.fillStyle = 'rgba(26, 24, 23, 0.85)';
          ctx.fillRect(px - w, py - w, w * 2, w * 2);
          ctx.fillStyle = k % 2 === 0 ? '#ffca3a' : '#d98f16';
          ctx.fillRect(px - w + 1, py - w + 1, Math.max(2, w * 2 - 2), Math.max(2, w * 2 - 2));
        }
      }
      // Broken dry-brush golden ink ring chunks
      for (let s = 0; s < 48; s++) {
        if (s % 6 === 0) continue;
        const a = (s / 48) * TAU;
        const r = 38 + Math.sin(s * 3.1) * 4;
        const px = Math.round(cx + Math.cos(a) * r);
        const py = Math.round(cy + Math.sin(a) * r);
        ctx.fillStyle = s % 3 === 0 ? '#1a1817' : '#fff3c4';
        ctx.fillRect(px - 2, py - 2, 5, 5);
      }
    });
  }

  /** Razor-sharp azure-jade & ink piercing spear lunge streak */
  private bakeSpearThrustStreak(): Texture {
    return bakeCanvasTex(120, 34, (ctx) => {
      const cy = 17;
      for (let x = 6; x <= 114; x += 2) {
        const u = (x - 6) / 108;
        const tipFade = u > 0.78 ? (1 - u) / 0.22 : Math.min(1, u / 0.25);
        const halfH = Math.max(1, Math.round(tipFade * 9 + Math.sin(x * 0.45) * 1.3));
        // Dark ink outer wind edge
        ctx.fillStyle = 'rgba(26, 24, 23, 0.82)';
        ctx.fillRect(x, cy - halfH - 1, 3, halfH * 2 + 2);
        // Azure-jade body
        const innerH = Math.max(1, Math.round(tipFade * 6));
        ctx.fillStyle = '#2b8a9c';
        ctx.fillRect(x, cy - innerH, 3, innerH * 2);
        // Blazing silver-white needle core
        if (u > 0.22) {
          ctx.fillStyle = '#e6fcff';
          ctx.fillRect(x, cy - 2, 3, 4);
        }
        // Feathered wind bristles peeling off the sides
        if (x % 14 === 0 && u > 0.25 && u < 0.85) {
          ctx.fillStyle = '#b8f6ff';
          ctx.fillRect(x - 6, cy - halfH - 4, 6, 2);
          ctx.fillRect(x - 4, cy + halfH + 2, 6, 2);
        }
      }
    });
  }

  /** Whirling 360° azure-ink dry-brush staff spin deflection for spear Parry */
  private bakeSpearParrySpin(): Texture {
    return bakeCanvasTex(128, 128, (ctx) => {
      const cx = 64;
      const cy = 64;
      for (let arm = 0; arm < 2; arm++) {
        const base = arm * Math.PI;
        for (let step = 0; step <= 48; step++) {
          const t = step / 48;
          const a = base + t * (Math.PI * 0.92);
          const taper = Math.sin(t * Math.PI);
          const r = 44 + Math.sin(step * 1.9) * 3;
          const w = Math.max(2, Math.round(taper * 11));
          const x = Math.round(cx + Math.cos(a) * r);
          const y = Math.round(cy + Math.sin(a) * r);
          ctx.fillStyle = 'rgba(26, 24, 23, 0.86)';
          ctx.fillRect(x - w, y - w, w * 2, w * 2);
          const cw = Math.max(2, Math.round(taper * 7));
          ctx.fillStyle = '#2b8a9c';
          ctx.fillRect(x - cw, y - cw, cw * 2, cw * 2);
          if (taper > 0.35) {
            ctx.fillStyle = '#e6fcff';
            ctx.fillRect(x - 2, y - 2, 4, 4);
          }
          if (step % 8 === 0) {
            ctx.fillStyle = '#b8f6ff';
            ctx.fillRect(Math.round(cx + Math.cos(a) * (r + 10)), Math.round(cy + Math.sin(a) * (r + 10)), 3, 3);
          }
        }
      }
    });
  }

  /** Organic dry-brush ink-mist wisp (tinted per weapon during Overdrive) */
  private bakeInkWisp(): Texture {
    return bakeCanvasTex(30, 16, (ctx) => {
      for (let x = 2; x < 28; x += 2) {
        const t = (x - 2) / 26;
        const h = Math.max(2, Math.round(Math.sin(t * Math.PI) * 9));
        ctx.fillStyle = `rgba(255, 255, 255, ${(0.45 + Math.sin(t * Math.PI) * 0.5).toFixed(2)})`;
        ctx.fillRect(x, 8 - Math.round(h * 0.5), 2, h);
      }
    });
  }
}
