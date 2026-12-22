import React, { useMemo } from 'react';
import QRCode from 'qrcode';

export const PixQrCodeSvg: React.FC<{
  value: string;
  size?: number;
  className?: string;
}> = ({ value, size = 104, className = '' }) => {
  const qr = useMemo(() => {
    if (!value) return null;
    try {
      const code = QRCode.create(value, { errorCorrectionLevel: 'M' });
      const count = code.modules.size;
      const paths: string[] = [];
      for (let r = 0; r < count; r += 1) {
        for (let c = 0; c < count; c += 1) {
          if (code.modules.get(r, c)) {
            paths.push(`M${c},${r}h1v1h-1z`);
          }
        }
      }
      return {
        viewBoxSize: count + 4,
        offset: 2,
        d: paths.join(''),
      };
    } catch {
      return null;
    }
  }, [value]);

  if (!qr) return null;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox={`0 0 ${qr.viewBoxSize} ${qr.viewBoxSize}`}
      shapeRendering="crispEdges"
      role="img"
      aria-label="QR Code Pix"
      className={className}
    >
      <rect width={qr.viewBoxSize} height={qr.viewBoxSize} fill="#FFFFFF" />
      <g transform={`translate(${qr.offset}, ${qr.offset})`}>
        <path d={qr.d} fill="#0E1A3B" />
      </g>
    </svg>
  );
};
