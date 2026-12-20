import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const BUILD_DIR = path.resolve(process.cwd(), 'build');
const ICONS_DIR = path.join(BUILD_DIR, 'icons');

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePngRgba(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0; // no filter
    rgba.copy(raw, rowStart + 1, y * stride, (y + 1) * stride);
  }

  const compressed = zlib.deflateSync(raw, { level: 6 });
  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function renderBrandIcon(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const radius = size * 0.22;
  const borderWidth = Math.max(2, size * 0.032);
  const cx = (size - 1) / 2;
  const cy = (size - 1) / 2;

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const idx = (y * size + x) * 4;
      // Distância para retângulo arredondado
      const qx = Math.max(0, Math.abs(x - cx) - (size / 2 - radius));
      const qy = Math.max(0, Math.abs(y - cy) - (size / 2 - radius));
      const cornerDist = Math.hypot(qx, qy);
      const inside = cornerDist <= radius;
      if (!inside) {
        rgba[idx + 3] = 0;
        continue;
      }

      const t = (x + y) / (size * 2);
      const isBorder = cornerDist >= radius - borderWidth && (Math.abs(x - cx) > size / 2 - radius || Math.abs(y - cy) > size / 2 - radius)
        ? true
        : Math.abs(x - cx) >= size / 2 - borderWidth || Math.abs(y - cy) >= size / 2 - borderWidth;

      // Símbolo geométrico dourado central (losango estilizado ZiNC)
      const nx = (x - cx) / (size * 0.28);
      const ny = (y - cy) / (size * 0.28);
      const diamondDist = Math.abs(nx) + Math.abs(ny);
      const isGoldCrest = diamondDist <= 1.0 && diamondDist >= 0.72;
      const isInnerDot = diamondDist <= 0.34;

      if (isBorder || isGoldCrest || isInnerDot) {
        rgba[idx] = 229; // #E5B65B
        rgba[idx + 1] = 182;
        rgba[idx + 2] = 91;
        rgba[idx + 3] = 255;
      } else {
        // Gradiente #0B0820 -> #5B2FD8 sutil
        rgba[idx] = Math.round(11 + t * 80);
        rgba[idx + 1] = Math.round(8 + t * 39);
        rgba[idx + 2] = Math.round(32 + t * 184);
        rgba[idx + 3] = 255;
      }
    }
  }

  return encodePngRgba(size, size, rgba);
}

function isValidPng(filePath) {
  try {
    const stat = fs.statSync(filePath);
    if (stat.size < 24) return false;
    const fd = fs.openSync(filePath, 'r');
    const header = Buffer.alloc(8);
    fs.readSync(fd, header, 0, 8, 0);
    fs.closeSync(fd);
    return header.toString('hex') === '89504e470d0a1a0a';
  } catch {
    return false;
  }
}

fs.mkdirSync(ICONS_DIR, { recursive: true });

const targets = [
  { file: path.join(ICONS_DIR, '128x128.png'), size: 128 },
  { file: path.join(ICONS_DIR, '256x256.png'), size: 256 },
  { file: path.join(ICONS_DIR, '512x512.png'), size: 512 },
  { file: path.join(ICONS_DIR, '1024x1024.png'), size: 1024 },
];

let created = 0;
for (const target of targets) {
  if (!isValidPng(target.file)) {
    fs.writeFileSync(target.file, renderBrandIcon(target.size));
    created += 1;
    console.log(`Generated missing icon: ${path.relative(process.cwd(), target.file)}`);
  }
}

const mainIcon = path.join(BUILD_DIR, 'icon.png');
if (!isValidPng(mainIcon)) {
  fs.copyFileSync(path.join(ICONS_DIR, '512x512.png'), mainIcon);
  created += 1;
  console.log('Generated missing icon: build/icon.png');
}

if (created === 0) {
  console.log('All build icons already present and valid.');
}
