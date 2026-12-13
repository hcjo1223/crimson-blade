import React, { useEffect, useState } from "react";
import {
  MAX_AUX_SLOTS,
  innateSkillOf,
  rerollPrice,
  shopPrice,
  skillPrice,
  smugglerBundlePrice,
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
  FACTION_BONDS,
  FACTION_BOND_THRESHOLDS,
  TAVERN_ART,
  getActiveFactionBonds,
  getDominantFaction,
  getFactionBondTier,
  getInnkeeperDialogue,
  getTavernCutin,
} from "@/data/factions";
import {
  TAVERN_EVENTS,
  TAVERN_EVENT_TUNING,
  WEAPON_FORGE_OPTIONS,
} from "@/data/events";
import { ENEMY_DEFS } from "@/data/enemies";
import { CODEX_SEALS } from "@/data/meta";
import { SHOP_ECONOMY } from "@/data/augments";
import { WAVE_CLEAR_COINS } from "@/data/waves";
import { WaveMutatorDef, getWaveMutator } from "@/data/waveMutators";
import { useMetaStore } from "@/store/useMetaStore";

const FACTION_ORDER: FactionId[] = ["ORTHODOX", "BLOOD_SECT", "OUTLAND", "IMPERIAL"];

/** 심법 깨달음 and the skill shop share one tab ("skills") so a visit needs fewer taps. */
type TavernTab = "skills" | "envoys";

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
    skillPurchaseCount,
    rerollCount,
    fusionNotice,
    primaryWeaponId,
    augmentChoices,
    hasChosenAugment,
    tavernEvent,
    tavernEventResolved,
    tavernEventResult,
    buySkill,
    discardSkill,
    rerollShop,
    acceptEnvoyDeal,
    resolveSmithEvent,
    resolveGamblerEvent,
    resolveSmugglerEvent,
    resolveHermitEvent,
    dismissTavernEvent,
    selectAugment,
    meditateHeal,
    mutatorOffers,
    startNextWave,
    restartGame,
    returnToTitle,
  } = useGameStore();
  const { lastRunReward, setCodexOpen } = useMetaStore();

  // Arrival illustration + dialogue cut-in (one tap anywhere dismisses straight into the tavern)
  const [showCutin, setShowCutin] = useState(true);
  const [activeTab, setActiveTab] = useState<TavernTab>("skills");
  // Departing without taking the free augment needs a second tap, so it can't be skipped by accident
  const [confirmSkip, setConfirmSkip] = useState(false);
  // 장 변이 갈림길: departing before a forked chapter opens the two route cards first
  const [routePickerOpen, setRoutePickerOpen] = useState(false);

  // New tavern visit: the arrival cut-in plays on the opening visit and whenever a 기연 event waits;
  // on later routine visits it is skipped (the 주모 button reopens it, and her line stays in the header).
  useEffect(() => {
    if (phase === "TAVERN") {
      const s = useGameStore.getState();
      const hasEvent = s.tavernEvent !== null && !s.tavernEventResolved;
      setShowCutin(currentWave === 0 || hasEvent);
      setActiveTab("skills");
      setConfirmSkip(false);
      setRoutePickerOpen(false);
    }
  }, [phase, currentWave]);

  useEffect(() => {
    setConfirmSkip(false);
  }, [hasChosenAugment]);

  if (phase === "COMBAT" || phase === "TITLE") return null;

  const isOpening = currentWave === 0;
  const routeOffers: WaveMutatorDef[] = [];
  for (const id of mutatorOffers) {
    const m = getWaveMutator(id);
    if (m) routeOffers.push(m);
  }
  const hasFork = routeOffers.length > 0;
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
  const cutin = getTavernCutin({
    wave: currentWave,
    hpRatio: hp / Math.max(1, maxHp),
    tookDamageLastWave,
    fusionCount: activeFusions.length,
    dominantFaction,
    featuredEnvoy: envoyOffers[0],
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

  // Dramatic Tavern Entry Cut-In (Interactive 객잔 기연 on Waves 3, 5, 8, 10 OR standard NPC dialogue)
  if (showCutin) {
    const activeEvent = tavernEvent && !tavernEventResolved ? TAVERN_EVENTS[tavernEvent] : null;
    if (activeEvent) {
      const gamblerBet = Math.max(10, Math.floor(coins * 0.5));
      const bundleCost = smugglerBundlePrice(skillPurchaseCount);
      const hermitHpLoss = Math.max(1, Math.round(hp * TAVERN_EVENT_TUNING.hermitHpCostRatio));
      return (
        <div
          className="tavern-cutin-overlay"
          role="dialog"
          aria-label={`객잔 기연 · ${activeEvent.title}`}
        >
          <div className="tavern-cutin-card event-cutin-card" onClick={(e) => e.stopPropagation()}>
            <div className="cutin-scene-banner">
              <img
                src={TAVERN_ART.scene}
                alt="잔월객잔 내부"
                className="cutin-scene-img"
                draggable={false}
              />
              <div className="cutin-scene-gradient" />
              <div className="cutin-headline-pill event-pill">
                ✦ 객잔 기연 · {activeEvent.title}
              </div>
            </div>

            <div className="cutin-character-row">
              <div
                className="cutin-portrait-frame"
                style={{ borderColor: activeEvent.accentColor }}
              >
                <img
                  src={activeEvent.portrait}
                  alt={activeEvent.speaker}
                  className="cutin-portrait-img"
                  draggable={false}
                />
              </div>
              <div className="cutin-speaker-meta">
                <div className="cutin-speaker-top">
                  <span className="cutin-speaker-name">{activeEvent.speaker}</span>
                  <span
                    className="cutin-role-seal"
                    style={{ borderColor: activeEvent.accentColor, color: activeEvent.accentColor }}
                  >
                    {activeEvent.roleHanja}
                  </span>
                </div>
                <p className="cutin-dialogue">{activeEvent.dialogue}</p>
              </div>
            </div>

            <p className="cutin-sub-note">{activeEvent.subNote}</p>

            <div className="event-choice-stack">
              {activeEvent.id === "smith" &&
                WEAPON_FORGE_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    className="ink-btn event-choice-btn"
                    onClick={() => {
                      resolveSmithEvent(opt.id);
                      setShowCutin(false);
                    }}
                  >
                    <span className="event-choice-main">
                      {opt.name} ({opt.hanja})
                    </span>
                    <span className="event-choice-sub">{opt.desc}</span>
                  </button>
                ))}

              {activeEvent.id === "gambler" && (
                <button
                  type="button"
                  className="ink-btn crimson event-choice-btn"
                  disabled={coins < gamblerBet}
                  onClick={() => {
                    resolveGamblerEvent(true);
                    setShowCutin(false);
                  }}
                >
                  <span className="event-choice-main">주사위 굴리기 ({gamblerBet}냥 베팅)</span>
                  <span className="event-choice-sub">50% 성공 시 +{gamblerBet}냥 / 실패 시 -{gamblerBet}냥</span>
                </button>
              )}

              {activeEvent.id === "smuggler" && (
                <button
                  type="button"
                  className="ink-btn crimson event-choice-btn"
                  disabled={coins < bundleCost}
                  onClick={() => {
                    resolveSmugglerEvent(true);
                    setShowCutin(false);
                  }}
                >
                  <span className="event-choice-main">
                    봉인된 ★1 비급 2장 묶음 구매 ({bundleCost}냥)
                  </span>
                  <span className="event-choice-sub">
                    {coins < bundleCost
                      ? `엽전 부족 (보유 ${coins}냥)`
                      : "시세 대비 35% 할인 · 보유 비급이면 자동 합성"}
                  </span>
                </button>
              )}

              {activeEvent.id === "hermit" && (
                <button
                  type="button"
                  className="ink-btn crimson event-choice-btn"
                  disabled={hp <= 1}
                  onClick={() => {
                    resolveHermitEvent(true);
                    setShowCutin(false);
                  }}
                >
                  <span className="event-choice-main">혈기 -{hermitHpLoss} 나누고 심법 전수받기</span>
                  <span className="event-choice-sub">무작위 운기조식 심법 1종 즉시 추가 체득</span>
                </button>
              )}

              <button
                type="button"
                className="ink-btn event-pass-btn"
                onClick={() => {
                  if (activeEvent.id === "gambler") resolveGamblerEvent(false);
                  else if (activeEvent.id === "smuggler") resolveSmugglerEvent(false);
                  else if (activeEvent.id === "hermit") resolveHermitEvent(false);
                  else dismissTavernEvent();
                  setShowCutin(false);
                }}
              >
                사양하고 객잔으로 들어서기 →
              </button>
            </div>
          </div>
        </div>
      );
    }

    return (
      <div
        className="tavern-cutin-overlay"
        role="dialog"
        aria-label="잔월객잔 입장"
        onClick={() => setShowCutin(false)}
      >
        <div className="tavern-cutin-card" onClick={(e) => e.stopPropagation()}>
          <div className="cutin-scene-banner">
            <img
              src={TAVERN_ART.scene}
              alt="잔월객잔 내부"
              className="cutin-scene-img"
              draggable={false}
            />
            <div className="cutin-scene-gradient" />
            <div className="cutin-headline-pill">{cutin.headline}</div>
          </div>

          <div className="cutin-character-row">
            <div
              className="cutin-portrait-frame"
              style={{ borderColor: cutin.accentColor }}
            >
              <img
                src={cutin.portrait}
                alt={cutin.speaker}
                className="cutin-portrait-img"
                draggable={false}
              />
            </div>
            <div className="cutin-speaker-meta">
              <div className="cutin-speaker-top">
                <span className="cutin-speaker-name">{cutin.speaker}</span>
                <span
                  className="cutin-role-seal"
                  style={{ borderColor: cutin.accentColor, color: cutin.accentColor }}
                >
                  {cutin.roleHanja}
                </span>
              </div>
              <p className="cutin-dialogue">{cutin.dialogue}</p>
            </div>
          </div>

          <p className="cutin-sub-note">{cutin.subNote}</p>

          <button
            type="button"
            className="ink-btn crimson cutin-enter-btn"
            onClick={() => setShowCutin(false)}
          >
            객잔으로 들어서기 →
          </button>
        </div>
      </div>
    );
  }

  const nextRerollCost = rerollPrice(rerollCount, currentWave);
  const healCost = shopPrice(SHOP_ECONOMY.meditateCost, currentWave);

  const handleSelectAugment = (aug: (typeof augmentChoices)[number]) => {
    selectAugment(aug);
  };

  return (
    <div className="tavern-overlay tavern-fade-in">
      <div className="tavern-paper tavern-tabbed-paper">
        {/* Compact Sticky Top Header + Mini Innkeeper Portrait Strip */}
        <div className="tavern-compact-top">
          <div className="tavern-top-bar-row">
            <div>
              <h1 className="tavern-compact-title">
                {isOpening ? "잔월객잔 · 출진 준비" : `잔월객잔 · 제${currentWave}장 돌파`}
              </h1>
              <div className="tavern-stat-text compact">
                체력 <strong>{hp}/{maxHp}</strong> &nbsp;|&nbsp; 엽전{" "}
                <strong style={{ color: "#b81d13" }}>{coins}냥</strong>
              </div>
            </div>
            <button
              type="button"
              className="mini-innkeeper-btn"
              title="주모 대사 다시 보기"
              onClick={() => setShowCutin(true)}
            >
              <img
                src={TAVERN_ART.innkeeper}
                alt="잔월객잔 주모"
                className="mini-innkeeper-img"
                draggable={false}
              />
              <span className="mini-innkeeper-label">주모</span>
            </button>
          </div>

          <div className="tavern-mini-bark">
            <span>{innkeeperLine}</span>
          </div>

          {/* 3-Tab Navigation Bar (Waves 1~11) */}
          {!isOpening && (
            <div className="tavern-tab-bar" role="tablist" aria-label="잔월객잔 메뉴">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "skills"}
                className={`tavern-tab-btn ${activeTab === "skills" ? "active" : ""} ${confirmSkip && !hasChosenAugment ? "pulse-alert" : ""}`}
                onClick={() => setActiveTab("skills")}
              >
                <span>심법 · 비급</span>
                {!hasChosenAugment && <span className="tab-alert-dot" aria-label="심법 미선택" />}
                <span className="tab-count-badge">
                  {equippedSkills.length}/{MAX_AUX_SLOTS}
                </span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "envoys"}
                className={`tavern-tab-btn ${activeTab === "envoys" ? "active" : ""}`}
                onClick={() => setActiveTab("envoys")}
              >
                <span>진영 밀사</span>
                {hasChosenEnvoy ? (
                  <span className="tab-done-mark">✓</span>
                ) : (
                  <span className="tab-count-badge envoy">{envoyOffers.length}</span>
                )}
              </button>
            </div>
          )}
        </div>

        {/* Scrollable Tab Body */}
        <div className="tavern-tab-body">
          {/* Status Notices */}
          {tavernEventResult && (
            <div className="event-result-banner" role="status">
              {tavernEventResult}
            </div>
          )}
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

          {/* TAB 1 (top): 3택 1 무료 심법 — collapses to one line once chosen */}
          {!isOpening && activeTab === "skills" && hasChosenAugment && (
            <div className="tavern-section-title augment-done-line">
              <span>【 운기조식 심법 】</span>
              <span style={{ fontSize: "0.8rem", color: "#b81d13" }}>수련 완료 ✓</span>
            </div>
          )}
          {!isOpening && activeTab === "skills" && !hasChosenAugment && (
            <div className={`tavern-section ${confirmSkip ? "needs-choice" : ""}`}>
              <div className="tavern-section-title">
                <span>【 운기조식 심법 (3택 1 무료) 】</span>
                <span style={{ fontSize: "0.8rem", color: "#b81d13" }}>
                  {hasChosenAugment ? "수련 완료" : "하나를 선택하십시오"}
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
                      onClick={() => handleSelectAugment(aug)}
                    >
                      {hasChosenAugment ? "선택 완료" : "심법 체득"}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 1 (below): 4슬롯 비급 자유 조합 상점 (also default on Opening Wave 0) */}
          {(isOpening || activeTab === "skills") && (
            <div className="tavern-section">
              {isOpening && (
                <p className="opening-tip-line">
                  {weapon?.school} 전용 <strong>{innate.name}(★1)</strong> 시작 · 남은 3칸에 4대 진영 비급을 자유롭게 섞어{" "}
                  <strong>문파 융합(★2+★2)</strong>을 노리십시오.
                </p>
              )}

              {/* Visual 4-Slot Equipped Bar with Pivot/Discard Refund */}
              <div className="tavern-slots-board">
                <div className="tavern-slots-head">
                  <span>장착 비급 ({equippedSkills.length}/{MAX_AUX_SLOTS})</span>
                  {activeSynergies.length > 0 && (
                    <span className="tavern-synergy-hint">
                      상생: {activeSynergies.join(" · ")}
                    </span>
                  )}
                </div>
                <div className="tavern-slots-grid">
                  {Array.from({ length: MAX_AUX_SLOTS }).map((_, idx) => {
                    const eq = equippedSkills[idx];
                    const def = eq ? AUXILIARY_SKILLS.find((a) => a.id === eq.skillId) : null;
                    if (!eq || !def) {
                      return (
                        <div key={`slot-empty-${idx}`} className="tavern-slot-box empty">
                          <span>빈 슬롯 {idx + 1}</span>
                        </div>
                      );
                    }
                    const fac = FACTIONS[def.faction];
                    const refund = SHOP_ECONOMY.discardRefundPerCopy * (eq.paid ?? 0);
                    return (
                      <div
                        key={eq.skillId}
                        className="tavern-slot-box filled"
                        style={{ borderColor: fac.color, background: fac.bg }}
                      >
                        <div className="slot-box-top">
                          <span className="slot-box-stars" style={{ color: fac.color }}>
                            {"★".repeat(eq.star)}
                          </span>
                          {equippedSkills.length > 1 && (
                            <button
                              type="button"
                              className="slot-discard-btn"
                              title={
                                refund > 0
                                  ? `${def.name} 비급 교체 (+${refund}냥 환급 · ${fac.name} 평판 -${eq.paid ?? 0})`
                                  : `${def.name} 비급 교체 (무상으로 얻은 비급이라 환급 없음)`
                              }
                              onClick={() => discardSkill(eq.skillId)}
                            >
                              {refund > 0 ? `× +${refund}냥` : "× 폐기"}
                            </button>
                          )}
                        </div>
                        <div className="slot-box-name">{def.name}</div>
                        <div className="slot-box-meta">
                          {fac.name} · {eq.count}/4
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Active Fusions Strip */}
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
                        ⚡ {f.name} ({f.hanja})
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <div className="tavern-section-title">
                <div className="tavern-shop-title-group">
                  <span>【 ★1 비급 밀거래 】</span>
                  <span className="shop-price-hint">
                    구매마다 +{Math.round(SHOP_ECONOMY.skillPriceGrowthPerPurchase * 100)}% · 누적 {skillPurchaseCount}회
                  </span>
                </div>
                <button
                  type="button"
                  className="ink-btn tavern-reroll-btn"
                  disabled={coins < nextRerollCost}
                  onClick={rerollShop}
                >
                  패 교체 ({nextRerollCost === 0 ? "무료" : `${nextRerollCost}냥`})
                </button>
              </div>

              {shopSkills.length === 0 ? (
                <p className="card-desc" style={{ padding: "8px 0" }}>
                  이번 객잔의 비급을 모두 수련했습니다. 패 교체로 다른 진영의 비급을 찾아보십시오.
                </p>
              ) : (
                <div className="card-grid shop-grid-4">
                  {shopSkills.map((skill) => {
                    const existing = equippedSkills.find((s) => s.skillId === skill.id);
                    const isMaxStar = existing?.star === 3;
                    const slotsFull = !existing && equippedSkills.length >= MAX_AUX_SLOTS;
                    const price = skillPrice(skill, skillPurchaseCount);
                    const canBuy = coins >= price && !isMaxStar && !slotsFull;
                    const faction = FACTIONS[skill.faction];
                    const potentialFusions = findPotentialFusionsFor(skill.id, equippedSkills);
                    const ownedHint = !existing
                      ? null
                      : existing.count === 1
                        ? "보유 ★1 (1/4) · 구매 시 ★2 승급!"
                        : existing.count === 2
                          ? "보유 ★2 (2/4) · 2장 더 모으면 ★3 진화"
                          : existing.count === 3
                            ? "보유 ★2 (3/4) · 구매 시 ★3 초식 진화!"
                            : "★3 초식 진화 완료";

                    return (
                      <div
                        key={skill.id}
                        className={`martial-card ${potentialFusions.length > 0 ? "fusion-hint-card" : ""}`}
                      >
                        <div>
                          <div className="card-faction-row">
                            <div className="card-faction-left">
                              <span className="shop-star1-badge">★1</span>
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
                            </div>
                            <span className="card-element-tag">
                              {ELEMENT_LABELS[skill.element]}
                            </span>
                          </div>
                          <div className="card-top">
                            <span className="card-name">{skill.name}</span>
                            <span className="card-hanja">{skill.hanja}</span>
                          </div>
                          {ownedHint && (
                            <div className="card-owned-progress">{ownedHint}</div>
                          )}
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
                              fontSize: "0.76rem",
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
                              ? "슬롯 가득 참 (상단 ×로 교체)"
                              : existing
                                ? `★1 합성 (${price}냥)`
                                : `★1 전수 (${price}냥)`}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* TAB 3: 진영 밀사 (2~3인 초상화 밀약 + 4대 진영 평판 바) */}
          {!isOpening && activeTab === "envoys" && (
            <div className="tavern-section">
              <div className="reputation-panel">
                <div className="reputation-panel-head">
                  <span className="reputation-panel-title">강호 4대 진영 평판 · 결속 패시브</span>
                  <span className="reputation-threshold-hint">
                    평판 {FACTION_BOND_THRESHOLDS.tier1}(I) / {FACTION_BOND_THRESHOLDS.tier2}(II)
                  </span>
                </div>
                <div className="reputation-strip" aria-label="4대 진영 강호 평판">
                  {FACTION_ORDER.map((fid) => {
                    const f = FACTIONS[fid];
                    const score = reputation[fid] ?? 0;
                    const tier = getFactionBondTier(score);
                    const isDom = dominantFaction === fid;
                    return (
                      <span
                        key={fid}
                        className={`rep-pill ${isDom ? "dominant" : ""}`}
                        style={{
                          borderColor: f.color,
                          color: f.color,
                          background: tier > 0 || isDom ? f.bg : "rgba(255,252,245,0.7)",
                        }}
                      >
                        {f.name} <strong>{score}</strong>
                        {tier > 0 && <span className="rep-tier-tag">{tier === 2 ? "II" : "I"}</span>}
                      </span>
                    );
                  })}
                </div>
                {(() => {
                  const activeBonds = getActiveFactionBonds(reputation);
                  if (activeBonds.length === 0) {
                    return (
                      <div className="bond-empty-hint">
                        비급 구매(+1)나 밀사 거래(+2)로 한 진영의 평판 3에 도달하면 결속 패시브가 개방됩니다.
                      </div>
                    );
                  }
                  return (
                    <div className="bond-status-list">
                      {activeBonds.map((b) => {
                        const f = FACTIONS[b.def.faction];
                        return (
                          <div
                            key={b.def.faction}
                            className="bond-status-item"
                            style={{ borderLeftColor: f.color }}
                          >
                            <strong style={{ color: f.color }}>
                              {b.def.name} {b.tier === 2 ? "극의(II)" : "결속(I)"}:
                            </strong>{" "}
                            <span>{b.tier === 2 ? b.def.tier2Desc : b.def.tier1Desc}</span>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
                <div className="bond-preview-grid">
                  {FACTION_ORDER.filter((fid) => getFactionBondTier(reputation[fid] ?? 0) === 0).map((fid) => {
                    const b = FACTION_BONDS[fid];
                    const f = FACTIONS[fid];
                    return (
                      <div key={fid} className="bond-preview-line">
                        <span style={{ color: f.color, fontWeight: 800 }}>{b.shortLabel}(3):</span>{" "}
                        {b.tier1Desc}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="tavern-section-title" style={{ marginTop: 10 }}>
                <span>【 진영 밀사 밀약 (택 1 · 거절 가능) 】</span>
                <span style={{ fontSize: "0.78rem", color: "#5a3278" }}>
                  {hasChosenEnvoy ? "밀약 종료" : "보상과 대가를 저울질하십시오"}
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
                        background: `linear-gradient(180deg, ${faction.bg}, rgba(246, 238, 224, 0.94))`,
                      }}
                    >
                      <div className="envoy-portrait-header">
                        <img
                          src={TAVERN_ART.envoys[deal.faction]}
                          alt={deal.envoyTitle}
                          className="envoy-portrait-thumb"
                          style={{ borderColor: faction.color }}
                          draggable={false}
                        />
                        <div className="envoy-header-meta">
                          <div className="envoy-card-head">
                            <span
                              className="faction-badge"
                              style={{
                                color: faction.color,
                                background: "rgba(255,252,245,0.88)",
                                borderColor: faction.color,
                              }}
                            >
                              {faction.name}
                            </span>
                            <span
                              className="envoy-seal"
                              style={{ borderColor: faction.color, color: faction.color }}
                            >
                              {deal.envoyHanja}
                            </span>
                          </div>
                          <div className="envoy-deal-title">{deal.dealName}</div>
                          <div className="envoy-speaker-sub">{deal.envoyTitle}</div>
                        </div>
                      </div>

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
                        {hasChosenEnvoy
                          ? "이번 객잔 밀약 종료"
                          : `밀약 수락 (${faction.name} 평판 +2)`}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Compact Sticky Footer */}
        <div className="tavern-footer compact-footer">
          <button
            type="button"
            className="ink-btn tavern-heal-btn"
            disabled={coins < healCost || hp >= maxHp}
            onClick={meditateHeal}
          >
            체력 +{Math.round(SHOP_ECONOMY.meditateHealRatio * 100)}% ({healCost}냥)
          </button>

          <button
            type="button"
            className={`ink-btn crimson tavern-depart-btn ${confirmSkip ? "confirm-skip" : ""}`}
            onClick={() => {
              if (!hasChosenAugment && !confirmSkip) {
                setActiveTab("skills");
                setConfirmSkip(true);
                return;
              }
              if (hasFork) {
                setRoutePickerOpen(true);
                return;
              }
              startNextWave();
            }}
          >
            {confirmSkip
              ? "심법 미선택 · 그래도 출진 →"
              : hasFork
                ? `제${currentWave + 1}장 갈림길 →`
                : `제${currentWave + 1}장 출진 →`}
          </button>
        </div>
      </div>

      {routePickerOpen && hasFork && (
        <div
          className="tavern-cutin-overlay route-picker-overlay"
          role="dialog"
          aria-label={`제${currentWave + 1}장 갈림길`}
          onClick={() => setRoutePickerOpen(false)}
        >
          <div className="tavern-cutin-card route-picker-card" onClick={(e) => e.stopPropagation()}>
            <div className="route-picker-head">
              <div className="route-picker-title">【 제{currentWave + 1}장 갈림길 】</div>
              <div className="route-picker-sub">두 길 중 하나를 골라 출진하십시오. 험한 길일수록 보상이 큽니다.</div>
            </div>
            <div className="route-grid">
              {routeOffers.map((m) => (
                <div key={m.id} className={`envoy-card route-card ${m.risk}`}>
                  <div className="envoy-card-head">
                    <span className={`route-risk-badge ${m.risk}`}>
                      {m.risk === "high" ? "험로 (險路)" : "평로 (平路)"}
                    </span>
                    <span className="envoy-seal">{m.hanja}</span>
                  </div>
                  <div className="envoy-deal-title">{m.name}</div>
                  <div className="envoy-terms">
                    <div className="envoy-term risk">
                      <span className="term-label">변이</span>
                      <span>{m.desc}</span>
                    </div>
                    <div className="envoy-term reward">
                      <span className="term-label">보상</span>
                      <span>
                        장 돌파 엽전 {Math.round(WAVE_CLEAR_COINS * m.coinMult)}냥 (평소 {WAVE_CLEAR_COINS}냥) · 명성 +
                        {m.fameBonus}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="ink-btn crimson route-pick-btn"
                    onClick={() => {
                      setRoutePickerOpen(false);
                      startNextWave(m.id);
                    }}
                  >
                    이 길로 출진 →
                  </button>
                </div>
              ))}
            </div>
            <button type="button" className="ink-btn route-back-btn" onClick={() => setRoutePickerOpen(false)}>
              객잔으로 돌아가기
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
