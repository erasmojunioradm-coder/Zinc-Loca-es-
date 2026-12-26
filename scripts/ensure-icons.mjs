import fs from 'node:fs';
import path from 'node:path';

const ROOT_DIR = process.cwd();
const BUILD_DIR = path.resolve(ROOT_DIR, 'build');
const ICONS_DIR = path.join(BUILD_DIR, 'icons');
const BRANDING_DIR = path.resolve(ROOT_DIR, 'branding');
const SOURCE_ICON = path.join(BRANDING_DIR, 'icon.png');
const SOURCE_FAVICON = path.join(BRANDING_DIR, 'favicon.png');
const PUBLIC_FAVICON = path.resolve(ROOT_DIR, 'public/favicon.png');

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
  for (const target of targets) {
    fs.copyFileSync(SOURCE_ICON, target);
  }
  console.log('LocaDecora icon (branding/icon.png) applied to build/icon.png and build/icons/.');
} else {
  console.warn('Source icon not found at branding/icon.png');
}

if (fs.existsSync(SOURCE_FAVICON)) {
  fs.mkdirSync(path.dirname(PUBLIC_FAVICON), { recursive: true });
  fs.copyFileSync(SOURCE_FAVICON, PUBLIC_FAVICON);
}
