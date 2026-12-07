import { Graphics } from 'pixi.js';
import type { ArenaGimmick } from '@/systems/ArenaGimmickSystem';

type BurstKind = 'KEG_BLAST' | 'GOLD_PILLAR' | 'CART_SHATTER';

interface GimmickBurst {
  active: boolean;
  kind: BurstKind;
  x: number;
  y: number;
  radius: number;
  age: number;
  maxAge: number;
  seed: number;
}

const MAX_BURSTS = 16;
const TAU = Math.PI * 2;

/**
 * Upgraded 2.5D Ink-Wash Renderer & Zero-GC Burst VFX for the 3 Arena Interactive Objects:
 * - 화약 술독 (POWDER_KEG): 2.5D clay jar + rope/talisman + sizzling fuse -> triple blast + clay shards + scorch crater
 * - 금빛 진법석 (GOLD_ARRAY): Rotating Bagua octagon + bobbing rune stele -> soaring golden qi pillar + Bagua shockwave
 * - 황실 군수 수레 (IMPERIAL_CART): 2.5D spoked-wheel lacquer wagon + banner -> splinter shatter + bouncing gold coins
 */
export class ArenaGimmickFX {
  private readonly bursts: GimmickBurst[] = [];

  constructor() {
    for (let i = 0; i < MAX_BURSTS; i++) {
      this.bursts.push({
        active: false,
        kind: 'KEG_BLAST',
        x: 0,
        y: 0,
        radius: 155,
        age: 0,
        maxAge: 1.0,
        seed: 0,
      });
    }
  }

  public clear(): void {
    for (let i = 0; i < MAX_BURSTS; i++) {
      this.bursts[i].active = false;
    }
  }

  public spawnKegExplosion(x: number, y: number, radius: number): void {
    this.spawn('KEG_BLAST', x, y, radius, 1.35);
  }

  public spawnGoldArrayBurst(x: number, y: number): void {
    this.spawn('GOLD_PILLAR', x, y, 110, 0.95);
  }

  public spawnCartShatter(x: number, y: number): void {
    this.spawn('CART_SHATTER', x, y, 85, 0.9);
  }

  private spawn(kind: BurstKind, x: number, y: number, radius: number, maxAge: number): void {
    for (let i = 0; i < MAX_BURSTS; i++) {
      const b = this.bursts[i];
      if (b.active) continue;
      b.active = true;
      b.kind = kind;
      b.x = x;
      b.y = y;
      b.radius = radius;
      b.age = 0;
      b.maxAge = maxAge;
      b.seed = (x * 0.013 + y * 0.029) % TAU;
      return;
    }
  }

  public update(dt: number): void {
    for (let i = 0; i < MAX_BURSTS; i++) {
      const b = this.bursts[i];
      if (!b.active) continue;
      b.age += dt;
      if (b.age >= b.maxAge) {
        b.active = false;
      }
    }
  }

