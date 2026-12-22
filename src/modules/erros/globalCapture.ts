import { useErrorStore } from './errorStore';
import { trackConsoleEntry, trackUserAction } from './tracker';

let installed = false;

export function shouldIgnoreGlobalError(err: unknown, filename?: string): boolean {
  const message =
    err instanceof Error ? err.message : typeof err === 'string' ? err : String(err ?? '');
  const stack = err instanceof Error ? err.stack ?? '' : '';
  const combinedSource = `${filename ?? ''} ${stack}`;
  const isViteClient = combinedSource.includes('/@vite/client');
  const isViteWsNoise =
    /WebSocket closed without opened/i.test(message) ||
    /\[vite\]\s*failed to connect to websocket/i.test(message);

  return isViteWsNoise && (isViteClient || !stack || /WebSocket/i.test(stack));
}

/**
 * Instala captura global de erros, promessas rejeitadas, console.error/warn
 * e histórico das últimas 30 ações do usuário (cliques, navegação e envios).
 */
export function installGlobalErrorCapture(): void {
  if (installed || typeof window === 'undefined') return;
  installed = true;

  // 1. Erros não tratados na janela
  window.addEventListener('error', (event) => {
    const err = event.error ?? new Error(event.message || 'Erro de script não tratado');
    if (shouldIgnoreGlobalError(err, event.filename)) {
      event.preventDefault();
      return;
    }
    useErrorStore.getState().captureError({
      error: err,
      moduleName: 'Sistema',
      source: 'global',
      contextData: {
        arquivo: event.filename,
        linha: event.lineno,
        coluna: event.colno,
      },
    });
  });

  // 2. Promises rejeitadas sem catch
  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason ?? new Error('Promessa rejeitada sem tratamento');
    if (shouldIgnoreGlobalError(reason)) {
      event.preventDefault();
      return;
    }
    useErrorStore.getState().captureError({
      error: reason,
      moduleName: 'Assíncrono',
      source: 'global',
    });
  });

  // 3. Interceptação segura de console.warn e console.error
  const origWarn = console.warn.bind(console);
  const origError = console.error.bind(console);

  console.warn = (...args: unknown[]) => {
    const text = args.map((a) => (a instanceof Error ? a.message : String(a))).join(' ');
    trackConsoleEntry('warn', text);
    origWarn(...args);
  };

  console.error = (...args: unknown[]) => {
    const text = args.map((a) => (a instanceof Error ? a.message : String(a))).join(' ');
    if (!/\[vite\]\s*failed to connect to websocket/i.test(text)) {
      trackConsoleEntry('error', text);
    }
    origError(...args);
  };

  // 4. Rastreamento leve de cliques em botões e envios de formulário
  window.addEventListener(
    'click',
    (event) => {
      const target = event.target as HTMLElement | null;
      const btn = target?.closest('button, a');
      if (!btn) return;
      const label = (btn.getAttribute('aria-label') || btn.textContent || 'Botão').trim().slice(0, 70);
      if (label) {
        trackUserAction('click', `Clicou em "${label}"`);
      }
    },
    true
  );

  window.addEventListener(
    'submit',
    (event) => {
      const form = event.target as HTMLFormElement | null;
      const name = form?.getAttribute('name') || 'Formulário';
      trackUserAction('submit', `Enviou ${name}`);
    },
    true
  );

  // 5. Ouve erros enviados pelo processo principal do Electron (quando em modo Desktop)
  window.zincDesktop?.onMainProcessError?.((payload) => {
    useErrorStore.getState().captureError({
      error: new Error(payload.message),
      moduleName: payload.source || 'Electron',
      source: 'electron',
      severity: 'critica',
      contextData: { stackPrincipal: payload.stack ?? '' },
    });
  });

  void useErrorStore.getState().hydrateFromDb();
}
