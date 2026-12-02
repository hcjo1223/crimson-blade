# 신규 무공 및 오행 시너지 추가 워크플로우 (Add Martial Art Workflow)

1. **`src/data/martialArts.ts` 데이터 등록**
   - **주무기:** `PRIMARY_WEAPONS`에 `PrimaryWeaponDef` 규격(`id`, `name`, `hanja`, `school`, `heroStyle`, `cooldown`, `damage`, `range`, `arcAngle`, `comboGap`, `auxSkills` 3종)으로 추가합니다.
   - **보조 무공:** `AUXILIARY_SKILLS` 배열에 `AuxiliarySkillDef` 규격(`id`, `name`, `hanja`, `sect`, `element`, `behavior`, `cooldown`, `damage`, `range`, `projectileSpeed`, `count`, `color`, `accentColor`, `fx`, `cost`, `evo`)으로 추가하고, 해당 주무기의 `auxSkills`에 연결합니다.
   - **오행 시너지:** 새로운 속성 연쇄 반응일 경우 `SYNERGY_RULES`에 `triggerA`, `triggerB`, `bonusMultiplier`, `aoeRadius`, `color`를 정의합니다.

2. **`src/systems/WeaponSystem.ts` 발동 패턴 연결**
   - 보조 무공은 `AuxBehavior` (`LOB_POOL` · `FINISHER_BURST` · `MOVE_LINE` · `AURA` · `DISTINCT_VOLLEY` · `REACTIVE_NOVA` · `SKY_STRIKE` · `CHAIN` · `ORBIT_SWORDS`) 기준으로 실행됩니다.
   - 새 `AuxBehavior`가 필요하면 `WeaponSystem`의 디스패치 분기와 풀링된 투사체/장판 파라미터만 확장하며, 업데이트 루프 내부에 힙 할당(`new`, 리터럴, 클로저)을 절대 추가하지 않습니다.

3. **`src/effects/` 시각 연출 구현**
   - 기존 `MartialFxKind`로 표현할 수 없다면 `MartialFxKind`에 값을 추가하고 `MartialArtFX.ts`의 `prepare` / `spawnCast` / `spawnEffect` / `updateProjectiles`에 분기를 더합니다.
   - 프로시저럴 텍스처는 `TextureFactory.ts`, `pixelfx` 기반 아틀라스는 `PixelFxBank.ts`, 커스텀 픽셀아트 시트는 별도 베이커(예: `PalmFxPainter.ts`)에서 초기화/장 진입 시 1회 베이크하고 런타임에는 풀링된 스프라이트로 재생합니다.

4. **이펙트 미리보기 & 검증**
   - 개발 서버(`npm run dev`)의 `/fx-preview.html?scale=0.51` (`src/fxPreview.ts`)에서 모바일 비율(375×812 기준)로 연출을 시각 검증합니다.
   - `npm run typecheck && npm run build`를 실행해 타입 에러 및 빌드 오류가 0건인지 확인합니다.
