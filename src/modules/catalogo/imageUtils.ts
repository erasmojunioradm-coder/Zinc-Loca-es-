/**
 * Utilitários de imagem do catálogo (lado cliente):
 * redução automática de resolução, marca d'água opcional com a marca ZiNC
 * e leitura de arquivos / colagem de imagem.
 */

export async function processImageFileToDataUrl(
  file: Blob,
  options?: { maxWidth?: number; quality?: number; watermark?: boolean }
): Promise<string> {
  const maxWidth = options?.maxWidth ?? 960;
  const quality = options?.quality ?? 0.82;
  const watermark = options?.watermark ?? false;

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
        ctx.fillStyle = 'rgba(11, 8, 32, 0.55)';
        const padX = Math.max(12, Math.round(w * 0.025));
        const fontSize = Math.max(13, Math.round(w * 0.032));
        ctx.font = `700 ${fontSize}px "Plus Jakarta Sans", sans-serif`;
        const text = 'ZiNC · Decor & Festas';
        const metrics = ctx.measureText(text);
        const boxW = metrics.width + padX * 1.4;
        const boxH = fontSize + 14;
        ctx.beginPath();
        ctx.roundRect(w - boxW - 14, h - boxH - 14, boxW, boxH, 10);
        ctx.fill();

        ctx.fillStyle = '#E8C670';
        ctx.textBaseline = 'middle';
        ctx.fillText(text, w - boxW - 14 + padX * 0.7, h - boxH / 2 - 14);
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
  watermark = false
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
    ctx.fillStyle = 'rgba(11, 8, 32, 0.55)';
    ctx.fillRect(w - 190, h - 38, 178, 26);
    ctx.fillStyle = '#E8C670';
    ctx.font = '700 13px sans-serif';
    ctx.fillText('ZiNC · Decor & Festas', w - 180, h - 20);
  }
  return canvas.toDataURL('image/jpeg', 0.84);
}
