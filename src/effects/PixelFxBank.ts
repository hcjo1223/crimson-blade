import { Container, Rectangle, Sprite, Texture } from 'pixi.js';
import * as pfx from '@/vendor/pixelfx/effects.js';
import type { PixelFxModule } from '@/vendor/pixelfx/effects.js';
import * as wx from '@/effects/pixelfx-wuxia/index.js';

/**
 * Pixel-art skill effects from pixelfx (https://github.com/patch-gg/pixelfx, MIT, vendored in
 * src/vendor/pixelfx). pixelfx draws effects in code, so nothing here loads an image file: at start-up
 * each effect is simulated once, its frames are composited into a canvas atlas, and the game plays
 * those frames on pooled sprites. update() only advances timers and swaps textures (Zero-GC).
 */
export type PixelFxKey =
  | 'windDisc'
  | 'voltShot'
  | 'fireRing'
  | 'leafStormBack'
  | 'leafStormFront'
  | 'frostNova'
  | 'fireTornado'
  | 'iceShatter'
  | 'thunderclap'
  | 'blizzard'
  | 'zapHit'
  | 'hitSpark'
  | 'critHit'
  | 'slashCrimson'
  | 'slashHeavy'
  | 'thrustSteel'
  | 'punchBlood'
  | 'freeze'
  | 'iceRoot'
  | 'plasmaBlast'
  | 'skyStrike'
  | 'thunderCloud'
  | 'plumFlurry'
  | 'iceShield'
  | 'bloodSigil'
  | 'jadeSnowBurst'
  | 'parrySaber'
  | 'parryFist'
  | 'parrySpear'
  | 'breakSaber'
  | 'breakFist'
  | 'breakSpear'
  | 'awakenSaber'
  | 'awakenFist'
  | 'awakenSpear'
  | 'iceFlower'
  | 'inkLine'
  | 'inkCut'
  | 'chainBack'
  | 'chainFront'
  | 'chainHotBack'
  | 'chainHotFront'
  | 'taijiSeal'
  | 'taijiBack'
  | 'taijiFront'
  | 'taijiDustBack'
  | 'taijiDustFront'
  | 'flyingSword'
  | 'goldSpear'
  | 'inkSplat'
  | 'tortoiseShell'
  | 'bloodBlast'
  | 'venomSplash'
  | 'shockBlue'
  | 'shockGold'
  | 'landBlood'
  | 'landStorm'
  | 'enso'
  | 'qiPunch'
  | 'venomNeedles'
  | 'goldDragon';

interface BakeSpec {
  key: PixelFxKey;
  mod: PixelFxModule;
  opts?: Record<string, unknown>;
  /** Native time window to sample (one-shots). Loops always sample one full period. */
  t0?: number;
  t1?: number;
  /** Sampling rate of the baked frames. */
  fps: number;
  /** Glow strength when the light buffer is folded into colour (the paper background is bright). */
  light: number;
  /** Anchor on the centre of the drawn pixels instead of the effect's origin (hits, floating orbs). */
  centre?: boolean;
  /** Bake into a frame of this size with the origin here (when bigger options need more room). */
  size?: [number, number];
  origin?: [number, number];
  /** Rotation pivot, as an offset from the origin (melee arcs turn around the swing's centre). */
  pivot?: [number, number];
  /** Measure which way the drawn pixels lie from the pivot (so a swing can be turned to face its target). */
  aim?: boolean;
  /** Bake only the part drawn behind ('back') or in front of ('front') the character, to wrap the hero. */
  layer?: 'back' | 'front';
  /** Dark 1px rim round the drawn pixels (#rrggbb, alpha 0-1): pixel art made for dark screens reads on the paper. */
  outline?: [string, number];
  /** Playback speed multiplier (the frames are sampled at `fps`, played at fps × rate). */
  rate?: number;
  /** Fade the last fraction (0-1) of a one-shot's frames out, so lingering dust or smoke never pops off. */
  fadeTail?: number;
}

export interface BakedFx {
  frames: Texture[];
  fps: number;
  loop: boolean;
  anchorX: number;
  anchorY: number;
  /** Frame width in native pixels (for sizing against gameplay radii). */
  width: number;
  /** Direction (radians) the drawn pixels lie in from the pivot; subtract it to face a target. */
  aimAngle: number;
}

// 회풍낙엽: leaves tumbling up a wind spiral round the hero, baked as two layers (behind / in front of the
// character). The pale wind bands of the original vanish on the paper, so they are recoloured in ink-teal
// with a dark rim; leaves keep their autumn and green tones.
const LEAF_WIND = ['#0a1612', '#12302a', '#1c5244', '#2a7a5e', '#48a87c', '#c8f4d8'];
const LEAF_TONES = ['#0e2a10', '#2f7a2a', '#6cb83a', '#c8f070', '#3a1e06', '#a8701c', '#e8b42e', '#fff09a', '#3a1010', '#9a2e1c', '#e0642a', '#ffb070'];

