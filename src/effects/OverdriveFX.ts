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

const MAX_SLOTS = 16;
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
 * 심법 개방(Overdrive) 5초 동안 주인공 주위를 감도는 무기색 먹물 기류 (Zero-GC sprite pool).
 * 패링·파갑 일섬·개방 순간의 타격 연출은 MartialArtFX의 무기별 pixelfx(spawnWeaponParry / spawnArmorBreak / spawnAwaken)가 맡는다.
 */
export class OverdriveFX {
  private readonly inkWispTex: Texture;

  private readonly slots: FxSpriteSlot[] = [];
  private wispTimer = 0;

  constructor(slashLayer: Container) {
    this.inkWispTex = this.bakeInkWisp();

    for (let i = 0; i < MAX_SLOTS; i++) {
      const sp = new Sprite(this.inkWispTex);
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
