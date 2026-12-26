import { create } from 'zustand';
import { STORAGE_KEYS } from '../../config/storageKeys';
import {
  isPlainObject,
  registerStoreRehydrator,
  safeReadJson,
  safeWriteJson,
} from '../../shared/storage/safeLocalStorage';
import { generateId } from '../../shared/utils/codes';
import { todayLocal } from '../../shared/utils/dates';
import { nextYearlySequentialCode } from '../../shared/utils/sequence';
import type { CompanyInfo, RentalRules } from '../acesso/types';
import type { Customer } from '../clientes/types';
import { useRentalsStore } from '../locacao/rentalsStore';
import type { RentalContract } from '../locacao/types';
import {
  buildContractCanonicalSnapshot,
  buildContractContentFromRental,
} from './contractGenerator';
import {
  generateVerificationCode,
  sha256HexSync,
  verifyContractHash,
} from './contractHash';
import { DEFAULT_CONTRACT_TEMPLATES } from './defaults';
import type {
  ContractDocumentTemplate,
  ContractTemplateKind,
  RentalContractDocument,
  SignatureMethod,
} from './types';

const STORAGE_KEY = STORAGE_KEYS.contratos;

interface PersistedContractsState {
  templates: ContractDocumentTemplate[];
  contracts: RentalContractDocument[];
}

function canUseStorage(): boolean {
  return typeof globalThis !== 'undefined' && typeof globalThis.localStorage !== 'undefined';
}

function loadState(): PersistedContractsState {
  const res = safeReadJson(
    STORAGE_KEY,
    (val): val is Partial<PersistedContractsState> =>
      isPlainObject(val) && Array.isArray(val.templates) && Array.isArray(val.contracts)
  );
  if (res.status === 'corrupted') {
    return { templates: [], contracts: [] };
  }
  if (res.status === 'ok') {
    return {
      templates: res.value.templates ?? [],
      contracts: res.value.contracts ?? [],
    };
  }
  return {
    templates: DEFAULT_CONTRACT_TEMPLATES,
    contracts: [],
  };
}

function saveState(state: PersistedContractsState): void {
  safeWriteJson(STORAGE_KEY, state);
}

function bumpVersion(versao: string): string {
  const m = versao.match(/^v(\d+)\.(\d+)$/);
  if (!m) return 'v1.1';
  return `v${m[1]}.${Number(m[2]) + 1}`;
}

function nextContractNumber(contracts: RentalContractDocument[]): string {
  return nextYearlySequentialCode(
    'CTR',
    contracts.map((c) => c.numero),
    { minSequence: 140, minSequenceYear: 2026 }
  );
}