// Ink rims so the pixel art (made for dark screens) holds its shape on the bright paper floor.
const RIM: [string, number] = ['#140c0c', 0.5];
const RIM_SOFT: [string, number] = ['#140c0c', 0.35];
// 빙뢰파쇄: ice tumbling over the paper needs a firmer rim to keep its shards apart from the floor
const RIM_STRONG: [string, number] = ['#0a0e26', 0.75];
// Ice one step deeper than pixelfx's own, topping out at pale cyan instead of white (white vanishes on paper).
// 이십사수매화검법: plum-crimson blades that cool to blossom pink, white-pink petal glints
const PLUM_BLADE = ['#1e040b', '#4a0a18', '#8a1428', '#c4203a', '#e8506e', '#ffb0c4', '#ffffff'];
const PLUM_GLINTS = ['#ffe6ee', '#ff9db3', '#e8506a', '#c4203a'];
// 구천뇌격: yellow heaven-thunder, and the ink-grey storm cloud it falls from
const THUNDER_GOLD = ['#1a1004', '#3d2606', '#7a4a0a', '#c4820e', '#f0b81c', '#ffe14a', '#fff59a', '#ffffff'];
const THUNDER_GOLD_SPARKS = ['#ffffff', '#fff59a', '#ffe14a', '#f0b81c'];
const STORM_INK = ['#0c0b10', '#17151d', '#23212b', '#302d3a', '#423e4e', '#585366', '#706a80'];
const STORM_RAIN = ['#3a3848', '#55526a', '#7a7890', '#a8a6ba'];
const ICE_INK = ['#0a0e26', '#151a3d', '#212f6b', '#2c58aa', '#3a8bd8', '#62c8f4', '#a6ecff', '#e8fbff'];

// 4대 진영 먹빛 ramps (dark → bright) for the pixelfx pieces recoloured to a faction: 혈천교 주홍 / 새외 비취.
const BLOOD_INK = ['#0c0406', '#2a080c', '#5a0e12', '#a81b12', '#d42a20', '#ff5a3c', '#ffa080', '#ffe0c8'];
const JADE_INK = ['#06140f', '#0e2a20', '#1a4a38', '#256347', '#3a8a6a', '#62c0a0', '#99f2e4', '#e0fff8'];

// 주무기 3종 먹빛: 도 주홍+금 / 권 금빛 / 창 청록 (top colours kept off pure white, which vanishes on the paper)
const SABER_INK = ['#0c0606', '#2a0c0c', '#5c1414', '#a3241a', '#d9361c', '#ff7a2a', '#ffc23d', '#fff0a0'];
const FIST_GOLD = ['#1e1206', '#4a2c08', '#86520c', '#c48412', '#f0b424', '#ffe066', '#fff6c4', '#fff0b0'];
const SPEAR_TEAL = ['#041014', '#0a2229', '#123c47', '#1d5e6b', '#257485', '#3aa6b4', '#7ed8e0', '#c8f8ff'];
const GOLD_SPARKS = ['#fff3a6', '#ffe26b', '#ff8a2a', '#c9281f'];
// rubble & dust kicked up by the slams: ink-dark for the 도, earthy gold for the 권 (pixelfx's own is a violet grey)
const INK_DUST = '#5a4842';
const GOLD_DUST = '#a88a52';
// 금의포박쇄 ★3: red-hot iron
const CHAIN_HOT = ['#1a0503', '#3a0d06', '#7a1a0a', '#c8431a', '#ff6a1e', '#ffb347', '#ffe9a8'];
const TEAL_SPARKS = ['#e8fdff', '#b8f6ff', '#5fd0dc', '#257485'];