  /**
   * Draws grounded objects & ground craters onto `groundGfx`, and elevated glows / pillars / shards onto `overlayGfx`.
   */
  public render(
    groundGfx: Graphics,
    overlayGfx: Graphics,
    pool: readonly ArenaGimmick[],
    timeSec: number
  ): void {
    const pulse = 0.5 + 0.5 * Math.sin(timeSec * 6.5);
    const fastFlicker = 0.5 + 0.5 * Math.sin(timeSec * 24.0);

    // 1. Render lingering / active burst VFX (craters, pillars, flying shards, bouncing coins)
    for (let i = 0; i < MAX_BURSTS; i++) {
      const b = this.bursts[i];
      if (!b.active) continue;
      const u = Math.min(1, b.age / b.maxAge);
      const fade = 1 - u;

      if (b.kind === 'KEG_BLAST') {
        // Persistent scorched ink crater on hanji paper
        groundGfx.circle(b.x, b.y, b.radius * 0.62).fill({ color: 0x1a1817, alpha: 0.24 * fade });
        groundGfx.circle(b.x, b.y, b.radius * 0.42).fill({ color: 0x7a1c0e, alpha: 0.22 * fade });
        // Expanding fiery shockwave rings (first 40% of lifetime)
        if (u < 0.42) {
          const w = u / 0.42;
          const wf = 1 - w;
          const curR = b.radius * (0.28 + 0.78 * (1 - (1 - w) * (1 - w)));
          overlayGfx.circle(b.x, b.y, curR).fill({ color: 0xd94814, alpha: 0.26 * wf });
          overlayGfx.circle(b.x, b.y, curR).stroke({ width: 6 * wf + 1, color: 0xff6b35, alpha: 0.92 * wf });
          overlayGfx.circle(b.x, b.y, curR * 0.76).stroke({ width: 3 * wf + 1, color: 0xfff5d6, alpha: 0.95 * wf });
          overlayGfx.circle(b.x, b.y, curR * 1.06).stroke({ width: 2.5, color: 0x1a1817, alpha: 0.65 * wf });
        }
        // 8 shattered terracotta jar shards flying outward with parabolic arc
        if (u < 0.65) {
          const su = u / 0.65;
          const sf = 1 - su;
          const lift = Math.sin(su * Math.PI) * 38;
          for (let k = 0; k < 8; k++) {
            const a = b.seed + (k * TAU) / 8 + 0.18 * (k % 2);
            const dist = (22 + (k % 3) * 14) + su * (b.radius * 0.78);
            const sx = b.x + Math.cos(a) * dist;
            const sy = b.y + Math.sin(a) * dist - lift;
            const sz = 4.5 + (k % 2) * 2;
            overlayGfx.rect(sx - sz * 0.5, sy - sz * 0.5, sz, sz * 0.75).fill({
              color: k % 2 === 0 ? 0x5c3a28 : 0xb81d13,
              alpha: 0.92 * sf,
            });
            overlayGfx.rect(sx - sz * 0.5, sy - sz * 0.5, sz, sz * 0.75).stroke({
              width: 1,
              color: 0x1a1817,
              alpha: 0.8 * sf,
            });
          }
        }
      } else if (b.kind === 'GOLD_PILLAR') {
        // Ascending golden qi pillar + expanding Bagua double ring
        const curR = 32 + u * b.radius * 1.1;
        groundGfx.circle(b.x, b.y, curR).stroke({ width: 4 * fade + 1, color: 0xffca3a, alpha: 0.85 * fade });
        groundGfx.circle(b.x, b.y, curR * 0.75).stroke({ width: 2, color: 0x9a6b16, alpha: 0.7 * fade });
        // Vertical calligraphy light pillar rising skyward
        const beamW = (44 * (1 - u * 0.65));
        const beamH = 190 + u * 90;
        overlayGfx.rect(b.x - beamW * 0.5, b.y - beamH, beamW, beamH).fill({
          color: 0xffca3a,
          alpha: 0.28 * fade,
        });
        overlayGfx.rect(b.x - beamW * 0.22, b.y - beamH * 1.05, beamW * 0.44, beamH * 1.05).fill({
          color: 0xfff8dc,
          alpha: 0.58 * fade,
        });
        // 8 golden talisman sparks spiraling upward
        for (let k = 0; k < 8; k++) {
          const a = b.seed + (k * TAU) / 8 + u * 3.2;
          const r = 20 + u * 64;
          const px = b.x + Math.cos(a) * r;
          const py = b.y + Math.sin(a) * r * 0.48 - u * 110;
          overlayGfx.circle(px, py, 3.5 * fade + 1.2).fill({ color: 0xfff3c4, alpha: 0.95 * fade });
        }
      } else {
        // CART_SHATTER: violet lacquer splinters + 10 gleaming gold coins bouncing out!
        const ringR = 24 + u * b.radius * 1.15;
        groundGfx.circle(b.x, b.y, ringR).stroke({ width: 3.5 * fade + 1, color: 0xb983ff, alpha: 0.78 * fade });
        groundGfx.circle(b.x, b.y, ringR * 0.72).stroke({ width: 2.5 * fade + 1, color: 0xffca3a, alpha: 0.85 * fade });
        const bounceH = Math.abs(Math.sin(u * Math.PI * 2.2)) * (36 * fade);
        for (let k = 0; k < 10; k++) {
          const a = b.seed + (k * TAU) / 10;
          const dist = 14 + u * (54 + (k % 3) * 18);
          const cx = b.x + Math.cos(a) * dist;
          const cy = b.y + Math.sin(a) * dist - bounceH;
          if (k % 3 === 0) {
            // Lacquer wood splinter
            overlayGfx.rect(cx - 5, cy - 2, 10, 4).fill({ color: 0x3b2454, alpha: 0.9 * fade });
            overlayGfx.rect(cx - 5, cy - 2, 10, 4).stroke({ width: 1, color: 0xb983ff, alpha: 0.85 * fade });
          } else {
            // Gleaming gold coin with square hole
            overlayGfx.circle(cx, cy, 4.5).fill({ color: 0xffca3a, alpha: 0.96 * fade });
            overlayGfx.circle(cx, cy, 4.5).stroke({ width: 1.2, color: 0x7c4f0a, alpha: 0.9 * fade });
            overlayGfx.rect(cx - 1.3, cy - 1.3, 2.6, 2.6).fill({ color: 0x2b1d0e, alpha: 0.9 * fade });
          }
        }
      }
    }

    // 2. Render active 2.5D Arena Interactive Objects
    for (let i = 0; i < pool.length; i++) {
      const g = pool[i];
      if (!g.active) continue;

      if (g.kind === 'POWDER_KEG') {
        this.drawPowderKeg(groundGfx, overlayGfx, g, timeSec, pulse, fastFlicker);
      } else if (g.kind === 'GOLD_ARRAY') {
        this.drawGoldArray(groundGfx, overlayGfx, g, timeSec, pulse);
      } else {
        this.drawImperialCart(groundGfx, overlayGfx, g, timeSec, pulse);
      }
    }
  }

