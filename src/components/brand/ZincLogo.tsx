import React, { useEffect, useState } from 'react';
import type { SidebarTheme } from '../../design/tokens';

interface ZincLogoProps {
  theme?: SidebarTheme;
  compact?: boolean;
  customImageUrl?: string | null;
}

const LOGO_LUXURY_DARK = './src/assets/images/zinc_logo_3d_dark_1797788304542.jpg';
const LOGO_LUXURY_LIGHT = './src/assets/images/zinc_logo_3d_light_1797788303638.jpg';

export const ZincLogo: React.FC<ZincLogoProps> = ({
  theme = 'light',
  compact = false,
  customImageUrl,
}) => {
  const isLight = theme === 'light';
  const [imgFailed, setImgFailed] = useState(false);

  const src = customImageUrl ?? (isLight ? LOGO_LUXURY_LIGHT : LOGO_LUXURY_DARK);

  useEffect(() => {
    setImgFailed(false);
  }, [src]);

  const isCustomLogo = Boolean(customImageUrl);

  return (
    <div className="w-full flex flex-col items-center justify-center text-center select-none px-2">
      {!imgFailed ? (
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
            src={src}
            alt="ZiNC Decor & Festas"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className={`w-full aspect-[4/3] object-contain block mx-auto transition-transform duration-200 ${
              isCustomLogo ? '' : 'scale-[1.54]'
            } ${isLight ? 'mix-blend-multiply' : ''}`}
          />
        </div>
      ) : (
        /* Graceful fallback typography if image cannot load */
        <div className="flex flex-col items-center py-2">
          <div
            className="font-serif font-bold tracking-tight leading-none text-[2.2rem]"
            style={{
              background: isLight
                ? 'linear-gradient(135deg, #B9913F 0%, #8E6A22 100%)'
                : 'linear-gradient(180deg, #FFF0C4 0%, #DFBC72 52%, #B9913F 100%)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
            }}
          >
            Z<span className="text-[0.88em] font-semibold">i</span>NC
          </div>
          <div
            className={`font-serif font-medium tracking-[0.06em] mt-0.5 text-[0.8rem] ${
              isLight ? 'text-[#0E1A3B]' : 'text-[#F5ECD4]'
            }`}
          >
            Decor &amp; Festas
          </div>
        </div>
      )}
    </div>
  );
};
