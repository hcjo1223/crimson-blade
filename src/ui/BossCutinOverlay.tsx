import React, { useEffect } from 'react';
import { BOSS_CUTIN_META } from '@/data/enemies';
import { useGameStore } from '@/store/useGameStore';

/**
 * Dramatic Boss Entrance Cut-In Overlay (제6장 흑혈도 · 제12장 천마혈존/검선/백면수라).
 * Pauses combat briefly (~2.2s, or instant dismiss on tap) with sumi-e portrait & calligraphic title.
 */
export const BossCutinOverlay: React.FC = () => {
  const { bossCutinId, dismissBossCutin } = useGameStore();

  useEffect(() => {
    if (!bossCutinId) return;
    const timer = window.setTimeout(() => {
      dismissBossCutin();
    }, 2800);
    return () => window.clearTimeout(timer);
  }, [bossCutinId, dismissBossCutin]);

  if (!bossCutinId) return null;
  const meta = BOSS_CUTIN_META[bossCutinId];
  if (!meta) return null;

  return (
    <div
      className="boss-cutin-overlay"
      role="dialog"
      aria-label={`강적 강림 · ${meta.title}`}
      onClick={dismissBossCutin}
    >
      <div
        className="boss-cutin-band"
        style={{
          borderTopColor: meta.accentHex,
          borderBottomColor: meta.accentHex,
        }}
      >
        <div className="boss-cutin-inner">
          <div
            className="boss-cutin-portrait-wrap"
            style={{ borderColor: meta.accentHex }}
          >
            <img
              src={meta.portrait}
              alt={meta.title}
              className="boss-cutin-portrait"
              draggable={false}
            />
          </div>

          <div className="boss-cutin-copy">
            <div className="boss-cutin-sub" style={{ color: meta.accentHex }}>
              {meta.subtitle}
            </div>
            <div className="boss-cutin-title-row">
              <h2 className="boss-cutin-title">{meta.title}</h2>
              <span
                className="boss-cutin-seal"
                style={{ background: meta.accentHex }}
              >
                {meta.hanja}
              </span>
            </div>
            <p className="boss-cutin-quote">{meta.introQuote}</p>
            <div className="boss-cutin-skip">화면을 탭하여 바로 교전</div>
          </div>
        </div>
      </div>
    </div>
  );
};
