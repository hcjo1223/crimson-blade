# Path of the Blood Blade (혈검행 / 血劍行) — AI Agent Master GDD & Architecture Guide

> **문서 목적:** Antigravity IDE 및 Claude Code CLI가 본 저장소의 기획 의도, 아키텍처 경계, 성능 제약 사항(60FPS / Zero-GC), 밸런스 데이터를 명확히 이해하고 일관된 코드를 생성하도록 안내하는 단일 진실 공급원(Single Source of Truth)입니다.

---

## 1. 프로젝트 개요 (Project Overview)
* **영문 타이틀:** Path of the Blood Blade (`blood-blade`)
* **한글 타이틀:** 혈검행 (血劍行)
* **장르:** 실시간 탑다운 무협 탄막·액션 로그라이크 (Top-Down Wuxia Arena Action Roguelike)
* **플랫폼:** PC 웹 브라우저 (60FPS 타겟, WASD 이동 + 마우스 조준/평타 + 우클릭/Shift/Space 경공)
* **핵심 컨셉:** 외부 이미지·사운드 에셋 없이 **순수 코드(프로시저럴 캔버스 텍스처, `MeshRope`/Graphics 검기 궤적, `zzfx` 신디사이저)**만으로 한지 위의 먹물과 붉은 검기 대비를 구현하는 10분 컷 고밀도 아레나 액션 로그라이크.

---

## 2. 기술 스택 (Tech Stack)
* **Core:** TypeScript (Strict Mode), Vite
* **Rendering:** PixiJS v8 (`MeshRope`, `TilingSprite`, `Graphics`, `Container`)
* **UI & State:** React 19 + Zustand (전투 외 객잔 상점·HUD는 HTML/CSS 오버레이로 분리)
* **Audio:** `zzfx` (프로시저럴 8비트/아케이드 사운드 합성)

---

## 3. 디렉터리 구조 및 레이어 경계 (Architecture Boundaries)
AI 에이전트는 파일을 생성하거나 수정할 때 반드시 아래의 단방향 의존성 규칙을 준수해야 합니다.

```text
blood-blade/
├── AGENT.md                         # [현재 문서] 최상위 프로젝트 컨텍스트 및 작업 지침 (CLAUDE.md와 동일)
├── CLAUDE.md                        # Claude Code 및 에이전트 호환 마스터 컨텍스트
├── .agent/
│   ├── rules/
│   │   └── wuxia-engine-rules.md    # Zero-GC, 오브젝트 풀링, PixiJS v8 코딩 규칙
│   └── workflows/
│       └── add-martial-art.md       # 신규 무공/시너지 추가 표준 절차
└── src/
    ├── core/                        # [순수 TS] React import 금지. 순수 수학·물리·텍스처 팩토리
    │   ├── GameLoop.ts              # Fixed Timestep 및 Hit-stop(역경직) 타이머 제어
    │   ├── SpatialHashGrid.ts       # 제로-할당 공간 분할 해시 그리드
    │   ├── Collision.ts             # 부채꼴(검기)·원형 정밀 충돌 유틸리티
    │   └── TextureFactory.ts        # 런타임 한지·먹물·검기 그라데이션 Canvas 텍스처 생성
    ├── systems/                     # [순수 TS] 게임플레이 규칙 실행기 (core/ 및 data/만 참조)
    │   ├── PlayerController.ts      # WASD 이동, 경공(대시), 0.15초 흘리기(Just Dodge) 판정
    │   ├── WeaponSystem.ts          # 주무기(수동) + 보조 무공 슬롯(자동) 쿨다운 및 투사체 생성
    │   ├── SynergyResolver.ts       # 화·풍·빙·뇌 상생 연쇄 반응 판정기
    │   ├── EnemyAI.ts               # 4단계 상태 머신(CHASE→TELEGRAPH→EXECUTE→RECOVER) & 보스 패턴
    │   └── WaveSpawner.ts           # 1~12웨이브 아레나 외곽 군집 스폰 매니저
    ├── effects/                     # [PixiJS v8] 시각·청각 연출 전담 레이어
    │   ├── InkParticlePool.ts       # 오브젝트 풀링 먹물 파편 & 바닥 잔여 얼룩
    │   ├── SwordTrail.ts            # 동적 베지어/붓터치 검기 궤적
    │   └── SoundSynth.ts            # zzfx 기반 효과음 래퍼
    ├── data/                        # [상수 테이블] 밸런싱 데이터 (로직 포함 금지)
    │   ├── martialArts.ts           # 주무기 3종, 보조 무공 9종, 오행 상생 룰
    │   ├── enemies.ts               # 사파 적군 6종 및 보스 2종 스탯·패턴 파라미터
    │   ├── waves.ts                 # 1~12웨이브 스폰 배분 및 체력 스케일링 테이블
    │   └── augments.ts              # 운기조식(3택 1 심법 증강) 및 상점 무공 단가
    ├── store/                       # [Zustand] 전투-UI 브릿지 상태
    │   └── useGameStore.ts          # 엽전, 보유 무공 슬롯, 자동 3성 합성, 웨이브 페이즈 관리
    └── ui/                          # [React + CSS] 전투 외 오버레이 UI
        ├── CombatHUD.tsx            # 체력바, 진기 게이지, 웨이브 남은 시간, 보스 체력바
        ├── TavernOverlay.tsx        # 웨이브 클리어 후 객잔 상점 & 운기조식 UI
        └── tavern.css               # 한지·먹물·주홍 인장 스타일 시트
```

