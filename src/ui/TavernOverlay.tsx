import React, { useEffect, useState } from "react";
import {
  MAX_AUX_SLOTS,
  innateSkillOf,
  rerollPrice,
  shopPrice,
  skillPrice,
  useGameStore,
} from "@/store/useGameStore";
import {
  AUXILIARY_SKILLS,
  ELEMENT_LABELS,
  FACTIONS,
  PRIMARY_WEAPONS,
  SYNERGY_RULES,
  findPotentialFusionsFor,
  getActiveFusions,
} from "@/data/martialArts";
import { SHOP_ECONOMY } from "@/data/augments";

export const TavernOverlay: React.FC = () => {
  const {
    phase,
    currentWave,
    hp,
    maxHp,
    coins,
    kills,
    equippedSkills,
    shopSkills,
    rerollCount,
    fusionNotice,
    primaryWeaponId,
    augmentChoices,
    hasChosenAugment,
    buySkill,
    rerollShop,
    selectAugment,
    meditateHeal,
    startNextWave,
    restartGame,
    returnToTitle,
  } = useGameStore();

  // Departing without taking the free augment needs a second tap, so it can't be skipped by accident
  const [confirmSkip, setConfirmSkip] = useState(false);
  useEffect(() => {
    setConfirmSkip(false);
  }, [phase, currentWave, hasChosenAugment]);

  if (phase === "COMBAT" || phase === "TITLE") return null;

  // Chapter 0 = the opening visit before the first fight: no augment, just pick starting martial arts
  const isOpening = currentWave === 0;

  const weapon = PRIMARY_WEAPONS[primaryWeaponId];
  const innate = innateSkillOf(primaryWeaponId);
  const activeFusions = getActiveFusions(equippedSkills);
  const equippedElements = equippedSkills
    .map((eq) => AUXILIARY_SKILLS.find((a) => a.id === eq.skillId)?.element)
    .filter((e): e is NonNullable<typeof e> => Boolean(e));
  const activeSynergies = SYNERGY_RULES.filter(
    (r) =>
      equippedElements.includes(r.statusTrigger) &&
      equippedElements.includes(r.incomingTrigger),
  ).map((r) => r.name);

  if (phase === "VICTORY" || phase === "DEFEAT") {
    const isVictory = phase === "VICTORY";
    return (
      <div className="tavern-overlay result-overlay">
        <div className="tavern-paper result-paper">
          <div className="seal-badge" style={{ display: "inline-block" }}>
            {isVictory ? "無門制覇 · 강호 제패" : "血染江湖 · 주화입마"}
          </div>
          <h1>{isVictory ? "무문(無門) · 강호 제패!" : "강호에 쓰러지다"}</h1>
          <p className="result-desc">
            {isVictory
              ? "4대 진영의 비급을 융합해 천마혈존을 베어냈습니다. 문파 없는 이단아의 검흔이 강호의 전설로 남을 것입니다."
              : `제${currentWave}장에서 적의 포위망에 쓰러졌습니다. 잔월객잔에서 전열을 가다듬고 다시 출진하십시오.`}
          </p>
          <dl className="result-stats">
            <div>
              <dt>도달 장수</dt>
              <dd>제{currentWave}장</dd>
            </div>
            <div>
              <dt>총 참살</dt>
              <dd>{kills}명</dd>
            </div>
            <div>
              <dt>문파 융합</dt>
              <dd>{activeFusions.length}종</dd>
            </div>
          </dl>
          <button
            type="button"
            className="ink-btn crimson result-restart"
            onClick={restartGame}
          >
            다시 강호로 출진 (재시작)
          </button>
          <button type="button" className="ink-btn result-restart" onClick={returnToTitle}>
            다른 무기로 시작 (주무기 선택)
          </button>
        </div>
      </div>
    );
  }

  const nextRerollCost = rerollPrice(rerollCount, currentWave);

  return (
    <div className="tavern-overlay">
      <div className="tavern-paper">
        <div className="tavern-header">
          <div className="tavern-title-block">
            <h1>
              {isOpening
                ? "잔월객잔 (殘月客棧) · 출진 준비"
                : `잔월객잔 (殘月客棧) · 제${currentWave}장 돌파`}
            </h1>
            {isOpening ? (
              <p>
                {weapon?.school} 전용 초식 <strong>{innate.name}(★1)</strong>을
                품고 강호에 나섭니다. 남은 3칸에 4대 진영의 비급을 자유롭게 섞어{" "}
                <strong>문파 융합(★2+★2)</strong>을 노려 보십시오.
              </p>
            ) : (
              <p>
                4대 진영의 비급을 최대 {MAX_AUX_SLOTS}슬롯까지 자유 조합할 수
                있습니다. 융합 짝이 맞는 두 무공을 모두 <strong>★2</strong>로
                올리면 금기 합격기가 개방됩니다.
              </p>
            )}
          </div>
          <div className="tavern-stat-row">
            <div className="tavern-stat-text">
              체력: {hp}/{maxHp} &nbsp;|&nbsp; 엽전:{" "}
              <span style={{ color: "#b81d13" }}>{coins}냥</span>
            </div>
            <div className="seal-badge">客棧休整</div>
          </div>
        </div>

        {/* Fusion Unlock Banner + Active Fusions Summary */}
        {fusionNotice && (
          <div className="fusion-unlock-banner" role="status">
            {fusionNotice}
          </div>
        )}
        {activeFusions.length > 0 && (
          <div className="tavern-fusion-bar">
            <span className="tavern-fusion-label">개방된 문파 융합</span>
            <div className="tavern-fusion-chips">
              {activeFusions.map((f) => (
                <span
                  key={f.id}
                  className="fusion-chip"
                  style={{ borderColor: f.color, color: f.color }}
                  title={f.description}
                >
                  {f.name} ({f.hanja})
                </span>
              ))}
            </div>
          </div>
        )}

        {/* 1. 3택 1 심법 증강 (Martial Heart Augments) */}
        {!isOpening && (
          <div
            className={`tavern-section ${confirmSkip ? "needs-choice" : ""}`}
          >
            <div className="tavern-section-title">
              <span>【 운기조식 심법 깨달음 (3택 1 무료 수련) 】</span>
              <span style={{ fontSize: "0.85rem", color: "#b81d13" }}>
                {hasChosenAugment ? "수련 완료" : "하나의 심법을 선택하십시오"}
              </span>
            </div>
            <div className="card-grid">
              {augmentChoices.map((aug) => (
                <div key={aug.id} className="martial-card">
                  <div>
                    <div className="card-top">
                      <span className="card-name">{aug.name}</span>
                      <span className="card-hanja">{aug.hanja}</span>
                    </div>
                    <p className="card-desc">{aug.description}</p>
                  </div>
                  <button
                    type="button"
                    className="ink-btn"
                    disabled={hasChosenAugment}
                    onClick={() => selectAugment(aug)}
                  >
                    {hasChosenAugment ? "선택 완료" : "심법 체득"}
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 2. 객잔 4대 진영 자유 조합 비급 상점 */}
        <div className="tavern-section">
          <div className="tavern-section-title">
            <span>【 4대 진영 비급 밀거래 (자유 조합 {equippedSkills.length}/{MAX_AUX_SLOTS}) 】</span>
            <div className="tavern-shop-actions">
              {activeSynergies.length > 0 && (
                <span className="tavern-synergy-hint">
                  상생: {activeSynergies.join(" · ")}
                </span>
              )}
              <button
                type="button"
                className="ink-btn tavern-reroll-btn"
                disabled={coins < nextRerollCost}
                onClick={rerollShop}
              >
                패 교체 ({nextRerollCost}냥)
              </button>
            </div>
          </div>

          {shopSkills.length === 0 ? (
            <p className="card-desc" style={{ padding: "8px 0" }}>
              이번 객잔의 비급을 모두 수련했습니다. 패 교체로 다른 진영의 비급을 찾아보십시오.
            </p>
          ) : (
            <div className="card-grid shop-grid-4">
              {shopSkills.map((skill) => {
                const existing = equippedSkills.find(
                  (s) => s.skillId === skill.id,
                );
                const isMaxStar = existing?.star === 3;
                const slotsFull =
                  !existing && equippedSkills.length >= MAX_AUX_SLOTS;
                const price = skillPrice(
                  skill,
                  existing?.count ?? 0,
                  currentWave,
                );
                const canBuy = coins >= price && !isMaxStar && !slotsFull;
                const faction = FACTIONS[skill.faction];
                const potentialFusions = findPotentialFusionsFor(
                  skill.id,
                  equippedSkills,
                );

                return (
                  <div
                    key={skill.id}
                    className={`martial-card ${potentialFusions.length > 0 ? "fusion-hint-card" : ""}`}
                  >
                    <div>
                      <div className="card-faction-row">
                        <span
                          className="faction-badge"
                          style={{
                            color: faction.color,
                            background: faction.bg,
                            borderColor: faction.color,
                          }}
                        >
                          {faction.name} · {skill.sect}
                        </span>
                        <span className="card-element-tag">
                          {ELEMENT_LABELS[skill.element]}
                        </span>
                      </div>
                      <div className="card-top">
                        <span className="card-name">
                          {skill.name}{" "}
                          {existing
                            ? `(★${existing.star} · ${existing.count}/4)`
                            : ""}
                        </span>
                        <span className="card-hanja">{skill.hanja}</span>
                      </div>
                      {potentialFusions.length > 0 && (
                        <div className="card-fusion-tag">
                          ⚡ 융합: {potentialFusions.map((f) => f.name).join(" · ")} (★2+★2)
                        </div>
                      )}
                      <p className="card-desc">{skill.description}</p>
                      <p
                        className="card-desc"
                        style={{
                          color: "#8f160e",
                          fontWeight: 700,
                          fontSize: "0.78rem",
                        }}
                      >
                        {skill.evolutionDesc}
                      </p>
                    </div>
                    <button
                      type="button"
                      className="ink-btn"
                      disabled={!canBuy}
                      onClick={() => buySkill(skill)}
                    >
                      {isMaxStar
                        ? "★3 초식 진화 달성"
                        : slotsFull
                          ? `슬롯 가득 참 (${MAX_AUX_SLOTS}/${MAX_AUX_SLOTS})`
                          : existing
                            ? `합성 수련 (${price}냥)`
                            : `비급 전수 (${price}냥)`}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer: Equipped summary, Meditate heal & Next Wave */}
        <div className="tavern-footer">
          <div className="tavern-footer-left">
            <button
              type="button"
              className="ink-btn"
              disabled={
                coins < shopPrice(SHOP_ECONOMY.meditateCost, currentWave) ||
                hp >= maxHp
              }
              onClick={meditateHeal}
            >
              운기조식 체력 {Math.round(SHOP_ECONOMY.meditateHealRatio * 100)}%
              회복 ({shopPrice(SHOP_ECONOMY.meditateCost, currentWave)}냥)
            </button>
            <span className="tavern-slot-summary">
              장착 슬롯 ({equippedSkills.length}/{MAX_AUX_SLOTS}):{" "}
              {equippedSkills.length === 0
                ? "없음"
                : equippedSkills
                    .map((eq) => {
                      const def = AUXILIARY_SKILLS.find(
                        (a) => a.id === eq.skillId,
                      );
                      return `${def?.name || eq.skillId}(★${eq.star})`;
                    })
                    .join(", ")}
            </span>
          </div>

          <button
            type="button"
            className={`ink-btn crimson ${confirmSkip ? "confirm-skip" : ""}`}
            onClick={() => {
              if (!hasChosenAugment && !confirmSkip) {
                setConfirmSkip(true);
                return;
              }
              startNextWave();
            }}
          >
            {confirmSkip
              ? "심법 미선택 · 그래도 출진 →"
              : `제${currentWave + 1}장 출진 (出陣) →`}
          </button>
        </div>
      </div>
    </div>
  );
};
