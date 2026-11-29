import React from 'react';
import { useGameStore } from '@/store/useGameStore';
import { PRIMARY_WEAPONS } from '@/data/martialArts';

/**
 * Procedural Ink-Wash & Crimson Blade Main Title Screen (`혈검행 / 血劍行: Path of the Blood Blade`).
 * Recreates the poster artwork with 100% pure SVG/CSS/Canvas calligraphy, crimson seal,
 * diagonal blood-blade slash, and bottom Nameless Swordsman vs Sect silhouette stand-off.
 */
export const TitleOverlay: React.FC = () => {
  const { phase, primaryWeaponId, setPrimaryWeapon, startGameFromTitle } = useGameStore();

  if (phase !== 'TITLE') return null;

  return (
    <div className="title-overlay">
      {/* Background SVG Artwork: Ink Mountains, Bamboo, Diagonal Crimson Slash, and Silhouette Stand-off */}
      <svg
        className="title-art-svg"
        viewBox="0 0 800 1200"
        preserveAspectRatio="xMidYMax slice"
        aria-hidden="true"
      >
        <defs>
          <filter id="ink-rough" x="-20%" y="-20%" width="140%" height="140%">
            <feTurbulence
              type="fractalNoise"
              baseFrequency="0.035"
              numOctaves="4"
              result="noise"
            />
            <feDisplacementMap
              in="SourceGraphic"
              in2="noise"
              scale="18"
              xChannelSelector="R"
              yChannelSelector="G"
            />
          </filter>

          <linearGradient id="mountain-wash" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#6e685f" stopOpacity="0.32" />
            <stop offset="65%" stopColor="#8c8479" stopOpacity="0.14" />
            <stop offset="100%" stopColor="#e8dfd1" stopOpacity="0" />
          </linearGradient>

          <linearGradient id="crimson-slash-grad" x1="0%" y1="100%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#7a0d07" />
            <stop offset="45%" stopColor="#b81d13" />
            <stop offset="85%" stopColor="#e03226" />
            <stop offset="100%" stopColor="#ff8a7a" stopOpacity="0.2" />
          </linearGradient>
        </defs>

        {/* Distant Ink-Wash Misty Mountains (수묵 산수 배경) */}
        <path
          d="M0,980 L45,760 L110,820 L175,780 L235,960 Z"
          fill="url(#mountain-wash)"
          filter="url(#ink-rough)"
        />
        <path
          d="M520,970 L585,780 L640,835 L735,680 L800,760 L800,980 Z"
          fill="url(#mountain-wash)"
          filter="url(#ink-rough)"
        />
        <path
          d="M180,1040 L265,860 L330,920 L480,940 L550,840 L630,1040 Z"
          fill="url(#mountain-wash)"
        />

        {/* Ink Bamboo Stalks on Left & Right Edges */}
        <g stroke="#2c2825" strokeOpacity="0.48" strokeLinecap="round">
          <line x1="38" y1="1180" x2="64" y2="790" strokeWidth="5" />
          <line x1="68" y1="1180" x2="105" y2="830" strokeWidth="3.5" />
          <line x1="760" y1="1180" x2="725" y2="690" strokeWidth="7" />
          <line x1="782" y1="1180" x2="758" y2="730" strokeWidth="5" />
        </g>

        {/* Diagonal Black Ink Smoke Cloud behind the Crimson Slash */}
        <g filter="url(#ink-rough)" opacity="0.72">
          <path
            d="M110,945 Q380,730 745,420 Q785,480 680,580 Q410,790 125,955 Z"
            fill="#1f1c1b"
          />
          <circle cx="595" cy="525" r="78" fill="#2b2725" opacity="0.55" />
          <circle cx="480" cy="635" r="64" fill="#1a1817" opacity="0.6" />
          <circle cx="345" cy="755" r="52" fill="#1a1817" opacity="0.65" />
        </g>

        {/* Dynamic Diagonal Crimson Sword Qi Slash (붉은 검기 일섬) */}
        <g filter="url(#ink-rough)">
          <path
            d="M82,968 Q410,705 790,375 Q745,455 445,708 Q225,882 82,968 Z"
            fill="url(#crimson-slash-grad)"
          />
          <path
            d="M125,935 Q440,685 775,402"
            stroke="#b81d13"
            strokeWidth="18"
            fill="none"
            strokeLinecap="round"
          />
        </g>
        {/* Inner Razor-Sharp White/Crimson Core */}
        <path
          d="M108,948 Q425,692 750,418"
          stroke="#fff5eb"
          strokeWidth="3.5"
          fill="none"
          strokeLinecap="round"
          opacity="0.92"
        />

        {/* Ink & Blood Splatters along the diagonal slash */}
        <g fill="#1a1817" opacity="0.85">
          <circle cx="305" cy="740" r="14" />
          <circle cx="282" cy="775" r="6" />
          <circle cx="465" cy="585" r="9" />
          <circle cx="545" cy="675" r="11" />
          <circle cx="622" cy="618" r="13" />
          <circle cx="658" cy="595" r="6" />
          <circle cx="235" cy="810" r="5" />
          <circle cx="395" cy="785" r="7" />
        </g>
        <g fill="#b81d13" opacity="0.9">
          <circle cx="215" cy="835" r="7" />
          <circle cx="265" cy="805" r="9" />
          <circle cx="355" cy="710" r="8" />
          <circle cx="515" cy="610" r="10" />
          <circle cx="640" cy="515" r="7" />
          <circle cx="695" cy="470" r="6" />
        </g>

        {/* Bottom Battlefield Silhouette Stand-Off (사파 무리와 맞서는 무명 협객) */}
        {/* Distant faded enemy silhouettes */}
        <g fill="#4a443e" opacity="0.58">
          <path d="M165,1175 L175,1070 L195,1055 L215,1070 L225,1175 Z" />
          <circle cx="195" cy="1040" r="11" />
          <path d="M285,1175 L292,1080 L310,1065 L325,1080 L335,1175 Z" />
          <circle cx="310" cy="1052" r="10" />
          <path d="M510,1175 L520,1082 L538,1068 L555,1082 L565,1175 Z" />
          <circle cx="538" cy="1054" r="10" />
          <path d="M635,1175 L645,1070 L665,1055 L685,1070 L695,1175 Z" />
          <circle cx="665" cy="1040" r="11" />
        </g>

        {/* Midground Sect Warriors with drawn swords */}
        <g fill="#1c1a18">
          {/* Left Front Enemy 1 */}
          <path d="M35,1185 L68,1105 L62,1055 L92,1045 L125,1090 L155,1185 L120,1185 L95,1130 L68,1185 Z" />
          <circle cx="88" cy="1028" r="14" />
          <line x1="122" y1="1088" x2="178" y2="1015" stroke="#1c1a18" strokeWidth="4" />

          {/* Left Front Enemy 2 */}
          <path d="M205,1185 L220,1105 L215,1060 L248,1050 L275,1095 L290,1185 L260,1185 L245,1130 L230,1185 Z" />
          <circle cx="244" cy="1034" r="13" />
          <line x1="215" y1="1095" x2="185" y2="1052" stroke="#1c1a18" strokeWidth="3.5" />

          {/* Right Front Enemy 1 */}
          <path d="M565,1185 L585,1105 L582,1062 L612,1052 L635,1095 L650,1185 L620,1185 L605,1130 L590,1185 Z" />
          <circle cx="606" cy="1036" r="13" />
          <line x1="582" y1="1088" x2="555" y2="1018" stroke="#1c1a18" strokeWidth="3.5" />

          {/* Right Front Enemy 2 */}
          <path d="M685,1185 L710,1102 L705,1052 L738,1045 L765,1095 L785,1185 L752,1185 L732,1130 L712,1185 Z" />
          <circle cx="732" cy="1028" r="14" />
          <line x1="705" y1="1088" x2="625" y2="1050" stroke="#1c1a18" strokeWidth="4" />
        </g>

        {/* Center Hero: Nameless Swordsman in Conical Bamboo Hat (중앙 무명 협객 뒷모습 실루엣) */}
        <g fill="#12100f">
          {/* Conical Bamboo Hat (삿갓) */}
          <polygon points="400,928 345,962 455,962" fill="#181615" stroke="#0a0908" strokeWidth="3" />
          {/* Head & wind-blown hair */}
          <circle cx="400" cy="968" r="13" />
          <path
            d="M410,964 Q445,962 475,975 Q442,972 412,974 Z"
            fill="#181615"
          />
          {/* Torso & Tattered Martial Robe Coat */}
          <path d="M372,985 L428,985 L446,1052 L430,1056 L418,1018 L428,1075 L478,1135 L435,1132 L416,1152 L422,1185 L398,1185 L394,1115 L385,1185 L364,1185 L372,1110 L356,1048 L368,1045 Z" />
          {/* Crimson Waist Sash Hint */}
          <rect x="378" y="1044" width="44" height="8" rx="2" fill="#b81d13" />
          {/* Right Hand Drawn Blood Blade */}
          <line
            x1="418"
            y1="1048"
            x2="495"
            y2="1102"
            stroke="#12100f"
            strokeWidth="6"
            strokeLinecap="round"
          />
          <line
            x1="422"
            y1="1050"
            x2="495"
            y2="1102"
            stroke="#b81d13"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </g>

        {/* Dark Ink Ground Brush Stroke Base */}
        <path
          d="M0,1172 Q220,1155 400,1165 Q610,1155 800,1175 L800,1200 L0,1200 Z"
          fill="#141211"
        />
      </svg>

      {/* Main Calligraphic Title Composition */}
      <div className="title-content-wrapper">
        <div className="title-calligraphy-group">
          {/* English Subtitle on the left of '검/행' */}
          <div className="title-eng-subtitle">
            <div>PATH OF THE</div>
            <div>BLOOD BLADE</div>
          </div>

          {/* Vertical Korean Brush Calligraphy: 혈 검 행 */}
          <div className="title-kor-vertical" aria-label="혈검행">
            <span className="calli-char char-hyeol">혈</span>
            <span className="calli-char char-geom">검</span>
            <span className="calli-char char-haeng">행</span>
          </div>

          {/* Vertical Crimson Seal Stamp: 血劍行 */}
          <div className="title-crimson-seal" aria-label="血劍行 인장">
            <span>血</span>
            <span>劍</span>
            <span>行</span>
          </div>
        </div>

        {/* Bottom Interactive Weapon Selector & Start Action */}
        <div className="title-action-panel">
          <div className="title-weapon-picker">
            {Object.values(PRIMARY_WEAPONS).map((w) => (
              <button
                key={w.id}
                type="button"
                className={`title-weapon-chip ${primaryWeaponId === w.id ? 'selected' : ''}`}
                onClick={() => setPrimaryWeapon(w.id)}
              >
                <span className="chip-hanja">{w.hanja}</span>
                <span className="chip-name">{w.name}</span>
              </button>
            ))}
          </div>

          <button
            type="button"
            className="title-start-btn"
            onClick={startGameFromTitle}
          >
            <span className="start-seal-mark">出陣</span>
            <span className="start-main-text">강호 출진 (터치하여 시작)</span>
          </button>
        </div>
      </div>
    </div>
  );
};
