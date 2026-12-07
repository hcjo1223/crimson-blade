import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import type { ArenaGimmick } from '@/systems/ArenaGimmickSystem';

interface PixelBurstSprite {
  sprite: Sprite;
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  vz: number;
  z: number;
  grav: number;
  rotSpeed: number;
  scale0: number;
  scale1: number;
  age: number;
  maxAge: number;
  bounce: boolean;
}

const MAX_OBJECT_SLOTS = 6;
const MAX_BURST_SPRITES = 56;
const TAU = Math.PI * 2;

function makePixelTexture(
  w: number,
  h: number,
  paint: (ctx: CanvasRenderingContext2D) => void
): Texture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  paint(ctx);
  const tex = Texture.from(c);
  tex.source.scaleMode = 'nearest';
  return tex;
}

/**
 * Pixel-Art Sumi-e Renderer & Zero-GC Burst VFX for the 3 Arena Interactive Objects:
 * - 화약 술독 (POWDER_KEG): 32×36 pixel clay powder keg + animated pixel fuse -> ink crater + flying pottery shards + fire sparks
 * - 금빛 진법석 (GOLD_ARRAY): 64×64 pixel Bagua stone circle + 24×36 levitating rune stele -> golden qi pillar + gold ink embers
 * - 황실 군수 수레 (IMPERIAL_CART): 48×42 pixel imperial lacquer wagon (2-frame banner) -> wood splinters + bouncing pixel 엽전 coins
 *
 * Uses pre-baked nearest-neighbor Canvas pixel textures & depth-sorted PixiJS Sprites matching Hero/Enemy art style.
 */
export class ArenaGimmickFX {
  private readonly kegTex: Texture;
  private readonly fuseTex: [Texture, Texture];
  private readonly arrayFloorTex: Texture;
  private readonly steleTex: Texture;
  private readonly cartTex: [Texture, Texture];
  private readonly craterTex: Texture;
  private readonly shardClayTex: Texture;
  private readonly shardWoodTex: Texture;
  private readonly coinTex: Texture;
  private readonly pillarTex: Texture;
  private readonly fireSparkTex: Texture;
  private readonly goldSparkTex: Texture;

  private readonly bodySprites: Sprite[] = [];
  private readonly subSprites: Sprite[] = [];
  private readonly floorSprites: Sprite[] = [];
  private readonly bursts: PixelBurstSprite[] = [];

  constructor(groundLayer: Container, entityLayer: Container, topLayer: Container) {
    this.kegTex = this.bakePowderKeg();
    this.fuseTex = [this.bakeFuseFlame(0), this.bakeFuseFlame(1)];
    this.arrayFloorTex = this.bakeArrayFloor();
    this.steleTex = this.bakeRuneStele();
    this.cartTex = [this.bakeImperialCart(0), this.bakeImperialCart(1)];
    this.craterTex = this.bakeScorchCrater();
    this.shardClayTex = this.bakeShard('#6e3f28', '#b81d13');
    this.shardWoodTex = this.bakeShard('#3c2454', '#b983ff');
    this.coinTex = this.bakeCoin();
    this.pillarTex = this.bakeGoldPillar();
    this.fireSparkTex = this.bakePixelSpark('#ff6b35', '#fff5d6');
    this.goldSparkTex = this.bakePixelSpark('#ffca3a', '#fffbe6');

    for (let i = 0; i < MAX_OBJECT_SLOTS; i++) {
      const fl = new Sprite(this.arrayFloorTex);
      fl.anchor.set(0.5, 0.5);
      fl.visible = false;
      groundLayer.addChild(fl);
      this.floorSprites.push(fl);

      const body = new Sprite(this.kegTex);
      body.anchor.set(0.5, 0.78);
      body.visible = false;
      entityLayer.addChild(body);
      this.bodySprites.push(body);

      const sub = new Sprite(this.fuseTex[0]);
      sub.anchor.set(0.5, 0.5);
      sub.visible = false;
      topLayer.addChild(sub);
      this.subSprites.push(sub);
    }

    for (let i = 0; i < MAX_BURST_SPRITES; i++) {
      const sp = new Sprite(this.fireSparkTex);
      sp.anchor.set(0.5, 0.5);
      sp.visible = false;
      // First 8 slots live on groundLayer for scorch craters; rest live on topLayer for sparks/shards/coins/pillars
      if (i < 8) {
        groundLayer.addChild(sp);
      } else {
        topLayer.addChild(sp);
      }
      this.bursts.push({
        sprite: sp,
        active: false,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        z: 0,
        grav: 0,
        rotSpeed: 0,
        scale0: 1,
        scale1: 1,
        age: 0,
        maxAge: 0.6,
        bounce: false,
      });
    }
  }

