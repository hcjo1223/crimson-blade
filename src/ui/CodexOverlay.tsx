import React, { useState } from 'react';
import {
  AUXILIARY_SKILLS,
  FACTIONS,
  FactionId,
  SECT_FUSIONS,
} from '@/data/martialArts';
import { ENEMY_DEFS, EnemyArchetypeId } from '@/data/enemies';
import { CODEX_SEALS, CURSE_DEFS, REALM_TIERS, getRealmTier } from '@/data/meta';
import { getActiveCurseMods, useMetaStore } from '@/store/useMetaStore';

type CodexTab = 'codex' | 'seals' | 'realm';

const BOSS_ENTRIES: Array<{ id: EnemyArchetypeId; faction: FactionId; routeHint: string }> = [
  { id: 'BOSS_LEFT_GUARD', faction: 'BLOOD_SECT', routeHint: '제6장 중간 보스' },
  { id: 'BOSS_BLOOD_LORD', faction: 'BLOOD_SECT', routeHint: '종장 기본 · 정파 편향 루트' },
  { id: 'BOSS_SWORD_SAINT', faction: 'ORTHODOX', routeHint: '종장 혈천교 평판 편향 루트' },
  { id: 'BOSS_IMPERIAL_CHIEF', faction: 'IMPERIAL', routeHint: '종장 황실 밀약 2회+ 루트' },
];

