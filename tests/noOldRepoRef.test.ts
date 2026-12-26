import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(import.meta.dirname, '..');
const SKIP_DIRS = new Set(['node_modules', 'dist', 'dist-electron', '.git', '.aistudio', 'aistudio']);
const TEXT_EXT = /\.(ts|tsx|js|jsx|mjs|cjs|json|yml|yaml|md|html|css)$/i;

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full, out);
    } else if (TEXT_EXT.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

describe('Remoção de referências ao repositório GitHub antigo', () => {
  it('garante ausência de referências aos repositórios antigos no código, configuração, testes e docs', () => {
    const oldOwnerA = ['erasmojunior', 'adm-coder'].join('');
    const oldRepoA = ['Zinc', '-Loca', '-es-'].join('');
    const oldSlugB = ['erasmojunior', '/', 'zinc-decor-festas'].join('');
    const forbidden = new RegExp(`${oldOwnerA}|${oldRepoA}|${oldSlugB}`, 'i');

    const targets = [
      ...walk(path.join(ROOT, 'src')),
      ...walk(path.join(ROOT, 'electron')),
      ...walk(path.join(ROOT, 'tests')),
      ...walk(path.join(ROOT, 'docs')),
      ...walk(path.join(ROOT, '.github')),
      path.join(ROOT, 'package.json'),
      path.join(ROOT, 'electron-builder.yml'),
      path.join(ROOT, 'server.ts'),
      path.join(ROOT, 'index.html'),
      path.join(ROOT, 'CHANGELOG.md'),
    ].filter((f) => fs.existsSync(f));

    const offenders: string[] = [];
    for (const file of targets) {
      const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
      lines.forEach((line, idx) => {
        if (forbidden.test(line)) {
          offenders.push(`${path.relative(ROOT, file)}:${idx + 1}: ${line.trim()}`);
        }
      });
    }

    expect(offenders).toEqual([]);
  });
});
