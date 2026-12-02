# 무명검록 (無名劍錄) — AI Agent Master GDD & Architecture Guide

> **문서 목적:** Antigravity IDE 및 Claude Code CLI가 본 저장소의 기획 의도, 아키텍처 경계, 성능 제약 사항(60FPS / Zero-GC), 밸런스 데이터를 명확히 이해하고 일관된 코드를 생성하도록 안내하는 단일 진실 공급원(Single Source of Truth)입니다.

---

## 1. 프로젝트 개요 (Project Overview)
* **영문 타이틀:** The Nameless Sword Chronicle (패키지명 `blood-blade` 유지)
* **한글 타이틀:** 무명검록 (無名劍錄) — 부제: 강호의 모든 무공이 내 검 끝에 깃든다
* **세계관:** 스승 없는 무명 협객이 정파·사파의 무공 비급을 객잔에서 모아 흡수하며 혈교에 맞서는 서사 (구 제목: 혈검행 血劍行)
* **장르:** 실시간 탑다운 무협 탄막·액션 로그라이크 (Top-Down Wuxia Arena Action Roguelike)
* **플랫폼:** **모바일 웹 브라우저 메인 (Mobile-First Touch UI/UX: 좌측 플로팅 가상 조이스틱 + 바라보는 방향 자동 초식 베기 + 우측 엄지 경공/심법 인장 버튼)** 및 PC 웹 브라우저 호환 (60FPS 타겟)
* **핵심 컨셉:** 외부 이미지·사운드 에셋 없이 **순수 코드(프로시저럴 캔버스 텍스처, 2.5D 골격 리그 도트, 픽셀아트 무공 아틀라스, `MeshRope` 검기 궤적, `zzfx` 신디사이저)**만으로 한지 위의 먹물과 붉은 검기 대비를 구현하는 10분 컷 고밀도 아레나 액션 로그라이크.

---

## 2. 기술 스택 (Tech Stack)
* **Core:** TypeScript (Strict Mode), Vite
* **Rendering:** PixiJS v8 (`MeshRope`, `TilingSprite`, `Graphics`, `Container`, `Sprite`)
* **UI & State:** React 19 + Zustand (전투 외 타이틀·객잔 상점·일시정지·HUD는 HTML/CSS 오버레이로 분리)
* **Audio:** `zzfx` (프로시저럴 8비트/아케이드 사운드 합성)

---

## 3. 디렉터리 구조 및 레이어 경계 (Architecture Boundaries)
AI 에이전트는 파일을 생성하거나 수정할 때 반드시 아래의 단방향 의존성 규칙을 준수해야 합니다.