---

## 4. 핵심 엔지니어링 제약 사항 (Zero-GC & 60FPS Rules)
1. **프레임 루프 내 할당 금지:** `GameLoop.onUpdate(dt)` 및 `onRender()` 내부에서 `new`, 배열 리터럴(`[]`), 객체 리터럴(`{}`), `.map()`, `.filter()`, `.reduce()` 호출을 금지합니다.
2. **오브젝트 풀링 필수:** 적군(`EnemyAI.pool`), 투사체(`WeaponSystem.projectiles`), 먹물·혈흔 파티클(`InkParticlePool`), 검기 궤적(`SwordTrail`), 공간 해시 그리드(`SpatialHashGrid`)는 모두 초기화된 고정 배열을 재사용합니다.
3. **React 리렌더링 격리:** 60FPS 루프와 React HUD 동기화는 `useGameStore.getState().syncCombatHud(...)`를 통해 스로틀링(4프레임 간격 또는 이벤트 발생 시)하여 DOM 병목을 차단합니다.

---

## 5. 게임플레이 메커니즘 요약 (Core Combat & Progression)
* **흘리기 (Just Dodge / 心眼開眼):** 경공(대시) 발동 직후 **0.15초** 이내에 적의 공격 판정에 닿으면 피해를 무시하고 심안 슬로우모션(`0.25x`), 내공 100% 회복, 경공 쿨타임 초기화 및 다음 평타를 **강화 발도술**로 전환합니다.
* **오행 상생 연쇄 폭발 (Synergy Resolver):**
  * **화(火) + 풍(風) = 화풍폭(火風爆):** 화염과 바람 속성이 충돌하면 범위 폭발 피해를 입힙니다.
  * **빙(氷) + 뇌(雷) = 빙뇌쇄(氷雷碎):** 빙결 둔화된 적에게 뇌전이 적중하면 쇄빙 연쇄 폭발이 일어납니다.
* **객잔 3성 자동 합성:** 동일한 보조 무공 비급을 객잔에서 반복 습득하면 2권째에 **2성(★★)**, 4권째에 **3성(★★★)** 진결로 자동 합성되어 투사체 수·관통력·공격력이 대폭 상승합니다.

---

## 6. 빌드 및 검증 명령어 (Commands)
* 개발 서버 실행: `npm run dev`
* 타입 검사: `npm run typecheck`
* 프로덕션 빌드: `npm run build`
* 프리뷰 서버: `npm run preview`
