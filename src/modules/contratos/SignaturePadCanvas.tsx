import React, { useEffect, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';

interface SignaturePadCanvasProps {
  label: string;
  onChange: (dataUrl: string) => void;
  existingDataUrl?: string;
  height?: number;
}

export const SignaturePadCanvas: React.FC<SignaturePadCanvasProps> = ({
  label,
  onChange,
  existingDataUrl,
  height = 112,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [drawing, setDrawing] = useState(false);
  const [hasStroke, setHasStroke] = useState(Boolean(existingDataUrl));

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#0E1A3B';

    if (existingDataUrl) {
      const img = new Image();
      img.onload = () => {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      };
      img.src = existingDataUrl;
    }
  }, [existingDataUrl]);

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const pt = getPoint(e);
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    setDrawing(true);
    setHasStroke(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawing) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const pt = getPoint(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  };

  const handlePointerUp = () => {
    if (!drawing) return;
    setDrawing(false);
    const canvas = canvasRef.current;
    if (canvas) onChange(canvas.toDataURL('image/png'));
  };

  const handleClear = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasStroke(false);
    onChange('');
  };

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-center justify-between">
        <span className="text-[0.73rem] font-semibold text-[#0E1A3B]">{label}</span>
        <button
          type="button"
          onClick={handleClear}
          className="inline-flex items-center gap-1 text-[0.68rem] font-semibold text-[#526082] hover:text-[#B91C1C] cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" />
          Limpar
        </button>
      </div>
      <div className="relative rounded-xl border border-dashed border-[#C7C2E4] bg-[#F5F8FE] overflow-hidden">
        {!hasStroke && (
          <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-[0.72rem] text-[#7C88A8]">
            Assine aqui com o mouse ou dedo
          </span>
        )}
        <canvas
          ref={canvasRef}
          width={420}
          height={height}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="w-full touch-none cursor-crosshair block"
          style={{ height: `${height}px` }}
        />
        <div className="pointer-events-none mx-4 mb-2 border-t border-[#CED8EC]" />
      </div>
    </div>
  );
};
