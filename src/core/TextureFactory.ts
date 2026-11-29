/**
 * Pure TypeScript Procedural Canvas Factory (`src/core/TextureFactory.ts`).
 * Strictly zero PixiJS / React imports in `src/core/`.
 * Returns standard HTMLCanvasElement instances that the rendering layer converts into GPU textures.
 */
export class TextureFactory {
  private static cache: Map<string, HTMLCanvasElement> = new Map();

  /**
   * Creates a tileable rice paper (한지) background canvas with subtle fibers and ink stains.
   */
  public static getHanjiCanvas(): HTMLCanvasElement {
    const key = 'hanji_bg';
    if (this.cache.has(key)) return this.cache.get(key)!;

    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#E8DFD1';
    ctx.fillRect(0, 0, size, size);

    for (let i = 0; i < 650; i++) {
      const x = Math.random() * size;
      const y = Math.random() * size;
      const r = 0.5 + Math.random() * 1.5;
      ctx.fillStyle =
        Math.random() > 0.5 ? 'rgba(195, 182, 162, 0.28)' : 'rgba(255, 250, 240, 0.25)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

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

    ctx.strokeStyle = 'rgba(80, 72, 62, 0.08)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(0, 0, size, size);

    this.cache.set(key, canvas);
    return canvas;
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
}
