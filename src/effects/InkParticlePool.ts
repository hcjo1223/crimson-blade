import { Container, Sprite } from 'pixi.js';
import { TextureFactory } from '@/core/TextureFactory';

interface InkParticle {
  sprite: Sprite;
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  scale: number;
  alpha: number;
  life: number;
  maxLife: number;
  leaveStain: boolean;
}

/**
 * Object-pooled ink & crimson blood splatter particle system.
 * Leaves persistent decals on the rice-paper battleground floor with zero GC allocation during combat.
 */
export class InkParticlePool {
  private readonly particles: InkParticle[] = [];
  private readonly floorDecals: Sprite[] = [];
  private decalHead = 0;
  private readonly maxParticles: number;
  private readonly maxDecals: number;

  private readonly activeLayer: Container;
  private readonly decalLayer: Container;

  constructor(decalLayer: Container, activeLayer: Container, maxParticles = 240, maxDecals = 180) {
    this.decalLayer = decalLayer;
    this.activeLayer = activeLayer;
    this.maxParticles = maxParticles;
    this.maxDecals = maxDecals;

    const tex = TextureFactory.getInkDropTexture();

    for (let i = 0; i < maxParticles; i++) {
      const sprite = new Sprite(tex);
      sprite.anchor.set(0.5);
      sprite.visible = false;
      this.activeLayer.addChild(sprite);

      this.particles.push({
        sprite,
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        scale: 1,
        alpha: 1,
        life: 0,
        maxLife: 0.4,
        leaveStain: false,
      });
    }

    for (let i = 0; i < maxDecals; i++) {
      const decal = new Sprite(tex);
      decal.anchor.set(0.5);
      decal.visible = false;
      this.decalLayer.addChild(decal);
      this.floorDecals.push(decal);
    }
  }

  /**
   * Spawns a burst of ink or blood drops at (x, y) biased along dirAngle.
   */
  public spawnBurst(
    x: number,
    y: number,
    color: number,
    count = 10,
    dirAngle = 0,
    spread = Math.PI * 0.8,
    speedMin = 90,
    speedMax = 320,
    leaveStain = true
  ): void {
    let spawned = 0;
    for (let i = 0; i < this.maxParticles && spawned < count; i++) {
      const p = this.particles[i];
      if (p.active) continue;

      const angle = dirAngle + (Math.random() - 0.5) * spread;
      const speed = speedMin + Math.random() * (speedMax - speedMin);

      p.active = true;
      p.x = x;
      p.y = y;
      p.vx = Math.cos(angle) * speed;
      p.vy = Math.sin(angle) * speed;
      p.scale = 0.22 + Math.random() * 0.45;
      p.alpha = 0.92;
      p.maxLife = 0.22 + Math.random() * 0.25;
      p.life = p.maxLife;
      p.leaveStain = leaveStain && Math.random() < 0.45;

      p.sprite.tint = color;
      p.sprite.position.set(x, y);
      p.sprite.scale.set(p.scale);
      p.sprite.alpha = p.alpha;
      p.sprite.visible = true;

      spawned++;
    }
  }

  public update(dt: number): void {
    for (let i = 0; i < this.maxParticles; i++) {
      const p = this.particles[i];
      if (!p.active) continue;

      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        p.sprite.visible = false;
        if (p.leaveStain) {
          this.stampDecal(p.x, p.y, p.sprite.tint, p.scale * (0.9 + Math.random() * 0.5));
        }
        continue;
      }

      // Friction slows down flying ink drops
      p.vx *= 0.88;
      p.vy *= 0.88;
      p.x += p.vx * dt;
      p.y += p.vy * dt;

      const ratio = p.life / p.maxLife;
      p.sprite.position.set(p.x, p.y);
      p.sprite.alpha = ratio * 0.9;
    }
  }

  private stampDecal(x: number, y: number, color: number, scale: number): void {
    const decal = this.floorDecals[this.decalHead];
    this.decalHead = (this.decalHead + 1) % this.maxDecals;

    decal.position.set(x, y);
    decal.tint = color;
    decal.scale.set(scale * (0.8 + Math.random() * 0.6), scale * (0.6 + Math.random() * 0.5));
    decal.rotation = Math.random() * Math.PI * 2;
    decal.alpha = 0.32;
    decal.visible = true;
  }

  public clearDecals(): void {
    for (let i = 0; i < this.maxDecals; i++) {
      this.floorDecals[i].visible = false;
    }
  }
}