  public clear(): void {
    for (let i = 0; i < MAX_OBJECT_SLOTS; i++) {
      this.floorSprites[i].visible = false;
      this.bodySprites[i].visible = false;
      this.subSprites[i].visible = false;
    }
    for (let i = 0; i < MAX_BURST_SPRITES; i++) {
      this.bursts[i].active = false;
      this.bursts[i].sprite.visible = false;
    }
  }

  private allocBurst(groundOnly: boolean): PixelBurstSprite | null {
    const start = groundOnly ? 0 : 8;
    const end = groundOnly ? 8 : MAX_BURST_SPRITES;
    for (let i = start; i < end; i++) {
      if (!this.bursts[i].active) return this.bursts[i];
    }
    return null;
  }

  private emitBurst(
    tex: Texture,
    groundOnly: boolean,
    x: number,
    y: number,
    vx: number,
    vy: number,
    vz: number,
    grav: number,
    scale0: number,
    scale1: number,
    maxAge: number,
    rotSpeed = 0,
    bounce = false,
    anchorY = 0.5
  ): void {
    const b = this.allocBurst(groundOnly);
    if (!b) return;
    b.active = true;
    b.x = x;
    b.y = y;
    b.vx = vx;
    b.vy = vy;
    b.vz = vz;
    b.z = 0;
    b.grav = grav;
    b.rotSpeed = rotSpeed;
    b.scale0 = scale0;
    b.scale1 = scale1;
    b.age = 0;
    b.maxAge = maxAge;
    b.bounce = bounce;
    b.sprite.texture = tex;
    b.sprite.anchor.set(0.5, anchorY);
    b.sprite.rotation = groundOnly ? Math.random() * TAU : 0;
    b.sprite.position.set(x, y);
    b.sprite.scale.set(scale0);
    b.sprite.alpha = 1;
    b.sprite.visible = true;
  }

  public spawnKegExplosion(x: number, y: number, radius: number): void {
    // Persistent pixel scorch ink crater on floor
    this.emitBurst(this.craterTex, true, x, y + 6, 0, 0, 0, 0, radius / 26, radius / 24, 2.2);
    // 8 flying terracotta jar shards
    for (let k = 0; k < 8; k++) {
      const a = (k * TAU) / 8 + (Math.random() - 0.5) * 0.4;
      const spd = 110 + Math.random() * 130;
      this.emitBurst(
        this.shardClayTex,
        false,
        x,
        y - 8,
        Math.cos(a) * spd,
        Math.sin(a) * spd * 0.72,
        150 + Math.random() * 90,
        460,
        1.7,
        1.2,
        0.72,
        (k % 2 ? 1 : -1) * 11,
        true
      );
    }
    // 10 hot pixel fire-ink sparks
    for (let k = 0; k < 10; k++) {
      const a = (k * TAU) / 10 + Math.random() * 0.3;
      const spd = 80 + Math.random() * 190;
      this.emitBurst(
        this.fireSparkTex,
        false,
        x,
        y - 6,
        Math.cos(a) * spd,
        Math.sin(a) * spd,
        70 + Math.random() * 80,
        120,
        2.1,
        0.4,
        0.48,
        4
      );
    }
  }

