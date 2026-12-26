import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Download,
  EyeOff,
  Trash2,
  X,
} from 'lucide-react';
import { BRAND_CONFIG } from '../../config/brand.config';
import { ZincButton, ZincPagination, ZincStatusTag } from '../../shared/ui';
import { useErrorStore } from './errorStore';
import {
  buildFullErrorReportMarkdown,
  buildShortErrorSummary,
} from './reportBuilder';

const PAGE_SIZE = 6;

const SEVERITY_STYLE = {
  leve: { bg: '#FEF3C7', color: '#B45309', label: 'Leve' },
  media: { bg: '#FFEDD5', color: '#C2410C', label: 'Média' },
  critica: { bg: '#FEE2E2', color: '#B91C1C', label: 'Crítica' },
} as const;

export const ErrorCenterModal: React.FC<{
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ onNotify }) => {
  const {
    errors,
    selectedErrorId,
    modalOpen,
    maskPersonalData,
    setModalOpen,
    selectError,
    updateUserNote,
    markResolved,
    markIgnored,
    clearAll,
  } = useErrorStore();

  const [page, setPage] = useState(1);

  const totalPages = Math.max(1, Math.ceil(errors.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedErrors = useMemo(
    () => errors.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [errors, safePage]
  );

  const activeError =
    errors.find((e) => e.id === selectedErrorId) ?? pagedErrors[0] ?? null;

  if (!modalOpen) return null;

  const copyText = async (text: string, feedback: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onNotify(feedback, 'success');
    } catch {
      // Fallback para ambientes com permissão de clipboard restrita
      const area = document.createElement('textarea');
      area.value = text;
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      document.body.removeChild(area);
      onNotify(feedback, 'success');
    }
  };

  const handleCopyFull = async () => {
    if (!activeError) return;
    const md = buildFullErrorReportMarkdown(activeError, { maskPersonalData });
    await copyText(md, 'Relatório copiado! Agora cole no Google AI Studio.');
  };

  const handleCopySummary = async () => {
    if (!activeError) return;
    const summary = buildShortErrorSummary(activeError, maskPersonalData);
    await copyText(summary, 'Resumo copiado!');
  };

  const handleDownloadTxt = () => {
    if (!activeError) return;
    const md = buildFullErrorReportMarkdown(activeError, { maskPersonalData });
    const blob = new Blob([md], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${BRAND_CONFIG.shortName}_${activeError.id}_relatorio.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onNotify('Relatório salvo em arquivo .txt!', 'success');
  };

  return (
    <div
      className="fixed inset-0 z-[80] bg-[#071342]/60 backdrop-blur-[2px] flex items-center justify-center p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Central de Erros"
      onClick={() => setModalOpen(false)}
    >
      <div
        className="zinc-animate-in w-full max-w-[68rem] h-[82vh] max-h-[42rem] bg-white rounded-2xl border border-[#DCE3F2] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[#DCE3F2] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-[#FEE2E2] text-[#DC2626] flex items-center justify-center">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-[1.02rem] font-bold text-[#0E1A3B]">
                Central de Erros
              </h2>
              <p className="text-[0.74rem] text-[#526082]">
                Copie o relatório completo e cole no Google AI Studio para corrigirmos rapidamente.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {errors.length > 0 && (
              <ZincButton
                size="sm"
                variant="outline"
                onClick={() => {
                  void clearAll();
                  onNotify('Todos os erros foram limpos.', 'info');
                }}
              >
                <Trash2 className="w-3.5 h-3.5" />
                Limpar todos
              </ZincButton>
            )}
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              aria-label="Fechar Central de Erros"
              className="p-1.5 rounded-lg text-[#526082] hover:bg-[#F1F5FC] hover:text-[#0E1A3B] cursor-pointer"
            >
              <X className="w-4.5 h-4.5" />
            </button>
          </div>
        </div>

        {/* Split body: zero scroll */}
        {errors.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center gap-2 p-6">
            <CheckCircle2 className="w-10 h-10 text-[#16A34A]" />
            <p className="text-[0.98rem] font-bold text-[#0E1A3B]">Nenhum erro registrado</p>
            <p className="text-[0.8rem] text-[#526082]">
              Você pode testar esta tela usando o botão “Simular um erro (teste)” em Configurações &gt; Diagnóstico.
            </p>
          </div>
        ) : (
          <div className="flex-1 min-h-0 grid grid-cols-[20rem_1fr] overflow-hidden">
            {/* Left paginated list */}
            <div className="border-r border-[#DCE3F2] bg-[#F5F8FE] p-3 flex flex-col gap-2 min-h-0">
              <div className="flex-1 min-h-0 flex flex-col gap-1.5">
                {pagedErrors.map((err) => {
                  const sev = SEVERITY_STYLE[err.severity];
                  const isActive = activeError?.id === err.id;
                  return (
                    <button
                      key={err.id}
                      type="button"
                      onClick={() => selectError(err.id)}
                      className={`w-full text-left rounded-xl p-2.5 border transition-all cursor-pointer ${
                        isActive
                          ? 'bg-white border-[#163BB8] shadow-sm'
                          : 'bg-white/70 border-[#DCE3F2] hover:bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-mono text-[0.68rem] font-bold text-[#163BB8]">
                          {err.id}
                        </span>
                        <ZincStatusTag label={sev.label} bg={sev.bg} color={sev.color} />
                      </div>
                      <p className="text-[0.78rem] font-bold text-[#0E1A3B] truncate mt-1">
                        {err.name}
                      </p>
                      <p className="text-[0.68rem] text-[#526082] truncate">
                        {err.moduleName} · {err.occurrences}x ·{' '}
                        {err.status === 'aberto'
                          ? 'Aberto'
                          : err.status === 'resolvido'
                          ? 'Resolvido'
                          : 'Ignorado'}
                      </p>
                    </button>
                  );
                })}
              </div>
              <div className="pt-2 border-t border-[#DCE3F2] shrink-0">
                <ZincPagination
                  page={safePage}
                  totalPages={totalPages}
                  totalItems={errors.length}
                  onChange={setPage}
                />
              </div>
            </div>

            {/* Right detail */}
            {activeError && (
              <div className="p-4 flex flex-col gap-3 min-h-0 overflow-hidden">
                <div className="flex items-start justify-between gap-3 shrink-0">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="text-[0.98rem] font-bold text-[#0E1A3B] truncate">
                        {activeError.name}
                      </h3>
                      <ZincStatusTag
                        label={SEVERITY_STYLE[activeError.severity].label}
                        bg={SEVERITY_STYLE[activeError.severity].bg}
                        color={SEVERITY_STYLE[activeError.severity].color}
                      />
                    </div>
                    <p className="text-[0.78rem] text-[#B91C1C] font-medium mt-0.5 truncate">
                      {activeError.message}
                    </p>
                    <p className="text-[0.72rem] text-[#526082] mt-0.5">
                      {activeError.friendlyHint}
                    </p>
                  </div>
                </div>

                {/* Compact technical summary */}
                <div className="grid grid-cols-3 gap-2 shrink-0 text-[0.72rem]">
                  <div className="rounded-lg bg-[#F3F6FC] border border-[#DCE3F2] px-3 py-2">
                    <span className="text-[#526082] block">Módulo / tela</span>
                    <strong className="text-[#0E1A3B] truncate block">{activeError.moduleName}</strong>
                  </div>
                  <div className="rounded-lg bg-[#F3F6FC] border border-[#DCE3F2] px-3 py-2">
                    <span className="text-[#526082] block">Origem</span>
                    <strong className="text-[#0E1A3B] uppercase">{activeError.source}</strong>
                  </div>
                  <div className="rounded-lg bg-[#F3F6FC] border border-[#DCE3F2] px-3 py-2">
                    <span className="text-[#526082] block">Ocorrências</span>
                    <strong className="text-[#0E1A3B] zinc-tabular">{activeError.occurrences} vez(es)</strong>
                  </div>
                </div>

                {/* Stack trace snippet */}
                <div className="flex-1 min-h-0 rounded-xl bg-[#071342] text-[#DBEAFE] p-3 font-mono text-[0.68rem] leading-relaxed overflow-hidden flex flex-col">
                  <span className="text-[#F3DC9F] font-semibold mb-1 shrink-0">
                    Onde aconteceu (resumo do rastreio):
                  </span>
                  <pre className="whitespace-pre-wrap break-words line-clamp-[7] flex-1 min-h-0 m-0">
                    {activeError.stack || activeError.message}
                  </pre>
                </div>

                {/* Optional user explanation */}
                <label className="flex flex-col gap-1 shrink-0">
                  <span className="text-[0.74rem] font-semibold text-[#2E3D66]">
                    Em palavras simples, o que você estava fazendo? (entra no relatório)
                  </span>
                  <input
                    type="text"
                    value={activeError.userNote}
                    onChange={(e) => updateUserNote(activeError.id, e.target.value)}
                    placeholder="Ex.: Cliquei em salvar um orçamento e apareceu este erro..."
                    className="w-full rounded-lg border border-[#CED8EC] px-3 py-1.5 text-[0.78rem] text-[#0E1A3B] focus:border-[#163BB8] focus:outline-none"
                  />
                </label>

                {/* Primary & secondary actions */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#DCE3F2] shrink-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <ZincButton onClick={() => void handleCopyFull()}>
                      <Copy className="w-4 h-4" />
                      Copiar relatório completo para a IA
                    </ZincButton>
                    <ZincButton size="sm" variant="secondary" onClick={() => void handleCopySummary()}>
                      Copiar só o resumo
                    </ZincButton>
                    <ZincButton size="sm" variant="outline" onClick={handleDownloadTxt}>
                      <Download className="w-3.5 h-3.5" />
                      Salvar .txt
                    </ZincButton>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <ZincButton
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        markResolved(activeError.id);
                        onNotify('Erro corrigido e limpo da lista.', 'success');
                      }}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#16A34A]" />
                      Corrigido · Limpar
                    </ZincButton>
                    <ZincButton
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        markIgnored(activeError.id);
                        onNotify('Erro ignorado e limpo da lista.', 'info');
                      }}
                    >
                      <EyeOff className="w-3.5 h-3.5" />
                      Ignorar
                    </ZincButton>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
