// 태극혜검진 (Sectless): a black and a white crescent of sword-qi chasing each other round the body.
import { fit, cycle, clamp, TAU } from "../../vendor/pixelfx/core/index.js";

export const meta = {
  name: "Taiji blades",
  desc: "A black and a white crescent of sword-qi chase each other round the body at chest height, shedding flecks of ink and light; the dust variant whirls a wall of torn-up dust.",
  tags: ["taiji", "whirl", "crescent", "aura", "wind", "wuxia", "loop"],
  size: [150, 110],
  origin: [75, 72],
  duration: 0.84,
  loop: true,
  fps: 30,
  bg: "light",
  options: {
    palette: ["#0a0f0c", "#16241d", "#2e5a44", "#5f8f78", "#c9ddd0", "#f4f7f1"],
    dustColors: ["#4a3f32", "#6e6250", "#8a7b66", "#b8a68a"],
    radius: 55,
    sweep: 1.9,
    width: 12,
    dust: 0,
    seed: 2,
  },
};

const SY = 0.6, CY = -15;

function inFront(a) { return Math.sin(a) >= 0; }

function crescents(p, C, t, o, front) {
  const R = o.radius, SW = o.sweep, W = o.width, rot = (t / meta.duration) * TAU;
  const B = R + W + 2;
  p.shade(-B, CY - B * SY, B, CY + B * SY, (x, y, out) => {
    const fy = (y - CY) / SY, r = Math.hypot(x, fy), a = Math.atan2(fy, x);
    if (inFront(a) !== front || Math.abs(r - R) > W) return;
    for (let c = 0; c < 2; c++) {
      let u = (rot + c * Math.PI - a) % TAU;
      if (u < 0) u += TAU;
      if (u > SW) continue;
      const v = u / SW, w = W * Math.pow(1 - v, 1.3) + 0.8, q = (r - R) / (w * 0.5);
      if (Math.abs(q) > 1) continue;
      const rim = (1 - Math.abs(q)) * w * 0.5 < 0.9 || v > 0.92;
      if (c === 0) out.c = rim ? C[2] : v < 0.2 && q < -0.2 ? C[2] : C[0]; // ink crescent, a sheen on its inner head
      else out.c = rim ? C[1] : v < 0.35 ? C[5] : C[4]; // paper crescent with an ink rim
      out.a = v > 0.75 ? clamp(1 - (v - 0.75) / 0.25) * 0.9 + 0.1 : 1;
      return;
    }
  });
  // a faint wind trace inside the orbit, linking the two into one motion
  for (let c = 0; c < 2; c++) {
    for (let k = 0; k < 40; k++) {
      const v = k / 40, a = rot + c * Math.PI - 0.3 - v * 1.6, rr = R * (0.62 + 0.3 * v);
      if (inFront(a) !== front) continue;
      p.blend(Math.cos(a) * rr, CY + Math.sin(a) * rr * SY, c ? C[4] : C[2], 0.5 * (1 - v));
    }
  }
  // flecks thrown off each head: ink drops off the black, glints off the white
  for (let c = 0; c < 2; c++) {
    cycle(t, meta.duration, 8, o.seed + c * 31, (g) => g.range(0.18, 0.34), (age, L, r) => {
      const born = t - age, h = ((born / meta.duration) * TAU) + c * Math.PI + r.range(-0.15, 0.05);
      const sp = r.range(40, 80), x0 = Math.cos(h) * R, y0 = Math.sin(h) * R;
      const vx = -Math.sin(h) * sp + Math.cos(h) * 25, vy = Math.cos(h) * sp + Math.sin(h) * 25;
      const x = x0 + vx * age, fy = y0 + vy * age, a = Math.atan2(fy, x);
      if (inFront(a) !== front) return;
      const u = age / L;
      p.dot(x, CY + fy * SY, c ? (u < 0.5 ? C[5] : C[4]) : C[0], 1 - u * u);
      if (c) p.dot(x - 1, CY + fy * SY, C[2], 0.7 * (1 - u));
    });
  }
}

function dust(p, C, D, t, o, front) {
  const R = o.radius, rot = (t / meta.duration) * TAU;
  // the dashed wall of qi on the hit radius
  for (let d = 0; d < 18; d++) {
    for (let k = 0; k < 7; k++) {
      const a = rot * 0.6 + (d / 18) * TAU + k * 0.022;
      if (inFront(a) !== front) continue;
      p.px(Math.cos(a) * R * 1.08, Math.sin(a) * R * 1.08 * SY + 2, C[2]);
    }
  }
  // dust torn off the floor and whirled round the wall, rising as it goes
  cycle(t, meta.duration, 14, o.seed + 77, (g) => g.range(0.5, 0.84), (age, L, r) => {
    const u = age / L, a = r.range(0, TAU) + rot * 0.9 + age * 4, rr = R * r.range(0.85, 1.15);
    if (inFront(a) !== front) return;
    const x = Math.cos(a) * rr, y = Math.sin(a) * rr * SY - age * r.range(14, 26);
    const s = r.range(3, 5.5) * (0.6 + u * 0.7), k = (1 - u) * Math.min(1, age * 8);
    p.disc(x, y, s, D[Math.floor(r.next() * 3)], 0.62 * k);
    p.disc(x - s * 0.3, y - s * 0.35, s * 0.55, D[3], 0.4 * k); // lit on top
  });
}

function frame(p, t, o, front) {
  const C = fit(o.palette, 6);
  if (o.dust > 0) dust(p, C, fit(o.dustColors, 4), t, o, front);
  crescents(p, C, t, o, front);
}

export function drawBack(p, t, o) { frame(p, t, o, false); }
export function draw(p, t, o) { frame(p, t, o, true); }
