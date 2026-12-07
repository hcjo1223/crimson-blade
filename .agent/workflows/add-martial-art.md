# 신규 무공, 문파 융합 및 오행 시너지 추가 워크플로우 (Add Martial Art Workflow)

1. **`src/data/martialArts.ts` 데이터 등록**
   - **주무기:** `PRIMARY_WEAPONS`에 `PrimaryWeaponDef` 규격(`id`, `name`, `hanja`, `school`, `heroStyle`, `cooldown`, `damage`, `range`, `arcAngle`, `comboGap`, `innateSkillId`, `auxSkills`)으로 추가합니다.
   - **보조 무공:** `AUXILIARY_SKILLS` 배열에 `AuxiliarySkillDef` 규격(`id`, `name`, `hanja`, `sect`, `faction`, `element`, `behavior`, `cooldown`, `damage`, `range`, `projectileSpeed`, `count`, `color`, `accentColor`, `fx`, `cost`, `evo`)으로 추가합니다 (`faction`은 `ORTHODOX` | `BLOOD_SECT` | `OUTLAND` | `IMPERIAL` 중 하나).
   - **문파 융합 초식:** 신규 합격기 추가 시 `FUSION_BITS`에 비트 플래그를 할당하고 `SECT_FUSIONS`에 `skillA`, `skillB`, `name`, `hanja`, `color`, `description`을 정의합니다.
   - **오행 시너지:** 새로운 속성 연쇄 반응일 경우 `SYNERGY_RULES`에 `statusTrigger`, `incomingTrigger`, `bonusMultiplier`, `aoeRadius`, `color`를 정의합니다.

2. **`src/systems/WeaponSystem.ts` 발동 패턴 및 융합 비트마스크 연결**
   - 보조 무공은 `AuxBehavior` (`LOB_POOL` · `FINISHER_BURST` · `MOVE_LINE` · `AURA` · `DISTINCT_VOLLEY` · `REACTIVE_NOVA` · `SKY_STRIKE` · `CHAIN` · `ORBIT_SWORDS` · `CHAIN_PULL` · `RAPID_VOLLEY` · `CORPSE_SEAL` · `FROST_ORBIT`) 기준으로 실행됩니다.
   - 자연 시전은 `PARRY_TIMING_RULES.autoAuxDamageMult`(`×0.70`), 3타·파갑 일섬 직후 합격 창은 `harmonyAuxDamageMult`(`×1.25`)가 자동 적용되므로 신규 무공도 동일한 배율 경로를 거치게 합니다.
   - 신규 문파 융합은 `this.fusionMask & FUSION_BITS.<id>`로 Zero-GC 판정하며, 풀링된 투사체/장판/체인 헬퍼를 재사용해 매 프레임 힙 할당(`new`, 리터럴, 클로저)을 절대 추가하지 않습니다.

3. **`src/effects/` 시각 연출 & `CodexOverlay` 도감 반영**
   - 기존 `MartialFxKind`로 표현할 수 없다면 `MartialFxKind`에 값을 추가하고 `MartialArtFX.ts`의 `prepare` / `spawnCast` / `spawnEffect` / `updateProjectiles`에 분기를 더합니다.
   - 프로시저럴 텍스처는 `TextureFactory.ts`, `pixelfx` 기반 아틀라스는 `PixelFxBank.ts`, 커스텀 픽셀아트 시트는 별도 베이커(예: `PalmFxPainter.ts`)에서 초기화/장 진입 시 1회 베이크합니다.
   - `AUXILIARY_SKILLS` 및 `SECT_FUSIONS`에 등록된 항목은 `CodexOverlay.tsx`(무문록)와 `useMetaStore.ts`에 자동 반영됩니다.

4. **이펙트 미리보기 & 검증**
   - 개발 서버(`npm run dev`)의 `/fx-preview.html?scale=0.51` (`src/fxPreview.ts`)에서 모바일 비율(375×812 기준)로 연출을 시각 검증합니다.
   - `npm run typecheck && npm run build`를 실행해 타입 에러 및 빌드 오류가 0건인지 확인합니다.
   - 신규 무공·융합 수치를 `docs/balance-sheet.md`에 반영하고, 개수가 바뀌면 `CLAUDE.md`·`AGENTS.md`·`.agent/rules/master-gdd.md`의 종수 표기도 갱신합니다.
