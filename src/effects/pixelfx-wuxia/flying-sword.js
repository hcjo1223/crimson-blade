// 어검술·묵룡 (Sectless): a jian flying point-first on its own qi, its crimson tassel streaming behind.
import { fit, cycle, sparkle, clamp, TAU, WHITE } from "../../vendor/pixelfx/core/index.js";

export const meta = {
  name: "Flying sword",
  desc: "A straight jian flies point-first on a trail of ink qi, a glint running down its blade, its crimson tassel streaming and fluttering behind the pommel.",
  tags: ["sword", "flying", "projectile", "ink", "wuxia", "loop"],
  size: [100, 28],
  origin: [62, 14],
  duration: 0.4,
  loop: true,
  fps: 30,
  bg: "light",
  options: {
    palette: ["#0b0d12", "#1d2330", "#3c4658", "#7d8aa0", "#c4cfde", "#eef3fa"],
    hilt: ["#2a1606", "#6a4512", "#b8862a", "#f0cf6a"],
    tassel: ["#3a0606", "#7a0f0c", "#b81d13", "#e8503a"],
    ink: "#120e10",
    seed: 6,
  },
};

const TIP = 30, GUARD = -4, POMMEL = -12;

export function draw(p, t, o) {
  const C = fit(o.palette, 6), H = fit(o.hilt, 4), T = fit(o.tassel, 4), ph = t / meta.duration;
  // ink qi streaming off behind: three wavering wisps, thinning and fading toward their tails
  for (let w = 0; w < 3; w++) {
    const off = (w - 1) * 3, amp = 1.2 + w * 0.4;
    for (let x = POMMEL - 2; x > POMMEL - 40; x -= 0.5) {
      const u = (POMMEL - 2 - x) / 38;
      const y = off * (0.4 + u) + Math.sin(x * 0.35 + ph * TAU * 2 + w * 2) * amp * u;
      p.blend(x, y, o.ink, (w === 1 ? 0.9 : 0.6) * (1 - u) * (1 - u));
    }
  }
  cycle(t, meta.duration, 6, o.seed, 0.3, (age, L, r) => {
    const u = age / L, x = POMMEL - 4 - age * r.range(60, 110), y = r.range(-5, 5) * (0.5 + u);
    p.dot(x, y, u < 0.5 ? C[1] : C[2], 1 - u);
  });
  // the tassel: a cord from the pommel, whipping in the wind, ending in a tuft
  let px = POMMEL, py = 0;
  for (let k = 1; k <= 12; k++) {
    const x = POMMEL - k * 1.2, y = Math.sin(ph * TAU * 2 - k * 0.55) * (k * 0.28) + k * 0.15;
    p.line(px, py, x, y, k < 4 ? T[1] : T[2]);
    px = x; py = y;
  }
  for (let k = 0; k < 4; k++) {
    const a = Math.PI + (k - 1.5) * 0.28 + Math.sin(ph * TAU * 2 + k) * 0.15;
    p.line(px, py, px + Math.cos(a) * 5, py + Math.sin(a) * 5, k % 2 ? T[3] : T[2]);
  }
  p.px(px, py, T[0]);
  // grip and pommel, wrapped in dark cord
  p.rect(POMMEL, -1.5, GUARD - POMMEL, 3, H[0]);
  for (let x = POMMEL + 1; x < GUARD; x += 2) p.px(x, -1, H[1]);
  p.rect(POMMEL - 1.5, -2, 2, 4, H[1]);
  p.px(POMMEL - 1, -1.5, H[3]);
  // the guard: a short bronze cross-bar, lit on top
  p.rect(GUARD - 1, -3.5, 2.5, 7, H[0]);
  p.rect(GUARD - 0.5, -3, 1.5, 6, H[2]);
  p.px(GUARD - 0.5, -3, H[3]);
  // the blade: an ink rim, a bright upper bevel, a darker lower bevel, a white ridge down the middle
  p.shade(GUARD, -3, TIP + 1, 3, (x, y, out) => {
    const u = (x - GUARD) / (TIP - GUARD), half = u < 0.8 ? 1.8 : 1.8 * (1 - (u - 0.8) / 0.2);
    const d = y;
    if (Math.abs(d) > half + 0.6) return;
    if (Math.abs(d) > half - 0.4) { out.c = C[0]; out.a = 1; return; }
    out.c = Math.abs(d) < 0.5 ? C[5] : d < 0 ? C[4] : C[2];
    out.a = 1;
  });
  // a glint running down the edge once a loop
  const g = (ph * 1.6) % 1.6;
  if (g < 1) sparkle(p, GUARD + 2 + g * (TIP - GUARD - 6), -1, 1 + Math.sin(g * Math.PI) * 2, WHITE, C[4], 0.1);
  
}
