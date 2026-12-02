import React, { useEffect, useState } from "react";
import { MAX_AUX_SLOTS, shopPrice, skillPrice, useGameStore, weaponKit } from "@/store/useGameStore";
import { AUXILIARY_SKILLS, ELEMENT_LABELS, PRIMARY_WEAPONS, SYNERGY_RULES } from "@/data/martialArts";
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
    primaryWeaponId,
    augmentChoices,
    hasChosenAugment,
    buySkill,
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

  // The weapon's fixed 3-art kit and the 오행 상생 its elements can set off
  const weapon = PRIMARY_WEAPONS[primaryWeaponId];
  const kit = weaponKit(primaryWeaponId);
  const kitElements = kit.map((k) => k.element);
  const kitSynergies = SYNERGY_RULES.filter(
    (r) => kitElements.includes(r.statusTrigger) && kitElements.includes(r.incomingTrigger),
  ).map((r) => r.name);

  if (phase === "VICTORY" || phase === "DEFEAT") {
    const isVictory = phase === "VICTORY";
    return (
      <div className="tavern-overlay result-overlay">
        <div className="tavern-paper result-paper">
          <div className="seal-badge" style={{ display: "inline-block" }}>
            {isVictory ? "天魔討伐 · 천하태평" : "血染江湖 · 주화입마"}
          </div>
          <h1>{isVictory ? "무명검록(無名劍錄) 완성!" : "강호에 쓰러지다"}</h1>
          <p className="result-desc">
            {isVictory
              ? "천마혈존을 베어내고 사파의 포위망을 돌파했습니다. 그대의 검흔은 강호의 전설로 남을 것입니다."
              : `제${currentWave}장에서 사파의 포위망에 쓰러졌습니다. 운기조식 후 다시 검을 잡으십시오.`}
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
              <dt>보유 엽전</dt>
              <dd>{coins}냥</dd>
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
            {isOpening && (
              <p>
                빈손으로 강호에 나섭니다. 가진 엽전으로 첫 보조 무공을
                전수받으십시오.
              </p>
            )}
            <p>
              {weapon?.school} 보조 무공 {kit.length}종을 객잔에 들를 때마다 각각
              한 번씩 수련할 수 있습니다. 같은 무공을 거듭 수련하면 합성(★1+★1→★2,
              ★2+★2→★3 초식 진화)되며, 수련할수록 값이 오릅니다.
            </p>
          </div>
          <div className="tavern-stat-row">
            <div className="tavern-stat-text">
              체력: {hp}/{maxHp} &nbsp;|&nbsp; 엽전:{" "}
              <span style={{ color: "#b81d13" }}>{coins}냥</span>
            </div>
            <div className="seal-badge">客棧休整</div>
          </div>
        </div>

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

        {/* 2. 객잔 무공 비급 상점: the weapon's own kit */}
        <div className="tavern-section">
          <div className="tavern-section-title">
            <span>
              【 {weapon?.school} 비급 · {weapon?.name} 】
            </span>
            {kitSynergies.length > 0 && (
              <span style={{ fontSize: "0.8rem", color: "#8f160e" }}>
                상생: {kitSynergies.join(" · ")}
              </span>
            )}
          </div>
          <div className="card-grid">
            {kit.map((skill) => {
              const existing = equippedSkills.find(
                (s) => s.skillId === skill.id,
              );
              const isMaxStar = existing?.star === 3;
              const trainedThisVisit = !shopSkills.some((s) => s.id === skill.id);
              const price = skillPrice(skill, existing?.count ?? 0, currentWave);
              const canBuy = coins >= price && !isMaxStar && !trainedThisVisit;

              return (
                <div key={skill.id} className="martial-card">
                  <div>
                    <div className="card-top">
                      <span className="card-name">
                        {skill.name}{" "}
                        {existing
                          ? `(보유 ★${existing.star} · ${existing.count}/4)`
                          : ""}
                      </span>
                      <span className="card-hanja">
                        {skill.hanja} · {skill.sect} · {ELEMENT_LABELS[skill.element]}
                      </span>
                    </div>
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
                      : trainedThisVisit
                        ? "이번 객잔에서 수련 완료"
                        : existing
                          ? `합성 수련 (${price}냥)`
                          : `비급 전수 (${price}냥)`}
                  </button>
                </div>
              );
            })}
          </div>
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
