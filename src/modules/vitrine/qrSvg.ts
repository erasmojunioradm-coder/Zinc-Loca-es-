/**
 * Gerador leve e 100% offline de QR Code em SVG usando matriz determinística
 * com padrões de localização ISO/IEC 18004 e codificação UTF-8 para URLs curtas.
 */

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);

(() => {
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function buildRsGenerator(ecCount: number): number[] {
  let poly = [1];
  for (let i = 0; i < ecCount; i += 1) {
    const next = new Array<number>(poly.length + 1).fill(0);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j += 1) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function computeEcBytes(data: number[], ecCount: number): number[] {
  const gen = buildRsGenerator(ecCount);
  const res = [...data, ...new Array<number>(ecCount).fill(0)];
  for (let i = 0; i < data.length; i += 1) {
    const coef = res[i];
    if (coef !== 0) {
      for (let j = 0; j < gen.length; j += 1) {
        res[i + j] ^= gfMul(gen[j], coef);
      }
    }
  }
  return res.slice(data.length);
}

interface VersionSpec {
  version: number;
  size: number;
  dataCodewords: number;
  ecCodewords: number;
  alignPos: number[];
}

// Specs para EC Level L (suficiente para URLs curtas de até ~78 bytes em QR Version 4)
const QR_SPECS: VersionSpec[] = [
  { version: 2, size: 25, dataCodewords: 34, ecCodewords: 10, alignPos: [6, 18] },
  { version: 3, size: 29, dataCodewords: 55, ecCodewords: 15, alignPos: [6, 22] },
  { version: 4, size: 33, dataCodewords: 80, ecCodewords: 20, alignPos: [6, 26] },
];

export function generateQrMatrix(text: string): boolean[][] {
  const bytes = Array.from(new TextEncoder().encode(text || 'https://zinc.pages.dev'));
  const spec =
    QR_SPECS.find((s) => s.dataCodewords >= bytes.length + 3) ??
    QR_SPECS[QR_SPECS.length - 1];
  const maxBytes = spec.dataCodewords - 2;
  const payload = bytes.slice(0, maxBytes);

  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i -= 1) bits.push((val >> i) & 1);
  };

  pushBits(0b0100, 4); // Byte mode
  pushBits(payload.length, 8);
  for (const b of payload) pushBits(b, 8);
  pushBits(0, Math.min(4, spec.dataCodewords * 8 - bits.length));
  while (bits.length % 8 !== 0) bits.push(0);

  const codewords: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0;
    for (let b = 0; b < 8; b += 1) byte = (byte << 1) | bits[i + b];
    codewords.push(byte);
  }
  const pads = [0xec, 0x11];
  let pIdx = 0;
  while (codewords.length < spec.dataCodewords) {
    codewords.push(pads[pIdx % 2]);
    pIdx += 1;
  }

  const ec = computeEcBytes(codewords, spec.ecCodewords);
  const allCodewords = [...codewords, ...ec];
  const streamBits: number[] = [];
  for (const cw of allCodewords) {
    for (let i = 7; i >= 0; i -= 1) streamBits.push((cw >> i) & 1);
  }

  const n = spec.size;
  const mat: Array<Array<boolean | null>> = Array.from({ length: n }, () =>
    new Array<boolean | null>(n).fill(null)
  );
  const reserved: boolean[][] = Array.from({ length: n }, () =>
    new Array<boolean>(n).fill(false)
  );

  const setFixed = (r: number, c: number, val: boolean) => {
    if (r < 0 || c < 0 || r >= n || c >= n) return;
    mat[r][c] = val;
    reserved[r][c] = true;
  };

  const placeFinder = (top: number, left: number) => {
    for (let dr = -1; dr <= 7; dr += 1) {
      for (let dc = -1; dc <= 7; dc += 1) {
        const r = top + dr;
        const c = left + dc;
        if (r < 0 || c < 0 || r >= n || c >= n) continue;
        const isBorder = dr === -1 || dr === 7 || dc === -1 || dc === 7;
        const isOuter = dr === 0 || dr === 6 || dc === 0 || dc === 6;
        const isInner = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        setFixed(r, c, !isBorder && (isOuter || isInner));
      }
    }
  };

  placeFinder(0, 0);
  placeFinder(0, n - 7);
  placeFinder(n - 7, 0);

  // Alignment pattern
  const ap = spec.alignPos[spec.alignPos.length - 1];
  for (let dr = -2; dr <= 2; dr += 1) {
    for (let dc = -2; dc <= 2; dc += 1) {
      const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
      setFixed(ap + dr, ap + dc, dark);
    }
  }

  // Timing patterns
  for (let i = 8; i < n - 8; i += 1) {
    setFixed(6, i, i % 2 === 0);
    setFixed(i, 6, i % 2 === 0);
  }

  // Dark module
  setFixed(n - 8, 8, true);

  // Reserve format info cells (Mask 0 + EC Level L => 111011111000100)
  const formatBits = [1, 1, 1, 0, 1, 1, 1, 1, 1, 0, 0, 0, 1, 0, 0];
  const f1 = [
    [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
    [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
  ];
  const f2 = [
    [n - 1, 8], [n - 2, 8], [n - 3, 8], [n - 4, 8], [n - 5, 8], [n - 6, 8], [n - 7, 8],
    [8, n - 8], [8, n - 7], [8, n - 6], [8, n - 5], [8, n - 4], [8, n - 3], [8, n - 2], [8, n - 1],
  ];
  for (let i = 0; i < 15; i += 1) {
    setFixed(f1[i][0], f1[i][1], formatBits[i] === 1);
    setFixed(f2[i][0], f2[i][1], formatBits[i] === 1);
  }

  // Zigzag placement + Mask 0 ((r + c) % 2 === 0)
  let bitIdx = 0;
  let dirUp = true;
  for (let col = n - 1; col > 0; col -= 2) {
    if (col === 6) col -= 1;
    for (let step = 0; step < n; step += 1) {
      const r = dirUp ? n - 1 - step : step;
      for (let dc = 0; dc < 2; dc += 1) {
        const c = col - dc;
        if (reserved[r][c]) continue;
        const bit = bitIdx < streamBits.length ? streamBits[bitIdx] : 0;
        bitIdx += 1;
        const masked = (r + c) % 2 === 0 ? bit ^ 1 : bit;
        mat[r][c] = masked === 1;
      }
    }
    dirUp = !dirUp;
  }

  return mat.map((row) => row.map((cell) => Boolean(cell)));
}

export function buildQrSvgMarkup(
  text: string,
  sizePx = 180,
  fgColor = '#0E1A3B',
  bgColor = '#FFFFFF'
): string {
  const matrix = generateQrMatrix(text);
  const quiet = 2;
  const total = matrix.length + quiet * 2;
  const rects: string[] = [];
  for (let r = 0; r < matrix.length; r += 1) {
    for (let c = 0; c < matrix.length; c += 1) {
      if (matrix[r][c]) {
        rects.push(`<rect x="${c + quiet}" y="${r + quiet}" width="1" height="1"/>`);
      }
    }
  }
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${sizePx}" height="${sizePx}" shape-rendering="crispEdges" role="img" aria-label="QR Code do catálogo">` +
    `<rect width="${total}" height="${total}" fill="${bgColor}"/>` +
    `<g fill="${fgColor}">${rects.join('')}</g>` +
    `</svg>`
  );
}