```text
blood-blade/
├── CLAUDE.md                        # [현재 문서] 최상위 프로젝트 컨텍스트 및 작업 지침
├── AGENTS.md                        # AI 에이전트 호환 마스터 GDD (CLAUDE.md와 동기화 유지)
├── fx-preview.html                  # [개발 전용] 무공 이펙트 단독 미리보기 페이지 (프로덕션 번들 제외)
├── docs/concept/                    # 캐릭터 컨셉아트 원본 (참고 전용, 코드에서 import 금지)
├── .agent/
│   ├── rules/
│   │   ├── master-gdd.md            # Antigravity IDE 마스터 GDD 규칙
│   │   └── wuxia-engine-rules.md    # Zero-GC, 오브젝트 풀링, PixiJS v8 코딩 규칙
│   └── workflows/
│       └── add-martial-art.md       # 신규 무공/시너지 추가 표준 절차
└── src/
    ├── App.tsx                      # 전투 루프(PixiJS Ticker) 및 입력·UI 통합 호스트
    ├── fxPreview.ts                 # [개발 전용] /fx-preview.html 무공 이펙트 검증 스크립트
    ├── core/                        # [순수 TS] PixiJS/React import 금지. 순수 수학·물리·텍스처 팩토리
    │   ├── GameLoop.ts              # Fixed Timestep 및 Hit-stop(역경직) 타이머 제어
    │   ├── SpatialHashGrid.ts       # 제로-할당 공간 분할 해시 그리드
    │   ├── Collision.ts             # 부채꼴(검기)·원형 정밀 충돌 유틸리티
    │   └── TextureFactory.ts        # 런타임 한지·먹물·무공 텍스처 Canvas 생성
    ├── systems/                     # [순수 TS] 게임플레이 규칙 실행기 (core/ 및 data/만 참조)
    │   ├── PlayerController.ts      # 이동(가상 조이스틱/WASD), 경공(대시), 0.15초 흘리기(Just Dodge) 판정
    │   ├── WeaponSystem.ts          # 주무기(3연타) + 보조 무공 3슬롯(자동) 쿨다운 및 투사체·장판 생성
    │   ├── SynergyResolver.ts       # 화·풍·빙·뇌 상생 연쇄 반응 판정기
    │   ├── EnemyAI.ts               # 4단계 상태 머신(CHASE→TELEGRAPH→EXECUTE→RECOVER) & 보스 패턴
    │   └── WaveSpawner.ts           # 1~12웨이브 아레나 외곽 군집 스폰 매니저
    ├── effects/                     # [PixiJS v8] 시각·청각 연출 전담 레이어
    │   ├── InkParticlePool.ts       # 오브젝트 풀링 먹물 파편 & 바닥 잔여 얼룩
    │   ├── SwordsmanAnimator.ts     # 무명협객 런타임 애니메이터 (방향별 시점 선택·좌우 반전으로 8방향, 3연격 콤보, 피격 경직, 경공 잔상)
    │   ├── HeroSpritePainter.ts     # 주인공 2.5D 페인터: 골격 리그를 3/4앞·옆·3/4뒤 3시점으로 투영, 시점당 36f (대기6·걷기8·대시4·3연격 4×3·시전4·피격2)
    │   ├── BossAnimator.ts          # 흑혈도 좌호법 · 천마혈존 런타임 애니메이터 (상태별 프레임, 2페이즈 포효, 사망 연출) & 혈구/번개 연출
    │   ├── BossSpritePainter.ts     # 보스 스프라이트 페인터: 적군과 같은 골격 리그 (흑혈도 31f · 천마혈존 26f), 보스 웨이브 진입 시에만 생성
    │   ├── EnemyAnimator.ts         # 사파 적군 6종 런타임 애니메이터 (방향별 시점 선택·좌우 반전 8방향, 피격 경직·플래시, 사망 시체 풀, 장마다 등장 적만 굽기)
    │   ├── EnemySpritePainter.ts    # 적군 스프라이트 페인터: 골격 리그+IK, 옆면 24f (걷기8·예고3·공격3·후딜2·피격2·기절2·사망4) + 3/4 앞·뒤 각 16f
    │   ├── SwordTrail.ts            # MeshRope 기반 동적 베지어 검기 궤적
    │   ├── MartialArtFX.ts          # 보조 무공 9종 투사체·장판 이펙트, 오행 시너지 폭발, 속성 피격 파편·상태이상 연출
    │   ├── PalmFxPainter.ts         # 화염독장 픽셀아트 베이커: 비행 장풍(8f)·그림자·착탄 충격파(8f)·8방향 장인 장판(6f)·상승 화염/독기(8f×2종)
    │   ├── PixelFxBank.ts           # pixelfx 픽셀 이펙트를 장 시작 시 프레임 아틀라스로 구워 풀링 스프라이트로 재생 (투사체·시전·상생·적중)
    │   └── SoundSynth.ts            # zzfx 기반 효과음 래퍼
    ├── data/                        # [상수 테이블] 밸런싱 데이터 (로직 포함 금지)
    │   ├── martialArts.ts           # 주무기 3종, 보조 무공 9종, 오행 상생 룰
    │   ├── enemies.ts               # 사파 적군 6종 및 보스 2종 스탯·패턴 파라미터
    │   ├── waves.ts                 # 1~12웨이브 스폰 배분 및 체력 스케일링 테이블
    │   └── augments.ts              # 운기조식(3택 1 심법 증강) 및 상점 무공 단가
    ├── vendor/pixelfx/              # 외부 MIT 라이브러리 pixelfx(github.com/patch-gg/pixelfx) 원본 사본 — 수정 금지, effects.js/.d.ts만 자체 작성
    ├── store/                       # [Zustand] 전투-UI 브릿지 상태
    │   └── useGameStore.ts          # 엽전, 보유 무공 슬롯, 자동 3성 합성, 일시정지, 웨이브 페이즈 관리
    └── ui/                          # [React + CSS] 전투 외 오버레이 UI
        ├── TitleOverlay.tsx         # 타이틀 화면 및 주무기 3종(도·권·창) 선택 UI
        ├── CombatHUD.tsx            # 체력바, 진기 게이지, 웨이브 남은 시간, 보스 체력바, 모바일 터치 버튼
        ├── PauseOverlay.tsx         # 운기조식(일시정지) 메뉴 — 무공 구성, 자동베기·소리 토글
        ├── TavernOverlay.tsx        # 웨이브 클리어 후 객잔 상점 & 운기조식 UI
        └── tavern.css               # 한지·먹물·주홍 인장 스타일 시트
```

