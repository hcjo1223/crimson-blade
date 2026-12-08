// 어림파진창 ★3 (Sectless): a golden dragon of spear qi uncoiling out of the spear tip and flying ahead.
import { fit, cycle, clamp, smooth, rand, TAU, WHITE } from "../../vendor/pixelfx/core/index.js";

export const meta = {
  name: "Gold dragon",
  desc: "A golden dragon flies right out of a point, its scaled body uncoiling behind it as it goes: horned, maned head, jaws open, crimson dorsal flames, clawed legs, whiskers streaming.",
  tags: ["dragon", "gold", "qi", "projectile", "wuxia", "one-shot"],
  size: [168, 64],
  origin: [136, 30],
  duration: 1.15,
  loop: false,
  fps: 24,
  bg: "light",
  options: {
    palette: ["#1e1204", "#4a2c06", "#8a5a0c", "#c8901a", "#f0c03a", "#ffe27a", "#fff6c8"],
    flame: ["#4a0806", "#8a1410", "#c8301a", "#f0702a"],
    speed: 280, // px/s the head flies at; the body only reaches back as far as it has flown
    length: 120,
    period: 0.5, // one ripple of the body; from `period` to 2 × `period` the frames repeat exactly (bake 0..1 s)
    seed: 2,
  },
};

const FREQ = 0.16, AMP = 6.5;

