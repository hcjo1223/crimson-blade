# 무명검록 (無名劍錄) — AI Agent Master GDD & Architecture Guide

> **문서 목적:** Antigravity IDE 및 Claude Code CLI가 본 저장소의 기획 의도, 아키텍처 경계, 성능 제약 사항(60FPS / Zero-GC), 밸런스 데이터를 명확히 이해하고 일관된 코드를 생성하도록 안내하는 요약 규칙입니다. 전체 상세 명세는 저장소 루트의 `CLAUDE.md` / `AGENTS.md`를 따릅니다.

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
* **UI & State:** React 19 + Zustand (전투 외 객잔 상점·타이틀·일시정지·HUD는 HTML/CSS 오버레이로 분리)
* **Audio:** `zzfx` (프로시저럴 8비트/아케이드 사운드 합성)

---

## 3. 레이어 의존성 엄수 규칙
* `src/core/`와 `src/data/`는 어떠한 상위 모듈(`systems`, `effects`, `ui`, `store`)도 import하지 않습니다.
* `src/systems/`는 React 컴포넌트를 직접 호출하지 않으며, 상태 동기화가 필요할 때만 `useGameStore.getState()`를 통해 데이터를 읽거나 액션을 트리거합니다.
* 인게임 전투 루프(PixiJS Ticker) 내부에서는 React 리렌더링을 유발하는 `setState`를 매 프레임 호출하지 않습니다.
* `src/vendor/pixelfx/`는 MIT 라이선스 원본 사본이므로 `effects.js`/`.d.ts` 외의 파일을 수정하지 않습니다.

---

## 4. 핵심 게임플레이 메커니즘 명세 (Core Mechanics)
* **자동베기 & 일시정지:** 자동베기는 자동 조준이 아니라 **바라보는 방향**의 사거리 내 적 감지 시 주무기 초식을 자동 발동합니다. `Esc`/`P` 또는 상단 버튼(`PauseOverlay`)에서 자동베기·소리를 토글합니다.
* **경공 (Dash):** `Shift` 또는 마우스 우클릭. 발동 직후 0.15초간 무적 및 '흘리기' 판정 윈도우 부여. 흘리기 성공 시 피격 무효화 + 진기(Overdrive) 게이지 30% 즉시 회복 + 캐릭터 주변 120px 반격 검기 방출 + 0.04초 히트스톱.
* **심법 개방 (Overdrive):** 진기 게이지 100% 도달 시 `Space` 또는 `E` 키로 발동. 5초간 적 투사체 시간 감속(50%) 및 캐릭터 주위에 회전 검강 생성.
* **무공 슬롯 및 자동 3성 합성:** 주무기 1종과 보조 무공 최대 3슬롯 장착 (`★1 + ★1 → ★2`, `★2 + ★2 → ★3` 초식 진화).
* **주무기 3종 & 무기별 보조 무공 3종 고정 (타이틀에서만 선택, 런 도중 교체 불가):**
  * 도법 `saber`(패왕광도 霸王狂刀): 이십사수매화검법 · 태극혜검진 · 어검술·묵룡
  * 권법 `fist`(금강나한권 金剛羅漢拳): 화염독장 · 백보신권·뇌전 · 현무빙갑
  * 창법 `spear`(탈명십삼창 奪命十三槍): 무영쾌검·일섬 · 만천화우 · 구천뇌격
  * 고정 3연타(3타 마무리 일격, 화면 흔들림 없음), 무기별 주인공 도트·공격 동작·타격감이 다릅니다. 상점은 해당 무기의 3종만 방문마다 1회씩 제공하며 보유 사본 수에 따라 단가 상승 (`SHOP_ECONOMY.copyPriceSteps`).
* **보조 무공 9종 (`AuxBehavior`):** 화염독장(`LOB_POOL`) · 이십사수매화검법(`FINISHER_BURST`) · 무영쾌검·일섬(`MOVE_LINE`) · 태극혜검진(`AURA`) · 만천화우(`DISTINCT_VOLLEY`, 내상 속성) · 현무빙갑(`REACTIVE_NOVA`) · 구천뇌격(`SKY_STRIKE`) · 백보신권·뇌전(`CHAIN`) · 어검술·묵룡(`ORBIT_SWORDS`). 내부 id(`fire_palm` 등)는 유지합니다.
* **4대 오행 상생 연쇄 시너지:**
  * 화풍연환 (`BURN + WIND`): 반경 150px 폭발 피해 + 범위 내 모든 적에게 `BURN` 전이
  * 빙뢰파쇄 (`CHILL + THUNDER`): 대상 현재 체력 비례 추가 고정 피해 + 1.2초 기절
  * 뇌화폭렬 (`BURN + THUNDER`): 단일 대상 2.5배 치명타 폭발 + 주변 적 강한 넉백
  * 빙풍한파 (`CHILL + WIND`): 전방 부채꼴 냉기 돌풍 방출 및 `CHILL` 지속시간 초기화
* **적군 아키타입 6종 + 보스 2종:** `ENM_THUG`, `ENM_ASSASSIN`, `ENM_ARCHER`, `ENM_SHIELD`, `ENM_BOMBER`, `ENM_MAGE`, `BOSS_LEFT_GUARD`(6웨이브), `BOSS_BLOOD_LORD`(12웨이브).