### 레이어 의존성 엄수 규칙
* `src/core/`와 `src/data/`는 어떠한 상위 모듈(`systems`, `effects`, `ui`, `store`)도 import하지 않습니다.
* `src/systems/`는 React 컴포넌트를 직접 호출하지 않으며, 상태 동기화가 필요할 때만 `useGameStore.getState()`를 통해 데이터를 읽거나 액션을 트리거합니다.
* 인게임 전투 루프(PixiJS Ticker) 내부에서는 React 리렌더링을 유발하는 `setState`를 매 프레임 호출하지 않습니다.

---

## 4. 핵심 게임플레이 메커니즘 명세 (Core Mechanics)

### A. 전투 조작 및 '흘리기(Just Dodge)'
* **이동:** 모바일 좌측 플로팅 가상 조이스틱 또는 PC `WASD`/방향키 8방향 정규화 벡터 이동.
* **주무기 공격:** 마우스 좌클릭(또는 홀드) 시 커서 방향으로 초식 발동. **자동베기 ON** 시 자동 조준 없이 **바라보는 방향**의 사거리 내 적을 감지해 주무기 초식을 자동 발동합니다(`PauseOverlay`에서 ON/OFF 토글).
* **경공 (Dash):** 우측 경공 버튼, `Shift`, 또는 **마우스 우클릭**. 발동 직후 **0.15초**간 무적 및 '흘리기' 판정 윈도우 부여.
  * **흘리기 성공 시:** 피격 무효화 + 진기(Overdrive) 게이지 **30% 즉시 회복** + 캐릭터 주변 **120px 반격 검기 방출** + **0.04초 히트스톱**.
* **심법 개방 (Overdrive):** 진기 게이지 100% 도달 시 우측 심법 버튼, `Space`, 또는 `E` 키로 발동. **5초간 적 투사체 시간 감속(50%)** 및 캐릭터 주위에 **회전 검강 생성**.
* **일시정지 (`PauseOverlay`):** 상단 일시정지 버튼 또는 `Esc` / `P` 키(앱 비활성화 시 자동 일시정지). 현재 무공 구성 확인 및 자동베기·효과음 토글 제공.

