# 신규 무공 및 오행 시너지 추가 워크플로우 (Add Martial Art Workflow)

1. **`src/data/martialArts.ts` 데이터 등록**
   - 주무기일 경우 `PRIMARY_WEAPONS`에 `PrimaryWeaponDef` 규격으로 추가합니다.
   - 보조 무공일 경우 `AUXILIARY_SKILLS` 배열에 `AuxiliarySkillDef` 규격(`id`, `name`, `hanja`, `element`, `cooldown`, `damage`, `range`, `projectileSpeed`, `count`, `color`, `accentColor`, `fx`, `cost`)으로 추가합니다.
   - `fx`(`MartialFxKind`)는 `src/effects/MartialArtFX.ts`의 연출 종류를 고릅니다. 새 연출이 필요하면 `MartialFxKind`에 값을 추가하고 `MartialArtFX`의 `spawnCast`/`updateProjectiles`에 분기를 더합니다(텍스처는 `TextureFactory`).
   - 새로운 속성 연쇄 반응일 경우 `SYNERGY_RULES`에 `triggerA`, `triggerB`, `bonusMultiplier`, `aoeRadius`, `color`를 정의합니다.

2. **`src/systems/WeaponSystem.ts` 발사 패턴 확인**
   - `projectileSpeed === 0`이면 플레이어 중심 자기장/폭발형 AoE로 동작합니다.
   - `projectileSpeed > 0`이면 가장 가까운 적을 향해 `count` 개수만큼 부채꼴 투사체를 발사합니다.
   - 특수 궤적이 필요할 경우 `castAuxiliarySkill` 내부에 풀링된 투사체 파라미터만 조정하며, 루프 내 힙 할당(`new`)을 절대 추가하지 않습니다.

3. **타입 체크 및 빌드 검증**
   - `npm run typecheck && npm run build`를 실행해 타입 에러가 없는지 확인합니다.
