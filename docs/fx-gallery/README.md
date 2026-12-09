# 무공·공격 FX 갤러리

전투 화면에서 보이는 모든 무공과 공격 이펙트를 한 장씩 캡처하고, 각각이 **어디서 어떤 방식으로** 그려지는지 정리한 문서입니다.

- **캡처 방법:** 개발용 미리보기 페이지 `fx-preview.html`(`src/fxPreview.ts`)에서 실제 게임과 같은 FX 클래스와 같은 호출 순서로 장면을 재생했습니다.
  - Playwright로 시간대별 3컷을 찍었습니다. 배율은 0.85입니다.
  - 적은 실제 `EnemyAnimator` 스프라이트 5종(혈교 졸개 · 흑풍 살수 · 철갑 역졸 · 만독궁수 · 혈마 주술사)입니다. 이펙트가 맞으면 게임과 같이 흰 피격 섬광과 움찔 프레임이 나옵니다.
- **나오지 않는 것:** 화면 흔들림, 역경직, DOM 연출(破招 섬광, 심법 개방 붓글씨 인장, 배너), 사운드, 진동.
- **스트립 읽는 법:** 왼쪽에서 오른쪽으로 시간이 흐릅니다. 각 표의 `컷 시각`은 시전 직후부터 잰 초입니다.

## 렌더링 계층 한눈에 보기

| 계층 | 파일 | 그리는 방식 | 주요 용도 |
|---|---|---|---|
| pixelfx 아틀라스 | `src/effects/PixelFxBank.ts` | MIT 라이브러리 pixelfx(`src/vendor/pixelfx`)를 시작 시 한 번 시뮬레이션해 캔버스 아틀라스로 굽습니다. 이후에는 풀링된 스프라이트로 프레임만 넘깁니다. | 주무기 베기 호, 무기별 패링·파갑 일섬·심법 개방, 피격 스파크, 시너지 폭발, 매화 칼날 무리, 먹구름·황금 벼락, 얼음 방어막, 혈인·눈꽃 |
| 무협 전용 pixelfx 효과 | `src/effects/pixelfx-wuxia/*.js` | pixelfx 작성 규약(`draw`/`create` + `meta`, `fit` 팔레트, 결정적 난수)으로 직접 만든 효과 13종. `PixelFxBank`가 라이브러리 효과와 똑같이 굽습니다. | 얼음꽃 검기(`ice-flower`), 먹선 일섬(`ink-line`), 먹 튀김(`ink-splat`), 회전 철쇄(`chain-whirl`), 태극 바닥 진(`taiji-seal`)·흑백 검기(`taiji-blades`), 비검(`flying-sword`), 황금 창기(`gold-spear`), 거북 등껍질 빙갑(`tortoise-shell`), 원상(`enso`), 권풍(`qi-punch`), 독침(`venom-needles`), 황금 용(`gold-dragon`) |
| 수묵 버스트·파티클 | `src/effects/MartialArtFX.ts` | `Graphics`로 직접 그리는 버스트 슬롯(`B_*`)과 6종 파티클 텍스처(`TEX_GLOW/SHARD/SNOW/INK/PETAL/BLOSSOM`) 풀. 직접 그리는 것은 모두 2px 격자의 정사각 셀로 래스터화하고 초당 20프레임으로 끊어 그려 픽셀 스프라이트와 결을 맞춥니다(`PXC` · `PX_FPS`) | 시전 섬광, 연쇄 번개(`CHAIN`), 태극 ★3 먹 파문, 파티클(불티·꽃잎·서리), 상태이상 |
| 혈천파쇄권 픽셀 베이커 | `src/effects/PalmFxPainter.ts` | 자체 픽셀아트 아틀라스 | 날아가는 핏빛 권기, 장인(掌印) 장판, 착탄 |
| 백보신권 · 혈마강시진 픽셀 베이커 | `src/effects/FistFxPainter.ts` · `src/effects/JiangshiFxPainter.ts` | 작은 픽셀 그리드를 도형으로 칠해 굽고 nearest로 확대 | 날아가는 주먹, 뛰어드는 핏빛 강시 |
| 심법 개방 먹 기류 | `src/effects/OverdriveFX.ts` | 캔버스로 구운 먹 연기 텍스처 1종 + 16칸 스프라이트 풀 | 심법 개방 5초 동안 주인공 주위 기류 |
| 검기 궤적 | `src/effects/SwordTrail.ts` | `Graphics` 부채꼴 붓선 | 보스 진법 고리, pixelfx가 없는 베기의 대체 궤적 |
| 먹물 파편 | `src/effects/InkParticlePool.ts` | 풀링 먹방울 + 바닥 얼룩 | 피격 혈흔, 패링·시너지 먹 비산 |