  /** 화약 술독: 2.5D terracotta powder keg + hemp rope + crimson 爆 talisman + sizzling fuse spark */
  private drawPowderKeg(
    groundGfx: Graphics,
    overlayGfx: Graphics,
    g: ArenaGimmick,
    timeSec: number,
    pulse: number,
    fastFlicker: number
  ): void {
    const x = g.x;
    const y = g.y;
    const r = g.radius;

    // Ground shadow + segmented crimson blast danger hint ring
    groundGfx.ellipse(x, y + 14, r + 5, 11).fill({ color: 0x1a1817, alpha: 0.3 });
    for (let seg = 0; seg < 8; seg++) {
      const a0 = timeSec * 0.45 + (seg * TAU) / 8;
      const ringR = r + 10 + pulse * 3;
      groundGfx
        .moveTo(x + Math.cos(a0) * ringR, y + 4 + Math.sin(a0) * ringR)
        .arc(x, y + 4, ringR, a0, a0 + 0.42)
        .stroke({ width: 1.8, color: 0xb81d13, alpha: 0.34 + pulse * 0.24 });
    }

    // 2.5D bulbous clay wine jar body (shaded rim + warm specular highlight)
    const bodyCol = g.hitFlash > 0 ? 0xffe4b5 : 0x4b2e21;
    groundGfx.ellipse(x, y + 2, r * 0.96, r * 0.88).fill({ color: bodyCol });
    groundGfx.ellipse(x - 4, y - 1, r * 0.56, r * 0.52).fill({ color: g.hitFlash > 0 ? 0xfff8dc : 0x6b4331, alpha: 0.65 });
    groundGfx.ellipse(x, y + 2, r * 0.96, r * 0.88).stroke({ width: 2.6, color: 0x1a1817 });

    // Braided hemp rope band around jar waist
    groundGfx.ellipse(x, y + 3, r * 0.95, r * 0.28).stroke({ width: 3, color: 0xb8935c, alpha: 0.92 });
    groundGfx.ellipse(x, y + 3, r * 0.95, r * 0.28).stroke({ width: 1, color: 0x3b2a1a, alpha: 0.75 });

    // Narrow earthen jar mouth & wooden cork
    groundGfx.ellipse(x, y - r * 0.76, r * 0.46, r * 0.22).fill({ color: 0x2c1b13 });
    groundGfx.ellipse(x, y - r * 0.76, r * 0.46, r * 0.22).stroke({ width: 2, color: 0x1a1817 });
    groundGfx.rect(x - 5, y - r * 0.98, 10, 7).fill({ color: 0x9c6e44 });
    groundGfx.rect(x - 5, y - r * 0.98, 10, 7).stroke({ width: 1.4, color: 0x1a1817 });

    // Diagonal crimson talisman paper seal pasted on front
    groundGfx.roundRect(x - 9, y - 7, 18, 16, 2).fill({ color: 0xb81d13 });
    groundGfx.roundRect(x - 9, y - 7, 18, 16, 2).stroke({ width: 1.4, color: 0xffdf8c });
    // Calligraphic inner cross glyph on seal
    groundGfx.moveTo(x - 4, y + 1).lineTo(x + 4, y + 1).moveTo(x, y - 3).lineTo(x, y + 5);
    groundGfx.stroke({ width: 1.6, color: 0xfff3d6 });

    // Sizzling curved fuse + animated orange-white spark starburst on overlayGfx!
    const fx = x + 6;
    const fy = y - r - 9;
    overlayGfx.moveTo(x + 1, y - r * 0.95).quadraticCurveTo(x + 8, y - r - 5, fx, fy);
    overlayGfx.stroke({ width: 2, color: 0x2c1b13 });

    const sparkR = 5.5 + fastFlicker * 3.2;
    overlayGfx.circle(fx, fy, sparkR).fill({ color: 0xff6b35, alpha: 0.78 });
    overlayGfx.circle(fx, fy, sparkR * 0.52).fill({ color: 0xfff8dc, alpha: 0.98 });
    // Tiny sparks hopping off the fuse
    for (let s = 0; s < 3; s++) {
      const sa = timeSec * 7 + s * 2.1;
      const sd = 5 + ((timeSec * 22 + s * 4) % 9);
      overlayGfx.circle(fx + Math.cos(sa) * sd, fy + Math.sin(sa) * sd - 2, 1.5).fill({
        color: s === 0 ? 0xfff8dc : 0xffaa33,
        alpha: 0.85,
      });
    }
  }

