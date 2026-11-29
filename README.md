# 혈검행 (血劍行: Ink & Blade)

> **한지(韓紙) 위에 흩뿌려지는 먹물과 주홍빛 혈검기(血劍氣)**  
> 외부 이미지·오디오 리소스 파일 없이 **100% 프로시저럴 캔버스 텍스처(PixiJS v8)**와 **신디사이저 효과음(`zzfx`)**만으로 구현한 60FPS 탑다운 무협 탄막·액션 로그라이크입니다.

---

## 주요 특징 (Key Features)

1. **Zero-Asset 프로시저럴 수묵화 비주얼 & 사운드**
   - `TextureFactory`: 런타임 Canvas 2D API를 통해 한지 섬유 질감, 먹물 파편, 초승달 검기 텍스처를 즉석 생성합니다.
   - `InkParticlePool` & `SwordTrail`: 적 타격 시 뿜어져 나오는 먹물과 혈흔이 한지 바닥에 영구적인 데칼(Decal)로 스며들며, 붓터치 스타일의 검기 궤적을 그립니다.
   - `SoundSynth`: `zzfx` 기반으로 검기 베기, 타격음, 경공 바람 소리, 심안 개안 종소리, 엽전 소리를 실시간 합성합니다.

2. **60FPS Zero-GC 코어 아키텍처**
   - `GameLoop`: Fixed Timestep(60Hz) 물리 시뮬레이션과 강타 역경직(Hit-stop), 심안 슬로우모션(Time-scale)을 제어합니다.
   - `SpatialHashGrid`: 사전 할당된 `Int32Array` 평면 배열을 사용해 프레임 루프 내 가비지 컬렉션(GC)을 일으키지 않고 수백 명의 사파 적군 충돌을 처리합니다.
   - 렌더링(PixiJS v8)과 전투 외 UI(React 19 + Zustand)를 완벽히 분리해 60FPS를 유지합니다.

3. **무협 액션 전투 시스템**
   - **주무기 3종 수동 발도:** 혈영검법(血影劍法), 패왕광도(霸王狂刀), 추혼비도(追魂飛刀)를 실시간 교체(`[1]`, `[2]`, `[3]`)하며 마우스로 방향을 조준해 검기를 날립니다.
   - **경공(輕功) & 0.15초 흘리기(心眼開眼 / Just Dodge):** 적의 붉은 공격 예고선(`TELEGRAPH`)이 실행되는 순간 경공(`Space`)으로 흘려내면 시간이 느려지고 내공이 100% 회복되며 다음 일격이 **강화 발도술**로 적을 분쇄합니다.
   - **오행 상생 연쇄 폭발 (`SynergyResolver`):**
     - **화(火) + 풍(風) = 화풍폭(火風爆)** 대화염 폭풍 폭발
     - **빙(氷) + 뇌(雷) = 빙뇌쇄(氷雷碎)** 빙결 둔화 및 연쇄 파쇄 폭발
   - **잔월객잔(殘月客棧) 3성 자동 합성 & 심법 증강:** 매 장(Wave) 돌파 후 객잔에서 3택 1 심법을 수련하고, 동일한 무공 비급을 모아 **자동 2성(★★)·3성(★★★)** 진결로 승급시킵니다.

---

## 조작법 (Controls)

| 입력 | 동작 |
| :--- | :--- |
| **`W` `A` `S` `D` / 방향키** | 검객 이동 |
| **마우스 이동** | 검기 발출 방향 조준 |
| **마우스 좌클릭 (유지 가능)** | 주무기 검기 베기 |
| **`Space`** | 경공(대시) 및 **0.15초 적 공격 흘리기(심안 반격)** |
| **`1` / `2` / `3`** | 주무기 실시간 교체 (혈영검법 / 패왕광도 / 추혼비도) |

---

## 디렉터리 구조 (Directory Structure)