- 모든 텍스처는 코드로 생성합니다. 이미지 파일은 쓰지 않습니다.
- pixelfx 이펙트는 어두운 화면용으로 만들어진 것이라, 한지 위에서 보이도록 먹색 1px 테두리(`RIM`)를 두르고 진영 먹빛 팔레트로 다시 칠해 굽습니다.
- 장 시작 시 `MartialArtFX.prepare()`가 장착한 무공에 필요한 키만 미리 굽습니다.

## 목차

1. [주무기 3연타](#1-주무기-3연타)
2. [패링 · 파갑 일섬 · 심법 개방](#2-패링--파갑-일섬--심법-개방)
3. [보조 무공 13종](#3-보조-무공-13종)
4. [오행 상생 시너지 4종](#4-오행-상생-시너지-4종)
5. [문파 융합 10종](#5-문파-융합-10종)
6. [피격 스파크 · 상태이상](#6-피격-스파크--상태이상)
7. [정리하다 발견한 것](#7-정리하다-발견한-것)
8. [다시 찍는 법](#8-다시-찍는-법)

---

## 1. 주무기 3연타

- **흐름:** `WeaponSystem.primarySwing` → `SlashVisualEvent(PRIMARY)` → `App.handleSlashVisual` → `MartialArtFX.spawnSlash`
- **베기 호:** pixelfx 근접 이펙트를 무기 사거리에 맞춰 늘리고 조준 방향으로 돌립니다.
  - `squash`로 호를 판정 원뿔 폭에 맞게 좁힙니다.
  - 2타는 반대 방향으로 휘두르도록 좌우 반전합니다.
  - 3타 마무리는 크기 ×1.12입니다.
- **적중 시:**
  - 일반 적중은 `hitSpark`, 마무리·치명타는 `critHit`이 납니다.
  - `InkParticlePool`이 피 6방울과 먹 4방울을 튀기고 바닥에 얼룩을 남깁니다.

| 무기 | pixelfx 키 (원본) | 팔레트 | 고유 연출 |
|---|---|---|---|
| 도 · 패왕광도 | `slashHeavy` (melee/sword-slash, r 92) | 먹 → 주홍 → 살구빛 | 넓은 초승달 호 (`squash 0.6`) |
| 권 · 금강나한권 | `punchBlood` (melee/thrust, reach 64) | `PAL.blood` | 짧은 권풍 찌르기, 3타 끝에 `critHit` 폭발 |
| 창 · 탈명십삼창 | `thrustSteel` (melee/thrust, reach 128) | `PAL.ice` (강철 청백) | 가늘고 긴 직선 찌르기 |

각 스트립은 1타 · 2타 · 3타이고, 컷마다 휘두른 뒤 0.08초 시점입니다.

**도**
![도 3연타](img/primary_saber.webp)

**권**
![권 3연타](img/primary_fist.webp)

**창**
![창 3연타](img/primary_spear.webp)

---

## 2. 패링 · 파갑 일섬 · 심법 개방

무기마다 패링 · 파갑 일섬 · 심법 개방을 서로 다른 pixelfx 모듈로 굽습니다. 팔레트는 도 주홍 먹(`SABER_INK`), 권 금빛(`FIST_GOLD`), 창 청록(`SPEAR_TEAL`)입니다. 장 시작 시 `MartialArtFX.prepareWeapon()`이 장착한 주무기의 3종만 미리 굽습니다.

| | 도 | 권 | 창 |
|---|---|---|---|
| 패링 | `melee/double-slash` X자 이중 베기 | `impacts/shield-block` 금강 방벽 | `melee/spin-slash` 360° 회전 |
| 파갑 일섬 | `melee/heavy-cleave` 내려찍기 + 먹 흙먼지 | `melee/hammer-smash` 철퇴 강타 + 금빛 흙먼지 | `melee/thrust` 관통 찌르기 + 창끝 `critHit` |
| 심법 개방 | `melee/spin-slash` 대형 회전 베기 | `impacts/ground-slam` 지면 충격파 | `lightning/lightning-strike` 낙뢰 |

### 1박자 · 패링 성공 (컷 시각 0.04 / 0.14 / 0.32초)

`App.handleSlashVisual(COUNTER)`와 `App.handleJustDodge`가 아래를 재생합니다.

1. `MartialArtFX.spawnWeaponParry`: 무기별 패링 pixelfx. 주인공을 따라 움직이고, 왼쪽을 보면 좌우 반전합니다.
2. `InkParticlePool`: 금빛 24방울과 주홍 12방울이 사방으로 튑니다(얼룩 없음).
3. 화면에 안 나오는 것: DOM `破招` 섬광, 역경직 0.075초, 카메라 흔들림, 진동

| 도 | 권 | 창 |
|---|---|---|
| ![](img/parry_saber.webp) | ![](img/parry_fist.webp) | ![](img/parry_spear.webp) |

### 2박자 · 파갑 일섬 (컷 시각 0.06 / 0.2 / 0.4초)

`App.handleSlashVisual(ARMOR_BREAK)`가 아래를 재생합니다.

- `MartialArtFX.spawnArmorBreak`: 무기별 마무리 pixelfx
  - 도·권: 사거리의 45% 지점에 내려찍습니다. 크기는 사거리에 맞춰 늘어납니다. 흙먼지는 한지에 묻히지 않을 만큼만 옅게 굽고, 마지막 40% 프레임은 서서히 사라집니다(`fadeTail`).
  - 창: 바라보는 방향으로 사거리 끝까지 찌르고, 창끝에서 `critHit`이 터집니다.
- 주홍 먹 비산 16방울
- 적중한 적마다 `critHit`
- 첫 발동 시 배너가 뜹니다(DOM, 캡처되지 않음).

| 도 | 권 |
|---|---|
| ![](img/armorbreak_saber.webp) | ![](img/armorbreak_fist.webp) |

창은 사거리가 480px이라 다른 장면보다 넓게 찍었습니다.

![](img/armorbreak_spear.webp)

### 심법 개방 (컷 시각 0.1 / 0.35 / 1.2초)

- **발동:** `MartialArtFX.spawnAwaken`이 무기별 개방 pixelfx를 주인공 위치에 재생합니다. 붓글씨 인장 `劍域/金剛/雷槍`은 DOM이라 캡처되지 않습니다.
- **5초 동안:**
  - `WeaponSystem`이 0.095초마다 `AURA` 베기를 냅니다.
  - App은 이를 주무기 pixelfx 호(반경 ×0.92)로 그립니다.
  - `OverdriveFX.update`가 0.06초마다 주인공 주위에 먹 연기를 뿌립니다.

| 도 · 劍域 | 권 · 金剛 | 창 · 雷槍 |
|---|---|---|
| ![](img/overdrive_saber.webp) | ![](img/overdrive_fist.webp) | ![](img/overdrive_spear.webp) |

---

## 3. 보조 무공 13종

- **흐름:** `WeaponSystem`의 시전 이벤트는 `MartialArtFX.spawnCast`(시전 순간)로 갑니다.
- **투사체:** 매 프레임 `MartialArtFX.update`가 `ProjectileRenderView`를 그립니다.
- **부가 이펙트:** ★3 효과와 착탄은 `EffectVisualEvent` → `spawnEffect`로 그립니다.
- 각 무공마다 위가 ★1, 아래가 ★3입니다.

### 구파일방 (금빛)

#### 이십사수매화검법 · 화 · `FINISHER_BURST` / `FLAME_LOTUS` (0.1 / 0.4 / 0.9초)

- 주무기 3타 마무리에서만 발동합니다.
- 시전하면 pixelfx `plumFlurry`(`dagger-flurry`, 짙은 매화 홍색 `PLUM_BLADE`)가 그 자리에 스물네 갈래 매화 칼날을 사방으로 긋고 큰 일격으로 마무리합니다. 칼날마다 꽃잎이 찢겨 흩날립니다.
- 이어서 `spawnEffect('PLUM')`이 분홍 섬광을 터뜨리고 꽃잎(`TEX_PETAL`)과 매화(`TEX_BLOSSOM`) 꽃보라를 날립니다.
- ★3: 칼날 무리가 더 크고 꽃잎이 늘며, 0.25초 뒤 범위 ×1.25로 직각으로 다시 긋는 메아리가 따라옵니다.

![](img/plum_s1.webp)
![](img/plum_s3.webp)

#### 태극혜검진 · 풍 · `AURA` / `WHIRLWIND` (0.2 / 0.6 / 1.2초)

- 발밑에 pixelfx-wuxia `taijiSeal`(태극 + 팔괘, 원근 압축 0.6)이 천천히 돌고, 그 위로 `taijiBack`/`taijiFront`(흑백 검기 초승달 두 개)가 몸 뒤·앞 레이어로 나뉘어 쫓고 쫓깁니다.
- 오라가 다시 시전되면 새로 띄우지 않고 재생 핸들을 `PixelFxBank.extend`로 늘려 끊김 없이 이어집니다. 끝날 때는 0.3초 페이드아웃합니다.
- ★3 기류막: `taijiDustBack`/`taijiDustFront`가 점선 기류 벽과 뜯겨 나온 흙먼지 원반을 함께 돌립니다. 적 탄을 삼키면 그 자리에 `B_RIPPLE` 픽셀 먹 파문(셀 고리 두 겹, 디더링으로 사라짐)이 생깁니다(`DEFLECT`).

![](img/taiji_s1.webp)
![](img/taiji_s3.webp)

#### 구천뇌격 · 뇌 · `SKY_STRIKE` / `LIGHTNING_BOLT` (0.05 / 0.2 / 0.5초)

- `spawnEffect('SKY_BOLT')`가 재생됩니다.
  - 먼저 pixelfx `thunderCloud`(`storm-cloud`, 먹구름 `STORM_INK`)가 대상 위에 몰려듭니다.
  - 구름에서 pixelfx `skyStrike`(`lightning-strike`, 황금 `THUNDER_GOLD`)가 내리꽂히고, 그 아래 바닥이 pixelfx `landStorm`(`impacts/heavy-landing`, 먹구름 `STORM_INK`)으로 충격파 고리와 흙덩이를 튀기며 갈라지고, 불티가 남습니다.
- ★3: 주변 적에게 황금 연쇄 번개(`CHAIN` look 0 + 황금 `zapHit`)가 갈라지고(어두운 테두리·황금 몸통·흰 심의 픽셀 셀 번개, 초당 20번 다시 내리침), 맞은 적 몸에 pixelfx `shockGold`(`lightning/electrified`, 황금) 전류가 흐릅니다.

![](img/sky_s1.webp)
![](img/sky_s3.webp)

#### 백보신권·뇌전 · 뇌 · `CHAIN` / `THUNDER_ORB` (0.06 / 0.13 / 0.25초)

- 시전하면 주먹 끝에서 pixelfx-wuxia `qiPunch`가 터집니다: 관절 위 섬광, 앞으로 퍼지는 압축 공기 초승달 두 겹, 바람줄, 가장자리에 튀는 전류.
- 첫 적에게는 `FistFxPainter`로 구운 픽셀아트 주먹(손등·네 손가락·엄지·금빛 손목 감개)이 푸른 기운과 잔상 3개를 끌며 날아갑니다(`B_FIST`). 맞히는 순간 그 자리에서 `qiPunch`가 한 번 더(×1.35) 적을 꿰뚫고 터집니다.
- 이후 적들 사이를 푸른 픽셀 번개가 연쇄로 건너뛰고(`CHAIN` look 1/2, 가지 1개, 사라지며 가늘어짐), 맞은 적 몸에는 pixelfx `shockBlue`(`lightning/electrified`, 푸른 `PAL.electric`) 전류가 흐릅니다.
- ★3: 마지막 적에서 pixelfx `plasmaBlast`(explosions/plasma-explosion, electric) 폭발이 납니다.

![](img/fist_s1.webp)
![](img/fist_s3.webp)

### 혈천교 (주홍)

#### 혈천파쇄권 · 화 · `LOB_POOL` / `FIREBALL` (0.2 / 0.6 / 1.4초)

- 시전하면 손바닥에서 핏빛 기운이 흩어집니다.
- 투사체는 `PalmFxPainter` 픽셀아트 핏빛 권기로, 포물선을 그리며 그림자와 잔상이 따라갑니다.
- 착탄하면 `B_PALM_FLASH` 장인 충격파 + `B_POOL` 혈기 장판(8방향 장인)이 생기고, 장판은 0.4초마다 `POOL_TICK` 혈무를 피웁니다.
- ★3: 핏빛 권기 여러 발이 시차를 두고 떨어집니다.

![](img/palm_s1.webp)
![](img/palm_s3.webp)

#### 어검술·묵룡 · 무 · `ORBIT_SWORDS` / `INK_SWORD` (0.2 / 1.4 / 1.75초)

- 시전하면 주인공 발밑(바닥 레이어)에 pixelfx-wuxia `enso`가 원상(圓相)을 한 붓으로 긋습니다: 눌러 들어가 굵어졌다가 갈필로 들리며 먹방울을 튀기고, 붓이 처음 닿은 자리에 주홍 낙관이 찍힌 뒤 말라 부서집니다.
- 먹 비검은 pixelfx-wuxia `flyingSword`(검날·코등이·자루머리·주홍 술, 먹 기류)입니다. 주인공 둘레를 한 바퀴(5.2rad/s × 1.25초) 돈 뒤, 공전 접선 방향으로 빠져나가며 0.42초 동안 가장 가까운 적 쪽으로 휘어 가속합니다.
- 적중하면 pixelfx-wuxia `inkSplat` 먹 튀김이 납니다.

![](img/swords_s1.webp)
![](img/swords_s3.webp)

#### 혈마강시진 · 화 · `CORPSE_SEAL` / `BLOOD_SEAL` (0.35 / 0.95 / 1.95초)

- 시전하면 주인공 앞 바닥에 pixelfx `bloodSigil` 혈인이 빛나고 혈무가 피어오르며, `JiangshiFxPainter`로 구운 픽셀 강시(관모·부적·핏빛 관복·앞으로 뻗은 팔)가 솟아오릅니다.
- 강시는 가장 가까운 적에게 깡총 뛰어들고(포물선 높이, 착지 때 찌그러짐, 그림자), 착지마다 `STOMP` → pixelfx `landBlood`(`impacts/heavy-landing`, 핏빛 `BLOOD_INK`) 충격파 고리·흙덩이·바닥 균열과 핏방울이 튑니다.
- 마지막 착지 뒤 `triggerBlast` → `BLOOD_SEAL`: pixelfx `bloodBlast`(`shadow/dark-explosion`, 핏빛 `BLOOD_INK`)로 강시가 검은 구체로 오그라들었다가 터지며 핏빛 연기가 끓어오르고, 혈인 부적이 함께 빛납니다. 시체 패시브 폭발도 이 연출을 씁니다.
- 뛰어들기: ★1 3회 / ★2 4회 / ★3 5회, 폭발 반경 ★1 110 / ★2 128 / ★3 155px

![](img/corpse_s1.webp)
![](img/corpse_s3.webp)

### 새외무림 (비취)

#### 만천화우 · 화(독) · `DISTINCT_VOLLEY` / `POISON_NEEDLE` (0.15 / 0.45 / 0.9초)

- 시전하면 손목을 튕겨 독침 섬광과 독방울을 하늘로 던집니다.
- 독침은 pixelfx-wuxia `venomNeedles`입니다: 독 묻은 침 세 자루가 초록 독 줄기와 떨어지는 독방울을 끌며, 포물선의 진행 방향으로 기울어 날고 바닥에 그림자가 따라갑니다.
- 첫 독침만 대상에게 꽂히고, 나머지는 그 주변(★1 85px · ★3 110px)에 흩뿌려져 바닥에 떨어집니다. 떨어진 자리 가까이의 적에게 꽂히고, 없으면 독 얼룩만 남깁니다.
- 착탄하면 `VENOM`이 재생됩니다: pixelfx `venomSplash`(`nature/acid-splash`, 비취 `JADE_INK`)가 바닥에 튀어 오른 뒤 지글거리는 독 얼룩으로 번지고, 녹색 독방울이 튑니다.
- ★3(마비): 얼룩이 더 넓고 라임빛 전류가 튑니다.

![](img/volley_s1.webp)
![](img/volley_s3.webp)

#### 현무빙갑 · 빙 · `REACTIVE_NOVA` / `FROST_NOVA` (0.1 / 0.3 / 0.6초)

- 발밑에 pixelfx-wuxia `tortoiseShell`(이음매가 있는 거북 등껍질 얼음 판, 위를 훑는 광택)이 깔리고, pixelfx `frostNova`(`ice/frost-nova`, `ICE_INK`)가 반경까지 얼음 가시 파동을 일으킵니다. 얼음 파편이 함께 튑니다.
- 동시에 pixelfx `iceShield`(`holy/divine-shield`, 얼음 `ICE_INK`) 방어막 거품이 주인공을 감쌉니다.
- ★3: 범위 안 적의 발을 pixelfx `iceRoot`(`ice/ice-spikes`, `ICE_INK`) 얼음 가시가 가두었다가 속박이 풀릴 때 부서지고(`ROOT`), 호신강이 유지되는 3초 내내 `iceShield`와 `tortoiseShell`이 함께 떠 있다가 0.4초 페이드아웃합니다.

![](img/nova_s1.webp)
![](img/nova_s3.webp)

#### 천잠빙화검 · 빙 · `SWING_BLOSSOM` / `FROST_LOTUS` (0.2 / 0.85 / 1.3초)

- 시전하면 발밑에 서리 원진이 퍼지고 3초 검세가 열립니다.
- 검세 동안 주무기를 휘두를 때마다 얼음꽃 검기 3송이(★2 4 · ★3 5)가 몸 주위 사방으로 관통하며 날아갑니다. 매 타마다 조금씩 돌려서 고리가 엇갈립니다.
- 투사체는 pixelfx-wuxia `iceFlower`입니다: 왼쪽 위에서 빛을 받는 6잎 면 분할 얼음꽃 + 1px 테두리, 진행 방향 앞쪽의 초승달 검기, 서리 가루.
- ★3: 0.35초 결빙, 마무리 일격의 얼음꽃은 끝에서 `ORB_BLAST`(x2=2) → pixelfx `jadeSnowBurst` 서리 폭발이 납니다.

![](img/lotus_s1.webp)
![](img/lotus_s3.webp)

### 황실 그림자 (자주)

#### 무영쾌검·일섬 · 풍 · `MOVE_LINE` / `WIND_CRESCENT` (0.12 / 0.25 / 0.45초)

- 시전 섬광은 없고, 발도 반대쪽으로 먹이 튑니다.
- 투사체마다 pixelfx-wuxia `inkLine`을 한 번 재생합니다: 갈필 먹선이 흰 칼빛과 함께 그어지고, 먹방울을 떨구며 가는 실선으로 갈라져 사라집니다.
- 피격하면 pixelfx-wuxia `inkSplat` 먹 튀김과 대상을 가로지르는 짧은 `inkCut` 베인 자국이 납니다.
- ★2는 평행선 2줄, ★3은 사방 십자 4방향(정면만 2줄)입니다.

![](img/line_s1.webp)
![](img/line_s3.webp)

#### 금의포박쇄 · 빙 · `CHAIN_WHIRL` / `IMPERIAL_CHAIN` (0.2 / 0.9 / 2.0초)

- 3.2초 동안 거대한 강철 철쇄 2가닥(★3 3가닥)이 주인공 둘레를 믹서기 날처럼 회전합니다: pixelfx-wuxia `chainWhirl`(40fps).
  - 고리로 이은 강철 사슬 끝에 가시 철추가 달려 있고, 손 높이에서 바닥으로 처지며 뒤로 휘어 있습니다. 철추 뒤로 반투명 속도 잔상, 바닥에 회전 자국이 남습니다.
  - `chainBack`(바닥 레이어)과 `chainFront`(주인공 앞)로 나눠 구워 깊이가 나뉩니다.
- 철추가 앞쪽 바닥을 긁을 때, 적을 후려칠 때(`spawnHit` fx `IMPERIAL_CHAIN`), 적 탄을 쳐낼 때(`DEFLECT` x2=1) 노랑·주황 불꽃이 튑니다.
- ★3 적열화: `chainHotBack`/`chainHotFront`(적열 팔레트 `CHAIN_HOT`, 3가닥)로 바뀌어 사슬이 붉게 달아오르고 불티가 피어오릅니다.

![](img/chain_s1.webp)
![](img/chain_s3.webp)

#### 어림파진창 · 뇌 · `RAPID_VOLLEY` / `CROSSBOW_BOLT` · `GOLD_DRAGON` (0.12 / 0.42 / 0.62초)

- 시전하면 창끝에서 황금 섬광이 터집니다.
- 창기 3발(1·2·3타)이 0.085초 간격으로 조금씩 엇갈려 꿰뚫습니다. pixelfx-wuxia `goldSpear`(잎사귀 창날·황금 기류·술)로 그립니다.
- 적중하면 진행 방향으로 황금 불꽃이 튑니다.
- ★3: 연발 끝에 황금 용(`GOLD_DRAGON`)이 포효하며 나갑니다: pixelfx-wuxia `goldDragon`. 날아간 거리만큼만 창끝에서 몸이 풀려 나오고(그 자리에 금빛 불티 소용돌이), 비늘·흰 배 비늘판·붉은 등지느러미 불꽃·발톱 두 쌍의 몸통이 물결치며, 뿔·붉은 갈기·벌린 턱·긴 수염의 머리가 앞장섭니다.
  - 절반 크기(머리 속도 280px/s)로 그려 ×2로 띄웁니다. 0~0.5초는 몸이 풀려 나오는 도입부, 0.5~1초는 이음매 없는 한 번의 물결이라 `PixelFxBank.introLoopFrame`이 도입부 뒤 그 구간을 반복합니다.

![](img/crossbow_s1.webp)
![](img/crossbow_s3.webp)

---

## 4. 오행 상생 시너지 4종

- **흐름:** `SynergyResolver` → `App.handleSynergyTriggered` → `MartialArtFX.spawnSynergy`
- 모두 pixelfx입니다. 진영색 먹 22방울 비산과 오행상생 배너(DOM)가 함께 나옵니다.
- 컷 시각은 0.1 / 0.35 / 0.7초입니다.

| 시너지 | pixelfx 키 (원본) | 연출 |
|---|---|---|
| 화풍연환 火風連環 (r 150) | `fireRing` (바닥) + `fireTornado` | 불의 고리에서 화염 회오리가 솟습니다. |
| 빙뢰파쇄 氷雷破碎 (r 130) | `iceShatter` + `zapHit` | 대상 자리의 얼음 블록에 금이 가며 번쩍 터지고, 파편이 굴러갑니다. 중심에 전격 매듭이 생깁니다. `ICE_INK` + 진한 남색 테두리(`RIM_STRONG`), 반경 ×2.2 크기 |
| 뇌화폭렬 雷火爆裂 (r 140) | `thunderclap` | 불붙은 천둥 돔이 터집니다. |
| 빙풍한파 氷風寒波 (r 170) | `blizzard` (ice/blizzard-vortex) | 원뿔 방향 앞쪽으로 눈보라 회오리를 던집니다. |

**화풍연환**
![](img/syn_fire_wind_chain.webp)

**빙뢰파쇄**
![](img/syn_ice_thunder_shatter.webp)

**뇌화폭렬**
![](img/syn_thunder_fire_burst.webp)

**빙풍한파**
![](img/syn_ice_wind_blizzard.webp)

---

## 5. 문파 융합 10종

융합은 **전용 이펙트가 없고**, 기존 무공의 투사체와 효과를 추가로 발사해 그 FX를 그대로 재사용합니다. 그래서 위 3장의 이미지 조합이 곧 융합의 모습입니다.

| 융합 | 재료 | 추가로 나오는 FX |
|---|---|---|
| 독화태극진 毒火太極陣 | 혈천파쇄권 + 태극혜검진 | 태극 펄스마다 화상 피격 스파크, 4펄스마다 발밑 소형 `POOL` 장판 |
| 자전매화뇌 紫電梅花雷 | 매화검법 + 구천뇌격 | 매화 폭발 범위의 적에게 `SKY_BOLT` 낙뢰 |
| 천독검우 千毒劍雨 | 어검술 + 만천화우 | 비검 발사 시 좌우 `POISON_NEEDLE` 2발 |
| 뇌광일섬 雷光一閃 | 무영쾌검 + 백보신권 | 일섬 관통 시 푸른 연쇄 번개(`CHAIN` look 2) 3갈래 |
| 빙화호신강 冰火護身罡 | 현무빙갑 + 혈천파쇄권 | 거북 돔과 동시에 발밑 `POOL` 장판 |
| 풍독선풍 風毒旋風 | 만천화우 + 태극혜검진 | 360° 관통 독풍침 6발(`POISON_NEEDLE`, 풍 속성) |
| 뇌쇄참수진 雷鎖斬首陣 | 금의포박쇄 + 어림파진창 | 철쇄에 포박된 적에게 창기·황금 용 적중 시 반경 110px 황금 `THUNDER_ORB` 버스트 |
| 혈화연옥 血火煉獄 | 혈마강시진 + 혈천파쇄권 | 장판 위 처치 시 `BLOOD_SEAL`(혈인 부적 포함) 반경 ×1.6 |
| 자전철쇄검 紫電鐵鎖劍 | 금의포박쇄 + 어검술 | 철쇄가 적을 후려칠 때마다(0.9초 간격) `INK_SWORD` 비검 2자루 |
| 빙화폭풍진 氷花暴風陣 | 천잠빙화검 + 무영쾌검 | 일섬 시전 시 대각 4방향으로 `FROST_LOTUS` 얼음꽃 검기 4송이 |

---

## 6. 피격 스파크 · 상태이상

### 속성별 피격 (`MartialArtFX.spawnHit`, 컷 시각 0.04 / 0.12 / 0.25초)

적 5명에게 왼쪽부터 무속성 · 화 · 빙 · 뇌 · 풍(치명) 순으로 맞혔습니다.

| 속성 | 연출 |
|---|---|
| 무속성 | pixelfx `hitSpark` (치명타는 `critHit`) |
| 화 (내상) | 붉은·금빛 불티 |
| 빙 | 서리 파편(`TEX_SHARD`, 진한 얼음 먹 `ICE_INK_DEEP` · `ICE_BLUE`) |
| 뇌 | pixelfx `zapHit` 황금 전격. 백보신권은 푸른 `shockBlue` 전류 |
| 풍 | pixelfx-wuxia `inkCut` 짧은 먹 베인 자국 |

![](img/hits.webp)

### 상태이상 잔류 연출 (`updateStatusAmbience`, 컷 시각 0.5 / 1.0 / 1.6초)

적 5명에게 왼쪽부터 화상 · 빙결 · 기절 · 화상 · 빙결을 걸었습니다.

- **화상:** 몸이 잿불빛(`BURN_TINT`)으로 물들고 불티가 피어오릅니다(초당 약 16개).
- **빙결:** 몸이 얼음빛(`CHILL_TINT`)으로 식고 진한 얼음 먹색(`ICE_INK_DEEP` · `ICE_BLUE`) 눈송이가 떨어집니다(초당 약 10개).
- **기절:** 기절 프레임으로 비틀거리고, 머리 위에 금빛 픽셀 별 3개가 공전합니다.
- 몸 틴트는 `EnemyAnimator`가 `EnemyAI` 인스턴스의 `statusEffect`를 읽어 입힙니다(피격 섬광 중에는 흰색 유지).

![](img/status.webp)

---

## 7. 정리하다 발견한 것

처음 문서를 만들 때 관찰한 것입니다. 2·3·4번은 이후 고쳤습니다.

1. **구워지지만 쓰이지 않는 pixelfx 키 8개** (`frostNova`·`iceRoot`는 이후 현무빙갑에 씀): `windDisc`, `voltShot`, `leafStormBack`, `leafStormFront`, `frostNova`, `slashCrimson`, `freeze`, `iceRoot`
   - `PixelFxBank.SPECS`에는 있지만 `MartialArtFX`에서 재생하는 곳이 없습니다.
   - 요청될 때만 구워지므로 메모리 손해는 없고, 코드만 남아 있습니다.
2. ~~**불필요하게 구워지는 투사체 아틀라스 3개:**~~ **고침.** `PROJ_PIXEL` 경로, 이를 쓰던 뇌전연환 구슬 연결선, `fireball`·`iceLance`·`voltOrb` 스펙을 제거했습니다.
   - 원래 상태: `PROJ_PIXEL`이 `FLAME_LOTUS → fireball`, `FROST_NOVA → iceLance`, `THUNDER_ORB → voltOrb`를 매핑합니다.
     그런데 이 세 무공은 투사체를 쏘지 않습니다(`FINISHER_BURST` / `REACTIVE_NOVA` / `CHAIN`).
     그래도 `prepare()`가 매화검법·현무빙갑·백보신권을 장착하면 이 아틀라스를 미리 굽습니다. 쓰이지 않는 텍스처 메모리입니다.
3. ~~**패링의 pixelfx `spinCounter` 경로가 실제 게임에서는 실행되지 않습니다.**~~ **고침.** 무기별 패링 FX로 바꾸면서 `spinCounter`·`parryClash` 경로와 `OverdriveFX`의 갈필 패링·파갑·개방 텍스처를 지웠습니다.
4. ~~**빙결 눈송이와 빙뢰파쇄 `iceShatter`가 한지 위에서 잘 보이지 않음**~~ **고침.**
   - 빙결 눈송이와 빙 피격 파편: `FROST_WHITE`(거의 흰색)를 진한 얼음 먹 `ICE_INK_DEEP`(#2c58aa)과 `ICE_BLUE`(#4a89bc)로 바꿨습니다.
   - `iceShatter`: 테두리를 `RIM_STRONG`(#0a0e26, 0.75)으로 진하게 하고, 크기를 반경 ×1.1에서 ×2.2로 키웠습니다. 샘플 구간도 0.5초부터로 당겨서 금 가는 블록이 보입니다.

---

## 8. 다시 찍는 법

```bash
npm run dev -- --port 5174 --strictPort &
node docs/fx-gallery/capture.cjs /tmp/fx-frames            # 전체 44장면 (특정 장면만: 두 번째 인자에 "parry_fist,lotus_s3")
python3 docs/fx-gallery/stitch.py /tmp/fx-frames docs/fx-gallery/img
```

- 장면 정의는 `capture.cjs`의 `scenes`에 있습니다. 기본 캡처 영역은 주인공 주변 440×340이고, 사거리가 긴 장면과 하늘에서 내려오는 장면은 `WIDE`에 따로 넓은 영역을 둡니다(현재 `armorbreak_spear`, `sky_s1`, `sky_s3`). `stitch.py`는 캡처 비율을 그대로 유지합니다.
- 각 장면은 `src/fxPreview.ts`의 `window.__fx.*` 함수를 호출합니다: `primary` `parry` `armorBreak` `overdrive` `chain` `crossbow` `lotus` `corpse` `synergy` `hits` `status` 및 기존 무공 함수
- 브라우저 콘솔에서 `__fx.parry('spear'); __fx.step(0.1)`처럼 직접 재생해 볼 수도 있습니다.
- 필요 환경: Playwright(chromium), Python Pillow(webp 지원)