  public spawnGoldArrayBurst(x: number, y: number): void {
    // Rising golden calligraphy light pillar
    this.emitBurst(this.pillarTex, false, x, y + 4, 0, -25, 0, 0, 2.4, 1.5, 0.78, 0, false, 0.92);
    // 10 golden pixel sparks spiraling skyward
    for (let k = 0; k < 10; k++) {
      const a = (k * TAU) / 10;
      const spd = 65 + (k % 3) * 30;
      this.emitBurst(
        this.goldSparkTex,
        false,
        x + Math.cos(a) * 18,
        y + Math.sin(a) * 10,
        Math.cos(a) * spd,
        Math.sin(a) * spd * 0.45 - 95,
        0,
        -40,
        1.8,
        0.35,
        0.7,
        6
      );
    }
  }

  public spawnCartShatter(x: number, y: number): void {
    // 6 violet lacquer wood splinters
    for (let k = 0; k < 6; k++) {
      const a = (k * TAU) / 6 + (Math.random() - 0.5) * 0.4;
      const spd = 95 + Math.random() * 100;
      this.emitBurst(
        this.shardWoodTex,
        false,
        x,
        y - 10,
        Math.cos(a) * spd,
        Math.sin(a) * spd * 0.7,
        140 + Math.random() * 80,
        440,
        1.9,
        1.3,
        0.75,
        (k % 2 ? 1 : -1) * 10,
        true
      );
    }
    // 9 bouncing pixel gold 엽전 coins!
    for (let k = 0; k < 9; k++) {
      const a = (k * TAU) / 9 + Math.random() * 0.25;
      const spd = 65 + Math.random() * 95;
      this.emitBurst(
        this.coinTex,
        false,
        x,
        y - 8,
        Math.cos(a) * spd,
        Math.sin(a) * spd * 0.65,
        180 + Math.random() * 90,
        520,
        1.75,
        1.55,
        0.95,
        (k % 2 ? 1 : -1) * 8,
        true
      );
    }
  }

  public update(dt: number): void {
    for (let i = 0; i < MAX_BURST_SPRITES; i++) {
      const b = this.bursts[i];
      if (!b.active) continue;
      b.age += dt;
      if (b.age >= b.maxAge) {
        b.active = false;
        b.sprite.visible = false;
        continue;
      }
      const u = b.age / b.maxAge;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.vx *= Math.exp(-2.1 * dt);
      b.vy *= Math.exp(-2.1 * dt);
      if (b.grav !== 0 || b.vz !== 0) {
        b.vz -= b.grav * dt;
        b.z += b.vz * dt;
        if (b.z < 0) {
          b.z = 0;
          if (b.bounce && Math.abs(b.vz) > 40) {
            b.vz = -b.vz * 0.45;
          } else {
            b.vz = 0;
          }
        }
      }
      b.sprite.position.set(b.x, b.y - b.z);
      b.sprite.rotation += b.rotSpeed * dt;
      const sc = b.scale0 + (b.scale1 - b.scale0) * u;
      b.sprite.scale.set(sc);
      b.sprite.alpha = u > 0.55 ? (1 - u) / 0.45 : 1;
    }
  }