export function draw(p, t, o) {
  const G = fit(o.palette, 7), F = fit(o.flame, 4), L = o.length, P = o.period;
  const ph = (t / P) * TAU;
  // past 2 × period (the part a game loops) the dragon bursts into gold motes so the effect ends empty
  const END = 2 * P, gone = clamp((t - END) / (meta.duration - END - 0.02));
  if (gone > 0) {
    for (let s = 0; s < L; s += 2) {
      if (rand(s, o.seed) < gone * 1.1) continue;
      const a = rand(s, 7) * TAU, d = gone * 14 * rand(s, 3);
      p.px(-s + Math.cos(a) * d, Math.sin((END / P) * TAU - s * FREQ) * AMP * smooth(0, 26, s) + Math.sin(a) * d, rand(s, 5) < 0.5 ? G[6] : G[4]);
    }
    return;
  }
  const out = Math.min(L, o.speed * t + 6); // how much body is out of the spear so far
  // spine: offset and slope at s px behind the head (the ripple dies down toward the neck)
  const amp = (s) => AMP * smooth(0, 26, s) * (1 - 0.3 * smooth(L * 0.7, L, s));
  const yAt = (s) => Math.sin(ph - s * FREQ) * amp(s);
  const rAt = (s) => (s < 10 ? 4 + s * 0.18 : 5.8 * (1 - smooth(L * 0.35, L, s) * 0.8)) + 0.2;

  // ---- the body, tail first: a shaded tube with belly plates, scales and an ink-gold rim
  const x0 = -out - 2, x1 = -6;
  p.shade(x0, -AMP - 9, x1, AMP + 9, (x, y, o2) => {
    const s = -x;
    if (s > out) return;
    const yc = yAt(s), dy = yAt(s + 0.5) - yAt(s - 0.5), cs = 1 / Math.sqrt(1 + dy * dy);
    const d = (y - yc) * cs, r = rAt(s);
    if (Math.abs(d) > r + 1) return;
    if (Math.abs(d) > r) return G[0];
    const v = d / r; // -1 top .. 1 belly
    if (v > 0.35) {
      // pale belly plates, a seam every 3 px
      return (s + 0.5) % 3 < 1 ? G[3] : v > 0.8 ? G[4] : G[5];
    }
    // scales: rows of little crescents on the back, lit from above
    // scales: overlapping scallops in staggered rows, each lit along its rounded front edge
    const SL = 5, row = Math.floor(s / SL), q = (s - row * SL) / SL;
    const bv = (v + 1) / 0.62 + (row % 2) * 0.5, bf = bv - Math.floor(bv);
    const lip = 0.42 + 0.5 * (2 * bf - 1) ** 2;
    if (q < lip && q > lip - 0.2) return v < -0.55 ? G[3] : G[2];
    return v < -0.55 ? G[5] : v < -0.05 ? G[4] : G[3];
  });

  // ---- crimson dorsal flames along the back, flickering
  for (let s = 12; s < out - 2; s += 5) {
    const yc = yAt(s), r = rAt(s), h = (2.5 + 2.2 * Math.abs(Math.sin(s * 0.9 + ph * 2))) * (1 - smooth(L * 0.5, L, s) * 0.6);
    const lean = 2.5;
    p.tri(-s - 1.5, yc - r + 0.5, -s + 1.5, yc - r + 0.5, -s - lean, yc - r - h, F[s % 10 < 5 ? 2 : 1]);
    p.px(-s - lean, yc - r - h, F[3]);
  }

  // ---- legs: a pair reaching forward-down, clawed
  for (const s of [30, 78]) {
    if (s > out - 4) continue;
    const yc = yAt(s), r = rAt(s), sw = Math.sin(ph * 2 + s) * 1.5;
    for (const side of [1, -1]) {
      const kx = -s + 3, ky = yc + (side > 0 ? r - 1 : -r + 1);
      const fx = kx + 6 + sw, fy = ky + side * 5;
      p.line(kx, ky, fx, fy, side > 0 ? G[1] : G[2]);
      p.line(kx + 1, ky, fx + 1, fy, side > 0 ? G[3] : G[4]);
      for (let c = -1; c <= 1; c++) p.line(fx + 1, fy, fx + 3, fy + side * (1 + c), G[0]);
    }
  }

  // ---- the tail tuft, once the tail is out
  if (out >= L - 1) {
    const yc = yAt(L);
    for (let k = 0; k < 5; k++) {
      const a = Math.PI + (k - 2) * 0.35 + Math.sin(ph * 2 + k) * 0.2, len = 6 + (k % 2) * 3;
      p.line(-L, yc, -L + Math.cos(a) * len, yc + Math.sin(a) * len, F[k % 2 ? 2 : 1]);
    }
  } else {
    // where it is still uncoiling out of the spear tip: a swirl of gold sparks
    cycle(t, 0.25, 6, o.seed, 0.18, (age, Lf, r) => {
      const a = r.range(0, TAU), d = 2 + age * r.range(20, 40);
      p.px(-out + Math.cos(a) * d, yAt(out) + Math.sin(a) * d * 0.7, age / Lf < 0.5 ? G[6] : G[4]);
    });
  }

  // ---- the head
  const hy = yAt(0);
  // mane: crimson flames streaming back from behind the skull
  for (let m = 0; m < 6; m++) {
    const a = Math.PI + (m - 2.5) * 0.36 - 0.15, len = 12 + 4 * Math.sin(ph * 3 + m * 1.7);
    const bx = -3, by = hy - 1.5;
    p.tri(bx, by - 2.5, bx, by + 2.5, bx + Math.cos(a) * len, by + Math.sin(a) * len, F[m % 2 ? 1 : 2]);
    p.px(bx + Math.cos(a) * len, by + Math.sin(a) * len, F[3]);
  }
  // whiskers: long pale feelers from the snout, flowing back and out above and below the body
  for (const side of [-1, 1]) {
    let px = 13, py = hy + side * 1.5;
    for (let k = 1; k <= 13; k++) {
      const x = 13 - k * 2.4, y = hy + side * (2.5 + k * 0.95) + Math.sin(ph * 2 - k * 0.55 + side) * (k * 0.3);
      p.line(px, py, x, y, k < 7 ? G[6] : G[5]);
      px = x; py = y;
    }
  }
  // antler horns swept back over the mane
  for (const [dy, c] of [[-1, G[3]], [1, G[5]]]) {
    const ax = 0, ay = hy - 4 + dy, tx = -12, ty = hy - 11 + dy * 2;
    p.line(ax, ay, tx, ty, G[0]);
    p.line(ax, ay - 1, tx, ty - 1, c);
    p.line((ax + tx) / 2, (ay + ty) / 2 - 1, (ax + tx) / 2 - 3, (ay + ty) / 2 - 5, c);
  }
  // skull and snout: one shaded shape, upper jaw over a lower jaw opened a little
  const jaw = 1.5 + 1.2 * Math.sin(ph * 2);
  p.shade(-9, hy - 8, 18, hy + 9, (x, y) => {
    const dy = y - hy;
    const skull = (x / 7.5) ** 2 + ((dy + 0.5) / 6) ** 2 <= 1;
    const upper = x >= 0 && x <= 16 && dy >= -4 + x * 0.16 && dy <= 0.2 - x * 0.02;
    const lower = x >= 1 && x <= 13 && dy >= 1 + jaw * (x / 13) && dy <= 3 + jaw * (x / 13) - x * 0.06;
    if (!skull && !upper && !lower) return;
    const skullE = (x / 8.5) ** 2 + ((dy + 0.5) / 7) ** 2 > 1;
    if (skull && skullE) return G[0];
    if (upper) {
      if (dy < -3.2 + x * 0.16 || x > 15) return G[0];
      if (dy > -0.6 - x * 0.02) return x > 4 && x % 2 < 1 ? G[6] : G[2]; // the lip, teeth glinting
      return dy < -2 + x * 0.16 ? G[5] : G[4];
    }
    if (lower && !skull) return dy > 2.2 + jaw * (x / 13) - x * 0.06 ? G[1] : G[3];
    return dy < -2 ? G[5] : dy > 2 ? G[3] : G[4];
  });
  // the eye: a red eye under a gold brow, the nostril on the snout
  p.rect(2, hy - 3, 2, 2, F[2]);
  p.px(3, hy - 3, WHITE);
  p.line(1, hy - 4, 5, hy - 4, G[1]);
  p.px(14, hy - 3, G[0]);
  // qi roaring ahead of the jaws
  cycle(t, 0.3, 5, o.seed + 9, 0.15, (age, Lf, r) => {
    const u = age / Lf;
    p.px(18 + age * r.range(40, 90), hy + 1 + r.range(-2.5, 2.5), u < 0.5 ? G[6] : G[5]);
  });
}
