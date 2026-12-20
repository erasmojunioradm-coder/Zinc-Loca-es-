import fs from 'node:fs';
import path from 'node:path';

const BUILD_DIR = path.resolve(process.cwd(), 'build');
const ICONS_DIR = path.join(BUILD_DIR, 'icons');
const SOURCE_ICON = path.resolve(process.cwd(), 'public/assets/aistudio/ZiNC_icone_00360f4d.png');

fs.mkdirSync(ICONS_DIR, { recursive: true });

const mainIcon = path.join(BUILD_DIR, 'icon.png');
if (fs.existsSync(SOURCE_ICON)) {
  fs.copyFileSync(SOURCE_ICON, mainIcon);
  const targets = [
    path.join(ICONS_DIR, '128x128.png'),
    path.join(ICONS_DIR, '256x256.png'),
    path.join(ICONS_DIR, '512x512.png'),
    path.join(ICONS_DIR, '1024x1024.png'),
  ];
  for (const t of targets) {
    fs.copyFileSync(SOURCE_ICON, t);
  }
  console.log('Custom ZiNC icon successfully applied to build/icon.png and build/icons/.');
} else {
  console.warn('Source custom icon not found at public/assets/aistudio/ZiNC_icone_00360f4d.png');
}
