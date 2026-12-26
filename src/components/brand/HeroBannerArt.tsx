import React from 'react';
import { BRAND_CONFIG } from '../../config/brand.config';

interface HeroBannerArtProps {
  activeTab: 'visao' | 'hoje';
  onTabChange: (tab: 'visao' | 'hoje') => void;
}

export const HeroBannerArt: React.FC<HeroBannerArtProps> = ({ activeTab, onTabChange }) => {
  return (
    <section
      className="relative w-full h-full rounded-[1.125rem] overflow-hidden zinc-banner-bg flex items-center justify-between px-7 select-none"
      aria-label={`Destaque ${BRAND_CONFIG.productName}`}
    >
      {/* Subtle Art-Deco geometric gold lines & corner flare (no bubble bokeh) */}
      <svg
        viewBox="0 0 900 220"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-0 w-full h-full opacity-55"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="bannerArcGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#DFBC72" stopOpacity="0.06" />
            <stop offset="45%" stopColor="#F3DC9F" stopOpacity="0.42" />
            <stop offset="100%" stopColor="#DFBC72" stopOpacity="0.12" />
          </linearGradient>
        </defs>
        <path d="M 380 220 Q 470 30 620 0" fill="none" stroke="url(#bannerArcGrad)" strokeWidth="1" />
        <path d="M 430 220 Q 530 48 700 0" fill="none" stroke="url(#bannerArcGrad)" strokeWidth="0.7" />
        <path d="M 0 18 L 120 18 L 145 0" fill="none" stroke="#DFBC72" strokeOpacity="0.28" strokeWidth="1" />
        <path d="M 472 44 l 2 6 6 2 -6 2 -2 6 -2 -6 -6 -2 6 -2 z" fill="#FFF0C4" opacity="0.65" />
        <path d="M 556 122 l 1.5 4.5 4.5 1.5 -4.5 1.5 -1.5 4.5 -1.5 -4.5 -4.5 -1.5 4.5 -1.5 z" fill="#F3DC9F" opacity="0.55" />
        <path d="M 416 142 l 1.2 3.6 3.6 1.2 -3.6 1.2 -1.2 3.6 -1.2 -3.6 -3.6 -1.2 3.6 -1.2 z" fill="#FFF0C4" opacity="0.45" />
      </svg>

      {/* Top-right discrete dashboard tabs: Visão Geral | Hoje */}
      <div
        className="absolute top-3.5 right-4 z-20 flex items-center gap-1 p-1 rounded-lg bg-[#071342]/45 backdrop-blur-sm border border-[#DFBC72]/35"
        role="tablist"
        aria-label="Modo do painel"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'visao'}
          onClick={() => onTabChange('visao')}
          className={`px-3 py-1 rounded-md text-[0.74rem] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F3DC9F] ${
            activeTab === 'visao'
              ? 'bg-gradient-to-b from-[#F3DC9F] to-[#D4AE5E] text-[#101A3B] font-bold shadow-sm'
              : 'text-white/85 hover:text-white'
          }`}
        >
          Visão Geral
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'hoje'}
          onClick={() => onTabChange('hoje')}
          className={`px-3 py-1 rounded-md text-[0.74rem] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F3DC9F] ${
            activeTab === 'hoje'
              ? 'bg-gradient-to-b from-[#F3DC9F] to-[#D4AE5E] text-[#101A3B] font-bold shadow-sm'
              : 'text-white/85 hover:text-white'
          }`}
        >
          Hoje
        </button>
      </div>

      {/* Left copy block */}
      <div className="relative z-10 flex flex-col justify-center max-w-[54%]">
        <h1 className="font-serif leading-none tracking-tight text-balance">
          <span className="text-white font-bold text-[2.65rem]">
            Z<span className="text-[0.88em]">i</span>NC
          </span>{' '}
          <span
            className="font-semibold text-[2.3rem]"
            style={{
              background: 'linear-gradient(180deg, #FFF0C4 0%, #DFBC72 58%, #B9913F 100%)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
            }}
          >
            Decor &amp; Festas
          </span>
        </h1>
        <p className="text-white/90 text-[1.22rem] leading-[1.25] font-normal mt-2">
          Elegância, qualidade e praticidade
          <br />
          para o seu evento!
        </p>
      </div>

      {/* Right luxury SVG floral centerpiece, crystal goblets & candles */}
      <div className="relative z-10 h-full w-[46%] flex items-end justify-end pointer-events-none">
        <svg
          viewBox="0 0 460 190"
          className="h-full w-auto max-w-none translate-y-[4%]"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="bannerTableGrad" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#071654" stopOpacity="0" />
              <stop offset="30%" stopColor="#0A206E" stopOpacity="0.62" />
              <stop offset="100%" stopColor="#0E2A8A" stopOpacity="0.88" />
            </linearGradient>
            <linearGradient id="crystalGrad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.68" />
              <stop offset="45%" stopColor="#DCE8FF" stopOpacity="0.24" />
              <stop offset="100%" stopColor="#F3DC9F" stopOpacity="0.38" />
            </linearGradient>
            <radialGradient id="candleFlame" cx="50%" cy="40%" r="55%">
              <stop offset="0%" stopColor="#FFFBEB" />
              <stop offset="50%" stopColor="#FBBF24" />
              <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* Table cloth base */}
          <path d="M20 156 L460 144 L460 190 L0 190 Z" fill="url(#bannerTableGrad)" />
          <path d="M35 156 Q240 146 460 152" stroke="#DFBC72" strokeOpacity="0.35" strokeWidth="1" fill="none" />

          {/* Tall greenery stems behind flowers */}
          <g stroke="#6D8E74" strokeWidth="1.6" fill="none" strokeLinecap="round" opacity="0.8">
            <path d="M225 100 Q200 58 175 42" />
            <path d="M235 98 Q242 46 250 22" />
            <path d="M245 100 Q278 60 302 44" />
            <path d="M222 104 Q190 78 164 76" />
            <path d="M250 104 Q286 78 310 74" />
          </g>
          {/* Leaves */}
          <g fill="#557B62" opacity="0.82">
            <ellipse cx="182" cy="54" rx="11" ry="4.2" transform="rotate(-35 182 54)" />
            <ellipse cx="168" cy="74" rx="10" ry="3.8" transform="rotate(-12 168 74)" />
            <ellipse cx="294" cy="54" rx="11" ry="4.2" transform="rotate(32 294 54)" />
            <ellipse cx="306" cy="73" rx="10" ry="3.8" transform="rotate(14 306 73)" />
            <ellipse cx="249" cy="34" rx="9" ry="3.8" transform="rotate(-70 249 34)" />
            <ellipse cx="205" cy="44" rx="9" ry="3.4" transform="rotate(-55 205 44)" />
            <ellipse cx="272" cy="42" rx="9" ry="3.4" transform="rotate(52 272 42)" />
          </g>

          {/* White bouquet roses & peonies */}
          <g>
            {/* Outer white blooms */}
            <circle cx="195" cy="78" r="15" fill="#F8F5F0" opacity="0.92" />
            <circle cx="195" cy="78" r="9" fill="#E8DFD5" opacity="0.65" />
            <circle cx="277" cy="77" r="14" fill="#F8F5F0" opacity="0.92" />
            <circle cx="277" cy="77" r="8" fill="#E8DFD5" opacity="0.65" />
            <circle cx="218" cy="56" r="13.5" fill="#FCFBF8" />
            <circle cx="218" cy="56" r="7" fill="#F1E7DC" opacity="0.7" />
            <circle cx="258" cy="56" r="13.5" fill="#FCFBF8" />
            <circle cx="258" cy="56" r="7" fill="#F1E7DC" opacity="0.7" />
            {/* Center large white bloom */}
            <circle cx="238" cy="71" r="19" fill="#FFFFFF" />
            <circle cx="238" cy="71" r="12" fill="#F4EDE3" opacity="0.75" />
            <circle cx="238" cy="71" r="5" fill="#E5C98B" opacity="0.55" />
            {/* Lower blooms */}
            <circle cx="212" cy="91" r="13" fill="#FBF9F6" />
            <circle cx="262" cy="90" r="13" fill="#FBF9F6" />
            <circle cx="236" cy="94" r="12" fill="#FFFFFF" />
            {/* Golden baby's breath sparkles */}
            <circle cx="186" cy="42" r="2.2" fill="#F7E19C" />
            <circle cx="290" cy="39" r="2" fill="#F7E19C" />
            <circle cx="240" cy="32" r="2.2" fill="#FFF7DC" />
            <circle cx="204" cy="35" r="1.8" fill="#FFF7DC" />
            <circle cx="272" cy="34" r="1.8" fill="#FFF7DC" />
          </g>

          {/* Crystal vase */}
          <path
            d="M210 99 L264 99 L254 148 Q237 156 220 148 Z"
            fill="url(#crystalGrad)"
            stroke="#FFFFFF"
            strokeOpacity="0.45"
            strokeWidth="1.2"
          />
          <path d="M224 103 L228 145 M237 103 L237 148 M250 103 L246 145" stroke="#FFFFFF" strokeOpacity="0.3" strokeWidth="1" />
          <ellipse cx="237" cy="150" rx="22" ry="4" fill="url(#crystalGrad)" stroke="#F3DC9F" strokeOpacity="0.45" strokeWidth="0.8" />

          {/* Left crystal goblet */}
          <g transform="translate(115, 92)">
            <path d="M12 10 Q12 40 27 42 Q42 40 42 10 Z" fill="url(#crystalGrad)" stroke="#FFFFFF" strokeOpacity="0.45" strokeWidth="1" />
            <line x1="27" y1="42" x2="27" y2="69" stroke="#F3DC9F" strokeOpacity="0.6" strokeWidth="1.6" />
            <ellipse cx="27" cy="70" rx="11" ry="2.8" fill="url(#crystalGrad)" />
          </g>

          {/* Small glowing pillar candle left */}
          <g transform="translate(166, 118)">
            <circle cx="9" cy="12" r="16" fill="url(#candleFlame)" opacity="0.45" />
            <path d="M9 6 Q13 13 9 18 Q5 13 9 6 Z" fill="#FDE68A" />
            <rect x="2" y="19" width="14" height="24" rx="2" fill="#FFF8EE" opacity="0.92" />
            <rect x="2" y="38" width="14" height="5" rx="1" fill="#DFBC72" opacity="0.45" />
          </g>

          {/* Right tall champagne flute */}
          <g transform="translate(302, 84)">
            <path d="M12 8 L17 44 Q22 48 27 44 L32 8 Z" fill="url(#crystalGrad)" stroke="#FFFFFF" strokeOpacity="0.5" strokeWidth="1" />
            <line x1="22" y1="46" x2="22" y2="75" stroke="#F3DC9F" strokeOpacity="0.6" strokeWidth="1.5" />
            <ellipse cx="22" cy="76" rx="10" ry="2.6" fill="url(#crystalGrad)" />
          </g>

          {/* Right pillar candle */}
          <g transform="translate(342, 112)">
            <circle cx="10" cy="12" r="18" fill="url(#candleFlame)" opacity="0.5" />
            <path d="M10 4 Q14.5 13 10 19 Q5.5 13 10 4 Z" fill="#FDE68A" />
            <rect x="2" y="20" width="16" height="30" rx="2" fill="#FFF8EE" opacity="0.95" />
            <rect x="2" y="45" width="16" height="5" rx="1" fill="#DFBC72" opacity="0.45" />
          </g>
        </svg>

        {/* Slanted Great Vibes handwritten phrase */}
        <div
          className="font-script absolute right-6 bottom-5 text-[1.45rem] leading-none whitespace-nowrap"
          style={{
            transform: 'rotate(-8deg)',
            color: '#F6E2A6',
            textShadow: '0 2px 10px rgba(0,0,0,0.45)',
          }}
        >
          Locação que faz a diferença!
        </div>
      </div>

      {/* Golden curved stroke across the bottom edge */}
      <svg
        viewBox="0 0 1200 44"
        preserveAspectRatio="none"
        className="absolute bottom-0 left-0 w-full h-9 pointer-events-none"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="goldCurveStroke" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#B9913F" stopOpacity="0.05" />
            <stop offset="35%" stopColor="#F3DC9F" stopOpacity="0.72" />
            <stop offset="70%" stopColor="#DFBC72" stopOpacity="0.48" />
            <stop offset="100%" stopColor="#B9913F" stopOpacity="0.05" />
          </linearGradient>
        </defs>
        <path
          d="M0 32 Q360 4 740 28 T1200 18"
          fill="none"
          stroke="url(#goldCurveStroke)"
          strokeWidth="2.2"
        />
        <path
          d="M0 38 Q400 14 780 34 T1200 24"
          fill="none"
          stroke="url(#goldCurveStroke)"
          strokeWidth="1"
          opacity="0.6"
        />
      </svg>
    </section>
  );
};
