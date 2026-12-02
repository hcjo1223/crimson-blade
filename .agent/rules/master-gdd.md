# 무명검록 (無名劍錄) — AI Agent Master GDD & Architecture Guide

> **문서 목적:** Antigravity IDE 및 Claude Code CLI가 본 저장소의 기획 의도, 아키텍처 경계, 성능 제약 사항(60FPS / Zero-GC), 밸런스 데이터를 명확히 이해하고 일관된 코드를 생성하도록 안내하는 단일 진실 공급원(Single Source of Truth)입니다.

---

## 1. 프로젝트 개요 (Project Overview)
* **영문 타이틀:** The Nameless Sword Chronicle (패키지명 `blood-blade` 유지)
* **한글 타이틀:** 무명검록 (無名劍錄) — 부제: 강호의 모든 무공이 내 검 끝에 깃든다
* **세계관:** 스승 없는 무명 협객이 정파·사파의 무공 비급을 객잔에서 모아 흡수하며 혈교에 맞서는 서사 (구 제목: 혈검행 血劍行)
* **장르:** 실시간 탑다운 무협 탄막·액션 로그라이크 (Top-Down Wuxia Arena Action Roguelike)
* **플랫폼:** PC 웹 브라우저 (60FPS 타겟, WASD 이동 + 마우스 조준/평타 + 우클릭/Shift 경공)
* **핵심 컨셉:** 외부 이미지·사운드 에셋 없이 **순수 코드(프로시저럴 캔버스 텍스처, `MeshRope` 검기 궤적, `zzfx` 신디사이저)**만으로 한지 위의 먹물과 붉은 검기 대비를 구현하는 10분 컷 고밀도 아레나 액션 로그라이크.

---

## 2. 기술 스택 (Tech Stack)
* **Core:** TypeScript (Strict Mode), Vite
* **Rendering:** PixiJS v8 (`MeshRope`, `TilingSprite`, `Graphics`, `Container`)
* **UI & State:** React 19 + Zustand (전투 외 객잔 상점·HUD는 HTML/CSS 오버레이로 분리)
* **Audio:** `zzfx` (프로시저럴 8비트/아케이드 사운드 합성)

---

## 3. 레이어 의존성 엄수 규칙
* `src/core/`와 `src/data/`는 어떠한 상위 모듈(`systems`, `effects`, `ui`, `store`)도 import하지 않습니다.
* `src/systems/`는 React 컴포넌트를 직접 호출하지 않으며, 상태 동기화가 필요할 때만 `useGameStore.getState()`를 통해 데이터를 읽거나 액션을 트리거합니다.
* 인게임 전투 루프(PixiJS Ticker) 내부에서는 React 리렌더링을 유발하는 `setState`를 매 프레임 호출하지 않습니다.

---

## 4. 핵심 게임플레이 메커니즘 명세 (Core Mechanics)
* **경공 (Dash):** `Shift` 또는 마우스 우클릭. 발동 직후 0.15초간 무적 및 '흘리기' 판정 윈도우 부여. 흘리기 성공 시 피격 무효화 + 진기(Overdrive) 게이지 30% 즉시 회복 + 캐릭터 주변 120px 반격 검기 방출 + 0.04초 히트스톱.
* **심법 개방 (Overdrive):** 진기 게이지 100% 도달 시 `Space` 또는 `E` 키로 발동. 5초간 적 투사체 시간 감속(50%) 및 캐릭터 주위에 회전 검강 생성.
* **무공 슬롯 및 자동 3성 합성:** 주무기 1종과 보조 무공 최대 3슬롯 장착 (`★1 + ★1 → ★2`, `★2 + ★2 → ★3`).
* **무기별 보조 무공 3종 고정:** 검(saber) 매화검법·태극혜검진·어검술 / 권(fist) 화염독장·백보신권·현무빙갑 / 창(spear) 무영쾌검·만천화우·구천뇌격. 상점은 그 3종만 방문마다 한 번씩, 합성할수록 값 상승 (`SHOP_ECONOMY.copyPriceSteps`). 주무기 3타에 화면 흔들림 없음.
* **주무기 3종:** 도법 `saber`(패왕광도) · 권법 `fist`(금강나한권) · 창법 `spear`(탈명십삼창). 고정 3연타 + 마무리 일격, 무기별 주인공 도트·공격 동작·타격감이 다릅니다.
* **보조 무공 9종 (`AuxBehavior`):** 화염독장(LOB_POOL·밀집 지점 착탄 장판) · 이십사수매화검법(FINISHER_BURST·주무기 3타 적중 시 매화 폭발) · 무영쾌검·일섬(MOVE_LINE·이동 방향 관통) · 태극혜검진(AURA·상시 회전 검기) · 만천화우(DISTINCT_VOLLEY·하늘로 흩뿌린 독침이 서로 다른 적에게 쏟아짐, 내상 속성) · 현무빙갑(REACTIVE_NOVA·근접/피격 시 반응) · 구천뇌격(SKY_STRIKE·상태이상 적 우선 낙뢰 기폭) · 백보신권·뇌전(CHAIN·연쇄 번개) · 어검술·묵룡(ORBIT_SWORDS·공전 비검 발사). 내부 id(`fire_palm` 등)는 유지합니다.
* **4대 오행 상생 연쇄 시너지:**
  * 화풍연환 (`BURN + WIND`): 반경 150px 폭발 피해 + 범위 내 모든 적에게 `BURN` 전이
  * 빙뢰파쇄 (`CHILL + THUNDER`): 대상 현재 체력 비례 추가 고정 피해 + 1.2초 기절
  * 뇌화폭렬 (`BURN + THUNDER`): 단일 대상 2.5배 치명타 폭발 + 주변 적 강한 넉백
  * 빙풍한파 (`CHILL + WIND`): 전방 부채꼴 냉기 돌풍 방출 및 `CHILL` 지속시간 초기화
* **적군 아키타입 6종 + 보스 2종:** `ENM_THUG`, `ENM_ASSASSIN`, `ENM_ARCHER`, `ENM_SHIELD`, `ENM_BOMBER`, `ENM_MAGE`, `BOSS_LEFT_GUARD`(6웨이브), `BOSS_BLOOD_LORD`(12웨이브).
