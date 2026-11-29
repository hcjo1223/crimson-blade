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
 * Dynamic Bezier / calligraphic brush sword slash trail pool (검기 궤적).
 */
export class SwordTrail {
  private readonly pool: SlashEffect[] = [];
  private readonly maxSlashes: number;

  constructor(layer: Container, maxSlashes = 24) {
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
      const scaleExpand = 1 + (1 - progress) * 0.14;
      s.gfx.scale.set(scaleExpand);
    }
  }

  private drawCalligraphicArc(s: SlashEffect, alpha: number): void {
    const g = s.gfx;
    g.clear();

    const halfArc = s.arcAngle * 0.5;
    const rOuter = s.radius;
    const rInner = s.radius * 0.72;

    // Outer ink wash aura
    g.arc(0, 0, rOuter, -halfArc, halfArc, false);
    g.arc(0, 0, rInner, halfArc, -halfArc, true);
    g.closePath();
    g.fill({ color: s.color, alpha: 0.65 * alpha });

    // Sharp core blade edge
    g.arc(0, 0, rOuter * 0.96, -halfArc * 0.92, halfArc * 0.92, false);
    g.stroke({ width: 4.5, color: 0xfff5e4, alpha: 0.9 * alpha });
  }
}
