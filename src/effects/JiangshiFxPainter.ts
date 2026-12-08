import { Texture } from 'pixi.js';

/**
 * 혈마강시진 핏빛 강시(殭屍) 픽셀아트 베이커 — the blood jiangshi summoned by the skill, seen from the side and
 * facing +x: a black Qing official's hat with a red bead, a yellow talisman hanging over the pale grey-green face,
 * a blood-red robe with a gold rank badge and a dark hem, both arms stiffly held straight out in front with clawed
 * hands, legs bound together over black shoes. Shaded from the top-left and rimmed with a dark outline so it stays
 * a crisp pixel sprite when scaled up with nearest sampling. Anchor it at its feet (0.5, 1). Baked once, lazily.
 */
export const JIANGSHI_W = 26;
export const JIANGSHI_H = 36;

// mask ids
const HAT = 1;
const BEAD = 2;
const SKIN = 3;
const ROBE = 4;
const SLEEVE = 5;
const HAND = 6;
const BADGE = 7;
const LEG = 8;
const SHOE = 9;
const TALISMAN = 10;

const OUTLINE = [22, 6, 8];
const HAT_COL = [28, 24, 26];
const HAT_LIGHT = [70, 62, 66];
const BEAD_COL = [214, 40, 28];
const SKIN_COL = [150, 166, 138];
const SKIN_DARK = [96, 112, 92];
const SKIN_LIGHT = [196, 208, 184];
const ROBE_COL = [160, 26, 20];
const ROBE_DARK = [86, 12, 16];
const ROBE_LIGHT = [214, 66, 48];
const TRIM = [196, 146, 40];
const BADGE_COL = [222, 176, 64];
const LEG_COL = [30, 26, 30];
const SOLE = [214, 206, 190];
const PAPER = [242, 204, 70];
const PAPER_DARK = [196, 150, 40];
const SCRIPT = [184, 29, 19];
const NAIL = [40, 44, 34];

let tex: Texture | null = null;

export function getJiangshiTexture(): Texture {
  if (!tex) tex = bake();
  return tex;
}

function rect(mask: Uint8Array, x0: number, y0: number, x1: number, y1: number, id: number): void {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) mask[y * JIANGSHI_W + x] = id;
}

function bake(): Texture {
  const W = JIANGSHI_W;
  const H = JIANGSHI_H;
  const mask = new Uint8Array(W * H);
  // body: robe from the shoulders to the hem, a little flared
  rect(mask, 6, 12, 14, 18, ROBE);
  rect(mask, 5, 19, 15, 27, ROBE);
  rect(mask, 4, 25, 15, 28, ROBE);
  // legs bound together and black shoes
  rect(mask, 7, 29, 13, 32, LEG);
  rect(mask, 6, 33, 15, 34, SHOE);
  // head and neck
  rect(mask, 8, 6, 14, 11, SKIN);
  rect(mask, 9, 11, 13, 12, SKIN);
  // hat: wide brim, dome, red bead
  rect(mask, 5, 5, 17, 6, HAT);
  rect(mask, 7, 2, 15, 4, HAT);
  rect(mask, 9, 1, 13, 1, HAT);
  rect(mask, 10, 0, 12, 0, BEAD);
  // arms held straight out: sleeves from the shoulder, then the grey hands with claws
  rect(mask, 12, 13, 20, 16, SLEEVE);
  rect(mask, 21, 13, 24, 15, HAND);
  // the rank badge on the chest
  rect(mask, 7, 17, 11, 21, BADGE);
  // the talisman hanging from the brim over the face
  rect(mask, 13, 7, 16, 14, TALISMAN);

  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(W, H);
  const d = img.data;
  const put = (x: number, y: number, col: number[]): void => {
    const j = (y * W + x) * 4;
    d[j] = col[0];
    d[j + 1] = col[1];
    d[j + 2] = col[2];
    d[j + 3] = 255;
  };
  const at = (x: number, y: number): number => (x < 0 || y < 0 || x >= W || y >= H ? 0 : mask[y * W + x]);

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const m = at(x, y);
      if (m === 0) continue;
      const up = at(x, y - 1);
      const down = at(x, y + 1);
      const left = at(x - 1, y);
      const lit = up !== m || left !== m;
      const shade = down !== m;
      let col: number[];
      switch (m) {
        case HAT:
          col = y === 2 && x > 8 && x < 13 ? HAT_LIGHT : HAT_COL;
          break;
        case BEAD:
          col = BEAD_COL;
          break;
        case SKIN:
          col = lit ? SKIN_LIGHT : shade ? SKIN_DARK : SKIN_COL;
          if (y === 8 && x === 12) col = OUTLINE; // the eye, beside the talisman
          if (y === 10 && x >= 11 && x <= 12) col = SKIN_DARK; // a grim mouth
          break;
        case ROBE:
        case SLEEVE:
          col = lit ? ROBE_LIGHT : shade ? ROBE_DARK : ROBE_COL;
          if (m === ROBE && (y === 27 || y === 28)) col = TRIM; // the hem
          if (m === ROBE && x === 10 && y > 21 && y < 27) col = ROBE_DARK; // robe split
          if (m === SLEEVE && x === 20) col = TRIM; // cuff
          break;
        case HAND:
          col = lit ? SKIN_LIGHT : shade ? SKIN_DARK : SKIN_COL;
          if (x === 24) col = NAIL; // claws
          break;
        case BADGE:
          col = (x + y) % 2 === 0 ? BADGE_COL : TRIM;
          if (x === 7 || x === 11 || y === 17 || y === 21) col = TRIM;
          break;
        case LEG:
          col = x === 10 ? HAT_LIGHT : LEG_COL; // the binding between the legs
          if (y === 31) col = TRIM; // a cord binding them
          break;
        case SHOE:
          col = y === 34 ? SOLE : LEG_COL;
          break;
        case TALISMAN:
          col = x === 16 || y === 14 ? PAPER_DARK : PAPER;
          // red brush script down the paper
          if ((x === 14 && (y === 8 || y === 10 || y === 12)) || (x === 15 && (y === 9 || y === 11 || y === 13))) col = SCRIPT;
          break;
        default:
          col = OUTLINE;
      }
      put(x, y, col);
    }
  }
  // dark outline round the whole silhouette
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      if (at(x, y) !== 0) continue;
      if (at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1)) put(x, y, OUTLINE);
    }
  }
  ctx.putImageData(img, 0, 0);
  const t = Texture.from(c);
  t.source.scaleMode = 'nearest';
  return t;
}
