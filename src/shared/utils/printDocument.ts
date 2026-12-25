/**
 * Utilitários seguros para impressão de páginas A4, paisagem, bobina térmica 80mm
 * e documentos HTML gerados pelos módulos (sem `allow-scripts` e sem `window.open`).
 */

export type ZincPrintPageMode = 'a4-portrait' | 'a4-landscape' | 'thermal-80mm';

function sanitizeDocumentTitle(raw: string): string {
  return raw
    .replace(/[\\/:*?"<>|]+/g, '_')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 120);
}

/**
 * Injeta uma folha de estilo mínima de impressão em documentos HTML autocontidos
 * para preservar cores, margens A4 e evitar quebras ruins sem exigir JavaScript interno.
 */
function enhanceStandaloneHtmlForPrint(html: string, pageMode: ZincPrintPageMode): string {
  const pageRule =
    pageMode === 'a4-landscape'
      ? '@page { size: A4 landscape; margin: 10mm 12mm; }'
      : pageMode === 'thermal-80mm'
      ? '@page { size: 80mm auto; margin: 3mm; }'
      : '@page { size: A4 portrait; margin: 10mm 12mm; }';

  const printPatch = `
<meta http-equiv="Content-Security-Policy" content="script-src 'none';" />
<style data-zinc-print-patch="1">
  ${pageRule}
  @media print {
    html, body {
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
      background: #FFFFFF !important;
    }
    .actions, .no-print { display: none !important; }
    thead { display: table-header-group; }
    tr, section, article, .card, .stop, .kpi, .step { break-inside: avoid; page-break-inside: avoid; }
  }
</style>`;

  if (/<\/head>/i.test(html)) {
    return html.replace(/<\/head>/i, `${printPatch}\n</head>`);
  }
  return `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8" />${printPatch}</head><body>${html}</body></html>`;
}

/**
 * Imprime a tela/modal atual ajustando temporariamente o título do PDF
 * e o modo de página (`@page`) em `document.body[data-zinc-print-mode]`.
 */
export function printCurrentViewWithTitle(
  title: string,
  mode: ZincPrintPageMode = 'a4-portrait'
): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;

  const previousTitle = document.title;
  const previousMode = document.body.getAttribute('data-zinc-print-mode');
  const cleanTitle = sanitizeDocumentTitle(title);

  if (cleanTitle) {
    document.title = cleanTitle;
  }
  document.body.setAttribute('data-zinc-print-mode', mode);

  let restored = false;
  let fallbackTimer: number | undefined;
  let focusTimer: number | undefined;

  const restore = () => {
    if (restored) return;
    restored = true;
    if (fallbackTimer !== undefined) {
      window.clearTimeout(fallbackTimer);
    }
    if (focusTimer !== undefined) {
      window.clearTimeout(focusTimer);
    }
    document.title = previousTitle;
    if (previousMode === null) {
      document.body.removeAttribute('data-zinc-print-mode');
    } else {
      document.body.setAttribute('data-zinc-print-mode', previousMode);
    }
    window.removeEventListener('afterprint', restore);
    window.removeEventListener('focus', onWindowFocus);
  };

  const onWindowFocus = () => {
    if (focusTimer !== undefined) {
      window.clearTimeout(focusTimer);
    }
    focusTimer = window.setTimeout(restore, 250);
  };

  window.addEventListener('afterprint', restore);
  // Permite que o navegador aplique o atributo data-zinc-print-mode antes do diálogo
  window.setTimeout(() => {
    try {
      window.addEventListener('focus', onWindowFocus);
      window.print();
    } catch {
      restore();
      return;
    }
    fallbackTimer = window.setTimeout(restore, 60_000);
  }, 40);
}

/**
 * Imprime um documento HTML autocontido diretamente a partir da prévia,
 * usando um iframe temporário sem permissão de execução de scripts.
 */
export function printHtmlDocument(
  html: string,
  title = 'Documento ZiNC',
  pageMode: ZincPrintPageMode = 'a4-portrait'
): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;

  const enhancedHtml = enhanceStandaloneHtmlForPrint(html, pageMode);
  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  // Sem `allow-scripts`: impede execução de JS no documento; permite apenas diálogo de impressão.
  iframe.setAttribute('sandbox', 'allow-same-origin allow-modals');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.style.opacity = '0';
  iframe.style.pointerEvents = 'none';

  const previousTitle = document.title;
  const cleanTitle = sanitizeDocumentTitle(title);

  let cleaned = false;
  let cleanupTimer: number | undefined;
  let afterPrintTimer: number | undefined;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    if (cleanupTimer !== undefined) {
      window.clearTimeout(cleanupTimer);
    }
    if (afterPrintTimer !== undefined) {
      window.clearTimeout(afterPrintTimer);
    }
    if (cleanTitle) {
      document.title = previousTitle;
    }
    iframe.remove();
  };

  iframe.onload = () => {
    const win = iframe.contentWindow;
    if (!win) {
      cleanup();
      return;
    }
    try {
      if (cleanTitle) {
        document.title = cleanTitle;
        if (iframe.contentDocument) {
          iframe.contentDocument.title = cleanTitle;
        }
      }
      win.focus();
      win.addEventListener('afterprint', () => {
        afterPrintTimer = window.setTimeout(cleanup, 150);
      });
      win.print();
      cleanupTimer = window.setTimeout(cleanup, 60_000);
    } catch {
      cleanup();
    }
  };

  iframe.srcdoc = enhancedHtml;
  document.body.appendChild(iframe);
  return true;
}

/**
 * Baixa um documento HTML autocontido como arquivo `.html`.
 */
export function downloadHtmlDocument(html: string, filename: string): void {
  if (typeof document === 'undefined') return;
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.html') ? filename : `${filename}.html`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