export const CodexOverlay: React.FC = () => {
  const {
    codexOpen,
    fame,
    realmLevel,
    discoveredSkills,
    discoveredFusions,
    defeatedBosses,
    unlockedSeals,
    totalArmorBreaks,
    totalKills,
    victories,
    activeCurses,
    setCodexOpen,
    upgradeRealm,
    toggleCurse,
  } = useMetaStore();

  const [tab, setTab] = useState<CodexTab>('codex');
  const [factionFilter, setFactionFilter] = useState<'ALL' | FactionId>('ALL');

  if (!codexOpen) return null;

  const currentRealm = getRealmTier(realmLevel);
  const nextRealm = realmLevel < REALM_TIERS.length - 1 ? getRealmTier(realmLevel + 1) : null;
  const curseMods = getActiveCurseMods(activeCurses);

  const filteredSkills =
    factionFilter === 'ALL'
      ? AUXILIARY_SKILLS
      : AUXILIARY_SKILLS.filter((s) => s.faction === factionFilter);

  const filteredBosses =
    factionFilter === 'ALL'
      ? BOSS_ENTRIES
      : BOSS_ENTRIES.filter((b) => b.faction === factionFilter);

  return (
    <div className="tavern-overlay codex-overlay" role="dialog" aria-label="무문록 도감 및 경지">
      <div className="tavern-paper codex-paper">
        <div className="codex-header">
          <div>
            <div className="codex-title-row">
              <h1>무문록 (無門錄)</h1>
              <span className="codex-realm-badge">
                {currentRealm.name} ({currentRealm.hanja})
              </span>
            </div>
            <p className="codex-sub">
              명성 <strong style={{ color: '#b81d13' }}>{fame}</strong> · 누적 참살 {totalKills}명 ·
              파갑 일섬 {totalArmorBreaks}회 · 제패 {victories}회
            </p>
          </div>
          <button
            type="button"
            className="ink-btn codex-close-btn"
            onClick={() => setCodexOpen(false)}
          >
            닫기 ✕
          </button>
        </div>

        {/* 3 Main Tabs */}
        <div className="codex-tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'codex'}
            className={`codex-tab-btn ${tab === 'codex' ? 'active' : ''}`}
            onClick={() => setTab('codex')}
          >
            4대 진영 도감
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'seals'}
            className={`codex-tab-btn ${tab === 'seals' ? 'active' : ''}`}
            onClick={() => setTab('seals')}
          >
            주홍 인장 ({unlockedSeals.length}/{CODEX_SEALS.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'realm'}
            className={`codex-tab-btn ${tab === 'realm' ? 'active' : ''}`}
            onClick={() => setTab('realm')}
          >
            경지 · 고행
          </button>
        </div>

        {/* TAB 1: 4-Faction Codex */}
        {tab === 'codex' && (
          <div className="codex-body">
            <div className="codex-filter-row">
              <button
                type="button"
                className={`codex-filter-chip ${factionFilter === 'ALL' ? 'active' : ''}`}
                onClick={() => setFactionFilter('ALL')}
              >
                전체
              </button>
              {(['ORTHODOX', 'BLOOD_SECT', 'OUTLAND', 'IMPERIAL'] as FactionId[]).map((fid) => {
                const f = FACTIONS[fid];
                return (
                  <button
                    key={fid}
                    type="button"
                    className={`codex-filter-chip ${factionFilter === fid ? 'active' : ''}`}
                    style={
                      factionFilter === fid
                        ? { background: f.color, borderColor: f.color, color: '#fff8ec' }
                        : { borderColor: f.color, color: f.color }
                    }
                    onClick={() => setFactionFilter(fid)}
                  >
                    {f.name}
                  </button>
                );
              })}
            </div>

            <div className="codex-section-label">
              【 보조 무공 비급 ({discoveredSkills.length}/{AUXILIARY_SKILLS.length}) 】
            </div>
            <div className="codex-grid">
              {filteredSkills.map((sk) => {
                const found = discoveredSkills.includes(sk.id);
                const fac = FACTIONS[sk.faction];
                return (
                  <div
                    key={sk.id}
                    className={`codex-card ${found ? 'unlocked' : 'locked'}`}
                    style={{ borderLeft: `4px solid ${fac.color}` }}
                  >
                    <div className="codex-card-head">
                      <span className="codex-card-title">
                        {found ? `${sk.name} (${sk.hanja})` : '??? (미발견 비급)'}
                      </span>
                      {found && <span className="red-ink-stamp">習得</span>}
                    </div>
                    <p className="codex-card-desc">
                      {found ? sk.description : `${fac.name} · ${sk.sect} 계열 비급을 객잔에서 습득하십시오.`}
                    </p>
                  </div>
                );
              })}
            </div>

            {factionFilter === 'ALL' && (
              <>
                <div className="codex-section-label">
                  【 문파 융합 초식 ({discoveredFusions.length}/{SECT_FUSIONS.length}) 】
                </div>
                <div className="codex-grid">
                  {SECT_FUSIONS.map((fu) => {
                    const found = discoveredFusions.includes(fu.id);
                    const sA = AUXILIARY_SKILLS.find((a) => a.id === fu.skillA);
                    const sB = AUXILIARY_SKILLS.find((a) => a.id === fu.skillB);
                    return (
                      <div
                        key={fu.id}
                        className={`codex-card ${found ? 'unlocked' : 'locked'}`}
                        style={{ borderLeft: `4px solid ${fu.color}` }}
                      >
                        <div className="codex-card-head">
                          <span className="codex-card-title">
                            {found ? `${fu.name} (${fu.hanja})` : '금기 융합 · ???'}
                          </span>
                          {found && <span className="red-ink-stamp">開放</span>}
                        </div>
                        <p className="codex-card-desc">
                          {found
                            ? fu.description
                            : `조합 힌트: ${sA?.name ?? fu.skillA}(★2) + ${sB?.name ?? fu.skillB}(★2)`}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            <div className="codex-section-label">
              【 강호 거두 · 보스 ({defeatedBosses.length}/{BOSS_ENTRIES.length}) 】
            </div>
            <div className="codex-grid">
              {filteredBosses.map((entry) => {
                const def = ENEMY_DEFS[entry.id];
                const fac = FACTIONS[entry.faction];
                const beaten = defeatedBosses.includes(entry.id);
                return (
                  <div
                    key={entry.id}
                    className={`codex-card ${beaten ? 'unlocked' : 'locked'}`}
                    style={{ borderLeft: `4px solid ${fac.color}` }}
                  >
                    <div className="codex-card-head">
                      <span className="codex-card-title">
                        {beaten ? `${def.name}` : `??? (${fac.name} 거두)`}
                      </span>
                      {beaten && <span className="red-ink-stamp">擊破</span>}
                    </div>
                    <p className="codex-card-desc">
                      {beaten ? `${def.hanja} · ${entry.routeHint}` : `출현 조건: ${entry.routeHint}`}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 2: Red Ink Seals (Achievements) */}
        {tab === 'seals' && (
          <div className="codex-body">
            <div className="seal-grid">
              {CODEX_SEALS.map((seal) => {
                const done = unlockedSeals.includes(seal.id);
                return (
                  <div key={seal.id} className={`seal-card ${done ? 'stamped' : ''}`}>
                    <div className={`seal-stamp-box ${done ? 'stamped' : ''}`}>
                      {done ? '印' : '未'}
                    </div>
                    <div className="seal-card-info">
                      <div className="seal-card-name">
                        {seal.name} <span className="card-hanja">{seal.hanja}</span>
                      </div>
                      <p className="seal-card-cond">{seal.condition}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 3: Realm Progression & Blood Cult Curses */}
        {tab === 'realm' && (
          <div className="codex-body">
            <div className="codex-section-label">【 경지(境地) 수련 · 영구 능력 강화 】</div>
            <div className="realm-ladder">
              {REALM_TIERS.map((tier) => {
                const reached = realmLevel >= tier.level;
                const isNext = nextRealm?.level === tier.level;
                return (
                  <div
                    key={tier.level}
                    className={`realm-step ${reached ? 'reached' : ''} ${isNext ? 'next' : ''}`}
                  >
                    <div className="realm-step-head">
                      <strong>
                        {tier.name} ({tier.hanja})
                      </strong>
                      <span className="realm-status-tag">
                        {reached ? '달성' : `${tier.cost} 명성`}
                      </span>
                    </div>
                    <p className="codex-card-desc">{tier.perkDesc}</p>
                  </div>
                );
              })}
            </div>

            {nextRealm ? (
              <button
                type="button"
                className="ink-btn crimson realm-upgrade-btn"
                disabled={fame < nextRealm.cost}
                onClick={() => upgradeRealm()}
              >
                {nextRealm.name}({nextRealm.hanja}) 경지 돌파 ({nextRealm.cost} 명성)
              </button>
            ) : (
              <div className="fusion-unlock-banner">화경(化境) · 무문의 최고 경지에 도달했습니다!</div>
            )}

            <div className="codex-section-label" style={{ marginTop: 14 }}>
              【 혈교의 저주 (고행) {curseMods.fameBonusPct > 0 ? `· 명성 +${curseMods.fameBonusPct}%` : ''} 】
            </div>
            {victories < 1 ? (
              <p className="codex-card-desc">
                종장(제12장)을 1회 이상 돌파하면 혈교의 저주(고행 단계)가 해금됩니다.
              </p>
            ) : (
              <div className="curse-list">
                {CURSE_DEFS.map((c) => {
                  const on = activeCurses.includes(c.id);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      className={`curse-toggle-card ${on ? 'active' : ''}`}
                      aria-pressed={on}
                      onClick={() => toggleCurse(c.id)}
                    >
                      <div className="curse-head">
                        <span>
                          <strong>{c.name}</strong> ({c.hanja})
                        </span>
                        <span className="curse-state">{on ? '적용 중' : '해제'}</span>
                      </div>
                      <p className="codex-card-desc">{c.description}</p>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
