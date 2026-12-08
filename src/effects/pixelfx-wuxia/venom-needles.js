// 만천화우 (Sectless): a flight of three poisoned needles trailing venom, flying to the right.
import { fit, cycle, noise, TAU } from "../../vendor/pixelfx/core/index.js";

export const meta = {
  name: "Venom needles",
  desc: "Three steel needles fly point-first in a loose flight, their tips wet with glowing jade venom, each trailing a wavering green streak and dripping drops that fall away.",
  tags: ["needle", "poison", "venom", "projectile", "wuxia", "loop"],
  size: [80, 30],
  origin: [56, 15],
  duration: 0.36,
  loop: true,
  fps: 30,
  bg: "light",
  options: {
    palette: ["#0a0d0c", "#26302d", "#55625e", "#a9b8b2", "#eef6f2"],
    venom: ["#0e2a16", "#1f5a26", "#3f8f2e", "#7cc43a", "#b6e86a", "#eaffb8"],
    seed: 8,
  },
};

// the flight: the lead needle and two behind it, a little apart
const FLIGHT = [
  { x: 0, y: 0, ph: 0 },
  { x: -10, y: -6, ph: 1.7 },
  { x: -14, y: 6, ph: 3.1 },
];
const LEN = 10;

export function draw(p, t, o) {
  const C = fit(o.palette, 5), V = fit(o.venom, 6), ph = (t / meta.duration) * TAU;
  for (let n = FLIGHT.length - 1; n >= 0; n--) {
    const f = FLIGHT[n], bob = Math.sin(ph + f.ph) * 0.6, hx = f.x, hy = f.y + bob;
    // venom streak: a wavering ribbon of green behind the needle, thinning out
    for (let x = hx - LEN + 1; x > hx - LEN - 22; x -= 0.5) {
      const u = (hx - LEN + 1 - x) / 22;
      const y = hy + noise(x * 0.18 - t * 26 + f.ph * 5, n + o.seed) * 1.6 * u;
      p.blend(x, y, u < 0.35 ? V[3] : V[2], 0.85 * (1 - u));
      if (u < 0.5) p.blend(x, y + 1, V[1], 0.35 * (1 - u * 2));
    }
    // drops shaken off, falling away behind
    cycle(t + f.ph * 0.1, meta.duration, 2, o.seed + n * 13, 0.3, (age, L, r) => {
      const u = age / L, x = hx - LEN - 2 - age * r.range(20, 50), y = hy + 1 + age * age * 110;
      p.px(x, y, u < 0.5 ? V[3] : V[2]);
    });
    // the needle: a dark steel sliver with a lit upper edge and an eye at the back
    p.line(hx - LEN, hy, hx, hy, (u) => (u < 0.12 ? C[0] : u > 0.78 ? V[3] : C[1]));
    p.line(hx - LEN + 2, hy - 1, hx - 3, hy - 1, C[3]);
    p.px(hx - LEN, hy - 1, C[2]);
    // the wet tip glows
    p.px(hx + 1, hy, V[4]);
    p.light(hx, hy, V[4], 0.5);
    p.glow(hx, hy, 3, V[4], 0.18);
    // a glint runs back along the shaft now and then
    const g = ((t / meta.duration + f.ph / TAU) * 1.3) % 1.3;
    if (g < 1) p.px(hx - g * (LEN - 2), hy - 1, C[4]);
    if (g < 0.2) p.px(hx + 2, hy, V[5]);
  }
}
