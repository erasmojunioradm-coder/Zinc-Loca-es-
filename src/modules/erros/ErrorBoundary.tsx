import React from 'react';
import { AlertTriangle, Copy, RotateCcw } from 'lucide-react';
import { BRAND_CONFIG } from '../../config/brand.config';
import { useErrorStore } from './errorStore';
import { buildFullErrorReportMarkdown } from './reportBuilder';
import type { ErrorRecord } from './types';

interface BoundaryProps {
  moduleName: string;
  children: React.ReactNode;
  resetKey?: string;
}

interface BoundaryState {
  hasError: boolean;
  record: ErrorRecord | null;
  copied: boolean;
}

/**
 * ErrorBoundary por módulo: um erro em uma tela NÃO derruba o menu nem o resto do sistema.
 */
export class ModuleErrorBoundary extends React.Component<BoundaryProps, BoundaryState> {
  state: BoundaryState = { hasError: false, record: null, copied: false };

  static getDerivedStateFromError(): Partial<BoundaryState> {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    const record = useErrorStore.getState().captureError({
      error,
      moduleName: this.props.moduleName,
      source: 'tela',
      severity: 'media',
      componentStack: info.componentStack ?? undefined,
    });
    this.setState({ record });
  }

  componentDidUpdate(prevProps: BoundaryProps): void {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false, record: null, copied: false });
    }
  }

  private handleCopy = async () => {
    if (!this.state.record) return;
    const report = buildFullErrorReportMarkdown(this.state.record, {
      maskPersonalData: useErrorStore.getState().maskPersonalData,
    });
    try {
      await navigator.clipboard.writeText(report);
      this.setState({ copied: true });
    } catch {
      this.setState({ copied: false });
    }
  };

  render(): React.ReactNode {
    if (!this.state.hasError) return this.props.children;

    return (
      <div className="w-full h-full flex items-center justify-center p-6 bg-[#F1F5FC]">
        <div className="zinc-card max-w-[34rem] w-full p-6 text-center flex flex-col items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-[#FEE2E2] text-[#DC2626] flex items-center justify-center">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <h2 className="text-[1.1rem] font-bold text-[#0E1A3B]">
            Ocorreu um problema em “{this.props.moduleName}”
          </h2>
          <p className="text-[0.8rem] text-[#526082] leading-relaxed">
            O menu e o restante do {BRAND_CONFIG.shortName} continuam funcionando normalmente. Você pode tentar recarregar esta tela ou copiar o relatório completo para a IA corrigir.
          </p>
          {this.state.record && (
            <p className="font-mono text-[0.74rem] text-[#B91C1C] bg-[#FEF2F2] border border-[#FEE2E2] px-3 py-1.5 rounded-lg max-w-full truncate">
              {this.state.record.name}: {this.state.record.message}
            </p>
          )}
          <div className="flex items-center gap-2.5 mt-2">
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, record: null, copied: false })}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-[#CED8EC] hover:bg-[#F3F6FC] text-[0.8rem] font-semibold text-[#0E1A3B] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Tentar novamente</span>
            </button>
            <button
              type="button"
              onClick={() => void this.handleCopy()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#163BB8] hover:bg-[#102D94] text-white text-[0.8rem] font-semibold cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>{this.state.copied ? 'Relatório copiado!' : 'Copiar relatório'}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }
}

/**
 * ErrorBoundary raiz: tela de emergência caso algo crítico impeça o sistema inteiro de abrir.
 */
export class RootErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; record: ErrorRecord | null; copied: boolean }
> {
  state = { hasError: false, record: null as ErrorRecord | null, copied: false };

  static getDerivedStateFromError(): Partial<{ hasError: boolean }> {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    const record = useErrorStore.getState().captureError({
      error,
      moduleName: 'Abertura do Sistema',
      source: 'tela',
      severity: 'critica',
      componentStack: info.componentStack ?? undefined,
    });
    this.setState({ record });
  }

  private handleCopy = async () => {
    if (!this.state.record) return;
    const report = buildFullErrorReportMarkdown(this.state.record, { maskPersonalData: true });
    await navigator.clipboard.writeText(report).catch(() => {});
    this.setState({ copied: true });
  };

  render(): React.ReactNode {
    if (!this.state.hasError) return this.props.children;
    return (
      <div className="w-screen h-screen bg-[#071342] text-white flex items-center justify-center p-6">
        <div className="max-w-[36rem] w-full bg-[#0E2780] border border-white/15 rounded-2xl p-7 text-center flex flex-col items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-[#DC2626]/20 text-[#FCA5A5] flex items-center justify-center">
            <AlertTriangle className="w-7 h-7" />
          </div>
          <h1 className="font-serif text-[1.4rem] font-bold text-[#F3DC9F]">
            {BRAND_CONFIG.shortName} — Tela de Emergência
          </h1>
          <p className="text-[0.86rem] text-white/80 leading-relaxed">
            Aconteceu uma falha crítica ao abrir o sistema. Copie o relatório abaixo e cole no Google AI Studio para correção imediata.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 mt-1">
            <button
              type="button"
              onClick={() => void this.handleCopy()}
              className="px-4 py-2.5 rounded-xl bg-[#163BB8] hover:bg-[#102D94] text-white text-[0.84rem] font-bold cursor-pointer"
            >
              {this.state.copied ? 'Relatório copiado!' : 'Copiar relatório do erro'}
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2.5 rounded-xl border border-white/30 hover:bg-white/10 text-white text-[0.84rem] font-semibold cursor-pointer"
            >
              Restaurar último backup / Recarregar
            </button>
          </div>
        </div>
      </div>
    );
  }
}
