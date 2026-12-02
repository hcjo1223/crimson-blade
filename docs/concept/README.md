# 캐릭터 컨셉아트 (참고 전용)

이 폴더의 이미지는 **아트 디렉션 참고 자료**입니다. 게임 코드에서 import하거나 경로를 하드코딩하지 않습니다.
게임 내 모든 캐릭터·보스·적군은 `src/effects/`에서 2.5D 골격 리그와 Canvas API로 프로시저럴 드로잉합니다 (`CLAUDE.md` §6-2 외부 바이너리 에셋 금지).

## 주인공 및 보스 (3종)

| 이미지 | 캐릭터 | 구현 위치 |
| --- | --- | --- |
| ![](hero-nameless-swordsman.jpg) | **주인공 · 무명협객 (無名俠客)** | `src/effects/HeroSpritePainter.ts`, `src/effects/SwordsmanAnimator.ts` |
| ![](boss-left-guard-black-blood-saber.jpg) | **6웨이브 중간 보스 · 사파 좌호법 흑혈도 (黑血刀)** — `BOSS_LEFT_GUARD` | `src/effects/BossSpritePainter.ts`, `src/effects/BossAnimator.ts` |
| ![](boss-blood-lord.jpg) | **12웨이브 최종 보스 · 혈교 교주 천마혈존 (天魔血尊)** — `BOSS_BLOOD_LORD` | `src/effects/BossSpritePainter.ts`, `src/effects/BossAnimator.ts` |

## 사파 적군 (6종)

> 6종 모두 `src/effects/EnemySpritePainter.ts`와 `src/effects/EnemyAnimator.ts`에 8방향(3시점 + 좌우 반전) 프로시저럴 스프라이트로 구현되어 있습니다.

| 이미지 | 적군 | 실루엣 특징 |
| --- | --- | --- |
| ![](enemy-thug.jpg) | **혈교 졸개** — `ENM_THUG` | 낡은 삿갓, 이 빠진 철단도, 붉은 천 매듭을 두른 기본 근접 추적병 |
| ![](enemy-assassin.jpg) | **흑풍 살수** — `ENM_ASSASSIN` | 복면과 흩날리는 검은 목도리, 쌍단도를 쥔 낮은 자세 — 고속 돌진·흘리기(Just Dodge) 유도 패턴 |
| ![](enemy-archer.jpg) | **만독궁수** — `ENM_ARCHER` | 짙은 녹색 테두리의 후드 망토, 독화살, 대나무 화살통 — 원거리 탄막 병종 |
| ![](enemy-shield.jpg) | **철갑 역졸** — `ENM_SHIELD` | 두꺼운 철제 찰갑, 대형 사각 방패, 철퇴를 든 육중한 체형 — 정면 방어 판정 |
| ![](enemy-bomber.jpg) | **혈시충 · 자폭병** — `ENM_BOMBER` | 웅크린 기괴한 자세와 흉부에서 붉게 맥동하는 혈기 — 접근 시 자폭 기믹 |
| ![](enemy-mage.jpg) | **혈마 주술사** — `ENM_MAGE` | 보라·붉은 부적이 달린 주술복과 혈옥 지팡이 — 원거리 지연 폭발 혈진 소환 |
