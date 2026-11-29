import { Container, Graphics } from 'pixi.js';

interface SlashEffect {
  gfx: Graphics;
  active: boolean;
  x: number;
  y: number;
  angle: number;
  radius: number;
  arcAngle: number;
  color: number;
  life: number;
  maxLife: number;
}

/**
 * Dynamic Calligraphic Brush Sword Slash Trail & Circular Shockwave Pool (검기 궤적 & 진기 파동).
 * Safely draws full circles (`arcAngle >= Math.PI * 1.99`) and sector crescent arcs without PixiJS v8 path artifacts.
 */
export class SwordTrail {
  private readonly pool: SlashEffect[] = [];
  private readonly maxSlashes: number;

  constructor(layer: Container, maxSlashes = 28) {
    this.maxSlashes = maxSlashes;
    for (let i = 0; i < maxSlashes; i++) {
      const gfx = new Graphics();
      gfx.visible = false;
      layer.addChild(gfx);
      this.pool.push({
        gfx,
        active: false,
        x: 0,
        y: 0,
        angle: 0,
        radius: 150,
        arcAngle: Math.PI * 0.6,
        color: 0xb81d13,
        life: 0,
        maxLife: 0.22,
      });
    }
  }

  public spawnSlash(
    x: number,
    y: number,
    angle: number,
    radius: number,
    arcAngle: number,
    color: number,
    duration = 0.22
  ): void {
    for (let i = 0; i < this.maxSlashes; i++) {
      const s = this.pool[i];
      if (s.active) continue;

      s.active = true;
      s.x = x;
      s.y = y;
      s.angle = angle;
      s.radius = radius;
      s.arcAngle = arcAngle;
      s.color = color;
      s.maxLife = duration;
      s.life = duration;

      this.drawCalligraphicArc(s, 1.0);
      s.gfx.position.set(x, y);
      s.gfx.rotation = angle;
      s.gfx.scale.set(0.92);
      s.gfx.alpha = 1.0;
      s.gfx.visible = true;
      return;
    }
  }

  public update(dt: number): void {
    for (let i = 0; i < this.maxSlashes; i++) {
      const s = this.pool[i];
      if (!s.active) continue;

      s.life -= dt;
      if (s.life <= 0) {
        s.active = false;
        s.gfx.visible = false;
        continue;
      }

      const progress = s.life / s.maxLife;
      s.gfx.alpha = progress;
      const scaleExpand = 0.92 + (1 - progress) * 0.16;
      s.gfx.scale.set(scaleExpand);
    }
  }

  private drawCalligraphicArc(s: SlashEffect, alpha: number): void {
    const g = s.gfx;
    g.clear();

    // Case 1: Full 360-degree circular wave (AoE burst, synergy explosion, counter shockwave)
    if (s.arcAngle >= Math.PI * 1.95) {
      g.circle(0, 0, s.radius);
      g.fill({ color: s.color, alpha: 0.22 * alpha });
      g.circle(0, 0, s.radius);
      g.stroke({ width: 5, color: s.color, alpha: 0.85 * alpha });
      g.circle(0, 0, s.radius * 0.82);
      g.stroke({ width: 2, color: 0xfff5e4, alpha: 0.75 * alpha });
      return;
    }

    // Case 2: Directional crescent sword slash (초승달 검기)
    const halfArc = s.arcAngle * 0.5;
    const rOuter = s.radius;
    const rInner = s.radius * 0.72;

    const startOuterX = Math.cos(-halfArc) * rOuter;
    const startOuterY = Math.sin(-halfArc) * rOuter;
    const endInnerX = Math.cos(halfArc) * rInner;
    const endInnerY = Math.sin(halfArc) * rInner;

    g.moveTo(startOuterX, startOuterY);
    g.arc(0, 0, rOuter, -halfArc, halfArc, false);
    g.lineTo(endInnerX, endInnerY);
    g.arc(0, 0, rInner, halfArc, -halfArc, true);
    g.closePath();
    g.fill({ color: s.color, alpha: 0.68 * alpha });

    // Sharp outer blade highlight without stray connecting lines
    const edgeRadius = rOuter * 0.96;
    const edgeHalf = halfArc * 0.92;
    g.moveTo(Math.cos(-edgeHalf) * edgeRadius, Math.sin(-edgeHalf) * edgeRadius);
    g.arc(0, 0, edgeRadius, -edgeHalf, edgeHalf, false);
    g.stroke({ width: 3.5, color: 0xfff5e4, alpha: 0.9 * alpha });
  }
}
