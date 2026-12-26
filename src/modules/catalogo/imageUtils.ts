/**
 * Utilitários de imagem do catálogo (lado cliente):
 * redução automática de resolução, marca d'água opcional com o nome da empresa
 * e leitura de arquivos / colagem de imagem.
 */
import { resolveCompanyDisplayName } from '../../config/brand.config';

export async function processImageFileToDataUrl(
  file: Blob,
  options?: { maxWidth?: number; quality?: number; watermark?: boolean; watermarkText?: string }
): Promise<string> {
  const maxWidth = options?.maxWidth ?? 960;
  const quality = options?.quality ?? 0.82;
  const watermark = options?.watermark ?? false;
  const watermarkLabel = resolveCompanyDisplayName(options?.watermarkText);

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Não foi possível ler a imagem.'));
    reader.readAsDataURL(file);
  });

  return new Promise<string>((resolve) => {
    const img = new Image();
    img.onload = () => {
      const ratio = img.width > maxWidth ? maxWidth / img.width : 1;
      const w = Math.max(1, Math.round(img.width * ratio));
      const h = Math.max(1, Math.round(img.height * ratio));

      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve(rawDataUrl);
        return;
      }

      ctx.drawImage(img, 0, 0, w, h);

      if (watermark) {
        ctx.save();
        ctx.fillStyle = 'rgba(7, 19, 66, 0.55)';
        const padX = Math.max(12, Math.round(w * 0.025));
        const fontSize = Math.max(13, Math.round(w * 0.032));
        ctx.font = `700 ${fontSize}px "Plus Jakarta Sans", sans-serif`;
        const text = watermarkLabel;
        const metrics = ctx.measureText(text);
        const boxW = Math.min(w - 28, metrics.width + padX * 1.4);
        const boxH = fontSize + 14;
        ctx.beginPath();
        ctx.roundRect(w - boxW - 14, h - boxH - 14, boxW, boxH, 10);
        ctx.fill();

        ctx.fillStyle = '#E8C670';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, w - boxW - 14 + padX * 0.7, h - boxH / 2 - 14, Math.max(40, boxW - padX * 1.4));
        ctx.restore();
      }

      resolve(canvas.toDataURL('image/jpeg', quality));
    };
    img.onerror = () => resolve(rawDataUrl);
    img.src = rawDataUrl;
  });
}

export function extractDataUrlFromCanvas(
  video: HTMLVideoElement,
  watermark = false,
  watermarkText?: string
): string | null {
  if (!video.videoWidth || !video.videoHeight) return null;
  const maxWidth = 960;
  const ratio = video.videoWidth > maxWidth ? maxWidth / video.videoWidth : 1;
  const w = Math.max(1, Math.round(video.videoWidth * ratio));
  const h = Math.max(1, Math.round(video.videoHeight * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.drawImage(video, 0, 0, w, h);
  if (watermark) {
    ctx.save();
    const text = resolveCompanyDisplayName(watermarkText);
    const padX = Math.max(10, Math.round(w * 0.02));
    const fontSize = Math.max(13, Math.round(w * 0.028));
    ctx.font = `700 ${fontSize}px sans-serif`;
    const metrics = ctx.measureText(text);
    const boxW = Math.min(w - 28, metrics.width + padX * 1.4);
    const boxH = fontSize + 13;
    ctx.fillStyle = 'rgba(7, 19, 66, 0.55)';
    ctx.fillRect(w - boxW - 14, h - boxH - 14, boxW, boxH);
    ctx.fillStyle = '#E8C670';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, w - boxW - 14 + padX * 0.7, h - boxH / 2 - 14, Math.max(40, boxW - padX * 1.4));
    ctx.restore();
  }
  return canvas.toDataURL('image/jpeg', 0.84);
}
