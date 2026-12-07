import { Graphics } from 'pixi.js';

export type OverdriveWeaponStyle = 'saber' | 'fist' | 'spear';

interface OverdrivePulse {
  active: boolean;
  style: OverdriveWeaponStyle;
  isActivation: boolean;
  x: number;
  y: number;
  angle: number;
  radius: number;
  age: number;
  maxAge: number;
}

const MAX_PULSES = 14;
const TAU = Math.PI * 2;

export interface OverdriveThemeMeta {
  title: string;
  hanja: string;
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
    banner: '【 패왕검역 (霸王劍域) 】 농묵·주홍 검강 폭풍 개방!',
    radius: 142,
    primaryColor: 0xb81d13,
    accentColor: 0xffca3a,
    knockback: 110,
  },
  fist: {
    title: '금강불괴',
    hanja: '金剛不壞',
    banner: '【 금강불괴 (金剛不壞) 】 황금 나한 연화 파동 개방!',
    radius: 136,
    primaryColor: 0xd99b26,
    accentColor: 0xfff5cc,
    knockback: 230,
  },
  spear: {
    title: '뇌창폭풍',
    hanja: '雷槍暴風',
    banner: '【 뇌창폭풍 (雷槍暴風) 】 청백 환영 창진 회오리 개방!',
    radius: 158,
    primaryColor: 0x2b8a9c,
    accentColor: 0xb8f6ff,
    knockback: 135,
  },
};

export function resolveOverdriveStyle(weaponId: string): OverdriveWeaponStyle {
  if (weaponId === 'fist') return 'fist';
  if (weaponId === 'spear') return 'spear';
  return 'saber';
}

/**
 * Zero-GC Weapon-Differentiated Overdrive (심법개방) VFX Engine:
 * - 도법 (saber): 패왕검역 — crimson-ink double sword domain + 3 orbiting crescent blades + dual-ink slash waves
 * - 권법 (fist):  금강불괴 — golden 8-petal Arhat lotus mandala + 6 orbiting prayer beads + concussive shockwave ripples
 * - 창법 (spear): 뇌창폭풍 — azure-jade spiral cyclone + 6 thrusting phantom spearheads + tri-lance piercing windmill
 */
export class OverdriveFX {
  private readonly pulses: OverdrivePulse[] = [];

  constructor() {
    for (let i = 0; i < MAX_PULSES; i++) {
      this.pulses.push({
        active: false,
        style: 'saber',
        isActivation: false,
        x: 0,
        y: 0,
        angle: 0,
        radius: 140,
        age: 0,
        maxAge: 0.3,
      });
    }
  }

  public clear(): void {
    for (let i = 0; i < MAX_PULSES; i++) {
      this.pulses[i].active = false;
    }
  }

  public spawnActivation(weaponId: string, x: number, y: number): void {
    const style = resolveOverdriveStyle(weaponId);
    const theme = OVERDRIVE_THEMES[style];
    this.pushPulse(style, true, x, y, 0, theme.radius * 1.48, 0.52);
  }

  public spawnAuraWave(weaponId: string, x: number, y: number, angle: number, radius: number): void {
    const style = resolveOverdriveStyle(weaponId);
    this.pushPulse(style, false, x, y, angle, radius, 0.24);
  }

  private pushPulse(
    style: OverdriveWeaponStyle,
    isActivation: boolean,
    x: number,
    y: number,
    angle: number,
    radius: number,
    maxAge: number
  ): void {
    for (let i = 0; i < MAX_PULSES; i++) {
      const p = this.pulses[i];
      if (p.active) continue;
      p.active = true;
      p.style = style;
      p.isActivation = isActivation;
      p.x = x;
      p.y = y;
      p.angle = angle;
      p.radius = radius;
      p.age = 0;
      p.maxAge = maxAge;
      return;
    }
  }

  public update(dt: number): void {
    for (let i = 0; i < MAX_PULSES; i++) {
      const p = this.pulses[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.maxAge) {
        p.active = false;
      }
    }
  }