const SPECS: readonly BakeSpec[] = [
  // projectiles (loops, played on the moving projectile sprites)
  { key: 'windDisc', mod: pfx.energyDisc, opts: { palette: pfx.PAL.leaf }, outline: RIM, fps: 30, light: 0.5 },
  { key: 'voltShot', mod: pfx.plasmaShot, opts: { palette: pfx.PAL.arcane }, outline: RIM, fps: 30, light: 0.55 },
  // casts around the hero
  { key: 'fireRing', mod: pfx.fireRing, t0: 0.2, t1: 1.6, outline: RIM, fps: 24, light: 0.45 },
  { key: 'leafStormBack', mod: pfx.leafStorm, opts: { palette: LEAF_WIND, leaves: LEAF_TONES }, layer: 'back', outline: ['#0a1410', 0.45], fps: 30, rate: 1.5, light: 0.35 },
  { key: 'leafStormFront', mod: pfx.leafStorm, opts: { palette: LEAF_WIND, leaves: LEAF_TONES }, layer: 'front', outline: ['#0a1410', 0.6], fps: 30, rate: 1.5, light: 0.35 },
  { key: 'frostNova', mod: pfx.frostNova, opts: { palette: ICE_INK }, t0: 0.3, t1: 1.7, outline: RIM, fps: 24, light: 0.4 },
  // elemental synergies
  { key: 'fireTornado', mod: pfx.fireTornado, outline: RIM, fps: 24, light: 0.5 },
  { key: 'iceShatter', mod: pfx.iceShatter, opts: { palette: ICE_INK }, t0: 0.5, t1: 1.8, outline: RIM_STRONG, fps: 24, light: 0.4 },
  { key: 'thunderclap', mod: pfx.thunderclap, opts: { palette: pfx.PAL.fire }, t0: 0.05, t1: 1.1, outline: RIM, fps: 24, light: 0.45 },
  { key: 'blizzard', mod: pfx.blizzardVortex, opts: { palette: ICE_INK }, outline: RIM, fps: 24, light: 0.45 },
  // hits
  { key: 'zapHit', mod: pfx.zapHit, opts: { palette: THUNDER_GOLD, sparks: THUNDER_GOLD_SPARKS }, t0: 0.03, t1: 0.6, outline: RIM_SOFT, fps: 30, light: 0.5, centre: true },
  { key: 'hitSpark', mod: pfx.hitSpark, t0: 0, t1: 0.45, outline: RIM_SOFT, fps: 30, light: 0.5, centre: true },
  { key: 'critHit', mod: pfx.critHit, t0: 0, t1: 0.55, outline: RIM_SOFT, fps: 30, light: 0.5, centre: true },
  // primary weapons & counter (melee arcs grown to the weapons' reach)
  {
    key: 'slashCrimson',
    mod: pfx.swordSlash,
    opts: { palette: pfx.PAL.blood, radius: 78 },
    size: [250, 200],
    origin: [96, 156],
    pivot: [6, -26],
    aim: true,
    t0: 0,
    t1: 0.5,
    fps: 30,
    light: 0.45,
  },
  {
    key: 'slashHeavy',
    mod: pfx.swordSlash,
    opts: {
      palette: ['#0a0808', '#1a1817', '#3a2422', '#6a1a18', '#a3241a', '#e0481c', '#ffd0a0'],
      radius: 92,
      seed: 7,
    },
    size: [280, 220],
    origin: [106, 172],
    pivot: [6, -26],
    aim: true,
    t0: 0,
    t1: 0.55,
    fps: 30,
    light: 0.4,
  },
  {
    key: 'thrustSteel',
    mod: pfx.thrust,
    opts: { palette: pfx.PAL.ice, reach: 128 },
    size: [230, 80],
    origin: [24, 62],
    pivot: [9, -20],
    aim: true,
    t0: 0,
    t1: 0.45,
    fps: 30,
    light: 0.45,
  },
  {
    // 권법: a short blood-red 권풍 jab
    key: 'punchBlood',
    mod: pfx.thrust,
    opts: { palette: pfx.PAL.blood, reach: 64 },
    size: [150, 80],
    origin: [24, 62],
    pivot: [9, -20],
    aim: true,
    t0: 0,
    t1: 0.4,
    fps: 30,
    light: 0.45,
  },
  // ── 주무기별 패링 (1박자) — drawn facing right from the hero, mirrored when the hero faces left ──
  // 도: a down cut and an up cut cross in a crimson X that bursts with gold sparks
  { key: 'parrySaber', mod: pfx.doubleSlash, opts: { palette: SABER_INK.slice(1), sparks: GOLD_SPARKS }, t0: 0, t1: 0.75, outline: RIM, fps: 30, light: 0.45 },
  // 권: the blow is caught on a golden half-dome of 금강 qi, its lattice flashing and rippling
  { key: 'parryFist', mod: pfx.shieldBlock, opts: { palette: FIST_GOLD, sparks: GOLD_SPARKS }, t0: 0, t1: 1.0, outline: RIM, fps: 30, light: 0.45 },
  // 창: the shaft whirls once round the waist in a teal ring
  { key: 'parrySpear', mod: pfx.spinSlash, opts: { palette: SPEAR_TEAL.slice(1), sparks: TEAL_SPARKS, radius: 62 }, size: [220, 110], origin: [110, 88], pivot: [0, -17], t0: 0, t1: 0.6, outline: RIM_SOFT, fps: 30, light: 0.45 },
  // ── 주무기별 파갑 일섬 (2박자) ──
  // 도: a glint overhead, then a thick ember arc slams into the floor ahead — cracks, dust, sparks
  { key: 'breakSaber', mod: pfx.heavyCleave, opts: { palette: SABER_INK, stone: INK_DUST }, t0: 0.15, t1: 0.85, outline: RIM_SOFT, fps: 30, light: 0.45, fadeTail: 0.4 },
  // 권: a golden force comes down in a wedge — white slam with rays, a dome of force, a dent with cracks
  { key: 'breakFist', mod: pfx.hammerSmash, opts: { palette: FIST_GOLD, stone: GOLD_DUST }, t0: 0.05, t1: 0.85, outline: RIM_SOFT, fps: 30, light: 0.45, fadeTail: 0.4 },
  // 창: one long teal pierce with a four-point star at the tip (turned to face the target)
  {
    key: 'breakSpear',
    mod: pfx.thrust,
    opts: { palette: SPEAR_TEAL.slice(1), sparks: TEAL_SPARKS, reach: 170 },
    size: [290, 90],
    origin: [24, 68],
    pivot: [9, -20],
    aim: true,
    t0: 0,
    t1: 0.55,
    outline: RIM,
    fps: 30,
    light: 0.45,
  },
  // ── 주무기별 심법 개방 ──
  // 도 劍域: a great crimson ring of sword-qi whirls round the hero
  { key: 'awakenSaber', mod: pfx.spinSlash, opts: { palette: SABER_INK.slice(1), sparks: GOLD_SPARKS, radius: 78 }, size: [260, 130], origin: [130, 104], pivot: [0, -17], t0: 0, t1: 0.7, outline: RIM, fps: 30, light: 0.45 },
  // 권 金剛: the floor flashes and cracks, two golden shock fronts race out
  { key: 'awakenFist', mod: pfx.groundSlam, opts: { palette: FIST_GOLD.slice(1), stone: GOLD_DUST, reach: 110 }, t0: 0, t1: 1.1, outline: RIM, fps: 20, light: 0.45, fadeTail: 0.35 },
  // 창 雷槍: a teal thunder spear strikes down onto the hero (sampled from the instant the bolt lands)
  { key: 'awakenSpear', mod: pfx.lightningStrike, opts: { palette: SPEAR_TEAL, sparks: TEAL_SPARKS }, t0: 0.79, t1: 1.8, outline: RIM, fps: 16, light: 0.45 },
  // ★3 evolutions
  { key: 'freeze', mod: pfx.freeze, opts: { palette: ICE_INK }, t0: 0.35, t1: 1.6, outline: RIM, fps: 24, light: 0.4 },
  { key: 'iceRoot', mod: pfx.iceSpikes, opts: { palette: ICE_INK, reach: 44, height: 30 }, t0: 0.12, t1: 2.0, outline: RIM, fps: 24, light: 0.4, fadeTail: 0.2 },
  // 구천뇌격: sampled from the instant the bolt meets the floor (damage lands on the cast) through its re-strokes
  // until the channel crumbles; the darkening veil before it is left out. The frame is tall (the bolt comes from
  // high up), so it is kept short and sampled at 16 fps, one atlas row (~4 MB) — the lingering scorch is drawn by MartialArtFX.
  { key: 'skyStrike', mod: pfx.lightningStrike, opts: { palette: THUNDER_GOLD, sparks: THUNDER_GOLD_SPARKS }, t0: 0.79, t1: 1.8, outline: RIM, fps: 16, light: 0.45 },
  // 구천뇌격: the storm cloud the bolt falls from — boiling ink billows lit from inside by yellow discharges
  { key: 'thunderCloud', mod: pfx.stormCloud, opts: { palette: THUNDER_GOLD, sparks: THUNDER_GOLD_SPARKS, cloud: STORM_INK, rain: STORM_RAIN }, outline: RIM_SOFT, fps: 20, light: 0.45 },
  // 이십사수매화검법: a flurry of small plum-blade crescents at every angle, finished by one big cut
  { key: 'plumFlurry', mod: pfx.daggerFlurry, opts: { palette: PLUM_BLADE, sparks: PLUM_GLINTS }, t0: 0, t1: 0.9, outline: RIM_SOFT, fps: 30, light: 0.45, centre: true },
  // 현무빙갑: a bubble of ice-blue light round the hero, meridians turning, a sheen sweeping across
  { key: 'iceShield', mod: pfx.divineShield, opts: { palette: ICE_INK, radius: 29 }, outline: RIM_SOFT, fps: 24, light: 0.45 },
  // 혈마강시진: the jiangshi bursts — a void tears open in a crimson ring and blood-smoke boils up (dark-explosion)
  { key: 'bloodBlast', mod: pfx.darkExplosion, opts: { palette: BLOOD_INK }, t0: 1.6, t1: 3.3, fps: 20, light: 0.4, fadeTail: 0.35 },
  // 만천화우: venom splashes up where the needles land and spreads into a hissing jade stain (acid-splash)
  { key: 'venomSplash', mod: pfx.acidSplash, opts: { palette: JADE_INK }, t0: 0.33, t1: 2.4, fps: 20, light: 0.35, fadeTail: 0.35 },
  // current crawling over a struck body: blue for 백보신권's hops, gold for 구천뇌격's chain (electrified, actor-less)
  { key: 'shockBlue', mod: pfx.electrified, opts: { palette: pfx.PAL.electric }, fps: 30, light: 0.45 },
  { key: 'shockGold', mod: pfx.electrified, opts: { palette: THUNDER_GOLD, sparks: THUNDER_GOLD_SPARKS }, fps: 30, light: 0.45 },
  // a heavy landing on the floor — a shock ring, thrown clods and cracks left behind (heavy-landing, actor-less):
  // in blood for 혈마강시진's stomps, in storm ink for the floor 구천뇌격 splits
  { key: 'landBlood', mod: pfx.heavyLanding, opts: { palette: BLOOD_INK.slice(0, 7), stone: '#5a0e12' }, t0: 0.05, t1: 1.45, fps: 24, light: 0.35, fadeTail: 0.3 },
  { key: 'landStorm', mod: pfx.heavyLanding, opts: { palette: STORM_INK, stone: '#3d2606' }, t0: 0.05, t1: 1.45, fps: 24, light: 0.35, fadeTail: 0.3 },
  // 어검술 cast: one brush stroke of ink round the hero where the swords appear (pixelfx-wuxia enso)
  { key: 'enso', mod: wx.enso, fps: 30, light: 0.3 },
  // 백보신권 cast: crescents of compressed air bursting forward off the fist (pixelfx-wuxia qi-punch)
  { key: 'qiPunch', mod: wx.qiPunch, fps: 30, light: 0.45 },
  // 만천화우: a flight of three venom-tipped needles (pixelfx-wuxia venom-needles)
  { key: 'venomNeedles', mod: wx.venomNeedles, outline: RIM_SOFT, fps: 30, light: 0.4 },
  // 어림파진창 ★3: the golden dragon uncoiling out of the spear tip; 0..0.5 s is its intro and 0.5..1 s one
  // seamless ripple, read back with introLoopFrame (pixelfx-wuxia gold-dragon)
  { key: 'goldDragon', mod: wx.goldDragon, t0: 0, t1: 1.0, fps: 24, light: 0.35 },
  // 백보신권·뇌전 ★3: the blue thunder orb bursting out of the last enemy
  // 금의포박쇄: violet shadow arms burst out of a pool under the snared enemy, clench and drag it down —
  // sampled from the splash to just before they sink, stretched over the root's duration
  // 혈마강시진: a crimson hex sigil, its glyphs already lit, flaring and crumbling into embers over the blast
  { key: 'bloodSigil', mod: pfx.hexSigil, opts: { palette: BLOOD_INK }, t0: 1.55, t1: 3.7, outline: RIM, fps: 20, light: 0.45, centre: true },
  // 천잠빙화검 ★3: the finisher ice flowers end in a pop of jade snowflakes
  { key: 'jadeSnowBurst', mod: pfx.snowflakeBurst, opts: { palette: JADE_INK }, t0: 0, t1: 1.9, outline: RIM, fps: 20, light: 0.45, centre: true },
  // 패링 성공: two blades clash in a gold X, a four-point star rings out and gold sparks rain down
  // ── Sectless's own pixelfx effects (src/effects/pixelfx-wuxia) ──
  // 천잠빙화검: a six-petal flower of faceted ice spinning behind a cold sword-qi crescent (projectile loop)
  { key: 'iceFlower', mod: wx.iceFlower, outline: RIM_SOFT, fps: 30, light: 0.4 },
  // 무영쾌검·일섬: a blade-light runs out leaving a dry-brush stroke of ink that parts and dries away
  { key: 'inkLine', mod: wx.inkLine, fps: 30, light: 0.3 },
  // 금의포박쇄: steel chains whirled flat round the hero, a spiked weight on each — baked in two layers (behind /
  // in front of the hero); ★3 적열화 three red-hot strands that glow and smoulder
  { key: 'chainBack', mod: wx.chainWhirl, layer: 'back', fps: 40, light: 0.35 },
  { key: 'chainFront', mod: wx.chainWhirl, layer: 'front', fps: 40, light: 0.35 },
  { key: 'chainHotBack', mod: wx.chainWhirl, opts: { hot: 1, strands: 3, palette: CHAIN_HOT }, layer: 'back', fps: 40, light: 0.45 },
  { key: 'chainHotFront', mod: wx.chainWhirl, opts: { hot: 1, strands: 3, palette: CHAIN_HOT }, layer: 'front', fps: 40, light: 0.45 },
  // 태극혜검진: a taiji seal ringed by the eight trigrams turning on the floor, and a black and a white crescent of
  // sword-qi chasing each other round the hero (two layers); ★3 adds the dashed qi wall and whirled dust
  { key: 'taijiSeal', mod: wx.taijiSeal, layer: 'back', fps: 16, light: 0.3 },
  { key: 'taijiBack', mod: wx.taijiBlades, layer: 'back', fps: 30, light: 0.3 },
  { key: 'taijiFront', mod: wx.taijiBlades, layer: 'front', fps: 30, light: 0.3 },
  { key: 'taijiDustBack', mod: wx.taijiBlades, opts: { dust: 1, sweep: 2.2, width: 13 }, layer: 'back', fps: 30, light: 0.3 },
  { key: 'taijiDustFront', mod: wx.taijiBlades, opts: { dust: 1, sweep: 2.2, width: 13 }, layer: 'front', fps: 30, light: 0.3 },
  // 어검술·묵룡: a slim jian flying point-first on ink qi, its crimson tassel streaming (projectile loop)
  { key: 'flyingSword', mod: wx.flyingSword, fps: 30, light: 0.3 },
  // 어림파진창: a leaf-bladed spear head of gold riding a streak of golden qi (projectile loop)
  { key: 'goldSpear', mod: wx.goldSpear, outline: RIM_SOFT, fps: 30, light: 0.35 },
  // 어검술·무영쾌검 적중: black ink bursts out of the cut — a spiky blot, drops that land as dots, streaks
  { key: 'inkSplat', mod: wx.inkSplat, fps: 30, light: 0.3, centre: false },
  // 현무빙갑: a tortoise shell of frosted ice laid flat under the feet, a cold sheen sweeping its plates
  { key: 'tortoiseShell', mod: wx.tortoiseShell, layer: 'back', fps: 20, light: 0.3 },
  // 풍 속성 적중: the same stroke, short and snapped open almost at once
  { key: 'inkCut', mod: wx.inkLine, opts: { length: 52, width: 6, sweep: 0.04, seed: 9 }, size: [80, 36], origin: [10, 18], t0: 0, t1: 0.75, fps: 30, light: 0.3 },
  { key: 'plasmaBlast', mod: pfx.plasmaExplosion, opts: { accent: pfx.PAL.electric.slice(0, 5), palette: pfx.PAL.electric }, t0: 0.03, t1: 0.75, outline: RIM, fps: 24, light: 0.45, centre: true },
];

