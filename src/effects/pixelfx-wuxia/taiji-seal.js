// 태극혜검진 (Sectless): a taiji seal turning slowly on the floor, ringed by the eight trigrams.
import { fit, clamp, TAU } from "../../vendor/pixelfx/core/index.js";

export const meta = {
  name: "Taiji seal",
  desc: "An ink-and-paper taiji lies on the floor in perspective, turning slowly inside a double rim and a ring of the eight trigrams, a faint jade light at its heart.",
  tags: ["taiji", "seal", "floor", "aura", "wuxia", "loop"],
  size: [124, 76],
  origin: [62, 38],
  duration: 4.5,
  loop: true,
  fps: 16,
  bg: "light",
  options: {
    palette: ["#0a0f0c", "#16241d", "#2e5a44", "#5f8f78", "#c9ddd0", "#f4f7f1"],
    radius: 34,
    seed: 1,
  },
};

const SY = 0.6;
// the eight trigrams in the Earlier Heaven order, bottom line first (1 = solid, 0 = broken)
const TRIGRAMS = [[1, 1, 1], [1, 1, 0], [1, 0, 1], [1, 0, 0], [0, 1, 1], [0, 1, 0], [0, 0, 1], [0, 0, 0]];

export function drawBack(p, t, o) {
  const C = fit(o.palette, 6), R = o.radius, rot = -(t / meta.duration) * TAU;
  const cr = Math.cos(rot), sr = Math.sin(rot);
  const T0 = R * 1.22, T1 = R * 1.62; // the trigram band
  p.glow(0, 0, R * 1.3, C[3], 0.12);
  p.shade(-T1 - 3, -T1 * SY - 3, T1 + 3, T1 * SY + 3, (x, y, out) => {
    const fy = y / SY, d = Math.hypot(x, fy);
    if (d > T1 + 1.5) return;
    // into the seal's own turning frame
    const lx = x * cr + fy * sr, ly = -x * sr + fy * cr;
    if (d <= R) {
      if (d > R - 1.6) { out.c = C[0]; out.a = 0.95; return; } // the ink rim
      let dark = ly > 0;
      const d1 = Math.hypot(lx + R / 2, ly), d2 = Math.hypot(lx - R / 2, ly);
      if (d1 < R / 2) dark = true;
      if (d2 < R / 2) dark = false;
      if (d1 < R * 0.13) dark = false; // the eyes
      if (d2 < R * 0.13) dark = true;
      if (dark) {
        // ink, a touch lighter toward the upper left of each half so it isn't flat
        out.c = d > R - 4 && x + fy < 0 ? C[2] : C[1];
        out.a = 1;
      } else {
        out.c = d > R - 4 && x + fy > 0 ? C[4] : C[5];
        out.a = 1;
      }
      // a hairline where the halves meet along the S
      if (Math.abs(d1 - R / 2) < 0.7 && ly <= 0 || Math.abs(d2 - R / 2) < 0.7 && ly >= 0) { out.c = C[2]; out.a = 1; }
      return;
    }
    // the outer hairline ring
    if (Math.abs(d - R * 1.1) < 0.6) { out.c = C[3]; out.a = 1; return; }
    if (Math.abs(d - (T1 + 0.8)) < 0.6) { out.c = C[3]; out.a = 1; return; }
    // the trigrams: three bars across each eighth, broken bars with a gap in the middle
    if (d < T0 || d > T1) return;
    const a = Math.atan2(ly, lx), sec = Math.round(a / (TAU / 8)), off = a - sec * (TAU / 8);
    const half = 0.26, across = off * d;
    if (Math.abs(off) > half) return;
    const band = (d - T0) / (T1 - T0) * 3, line = Math.floor(band), f = band - line;
    if (line < 0 || line > 2 || f > 0.6 || f < 0.05) return;
    const g = TRIGRAMS[(sec + 8) % 8][line];
    if (!g && Math.abs(across) < 1.6) return;
    out.c = C[2];
    out.a = 1;
  });
}

export function draw() {}
