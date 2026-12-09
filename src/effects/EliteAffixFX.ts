import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import { ELITE_AFFIXES, ELITE_BITS, ELITE_RULES } from '@/data/eliteAffixes';
import type { EnemyArchetypeId } from '@/data/enemies';
import { EnemyAnimator } from './EnemyAnimator';

/** What EliteAffixFX reads off each enemy (EnemyAI's instances satisfy it). */
export interface EliteRenderView {
  active: boolean;
  x: number;
  y: number;
  affixMask: number;
  def: { id: EnemyArchetypeId; radius: number; isBoss?: boolean };
}

/** Live pixel grid (world px), as MartialArtFX draws its live pieces. */
const PXC = 2;
const SEAL_PX = 22;
/** seals render at 27 world px (~13 css px on a phone) */
const SEAL_SCALE = 0.62;
const MAX_ELITES = 8;
const SEALS_PER = 2;

/**
 * 정예 사도 marks: a carved seal (印) per affix floating over the elite's head, baked once on a canvas with its
 * hanja, and a pixel-cell ring of the affix colours turning under its feet (한기 adds a sparse frost ring at its
 * aura's reach). update() only moves pre-allocated sprites and redraws one Graphics (Zero-GC).
 */
export class EliteAffixFX {
  private readonly ground = new Graphics();
  private readonly seals: Sprite[] = [];
  private readonly sealTex: Texture[] = [];
  private readonly fill = { color: 0, alpha: 1 };
  private time = 0;

  constructor(groundLayer: Container, topLayer: Container) {
    groundLayer.addChild(this.ground);
    for (let k = 0; k < ELITE_AFFIXES.length; k++) {
      this.sealTex.push(Texture.from(EliteAffixFX.bakeSeal(ELITE_AFFIXES[k].hanja, ELITE_AFFIXES[k].color)));
    }
    for (let i = 0; i < MAX_ELITES * SEALS_PER; i++) {
      const sp = new Sprite(this.sealTex[0]);
      sp.anchor.set(0.5, 1);
      sp.visible = false;
      topLayer.addChild(sp);
      this.seals.push(sp);
    }
  }

  /** A square red-ink style seal: affix-coloured stamp, paper border, the hanja cut out in paper white. */
  private static bakeSeal(hanja: string, color: number): HTMLCanvasElement {
    const S = SEAL_PX * 2;
    const c = document.createElement('canvas');
    c.width = S;
    c.height = S;
    const g = c.getContext('2d')!;
    const hex = '#' + color.toString(16).padStart(6, '0');
    // ink rim, then the stamp body with slightly rough corners
    g.fillStyle = '#1a1817';
    g.fillRect(1, 1, S - 2, S - 2);
    g.fillStyle = hex;
    g.fillRect(3, 3, S - 6, S - 6);
    g.clearRect(1, 1, 2, 2);
    g.clearRect(S - 3, S - 3, 2, 2);
    g.strokeStyle = 'rgba(255,245,228,0.85)';
    g.lineWidth = 2;
    g.strokeRect(6, 6, S - 12, S - 12);
    g.fillStyle = '#fff5e4';
    g.font = `bold ${Math.round(S * 0.56)}px "Noto Serif KR", "Nanum Myeongjo", serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(hanja, S / 2, S / 2 + 1);
    return c;
  }

  public clear(): void {
    this.ground.clear();
    for (let i = 0; i < this.seals.length; i++) this.seals[i].visible = false;
  }

  public update(dt: number, pool: readonly EliteRenderView[]): void {
    this.time += dt;
    const g = this.ground;
    g.clear();
    let used = 0;
    let n = 0;
    for (let i = 0; i < pool.length && n < MAX_ELITES; i++) {
      const e = pool[i];
      if (!e.active || e.affixMask === 0 || e.def.isBoss) continue;
      n++;
      const r = e.def.radius;
      const feetY = EnemyAnimator.feetY(e.y, r);

      // seals over the head, side by side, bobbing gently
      let count = 0;
      for (let k = 0; k < ELITE_AFFIXES.length; k++) if (e.affixMask & ELITE_AFFIXES[k].bit) count++;
      const headY = feetY - EnemyAnimator.headOffset(e.def.id) * ELITE_RULES.spriteScale - 10;
      const bob = Math.round(Math.sin(this.time * 3 + i) * 1.5);
      let slot = 0;
      let ringA = 0;
      let ringB = -1;
      for (let k = 0; k < ELITE_AFFIXES.length && used < this.seals.length; k++) {
        const a = ELITE_AFFIXES[k];
        if ((e.affixMask & a.bit) === 0) continue;
        if (slot === 0) ringA = a.color;
        else ringB = a.color;
        const sp = this.seals[used++];
        sp.texture = this.sealTex[k];
        sp.scale.set(SEAL_SCALE);
        sp.position.set(Math.round(e.x + (slot - (count - 1) * 0.5) * (SEAL_PX * 2 * SEAL_SCALE + 2)), headY + bob);
        sp.visible = true;
        slot++;
      }

      // pixel rings under the feet: dashes chasing round the first affix's colour (and the second's, wider)
      const rr = r + 9;
      this.ring(e.x, feetY, rr, 0.45, this.time * 2.2, 3);
      this.fl(0x1a1817, 0.5);
      this.ring(e.x, feetY, rr, 0.45, this.time * 2.2, 2);
      this.fl(ringA, 0.95);
      if (ringB >= 0) {
        this.ring(e.x, feetY, rr + 6, 0.45, -this.time * 1.6, 2);
        this.fl(ringB, 0.9);
      }
      // 한기: a sparse frost ring at the aura's reach
      if (e.affixMask & ELITE_BITS.FROST_AURA) {
        this.ring(e.x, feetY, ELITE_RULES.frostAuraRadius, 0.5, this.time * 0.6, 2, 5);
        this.fl(0x3a7fc4, 0.5);
      }
    }
    for (let i = used; i < this.seals.length; i++) this.seals[i].visible = false;
  }

  /**
   * Adds a dashed floor ellipse of square cells to the ground path: `phase` turns the dashes, `gap` cells are
   * skipped after every lit run of 3.
   */
  private ring(x: number, y: number, r: number, sy: number, phase: number, size: number, gap = 2): void {
    const g = this.ground;
    const n = Math.max(12, Math.round((Math.PI * 2 * r) / PXC));
    const h = size * 0.5;
    const shift = Math.floor(phase * 6);
    const period = 3 + gap;
    for (let c = 0; c < n; c++) {
      if ((((c + shift) % period) + period) % period >= 3) continue;
      const a = (c / n) * Math.PI * 2;
      const px = Math.round((x + Math.cos(a) * r) / PXC) * PXC;
      const py = Math.round((y + Math.sin(a) * r * sy) / PXC) * PXC;
      g.rect(px - h, py - h, size, size);
    }
  }

  private fl(color: number, alpha: number): void {
    this.fill.color = color;
    this.fill.alpha = alpha;
    this.ground.fill(this.fill);
  }
}
