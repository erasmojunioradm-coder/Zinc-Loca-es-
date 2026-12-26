import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { createSimulatedTestRelease } from '../src/modules/backup/githubUpdateService';

const ROOT = path.resolve(import.meta.dirname, '..');

function isValidPng(filePath: string): boolean {
  const bytes = fs.readFileSync(filePath);
  return (
    bytes.length > 24 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  );
}

describe('Empacotamento, instalador, ícone e pasta de dados (LocaDecora Er. Jr)', () => {
  it('alinha package.json, package-lock.json e electron-builder.yml para LocaDecora Er. Jr', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
    const lock = JSON.parse(fs.readFileSync(path.join(ROOT, 'package-lock.json'), 'utf8'));
    const yml = fs.readFileSync(path.join(ROOT, 'electron-builder.yml'), 'utf8');

    expect(pkg.name).toBe('locadecora');
    expect(pkg.productName).toBe('LocaDecora Er. Jr');
    expect(pkg.desktopName).toBe('locadecora.desktop');
    expect(lock.name).toBe('locadecora');
    expect(lock.packages?.['']?.name).toBe('locadecora');

    expect(pkg.build.appId).toBe('br.com.locadecora.app');
    expect(pkg.build.productName).toBe('LocaDecora Er. Jr');
    expect(pkg.build.executableName).toBe('locadecora');
    expect(pkg.build.win.artifactName).toBe('LocaDecora-Setup-${version}.${ext}');
    expect(pkg.build.nsis.shortcutName).toBe('LocaDecora Er. Jr');
    expect(pkg.build.linux.executableName).toBe('locadecora');
    expect(pkg.build.linux.desktop.entry.Name).toBe('LocaDecora Er. Jr');
    expect(pkg.build.copyright).toContain('LocaDecora Er. Jr');

    expect(yml).toContain('appId: br.com.locadecora.app');
    expect(yml).toContain('productName: LocaDecora Er. Jr');
    expect(yml).toContain('executableName: locadecora');
    expect(yml).toContain('artifactName: "LocaDecora-Setup-${version}.${ext}"');
    expect(yml).toContain('shortcutName: LocaDecora Er. Jr');
    expect(yml).toContain('Name: LocaDecora Er. Jr');
    expect(yml).not.toMatch(/ZiNC-Setup|zinc-decor-festas|br\.com\.zinc/i);
  });

  it('usa o padrão LocaDecora-Setup-*.exe no atualizador e na release simulada, sem ZiNC-Setup', () => {
    const mainTs = fs.readFileSync(path.join(ROOT, 'electron/main.ts'), 'utf8');
    const installerTs = fs.readFileSync(path.join(ROOT, 'electron/installerDownload.ts'), 'utf8');
    const workflow = fs.readFileSync(path.join(ROOT, '.github/workflows/build.yml'), 'utf8');

    expect(mainTs).toContain("const USER_DATA_FOLDER_NAME = 'LocaDecora';");
    expect(mainTs).toContain("app.setName(USER_DATA_FOLDER_NAME);");
    expect(mainTs).toContain("app.setPath('userData', path.join(app.getPath('appData'), USER_DATA_FOLDER_NAME));");
    expect(mainTs).toContain('/^LocaDecora-Setup-.*\\.exe$/i');
    expect(mainTs).not.toMatch(/ZiNC-Setup|ZiNC-Desktop/i);
    expect(installerTs).toContain('LocaDecora-Desktop/');
    expect(installerTs).not.toMatch(/ZiNC-Desktop/i);

    const simulated = createSimulatedTestRelease('1.2.3');
    const winAsset = simulated.assets.find((a) => a.platform === 'windows');
    const linuxAsset = simulated.assets.find((a) => a.platform === 'linux');
    expect(winAsset?.name).toBe('LocaDecora-Setup-1.2.3.exe');
    expect(linuxAsset?.name).toBe('locadecora_1.2.3_amd64.deb');

    expect(workflow).toContain('--title "LocaDecora v$VERSAO"');
    expect(workflow).not.toContain('ZiNC v$VERSAO');
  });

  it('gera ícone válido em branding/icon.png, build/icon.png e public/favicon.png sem depender de public/assets/aistudio', () => {
    const ensureIcons = fs.readFileSync(path.join(ROOT, 'scripts/ensure-icons.mjs'), 'utf8');
    expect(ensureIcons).toContain("path.join(BRANDING_DIR, 'icon.png')");
    expect(ensureIcons).not.toContain('public/assets/aistudio');
    expect(ensureIcons).not.toContain('incozinc');

    for (const rel of [
      'branding/icon.png',
      'branding/favicon.png',
      'build/icon.png',
      'build/icons/128x128.png',
      'build/icons/256x256.png',
      'build/icons/512x512.png',
      'build/icons/1024x1024.png',
      'public/favicon.png',
    ]) {
      const full = path.join(ROOT, rel);
      expect(fs.existsSync(full), `arquivo ausente: ${rel}`).toBe(true);
      expect(isValidPng(full), `PNG inválido: ${rel}`).toBe(true);
    }

    const brandBuf = fs.readFileSync(path.join(ROOT, 'branding/icon.png'));
    expect(brandBuf.readUInt32BE(16)).toBe(1024);
    expect(brandBuf.readUInt32BE(20)).toBe(1024);
  });
});
