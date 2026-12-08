// 천잠빙화검 (Sectless): a six-petal flower of ice sword-qi spinning in flight.
import { fit, cycle, sparkle, clamp, TAU, WHITE } from "../../vendor/pixelfx/core/index.js";

export const meta = {
  name: "Ice flower",
  desc: "A six-petal flower of faceted ice spins in flight behind a cold sword-qi crescent, frost motes streaming off its back.",
  tags: ["ice", "flower", "projectile", "wuxia", "loop"],
  size: [80, 56],
  origin: [44, 28],
  duration: 0.36,
  loop: true,
  fps: 30,
  bg: "light",
  options: {
    palette: ["#06141c", "#0d2b3a", "#1d4d5c", "#2c7f96", "#5fc4d8", "#9fe6f2", "#e6fcff", "#ffffff"],
    radius: 13,
    seed: 3,
  },
};

const LX = -0.62, LY = -0.78; // toward the light, upper left

export function draw(p, t, o) {
  const C = fit(o.palette, 8), R = o.radius, ph = t / meta.duration;
  const spin = ph * (TAU / 3); // a third of a turn per loop: six-fold, so it wraps clean

  // frost motes streaming off behind (to the left: it flies right)
  cycle(t, meta.duration, 18, o.seed, (g) => g.range(0.2, 0.36), (age, L, r) => {
    const u = age / L, a = r.range(-1, 1), sp = r.range(60, 110);
    const x = -R * 0.5 - sp * age, y = a * R * 0.8 + a * 22 * age;
    const c = u < 0.3 ? C[6] : u < 0.65 ? C[4] : C[3];
    if (r.next() < 0.25 && u < 0.45) sparkle(p, x, y, 2, C[6], C[4], 0.2);
    else {
      p.dot(x, y, c, 1 - u * u);
      p.dot(x + 1, y, C[2], 0.8 * (1 - u)); // a dark tail pixel so it reads on paper
    }
  });

  // cold light round it, brighter ahead
  p.glow(0, 0, R * 2, C[4], 0.16);
  p.glow(6, 0, R, C[5], 0.18);

  // the sword-qi crescent on the leading edge: a white rim cooling inward, tapered at both horns
  const CR = R + 6;
  p.shade(0, -CR - 2, CR + 2, CR + 2, (x, y, out) => {
    const r = Math.hypot(x, y), a = Math.atan2(y, x);
    if (Math.abs(a) > 1.15) return;
    const w = 5 * Math.pow(Math.cos((a / 1.15) * (Math.PI / 2)), 0.7);
    const q = (CR - r) / w;
    if (q < 0 || q > 1 || w < 0.5) return;
    out.c = q < 0.2 ? WHITE : q < 0.45 ? C[6] : q < 0.7 ? C[5] : q < 0.88 ? C[4] : C[2];
    out.a = 1;
  });

  // six faceted petals: a kite from the heart to the tip, split along its spine into a lit and a dark face
  const hw = 0.6; // half-angle of the kite at its shoulder
  p.shade(-R - 2, -R - 2, R + 2, R + 2, (x, y, out) => {
    const r = Math.hypot(x, y);
    if (r > R + 1 || r < 0.5) return;
    const a = Math.atan2(y, x) - spin;
    const k = Math.round(a / (TAU / 6));
    const da = a - k * (TAU / 6); // angle off this petal's spine
    const sa = spin + k * (TAU / 6);
    // the kite: widest at 42% of the length; distances in pixels across the petal
    const u = r / R, half = u < 0.42 ? 0.25 + (u / 0.42) * (hw - 0.25) : hw * (1 - (u - 0.42) / 0.58);
    const across = Math.abs(Math.sin(da)) * r, width = Math.sin(half) * r;
    if (across > width + 0.5 || u > 1.02) return;
    if (across > width - 0.7 || u > 0.93) { out.c = C[1]; out.a = 1; return; } // 1 px ink rim
    // face normal: the spine direction turned toward this side
    const side = da < 0 ? -1 : 1, nx = Math.cos(sa + side * 1.25), ny = Math.sin(sa + side * 1.25);
    const lit = clamp(0.5 + 0.5 * (nx * LX + ny * LY));
    if (across < 0.6 && u > 0.18 && u < 0.86) { out.c = lit > 0.5 ? WHITE : C[6]; out.a = 1; return; } // spine ridge
    const step = lit > 0.72 ? 6 : lit > 0.45 ? 5 : lit > 0.25 ? 4 : 3;
    out.c = C[step - (u > 0.72 ? 1 : 0)];
    out.a = 1;
  });

  // the heart: a cold blue bead with a white core
  p.circle(0, 0, 3.2, C[2]);
  p.circle(0, 0, 2.3, C[4]);
  p.circle(-0.5, -0.5, 1.3, WHITE);
  p.glow(0, 0, 8, C[6], 0.35);
  const gk = Math.sin(ph * TAU);
  if (gk > 0.6) {
    const a = spin + (TAU / 6) * 4;
    sparkle(p, Math.cos(a) * R * 0.8, Math.sin(a) * R * 0.8, 1 + (gk - 0.6) * 10, C[7], C[5], 0.5);
  }
}