  /** 금빛 진법석: Rotating Bagua octagonal golden formation + levitating rune stele + rising qi wisps */
  private drawGoldArray(
    groundGfx: Graphics,
    overlayGfx: Graphics,
    g: ArenaGimmick,
    timeSec: number,
    pulse: number
  ): void {
    const x = g.x;
    const y = g.y;
    const r = g.radius;
    const rot = timeSec * (0.7 + g.charge * 1.9);
    const invRot = -timeSec * (1.1 + g.charge * 1.6);

    // Translucent golden formation floor aura
    groundGfx.circle(x, y, r).fill({ color: 0xc8861c, alpha: 0.1 + g.charge * 0.24 });

    // Outer rotating Bagua octagon
    for (let k = 0; k < 8; k++) {
      const a0 = rot + (k * TAU) / 8;
      const a1 = rot + ((k + 1) * TAU) / 8;
      const x0 = x + Math.cos(a0) * r;
      const y0 = y + Math.sin(a0) * r;
      const x1 = x + Math.cos(a1) * r;
      const y1 = y + Math.sin(a1) * r;
      if (k === 0) groundGfx.moveTo(x0, y0);
      groundGfx.lineTo(x1, y1);
    }
    groundGfx.closePath();
    groundGfx.stroke({ width: 2.5, color: 0x9a6b16, alpha: 0.85 });

    // Counter-rotating inner star square (8-point mystic formation)
    const ir = r * 0.72;
    for (let sq = 0; sq < 2; sq++) {
      const baseA = invRot + sq * (Math.PI * 0.25);
      for (let k = 0; k < 4; k++) {
        const a = baseA + (k * Math.PI) / 2;
        const px = x + Math.cos(a) * ir;
        const py = y + Math.sin(a) * ir;
        if (k === 0) groundGfx.moveTo(px, py);
        else groundGfx.lineTo(px, py);
      }
      groundGfx.closePath();
      groundGfx.stroke({ width: 1.5, color: 0xffca3a, alpha: 0.65 + pulse * 0.25 });
    }

    // 8 Bagua vertex lantern nodes
    for (let k = 0; k < 8; k++) {
      const a = rot + (k * TAU) / 8;
      const nx = x + Math.cos(a) * (r * 0.94);
      const ny = y + Math.sin(a) * (r * 0.94);
      groundGfx.circle(nx, ny, 2.8 + g.charge * 1.8).fill({
        color: g.charge > k / 8 ? 0xfff8dc : 0xd99b26,
        alpha: 0.9,
      });
    }

    // Live radial charge fill when hero occupies the formation
    if (g.charge > 0.01) {
      groundGfx
        .moveTo(x, y)
        .arc(x, y, r - 3, -Math.PI * 0.5, -Math.PI * 0.5 + g.charge * TAU)
        .lineTo(x, y)
        .fill({ color: 0xffca3a, alpha: 0.34 });
      groundGfx
        .moveTo(x, y - (r - 2))
        .arc(x, y, r - 2, -Math.PI * 0.5, -Math.PI * 0.5 + g.charge * TAU)
        .stroke({ width: 3.5, color: 0xfff8dc, alpha: 0.92 });
    }

    // Stone pedestal base + levitating carved obsidian-gold stele (진법 비석)
    const bob = Math.sin(timeSec * 4.2) * 3.5;
    groundGfx.ellipse(x, y + 12, 16, 7).fill({ color: 0x1a1817, alpha: 0.32 });
    groundGfx.ellipse(x, y + 9, 13, 6).fill({ color: 0x5c4c38 });
    groundGfx.ellipse(x, y + 9, 13, 6).stroke({ width: 1.6, color: 0x1a1817 });

    const sy = y - 8 + bob;
    // Pointed obsidian-jade tablet with glowing golden rune core
    overlayGfx
      .moveTo(x, sy - 18)
      .lineTo(x + 9, sy - 10)
      .lineTo(x + 8, sy + 11)
      .lineTo(x - 8, sy + 11)
      .lineTo(x - 9, sy - 10)
      .closePath()
      .fill({ color: 0x231e19 });
    overlayGfx
      .moveTo(x, sy - 18)
      .lineTo(x + 9, sy - 10)
      .lineTo(x + 8, sy + 11)
      .lineTo(x - 8, sy + 11)
      .lineTo(x - 9, sy - 10)
      .closePath()
      .stroke({ width: 2, color: 0xffca3a });

    // Glowing rune vertical spine on stele
    overlayGfx.moveTo(x, sy - 11).lineTo(x, sy + 6);
    overlayGfx.stroke({ width: 2.2, color: 0xfff3c4, alpha: 0.78 + pulse * 0.22 });
    overlayGfx.circle(x, sy - 5, 3 + g.charge * 2).fill({ color: 0xffca3a, alpha: 0.92 });

    // Rising golden qi wisps when charging
    if (g.charge > 0.05) {
      for (let w = 0; w < 4; w++) {
        const wu = (timeSec * 1.4 + w * 0.25) % 1;
        const wa = timeSec * 2.5 + (w * TAU) / 4;
        const wx = x + Math.cos(wa) * (r * 0.55);
        const wy = y + Math.sin(wa) * (r * 0.25) - wu * 46;
        overlayGfx.circle(wx, wy, 2.6 * (1 - wu) + 1).fill({ color: 0xfff8dc, alpha: 0.9 * (1 - wu) });
      }
    }
  }

