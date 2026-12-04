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
  FactionId,
  PRIMARY_WEAPONS,
  SYNERGY_RULES,
  findPotentialFusionsFor,
  getActiveFusions,
} from "@/data/martialArts";
import {
  getDominantFaction,
  getInnkeeperDialogue,
} from "@/data/factions";
import { ENEMY_DEFS } from "@/data/enemies";
import { CODEX_SEALS } from "@/data/meta";
import { SHOP_ECONOMY } from "@/data/augments";
import { useMetaStore } from "@/store/useMetaStore";

const FACTION_ORDER: FactionId[] = ["ORTHODOX", "BLOOD_SECT", "OUTLAND", "IMPERIAL"];

export const TavernOverlay: React.FC = () => {
  const {
    phase,
    currentWave,
    hp,
    maxHp,
    coins,
    kills,
    equippedSkills,
    reputation,
    envoyOffers,
    hasChosenEnvoy,
    envoyNotice,
    tookDamageLastWave,
    finalBossId,
    shopSkills,
    rerollCount,
    fusionNotice,
    primaryWeaponId,
    augmentChoices,
    hasChosenAugment,
    buySkill,
    rerollShop,
    acceptEnvoyDeal,
    selectAugment,
    meditateHeal,
    startNextWave,
    restartGame,
    returnToTitle,
  } = useGameStore();
  const { lastRunReward, setCodexOpen } = useMetaStore();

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
  const dominantFaction = getDominantFaction(reputation);
  const innkeeperLine = getInnkeeperDialogue({
    wave: currentWave,
    hpRatio: hp / Math.max(1, maxHp),
    tookDamageLastWave,
    fusionCount: activeFusions.length,
    dominantFaction,
  });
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
    const bossLabel = finalBossId ? ENEMY_DEFS[finalBossId]?.name : "천마혈존";
    return (
      <div className="tavern-overlay result-overlay">
        <div className="tavern-paper result-paper">
          <div className="seal-badge" style={{ display: "inline-block" }}>
            {isVictory ? "無門制覇 · 강호 제패" : "血染江湖 · 주화입마"}
          </div>
          <h1>{isVictory ? "무문(無門) · 강호 제패!" : "강호에 쓰러지다"}</h1>
          <p className="result-desc">
            {isVictory
              ? `4대 진영의 비급을 융합해 「${bossLabel}」을(를) 베어냈습니다. 문파 없는 이단아의 검흔이 강호의 전설로 남을 것입니다.`
              : `제${currentWave}장에서 적의 포위망에 쓰러졌습니다. 명성을 쌓아 경지를 올리고 다시 출진하십시오.`}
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
              <dt>획득 명성</dt>
              <dd style={{ color: "#b81d13" }}>+{lastRunReward?.fameEarned ?? 0}</dd>
            </div>
          </dl>
          {lastRunReward && lastRunReward.newlyUnlockedSeals.length > 0 && (
            <div className="fusion-unlock-banner" style={{ marginBottom: 12 }}>
              주홍 인장 해금:{" "}
              {lastRunReward.newlyUnlockedSeals
                .map((sid) => CODEX_SEALS.find((s) => s.id === sid)?.name ?? sid)
                .join(" · ")}
            </div>
          )}
          <button
            type="button"
            className="ink-btn crimson result-restart"
            onClick={restartGame}
          >
            다시 강호로 출진 (재시작)
          </button>
          <button
            type="button"
            className="ink-btn result-restart"
            onClick={() => setCodexOpen(true)}
          >
            무문록 · 경지 수련 열기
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
                있습니다. 밀사와의 거래는 강호 평판과 다음 장 전장을 바꿉니다.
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

        {/* Innkeeper 1-line reactive quote + 4-Faction Reputation Bar */}
        <div className="tavern-narrative-row">
          <div className="innkeeper-quote">
            <span className="innkeeper-tag">객잔 주모</span>
            <span>{innkeeperLine}</span>
          </div>
          <div className="reputation-strip" aria-label="4대 진영 강호 평판">
            {FACTION_ORDER.map((fid) => {
              const f = FACTIONS[fid];
              const score = reputation[fid] ?? 0;
              const isDom = dominantFaction === fid;
              return (
                <span
                  key={fid}
                  className={`rep-pill ${isDom ? "dominant" : ""}`}
                  style={{
                    borderColor: f.color,
                    color: f.color,
                    background: isDom ? f.bg : "rgba(255,252,245,0.55)",
                  }}
                >
                  {f.name} <strong>{score}</strong>
                </span>
              );
            })}
          </div>
        </div>

        {/* Fusion Unlock Banner + Envoy Notice + Active Fusions Summary */}
        {fusionNotice && (
          <div className="fusion-unlock-banner" role="status">
            {fusionNotice}
          </div>
        )}
        {envoyNotice && (
          <div className="envoy-notice-banner" role="status">
            {envoyNotice}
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

        {/* 0. 진영 밀사 난입 · 위험한 거래 (2택 1 / 거절 가능) */}
        {!isOpening && envoyOffers.length > 0 && (
          <div className="tavern-section">
            <div className="tavern-section-title">
              <span>【 진영 밀사 밀약 (2택 1 · 거절 가능) 】</span>
              <span style={{ fontSize: "0.8rem", color: "#5a3278" }}>
                {hasChosenEnvoy ? "밀약 체결 완료" : "파격 보상과 대가를 저울질하십시오"}
              </span>
            </div>
            <div className="envoy-grid">
              {envoyOffers.map((deal) => {
                const faction = FACTIONS[deal.faction];
                return (
                  <div
                    key={deal.id}
                    className={`envoy-card ${hasChosenEnvoy ? "done" : ""}`}
                    style={{
                      borderColor: faction.color,
                      background: `linear-gradient(180deg, ${faction.bg}, rgba(246, 238, 224, 0.92))`,
                    }}
                  >
                    <div className="envoy-card-head">
                      <span
                        className="faction-badge"
                        style={{
                          color: faction.color,
                          background: "rgba(255,252,245,0.85)",
                          borderColor: faction.color,
                        }}
                      >
                        {faction.name} · {deal.envoyTitle}
                      </span>
                      <span
                        className="envoy-seal"
                        style={{ borderColor: faction.color, color: faction.color }}
                      >
                        {deal.envoyHanja}
                      </span>
                    </div>
                    <div className="envoy-deal-title">{deal.dealName}</div>
                    <p className="envoy-quote">{deal.quote}</p>
                    <div className="envoy-terms">
                      <div className="envoy-term reward">
                        <span className="term-label">보상</span>
                        <span>{deal.rewardText}</span>
                      </div>
                      <div className="envoy-term risk">
                        <span className="term-label">대가</span>
                        <span>{deal.riskText}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="ink-btn envoy-accept-btn"
                      style={
                        !hasChosenEnvoy
                          ? {
                              background: faction.color,
                              borderColor: faction.color,
                              color: "#fff8ec",
                            }
                          : undefined
                      }
                      disabled={hasChosenEnvoy}
                      onClick={() => acceptEnvoyDeal(deal)}
                    >
                      {hasChosenEnvoy ? "이번 객잔 밀약 종료" : `밀약 수락 (${faction.name} 평판 +2)`}
                    </button>
                  </div>
                );
              })}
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
