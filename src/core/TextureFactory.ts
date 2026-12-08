/**
 * Pure TypeScript Procedural Canvas Factory (`src/core/TextureFactory.ts`).
 * Strictly zero PixiJS / React imports in `src/core/`.
 * Returns standard HTMLCanvasElement instances that the rendering layer converts into GPU textures.
 */
export class TextureFactory {
  private static cache: Map<string, HTMLCanvasElement> = new Map();

  /**
   * Creates a tileable rice paper (한지) background canvas with subtle fibers and ink stains.
   * Supports 3 faction-themed wave bands:
   * - 'blood' (Waves 1-4): classic warm hanji with rough sumi & subtle crimson dry-brush flecks.
   * - 'orthodox' (Waves 5-8): ivory-gold hanji with faint golden formation lines & pale sumi grid.
   * - 'imperial' (Waves 9-12): smoked dusk hanji with obsidian fibers & muted imperial-purple mist.
   */
  public static getHanjiThemeCanvas(theme: 'blood' | 'orthodox' | 'imperial'): HTMLCanvasElement {
    const key = `hanji_bg_${theme}`;
    if (this.cache.has(key)) return this.cache.get(key)!;

    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    const baseFill =
      theme === 'orthodox' ? '#EDE6D5' : theme === 'imperial' ? '#DDD4CE' : '#E8DFD1';
    ctx.fillStyle = baseFill;
    ctx.fillRect(0, 0, size, size);

    // Paper grain dots
    for (let i = 0; i < 650; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const r = 0.5 + Math.random() * 1.5;
      if (theme === 'imperial') {
        ctx.fillStyle =
          Math.random() > 0.5 ? 'rgba(90, 50, 120, 0.14)' : 'rgba(248, 240, 236, 0.22)';
      } else if (theme === 'orthodox') {
        ctx.fillStyle =
          Math.random() > 0.5 ? 'rgba(184, 134, 11, 0.14)' : 'rgba(255, 252, 240, 0.28)';
      } else {
        ctx.fillStyle =
          Math.random() > 0.5 ? 'rgba(195, 182, 162, 0.28)' : 'rgba(255, 250, 240, 0.25)';
      }
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Hanji mulberry fibers
    ctx.strokeStyle =
      theme === 'imperial'
        ? 'rgba(72, 58, 86, 0.18)'
        : theme === 'orthodox'
          ? 'rgba(154, 124, 72, 0.18)'
          : 'rgba(170, 155, 135, 0.18)';
    ctx.lineWidth = 0.8;
    for (let i = 0; i < 55; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const len = 8 + Math.random() * 18;
      const angle = Math.random() * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
      ctx.stroke();
    }

    // Faction-specific atmospheric watermark
    if (theme === 'blood') {
      // Subtle crimson dry-brush ink droplets
      ctx.fillStyle = 'rgba(168, 27, 18, 0.06)';
      for (let i = 0; i < 6; i++) {
        const x = 20 + Math.random() * (size - 40);
        const y = 20 + Math.random() * (size - 40);
        ctx.beginPath();
        ctx.arc(x, y, 2 + Math.random() * 4, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (theme === 'orthodox') {
      // Faint golden Bagua / formation watermark (금빛 진법 문양)
      ctx.strokeStyle = 'rgba(168, 124, 24, 0.13)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(size * 0.5, size * 0.5, 84, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(size * 0.5, size * 0.5, 58, 0, Math.PI * 2);
      ctx.stroke();
      // Subtle octagonal compass lines
      ctx.strokeStyle = 'rgba(168, 124, 24, 0.09)';
      ctx.lineWidth = 1;
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        ctx.beginPath();
        ctx.moveTo(size * 0.5 + Math.cos(a) * 58, size * 0.5 + Math.sin(a) * 58);
        ctx.lineTo(size * 0.5 + Math.cos(a) * 84, size * 0.5 + Math.sin(a) * 84);
        ctx.stroke();
      }
    } else if (theme === 'imperial') {
      // Obsidian & purple straight blade-stroke watermarks (금의위 암운)
      ctx.strokeStyle = 'rgba(90, 50, 120, 0.11)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(0, size * 0.5);
      ctx.lineTo(size, size * 0.5);
      ctx.moveTo(size * 0.5, 0);
      ctx.lineTo(size * 0.5, size);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(32, 22, 46, 0.1)';
      ctx.beginPath();
      ctx.moveTo(24, 24);
      ctx.lineTo(size - 24, size - 24);
      ctx.moveTo(size - 24, 24);
      ctx.lineTo(24, size - 24);
      ctx.stroke();
    }

    ctx.strokeStyle =
      theme === 'orthodox'
        ? 'rgba(154, 107, 22, 0.11)'
        : theme === 'imperial'
          ? 'rgba(72, 42, 96, 0.12)'
          : 'rgba(80, 72, 62, 0.08)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(0, 0, size, size);

    this.cache.set(key, canvas);
    return canvas;
  }

  public static getHanjiCanvas(): HTMLCanvasElement {
    return this.getHanjiThemeCanvas('blood');
  }

  /**
   * Soft ink/blood drop canvas for particle splatters.
   */
  public static getInkDropCanvas(): HTMLCanvasElement {
    const key = 'ink_drop';
    if (this.cache.has(key)) return this.cache.get(key)!;

    const size = 64;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 28);
    grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    grad.addColorStop(0.65, 'rgba(255, 255, 255, 0.85)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(32, 32, 28, 0, Math.PI * 2);
    ctx.fill();

    this.cache.set(key, canvas);
    return canvas;
  }

  // ───────────────────────── 무공 이펙트 텍스처 (Martial Art FX) ─────────────────────────
  // Every shape points toward +x so the renderer can rotate it along the projectile velocity.
  // "White" textures are meant to be tinted at runtime; the others carry their own palette.

  private static make(
    key: string,
    w: number,
    h: number,
    draw: (ctx: CanvasRenderingContext2D) => void
  ): HTMLCanvasElement {
    const cached = this.cache.get(key);
    if (cached) return cached;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    draw(canvas.getContext('2d')!);
    this.cache.set(key, canvas);
    return canvas;
  }

  /** Soft white radial glow (tintable) — embers, sparks, frost glints. */
  public static getGlowCanvas(): HTMLCanvasElement {
    return this.make('fx_glow', 32, 32, (ctx) => {
      const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.35, 'rgba(255,255,255,0.8)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 32, 32);
    });
  }

  /** 열화장 — flame-palm comet with a white-hot core and ink-edged tail. Anchor ≈ (0.75, 0.5). */
  public static getFireballCanvas(): HTMLCanvasElement {
    return this.make('fx_fireball', 96, 48, (ctx) => {
      const tail = ctx.createLinearGradient(4, 0, 80, 0);
      tail.addColorStop(0, 'rgba(184,29,19,0)');
      tail.addColorStop(0.45, 'rgba(184,29,19,0.55)');
      tail.addColorStop(0.8, 'rgba(217,72,20,0.9)');
      tail.addColorStop(1, 'rgba(255,179,71,1)');
      ctx.fillStyle = tail;
      ctx.beginPath();
      ctx.moveTo(4, 24);
      ctx.quadraticCurveTo(40, 6, 72, 9);
      ctx.arc(72, 24, 15, -Math.PI / 2, Math.PI / 2);
      ctx.quadraticCurveTo(40, 42, 4, 24);
      ctx.fill();

      // Flickering flame tongues
      ctx.fillStyle = 'rgba(255,123,58,0.7)';
      for (let i = 0; i < 3; i++) {
        const y = 14 + i * 10;
        ctx.beginPath();
        ctx.moveTo(66, y);
        ctx.quadraticCurveTo(38, y + (i - 1) * 6, 18 + i * 6, 24 + (i - 1) * 9);
        ctx.quadraticCurveTo(44, y + 3, 66, y + 5);
        ctx.fill();
      }

      const core = ctx.createRadialGradient(74, 24, 0, 74, 24, 15);
      core.addColorStop(0, 'rgba(255,250,235,1)');
      core.addColorStop(0.4, 'rgba(255,214,140,1)');
      core.addColorStop(1, 'rgba(217,72,20,0)');
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(74, 24, 15, 0, Math.PI * 2);
      ctx.fill();

      // Ink brush edge on the leading rim (수묵 테두리)
      ctx.strokeStyle = 'rgba(26,24,23,0.55)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(72, 24, 15, -Math.PI * 0.42, Math.PI * 0.42);
      ctx.stroke();
    });
  }

  /** 질풍검기 — crescent wind blade. Anchor ≈ (0.55, 0.5). */
  public static getWindCrescentCanvas(): HTMLCanvasElement {
    return this.make('fx_wind_crescent', 64, 84, (ctx) => {
      const g = ctx.createLinearGradient(10, 0, 56, 0);
      g.addColorStop(0, 'rgba(59,122,87,0.15)');
      g.addColorStop(0.6, 'rgba(59,122,87,0.85)');
      g.addColorStop(1, 'rgba(207,232,212,1)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(14, 42, 40, -1.12, 1.12, false);
      ctx.arc(2, 42, 34, 1.0, -1.0, true);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = 'rgba(255,255,250,0.95)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(14, 42, 38, -0.95, 0.95);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(26,40,32,0.6)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(14, 42, 40.5, -1.1, 1.1);
      ctx.stroke();
    });
  }

  /** 빙백은침 — slim silver ice needle. Anchor ≈ (0.7, 0.5). */
  public static getIceNeedleCanvas(): HTMLCanvasElement {
    return this.make('fx_ice_needle', 72, 16, (ctx) => {
      const g = ctx.createLinearGradient(0, 0, 72, 0);
      g.addColorStop(0, 'rgba(43,91,132,0)');
      g.addColorStop(0.5, 'rgba(74,137,188,0.85)');
      g.addColorStop(1, 'rgba(230,246,255,1)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(2, 8);
      ctx.lineTo(52, 3);
      ctx.lineTo(71, 8);
      ctx.lineTo(52, 13);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(22,52,82,0.7)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.95)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(24, 8);
      ctx.lineTo(70, 8);
      ctx.stroke();
    });
  }

  /** 묵혼검진 — flying ink sword with a crimson tassel. Anchor ≈ (0.6, 0.5). */
  public static getInkSwordCanvas(): HTMLCanvasElement {
    return this.make('fx_ink_sword', 92, 30, (ctx) => {
      // Blade
      const blade = ctx.createLinearGradient(32, 0, 90, 0);
      blade.addColorStop(0, 'rgba(26,24,23,1)');
      blade.addColorStop(0.75, 'rgba(48,44,42,1)');
      blade.addColorStop(1, 'rgba(184,29,19,1)');
      ctx.fillStyle = blade;
      ctx.beginPath();
      ctx.moveTo(32, 11.5);
      ctx.lineTo(80, 11.5);
      ctx.lineTo(90, 15);
      ctx.lineTo(80, 18.5);
      ctx.lineTo(32, 18.5);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(232,223,209,0.75)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(34, 15);
      ctx.lineTo(84, 15);
      ctx.stroke();
      // Guard + hilt
      ctx.fillStyle = 'rgba(26,24,23,1)';
      ctx.fillRect(28, 5, 4.5, 20);
      ctx.fillRect(12, 12.5, 16, 5);
      ctx.beginPath();
      ctx.arc(11, 15, 3.2, 0, Math.PI * 2);
      ctx.fill();
      // Crimson tassel (검수)
      ctx.strokeStyle = 'rgba(184,29,19,0.95)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(10, 15);
      ctx.bezierCurveTo(6, 20, 4, 24, 1, 27);
      ctx.moveTo(10, 15);
      ctx.bezierCurveTo(5, 18, 3, 20, 0, 21);
      ctx.stroke();
    });
  }

  /** 뇌전연환 — crackling violet thunder orb. Anchor 0.5. */
  public static getThunderOrbCanvas(): HTMLCanvasElement {
    return this.make('fx_thunder_orb', 64, 64, (ctx) => {
      const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 30);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.25, 'rgba(241,228,255,1)');
      g.addColorStop(0.55, 'rgba(155,93,229,0.75)');
      g.addColorStop(1, 'rgba(123,75,148,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 64, 64);
      ctx.strokeStyle = 'rgba(255,255,255,0.9)';
      ctx.lineWidth = 1.4;
      for (let a = 0; a < 4; a++) {
        const ang = a * (Math.PI / 2) + 0.4;
        ctx.beginPath();
        ctx.moveTo(32 + Math.cos(ang) * 6, 32 + Math.sin(ang) * 6);
        ctx.lineTo(32 + Math.cos(ang + 0.35) * 14, 32 + Math.sin(ang + 0.35) * 14);
        ctx.lineTo(32 + Math.cos(ang - 0.1) * 20, 32 + Math.sin(ang - 0.1) * 20);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(40,20,60,0.55)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(32, 32, 13, 0, Math.PI * 2);
      ctx.stroke();
    });
  }

  /** White leaf (tintable) — 회풍낙엽 / wind hits. */
  public static getLeafCanvas(): HTMLCanvasElement {
    return this.make('fx_leaf', 26, 14, (ctx) => {
      ctx.fillStyle = 'rgba(255,255,255,1)';
      ctx.beginPath();
      ctx.moveTo(1, 7);
      ctx.quadraticCurveTo(12, -2, 25, 7);
      ctx.quadraticCurveTo(12, 16, 1, 7);
      ctx.fill();
      ctx.strokeStyle = 'rgba(120,120,120,0.6)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(1, 7);
      ctx.lineTo(23, 7);
      ctx.stroke();
    });
  }

  /** White ice shard (tintable) — 현빙진기 / chill hits. */
  public static getShardCanvas(): HTMLCanvasElement {
    return this.make('fx_shard', 24, 12, (ctx) => {
      ctx.fillStyle = 'rgba(255,255,255,0.95)';
      ctx.beginPath();
      ctx.moveTo(0, 6);
      ctx.lineTo(9, 0.5);
      ctx.lineTo(24, 6);
      ctx.lineTo(9, 11.5);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(90,110,130,0.8)';
      ctx.lineWidth = 1;
      ctx.stroke();
    });
  }

  /** White six-armed snowflake (tintable). */
  public static getSnowflakeCanvas(): HTMLCanvasElement {
    return this.make('fx_snowflake', 24, 24, (ctx) => {
      ctx.strokeStyle = 'rgba(255,255,255,1)';
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        const cx = Math.cos(a);
        const sy = Math.sin(a);
        ctx.beginPath();
        ctx.moveTo(12, 12);
        ctx.lineTo(12 + cx * 10, 12 + sy * 10);
        ctx.moveTo(12 + cx * 6, 12 + sy * 6);
        ctx.lineTo(12 + Math.cos(a + 0.6) * 8.5, 12 + Math.sin(a + 0.6) * 8.5);
        ctx.moveTo(12 + cx * 6, 12 + sy * 6);
        ctx.lineTo(12 + Math.cos(a - 0.6) * 8.5, 12 + Math.sin(a - 0.6) * 8.5);
        ctx.stroke();
      }
    });
  }

  /**
   * Notched cherry petal (tintable) — 이십사수매화검법 꽃보라. Base on the left, the cleft tip on the right;
   * the base is greyer so a pink tint deepens toward the stem.
   */
  public static getSakuraPetalCanvas(): HTMLCanvasElement {
    return this.make('fx_sakura_petal', 26, 18, (ctx) => {
      const g = ctx.createLinearGradient(0, 0, 26, 0);
      g.addColorStop(0, 'rgba(200,200,200,1)');
      g.addColorStop(0.45, 'rgba(255,255,255,1)');
      g.addColorStop(1, 'rgba(255,255,255,1)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(1.5, 9);
      ctx.bezierCurveTo(5, 1.5, 15, 0, 24.5, 3);
      ctx.lineTo(20, 9);
      ctx.lineTo(24.5, 15);
      ctx.bezierCurveTo(15, 18, 5, 16.5, 1.5, 9);
      ctx.fill();
      // faint vein down the middle
      ctx.strokeStyle = 'rgba(190,190,190,0.55)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(2.5, 9);
      ctx.lineTo(15, 9);
      ctx.stroke();
    });
  }

  /** Five-petal blossom (tintable) — 이십사수매화검법 꽃송이. Grey heart + stamens read as a deeper tint. */
  public static getBlossomCanvas(): HTMLCanvasElement {
    return this.make('fx_blossom', 34, 34, (ctx) => {
      const c = 17;
      for (let i = 0; i < 5; i++) {
        ctx.save();
        ctx.translate(c, c);
        ctx.rotate((i * Math.PI * 2) / 5 - Math.PI / 2);
        const g = ctx.createLinearGradient(0, 0, 0, -16);
        g.addColorStop(0, 'rgba(205,205,205,1)');
        g.addColorStop(0.5, 'rgba(255,255,255,1)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.bezierCurveTo(-8, -4, -8, -14, -3, -16);
        ctx.lineTo(0, -13);
        ctx.lineTo(3, -16);
        ctx.bezierCurveTo(8, -14, 8, -4, 0, 0);
        ctx.fill();
        ctx.restore();
      }
      ctx.fillStyle = 'rgba(150,150,150,1)';
      ctx.beginPath();
      ctx.arc(c, c, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(120,120,120,0.9)';
      ctx.lineWidth = 0.9;
      ctx.fillStyle = 'rgba(255,230,160,1)';
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI * 2) / 8;
        const ex = c + Math.cos(a) * 6.5;
        const ey = c + Math.sin(a) * 6.5;
        ctx.beginPath();
        ctx.moveTo(c, c);
        ctx.lineTo(ex, ey);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(ex, ey, 1.1, 0, Math.PI * 2);
        ctx.fill();
      }
    });
  }

  /**
   * A flame tongue standing on its base (bottom centre), in baked colours: crimson edge, orange body, yellow-white
   * core low down — 혈천파쇄권's pool fire. `poison` bakes the green version. Drawn once; flames flicker by scale.
   */
  public static getFlameCanvas(poison = false): HTMLCanvasElement {
    return this.make(poison ? 'fx_flame_poison' : 'fx_flame', 32, 64, (ctx) => {
      const layers: Array<[number, number, string]> = poison
        ? [
            [1, 1, 'rgba(47,107,42,0.85)'],
            [0.66, 0.72, 'rgba(92,174,58,0.92)'],
            [0.34, 0.42, 'rgba(200,240,150,0.95)'],
          ]
        : [
            [1, 1, 'rgba(184,29,19,0.85)'],
            [0.68, 0.74, 'rgba(255,123,58,0.95)'],
            [0.36, 0.44, 'rgba(255,214,130,1)'],
          ];
      for (const [wk, hk, col] of layers) {
        const w = 14 * wk;
        const h = 60 * hk;
        const x = 16;
        const y = 62;
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.moveTo(x - w, y);
        ctx.quadraticCurveTo(x - w * 1.05, y - h * 0.55, x, y - h);
        ctx.quadraticCurveTo(x + w * 1.05, y - h * 0.55, x + w, y);
        ctx.quadraticCurveTo(x, y + w * 0.15, x - w, y);
        ctx.fill();
      }
    });
  }

  /** White lotus petal (tintable) — 홍련검화. */
  public static getPetalCanvas(): HTMLCanvasElement {
    return this.make('fx_petal', 28, 16, (ctx) => {
      const g = ctx.createLinearGradient(0, 0, 28, 0);
      g.addColorStop(0, 'rgba(255,255,255,0.55)');
      g.addColorStop(1, 'rgba(255,255,255,1)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(1, 8);
      ctx.bezierCurveTo(8, -1, 22, 0, 27, 8);
      ctx.bezierCurveTo(22, 16, 8, 17, 1, 8);
      ctx.fill();
    });
  }
}
