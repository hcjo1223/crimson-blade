// 어검술·묵룡 시전 (Sectless): an ensō — one brush stroke of ink round the hero where the swords appear.
import { Rng, fit, clamp, smooth, ease, noise2, hex, TAU } from "../../vendor/pixelfx/core/index.js";

export const meta = {
  name: "Ensō",
  desc: "One brush stroke of ink sweeps round in a flattened circle, pressed in heavy and lifting off thin into dry-brush hairs, flicking drops; then it dries and breaks apart.",
  tags: ["ink", "brush", "circle", "enso", "wuxia", "one-shot"],
  size: [112, 72],
  origin: [56, 36],
  duration: 0.95,
  loop: false,
  fps: 30,
  bg: "light",
  options: {
    palette: ["#050405", "#151113", "#2b2326", "#4e4244", "#857873"],
    accent: "#b81d13",
    radius: 44,
    squash: 0.55,
    width: 8,
    seed: 4,
  },
};

const DRAW = 0.3, SWEEP = 0.9, DRY = 0.42;

export function create(o) {
  const C = fit(o.palette, 5), RED = hex(o.accent), R = o.radius, SQ = o.squash, W = o.width, rng = new Rng(o.seed), sd = o.seed * 3.7;
  const A0 = -2.2; // the brush lands upper left and travels clockwise (screen y down)
  const drops = [];
  let t = 0, flicked = false;
  // the stroke's body along its length u: pressed in heavy, full, then lifting off into a thin tail
  const widthAt = (u) => W * (0.72 + 0.28 * Math.sin(Math.PI * Math.min(1, u * 1.3 + 0.1))) * (1 - smooth(0.8, 1, u) * 0.7);
  return {
    update(dt) {
      t += dt;
      if (!flicked && t > DRAW * 0.85) {
        // drops flung off where the brush lifts
        flicked = true;
        const a = A0 + TAU * SWEEP;
        for (let i = 0; i < 7; i++) {
          const sp = rng.range(30, 90), da = a + rng.range(0.2, 1.2);
          drops.push({ x: Math.cos(a) * R, y: Math.sin(a) * R * SQ, vx: Math.cos(da) * sp, vy: Math.sin(da) * sp * SQ - 10, r: rng.range(0.6, 1.9) });
        }
      }
      for (const d of drops) {
        const k = Math.exp(-7 * dt);
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.vx *= k;
        d.vy *= k;
      }
    },
    draw(p) {
      const prog = ease.outCubic(clamp(t / DRAW)) * SWEEP;
      // drying: the stroke breaks into hairs from its thin end backwards, then is gone
      const dry = clamp((t - DRY) / (meta.duration - DRY - 0.06));
      const E = R + W;
      p.shade(-E, -E * SQ - 2, E, E * SQ + 2, (x, y, out) => {
        const yy = y / SQ, r = Math.sqrt(x * x + yy * yy);
        if (Math.abs(r - R) > W) return;
        let a = Math.atan2(yy, x) - A0;
        a = ((a % TAU) + TAU) % TAU;
        const u = a / TAU;
        if (u > prog) return;
        const s = u / SWEEP; // 0..1 along the finished stroke
        const w = widthAt(s), d = (r - R) / (w * 0.5 + 0.35);
        if (Math.abs(d) > 1) return;
        // bristle streaks run along the stroke; they open up toward the tail and as the ink dries
        const hair = noise2(s * 60, d * 2.6 + 9, sd) * 0.5 + 0.5;
        const gap = 0.12 + smooth(0.55, 1, s) * 0.45 + dry * 0.9 + (1 - smooth(0, 0.08, s)) * 0.2;
        if (hair < gap) return;
        // the body is wet black; dry streaks of grey run along it where the bristles carried less ink
        const edge = Math.abs(d);
        if (dry > 0.6 && hair < gap + 0.12) return;
        const streak = hair - gap;
        out.c = streak < 0.1 ? C[3] : streak < 0.2 ? C[2] : edge > 0.7 ? C[1] : C[0];
        if (s > prog / SWEEP - 0.03 && t < DRAW) out.c = C[0];
      });
      // a vermilion seal dot where the brush first landed, pressed after the stroke
      if (t > DRAW * 0.6 && dry < 0.85) {
        const sx = Math.cos(A0) * R, sy = Math.sin(A0) * R * SQ;
        const k = clamp((t - DRAW * 0.6) / 0.08);
        p.rect(sx - 2.5, sy - 3.5, 5 * k, 5 * k, RED);
        p.px(sx - 1, sy - 2.5, C[1]);
      }
      // drops: round blots that shrink as they dry
      for (const d of drops) {
        const r = d.r * (1 - smooth(0.5, 1, dry));
        if (r < 0.4) continue;
        if (r < 1) p.px(d.x, d.y, C[1]);
        else p.disc(d.x, d.y, r, C[0], 1);
      }
    },
  };
}
