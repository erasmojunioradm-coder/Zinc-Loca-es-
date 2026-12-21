import React from 'react';

type ThumbKey = 'mesa' | 'cadeira' | 'toalha' | 'aparador' | 'kit';

export const ProductThumbSvg: React.FC<{ kind: ThumbKey }> = ({ kind }) => {
  return (
    <div className="w-8 h-8 rounded-lg bg-[#F5F3FC] border border-[#DCE3F2] flex items-center justify-center shrink-0">
      <svg viewBox="0 0 32 32" className="w-6 h-6" aria-hidden="true">
        {kind === 'mesa' && (
          <g fill="none" stroke="#163BB8" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <ellipse cx="16" cy="11" rx="11" ry="4.5" fill="#E8EEFC" />
            <path d="M16 15.5 V25" />
            <path d="M10 26 Q16 23 22 26" />
          </g>
        )}
        {kind === 'cadeira' && (
          <g fill="none" stroke="#B8872B" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <rect x="10" y="6" width="12" height="11" rx="2" fill="#FEF3C7" />
            <line x1="14" y1="6" x2="14" y2="17" />
            <line x1="18" y1="6" x2="18" y2="17" />
            <path d="M9 17 H23 L22 20 H10 Z" fill="#FDE68A" />
            <line x1="11" y1="20" x2="10" y2="27" />
            <line x1="21" y1="20" x2="22" y2="27" />
          </g>
        )}
        {kind === 'toalha' && (
          <g fill="none" stroke="#2563EB" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M7 9 Q16 6 25 9 L27 23 Q21 26 16 22 Q11 26 5 23 Z" fill="#DBEAFE" />
            <path d="M12 10 L11 23 M20 10 L21 23" strokeOpacity="0.5" />
          </g>
        )}
        {kind === 'aparador' && (
          <g fill="none" stroke="#047857" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <rect x="5" y="10" width="22" height="4" rx="1" fill="#D1FAE5" />
            <line x1="8" y1="14" x2="8" y2="26" />
            <line x1="24" y1="14" x2="24" y2="26" />
            <line x1="8" y1="21" x2="24" y2="21" />
          </g>
        )}
        {kind === 'kit' && (
          <g fill="none" stroke="#B0185A" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <rect x="7" y="13" width="18" height="12" rx="2" fill="#FCE7F3" />
            <line x1="16" y1="13" x2="16" y2="25" />
            <rect x="5.5" y="9.5" width="21" height="3.5" rx="1" fill="#FBCFE8" />
            <path d="M16 9.5 C12 5 9 8 13 9.5 M16 9.5 C20 5 23 8 19 9.5" />
          </g>
        )}
      </svg>
    </div>
  );
};
