const { chromium } = require('playwright');
// 사용: npm run dev -- --port 5174 실행 후 `node docs/fx-gallery/capture.cjs <프레임 폴더> [장면,장면…]`
// → `python3 docs/fx-gallery/stitch.py <프레임 폴더> docs/fx-gallery/img` 로 3컷 스트립(webp) 생성.
// Playwright(chromium)와 Pillow가 필요합니다. 장면은 src/fxPreview.ts 의 window.__fx 함수를 그대로 호출합니다.
const OUT = process.argv[2];
const T = (call, ts) => { const a = [['call', '__fx.reset()'], ['call', call]]; let prev = 0; for (const t of ts) { a.push(['step', +(t - prev).toFixed(3)]); a.push(['shot']); prev = t; } return a; };
const scenes = {};
for (const w of ['saber', 'fist', 'spear']) {
  scenes[`primary_${w}`] = [['call', '__fx.reset()'], ...[0, 1, 2].flatMap((s) => [['call', `__fx.primary('${w}', ${s})`], ['step', 0.08], ['shot'], ['step', 0.35]])];
  scenes[`parry_${w}`] = T(`__fx.parry('${w}')`, [0.04, 0.14, 0.32]);
  scenes[`armorbreak_${w}`] = T(`__fx.armorBreak('${w}')`, [0.06, 0.2, 0.4]);
  scenes[`overdrive_${w}`] = T(`__fx.overdrive('${w}')`, [0.1, 0.35, 1.2]);
}
const aux = {
  plum: [0.1, 0.4, 0.9], taiji: [0.2, 0.6, 1.2], swords: [0.2, 1.4, 1.75], fist: [0.06, 0.13, 0.25], palm: [0.2, 0.6, 1.4],
  volley: [0.15, 0.45, 0.9], nova: [0.1, 0.3, 0.6], sky: [0.05, 0.2, 0.5], line: [0.12, 0.25, 0.45], chain: [0.2, 0.9, 2.0],
  crossbow: [0.12, 0.42, 0.62], corpse: [0.35, 0.95, 1.95], lotus: [0.2, 0.85, 1.3],
};
for (const [k, ts] of Object.entries(aux)) for (const st of [1, 3]) scenes[`${k}_s${st}`] = T(`__fx.${k}(${st})`, ts);
for (const id of ['fire_wind_chain', 'ice_thunder_shatter', 'thunder_fire_burst', 'ice_wind_blizzard']) scenes[`syn_${id}`] = T(`__fx.synergy('${id}')`, [0.1, 0.35, 0.7]);
scenes.hits = T('__fx.hits()', [0.04, 0.12, 0.25]);
// 기본 캡처 영역은 주인공 주변 440×340. 사거리가 긴 장면만 넓게 찍습니다 (창 파갑 일섬 480px).
const CLIP = { x: 120, y: 80, width: 440, height: 340 };
const WIDE = { armorbreak_spear: { x: 200, y: 30, width: 480, height: 400 }, sky_s1: { x: 120, y: 0, width: 440, height: 440 }, sky_s3: { x: 120, y: 0, width: 440, height: 440 } };
scenes.status = T('__fx.status()', [0.5, 1.0, 1.6]);
(async () => {
  const b = await chromium.launch();
  const pg = await b.newPage({ viewport: { width: 680, height: 460 } });
  const errs = [];
  pg.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  pg.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await pg.goto('http://localhost:5174/fx-preview.html?scale=0.85', { waitUntil: 'networkidle' });
  await pg.waitForFunction(() => window.__ready, null, { timeout: 30000 });
  const only = process.argv[3] ? process.argv[3].split(',') : null;
  for (const [name, acts] of Object.entries(scenes)) {
    if (only && !only.includes(name)) continue;
    let n = 0;
    for (const [op, arg] of acts) {
      if (op === 'call') await pg.evaluate(arg);
      else if (op === 'step') await pg.evaluate((t) => window.__fx.step(t), arg);
      else await pg.screenshot({ path: `${OUT}/${name}_${n++}.png`, clip: WIDE[name] ?? CLIP });
    }
  }
  console.log(Object.keys(scenes).length, 'scenes');
  console.log(errs.join('\n') || 'no errors');
  await b.close();
})();