  public render(
    groundGfx: Graphics,
    overlayGfx: Graphics,
    weaponId: string,
    px: number,
    py: number,
    overdriveRemaining: number,
    bladeAngle: number,
    timeSec: number
  ): void {
    // 1. Render continuous weapon-specific Overdrive aura while active
    if (overdriveRemaining > 0) {
      const style = resolveOverdriveStyle(weaponId);
      const fadeOut = overdriveRemaining < 0.6 ? overdriveRemaining / 0.6 : 1;
      if (style === 'saber') {
        this.drawSaberDomain(groundGfx, overlayGfx, px, py, bladeAngle, timeSec, fadeOut);
      } else if (style === 'fist') {
        this.drawFistMandala(groundGfx, overlayGfx, px, py, bladeAngle, timeSec, fadeOut);
      } else {
        this.drawSpearCyclone(groundGfx, overlayGfx, px, py, bladeAngle, timeSec, fadeOut);
      }
    }

    // 2. Render discrete activation bursts & periodic attack pulses
    for (let i = 0; i < MAX_PULSES; i++) {
      const p = this.pulses[i];
      if (!p.active) continue;
      const u = Math.min(1, p.age / p.maxAge);
      const fade = 1 - u;
      if (p.isActivation) {
        this.drawActivationBurst(overlayGfx, p, u, fade);
      } else {
        this.drawAuraWave(overlayGfx, p, u, fade);
      }
    }
  }

  /** 도법 「패왕검역」: Crimson-ink double sword domain + 3 orbiting crescent blades */
  private drawSaberDomain(
    groundGfx: Graphics,
    overlayGfx: Graphics,
    x: number,
    y: number,
    bladeAngle: number,
    timeSec: number,
    fade: number
  ): void {
    const r = OVERDRIVE_THEMES.saber.radius;
    const pulse = 0.5 + 0.5 * Math.sin(timeSec * 9);

    // Subtle crimson-ink floor domain
    groundGfx.circle(x, y, r).fill({ color: 0x8f160e, alpha: 0.1 * fade });
    groundGfx.circle(x, y, r).stroke({ width: 3.2, color: 0x1a1817, alpha: 0.65 * fade });
    groundGfx.circle(x, y, r - 5).stroke({ width: 2.2, color: 0xb81d13, alpha: (0.68 + pulse * 0.22) * fade });

    // 8 brush-stroke ink ticks spinning clockwise on outer rim
    const rot = timeSec * 2.4;
    for (let k = 0; k < 8; k++) {
      const a = rot + (k * TAU) / 8;
      groundGfx
        .moveTo(x + Math.cos(a) * (r - 14), y + Math.sin(a) * (r - 14))
        .lineTo(x + Math.cos(a) * (r + 4), y + Math.sin(a) * (r + 4))
        .stroke({ width: 2.6, color: k % 2 === 0 ? 0xb81d13 : 0x1a1817, alpha: 0.78 * fade });
    }

    // 3 orbiting giant crimson-ink crescent sword blades!
    for (let b = 0; b < 3; b++) {
      const a = bladeAngle * 0.85 + (b * TAU) / 3;
      const arcSpan = 0.62;
      const rOut = r * 0.96;
      const rIn = r * 0.78;
      const wakeR = rOut + 3;
      const wakeStart = a - arcSpan;
      // Outer charcoal ink wake
      overlayGfx
        .moveTo(x + Math.cos(wakeStart) * wakeR, y + Math.sin(wakeStart) * wakeR)
        .arc(x, y, wakeR, wakeStart, a + 0.1)
        .stroke({ width: 7, color: 0x1a1817, alpha: 0.52 * fade, cap: 'round' });
      // Crimson crescent blade core
      overlayGfx
        .moveTo(x + Math.cos(wakeStart) * rOut, y + Math.sin(wakeStart) * rOut)
        .arc(x, y, rOut, wakeStart, a + 0.12)
        .lineTo(x + Math.cos(a + 0.12) * rIn, y + Math.sin(a + 0.12) * rIn)
        .arc(x, y, rIn, a + 0.12, wakeStart, true)
        .closePath()
        .fill({ color: 0xd91c12, alpha: 0.72 * fade });
      // Blazing white-gold leading blade edge
      const edgeStart = a - arcSpan * 0.75;
      overlayGfx
        .moveTo(x + Math.cos(edgeStart) * rOut, y + Math.sin(edgeStart) * rOut)
        .arc(x, y, rOut, edgeStart, a + 0.12)
        .stroke({ width: 2.8, color: 0xfff5d6, alpha: 0.94 * fade, cap: 'round' });
    }
  }

