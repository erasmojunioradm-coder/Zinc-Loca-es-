import { describe, expect, it } from 'vitest';
import {
  buildFriendlyHint,
  maskTextSensitive,
  sanitizeValue,
} from '../src/modules/erros/sanitizer';
import {
  buildFullErrorReportMarkdown,
  buildShortErrorSummary,
} from '../src/modules/erros/reportBuilder';
import {
  clearTrackerSnapshotsForTest,
  getTrackerSnapshots,
  trackConsoleEntry,
  trackDbCall,
  trackUserAction,
} from '../src/modules/erros/tracker';
import {
  executarComSeguranca,
  isSimulatedError,
  useErrorStore,
} from '../src/modules/erros/errorStore';
import { shouldIgnoreGlobalError } from '../src/modules/erros/globalCapture';

describe('Central de Erros (Prompt 3)', () => {
  it('remove segredos/senhas e mascara CPF/CNPJ/telefone quando ativado', () => {
    const clean = sanitizeValue(
      {
        cliente: 'Mariana',
        senhaUsuario: 'minhasenha123',
        token: 'abc.def.ghi',
        cpf: '529.982.247-25',
        telefone: '(11) 98421-3310',
      },
      true
    ) as Record<string, unknown>;

    expect(clean.senhaUsuario).toBe('[REMOVIDO_POR_SEGURANCA]');
    expect(clean.token).toBe('[REMOVIDO_POR_SEGURANCA]');
    expect(clean.cpf).toBe('***.***.***-**');
    expect(clean.telefone).toBe('(**) *****-****');
    expect(clean.cliente).toBe('Mariana');

    expect(maskTextSensitive('CPF 529.982.247-25', false)).toContain('529.982.247-25');
  });

  it('gera explicação amigável em português', () => {
    expect(buildFriendlyHint('TypeError', "Cannot read 'nome'")).toContain('informação');
    expect(buildFriendlyHint('DatabaseError', 'SQLite locked')).toContain('banco local');
  });

  it('limita histórico de ações, console e chamadas ao banco', () => {
    clearTrackerSnapshotsForTest();
    for (let i = 0; i < 35; i++) trackUserAction('click', `Ação ${i}`);
    for (let i = 0; i < 35; i++) trackConsoleEntry('error', `Log ${i}`);
    for (let i = 0; i < 25; i++) trackDbCall('zinc:db:list', true, i);

    const snap = getTrackerSnapshots();
    expect(snap.breadcrumbs.length).toBe(30);
    expect(snap.consoleLogs.length).toBe(30);
    expect(snap.dbCalls.length).toBe(20);
  });

  it('gera relatório completo em Markdown no formato exigido para a IA', () => {
    const record = useErrorStore.getState().captureError({
      error: new TypeError('Falha de teste'),
      moduleName: 'Locação',
      source: 'tela',
      contextData: { cpf: '529.982.247-25', senha: '123' },
    });
    useErrorStore.getState().updateUserNote(record.id, 'Estava salvando uma locação.');

    const updated = useErrorStore.getState().errors.find((e) => e.id === record.id)!;
    const md = buildFullErrorReportMarkdown(updated, { maskPersonalData: true });

    expect(md).toContain('# RELATÓRIO DE ERRO — ZiNC Decor & Festas');
    expect(md).toContain('## Instrução para a IA');
    expect(md).toContain('## Resumo');
    expect(md).toContain('## Ambiente');
    expect(md).toContain('## Onde aconteceu');
    expect(md).toContain('## O que eu estava fazendo');
    expect(md).toContain('Estava salvando uma locação.');
    expect(md).toContain('[REMOVIDO_POR_SEGURANCA]');
    expect(md).toContain('***.***.***-**');

    const summary = buildShortErrorSummary(updated, true);
    expect(summary).toContain('TypeError');
  });

  it('agrupa erros iguais e incrementa ocorrências', () => {
    const before = useErrorStore.getState().captureError({
      error: new Error('Erro repetido teste'),
      moduleName: 'Agenda',
      source: 'tela',
    });
    const after = useErrorStore.getState().captureError({
      error: new Error('Erro repetido teste'),
      moduleName: 'Agenda',
      source: 'tela',
    });
    expect(after.id).toBe(before.id);
    expect(after.occurrences).toBeGreaterThanOrEqual(2);
  });

  it('executarComSeguranca captura exceção e retorna null sem derrubar o app', async () => {
    let notified = false;
    const result = await executarComSeguranca(
      () => {
        throw new Error('Falha controlada');
      },
      {
        moduleName: 'PDV',
        actionLabel: 'Fechar venda',
        onFriendlyError: () => {
          notified = true;
        },
      }
    );
    expect(result).toBeNull();
    expect(notified).toBe(true);
  });

  it('identifica e limpa erros simulados e remove erro ao marcar como corrigido (v1.15.2)', async () => {
    const realErr = useErrorStore.getState().captureError({
      error: new Error('Erro real de contrato'),
      moduleName: 'Locação',
      source: 'acao',
    });
    const otherRealErr = useErrorStore.getState().captureError({
      error: new Error('Segundo erro real de teste'),
      moduleName: 'Orçamentos',
      source: 'acao',
    });
    const simErr = useErrorStore.getState().captureError({
      error: new Error('ElectronIPCError: simulação de queda ou falha no processo principal'),
      moduleName: 'Electron (Processo Principal)',
      source: 'electron',
      contextData: { simulacaoTeste: true, plataforma: 'simulado' },
    });

    expect(realErr.appVersion).toBeTruthy();
    expect(isSimulatedError(realErr)).toBe(false);
    expect(isSimulatedError(simErr)).toBe(true);

    // Ao marcar como corrigido, o erro deve ser limpo da lista imediatamente
    useErrorStore.getState().markResolved(realErr.id);
    expect(useErrorStore.getState().errors.some((e) => e.id === realErr.id)).toBe(false);
    expect(useErrorStore.getState().errors.some((e) => e.id === otherRealErr.id)).toBe(true);

    const removedCount = await useErrorStore.getState().clearSimulatedErrors();
    expect(removedCount).toBeGreaterThanOrEqual(1);
    expect(useErrorStore.getState().errors.some((e) => e.id === simErr.id)).toBe(false);
    expect(useErrorStore.getState().errors.some((e) => e.id === otherRealErr.id)).toBe(true);
  });

  it('ignora erro de WebSocket HMR do @vite/client sem suprimir erros reais da aplicação', () => {
    const viteWsErr = new Error('WebSocket closed without opened.');
    viteWsErr.stack =
      'Error: WebSocket closed without opened.\n    at WebSocket.<anonymous> (https://preview.run.app/@vite/client:234:30)';

    expect(shouldIgnoreGlobalError(viteWsErr)).toBe(true);
    expect(
      shouldIgnoreGlobalError(
        new Error('WebSocket closed without opened.'),
        'https://preview.run.app/@vite/client'
      )
    ).toBe(true);

    const realAppErr = new Error('Falha ao salvar contrato no banco local');
    realAppErr.stack = 'Error: Falha ao salvar\n    at saveRental (src/modules/locacao/rentalsStore.ts:45:10)';
    expect(shouldIgnoreGlobalError(realAppErr)).toBe(false);
  });
});