const SIM_STEP = 1 / 60;
const MAX_ATLAS = 4096;

interface FxPlayback {
  /** Positioned, faded and (for squashed swings) turned and squashed; the sprite inside holds the frame. */
  holder: Container;
  sprite: Sprite;
  active: boolean;
  fx: BakedFx | null;
  age: number;
  duration: number;
  followPlayer: boolean;
  offX: number;
  offY: number;
  /** Seconds a loop fades out over at its end (negative: the last quarter of its duration). */
  fadeOut: number;
}

export class PixelFxBank {
  private readonly baked = new Map<PixelFxKey, BakedFx>();
  private readonly pool: FxPlayback[] = [];
  private cursor = 0;
  /** Total baked atlas pixels so far (for memory budgeting). */
  public atlasPixels = 0;
  /** Time spent baking so far, in ms. */
  public bakeMs = 0;

  private readonly topLayer: Container;
  private readonly groundLayer: Container;

  /** Effects bloom in `topLayer`; ground effects (fire ring, frost nova) lie in `groundLayer` under the characters. */
  constructor(topLayer: Container, groundLayer: Container, poolSize = 40) {
    this.topLayer = topLayer;
    this.groundLayer = groundLayer;
    for (let i = 0; i < poolSize; i++) {
      const sprite = new Sprite(Texture.EMPTY);
      const holder = new Container();
      holder.addChild(sprite);
      holder.visible = false;
      topLayer.addChild(holder);
      this.pool.push({ holder, sprite, active: false, fx: null, age: 0, duration: 1, followPlayer: false, offX: 0, offY: 0, fadeOut: -1 });
    }
  }