  public render(
    groundGfx: Graphics,
    overlayGfx: Graphics,
    pool: readonly ArenaGimmick[],
    timeSec: number
  ): void {
    const animFrame = Math.floor(timeSec * 8) & 1;

    for (let i = 0; i < MAX_OBJECT_SLOTS; i++) {
      const g = pool[i];
      const fl = this.floorSprites[i];
      const body = this.bodySprites[i];
      const sub = this.subSprites[i];

      if (!g || !g.active) {
        fl.visible = false;
        body.visible = false;
        sub.visible = false;
        continue;
      }

      if (g.kind === 'POWDER_KEG') {
        fl.visible = false;
        body.texture = this.kegTex;
        body.anchor.set(0.5, 0.78);
        body.position.set(g.x, g.y + 12);
        body.scale.set(1.65);
        body.tint = g.hitFlash > 0 ? 0xffe4b5 : 0xffffff;
        body.zIndex = g.y + 6;
        body.visible = true;

        // Animated pixel fuse flame right at the tip of the jug's fuse
        sub.texture = this.fuseTex[animFrame];
        sub.position.set(g.x + 8, g.y - 26);
        sub.scale.set(1.55 + (animFrame ? 0.18 : 0));
        sub.alpha = 0.95;
        sub.visible = true;
      } else if (g.kind === 'GOLD_ARRAY') {
        // Rotating pixel Bagua floor stone circle
        fl.texture = this.arrayFloorTex;
        fl.position.set(g.x, g.y);
        fl.rotation = timeSec * (0.45 + g.charge * 1.4);
        fl.scale.set(1.58);
        fl.alpha = 0.86 + g.charge * 0.14;
        fl.visible = true;

        // Live golden charge fill arc on floor when hero stands inside
        if (g.charge > 0.01) {
          const cr = g.radius - 3;
          groundGfx
            .moveTo(g.x, g.y)
            .arc(g.x, g.y, cr, -Math.PI * 0.5, -Math.PI * 0.5 + g.charge * TAU)
            .lineTo(g.x, g.y)
            .fill({ color: 0xffca3a, alpha: 0.28 });
        }

        // Levitating pixel-art obsidian-gold rune stele depth-sorted in entityLayer
        const bob = Math.sin(timeSec * 4.2) * 3.5;
        body.texture = this.steleTex;
        body.anchor.set(0.5, 0.85);
        body.position.set(g.x, g.y + 6 + bob);
        body.scale.set(1.62);
        body.tint = g.charge > 0.1 ? 0xfff5cc : 0xffffff;
        body.zIndex = g.y + 4;
        body.visible = true;

        // Sparkle above stele while charging
        if (g.charge > 0.05) {
          sub.texture = this.goldSparkTex;
          sub.position.set(g.x, g.y - 36 + bob);
          sub.scale.set(1.2 + g.charge * 0.9);
          sub.alpha = 0.85;
          sub.visible = true;
        } else {
          sub.visible = false;
        }
      } else {
        // IMPERIAL_CART: 2-frame pixel-art imperial lacquer wagon
        const jitter = g.hitFlash > 0 ? Math.sin(timeSec * 70) * 2.5 : 0;
        fl.visible = false;
        body.texture = this.cartTex[animFrame];
        body.anchor.set(0.5, 0.82);
        body.position.set(g.x + jitter, g.y + 18);
        body.scale.set(1.68);
        body.tint = g.hitFlash > 0 ? 0xf2e4ff : 0xffffff;
        body.zIndex = g.y + 8;
        body.visible = true;
        sub.visible = false;

        // Crisp ink-framed HP + countdown bar above the wagon
        const barW = 58;
        const barY = g.y - 44;
        const hpRatio = Math.max(0, Math.min(1, g.hp / Math.max(1, g.maxHp)));
        const lifeRatio = Math.max(0, Math.min(1, g.life / Math.max(0.1, g.maxLife)));
        overlayGfx.rect(g.x - barW * 0.5 - 1, barY - 1, barW + 2, 11).fill({ color: 0x1a1817, alpha: 0.88 });
        overlayGfx.rect(g.x - barW * 0.5, barY, barW * hpRatio, 5).fill({ color: 0xffca3a });
        overlayGfx.rect(g.x - barW * 0.5, barY + 6, barW * lifeRatio, 3).fill({ color: 0xb983ff });
      }
    }
  }

  // ──────────────────────── Pixel-Art Sumi-e Texture Bakers (Run Once) ────────────────────────