### B. 무공 슬롯 및 자동 3성 합성 규칙
* 플레이어는 **주무기 1종**과 **보조 무공 최대 3슬롯**을 장착합니다.
* **주무기 3종:** 도법 `saber`(패왕광도 霸王狂刀) · 권법 `fist`(금강나한권 金剛羅漢拳) · 창법 `spear`(탈명십삼창 奪命十三槍). 모두 고정 3연타(마지막 = 마무리 일격)이며, 무기별로 주인공 도트(`HeroSpritePainter`)와 공격 동작·타격감(`PRIMARY_HIT_FEEL`)이 다릅니다.
* **보조 무공 9종 (`AuxBehavior`):** 화염독장(LOB_POOL·밀집 지점 착탄 장판) · 이십사수매화검법(FINISHER_BURST·주무기 3타 적중 시 매화 폭발) · 무영쾌검·일섬(MOVE_LINE·이동 방향 관통) · 태극혜검진(AURA·상시 회전 검기) · 만천화우(DISTINCT_VOLLEY·하늘로 흩뿌린 독침이 서로 다른 적에게 쏟아짐, 내상 속성) · 현무빙갑(REACTIVE_NOVA·근접/피격 시 반응) · 구천뇌격(SKY_STRIKE·상태이상 적 우선 낙뢰 기폭) · 백보신권·뇌전(CHAIN·연쇄 번개) · 어검술·묵룡(ORBIT_SWORDS·공전 비검 발사). 내부 id(`fire_palm` 등)는 유지합니다.
* **무기별 보조 무공 3종 고정 (`PrimaryWeaponDef.auxSkills`):** 주무기가 보조 무공을 정합니다. 주무기는 타이틀에서만 고르고 런 도중에는 바꿀 수 없습니다.
  * 도법(검) `saber`: 이십사수매화검법 · 태극혜검진 · 어검술·묵룡 — 근접 난전, 화풍연환
  * 권법 `fist`: 화염독장 · 백보신권·뇌전 · 현무빙갑 — 근접 탱커·제어, 뇌화폭렬·빙뢰파쇄
  * 창법 `spear`: 무영쾌검·일섬 · 만천화우 · 구천뇌격 — 원거리, 화풍연환·뇌화폭렬
  * 밸런스 목표: 군집 상대 유효 DPS가 검 > 권 > 창 순(위험 부담 순)으로 ★1에서 1.3배 이내, ★3에서 거의 같게. 무기·무공 수치는 `src/data/martialArts.ts`.
* 객잔 상점(`TavernOverlay`)은 그 무기의 3종을 방문마다 각각 한 번씩 가르치며, 같은 무공을 다시 수련하면 자동 합성됩니다.
  * `★1 + ★1 → ★2` (기본 피해량 및 범위 증가)
  * `★2 + ★2 → ★3` (초식 진화(Evolution) 해금 — 특수 기믹 활성화)
  * 수련 값은 이미 보유한 사본 수에 따라 오릅니다 (`SHOP_ECONOMY.copyPriceSteps` = ×1 / ×2.5 / ×4.5 / ×7). 목표 진행: 2장 뒤 전부 ★2, 6장 보스 전 ★3 두 개, 7장 무렵 전부 ★3.
* 주무기 3타(마무리 일격)는 역경직·넉백만 주고 화면 흔들림은 없습니다.

### C. 오행 상생 연쇄 시너지 (Elemental Chain Reactions)
상태이상(`BURN`: 내상, `CHILL`: 결빙)이 적용된 적에게 상생 속성이 적중하면 상태이상을 소모하며 즉시 연쇄 폭발을 일으킵니다.
* **화풍연환 (`BURN + WIND`):** 반경 150px 폭발 피해 + 범위 내 모든 적에게 `BURN` 전이.
* **빙뢰파쇄 (`CHILL + THUNDER`):** 대상 현재 체력 비례 추가 고정 피해 + 1.2초 기절.
* **뇌화폭렬 (`BURN + THUNDER`):** 단일 대상 2.5배 치명타 폭발 + 주변 적 강한 넉백.
* **빙풍한파 (`CHILL + WIND`):** 전방 부채꼴 냉기 돌풍 방출 및 `CHILL` 지속시간 초기화.

---

## 5. 사파 적군 및 12웨이브 진행 구조

