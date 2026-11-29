import { Texture } from 'pixi.js';

/**
 * Generates procedural ink-wash (수묵화), rice-paper (한지), blood splatter (혈흔),
 * and sword slash textures without external image files.
 */
export class TextureFactory {
  private static cache: Map<string, Texture> = new Map();

  /**
   * Creates a tileable rice paper (한지) background texture with subtle fibers and ink stains.
   */
  public static getHanjiTexture(): Texture {
    const key = 'hanji_bg';
    if (this.cache.has(key)) return this.cache.get(key)!;

    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    // Base warm rice paper tone
    ctx.fillStyle = '#E8DFD1';
    ctx.fillRect(0, 0, size, size);

    // Subtle paper grain speckles
    for (let i = 0; i < 650; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const r = 0.5 + Math.random() * 1.5;
      ctx.fillStyle = Math.random() > 0.5 ? 'rgba(195, 182, 162, 0.28)' : 'rgba(255, 250, 240, 0.25)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Organic fiber strokes
    ctx.strokeStyle = 'rgba(170, 155, 135, 0.18)';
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

    // Subtle courtyard stone tile grid lines
    ctx.strokeStyle = 'rgba(80, 72, 62, 0.08)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(0, 0, size, size);

    const tex = Texture.from(canvas);
    this.cache.set(key, tex);
    return tex;
  }

  /**
   * Soft ink/blood drop texture for particle splatters.
   */
  public static getInkDropTexture(): Texture {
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

    const tex = Texture.from(canvas);
    this.cache.set(key, tex);
    return tex;
  }

  /**
   * Brush-stroke crescent texture for sword slashes (검기).
   */
  public static getSlashArcTexture(): Texture {
    const key = 'slash_arc';
    if (this.cache.has(key)) return this.cache.get(key)!;

    const size = 192;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    ctx.translate(size / 2, size / 2);

    // Outer brush glow
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.lineWidth = 16;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, 68, -Math.PI * 0.35, Math.PI * 0.35);
    ctx.stroke();

    // Inner sharp edge
    ctx.strokeStyle = 'rgba(255, 255, 255, 1)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(0, 0, 74, -Math.PI * 0.32, Math.PI * 0.32);
    ctx.stroke();

    const tex = Texture.from(canvas);
    this.cache.set(key, tex);
    return tex;
  }
}
