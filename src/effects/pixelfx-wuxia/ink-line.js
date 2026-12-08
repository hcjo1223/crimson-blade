// 무영쾌검·일섬 (Sectless): one stroke of ink cut straight through the air.
import { Rng, fit, sparkle, clamp, smooth, ease, noise2, WHITE } from "../../vendor/pixelfx/core/index.js";

export const meta = {
  name: "Ink line",
  desc: "A blade-light dashes straight ahead leaving a dry-brush stroke of ink with a white edge, flicking drops off its sides; then the cut parts into two hairlines and dries away.",
  tags: ["ink", "slash", "line", "dash", "wuxia", "directional", "one-shot"],
  size: [290, 44],
  origin: [12, 22],
  duration: 1.05,
  loop: false,
  fps: 30,
  bg: "light",
  options: {
    palette: ["#050405", "#151113", "#2b2326", "#4e4244", "#857873", "#fffaf0"],
    length: 260,
    width: 8,
    sweep: 0.58, // seconds for the blade-light to reach the end
    seed: 5,
  },
};

const HOLD = 0.08, PART = 0.38;

export function create(o) {
  const C = fit(o.palette, 6), L = o.length, W = o.width, SW = o.sweep, R = new Rng(o.seed), sd = o.seed * 7.31;
  const drops = []; // ink flicked off the edges: x, y, vx, vy, r, born
  let t = 0, spawnedTo = 0;
  const headAt = (tt) => L * clamp(tt / SW);
  // the brush's width along the stroke: pressed in thin, full body, a sharp tip at the head
  const widthAt = (x, head) => {
    if (x < 0 || x > head) return 0;
    const press = smooth(0, L * 0.22, x), tip = clamp((head - x) / 18);
    // the hand's pressure wavers along the stroke
    const waver = 0.84 + 0.16 * noise2(x * 0.035, sd, 2);
    return W * (0.3 + 0.7 * press) * waver * Math.pow(tip, 0.6);
  };
  return {
    update(dt) {
      t += dt;
      const head = headAt(t);
      // drops flick off the sides just behind the head as it passes
      while (spawnedTo + 9 < head) {
        spawnedTo += R.range(6, 14);
        if (R.next() < 0.55) {
          const side = R.next() < 0.5 ? -1 : 1, sp = R.range(20, 70);
          drops.push({ x: spawnedTo, y: side * W * 0.5, vx: R.range(-10, 40), vy: side * sp, r: R.range(0.6, 1.8), born: t });
        }
      }
      for (const d of drops) {
        const k = Math.exp(-6 * dt);
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.vx *= k;
        d.vy *= k;
      }
    },
    draw(p) {
      const head = headAt(t), end = SW + HOLD, k = clamp((t - end) / PART), part = ease.outCubic(k);
      const off = part * 5, thin = 1 - part * 0.75, fade = 1 - smooth(0.35, 1, k);
      if (fade > 0) {
        p.shade(-2, -W - 8, L + 4, W + 8, (x, y, out) => {
          const w0 = widthAt(x, head);
          if (w0 <= 0) return;
          // after the hold, the stroke parts: upper half rises, lower half sinks, both thinning
          const side = y < 0 ? -1 : 1, yy = Math.abs(y) - off, w = w0 * thin;
          // ragged edges: each column's edge wanders a little, more on the lower side (the brush drags)
          const rag = (noise2(x * 0.5, side * 3 + sd, 1) - 0.5) * (side > 0 ? 0.9 : 0.6);
          if (yy < 0 || yy > w * 0.5 + 0.5 + rag) return;
          const q = yy / (w * 0.5 + 0.5); // 0 at the core, 1 at the edge
          // dry-brush streaks (飛白): gaps along the outer rows, more toward the tail and as it dries
          const streak = noise2(x * 0.07, (side * yy) * 0.9 + sd, 3);
          const dry = 0.78 - 0.3 * (1 - x / L) - k * 0.3;
          if (q > 0.55 && streak > dry) return;
          const young = t < end + 0.1 && x > head - 120 && k < 0.15;
          if (young && q < 0.24 && w > 3) out.c = C[5]; // the white blade-light down the middle
          else out.c = q > 0.82 ? C[2] : q > 0.55 ? C[1] : C[0];
          out.a = fade * (k > 0 ? clamp(1.4 - k - q * 0.3) : 1);
        });
      }
      // the blade-light at the head while it travels
      if (t < SW + 0.04) {
        const g = clamp((SW + 0.04 - t) / 0.08);
        sparkle(p, head, 0, 2 + 3 * Math.min(1, g * 3), WHITE, C[3], 0.2);
        p.glow(head, 0, 8, C[5], 0.18);
      }
      // the ink drops and the little blots they leave
      for (const d of drops) {
        const age = t - d.born, a = Math.min(1 - smooth(0.45, 0.85, age), 1 - smooth(0.4, 0.9, k));
        if (a <= 0) continue;
        const r = d.r * (age < 0.08 ? 1 : 0.85);
        if (r < 1) p.dot(d.x, d.y, C[0], a);
        else {
          p.circle(d.x, d.y, r, C[0], a);
          p.dot(d.x - 0.5, d.y - 0.5, C[3], a * 0.8);
        }
      }
    },
  };
}
