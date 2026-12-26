import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = path.resolve(import.meta.dirname, '..');
const SRC_DIR = path.join(ROOT, 'src');
const INDEX_CSS_PATH = path.join(SRC_DIR, 'index.css');

function walkSourceFiles(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === '.git') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walkSourceFiles(full, out);
    else if (/\.(ts|tsx)$/.test(entry.name)) out.push(full);
  }
  return out;
}

/**
 * Extrai tokens `ld-*` usados dentro de atributos `className=...` ou strings de classe CSS.
 */
function extractUsedLdClasses(source: string): string[] {
  const matches = new Set<string>();
  const classNameAttrRe = /className\s*=\s*(?:"([^"]*)"|'([^']*)'|\{([\s\S]*?)\})/g;
  for (const attr of source.matchAll(classNameAttrRe)) {
    const raw = attr[1] ?? attr[2] ?? attr[3] ?? '';
    for (const token of raw.matchAll(/\b(ld-[a-z0-9-]+)\b/g)) {
      matches.add(token[1]);
    }
  }
  return [...matches];
}

describe('Consistência de classes CSS, atributos de impressão e ausência de resíduos zinc-*', () => {
  const css = fs.readFileSync(INDEX_CSS_PATH, 'utf8');
  const sourceFiles = walkSourceFiles(SRC_DIR);

  it('toda classe `ld-*` usada em `className` no código existe em src/index.css', () => {
    const definedClasses = new Set([...css.matchAll(/\.(ld-[a-z0-9-]+)/g)].map((m) => m[1]));
    expect(definedClasses.size).toBeGreaterThanOrEqual(30);

    const missing: string[] = [];
    for (const file of sourceFiles) {
      const content = fs.readFileSync(file, 'utf8');
      for (const cls of extractUsedLdClasses(content)) {
        if (!definedClasses.has(cls)) {
          missing.push(`${path.relative(ROOT, file)} -> .${cls}`);
        }
      }
    }

    expect(missing).toEqual([]);
  });

  it('regras de impressão e atributos `data-ld-print-*` estão sincronizados entre src/index.css e o código', () => {
    const definedClasses = new Set([...css.matchAll(/\.(ld-[a-z0-9-]+)/g)].map((m) => m[1]));
    const requiredPrintClasses = [
      'ld-no-print',
      'ld-print-only',
      'ld-print-only-grid',
      'ld-print-overlay',
      'ld-print-shell',
      'ld-print-grid',
      'ld-print-document',
      'ld-print-page',
      'ld-print-expand',
      'ld-print-col-full',
      'ld-print-keep',
      'ld-print-thermal',
      'ld-print-labels-grid',
    ];

    for (const cls of requiredPrintClasses) {
      expect(definedClasses.has(cls), `faltando .${cls} em src/index.css`).toBe(true);
    }

    // Todas as classes de impressão usadas em src/ estão definidas em @media print
    const printBlockStart = css.indexOf('@media print');
    expect(printBlockStart).toBeGreaterThan(-1);
    const printBlock = css.slice(printBlockStart);
    for (const cls of requiredPrintClasses) {
      expect(printBlock, `.${cls} ausente no bloco @media print`).toContain(`.${cls}`);
    }

    // Nomes de @page referenciados por data-ld-print-mode existem
    expect(css).toContain('@page ld-a4-landscape');
    expect(css).toContain('@page ld-thermal-80');
    expect(css).toContain("body[data-ld-print-mode='a4-landscape']");
    expect(css).toContain("body[data-ld-print-mode='thermal-80mm']");

    const printUtil = fs.readFileSync(
      path.join(SRC_DIR, 'shared/utils/printDocument.ts'),
      'utf8'
    );
    expect(printUtil).toContain("data-ld-print-mode");
    expect(printUtil).toContain("data-ld-print-patch");
  });

  it('keyframes, variáveis @theme e referências de barra de janela usam prefixo novo', () => {
    const definedKeyframes = new Set(
      [...css.matchAll(/@keyframes\s+(ld[A-Za-z0-9_]+)/g)].map((m) => m[1])
    );
    expect(definedKeyframes.has('ldFadeUp')).toBe(true);
    expect(definedKeyframes.has('ldSparkleTwinkle')).toBe(true);

    const definedVars = new Set([...css.matchAll(/(--color-ui-[a-z0-9-]+)/g)].map((m) => m[1]));
    expect(definedVars.size).toBeGreaterThanOrEqual(10);

    // Qualquer var(--color-ui-*) referenciada em src/ existe no @theme de src/index.css
    const missingVars: string[] = [];
    for (const file of sourceFiles) {
      const content = fs.readFileSync(file, 'utf8');
      for (const m of content.matchAll(/(--color-ui-[a-z0-9-]+)/g)) {
        if (!definedVars.has(m[1])) {
          missingVars.push(`${path.relative(ROOT, file)} -> ${m[1]}`);
        }
      }
    }
    expect(missingVars).toEqual([]);
  });

  it('garante ausência de classes CSS `zinc-*`, variáveis `--color-zinc-*`, `data-zinc-print-*`, `window.zincDesktop` e componentes `Zinc*` em src/ e electron/', () => {
    const forbidden =
      /--color-zinc-|data-zinc-print-|\bzinc-(?:a4-landscape|animate-in|app-column|app-main|app-shell|banner-bg|bokeh-dot|card|compact-|gold-btn|gold-title|login-|modal-title|no-print|print-|rec-|setup-|sidebar-|sparkle-|tabular|thermal-80|titlebar-)|\b(?:zincDesktop|ZincDesktopBridge|ZincButton|ZincCard|ZincInput|ZincSelect|ZincModal|ZincStatusTag|ZincTabs|ZincPagination|ZincToastContainer|ZincLogo|ZincPrimitives|ZINC_VERSION|ZINC_PRODUCT_NAME|zinc_session|x-zinc-csrf-token)\b|\bzinc:(?:app|backup|contract|db|error|secrets|update|whatsapp|window):/;

    const offenders: string[] = [];
    const scanFiles = [
      ...sourceFiles,
      INDEX_CSS_PATH,
      ...walkSourceFiles(path.join(ROOT, 'electron')),
      path.join(ROOT, 'server.ts'),
      path.join(ROOT, 'index.html'),
    ].filter((f) => fs.existsSync(f));

    for (const file of scanFiles) {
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
