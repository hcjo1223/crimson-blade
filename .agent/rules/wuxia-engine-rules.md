# 혈검행 (血劍行: Ink & Blade) - Wuxia Engine Rules

## 1. 아키텍처 분리 원칙
- **Core & Systems (`src/core/`, `src/systems/`)**: 순수 TypeScript로 작성하며 React 컴포넌트에 직접 의존하지 않습니다.
- **Effects (`src/effects/`)**: PixiJS v8 객체 및 프로시저럴 오디오(`zzfx`)를 담당합니다.
- **UI & Store (`src/ui/`, `src/store/`)**: Zustand를 통해 초당 60프레임 루프와 비동기적으로 상태를 동기화하며, 매 프레임 React 리렌더링이 일어나지 않도록 주의합니다.

## 2. Zero-GC & 오브젝트 풀링 규칙
- `update(dt)` 루프 내부에서 `new` 키워드, 배열 리터럴(`[]`), 객체 리터럴(`{}`), `.map()`, `.filter()` 등 힙 할당을 유발하는 연산을 금지합니다.
- 파티클(`InkParticlePool`), 적군, 투사체, 공간 분할 그리드(`SpatialHashGrid`)는 모두 사전 할당된 고정 크기 배열 또는 오브젝트 풀을 재사용합니다.

## 3. 수묵화 & 주홍 혈흔 비주얼 컨벤션
- 배경은 한지(`#E8DFD1`), 먹물(`#1A1817`), 혈흔/인장(`#B81D13`), 진기/내공(`#2B5B84`, `#D97724`) 톤을 유지합니다.
- 외부 이미지/오디오 에셋 없이 `TextureFactory`와 `SoundSynth`로 100% 프로시저럴 생성합니다.
