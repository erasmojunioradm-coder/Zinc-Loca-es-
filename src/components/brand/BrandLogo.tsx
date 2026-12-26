import React, { useEffect, useState } from 'react';
import { BRAND_CONFIG } from '../../config/brand.config';
import type { SidebarTheme } from '../../design/tokens';

interface BrandLogoProps {
  theme?: SidebarTheme;
  compact?: boolean;
  customImageUrl?: string | null;
}

const ProvisionalLdLogo: React.FC<{ isLight: boolean; compact: boolean }> = ({
  isLight,
  compact,
}) => {
  const badgeBg = isLight ? '#0D2275' : '#0A1A5C';
  const ringStroke = isLight ? '#C9A24D' : '#E6C983';
  const monogramFill = isLight ? '#F8E3A3' : '#FFF0C4';
  const titleColor = isLight ? '#0E1A3B' : '#FFF2CC';
  const subtitleColor = isLight ? '#163BB8' : '#DFBC72';

  return (
    <div
      className={`w-full flex items-center justify-center gap-2.5 ${
        compact ? 'py-1.5' : 'py-2'
      }`}
      aria-label={BRAND_CONFIG.productName}
    >
      <svg
        viewBox="0 0 64 64"
        className={`shrink-0 drop-shadow-sm ${compact ? 'w-10 h-10' : 'w-12 h-12'}`}
        role="img"
        aria-label="Monograma LD"
      >
        <defs>
          <linearGradient id="ldBadgeGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={isLight ? '#163BB8' : '#122E92'} />
            <stop offset="100%" stopColor={badgeBg} />
          </linearGradient>
          <linearGradient id="ldGoldStroke" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FFF0C4" />
            <stop offset="50%" stopColor={ringStroke} />
            <stop offset="100%" stopColor="#B88E3B" />
          </linearGradient>
        </defs>
        <rect
          x="3"
          y="3"
          width="58"
          height="58"
          rx="14"
          fill="url(#ldBadgeGrad)"
          stroke="url(#ldGoldStroke)"
          strokeWidth="2.5"
        />
        <rect
          x="8"
          y="8"
          width="48"
          height="48"
          rx="10"
          fill="none"
          stroke="url(#ldGoldStroke)"
          strokeOpacity="0.45"
          strokeWidth="1"
        />
        <text
          x="32"
          y="41"
          textAnchor="middle"
          fill={monogramFill}
          fontFamily="Playfair Display, Georgia, serif"
          fontWeight="700"
          fontSize="26"
          letterSpacing="1"
        >
          LD
        </text>
      </svg>

      <div className="flex flex-col items-start text-left leading-none min-w-0">
        <span
          className={`font-serif font-bold tracking-tight truncate ${
            compact ? 'text-[1.15rem]' : 'text-[1.32rem]'
          }`}
          style={{ color: titleColor }}
        >
          {BRAND_CONFIG.shortName}
        </span>
        <span
          className={`font-semibold uppercase tracking-[0.18em] mt-1 ${
            compact ? 'text-[0.58rem]' : 'text-[0.64rem]'
          }`}
          style={{ color: subtitleColor }}
        >
          Er. Jr
        </span>
      </div>
    </div>
  );
};

export const BrandLogo: React.FC<BrandLogoProps> = ({
  theme = 'light',
  compact = false,
  customImageUrl,
}) => {
  const isLight = theme === 'light';
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [customImageUrl]);

  const showCustomLogo = Boolean(customImageUrl) && !imgFailed;

  return (
    <div className="w-full flex flex-col items-center justify-center text-center select-none px-2">
      {showCustomLogo ? (
        <div
          className={`w-full overflow-hidden rounded-lg flex items-center justify-center ${
            compact ? 'max-w-[12.5rem]' : 'max-w-[14.5rem]'
          }`}
          style={
            isLight
              ? undefined
              : {
                  WebkitMaskImage:
                    'radial-gradient(ellipse 94% 92% at 50% 50%, #000 78%, transparent 100%)',
                  maskImage:
                    'radial-gradient(ellipse 94% 92% at 50% 50%, #000 78%, transparent 100%)',
                }
          }
        >
          <img
            src={customImageUrl!}
            alt={BRAND_CONFIG.productName}
            onError={() => setImgFailed(true)}
            className={`w-full aspect-[4/3] object-contain block mx-auto transition-transform duration-200 ${
              isLight ? 'mix-blend-multiply' : ''
            }`}
          />
        </div>
      ) : (
        <ProvisionalLdLogo isLight={isLight} compact={compact} />
      )}
    </div>
  );
};
