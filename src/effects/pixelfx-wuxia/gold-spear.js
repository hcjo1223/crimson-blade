// 어림파진창 (Sectless): a bolt of golden spear-qi — a leaf-bladed spear head riding a streak of gold.
import { fit, cycle, sparkle, clamp, TAU, WHITE } from "../../vendor/pixelfx/core/index.js";

export const meta = {
  name: "Gold spear",
  desc: "A leaf-bladed spear head of gold light rides a tapering streak of golden qi, a crimson tassel at its socket, motes shed behind and a glint at the point.",
  tags: ["spear", "qi", "projectile", "gold", "wuxia", "loop"],
  size: [76, 26],
  origin: [52, 13],
  duration: 0.3,
  loop: true,
  fps: 30,
  bg: "light",
  options: {
    palette: ["#2a1604", "#5c3608", "#9a6b16", "#d4a020", "#ffd84a", "#fff2a6", "#fffbe6"],
    tassel: ["#5a0a08", "#a81b12", "#e04a2a"],
    seed: 8,
  },
};

const HEAD = 20, SOCKET = -2, TAIL = -46;

export function draw(p, t, o) {
  const C = fit(o.palette, 7), T = fit(o.tassel, 3), ph = t / meta.duration;
  // the streak of qi: three nested tapering bands (deep gold outside, white-gold core), rippling
  p.shade(TAIL, -6, SOCKET + 1, 6, (x, y, out) => {
    const u = (x - TAIL) / (SOCKET - TAIL); // 0 at the tail end, 1 at the socket
    const rip = Math.sin(x * 0.5 - ph * TAU * 2) * 0.35 * (1 - u);
    const w = 0.4 + 4.2 * Math.pow(u, 1.4), d = Math.abs(y - rip);
    if (d > w) return;
    const q = d / w;
    // the outer band breaks up toward the tail
    if (q > 0.6 && u < 0.5 && ((x * 7 + Math.floor(ph * 12) * 3) % 5) < 2) return;
    out.c = q < 0.25 ? C[6] : q < 0.55 ? C[4] : q < 0.8 ? C[3] : C[2];
    out.a = 1;
  });
  p.glowLine(TAIL * 0.6, 0, SOCKET, 0, 6, C[4], 0.18);
  // motes shed off the streak
  cycle(t, meta.duration, 8, o.seed, (g) => g.range(0.15, 0.3), (age, L, r) => {
    const u = age / L, x = r.range(-30, -6) - age * 40, y = r.range(-1, 1) * (3 + age * 30);
    p.dot(x, y, u < 0.4 ? C[5] : C[3], 1 - u);
  });
  // the crimson tassel at the socket, streaming back
  for (let k = 0; k < 3; k++) {
    let px = SOCKET - 1, py = (k - 1) * 1.2;
    for (let j = 1; j <= 7; j++) {
      const x = SOCKET - 1 - j * 1.3, y = (k - 1) * (1.2 + j * 0.35) + Math.sin(ph * TAU * 3 - j * 0.8 + k) * 0.6 * (j / 7);
      p.line(px, py, x, y, j < 3 ? T[1] : k === 1 ? T[2] : T[1]);
      px = x; py = y;
    }
  }
  // the socket: a dark collar
  p.rect(SOCKET - 2, -2, 3, 4, C[0]);
  p.rect(SOCKET - 1.5, -1.5, 2, 3, C[2]);
  // the leaf blade: dark rim, bright upper face, deeper lower face, a white ridge to the point
  p.shade(SOCKET, -5, HEAD + 1, 5, (x, y, out) => {
    const u = (x - SOCKET) / (HEAD - SOCKET);
    const half = u < 0.3 ? 1.4 + (u / 0.3) * 1.8 : 3.2 * Math.pow(1 - (u - 0.3) / 0.7, 0.85);
    const d = Math.abs(y);
    if (d > half + 0.6) return;
    if (d > half - 0.5) { out.c = C[0]; out.a = 1; return; }
    out.c = d < 0.5 && u < 0.92 ? C[6] : y < 0 ? C[5] : C[3];
    out.a = 1;
  });
  // a glint at the point, flaring and fading through the loop
  const g = 0.5 + 0.5 * Math.cos(ph * TAU);
  sparkle(p, HEAD - 1, 0, 1 + g * 3, WHITE, C[5], 0.12);
  p.glow(HEAD - 6, 0, 8, C[4], 0.1 + 0.06 * g);
}