  private bakePowderKeg(): Texture {
    return makePixelTexture(32, 36, (ctx) => {
      const px = (x: number, y: number, w: number, h: number, col: string) => {
        ctx.fillStyle = col;
        ctx.fillRect(x, y, w, h);
      };
      // Ground shadow
      px(6, 30, 20, 4, 'rgba(26,24,23,0.32)');
      px(9, 29, 14, 6, 'rgba(26,24,23,0.22)');
      // Clay jar ink outline silhouette
      px(10, 8, 12, 3, '#1a1817');
      px(7, 11, 18, 3, '#1a1817');
      px(5, 14, 22, 12, '#1a1817');
      px(7, 26, 18, 4, '#1a1817');
      px(10, 30, 12, 2, '#1a1817');
      // Terracotta body fill + sumi shading
      px(11, 9, 10, 2, '#3d251b');
      px(8, 12, 16, 2, '#5a3626');
      px(6, 14, 20, 12, '#4f2f21');
      px(8, 26, 16, 3, '#3b2218');
      // Warm dither highlight on left shoulder
      px(7, 14, 6, 8, '#734733');
      px(8, 13, 4, 4, '#8b5840');
      px(9, 14, 2, 2, '#a66f53');
      // Braided hemp rope waist
      px(6, 19, 20, 3, '#b8935c');
      for (let x = 7; x < 25; x += 3) px(x, 20, 1, 2, '#694e2c');
      // Wooden stopper & curved fuse stem
      px(13, 5, 6, 4, '#1a1817');
      px(14, 6, 4, 3, '#a47548');
      px(16, 3, 2, 3, '#2c1b13');
      px(18, 2, 3, 2, '#2c1b13');
      // Hanging crimson paper talisman seal (爆)
      px(11, 15, 10, 11, '#1a1817');
      px(12, 16, 8, 9, '#b81d13');
      px(12, 16, 8, 1, '#ffdf8c');
      px(12, 24, 8, 1, '#ffdf8c');
      // Calligraphic cross glyph inside seal
      px(15, 18, 2, 5, '#fff5d6');
      px(13, 20, 6, 1, '#fff5d6');
    });
  }

  private bakeFuseFlame(frame: number): Texture {
    return makePixelTexture(14, 14, (ctx) => {
      const px = (x: number, y: number, w: number, h: number, col: string) => {
        ctx.fillStyle = col;
        ctx.fillRect(x, y, w, h);
      };
      if (frame === 0) {
        px(5, 3, 4, 8, '#ff6b35');
        px(3, 5, 8, 4, '#ff6b35');
        px(5, 5, 4, 4, '#ffca3a');
        px(6, 6, 2, 2, '#fffbe6');
        px(2, 2, 2, 2, '#ffaa33');
        px(10, 9, 2, 2, '#fff5d6');
      } else {
        px(4, 4, 6, 6, '#e04016');
        px(6, 2, 2, 10, '#ff8c38');
        px(2, 6, 10, 2, '#ff8c38');
        px(5, 5, 4, 4, '#fff8dc');
        px(10, 2, 2, 2, '#ffca3a');
        px(2, 10, 2, 2, '#ff6b35');
      }
    });
  }