  /**
   * Bakes the given effects now (call when a chapter loads, behind the transition), so the first cast
   * never stalls combat. Effects never prepared are baked on first use.
   */
  public prepare(keys: readonly PixelFxKey[]): void {
    for (let i = 0; i < keys.length; i++) this.get(keys[i]);
  }

  public get(key: PixelFxKey): BakedFx {
    let fx = this.baked.get(key);
    if (!fx) {
      const spec = SPECS.find((s) => s.key === key)!;
      const t0 = performance.now();
      const b = PixelFxBank.bake(spec);
      this.bakeMs += performance.now() - t0;
      this.atlasPixels += b.pixels;
      fx = b.fx;
      this.baked.set(key, fx);
    }
    return fx;
  }

  /** Frame of a looping effect at a given time (projectiles keep their own clocks). */
  public loopFrame(fx: BakedFx, time: number): Texture {
    const n = fx.frames.length;
    let i = Math.floor(time * fx.fps) % n;
    if (i < 0) i += n;
    return fx.frames[i];
  }

  /**
   * Frame of a one-shot baked as an intro followed by a seamless loop (its frames from `loopFrom` seconds to
   * the end repeat): the intro plays once, then the loop part repeats for as long as the caller keeps asking.
   */
  public introLoopFrame(fx: BakedFx, time: number, loopFrom: number): Texture {
    const n = fx.frames.length;
    const from = Math.min(n - 1, Math.round(loopFrom * fx.fps));
    let i = Math.floor(Math.max(0, time) * fx.fps);
    if (i >= n) i = from + ((i - from) % (n - from));
    return fx.frames[i];
  }