### A. 적군 아키타입 (6종 + 보스 2종)
모든 적의 공격은 `CHASE`(추적) → `TELEGRAPH`(0.4~0.6초 붉은 예고선) → `EXECUTE`(판정 실행) → `RECOVER`(후딜레이) 상태 머신을 따릅니다.
* `ENM_THUG` (**혈교 졸개**): 기본 근접 추적병.
* `ENM_ASSASSIN` (**흑풍 살수**): 중거리 선회 후 직선 예고선을 긋고 고속 돌진.
* `ENM_ARCHER` (**만독궁수**): 안전거리 유지 후 부채꼴 3발 독침 발사.
* `ENM_SHIELD` (**철갑 역졸**): 정면 120° 투사체 피해 70% 감소 방패 보유.
* `ENM_BOMBER` (**혈시충**): 근접 시 0.7초 차징 후 자폭 (피아 구분 없이 주변 적에게도 폭발 피해).
* `ENM_MAGE` (**혈마 주술사**): 외곽에서 플레이어 발밑에 1.2초 지연 폭발 혈진 생성.
* `BOSS_LEFT_GUARD` (**6웨이브 중간 보스: 사파 좌호법 · 흑혈도 黑血刀**): 3연속 초승달 검기(혈월참), 돌진 후 붉은 장판 잔류(흑풍쇄도), HP 50% 이하 회전 탄막.
* `BOSS_BLOOD_LORD` (**12웨이브 최종 보스: 혈교 교주 · 천마혈존 天魔血尊**): 보스 초근접 안전지대 외곽 탄막(만천혈우), 끌어당김 후 폭파, 2페이즈 십자 회전 레이저(혈해검진).


### B. 캐릭터 컨셉아트 (Art Direction)
한지 바탕 위 먹물 붓질 + 주홍(혈) 포인트의 수묵화 톤. 모든 캐릭터는 `src/effects/`에서 Canvas로 프로시저럴 드로잉합니다. 원본 컨셉아트는 `docs/concept/`에 **참고 전용**으로 보관하며, 게임 코드에서 import하거나 경로를 참조하지 않습니다.
* **주인공 · 무명협객 (無名俠客)** — `HeroSpritePainter.ts`, `SwordsmanAnimator.ts`: 기울어진 삿갓, 바람에 흩날리는 흑발, 해진 검은 무복, **붉은 허리띠와 휘날리는 띠 끝자락**, 붕대 감은 팔뚝·각반, 무기별(도·권·창) 실루엣과 공격 모션.
* **중간 보스 · 사파 좌호법 흑혈도 (黑血刀)** — `BossSpritePainter.ts`, `BossAnimator.ts`: 거구의 중갑 무장. 운문이 새겨진 **가시 견갑**, 상투와 머리띠, 목 두건, 징 박힌 허리띠와 비늘갑 치마, 가시 완갑. 등이 톱니진 **거대한 진홍 대도(흑혈도)**와 몸을 휘감는 붉은 먹물 소용돌이. HP 50% 이하에서 소용돌이가 굵고 빨라짐.
* **최종 보스 · 혈교 교주 천마혈존 (天魔血尊)** — `BossSpritePainter.ts`, `BossAnimator.ts`: 공중 부유. 사방으로 흩날리는 긴 흑발, **금사 자수가 들어간 진홍·흑색 장포**와 찢어진 먹물 소맷자락, 높은 금테 깃, 창백한 얼굴과 붉은 눈빛. **주위를 공전하는 혈구 4개**와 손으로 이어지는 붉은 번개. HP 50% 이하에서 혈기 오라 + 혈구 간 번개 연결.
* **사파 적군 6종** — `EnemySpritePainter.ts`, `EnemyAnimator.ts` (컨셉아트: `docs/concept/enemy-*.jpg`)
  * **혈교 졸개** (`ENM_THUG`): 낡은 삿갓, 이 빠진 철단도, 붉은 천 매듭.
  * **흑풍 살수** (`ENM_ASSASSIN`): 복면, 흩날리는 검은 목도리, 쌍단도, 낮은 돌진 자세.
  * **만독궁수** (`ENM_ARCHER`): 짙은 녹색 테두리 후드 망토, 독화살, 대나무 화살통.
  * **철갑 역졸** (`ENM_SHIELD`): 두꺼운 철제 찰갑, 대형 사각 방패, 철퇴, 육중한 체형.
  * **혈시충 · 자폭병** (`ENM_BOMBER`): 웅크린 기괴한 자세, 흉부에서 붉게 맥동하는 혈기.
  * **혈마 주술사** (`ENM_MAGE`): 보라·붉은 부적이 달린 주술복, 혈옥 지팡이.

