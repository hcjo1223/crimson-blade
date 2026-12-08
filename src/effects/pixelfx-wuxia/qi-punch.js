// 백보신권·뇌전 시전 (Sectless): the punch's qi — air rings bursting forward off the fist, wind lines, a flash.
import { Rng, fit, clamp, smooth, ease, sparkle, TAU, WHITE } from "../../vendor/pixelfx/core/index.js";

export const meta = {
  name: "Qi punch",
  desc: "A punch thrown to the right: a star of light at the knuckles, two crescents of compressed air bursting forward and widening, wind lines streaking ahead, crackles of current.",
  tags: ["punch", "shockwave", "qi", "wuxia", "directional", "one-shot"],
  size: [112, 64],
  origin: [12, 32],
  duration: 0.42,
  loop: false,
  fps: 30,
  bg: "light",
  options: {
    palette: ["#071026", "#0f2656", "#1b4a9a", "#2f78d8", "#6cb6ff", "#cfeaff"],
    reach: 66,
    seed: 3,
  },
};

const RINGS = [
  { at: 0.0, life: 0.3, reach: 1, ry0: 7, ry1: 22, w: 3 },
  { at: 0.06, life: 0.28, reach: 0.62, ry0: 5, ry1: 15, w: 2 },
];

export function create(o) {
  const C = fit(o.palette, 6), RE = o.reach, rng = new Rng(o.seed);
  const lines = [];
  for (let i = 0; i < 9; i++) lines.push({ y: rng.range(-1, 1), at: rng.range(0, 0.08), len: rng.range(10, 26), sp: rng.range(170, 260) });
  const arcs = [];
  for (let i = 0; i < 4; i++) arcs.push({ a: rng.range(-1.2, 1.2), at: rng.range(0.04, 0.16), ring: i % 2 });
  let t = 0;
  return {
    update(dt) {
      t += dt;
    },
    draw(p) {
      // wind lines streaking forward from the fist, thinning at their tails
      for (const l of lines) {
        const age = t - l.at;
        if (age < 0 || age > 0.24) continue;
        const k = age / 0.24, head = 6 + age * l.sp, tail = Math.max(4, head - l.len * (1 - k)), y = l.y * (8 + head * 0.16);
        if (head - tail < 1) continue;
        p.line(tail, y, head, y, (u) => (u > 0.75 ? C[5] : u > 0.35 ? C[4] : C[3]));
      }
      // rings of compressed air seen edge-on: thin ellipses moving forward and widening, front rim lit
      for (let n = 0; n < RINGS.length; n++) {
        const R = RINGS[n], age = t - R.at;
        if (age < 0 || age > R.life) continue;
        const k = age / R.life, e = ease.outCubic(k), cx = 6 + e * RE * R.reach, ry = R.ry0 + (R.ry1 - R.ry0) * e, rx = ry * 0.36;
        const w = Math.max(1, R.w * (1 - k * 0.6)), cut = k > 0.55 ? smooth(0.55, 1, k) : 0;
        // the air it shoves: a faint pale lens filling the ring, thinning as it goes
        p.each(cx - rx, -ry, cx + rx, ry, (x, y, sx, sy) => {
          const dx = (x - cx) / rx, dy = y / ry;
          if (dx * dx + dy * dy < 1 && dx > -0.3) p.blendPx(sx, sy, C[5], 0.32 * (1 - k));
        });
        p.shade(cx - rx - w - 1, -ry - w - 1, cx + rx + w + 1, ry + w + 1, (x, y, out) => {
          const dx = (x - cx) / rx, dy = y / ry, d = Math.sqrt(dx * dx + dy * dy);
          const px = Math.abs(d - 1) * Math.min(rx, ry);
          if (px > w * 0.5 + 0.3) return;
          const ang = Math.atan2(dy, dx), c = Math.cos(ang);
          // only the leading half shows (air pushed ahead of the fist); it breaks up from its back as it spends itself
          if (c < -0.3 + cut * 1.1) return;
          out.c = px > w * 0.5 - 0.5 ? C[1] : c > 0.35 ? (k < 0.4 ? C[5] : C[4]) : C[3];
        });
      }
      // little crackles of current jumping on the rims
      for (const a of arcs) {
        const R = RINGS[a.ring], age = t - R.at - a.at;
        if (age < 0 || age > 0.07) continue;
        const e = ease.outCubic((t - R.at) / R.life), cx = 6 + e * RE * R.reach, ry = R.ry0 + (R.ry1 - R.ry0) * e, rx = ry * 0.36;
        let x = cx + Math.cos(a.a) * rx, y = Math.sin(a.a) * ry;
        for (let s = 0; s < 3; s++) {
          const nx = x + 3 + rng.range(0, 3), ny = y + rng.range(-3, 3);
          p.line(x, y, nx, ny, s === 0 ? WHITE : C[5]);
          x = nx; y = ny;
        }
      }
      // the flash at the knuckles: a hard star, then a fading core
      const f = 1 - clamp(t / 0.14);
      if (f > 0) {
        sparkle(p, 2, 0, 3 + 7 * f, WHITE, C[4], 0.2);
        p.disc(2, 0, 2 + 3 * f, C[5], 1);
        p.disc(2, 0, 1 + 2 * f, WHITE, 1);
      }
    },
  };
}