  private bakeArrayFloor(): Texture {
    return makePixelTexture(64, 64, (ctx) => {
      const cx = 32;
      const cy = 32;
      // Soft golden-ink wash disc
      ctx.fillStyle = 'rgba(184, 134, 22, 0.14)';
      ctx.beginPath();
      ctx.arc(cx, cy, 29, 0, TAU);
      ctx.fill();
      // Pixelated Bagua octagon border (chunky stepped brush pixels)
      for (let i = 0; i < 64; i++) {
        const a = (i / 64) * TAU;
        const oct = 1 / Math.cos(((a + Math.PI / 8) % (Math.PI / 4)) - Math.PI / 8);
        const r = 26 * Math.min(1.08, oct);
        const x = Math.round(cx + Math.cos(a) * r);
        const y = Math.round(cy + Math.sin(a) * r);
        ctx.fillStyle = i % 4 === 0 ? '#1a1817' : '#9a6b16';
        ctx.fillRect(x - 1, y - 1, 2, 2);
        const ix = Math.round(cx + Math.cos(a) * 19);
        const iy = Math.round(cy + Math.sin(a) * 19);
        ctx.fillStyle = i % 3 === 0 ? '#ffca3a' : '#b8860b';
        ctx.fillRect(ix, iy, 2, 2);
      }
      // 8 Bagua trigram bars around perimeter
      for (let k = 0; k < 8; k++) {
        const a = (k * TAU) / 8;
        const bx = Math.round(cx + Math.cos(a) * 23);
        const by = Math.round(cy + Math.sin(a) * 23);
        ctx.fillStyle = '#fff3c4';
        ctx.fillRect(bx - 1, by - 1, 3, 3);
        ctx.fillStyle = '#1a1817';
        ctx.fillRect(bx, by, 1, 1);
      }
      // Center stone seal
      ctx.fillStyle = 'rgba(26, 24, 23, 0.35)';
      ctx.fillRect(cx - 6, cy - 3, 12, 7);
    });
  }

  private bakeRuneStele(): Texture {
    return makePixelTexture(24, 36, (ctx) => {
      const px = (x: number, y: number, w: number, h: number, col: string) => {
        ctx.fillStyle = col;
        ctx.fillRect(x, y, w, h);
      };
      // Carved stone pedestal shadow
      px(5, 30, 14, 4, 'rgba(26,24,23,0.34)');
      px(6, 28, 12, 4, '#1a1817');
      px(7, 29, 10, 2, '#69553c');
      // Floating obsidian-jade pointed stele outline
      px(10, 3, 4, 2, '#1a1817');
      px(8, 5, 8, 3, '#1a1817');
      px(6, 8, 12, 18, '#1a1817');
      px(8, 26, 8, 2, '#1a1817');
      // Obsidian stone body + edge bevel
      px(10, 5, 4, 2, '#3d342b');
      px(7, 8, 10, 17, '#2a241e');
      px(7, 8, 2, 16, '#4d4136');
      // Gold inlaid trim & glowing rune spine
      px(9, 7, 6, 1, '#ffca3a');
      px(8, 24, 8, 1, '#ffca3a');
      px(11, 9, 2, 13, '#ffca3a');
      px(11, 11, 2, 4, '#fffbe6');
      px(9, 12, 6, 2, '#ffca3a');
      px(10, 17, 4, 1, '#fff3c4');
    });
  }

  private bakeImperialCart(frame: number): Texture {
    return makePixelTexture(48, 42, (ctx) => {
      const px = (x: number, y: number, w: number, h: number, col: string) => {
        ctx.fillStyle = col;
        ctx.fillRect(x, y, w, h);
      };
      // Ground shadow
      px(5, 35, 38, 5, 'rgba(26,24,23,0.32)');
      // Curved eaves roof canopy
      px(6, 12, 34, 4, '#1a1817');
      px(10, 9, 26, 4, '#1a1817');
      px(11, 10, 24, 3, '#4c276e');
      px(7, 13, 32, 2, '#5a3278');
      px(6, 12, 34, 1, '#ffca3a');
      // Ebony-violet lacquer supply box
      px(8, 16, 30, 17, '#1a1817');
      px(9, 17, 28, 15, '#261933');
      px(10, 18, 6, 13, '#39264d');
      // Purple silk brocade band & gold imperial lockplate
      px(9, 22, 28, 4, '#5a3278');
      px(19, 19, 8, 10, '#1a1817');
      px(20, 20, 6, 8, '#ffca3a');
      px(21, 21, 4, 3, '#fff3c4');
      px(22, 24, 2, 3, '#4c276e');
      // Spoked wooden wheels (left & right)
      const wheels = [12, 34];
      for (let i = 0; i < 2; i++) {
        const wx = wheels[i];
        px(wx - 4, 29, 9, 9, '#1a1817');
        px(wx - 3, 30, 7, 7, '#5c3c24');
        px(wx - 2, 31, 5, 5, '#3b2416');
        px(wx - 3, 33, 7, 1, '#b8935c');
        px(wx, 30, 1, 7, '#b8935c');
        px(wx - 1, 32, 3, 3, '#ffca3a');
      }
      // Flagpole + 2-frame fluttering purple imperial pennant
      px(36, 3, 2, 14, '#1a1817');
      const dy = frame === 0 ? 0 : 1;
      px(38, 3 + dy, 8, 7, '#1a1817');
      px(38, 4 + dy, 7, 5, '#6b3fa0');
      px(39, 5 + dy, 4, 2, '#b983ff');
      px(38, 4 + dy, 7, 1, '#ffca3a');
    });
  }

