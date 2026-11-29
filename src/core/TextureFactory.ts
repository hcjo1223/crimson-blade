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

  /**
   * Top-Down Nameless Swordsman (무명 협객) procedural ink-wash sprite canvas (facing +X right).
   * Design Points:
   * - Tattered black martial robes (검은 무복 실루엣)
   * - Crimson waist sash & knot (허리의 붉은 띠)
   * - Conical bamboo hat (삿갓 - radial woven ribs & notched brim)
   * - Extended katana/sword with crimson blood aura at the blade tip (검끝의 혈빛 검기)
   */
  public static getSwordsmanCanvas(): HTMLCanvasElement {
    const key = 'nameless_swordsman_topdown';
    if (this.cache.has(key)) return this.cache.get(key)!;

    const size = 160;
    const cx = 72;
    const cy = 80;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    // 1. Soft ink ground shadow
    const shadowGrad = ctx.createRadialGradient(cx, cy + 4, 6, cx, cy + 4, 34);
    shadowGrad.addColorStop(0, 'rgba(20, 18, 17, 0.45)');
    shadowGrad.addColorStop(1, 'rgba(20, 18, 17, 0)');
    ctx.fillStyle = shadowGrad;
    ctx.beginPath();
    ctx.arc(cx, cy + 4, 34, 0, Math.PI * 2);
    ctx.fill();

    // 2. Flowing tattered black martial robe hem (검은 무복 자락)
    ctx.fillStyle = '#181615';
    ctx.strokeStyle = '#0a0908';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx + 12, cy - 22);
    ctx.quadraticCurveTo(cx - 28, cy - 26, cx - 36, cy - 12);
    ctx.lineTo(cx - 30, cy - 3);
    ctx.lineTo(cx - 38, cy + 6);
    ctx.lineTo(cx - 28, cy + 14);
    ctx.quadraticCurveTo(cx - 18, cy + 26, cx + 12, cy + 22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Shoulders & wrapped gauntlets (검은 어깨와 팔목 붕대)
    ctx.fillStyle = '#24211f';
    ctx.beginPath();
    ctx.ellipse(cx + 4, cy - 19, 12, 8, 0.25, 0, Math.PI * 2);
    ctx.ellipse(cx + 6, cy + 19, 13, 8, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 3. Crimson Waist Sash & Knot (허리의 붉은 띠 매듭)
    ctx.fillStyle = '#b81d13';
    ctx.strokeStyle = '#5e0c07';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(cx - 16, cy - 17, 14, 34, 4);
    ctx.fill();
    ctx.stroke();

    // Sash knot on left-rear hip
    ctx.fillStyle = '#d4261a';
    ctx.beginPath();
    ctx.arc(cx - 14, cy + 14, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 4. Right hand gripping the Blood Blade (검끝에서 뿜어져 나오는 혈빛 검기)
    const hiltX = cx + 16;
    const hiltY = cy + 16;
    const tipX = cx + 78;
    const tipY = cy + 2;

    // Crimson aura mist around blade tip (혈빛 검기 오라)
    const auraGrad = ctx.createLinearGradient(hiltX + 12, hiltY, tipX + 6, tipY);
    auraGrad.addColorStop(0, 'rgba(184, 29, 19, 0)');
    auraGrad.addColorStop(0.45, 'rgba(184, 29, 19, 0.45)');
    auraGrad.addColorStop(0.85, 'rgba(224, 50, 38, 0.85)');
    auraGrad.addColorStop(1, 'rgba(255, 110, 95, 0.95)');

    ctx.save();
    ctx.strokeStyle = auraGrad;
    ctx.lineWidth = 13;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(hiltX + 10, hiltY - 2);
    ctx.quadraticCurveTo(cx + 48, cy + 15, tipX, tipY);
    ctx.stroke();

    // Dark ink-blood wisp tendrils along the blade
    ctx.strokeStyle = 'rgba(26, 24, 23, 0.65)';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(cx + 34, cy + 14);
    ctx.quadraticCurveTo(cx + 52, cy + 22, tipX - 8, tipY + 4);
    ctx.stroke();
    ctx.restore();

    // Sword Guard (코등이) & Hilt
    ctx.strokeStyle = '#1a1817';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(hiltX - 9, hiltY + 3);
    ctx.lineTo(hiltX, hiltY);
    ctx.stroke();

    ctx.fillStyle = '#2c2724';
    ctx.strokeStyle = '#d97724';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(hiltX + 1, hiltY, 3.5, 7, -0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Steel Blade Core & Crimson Edge
    ctx.strokeStyle = '#2b2826';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(hiltX + 3, hiltY - 1);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();

    ctx.strokeStyle = '#f5efe6';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(hiltX + 4, hiltY - 1.5);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();

    ctx.strokeStyle = '#e03226';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx + 36, cy + 11);
    ctx.lineTo(tipX + 2, tipY);
    ctx.stroke();

    // 5. Conical Bamboo Hat (삿갓 - Top-down view with woven ribs & V-notch)
    const hatRadius = 23;
    const hatGrad = ctx.createRadialGradient(cx - 2, cy - 2, 2, cx, cy, hatRadius);
    hatGrad.addColorStop(0, '#4a4540');
    hatGrad.addColorStop(0.55, '#262321');
    hatGrad.addColorStop(0.88, '#171514');
    hatGrad.addColorStop(1, '#0d0c0b');

    ctx.fillStyle = hatGrad;
    ctx.strokeStyle = '#090808';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    // Draw circle with a subtle V-notch cutout on the brim like the concept art
    const notchAngle = 2.35;
    ctx.arc(cx, cy, hatRadius, notchAngle + 0.14, notchAngle - 0.14 + Math.PI * 2);
    ctx.lineTo(cx + Math.cos(notchAngle) * (hatRadius - 6), cy + Math.sin(notchAngle) * (hatRadius - 6));
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Concentric woven bamboo rings on the hat
    ctx.strokeStyle = 'rgba(232, 223, 209, 0.16)';
    ctx.lineWidth = 1;
    for (const r of [7, 13, 18.5]) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Radial bamboo ribs from crown apex to brim
    ctx.strokeStyle = 'rgba(12, 11, 10, 0.75)';
    ctx.lineWidth = 1.1;
    const ribs = 16;
    for (let i = 0; i < ribs; i++) {
      const a = (i / ribs) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 3, cy + Math.sin(a) * 3);
      ctx.lineTo(cx + Math.cos(a) * (hatRadius - 1), cy + Math.sin(a) * (hatRadius - 1));
      ctx.stroke();
    }

    // Bamboo hat apex ring
    ctx.fillStyle = '#1a1817';
    ctx.strokeStyle = '#b81d13';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    this.cache.set(key, canvas);
    return canvas;
  }
}
