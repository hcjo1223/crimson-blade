# 캐릭터 컨셉아트 (참고 전용)

이 폴더의 이미지는 **아트 디렉션 참고 자료**입니다. 게임 코드에서 import하거나 경로를 하드코딩하지 않습니다.
게임 내 캐릭터는 `src/effects/`에서 Canvas API로 프로시저럴 드로잉합니다 (CLAUDE.md §6-2 외부 바이너리 에셋 금지).

| 이미지 | 캐릭터 | 구현 위치 |
| --- | --- | --- |
| ![](hero-nameless-swordsman.jpg) | **주인공 · 무명협객 (無名俠客)** | `src/effects/SwordsmanAnimator.ts` |
| ![](boss-left-guard-black-blood-saber.jpg) | **6웨이브 중간 보스 · 사파 좌호법 흑혈도 (黑血刀)** — `BOSS_LEFT_GUARD` | `src/effects/BossAnimator.ts` |
| ![](boss-blood-lord.jpg) | **12웨이브 최종 보스 · 혈교 교주 천마혈존 (天魔血尊)** — `BOSS_BLOOD_LORD` | `src/effects/BossAnimator.ts` |
