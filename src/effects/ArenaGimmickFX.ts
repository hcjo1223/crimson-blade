import { Graphics } from 'pixi.js';
import type { ArenaGimmick } from '@/systems/ArenaGimmickSystem';

/**
 * Procedural ink-wash renderer for the 3 Arena Interactive Objects (Zero-GC, draws onto shared Graphics).
 */
export function renderArenaGimmicks(
  gfx: Graphics,
  pool: readonly ArenaGimmick[],
  timeSec: number
): void {
  const pulse = 0.5 + 0.5 * Math.sin(timeSec * 6.5);

  for (let i = 0; i < pool.length; i++) {
    const g = pool[i];
    if (!g.active) continue;

    if (g.kind === 'POWDER_KEG') {
      // 화약 술독: ground shadow + dark earthen jar + crimson seal band + flickering fuse spark
      gfx.ellipse(g.x, g.y + 12, 22, 10).fill({ color: 0x1a1817, alpha: 0.25 });
      gfx.circle(g.x, g.y, g.radius + 4 + pulse * 3).stroke({
        width: 1.5,
        color: 0xb81d13,
        alpha: 0.32 + pulse * 0.25,
      });
      // Jar body
      gfx.circle(g.x, g.y, g.radius).fill({ color: g.hitFlash > 0 ? 0xffe4b5 : 0x3b2a22 });
      gfx.circle(g.x, g.y, g.radius).stroke({ width: 2.5, color: 0x1a1817 });
      // Crimson paper talisman band
      gfx.rect(g.x - 10, g.y - 6, 20, 12).fill({ color: 0xb81d13 });
      gfx.rect(g.x - 10, g.y - 6, 20, 12).stroke({ width: 1.2, color: 0xffdf8c });
      // Fuse spark on top
      gfx.circle(g.x + 2, g.y - g.radius - 3, 4.5 + pulse * 2).fill({ color: 0xff6b35, alpha: 0.9 });
      gfx.circle(g.x + 2, g.y - g.radius - 3, 2.2).fill({ color: 0xfff5d6 });
    } else if (g.kind === 'GOLD_ARRAY') {
      // 금빛 진법석: glowing octagonal formation ring + live radial progress fill
      const r = g.radius;
      gfx.circle(g.x, g.y, r).fill({ color: 0xc8861c, alpha: 0.12 + g.charge * 0.24 });
      gfx.circle(g.x, g.y, r).stroke({ width: 2.2, color: 0x9a6b16, alpha: 0.78 });
      gfx.circle(g.x, g.y, r * 0.72).stroke({ width: 1.4, color: 0xffca3a, alpha: 0.65 + pulse * 0.25 });
      // Center stone tablet
      gfx.rect(g.x - 8, g.y - 12, 16, 24).fill({ color: 0x2d261e });
      gfx.rect(g.x - 8, g.y - 12, 16, 24).stroke({ width: 1.8, color: 0xffca3a });
      // Charge ring (0..1)
      if (g.charge > 0.01) {
        gfx
          .moveTo(g.x, g.y)
          .arc(g.x, g.y, r - 3, -Math.PI * 0.5, -Math.PI * 0.5 + g.charge * Math.PI * 2)
          .lineTo(g.x, g.y)
          .fill({ color: 0xffca3a, alpha: 0.32 });
      }
    } else {
      // 황실 군수 수레: imperial black-lacquer supply chest + purple trim + HP bar & timer bar
      const r = g.radius;
      gfx.ellipse(g.x, g.y + 16, r + 6, 11).fill({ color: 0x1a1817, alpha: 0.28 });
      gfx.roundRect(g.x - r, g.y - r * 0.72, r * 2, r * 1.45, 5).fill({
        color: g.hitFlash > 0 ? 0xf2e4ff : 0x241a2e,
      });
      gfx.roundRect(g.x - r, g.y - r * 0.72, r * 2, r * 1.45, 5).stroke({
        width: 2.5,
        color: 0xb983ff,
      });
      // Gold clasp & purple seal stripe
      gfx.rect(g.x - r + 3, g.y - 4, (r - 3) * 2, 8).fill({ color: 0x5a3278 });
      gfx.rect(g.x - 6, g.y - 8, 12, 16).fill({ color: 0xffca3a });
      // HP bar above cart
      const barW = 54;
      const hpRatio = Math.max(0, Math.min(1, g.hp / Math.max(1, g.maxHp)));
      gfx.rect(g.x - barW * 0.5, g.y - r - 14, barW, 6).fill({ color: 0x1a1817, alpha: 0.85 });
      gfx.rect(g.x - barW * 0.5 + 1, g.y - r - 13, (barW - 2) * hpRatio, 4).fill({ color: 0xffca3a });
      // Remaining life bar underneath HP bar
      const lifeRatio = Math.max(0, Math.min(1, g.life / Math.max(0.1, g.maxLife)));
      gfx.rect(g.x - barW * 0.5, g.y - r - 7, barW * lifeRatio, 2.5).fill({ color: 0xb983ff });
    }
  }
}
