// 무영쾌검·어검술 적중 (Sectless): a splash of black ink flicked out of a cut.
import { Rng, fit, clamp, smooth, ease, TAU } from "../../vendor/pixelfx/core/index.js";

export const meta = {
  name: "Ink splat",
  desc: "Black ink bursts out of a cut: a ragged blot with spiky rays, fat drops thrown out that land as dots, a few long streaks along the cut, all drying and fading.",
  tags: ["ink", "splash", "hit", "impact", "wuxia", "one-shot"],
  size: [84, 64],
  origin: [42, 32],
  duration: 0.75,
  loop: false,
  fps: 30,
  bg: "light",
  options: { palette: ["#050405", "#151113", "#2b2326", "#5a4c4c"], seed: 3 },
};

export function create(o) {
  const C = fit(o.palette, 4), R = new Rng(o.seed);
  const rays = [], drops = [];
  for (let i = 0; i < 9; i++) rays.push({ a: (i / 9) * TAU + R.range(-0.3, 0.3), l: R.range(6, 13), w: R.range(1.2, 2.2) });
  for (let i = 0; i < 14; i++) {
    const a = R.range(0, TAU), sp = R.range(50, 140);
    drops.push({ x: 0, y: 0, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.8, r: R.range(0.6, 2), land: R.range(0.12, 0.26) });
  }
  // two long streaks thrown along the cut (it faces right)
  const streaks = [{ a: R.range(-0.15, 0.15), l: R.range(22, 30) }, { a: Math.PI + R.range(-0.2, 0.2), l: R.range(12, 18) }];
  let t = 0;
  return {
    update(dt) {
      t += dt;
      for (const d of drops) {
        if (t > d.land) continue;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
      }
    },
    draw(p) {
      const open = ease.outExpo(clamp(t / 0.08)), fade = 1 - smooth(0.4, 0.75, t);
      if (fade <= 0) return;
      // the blot: a disc with ragged spiky rays
      const r0 = 5.5 * open * (1 - 0.25 * smooth(0.2, 0.7, t));
      p.circle(0, 0, r0, C[0], fade);
      if (r0 > 3) p.px(-2, -2, C[3]);
      for (const ry of rays) {
        const L = (r0 + ry.l) * open, ca = Math.cos(ry.a), sa = Math.sin(ry.a);
        for (let d = r0 - 1; d < L; d += 0.5) {
          const w = ry.w * (1 - (d - r0) / Math.max(1, L - r0));
          for (let k = -w; k <= w; k += 0.6) p.dot(ca * d - sa * k, sa * d + ca * k, C[0], fade);
        }
      }
      for (const s of streaks) {
        const L = s.l * ease.outCubic(clamp(t / 0.12)), ca = Math.cos(s.a), sa = Math.sin(s.a);
        for (let d = r0; d < L; d += 0.5) p.dot(ca * d, sa * d, d > L - 3 ? C[2] : C[0], fade);
        p.circle(ca * L, sa * L, 1.2, C[0], fade);
      }
      // drops in flight stretch along their motion; landed ones sit as round dots
      for (const d of drops) {
        if (t < d.land) {
          const l = Math.hypot(d.vx, d.vy) || 1;
          p.line(d.x, d.y, d.x - (d.vx / l) * 3, d.y - (d.vy / l) * 3, C[1], fade);
        } else if (d.r < 1) p.dot(d.x, d.y, C[0], fade);
        else {
          p.circle(d.x, d.y, d.r, C[0], fade);
          p.px(d.x - 0.5, d.y - 0.5, C[3]);
        }
      }
    },
  };
}