  /**
   * Plays an effect once at (x, y): one-shots stretch their frames over `duration`, loops repeat and
   * fade out over the last quarter (or `fadeOut` seconds). `scale` maps native pixels to world pixels.
   * Returns the playback's handle, for stop().
   */
  public play(
    key: PixelFxKey,
    x: number,
    y: number,
    scale: number,
    duration: number,
    rotation = 0,
    flipX = false,
    followPlayer = false,
    playerX = 0,
    playerY = 0,
    onGround = false,
    squash = 1,
    squashAxis = 0,
    fadeOut = -1
  ): number {
    const fx = this.get(key);
    // free slot first; when every slot is busy, the oldest-started one is recycled
    let slot = this.cursor;
    for (let k = 0; k < this.pool.length; k++) {
      const j = (this.cursor + k) % this.pool.length;
      if (!this.pool[j].active) {
        slot = j;
        break;
      }
    }
    const e = this.pool[slot];
    this.cursor = (this.cursor + 1) % this.pool.length;
    e.active = true;
    e.fx = fx;
    e.age = 0;
    e.duration = duration;
    e.fadeOut = fadeOut;
    e.followPlayer = followPlayer;
    e.offX = x - playerX;
    e.offY = y - playerY;
    const sp = e.sprite;
    const h = e.holder;
    const layer = onGround ? this.groundLayer : this.topLayer;
    if (h.parent !== layer) layer.addChild(h);
    sp.texture = fx.frames[0];
    sp.anchor.set(fx.anchorX, fx.anchorY);
    // the holder squashes across `squashAxis` (narrow swings); the sprite takes the rest of the turn
    h.position.set(x, y);
    h.rotation = squashAxis;
    h.scale.set(scale, scale * squash);
    sp.rotation = rotation - squashAxis;
    sp.scale.set(flipX ? -1 : 1, 1);
    h.alpha = 1;
    h.visible = true;
    return slot;
  }

