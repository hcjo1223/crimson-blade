/** Types for the vendored pixelfx barrel (effects.js). Only what the game touches is typed. */
export interface PixelFxMeta {
  name: string;
  size: [number, number];
  origin: [number, number];
  duration: number;
  loop: boolean;
  fps?: number;
  options?: Record<string, unknown>;
}
export interface PixelFxModule {
  meta: PixelFxMeta;
}
export interface PixelFxFrame {
  w: number;
  h: number;
  ox: number;
  oy: number;
  color: Uint32Array;
  light: Uint32Array;
}
export interface PixelFxInstance {
  update(dt: number): void;
  draw(frame: PixelFxFrame, layer?: 'back' | 'front'): void;
  done(): boolean;
}
export function createFrame(w: number, h: number, ox?: number, oy?: number): PixelFxFrame;
export function clearFrame(f: PixelFxFrame): PixelFxFrame;
export function createFx(mod: PixelFxModule, o?: Record<string, unknown>): PixelFxInstance;
export function composite(
  f: PixelFxFrame,
  out: Uint8ClampedArray,
  bg?: number | Uint32Array | null,
  lightK?: number
): Uint8ClampedArray;
export const PAL: Record<string, string[]>;
export const fireball: PixelFxModule;
export const fireRing: PixelFxModule;
export const fireTornado: PixelFxModule;
export const energyDisc: PixelFxModule;
export const plasmaShot: PixelFxModule;
export const tornado: PixelFxModule;
export const leafStorm: PixelFxModule;
export const iceLance: PixelFxModule;
export const frostNova: PixelFxModule;
export const iceShatter: PixelFxModule;
export const blizzardVortex: PixelFxModule;
export const thunderclap: PixelFxModule;
export const lightningStrike: PixelFxModule;
export const zapHit: PixelFxModule;
export const arcaneOrb: PixelFxModule;
export const hitSpark: PixelFxModule;
export const critHit: PixelFxModule;
export const swordSlash: PixelFxModule;
export const thrust: PixelFxModule;
export const spinSlash: PixelFxModule;
export const freeze: PixelFxModule;
export const iceSpikes: PixelFxModule;
export const plasmaExplosion: PixelFxModule;
export const graspingHands: PixelFxModule;
export const hexSigil: PixelFxModule;
export const snowflakeBurst: PixelFxModule;
export const parry: PixelFxModule;
export const doubleSlash: PixelFxModule;
export const heavyCleave: PixelFxModule;
export const hammerSmash: PixelFxModule;
export const groundSlam: PixelFxModule;
export const shieldBlock: PixelFxModule;
export const daggerFlurry: PixelFxModule;
export const stormCloud: PixelFxModule;
export const divineShield: PixelFxModule;
export const acidSplash: PixelFxModule;
export const darkExplosion: PixelFxModule;
export const electrified: PixelFxModule;
export const heavyLanding: PixelFxModule;
