import React, { useEffect, useState } from 'react';
import type { SidebarTheme } from '../../design/tokens';

interface ZincLogoProps {
  theme?: SidebarTheme;
  compact?: boolean;
  customImageUrl?: string | null;
}

const LOGO_3D_DARK = '/src/assets/images/zinc_crown_3d_dark_v2_1797711543411.jpg';
const LOGO_3D_LIGHT = '/src/assets/images/zinc_crown_3d_light_v2_1797711544287.jpg';

export const ZincLogo: React.FC<ZincLogoProps> = ({
  theme = 'dark',
  compact = false,
  customImageUrl,
}) => {
  const isLight = theme === 'light';
  const [imgFailed, setImgFailed] = useState(false);

  const src = customImageUrl ?? (isLight ? LOGO_3D_LIGHT : LOGO_3D_DARK);

  useEffect(() => {
    setImgFailed(false);
  }, [src]);

  return (
    <div className="w-full flex flex-col items-center justify-center text-center select-none px-3">
      {!imgFailed ? (
        <div
          className={`w-full flex items-center justify-center ${
            compact ? 'max-w-[9.5rem]' : 'max-w-[12.25rem]'
          }`}
        >
          <img
            src={src}
            alt="ZiNC Decor & Festas"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className={`w-full aspect-[4/3] object-contain block mx-auto rounded-lg ${
              isLight ? 'mix-blend-multiply' : ''
            }`}
            style={
              isLight
                ? undefined
                : {
                    WebkitMaskImage:
                      'radial-gradient(ellipse 88% 84% at 50% 50%, #000 72%, transparent 100%)',
                    maskImage:
                      'radial-gradient(ellipse 88% 84% at 50% 50%, #000 72%, transparent 100%)',
                  }
            }
          />
        </div>
      ) : (
        /* Graceful fallback typography if image cannot load */
        <div className="flex flex-col items-center py-2">
          <div
            className="font-serif font-bold tracking-tight leading-none text-[2.2rem]"
            style={{
              background: isLight
                ? 'linear-gradient(135deg, #B88628 0%, #8C6115 100%)'
                : 'linear-gradient(180deg, #F8E3A3 0%, #E5B65B 52%, #C89B3C 100%)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
            }}
          >
            Z<span className="text-[0.88em] font-semibold">i</span>NC
          </div>
          <div
            className={`font-serif font-medium tracking-[0.06em] mt-0.5 text-[0.8rem] ${
              isLight ? 'text-[#2D1F4B]' : 'text-white/95'
            }`}
          >
            Decor &amp; Festas
          </div>
        </div>
      )}

      {/* Centered tagline (auto-hides in compact mode) */}
      {!compact && (
        <p
          className={`zinc-compact-hide text-[0.62rem] leading-[1.3] mt-0.5 max-w-[12rem] text-center ${
            isLight ? 'text-[#6B6A86]' : 'text-white/65'
          }`}
        >
          Transformando seu evento em momentos inesquecíveis!
        </p>
      )}
    </div>
  );
};