  /** Keeps a playing loop going for `duration` more seconds (if `handle` still plays `key`); false if it ended. */
  public extend(handle: number, key: PixelFxKey, duration: number): boolean {
    const e = this.pool[handle];
    if (!e || !e.active || e.fx !== this.baked.get(key)) return false;
    e.duration = Math.max(e.duration, e.age + duration);
    return true;
  }

  /** Ends a playback early, fading it out over `fade` seconds (if `handle` still plays `key`). */
  public stop(handle: number, key: PixelFxKey, fade = 0.2): void {
    const e = this.pool[handle];
    if (!e || !e.active || e.fx !== this.baked.get(key)) return;
    e.duration = Math.min(e.duration, e.age + fade);
    e.fadeOut = e.fadeOut >= 0 ? Math.min(e.fadeOut, fade) : fade;
  }

  public update(dt: number, playerX: number, playerY: number): void {
    for (let i = 0; i < this.pool.length; i++) {
      const e = this.pool[i];
      if (!e.active) continue;
      e.age += dt;
      const fx = e.fx!;
      if (e.age >= e.duration) {
        e.active = false;
        e.holder.visible = false;
        continue;
      }
      const n = fx.frames.length;
      let f: number;
      if (fx.loop) {
        f = Math.floor(e.age * fx.fps) % n;
        const fadeFrom = e.fadeOut >= 0 ? Math.max(0, e.duration - e.fadeOut) : e.duration * 0.75;
        e.holder.alpha =
          e.age > fadeFrom ? 1 - (e.age - fadeFrom) / (e.duration - fadeFrom) : e.age < 0.1 ? e.age / 0.1 : 1;
      } else {
        f = Math.min(n - 1, Math.floor((e.age / e.duration) * n));
      }
      e.sprite.texture = fx.frames[f];
      if (e.followPlayer) e.holder.position.set(playerX + e.offX, playerY + e.offY);
    }
  }

  public clear(): void {
    for (let i = 0; i < this.pool.length; i++) {
      this.pool[i].active = false;
      this.pool[i].holder.visible = false;
    }
  }

  // ───────────────────────────── baking (start-up only) ─────────────────────────────