  /** 황실 군수 수레: 2.5D spoked-wheel black-lacquer imperial supply wagon + fluttering purple pennant */
  private drawImperialCart(
    groundGfx: Graphics,
    overlayGfx: Graphics,
    g: ArenaGimmick,
    timeSec: number,
    pulse: number
  ): void {
    const jitter = g.hitFlash > 0 ? Math.sin(timeSec * 70) * 3 : 0;
    const x = g.x + jitter;
    const y = g.y;
    const r = g.radius;

    // Ground shadow + imperial violet treasure halo
    groundGfx.ellipse(x, y + 18, r + 10, 12).fill({ color: 0x1a1817, alpha: 0.34 });
    groundGfx.ellipse(x, y + 16, r + 14 + pulse * 3, 15).stroke({
      width: 1.6,
      color: 0xb983ff,
      alpha: 0.38 + pulse * 0.22,
    });

    // Left & right spoked wooden wheels with iron rims
    const wheelOffsets = [-r + 8, r - 8];
    for (let w = 0; w < 2; w++) {
      const wx = x + wheelOffsets[w];
      const wy = y + 13;
      groundGfx.circle(wx, wy, 10).fill({ color: 0x3b2618 });
      groundGfx.circle(wx, wy, 10).stroke({ width: 2.2, color: 0x1a1817 });
      groundGfx.circle(wx, wy, 4).fill({ color: 0xffca3a });
      for (let sp = 0; sp < 4; sp++) {
        const sa = (sp * Math.PI) / 4;
        groundGfx
          .moveTo(wx - Math.cos(sa) * 8, wy - Math.sin(sa) * 8)
          .lineTo(wx + Math.cos(sa) * 8, wy + Math.sin(sa) * 8)
          .stroke({ width: 1.2, color: 0xb8935c });
      }
    }

    // 2.5D Lacquer supply chest body
    const bodyCol = g.hitFlash > 0 ? 0xf2e4ff : 0x241830;
    groundGfx.roundRect(x - r, y - r * 0.65, r * 2, r * 1.25, 4).fill({ color: bodyCol });
    groundGfx.roundRect(x - r, y - r * 0.65, r * 2, r * 1.25, 4).stroke({ width: 2.6, color: 0x1a1817 });

    // Ornate curved imperial roof canopy
    groundGfx
      .moveTo(x - r - 4, y - r * 0.6)
      .quadraticCurveTo(x, y - r * 1.12, x + r + 4, y - r * 0.6)
      .lineTo(x + r, y - r * 0.45)
      .lineTo(x - r, y - r * 0.45)
      .closePath()
      .fill({ color: 0x432360 });
    groundGfx
      .moveTo(x - r - 4, y - r * 0.6)
      .quadraticCurveTo(x, y - r * 1.12, x + r + 4, y - r * 0.6)
      .stroke({ width: 2.2, color: 0xffca3a });

    // Purple brocade sash & golden imperial lockplate
    groundGfx.rect(x - r + 3, y - 3, (r - 3) * 2, 8).fill({ color: 0x5a3278 });
    groundGfx.rect(x - 7, y - 8, 14, 17).fill({ color: 0xffca3a });
    groundGfx.rect(x - 7, y - 8, 14, 17).stroke({ width: 1.5, color: 0x1a1817 });
    groundGfx.rect(x - 3, y - 3, 6, 7).fill({ color: 0x5a3278 });

    // Fluttering imperial violet pennant flag on top right pole
    const poleX = x + r - 3;
    const poleTopY = y - r - 18;
    const wave = Math.sin(timeSec * 8) * 3.5;
    overlayGfx.moveTo(poleX, y - r * 0.55).lineTo(poleX, poleTopY);
    overlayGfx.stroke({ width: 2, color: 0x1a1817 });
    overlayGfx
      .moveTo(poleX, poleTopY)
      .lineTo(poleX + 16, poleTopY + 3 + wave)
      .lineTo(poleX + 12, poleTopY + 8 + wave * 0.6)
      .lineTo(poleX + 16, poleTopY + 12 + wave)
      .lineTo(poleX, poleTopY + 12)
      .closePath()
      .fill({ color: 0x6b3fa0 });
    overlayGfx
      .moveTo(poleX, poleTopY)
      .lineTo(poleX + 16, poleTopY + 3 + wave)
      .lineTo(poleX, poleTopY + 12)
      .stroke({ width: 1.2, color: 0xffca3a });

    // Framed HP bar + shrinking timer bar above canopy (drawn on overlayGfx so always crisp)
    const barW = 58;
    const barY = y - r - 22;
    const hpRatio = Math.max(0, Math.min(1, g.hp / Math.max(1, g.maxHp)));
    const lifeRatio = Math.max(0, Math.min(1, g.life / Math.max(0.1, g.maxLife)));
    overlayGfx.rect(x - barW * 0.5 - 1, barY - 1, barW + 2, 11).fill({ color: 0x1a1817, alpha: 0.88 });
    overlayGfx.rect(x - barW * 0.5, barY, barW * hpRatio, 5).fill({ color: 0xffca3a });
    overlayGfx.rect(x - barW * 0.5, barY + 6, barW * lifeRatio, 3).fill({ color: 0xb983ff });
  }
}
