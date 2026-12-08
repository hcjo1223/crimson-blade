// 현무빙갑 (Sectless): a tortoise shell of ice laid flat on the floor, a cold sheen sweeping over its plates.
import { fit, clamp, TAU, WHITE } from "../../vendor/pixelfx/core/index.js";

export const meta = {
  name: "Tortoise shell",
  desc: "A tortoise shell of frosted ice lies flat on the floor: a centre plate, six plates and a rim of scutes, dark seams between, a cold sheen sweeping across.",
  tags: ["ice", "shell", "shield", "floor", "wuxia", "loop"],
  size: [76, 48],
  origin: [38, 24],
  duration: 1.2,
  loop: true,
  fps: 20,
  bg: "light",
  options: {
    palette: ["#0a0e26", "#151a3d", "#212f6b", "#2c58aa", "#62c8f4", "#a6ecff", "#e8fbff"],
    radius: 32,
    seed: 1,
  },
};

const SY = 0.55;

export function drawBack(p, t, o) {
  const C = fit(o.palette, 7), R = o.radius, ph = t / meta.duration;
  const sweep = -R * 1.6 + ph * R * 3.2; // the sheen's position along the diagonal
  p.glow(0, 0, R * 1.1, C[4], 0.12);
  p.shade(-R - 2, -R * SY - 2, R + 2, R * SY + 2, (x, y, out) => {
    const fy = y / SY, d = Math.hypot(x, fy);
    if (d > R + 0.5) return;
    const a = Math.atan2(fy, x);
    if (d > R - 1.6) { out.c = C[1]; out.a = 1; return; } // the outer rim
    // which plate, and how near its seam
    let seam = false, plate = 0;
    // hexagonal centre plate: distance in the hexagon's own metric
    const hexD = (ang, rr) => rr * Math.cos(((((ang + Math.PI / 6) % (TAU / 6)) + TAU / 6) % (TAU / 6)) - Math.PI / 6);
    const hc = hexD(a + Math.PI / 2, d);
    if (hc < R * 0.34) { plate = 0; seam = hc > R * 0.34 - 1.1; }
    else if (d < R * 0.72) {
      plate = 1;
      const k = ((a + Math.PI / 2 - Math.PI / 6) / (TAU / 6)) % 1, kk = (k + 1) % 1;
      seam = Math.min(kk, 1 - kk) * (TAU / 6) * d < 0.8 || d > R * 0.72 - 1.1 || hc < R * 0.34 + 0.9;
    } else {
      plate = 2;
      const k = (a / (TAU / 16)) % 1, kk = (k + 1) % 1;
      seam = Math.min(kk, 1 - kk) * (TAU / 16) * d < 1.1;
    }
    if (seam) { out.c = C[2]; out.a = 1; return; }
    // frosted ice, lit from the upper left, each plate a little domed
    const lit = clamp(0.5 - (x + fy) / (R * 2.4));
    let step = plate === 2 ? 5 : 5;
    if (lit > 0.62) step++;
    if (lit < 0.3) step--;
    if (plate === 0) step = Math.min(6, step + 1);
    // the sheen: a bright band sweeping across the plates
    const s = x - fy - sweep;
    if (Math.abs(s) < 2.2) step = Math.min(6, step + 1);
    out.c = Math.abs(s) < 0.8 ? WHITE : C[step];
    out.a = 1;
  });
}

export function draw() {}