  /** Paints a 1px rim of `hex` (at `alpha`) into the transparent pixels bordering solid ones. */
  private static outline(d: Uint8ClampedArray, w: number, h: number, hex: string, alpha: number, mark: Uint8Array | null): void {
    if (!mark) return;
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    mark.fill(0);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (d[(y * w + x) * 4 + 3] >= 110) continue;
        const solid =
          (x > 0 && d[(y * w + x - 1) * 4 + 3] >= 110) ||
          (x < w - 1 && d[(y * w + x + 1) * 4 + 3] >= 110) ||
          (y > 0 && d[((y - 1) * w + x) * 4 + 3] >= 110) ||
          (y < h - 1 && d[((y + 1) * w + x) * 4 + 3] >= 110);
        if (solid) mark[y * w + x] = 1;
      }
    }
    const a = Math.round(alpha * 255);
    for (let i = 0; i < w * h; i++) {
      if (!mark[i]) continue;
      const j = i * 4;
      if (d[j + 3] >= a) continue;
      d[j] = r;
      d[j + 1] = g;
      d[j + 2] = b;
      d[j + 3] = a;
    }
  }

  private static bake(spec: BakeSpec): { fx: BakedFx; pixels: number } {
    const meta = spec.mod.meta;
    const [w, h] = spec.size ?? meta.size;
    const [ox, oy] = spec.origin ?? meta.origin;
    const frame = pfx.createFrame(w, h);
    const inst = pfx.createFx(spec.mod, { ...(spec.opts ?? {}), x: ox, y: oy, actor: false });
    const D = meta.duration;
    const loop = meta.loop;

    // advance to the start of the window: loops run one full period first so their particles settle
    const start = loop ? D : (spec.t0 ?? 0);
    const end = loop ? D * 2 : Math.min(D, spec.t1 ?? D);
    let t = 0;
    while (t + SIM_STEP <= start) {
      inst.update(SIM_STEP);
      t += SIM_STEP;
    }
    if (start > t) {
      inst.update(start - t);
      t = start;
    }

    const count = Math.max(1, Math.round((end - start) * spec.fps));
    const step = (end - start) / count;
    const images: ImageData[] = [];
    let minX = w;
    let minY = h;
    let maxX = -1;
    let maxY = -1;
    const px = ox + (spec.pivot?.[0] ?? 0);
    const py = oy + (spec.pivot?.[1] ?? 0);
    let sumX = 0;
    let sumY = 0;
    const rim = spec.outline ? new Uint8Array(w * h) : null;
    const fadeFrom = !loop && spec.fadeTail ? Math.floor(count * (1 - spec.fadeTail)) : count;
    for (let i = 0; i < count; i++) {
      pfx.clearFrame(frame);
      inst.draw(frame, spec.layer);
      const img = new ImageData(w, h);
      pfx.composite(frame, img.data, null, spec.light);
      const d = img.data;
      if (spec.outline) PixelFxBank.outline(d, w, h, spec.outline[0], spec.outline[1], rim);
      if (fadeFrom < count && i >= fadeFrom) {
        const k = (count - i) / (count - fadeFrom + 1);
        for (let j = 3; j < d.length; j += 4) d[j] = d[j] * k;
      }
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const a = d[(y * w + x) * 4 + 3];
          if (a > 8) {
            if (spec.aim) {
              sumX += (x - px) * a;
              sumY += (y - py) * a;
            }
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }
      images.push(img);
      inst.update(step);
    }
    if (maxX < 0) {
      minX = 0;
      minY = 0;
      maxX = 1;
      maxY = 1;
    }
    // pad one pixel so nearest-neighbour edges never bleed between atlas cells
    minX = Math.max(0, minX - 1);
    minY = Math.max(0, minY - 1);
    maxX = Math.min(w - 1, maxX + 1);
    maxY = Math.min(h - 1, maxY + 1);
    const cw = maxX - minX + 1;
    const ch = maxY - minY + 1;
    const cols = Math.max(1, Math.min(count, Math.floor(MAX_ATLAS / cw)));
    const rows = Math.ceil(count / cols);
    const atlas = document.createElement('canvas');
    atlas.width = cols * cw;
    atlas.height = rows * ch;
    const actx = atlas.getContext('2d')!;
    for (let i = 0; i < count; i++) {
      const cx = (i % cols) * cw;
      const cy = Math.floor(i / cols) * ch;
      actx.putImageData(images[i], cx - minX, cy - minY, minX, minY, cw, ch);
    }

    const source = Texture.from(atlas).source;
    source.scaleMode = 'nearest';
    const frames: Texture[] = [];
    for (let i = 0; i < count; i++) {
      frames.push(
        new Texture({ source, frame: new Rectangle((i % cols) * cw, Math.floor(i / cols) * ch, cw, ch) })
      );
    }
    const ax = spec.centre ? 0.5 : (px - minX) / cw;
    const ay = spec.centre ? 0.5 : (py - minY) / ch;
    return {
      fx: { frames, fps: spec.fps * (spec.rate ?? 1), loop, anchorX: ax, anchorY: ay, width: cw, aimAngle: spec.aim ? Math.atan2(sumY, sumX) : 0 },
      pixels: atlas.width * atlas.height,
    };
  }
}
