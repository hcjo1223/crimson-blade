# 무문 (無門 / Sectless) — Wuxia Engine Rules (v2.5)

## 1. 아키텍처 분리 원칙
- **Core & Data (`src/core/`, `src/data/`)**: 순수 TypeScript로 작성하며 PixiJS, React, Zustand 등 상위 모듈을 import하지 않습니다.
- **Systems (`src/systems/`)**: `core/`와 `data/`만 참조해 게임플레이(플레이어·무공·적 AI·웨이브·전장 기믹 `ArenaGimmickSystem`)를 시뮬레이션하며, React 컴포넌트를 직접 호출하지 않습니다.
- **Effects (`src/effects/`)**: PixiJS v8 렌더링, 프로시저럴 도트/픽셀아트 베이크(`HeroSpritePainter`, `EnemySpritePainter`, `BossSpritePainter`, `PixelFxBank`, `PalmFxPainter`, `ArenaGimmickFX`), 무기별 패링·심법 개방 수묵 연출(`OverdriveFX`), 프로시저럴 오디오(`zzfx`)를 담당합니다.
- **Vendor (`src/vendor/pixelfx/`)**: 외부 MIT 라이브러리 원본 사본이므로 `effects.js`/`.d.ts` 외의 파일은 수정하지 않습니다.
- **UI & Store (`src/ui/`, `src/store/`)**: Zustand를 통해 전투 루프와 상태를 브릿지하며, Ticker 내부에서 매 프레임 React 리렌더링(`setState`)을 유발하지 않습니다.

## 2. Zero-GC & 오브젝트 풀링 규칙
- `update(dt)` 루프 내부에서 `new` 키워드, 배열 리터럴(`[]`), 객체 리터럴(`{}`), 클로저, `.map()`, `.filter()` 등 힙 할당을 유발하는 연산을 금지합니다.
- 파티클(`InkParticlePool`), 적군, 투사체, 이펙트 스프라이트, 전장 기믹 슬롯, 공간 분할 그리드(`SpatialHashGrid`)는 모두 사전 할당된 고정 크기 배열 또는 오브젝트 풀을 재사용합니다.

## 3. 수묵화·픽셀아트 & 주홍 혈흔 비주얼 컨벤션
- 배경은 한지(`#E8DFD1`), 먹물(`#1A1817`), 혈흔/인장(`#B81D13`), 진기/내공(`#2B5B84`, `#D97724`) 톤을 유지합니다.
- **PixiJS 전투 캔버스:** 캐릭터·적·보스·무공 이펙트·지형·전장 기믹 텍스처는 바이너리 이미지를 로드하지 않고(`Assets.load`, `Texture.from(url)` 금지) Canvas 프로시저럴 텍스처·픽셀아트 베이크로 100% 생성합니다.
- **사운드:** `.mp3`, `.wav`, `.ogg` 등 오디오 파일을 추가하지 않고 `zzfx`(`SoundSynth`)로만 합성합니다.
- **React DOM UI 예외:** 타이틀 배경, 전투 HUD 주인공 초상화, 객잔·밀사·기연 초상화, 보스 컷인 일러스트는 `public/` 하위에 두고(신규는 경량 WebP 원칙), 모듈 `import` 없이 `./tavern/...` 형태의 상대 경로 문자열로 참조합니다. 경로 상수는 `src/data/`(`TAVERN_ART`, `TAVERN_EVENTS`, `BOSS_CUTIN_META`)에 모읍니다.
- `docs/concept/*.jpg` 컨셉아트는 참고 전용이며 코드에서 참조하지 않습니다.

## 4. 모바일 우선 (Mobile-First) & 검증
- 모든 UI·HUD·오버레이·연출·성능(60FPS)은 휴대폰 세로 화면(예: 375×812)을 기준으로 먼저 설계하고 검증합니다.
- 좌측 가상 조이스틱·우측 경공/심법 인장 버튼 등 엄지 조작 영역을 가리지 않으며, 키보드/마우스 전용 조작에는 터치 대안을 둡니다.
- 작업 완료 후 반드시 `npm run typecheck` (`tsc --noEmit`) 및 `npm run build`로 오류 0건을 확인합니다.
