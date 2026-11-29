import React from 'react';
import { MAX_AUX_SLOTS, useGameStore } from '@/store/useGameStore';
import { AUXILIARY_SKILLS } from '@/data/martialArts';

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
    augmentChoices,
    hasChosenAugment,
    buySkill,
    rerollShop,
    selectAugment,
    meditateHeal,
    startNextWave,
    restartGame,
  } = useGameStore();

  if (phase === 'COMBAT' || phase === 'TITLE') return null;

  if (phase === 'VICTORY' || phase === 'DEFEAT') {
    const isVictory = phase === 'VICTORY';
    return (
      <div className="tavern-overlay">
        <div className="tavern-paper" style={{ maxWidth: 560, textAlign: 'center' }}>
          <div className="seal-badge" style={{ display: 'inline-block', marginBottom: 16 }}>
            {isVictory ? '天魔討伐 · 천하태평' : '血染江湖 · 주화입마'}
          </div>
          <h1 style={{ fontSize: '2.1rem', marginBottom: 12 }}>
            {isVictory ? '혈검행(血劍行) 완수!' : '강호에 쓰러지다'}
          </h1>
          <p style={{ color: '#524c46', marginBottom: 22, lineHeight: 1.6 }}>
            {isVictory
              ? '천마혈존을 베어내고 사파의 포위망을 돌파했습니다. 그대의 검흔은 강호의 전설로 남을 것입니다.'
              : `제${currentWave}장에서 사파의 포위망에 쓰러졌습니다. 운기조식 후 다시 검을 잡으십시오.`}
          </p>
          <div style={{ marginBottom: 24, fontWeight: 700 }}>
            도달 장수: 제{currentWave}장 &nbsp;|&nbsp; 총 참살: {kills}명 &nbsp;|&nbsp; 보유 엽전: {coins}냥
          </div>
          <button type="button" className="ink-btn crimson" onClick={restartGame}>
            다시 강호로 출진 (재시작)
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
            <h1>잔월객잔 (殘月客棧) · 제{currentWave}장 돌파</h1>
            <p>
              보조 무공은 최대 {MAX_AUX_SLOTS}슬롯까지 장착하며, 동일 무공 구매 시 자동 합성(★1+★1→★2, ★2+★2→★3 초식 진화)됩니다.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
            <div style={{ fontWeight: 900, fontSize: '1.1rem' }}>
              체력: {hp}/{maxHp} &nbsp;|&nbsp; 엽전: <span style={{ color: '#b81d13' }}>{coins}냥</span>
            </div>
            <div className="seal-badge">客棧休整</div>
          </div>
        </div>

        {/* 1. 3택 1 심법 증강 (Martial Heart Augments) */}
        <div className="tavern-section">
          <div className="tavern-section-title">
            <span>【 운기조식 심법 깨달음 (3택 1 무료 수련) 】</span>
            <span style={{ fontSize: '0.85rem', color: '#b81d13' }}>
              {hasChosenAugment ? '수련 완료' : '하나의 심법을 선택하십시오'}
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
                  {hasChosenAugment ? '선택 완료' : '심법 체득'}
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* 2. 객잔 무공 비급 상점 */}
        <div className="tavern-section">
          <div className="tavern-section-title">
            <span>【 무공 비급 상점 (화풍연환 · 빙뢰파쇄 · 뇌화폭렬 · 빙풍한파 4대 상생) 】</span>
            <button
              type="button"
              className="ink-btn"
              disabled={coins < 15}
              onClick={rerollShop}
              style={{ fontSize: '0.8rem', padding: '5px 12px' }}
            >
              비급 새로고침 (15냥)
            </button>
          </div>
          <div className="card-grid">
            {shopSkills.map((skill) => {
              const existing = equippedSkills.find((s) => s.skillId === skill.id);
              const isMaxStar = existing?.star === 3;
              // Allow purchase if merging with an owned skill even when 3 slots are full
              const slotsFull = !existing && equippedSkills.length >= MAX_AUX_SLOTS;
              const canBuy = coins >= skill.cost && !isMaxStar && !slotsFull;

              return (
                <div key={skill.id} className="martial-card">
                  <div>
                    <div className="card-top">
                      <span className="card-name">
                        {skill.name} {existing ? `(보유 ★${existing.star} · ${existing.count}/4)` : ''}
                      </span>
                      <span className="card-hanja">
                        {skill.hanja} · {skill.element}
                      </span>
                    </div>
                    <p className="card-desc">{skill.description}</p>
                    <p className="card-desc" style={{ color: '#8f160e', fontWeight: 700, fontSize: '0.78rem' }}>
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
                      ? '★3 초식 진화 달성'
                      : slotsFull
                      ? `보조 슬롯(${MAX_AUX_SLOTS}개) 가득 참`
                      : existing
                      ? `합성 수련 (${skill.cost}냥)`
                      : `비급 전수 (${skill.cost}냥)`}
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer: Equipped summary, Meditate heal & Next Wave */}
        <div className="tavern-footer">
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="ink-btn"
              disabled={coins < 20 || hp >= maxHp}
              onClick={meditateHeal}
            >
              운기조식 체력 40% 회복 (20냥)
            </button>
            <span style={{ fontSize: '0.85rem', color: '#524c46' }}>
              장착 슬롯 ({equippedSkills.length}/{MAX_AUX_SLOTS}):{' '}
              {equippedSkills
                .map((eq) => {
                  const def = AUXILIARY_SKILLS.find((a) => a.id === eq.skillId);
                  return `${def?.name || eq.skillId}(★${eq.star})`;
                })
                .join(', ')}
            </span>
          </div>

          <button type="button" className="ink-btn crimson" onClick={startNextWave}>
            제{currentWave + 1}장 출진 (出陣) →
          </button>
        </div>
      </div>
    </div>
  );
};