function nowStamp(): string {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function isContractLocked(doc: RentalContractDocument): boolean {
  return (
    doc.status === 'assinado' ||
    doc.status === 'aditado' ||
    doc.status === 'encerrado' ||
    doc.status === 'cancelado'
  );
}

export interface ContractsStoreState extends PersistedContractsState {
  updateTemplateIntro: (templateId: string, intro: string) => void;
  updateTemplateClause: (templateId: string, clauseId: string, patch: { titulo?: string; texto?: string; ativa?: boolean }) => void;
  saveTemplateVersion: (templateId: string) => string;

  generateFromRental: (
    rental: RentalContract,
    kind: ContractTemplateKind,
    company: CompanyInfo,
    customer: Customer | undefined,
    rules: RentalRules,
    actorName: string
  ) => RentalContractDocument;

  sendForSignature: (contractId: string, actorName: string) => void;

  signOnScreen: (
    contractId: string,
    payload: {
      clienteNome: string;
      clienteDataUrl: string;
      empresaNome: string;
      empresaDataUrl: string;
      testemunha1?: string;
      testemunha2?: string;
    },
    actorName: string
  ) => { ok: boolean; hashSha256?: string; codigoVerificacao?: string };

  attachSignedExternalFile: (
    contractId: string,
    method: Exclude<SignatureMethod, 'tela'>,
    fileName: string,
    fileSizeBytes: number,
    actorName: string,
    attachmentMeta?: { storageKey?: string; mimeType?: string; fileSha256?: string }
  ) => { ok: boolean; hashSha256?: string; codigoVerificacao?: string };

  updateContractDirect: (
    contractId: string,
    patch: { totalCents?: number; dataDevolucaoPrevista?: string; clienteNome?: string },
    actorName: string
  ) => { ok: boolean; error?: string };

  simulateExternalTamper: (contractId: string) => void;
  restoreOriginalSeal: (contractId: string) => void;
  checkIntegrity: (contractId: string) => { valid: boolean; expectedHash: string; currentHash: string };
  applyAddendumToContract: (input: {
    rentalId: string;
    versaoContrato: number;
    diferencaCents: number;
    novaDataDevolucao?: string;
    numeroAditivo: string;
    descricao: string;
    actorName: string;
  }) => void;

  cancelContractsByRentalId: (rentalId: string, motivo: string, actorName: string) => number;

  resetDemoContracts: () => void;
}

const initial = loadState();

export const useContractsStore = create<ContractsStoreState>((set, get) => ({
  ...initial,

  updateTemplateIntro: (templateId, intro) => {
    set((state) => {
      const next: PersistedContractsState = {
        templates: state.templates.map((t) =>
          t.id === templateId ? { ...t, cabecalhoIntro: intro } : t
        ),
        contracts: state.contracts,
      };
      saveState(next);
      return next;
    });
  },

  updateTemplateClause: (templateId, clauseId, patch) => {
    set((state) => {
      const next: PersistedContractsState = {
        templates: state.templates.map((t) =>
          t.id !== templateId
            ? t
            : {
                ...t,
                clausulas: t.clausulas.map((c) =>
                  c.id !== clauseId
                    ? c
                    : {
                        ...c,
                        ...patch,
                        ativa: c.obrigatoria ? true : patch.ativa ?? c.ativa,
                      }
                ),
              }
        ),
        contracts: state.contracts,
      };
      saveState(next);
      return next;
    });
  },

  saveTemplateVersion: (templateId) => {
    let nextVer = 'v1.1';
    set((state) => {
      const templates = state.templates.map((t) => {
        if (t.id !== templateId) return t;
        nextVer = bumpVersion(t.versao);
        return { ...t, versao: nextVer, atualizadoEm: todayLocal() };
      });
      const next = { templates, contracts: state.contracts };
      saveState(next);
      return next;
    });
    return nextVer;
  },

  generateFromRental: (rental, kind, company, customer, rules, actorName) => {
    if (rental.status === 'cancelada') {
      const existingAny = get().contracts.find((c) => c.rentalId === rental.id);
      if (existingAny) return existingAny;
      throw new Error('Não é possível gerar contrato para uma locação cancelada.');
    }

    const existing = get().contracts.find((c) => c.rentalId === rental.id && c.status !== 'cancelado');
    if (existing && isContractLocked(existing)) {
      return existing;
    }

    const template =
      get().templates.find((t) => t.kind === kind) ?? get().templates[0] ?? DEFAULT_CONTRACT_TEMPLATES[0];

    const built = buildContractContentFromRental(rental, company, customer, rules, template);
    const now = new Date().toISOString();

    const baseDoc: RentalContractDocument = {
      id: existing ? existing.id : `ctr-${generateId().slice(0, 8)}`,
      numero: existing ? existing.numero : nextContractNumber(get().contracts),
      versao: existing ? existing.versao : 1,
      rentalId: rental.id,
      rentalNumero: rental.numero,
      templateId: template.id,
      templateKind: template.kind,
      templateNome: template.nome,
      status: existing?.status === 'aguardando_assinatura' ? 'aguardando_assinatura' : 'rascunho',

      clienteNome: rental.clienteNome,
      clienteDocumento: customer?.documento || 'Não informado',
      clienteTelefone: rental.clienteTelefone,
      clienteEmail: customer?.email || '',
      totalCents: rental.totalCents,
      sinalCents: rental.sinalSugeridoCents,
      saldoCents: rental.saldoCents,
      caucaoCents: rental.caucaoCents,
      dataRetirada: rental.dataRetirada,
      dataEvento: rental.dataEvento,
      dataDevolucaoPrevista: rental.dataDevolucaoPrevista,
      itensCount: rental.itens.reduce((s, i) => s + i.quantidade, 0),
      itensResumo: rental.itens.map((i) => ({
        codigo: i.codigo,
        nome: i.nome,
        quantidade: i.quantidade,
        estadoSaida: 'A',
        valorUnitarioCents: i.valorUnitarioCents,
        valorReposicaoCents: i.valorReposicaoCents,
      })),

      introducao: built.introducao,
      clausulas: built.clausulas,
      anexos: built.anexos,

      conteudoAtualOverride: null,
      historico: [
        {
          id: `ch-${generateId().slice(0, 6)}`,
          dataHora: nowStamp(),
          usuario: actorName,
          acao: existing ? 'Contrato regenerado' : 'Contrato gerado',
          detalhe: `Modelo "${template.nome}" (${template.versao}) · ${built.clausulas.length} cláusulas + 4 anexos`,
        },
        ...(existing?.historico ?? []),
      ],
      criadoEm: existing ? existing.criadoEm : now,
      atualizadoEm: now,
      demonstracao: false,
    };

    set((state) => {
      const others = state.contracts.filter((c) => c.id !== baseDoc.id);
      const next = { templates: state.templates, contracts: [baseDoc, ...others] };
      saveState(next);
      return next;
    });
    return baseDoc;
  },

  sendForSignature: (contractId, actorName) => {
    set((state) => {
      const contracts = state.contracts.map((c) =>
        c.id !== contractId || isContractLocked(c)
          ? c
          : {
              ...c,
              status: 'aguardando_assinatura' as const,
              historico: [
                {
                  id: `ch-${generateId().slice(0, 6)}`,
                  dataHora: nowStamp(),
                  usuario: actorName,
                  acao: 'Enviado para assinatura',
                  detalhe: 'Aguardando assinatura eletrônica simples das partes.',
                },
                ...c.historico,
              ],
              atualizadoEm: new Date().toISOString(),
            }
      );
      const next = { templates: state.templates, contracts };
      saveState(next);
      return next;
    });
  },

  signOnScreen: (contractId, payload, actorName) => {
    const doc = get().contracts.find((c) => c.id === contractId);
    if (!doc || doc.status === 'cancelado') return { ok: false };
    const rental = useRentalsStore.getState().rentals.find((r) => r.id === doc.rentalId);
    if (rental?.status === 'cancelada') return { ok: false };

    const canonical = buildContractCanonicalSnapshot(doc);
    const hashSha256 = sha256HexSync(canonical);
    const codigoVerificacao = generateVerificationCode(hashSha256);
    const signedAt = new Date().toISOString();

    set((state) => {
      const contracts = state.contracts.map((c) =>
        c.id !== contractId
          ? c
          : {
              ...c,
              status: 'assinado' as const,
              metodoAssinatura: 'tela' as const,
              assinaturaClienteNome: payload.clienteNome,
              assinaturaClienteDataUrl: payload.clienteDataUrl,
              assinaturaEmpresaNome: payload.empresaNome,
              assinaturaEmpresaDataUrl: payload.empresaDataUrl,
              testemunha1: payload.testemunha1 || undefined,
              testemunha2: payload.testemunha2 || undefined,
              assinadoEm: signedAt,
              assinadoPorUsuario: actorName,
              hashSha256,
              codigoVerificacao,
              conteudoSelado: canonical,
              conteudoAtualOverride: null,
              historico: [
                {
                  id: `ch-${generateId().slice(0, 6)}`,
                  dataHora: nowStamp(),
                  usuario: actorName,
                  acao: 'Assinado na tela (travado)',
                  detalhe: `Assinatura eletrônica simples · Verificação ${codigoVerificacao}`,
                },
                ...c.historico,
              ],
              atualizadoEm: signedAt,
            }
      );
      const next = { templates: state.templates, contracts };
      saveState(next);
      return next;
    });

    // Sincroniza flag e hash SHA-256 exato na locação (Prompt 9 + Tarefa 26)
    useRentalsStore
      .getState()
      .signRentalContract(doc.rentalId, payload.clienteNome, payload.empresaNome, actorName, {
        hashSha256,
      });

    return { ok: true, hashSha256, codigoVerificacao };
  },

  attachSignedExternalFile: (
    contractId,
    method,
    fileName,
    fileSizeBytes,
    actorName,
    attachmentMeta
  ) => {
    const doc = get().contracts.find((c) => c.id === contractId);
    if (!doc || doc.status === 'cancelado') return { ok: false };
    const rental = useRentalsStore.getState().rentals.find((r) => r.id === doc.rentalId);
    if (rental?.status === 'cancelada') return { ok: false };

    const canonical = buildContractCanonicalSnapshot(doc);
    const hashSha256 = sha256HexSync(canonical);
    const codigoVerificacao = generateVerificationCode(hashSha256);
    const signedAt = new Date().toISOString();

    set((state) => {
      const contracts = state.contracts.map((c) =>
        c.id !== contractId
          ? c
          : {
              ...c,
              status: 'assinado' as const,
              metodoAssinatura: method,
              arquivoExternoNome: fileName,
              arquivoExternoTamanhoBytes: fileSizeBytes,
              arquivoExternoStorageKey: attachmentMeta?.storageKey,
              arquivoExternoMimeType: attachmentMeta?.mimeType,
              arquivoExternoSha256: attachmentMeta?.fileSha256,
              assinadoEm: signedAt,
              assinadoPorUsuario: actorName,
              hashSha256,
              codigoVerificacao,
              conteudoSelado: canonical,
              conteudoAtualOverride: null,
              historico: [
                {
                  id: `ch-${generateId().slice(0, 6)}`,
                  dataHora: nowStamp(),
                  usuario: actorName,
                  acao:
                    method === 'externa_govbr'
                      ? 'PDF assinado externamente anexado (gov.br)'
                      : 'Contrato assinado em papel anexado',
                  detalhe: `${fileName} (${Math.max(1, Math.round(fileSizeBytes / 1024))} KB)${attachmentMeta?.storageKey ? ' · salvo em disco' : ''} · ${codigoVerificacao}`,
                },
                ...c.historico,
              ],
              atualizadoEm: signedAt,
            }
      );
      const next = { templates: state.templates, contracts };
      saveState(next);
      return next;
    });

    useRentalsStore
      .getState()
      .signRentalContract(doc.rentalId, doc.clienteNome, `Arquivo: ${fileName}`, actorName, {
        hashSha256,
      });

    return { ok: true, hashSha256, codigoVerificacao };
  },

  updateContractDirect: (contractId, patch, actorName) => {
    const doc = get().contracts.find((c) => c.id === contractId);
    if (!doc) return { ok: false, error: 'Contrato não encontrado.' };

    if (isContractLocked(doc)) {
      return {
        ok: false,
        error:
          'Contrato travado após assinatura! Valores, itens e datas não podem ser alterados diretamente — registre um Termo Aditivo (Prompt 11).',
      };
    }

    set((state) => {
      const contracts = state.contracts.map((c) =>
        c.id !== contractId
          ? c
          : {
              ...c,
              ...patch,
              historico: [
                {
                  id: `ch-${generateId().slice(0, 6)}`,
                  dataHora: nowStamp(),
                  usuario: actorName,
                  acao: 'Rascunho editado',
                  detalhe: 'Alteração permitida antes da assinatura.',
                },
                ...c.historico,
              ],
              atualizadoEm: new Date().toISOString(),
            }
      );
      const next = { templates: state.templates, contracts };
      saveState(next);
      return next;
    });

    return { ok: true };
  },

  simulateExternalTamper: (contractId) => {
    if (import.meta.env.PROD) return;
    set((state) => {
      const contracts = state.contracts.map((c) =>
        c.id !== contractId
          ? c
          : {
              ...c,
              conteudoAtualOverride: `${c.conteudoSelado ?? buildContractCanonicalSnapshot(c)}<!--ALTERADO_EXTERNAMENTE-->`,
              historico: [
                {
                  id: `ch-${generateId().slice(0, 6)}`,
                  dataHora: nowStamp(),
                  usuario: 'Verificador SHA-256',
                  acao: 'Teste de adulteração externa',
                  detalhe: 'Simulada modificação fora do sistema para acionar alerta de integridade.',
                },
                ...c.historico,
              ],
            }
      );
      const next = { templates: state.templates, contracts };
      saveState(next);
      return next;
    });
  },

  restoreOriginalSeal: (contractId) => {
    set((state) => {
      const contracts = state.contracts.map((c) =>
        c.id !== contractId ? c : { ...c, conteudoAtualOverride: null }
      );
      const next = { templates: state.templates, contracts };
      saveState(next);
      return next;
    });
  },

  checkIntegrity: (contractId) => {
    const doc = get().contracts.find((c) => c.id === contractId);
    if (!doc) return { valid: false, expectedHash: '', currentHash: '' };
    const current = doc.conteudoAtualOverride ?? doc.conteudoSelado ?? buildContractCanonicalSnapshot(doc);
    return verifyContractHash(doc.hashSha256, current);
  },

  applyAddendumToContract: (input) => {
    set((state) => {
      const contracts = state.contracts.map((c) =>
        c.rentalId === input.rentalId && c.status !== 'cancelado'
          ? {
              ...c,
              versao: input.versaoContrato,
              status: 'aditado' as const,
              totalCents: Math.max(0, c.totalCents + input.diferencaCents),
              dataDevolucaoPrevista: input.novaDataDevolucao ?? c.dataDevolucaoPrevista,
              historico: [
                {
                  id: `ch-${generateId().slice(0, 6)}`,
                  dataHora: nowStamp(),
                  usuario: input.actorName,
                  acao: `Termo aditivo ${input.numeroAditivo}`,
                  detalhe: `${input.descricao} (nova versão v${input.versaoContrato})`,
                },
                ...c.historico,
              ],
            }
          : c
      );
      const next: PersistedContractsState = { templates: state.templates, contracts };
      saveState(next);
      return next;
    });
  },

  cancelContractsByRentalId: (rentalId, motivo, actorName) => {
    let canceledCount = 0;
    const reason = motivo.trim() || 'Locação cancelada';
    const now = new Date().toISOString();
    set((state) => {
      const contracts = state.contracts.map((c) => {
        if (c.rentalId !== rentalId || c.status === 'cancelado') return c;
        canceledCount += 1;
        return {
          ...c,
          status: 'cancelado' as const,
          historico: [
            {
              id: `ch-${generateId().slice(0, 6)}`,
              dataHora: nowStamp(),
              usuario: actorName,
              acao: 'Contrato cancelado',
              detalhe: `Motivo: ${reason}`,
            },
            ...c.historico,
          ],
          atualizadoEm: now,
        };
      });
      if (canceledCount === 0) return state;
      const next: PersistedContractsState = { templates: state.templates, contracts };
      saveState(next);
      return next;
    });
    return canceledCount;
  },

  resetDemoContracts: () => {
    const fresh = { templates: DEFAULT_CONTRACT_TEMPLATES, contracts: [] };
    saveState(fresh);
    set(fresh);
  },
}));

registerStoreRehydrator(STORAGE_KEY, () => {
  useContractsStore.setState(loadState());
});