  /** 권법 「금강불괴」: Rotating golden 8-petal Arhat lotus mandala + 6 orbiting prayer beads */
  private drawFistMandala(
    groundGfx: Graphics,
    overlayGfx: Graphics,
    x: number,
    y: number,
    bladeAngle: number,
    timeSec: number,
    fade: number
  ): void {
    const r = OVERDRIVE_THEMES.fist.radius;
    const pulse = 0.5 + 0.5 * Math.sin(timeSec * 8);
    const rot = timeSec * 1.15;

    // Warm golden sanctum floor
    groundGfx.circle(x, y, r).fill({ color: 0xd99b26, alpha: 0.12 * fade });
    groundGfx.circle(x, y, r).stroke({ width: 2.8, color: 0xb8860b, alpha: 0.8 * fade });
    groundGfx.circle(x, y, r * 0.62).stroke({ width: 1.8, color: 0xffca3a, alpha: (0.65 + pulse * 0.25) * fade });

    // 8 golden lotus petals radiating around hero
    for (let k = 0; k < 8; k++) {
      const a = rot + (k * TAU) / 8;
      const tipX = x + Math.cos(a) * (r * 0.95);
      const tipY = y + Math.sin(a) * (r * 0.95);
      const leftX = x + Math.cos(a - 0.24) * (r * 0.56);
      const leftY = y + Math.sin(a - 0.24) * (r * 0.56);
      const rightX = x + Math.cos(a + 0.24) * (r * 0.56);
      const rightY = y + Math.sin(a + 0.24) * (r * 0.56);
      groundGfx
        .moveTo(x + Math.cos(a) * 26, y + Math.sin(a) * 26)
        .lineTo(leftX, leftY)
        .lineTo(tipX, tipY)
        .lineTo(rightX, rightY)
        .closePath()
        .fill({ color: 0xffca3a, alpha: 0.16 * fade });
      groundGfx
        .moveTo(leftX, leftY)
        .lineTo(tipX, tipY)
        .lineTo(rightX, rightY)
        .stroke({ width: 1.8, color: 0xffdf78, alpha: 0.82 * fade });
    }

    // Golden Vajra body halo + 6 orbiting Buddhist prayer beads (염주)
    overlayGfx.circle(x, y - 6, 34 + pulse * 4).fill({ color: 0xffca3a, alpha: 0.14 * fade });
    overlayGfx.circle(x, y - 6, 34 + pulse * 4).stroke({ width: 2.2, color: 0xfff5cc, alpha: 0.72 * fade });
    for (let b = 0; b < 6; b++) {
      const a = bladeAngle * 0.72 + (b * TAU) / 6;
      const bx = x + Math.cos(a) * 52;
      const by = y - 10 + Math.sin(a) * 32;
      overlayGfx.circle(bx, by, 7.5).fill({ color: 0xd99b26, alpha: 0.92 * fade });
      overlayGfx.circle(bx - 1.5, by - 1.5, 3).fill({ color: 0xfff8dc, alpha: 0.95 * fade });
      overlayGfx.circle(bx, by, 7.5).stroke({ width: 1.6, color: 0x4a2e08, alpha: 0.85 * fade });
    }
  }

  /** 창법 「뇌창폭풍」: Azure-jade spiral cyclone + 6 thrusting phantom spearheads */
  private drawSpearCyclone(
    groundGfx: Graphics,
    overlayGfx: Graphics,
    x: number,
    y: number,
    bladeAngle: number,
    timeSec: number,
    fade: number
  ): void {
    const r = OVERDRIVE_THEMES.spear.radius;
    const rot = timeSec * 4.8;

    // Cool azure-jade wind domain
    groundGfx.circle(x, y, r).fill({ color: 0x1d6f80, alpha: 0.09 * fade });
    groundGfx.circle(x, y, r).stroke({ width: 2.2, color: 0x2b8a9c, alpha: 0.72 * fade });

    // 3 sweeping spiral wind-cyclone ribbons
    const outerR = r * 0.84;
    const innerR = r * 0.56;
    for (let arm = 0; arm < 3; arm++) {
      const a0 = rot + (arm * TAU) / 3;
      const aIn = a0 + 0.6;
      groundGfx
        .moveTo(x + Math.cos(a0) * outerR, y + Math.sin(a0) * outerR)
        .arc(x, y, outerR, a0, a0 + 1.15)
        .stroke({ width: 4.5, color: 0x38b2c4, alpha: 0.45 * fade, cap: 'round' });
      groundGfx
        .moveTo(x + Math.cos(aIn) * innerR, y + Math.sin(aIn) * innerR)
        .arc(x, y, innerR, aIn, aIn + 1.05)
        .stroke({ width: 3, color: 0xb8f6ff, alpha: 0.65 * fade, cap: 'round' });
    }

    // 6 orbiting silver-cyan phantom spearheads thrusting outward rhythmically!
    for (let s = 0; s < 6; s++) {
      const a = bladeAngle * 0.95 + (s * TAU) / 6;
      const thrust = 0.5 + 0.5 * Math.sin(timeSec * 14 + s * 1.1);
      const baseR = r * 0.44 + thrust * 24;
      const tipR = baseR + 48;
      const bx = x + Math.cos(a) * baseR;
      const by = y + Math.sin(a) * baseR;
      const tx = x + Math.cos(a) * tipR;
      const ty = y + Math.sin(a) * tipR;
      const px = -Math.sin(a);
      const py = Math.cos(a);

      // Luminous spear shaft wake
      overlayGfx.moveTo(bx, by).lineTo(tx, ty).stroke({ width: 4.5, color: 0x2b8a9c, alpha: 0.65 * fade, cap: 'round' });
      overlayGfx.moveTo(bx, by).lineTo(tx, ty).stroke({ width: 2, color: 0xe6fcff, alpha: 0.95 * fade, cap: 'round' });
      // Razor diamond spearhead tip
      const neckX = x + Math.cos(a) * (tipR - 14);
      const neckY = y + Math.sin(a) * (tipR - 14);
      overlayGfx
        .moveTo(tx + Math.cos(a) * 6, ty + Math.sin(a) * 6)
        .lineTo(neckX + px * 5.5, neckY + py * 5.5)
        .lineTo(neckX - Math.cos(a) * 4, neckY - Math.sin(a) * 4)
        .lineTo(neckX - px * 5.5, neckY - py * 5.5)
        .closePath()
        .fill({ color: 0xb8f6ff, alpha: 0.94 * fade });
    }
  }

