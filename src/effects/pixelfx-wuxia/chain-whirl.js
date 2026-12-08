// 금의포박쇄 (Sectless): steel chains whirled round the body like blender blades, spiked weights at their ends.
import { fit, cycle, fly, flyV, sparkle, clamp, TAU, WHITE, GRAVITY } from "../../vendor/pixelfx/core/index.js";

export const meta = {
  name: "Chain whirl",
  desc: "Steel chains whirl flat round the body from the hand, a spiked iron weight on each, smearing round the floor and striking sparks where they scrape in front.",
  tags: ["chain", "whirl", "spin", "melee", "aura", "wuxia", "loop"],
  size: [150, 96],
  origin: [75, 60],
  duration: 0.48,
  loop: true,
  fps: 40,
  bg: "light",
  options: {
    palette: ["#0b1016", "#1f2a35", "#3d4d5c", "#6f8496", "#a9bccb", "#d6e2ec", "#ffffff"],
    sparks: ["#fff2a8", "#ffd23a", "#ffa53a", "#ff7a1a"],
    strands: 2,
    radius: 54,
    hot: 0, // 1: red-hot iron that glows and smoulders
    seed: 4,
  },
};

const SQ = 0.5, LIFT = 11, HAND = 6, SWEEP = 0.85;

// a point on the chain: u 0 at the hand, 1 at the weight; th is the weight's angle
function onChain(th, u, R) {
  const ph = th - SWEEP * u * u; // curls back behind the weight
  const r = HAND + (R - HAND) * u;
  return [Math.cos(ph) * r, Math.sin(ph) * r * SQ - LIFT * (1 - u), ph];
}

function strand(p, C, th, R, front, hot, k) {
  // the swish of the weight's path: a tapering smear on the swept ellipse behind the weight
  const tip = th - SWEEP;
  for (let j = 0; j < 64; j++) {
    const a = tip - j * 0.022, s = Math.sin(a);
    if ((s >= -0.05) !== front) continue;
    const u = j / 64, w = 4.6 * (1 - u * 0.8);
    const x = Math.cos(a) * R, y = Math.sin(a) * R * SQ;
    for (let d = -w; d <= w; d += 0.7) {
      const q = Math.abs(d) / Math.max(w, 0.1);
      p.blend(x + Math.cos(a) * d * 0.7, y + Math.sin(a) * d * 0.5, q < 0.3 && u < 0.3 ? C[5] : q < 0.55 ? C[4] : C[3], 0.8 * (1 - u) * (1 - q * 0.5));
    }
  }
  // the chain: alternate bar and ring links, dark-rimmed, lit on top
  const n = 30;
  for (let i = 0; i < n; i++) {
    const [x0, y0, a0] = onChain(th, i / n, R), [x1, y1] = onChain(th, (i + 1) / n, R);
    if ((Math.sin(a0) >= -0.05) !== front) continue;
    const ring = i % 2 === 1;
    if (hot) p.glowLine(x0, y0, x1, y1, 5, C[4], 0.1 * k);
    if (ring) {
      const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
      p.circle(mx, my, 2.6, C[1]);
      p.circle(mx, my, 1.6, C[3]);
      p.px(mx, my, C[1]);
      p.px(mx - 1, my - 1, C[5]);
    } else {
      p.beam(x0, y0, x1, y1, 3.4, C[1]);
      p.beam(x0, y0 - 0.3, x1, y1 - 0.3, 1.6, C[3]);
      p.line(x0, y0 - 1, x1, y1 - 1, C[5]);
    }
  }
  // the spiked iron weight
  const [wx, wy, wa] = onChain(th, 1, R);
  if ((Math.sin(wa) >= -0.05) !== front) return;
  const spin = th * 1.7;
  for (let s = 0; s < 4; s++) {
    const a = spin + (s * TAU) / 4;
    p.line(wx + Math.cos(a) * 3, wy + Math.sin(a) * 3, wx + Math.cos(a) * 7, wy + Math.sin(a) * 7, C[1]);
    p.px(wx + Math.cos(a) * 7, wy + Math.sin(a) * 7, C[4]);
  }
  p.circle(wx, wy, 4.6, C[0]);
  p.circle(wx, wy, 3.7, C[2]);
  p.circle(wx - 0.7, wy - 0.8, 2.6, C[3]);
  p.circle(wx - 1.2, wy - 1.4, 1.3, C[5]);
  p.px(wx - 1.5, wy - 1.8, WHITE);
  if (hot) p.glow(wx, wy, 14, C[4], 0.35 * k);
}

function frame(p, t, o, front) {
  const C = fit(o.palette, 7), S = fit(o.sparks, 4), R = o.radius, n = Math.max(1, Math.round(o.strands)), hot = o.hot > 0;
  const rot = (t / meta.duration) * TAU, pulse = hot ? 0.75 + 0.25 * Math.sin(rot * 3) : 1;
  if (!front) {
    // the swept disc on the floor: a faint ring where the weights fly
    for (let j = 0, m = Math.ceil(R * TAU); j < m; j++) {
      const a = (j / m) * TAU;
      p.blend(Math.cos(a) * R, Math.sin(a) * R * SQ, C[2], 0.32);
      p.blend(Math.cos(a) * (R - 1.5), Math.sin(a) * (R - 1.5) * SQ, C[3], 0.16);
    }
    if (hot) p.glow(0, 0, R, C[4], 0.12 * pulse);
  }
  for (let s = 0; s < n; s++) strand(p, C, rot + (s * TAU) / n, R, front, hot, pulse);
  if (!front) return;
  // sparks struck off where a weight scrapes the floor in front
  for (let s = 0; s < n; s++) {
    cycle(t, meta.duration, 9, o.seed + s * 17, (g) => g.range(0.14, 0.3), (age, L, r) => {
      const born = t - age, th = (born / meta.duration) * TAU + (s * TAU) / n - SWEEP;
      if (Math.sin(th) < 0.3) return;
      const x0 = Math.cos(th) * R, y0 = Math.sin(th) * R * SQ;
      const ta = th + Math.PI / 2 + r.range(-0.5, 0.5), sp = r.range(70, 150);
      const vx = Math.cos(ta) * sp, vy = Math.sin(ta) * sp * 0.6 - r.range(40, 90);
      const [x, y] = fly(x0, y0, vx, vy, age, GRAVITY * 0.45), [ux, uy] = flyV(vx, vy, age, GRAVITY * 0.45);
      const u = age / L, l = Math.hypot(ux, uy) || 1, len = 1 + 3 * (1 - u);
      const c = S[Math.min(S.length - 1, Math.floor(u * S.length))];
      p.line(x, y, x - (ux / l) * len, y - (uy / l) * len, c, 1 - u * 0.5);
      p.glow(x, y, 4, S[1], 0.2 * (1 - u));
    });
  }
  // red-hot iron smoulders: embers rising off the chains
  if (hot) cycle(t, meta.duration, 7, o.seed + 99, 0.48, (age, L, r) => {
    const a = r.range(0, TAU), rr = r.range(HAND + 4, R);
    const x = Math.cos(a) * rr, y = Math.sin(a) * rr * SQ - age * 24, u = age / L;
    p.blend(x, y, u < 0.5 ? C[5] : C[4], 1 - u);
  });
}

export function drawBack(p, t, o) { frame(p, t, o, false); }
export function draw(p, t, o) { frame(p, t, o, true); }