  private bakeScorchCrater(): Texture {
    return makePixelTexture(48, 48, (ctx) => {
      const cx = 24;
      const cy = 24;
      for (let y = 2; y < 46; y += 2) {
        for (let x = 2; x < 46; x += 2) {
          const dx = x - cx;
          const dy = y - cy;
          const d = Math.hypot(dx, dy);
          const jitter = Math.sin(x * 0.7 + y * 0.4) * 3.5;
          if (d + jitter < 13) {
            ctx.fillStyle = 'rgba(26, 24, 23, 0.55)';
            ctx.fillRect(x, y, 2, 2);
          } else if (d + jitter < 19) {
            ctx.fillStyle = (x + y) % 4 === 0 ? 'rgba(138, 28, 14, 0.45)' : 'rgba(26, 24, 23, 0.28)';
            ctx.fillRect(x, y, 2, 2);
          }
        }
      }
    });
  }

  private bakeShard(mainCol: string, accentCol: string): Texture {
    return makePixelTexture(10, 10, (ctx) => {
      ctx.fillStyle = '#1a1817';
      ctx.fillRect(1, 2, 8, 6);
      ctx.fillStyle = mainCol;
      ctx.fillRect(2, 3, 6, 4);
      ctx.fillStyle = accentCol;
      ctx.fillRect(3, 3, 3, 2);
    });
  }

  private bakeCoin(): Texture {
    return makePixelTexture(10, 10, (ctx) => {
      ctx.fillStyle = '#1a1817';
      ctx.fillRect(2, 1, 6, 8);
      ctx.fillRect(1, 2, 8, 6);
      ctx.fillStyle = '#ffca3a';
      ctx.fillRect(2, 2, 6, 6);
      ctx.fillStyle = '#fff5cc';
      ctx.fillRect(2, 2, 3, 2);
      ctx.fillStyle = '#2c1e0c';
      ctx.fillRect(4, 4, 2, 2);
    });
  }

  private bakeGoldPillar(): Texture {
    return makePixelTexture(28, 72, (ctx) => {
      for (let y = 0; y < 72; y += 2) {
        const a = Math.min(1, y / 20) * (1 - Math.max(0, (y - 54) / 18));
        ctx.fillStyle = `rgba(255, 202, 58, ${(0.38 * a).toFixed(2)})`;
        ctx.fillRect(4, y, 20, 2);
        ctx.fillStyle = `rgba(255, 248, 220, ${(0.72 * a).toFixed(2)})`;
        ctx.fillRect(9, y, 10, 2);
        if (y % 6 === 0) {
          ctx.fillStyle = `rgba(154, 107, 22, ${(0.55 * a).toFixed(2)})`;
          ctx.fillRect(2, y, 2, 4);
          ctx.fillRect(24, y, 2, 4);
        }
      }
    });
  }

  private bakePixelSpark(outer: string, core: string): Texture {
    return makePixelTexture(12, 12, (ctx) => {
      ctx.fillStyle = outer;
      ctx.fillRect(5, 1, 2, 10);
      ctx.fillRect(1, 5, 10, 2);
      ctx.fillRect(3, 3, 6, 6);
      ctx.fillStyle = core;
      ctx.fillRect(4, 4, 4, 4);
    });
  }
}
