import { Texture } from 'pixi.js';

/**
 * 백보신권·뇌전 권풍(拳風) 픽셀아트 베이커 — the fist of lightning qi that flies from the hand into the first enemy.
 *
 * The fist is built on a small pixel grid from a few shapes (the back of the hand, four curled fingers, the thumb
 * folded under them, a gold wrist wrap), shaded from the top-left, ridged between the fingers, glinting on the
 * knuckles and rimmed with a dark outline, so it stays a crisp pixel sprite when scaled up with nearest sampling.
 * Knuckles point to +x. Baked once, lazily, on first use.
 */
export interface FistFxAtlas {
  /** The fist (knuckles to +x), native size FIST_W × FIST_H, anchor at its centre. */
  fist: Texture;
  /** Soft round qi glow drawn under the fist (tinted at runtime). */
  glow: Texture;
}

export const FIST_W = 26;
export const FIST_H = 20;

// palette: navy rim → deep → body → light → white; the wrist wrap in Shaolin gold
const OUTLINE = [11, 24, 56];
const DEEP = [31, 63, 143];
const BODY = [58, 111, 216];
const LIGHT = [143, 180, 255];
const WHITE = [232, 242, 255];
const WRAP = [240, 180, 36];
const WRAP_DARK = [134, 82, 12];

let atlas: FistFxAtlas | null = null;

export function getFistFxAtlas(): FistFxAtlas {
  if (!atlas) atlas = { fist: bakeFist(), glow: bakeGlow() };
  return atlas;
}

function inRoundRect(x: number, y: number, x0: number, y0: number, x1: number, y1: number, r: number): boolean {
  if (x < x0 || x > x1 || y < y0 || y > y1) return false;
  const cx = x < x0 + r ? x0 + r : x > x1 - r ? x1 - r : x;
  const cy = y < y0 + r ? y0 + r : y > y1 - r ? y1 - r : y;
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= r * r;
}

function bakeFist(): Texture {
  const W = FIST_W;
  const H = FIST_H;
  // 0 empty, 1 hand, 2 finger, 3 thumb, 4 wrap
  const mask = new Uint8Array(W * H);
  const fingerTop = 3;
  const fingerH = 3.5;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const px = x + 0.5;
      const py = y + 0.5;
      let m = 0;
      if (inRoundRect(px, py, 2, 6, 8, 15, 1.5)) m = 4;
      if (inRoundRect(px, py, 7, 3, 18, 17, 3.5)) m = 1;
      for (let n = 0; n < 4; n++) {
        const t = fingerTop + n * fingerH;
        // the fingers curl a little shorter toward the little finger
        if (inRoundRect(px, py, 14, t, 23 - n * 0.6, t + fingerH, 1.7)) m = 2;
      }
      if (inRoundRect(px, py, 9, 14, 18.5, 18.5, 2.2)) m = 3;
      mask[y * W + x] = m;
    }
  }

  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(W, H);
  const d = img.data;
  const put = (x: number, y: number, col: number[], a = 255): void => {
    const j = (y * W + x) * 4;
    d[j] = col[0];
    d[j + 1] = col[1];
    d[j + 2] = col[2];
    d[j + 3] = a;
  };
  const at = (x: number, y: number): number => (x < 0 || y < 0 || x >= W || y >= H ? 0 : mask[y * W + x]);

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const m = at(x, y);
      if (m === 0) continue;
      if (m === 4) {
        // the wrap: two dark bands across the gold
        put(x, y, x === 4 || x === 6 ? WRAP_DARK : y <= 7 ? [255, 224, 102] : WRAP);
        continue;
      }
      // light from the top-left: lit where the pixel above or to the left is empty, shaded where below is
      const topEdge = at(x, y - 1) === 0 || (m === 2 && at(x, y - 1) !== 2) || (m === 3 && at(x, y - 1) !== 3);
      const leftEdge = at(x - 1, y) === 0;
      const bottomEdge = at(x, y + 1) === 0 || (m !== at(x, y + 1) && at(x, y + 1) !== 0);
      let col = BODY;
      if (m === 2) {
        // ridge between two fingers
        const row = (y + 0.5 - fingerTop) / fingerH;
        const f = row - Math.floor(row);
        if (f < 0.22 && y > fingerTop) col = DEEP;
        else if (f < 0.5) col = LIGHT;
      }
      if (topEdge || leftEdge) col = LIGHT;
      if (bottomEdge) col = DEEP;
      if (m === 1 && y > 12 && x < 12) col = DEEP; // the heel of the hand in shadow
      put(x, y, col);
    }
  }
  // knuckle glints and a sheen across the back of the hand
  for (let n = 0; n < 4; n++) {
    const gy = Math.round(fingerTop + n * fingerH + 1);
    const gx = Math.floor(21 - n * 0.6);
    if (at(gx, gy) === 2) put(gx, gy, WHITE);
  }
  for (let x = 9; x < 14; x++) if (at(x, 4) === 1) put(x, 4, WHITE);
  for (let x = 8; x < 11; x++) if (at(x, 5) === 1) put(x, 5, WHITE);

  // dark outline round the whole silhouette
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (at(x, y) !== 0) continue;
      if (at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1)) put(x, y, OUTLINE);
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = Texture.from(c);
  tex.source.scaleMode = 'nearest';
  return tex;
}

function bakeGlow(): Texture {
  const S = 64;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, 'rgba(255,255,255,0.95)');
  g.addColorStop(0.35, 'rgba(255,255,255,0.45)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  return Texture.from(c);
}
