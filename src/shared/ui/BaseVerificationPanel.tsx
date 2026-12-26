import React, { useState } from 'react';
import {
  AlertTriangle,
  Bug,
  CheckCircle2,
  ClipboardCopy,
  Database,
  Loader2,
  Play,
  ShieldCheck,
} from 'lucide-react';
import { BRAND_CONFIG } from '../../config/brand.config';
import { ZINC_VERSION } from '../../version';
import { ZINC_TABLES } from '../../data/schema';
import { useRepositoryStatus } from '../hooks/useRepositoryStatus';
import { useErrorStore } from '../../modules/erros/errorStore';
import { buildSystemDiagnosticsMarkdown } from '../../modules/erros/reportBuilder';
import { ZincButton, ZincCard, ZincPagination, ZincStatusTag } from '../ui';

const PAGE_SIZE = 12;

export const BaseVerificationPanel: React.FC<{
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ onNotify }) => {
  const status = useRepositoryStatus();
  const [tablePage, setTablePage] = useState(1);

  const errors = useErrorStore((s) => s.errors);
  const maskPersonalData = useErrorStore((s) => s.maskPersonalData);
  const setMaskPersonalData = useErrorStore((s) => s.setMaskPersonalData);
  const captureError = useErrorStore((s) => s.captureError);
  const setModalOpen = useErrorStore((s) => s.setModalOpen);
  const clearSimulatedErrors = useErrorStore((s) => s.clearSimulatedErrors);
  const simCount = errors.filter(
    (e) =>
      e.contextData?.simulacaoTeste === true ||
      e.contextData?.plataforma === 'simulado' ||
      e.message.toLowerCase().includes('simulação') ||
      e.message.toLowerCase().includes('simulada')
  ).length;

  const totalPages = Math.max(1, Math.ceil(ZINC_TABLES.length / PAGE_SIZE));
  const pagedTables = ZINC_TABLES.slice((tablePage - 1) * PAGE_SIZE, tablePage * PAGE_SIZE);
  const openErrorCount = errors.filter((e) => e.status === 'aberto').length;

  const handleRunTest = async () => {
    const result = await status.runSelfTest();
    if (result.ok) {
      onNotify(
        `Autoteste concluído em ${result.elapsedMs} ms! Registro ${result.friendlyNumber} gravado e lido com sucesso.`,
        'success'
      );
    } else {
      captureError({
        error: new Error(result.error ?? 'Falha no autoteste do banco.'),
        moduleName: 'Diagnóstico',
        source: 'banco',
        severity: 'critica',
      });
      onNotify(`Falha no autoteste: ${result.error ?? 'erro desconhecido'}`, 'warning');
    }
  };

  const handleCopyDiagnostics = async () => {
    const md = buildSystemDiagnosticsMarkdown(
      errors,
      status.schemaVersion || 1,
      status.tableCount,
      maskPersonalData
    );
    await navigator.clipboard.writeText(md).catch(() => {});
    onNotify('Diagnóstico completo do sistema copiado!', 'success');
  };

  const simulateError = (kind: 'tela' | 'banco' | 'electron') => {
    if (kind === 'tela') {
      captureError({
        error: new TypeError("Não foi possível ler a propriedade 'nome' de indefinido (simulação)"),
        moduleName: 'Configurações > Diagnóstico',
        source: 'tela',
        severity: 'media',
        contextData: {
          simulacaoTeste: true,
          clienteTeste: 'Mariana Souza',
          cpf: '529.982.247-25',
          telefone: '(11) 98421-3310',
          senhaExemplo: 'segredo-nao-deve-aparecer',
        },
      });
      onNotify('Erro de tela simulado (teste)! Veja a Central de Erros.', 'warning');
    } else if (kind === 'banco') {
      captureError({
        error: new Error('DatabaseError: falha simulada ao gravar reserva no banco local'),
        moduleName: 'Estoque / Banco local',
        source: 'banco',
        severity: 'critica',
        contextData: {
          simulacaoTeste: true,
          tabela: 'reservas',
          acao: 'create',
          tokenSessao: 'tok_oculto_123',
        },
      });
      onNotify('Erro de banco simulado (teste)! Veja a Central de Erros.', 'warning');
    } else {
      captureError({
        error: new Error('ElectronIPCError: simulação de queda ou falha no processo principal'),
        moduleName: 'Electron (Processo Principal)',
        source: 'electron',
        severity: 'critica',
        contextData: {
          simulacaoTeste: true,
          canal: 'zinc:db:create',
          plataforma: 'simulado',
        },
      });
      onNotify('Simulação de processo principal registrada na Central de Erros (apenas teste).', 'warning');
    }
  };

  return (
    <div className="flex-1 min-h-0 grid grid-cols-[1.1fr_1.3fr] gap-4">
      {/* Left: Base OK status + Self-test + Error Simulator */}
      <ZincCard className="p-4 flex flex-col justify-between gap-3">
        <div className="flex flex-col gap-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  status.error
                    ? 'bg-[#FEE2E2] text-[#DC2626]'
                    : 'bg-[#DCFCE7] text-[#16A34A]'
                }`}
              >
                {status.error ? (
                  <AlertTriangle className="w-5 h-5" />
                ) : (
                  <CheckCircle2 className="w-5 h-5" />
                )}
              </div>
              <div>
                <h2 className="text-[1.02rem] font-bold text-[#0E1A3B] leading-tight">
                  {status.error ? 'Atenção na base' : `${BRAND_CONFIG.shortName}: base OK`}
                </h2>
                <p className="text-[0.72rem] text-[#526082]">
                  Versão v{ZINC_VERSION} · Migração #{String(status.schemaVersion || 1).padStart(3, '0')} · {status.engineLabel}
                </p>
              </div>
            </div>
            <ZincStatusTag
              label={status.mode === 'desktop' ? 'Desktop' : 'Preview'}
              bg={status.mode === 'desktop' ? '#E8EEFC' : '#E8F0FE'}
              color={status.mode === 'desktop' ? '#163BB8' : '#1D4ED8'}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <ZincButton size="sm" onClick={() => void handleRunTest()} disabled={status.runningTest}>
              {status.runningTest ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Play className="w-3.5 h-3.5" />
              )}
              Rodar autoteste
            </ZincButton>
            <ZincButton size="sm" variant="secondary" onClick={() => void handleCopyDiagnostics()}>
              <ClipboardCopy className="w-3.5 h-3.5" />
              Copiar diagnóstico do sistema
            </ZincButton>
            <ZincButton size="sm" variant="outline" onClick={() => setModalOpen(true)}>
              Central de Erros ({openErrorCount})
            </ZincButton>
          </div>

          {status.lastSelfTest && (
            <div
              className={`rounded-xl border px-3 py-2 text-[0.72rem] ${
                status.lastSelfTest.ok
                  ? 'bg-[#F0FDF4] border-[#DCFCE7] text-[#14532D]'
                  : 'bg-[#FEF2F2] border-[#FEE2E2] text-[#7F1D1D]'
              }`}
            >
              {status.lastSelfTest.ok ? (
                <span className="font-semibold">
                  Autoteste aprovado ({status.lastSelfTest.elapsedMs} ms) ·{' '}
                  <span className="font-mono">{status.lastSelfTest.friendlyNumber}</span> ·{' '}
                  {status.lastSelfTest.tableCount} tabelas verificadas.
                </span>
              ) : (
                <span>Falha: {status.lastSelfTest.error}</span>
              )}
            </div>
          )}

          {/* Privacy toggle */}
          <label className="flex items-center justify-between gap-3 rounded-xl bg-[#F5F8FE] border border-[#DCE3F2] px-3 py-2 cursor-pointer">
            <span className="text-[0.74rem] font-semibold text-[#0E1A3B]">
              Mascarar CPF/CNPJ e telefones nos relatórios de erro
            </span>
            <input
              type="checkbox"
              checked={maskPersonalData}
              onChange={(e) => setMaskPersonalData(e.target.checked)}
              className="w-4 h-4 accent-[#163BB8]"
            />
          </label>
        </div>

        {/* 3-option error simulator (Prompt 3 §5) */}
        <div className="rounded-xl bg-[#FEF2F2]/75 border border-[#FECACA] p-3 flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-[0.78rem] font-bold text-[#991B1B]">
              <Bug className="w-4 h-4" />
              <span>Simular um erro (apenas teste)</span>
            </div>
            {simCount > 0 && (
              <button
                type="button"
                onClick={async () => {
                  const removed = await clearSimulatedErrors();
                  onNotify(`${removed} simulação(ões) de teste limpa(s).`, 'success');
                }}
                className="px-2 py-0.5 rounded-md bg-white hover:bg-[#FEE2E2] text-[#991B1B] border border-[#FCA5A5] text-[0.68rem] font-bold cursor-pointer"
              >
                Limpar testes ({simCount})
              </button>
            )}
          </div>
          <p className="text-[0.7rem] text-[#7F1D1D] leading-snug">
            Estes botões criam um erro fictício apenas para testar a Central de Erros (não afetam o sistema real).
          </p>
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => simulateError('tela')}
              className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-[#FEE2E2] text-[#991B1B] border border-[#FCA5A5] text-[0.72rem] font-bold transition-colors cursor-pointer"
            >
              1. Erro de tela
            </button>
            <button
              type="button"
              onClick={() => simulateError('banco')}
              className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-[#FEE2E2] text-[#991B1B] border border-[#FCA5A5] text-[0.72rem] font-bold transition-colors cursor-pointer"
            >
              2. Erro de banco
            </button>
            <button
              type="button"
              onClick={() => simulateError('electron')}
              className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-[#FEE2E2] text-[#991B1B] border border-[#FCA5A5] text-[0.72rem] font-bold transition-colors cursor-pointer"
            >
              3. Processo principal
            </button>
          </div>
        </div>
      </ZincCard>

      {/* Right: Paginated list of 49 created tables */}
      <ZincCard className="p-4 flex flex-col justify-between gap-3">
        <div className="flex items-center justify-between shrink-0">
          <div>
            <h2 className="text-[0.94rem] font-bold text-[#0E1A3B]">
              Estrutura do Banco ({status.tableCount} tabelas)
            </h2>
            <p className="text-[0.72rem] text-[#526082]">
              UUID, número amigável, auditoria, exclusão lógica e marcador de demonstração.
            </p>
          </div>
          <span className="inline-flex items-center gap-1 text-[0.7rem] text-[#16A34A] font-semibold">
            <ShieldCheck className="w-3.5 h-3.5" />
            Pronto
          </span>
        </div>

        <div className="flex-1 min-h-0 grid grid-cols-3 gap-2 content-start">
          {pagedTables.map((table) => (
            <div
              key={table}
              className="rounded-lg bg-[#F5F8FE] border border-[#DCE3F2] px-2.5 py-2 flex items-center gap-1.5 min-w-0"
              title={table}
            >
              <Database className="w-3 h-3 text-[#163BB8] shrink-0" />
              <span className="font-mono text-[0.68rem] text-[#0E1A3B] truncate">
                {table}
              </span>
            </div>
          ))}
        </div>

        <div className="pt-2 border-t border-[#F1F5FC] shrink-0">
          <ZincPagination
            page={tablePage}
            totalPages={totalPages}
            totalItems={ZINC_TABLES.length}
            onChange={setTablePage}
          />
        </div>
      </ZincCard>
    </div>
  );
};