  /** Dramatic 1-shot burst when pressing [심법개방] — completely distinct per weapon! */
  private drawActivationBurst(gfx: Graphics, p: OverdrivePulse, u: number, fade: number): void {
    const ease = 1 - (1 - u) * (1 - u);
    const curR = p.radius * (0.25 + 0.85 * ease);

    if (p.style === 'saber') {
      // Giant crimson + pitch-ink X-cross slash explosion
      gfx.circle(p.x, p.y, curR).stroke({ width: 7 * fade + 1, color: 0xb81d13, alpha: 0.9 * fade });
      gfx.circle(p.x, p.y, curR * 0.88).stroke({ width: 4 * fade + 1, color: 0x1a1817, alpha: 0.8 * fade });
      const len = curR * 1.15;
      for (let d = 0; d < 2; d++) {
        const a = Math.PI * 0.25 + d * (Math.PI * 0.5);
        gfx
          .moveTo(p.x - Math.cos(a) * len, p.y - Math.sin(a) * len)
          .lineTo(p.x + Math.cos(a) * len, p.y + Math.sin(a) * len)
          .stroke({ width: 16 * fade + 2, color: 0x1a1817, alpha: 0.72 * fade, cap: 'round' });
        gfx
          .moveTo(p.x - Math.cos(a) * len, p.y - Math.sin(a) * len)
          .lineTo(p.x + Math.cos(a) * len, p.y + Math.sin(a) * len)
          .stroke({ width: 8 * fade + 1, color: 0xd91c12, alpha: 0.95 * fade, cap: 'round' });
        gfx
          .moveTo(p.x - Math.cos(a) * len * 0.85, p.y - Math.sin(a) * len * 0.85)
          .lineTo(p.x + Math.cos(a) * len * 0.85, p.y + Math.sin(a) * len * 0.85)
          .stroke({ width: 3 * fade + 1, color: 0xfff8dc, alpha: 0.95 * fade, cap: 'round' });
      }
    } else if (p.style === 'fist') {
      // Blooming golden 8-petal Arhat lotus shockwave
      gfx.circle(p.x, p.y, curR).fill({ color: 0xffca3a, alpha: 0.22 * fade });
      gfx.circle(p.x, p.y, curR).stroke({ width: 7 * fade + 1, color: 0xffca3a, alpha: 0.94 * fade });
      gfx.circle(p.x, p.y, curR * 0.68).stroke({ width: 4 * fade + 1, color: 0xfff8dc, alpha: 0.9 * fade });
      for (let k = 0; k < 8; k++) {
        const a = (k * TAU) / 8 + u * 0.4;
        const tipX = p.x + Math.cos(a) * curR * 1.1;
        const tipY = p.y + Math.sin(a) * curR * 1.1;
        gfx
          .moveTo(p.x + Math.cos(a - 0.18) * curR * 0.45, p.y + Math.sin(a - 0.18) * curR * 0.45)
          .lineTo(tipX, tipY)
          .lineTo(p.x + Math.cos(a + 0.18) * curR * 0.45, p.y + Math.sin(a + 0.18) * curR * 0.45)
          .stroke({ width: 3.5 * fade + 1, color: 0xfff5cc, alpha: 0.92 * fade });
      }
    } else {
      // 8-way silver-azure piercing spear lightning star
      gfx.circle(p.x, p.y, curR).stroke({ width: 5 * fade + 1, color: 0x38b2c4, alpha: 0.88 * fade });
      for (let k = 0; k < 8; k++) {
        const a = (k * TAU) / 8;
        const inner = curR * 0.2;
        const outer = curR * (k % 2 === 0 ? 1.24 : 0.92);
        gfx
          .moveTo(p.x + Math.cos(a) * inner, p.y + Math.sin(a) * inner)
          .lineTo(p.x + Math.cos(a) * outer, p.y + Math.sin(a) * outer)
          .stroke({ width: (k % 2 === 0 ? 9 : 5) * fade + 1, color: 0x2b8a9c, alpha: 0.82 * fade, cap: 'round' });
        gfx
          .moveTo(p.x + Math.cos(a) * inner, p.y + Math.sin(a) * inner)
          .lineTo(p.x + Math.cos(a) * outer, p.y + Math.sin(a) * outer)
          .stroke({ width: 3 * fade + 1, color: 0xe6fcff, alpha: 0.98 * fade, cap: 'round' });
      }
    }
  }