```text
blood-blade/
├── AGENT.md                         # AI 에이전트 마스터 GDD 및 아키텍처 가이드
├── CLAUDE.md                        # Claude Code 및 에이전트 컨텍스트 문서
├── .agent/
│   ├── rules/
│   │   └── wuxia-engine-rules.md    # Zero-GC, 오브젝트 풀링, PixiJS v8 코딩 규칙
│   └── workflows/
│       └── add-martial-art.md       # 신규 무공/시너지 추가 표준 절차
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
└── src/
    ├── main.tsx                     # React 루트 & PixiJS Canvas 마운트
    ├── App.tsx                      # HUD + TavernOverlay + GameCanvas 통합 레이아웃
    ├── core/                        # [순수 TS] 렌더링 비의존 코어 엔진
    │   ├── GameLoop.ts              # Fixed Timestep & Hit-stop(역경직) 제어
    │   ├── SpatialHashGrid.ts       # 제로-할당(Zero-Allocation) 공간 분할 충돌 그리드
    │   ├── Collision.ts             # 부채꼴(검기)·선분-원 정밀 충돌 판정
    │   └── TextureFactory.ts        # 한지 질감·먹물 방울·검기 프로시저럴 텍스처 생성
    ├── systems/                     # [순수 TS] 게임플레이 규칙 실행기
    │   ├── PlayerController.ts      # WASD 이동, 경공(대시), 0.15초 흘리기(Just Dodge) 판정
    │   ├── WeaponSystem.ts          # 주무기 3종(수동) + 보조 무공 9종(자동) 쿨다운·발사기
    │   ├── SynergyResolver.ts       # 화·풍·빙·뇌 상생 연쇄 폭발 판정기
    │   ├── EnemyAI.ts               # 4단계 상태 머신(CHASE→TELEGRAPH→EXECUTE→RECOVER) & 보스 AI
    │   └── WaveSpawner.ts           # 1~12웨이브 아레나 외곽 군집 스포너
    ├── effects/                     # [PixiJS v8] 수묵·검기 비주얼 연출
    │   ├── InkParticlePool.ts       # 오브젝트 풀링 먹물 파편 & 바닥 얼룩 연출
    │   ├── SwordTrail.ts            # 동적 붓터치 검기 궤적
    │   └── SoundSynth.ts            # zzfx 기반 프로시저럴 타격음·검기 효과음
    ├── data/                        # [상수 테이블] 밸런싱 데이터
    │   ├── martialArts.ts           # 주무기 3종, 보조 무공 9종, 오행 시너지 룰
    │   ├── enemies.ts               # 사파 적군 6종 및 보스 2종(사파 좌호법·천마혈존) 스펙
    │   ├── waves.ts                 # 12웨이브 스폰 배분 및 체력 스케일링 테이블
    │   └── augments.ts              # 심법 증강 및 객잔 상점 단가 풀
    ├── store/                       # [Zustand] 상태 관리
    │   └── useGameStore.ts          # 엽전, 무공 슬롯, 자동 3성 합성, 3택 1 증강 스토어
    └── ui/                          # [HTML/CSS] 전투 외 인터페이스
        ├── CombatHUD.tsx            # 상단 웨이브 타이머, 체력·진기 게이지, 보스 체력바
        ├── TavernOverlay.tsx        # 웨이브 종료 후 객잔 상점 & 운기조식 오버레이
        └── tavern.css               # 한지·먹물·주홍 인장 스타일 시트
```

---

## 시작하기 (Getting Started)

### 1. 의존성 설치 및 개발 서버 실행
```bash
npm install
npm run dev
```

### 2. 타입 검사 및 프로덕션 빌드
```bash
npm run typecheck
npm run build
npm run preview
```

---

## 배포 (Deployment)

본 저장소는 GitHub Actions(`.github/workflows/deploy.yml`)를 통해 `main` 브랜치에 푸시될 때 자동으로 프로덕션 번들을 빌드하고 **GitHub Pages**로 배포되도록 구성되어 있습니다.