---

## 6. AI 에이전트 코딩 컨벤션 & 성능 제약 (Strict Rules)
> **주의:** Claude Code와 Antigravity는 코드 생성 시 아래 5가지 성능/구현 규칙을 반드시 지켜야 합니다.

1. **Zero-GC in Update Loop:**
   * Ticker 기반 매 프레임 업데이트 루프 내부에서 `new Array()`, `new Set()`, 객체 리터럴(`{}`), 클로저 함수 생성을 금지합니다.
   * 모든 투사체, 적군, 먹물 파티클은 사전 할당된 Object Pool에서 `active` 플래그 토글 방식으로 재사용합니다.
   * `SpatialHashGrid`의 쿼리 결과는 재사용 버퍼(`queryResult`)를 반환하므로 호출 측에서 배열 참조를 장기 보관하지 않습니다.
2. **외부 바이너리 에셋 금지:**
   * `.png`, `.jpg`, `.mp3`, `.wav` 파일을 import하거나 경로를 하드코딩하지 않습니다.
   * 모든 텍스처·스프라이트·픽셀아트는 `TextureFactory.ts` 및 `src/effects/*Painter.ts` / `PixelFxBank.ts`에서 HTML5 Canvas API로 프로시저럴 생성하고, 효과음은 `zzfx` 파라미터 배열로 합성합니다.
3. **데이터 주도 밸런싱 (Data-Driven):**
   * 데미지, 쿨다운, 스폰 주기, 웨이브 지속 시간 등의 매직 넘버를 시스템 로직에 하드코딩하지 않고 `src/data/*.ts` 상수 테이블에서 참조합니다.
4. **단계별 검증 명령어:**
   * 기능 구현 완료 후 반드시 `npm run typecheck` (`tsc --noEmit`)를 실행해 타입 에러가 0건인지 확인한 뒤 작업을 마칩니다.
5. **모바일 우선 (Mobile-First):**
   * 모든 UI·HUD·오버레이·연출은 휴대폰 세로 화면(예: 375×812)을 기준으로 먼저 설계하고 검증합니다. 데스크톱은 그다음에 깨지지 않는지만 확인합니다.
   * 좌측 조이스틱·우측 경공/심법 버튼 등 엄지 조작 영역을 가리지 않고, 터치 대상은 충분히 크게 유지합니다. 키보드/마우스 전용 기능에는 터치 대안을 둡니다.
   * 성능(60FPS, Zero-GC) 판단도 모바일 기기를 기준으로 합니다.

---

## 7. 현재 개발 마일스톤 및 작업 순서 (Implementation Roadmap)
에이전트에게 작업을 지시할 때는 아래 순서대로 모듈 단위 구현을 요청하세요.
* [x] **Step 1 (초기화):** `package.json`, `vite.config.ts`, `tsconfig.json` 구성 및 `TextureFactory.ts` 한지 배경 렌더링 확인
* [x] **Step 2 (코어 조작):** `PlayerController.ts` (WASD, 경공, 0.15초 흘리기, 심법 개방 Overdrive) + `SwordTrail.ts` + `InkParticlePool.ts` 연동
* [x] **Step 3 (전투 데이터 & 무기):** `martialArts.ts` 데이터 테이블 작성 및 `WeaponSystem.ts`, `SynergyResolver.ts` (4대 오행 상생) 구현
* [x] **Step 4 (군집 & 웨이브):** `SpatialHashGrid.ts` + `EnemyAI.ts` (적 6종 + 보스 2종) + `WaveSpawner.ts` (1~12웨이브) 연결
* [x] **Step 5 (상점 & UI):** `useGameStore.ts` (3슬롯 보조 무공 & 자동 3성 합성) + `TavernOverlay.tsx` + `CombatHUD.tsx` 통합
* [x] **Step 6 (주스 & 마감):** `SoundSynth.ts` (`zzfx` 사운드), 히트스톱, 카메라 셰이크 적용 및 150마리 동시 교전 60FPS 프로파일링