  /** Periodic 0.22s attack pulse during Overdrive — distinct per weapon! */
  private drawAuraWave(gfx: Graphics, p: OverdrivePulse, u: number, fade: number): void {
    if (p.style === 'saber') {
      // Dual ink-crimson crescent blade sweep
      const span = 1.65;
      const r = p.radius * (0.94 + u * 0.14);
      const aStart = p.angle - span * 0.5;
      const aEnd = p.angle + span * 0.5;
      const rInk = r + 4;
      gfx
        .moveTo(p.x + Math.cos(aStart) * rInk, p.y + Math.sin(aStart) * rInk)
        .arc(p.x, p.y, rInk, aStart, aEnd)
        .stroke({ width: 11 * fade + 2, color: 0x1a1817, alpha: 0.55 * fade, cap: 'round' });
      gfx
        .moveTo(p.x + Math.cos(aStart) * r, p.y + Math.sin(aStart) * r)
        .arc(p.x, p.y, r, aStart, aEnd)
        .stroke({ width: 7 * fade + 1.5, color: 0xd91c12, alpha: 0.88 * fade, cap: 'round' });
      const eStart = p.angle - span * 0.35;
      const rEdge = r + 1;
      gfx
        .moveTo(p.x + Math.cos(eStart) * rEdge, p.y + Math.sin(eStart) * rEdge)
        .arc(p.x, p.y, rEdge, eStart, p.angle + span * 0.45)
        .stroke({ width: 2.5, color: 0xfff5d6, alpha: 0.92 * fade, cap: 'round' });
    } else if (p.style === 'fist') {
      // Expanding golden palm shockwave ripple
      const r = p.radius * (0.45 + 0.65 * u);
      gfx.circle(p.x, p.y, r).fill({ color: 0xffca3a, alpha: 0.14 * fade });
      gfx.circle(p.x, p.y, r).stroke({ width: 6 * fade + 1.5, color: 0xffca3a, alpha: 0.9 * fade });
      gfx.circle(p.x, p.y, r * 0.82).stroke({ width: 2.5, color: 0xfff8dc, alpha: 0.85 * fade });
    } else {
      // Tri-lance piercing windmill beams (3 sharp spear rays 120° apart)
      const r = p.radius * (0.9 + u * 0.16);
      for (let k = 0; k < 3; k++) {
        const a = p.angle + (k * TAU) / 3;
        const sx = p.x + Math.cos(a) * 24;
        const sy = p.y + Math.sin(a) * 24;
        const ex = p.x + Math.cos(a) * r;
        const ey = p.y + Math.sin(a) * r;
        gfx.moveTo(sx, sy).lineTo(ex, ey).stroke({ width: 8 * fade + 1.5, color: 0x2b8a9c, alpha: 0.72 * fade, cap: 'round' });
        gfx.moveTo(sx, sy).lineTo(ex, ey).stroke({ width: 3 * fade + 1, color: 0xe6fcff, alpha: 0.96 * fade, cap: 'round' });
      }
    }
  }
}
