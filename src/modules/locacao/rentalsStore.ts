import { create } from 'zustand';
import { generateId } from '../../shared/utils/codes';
import { useStockStore } from '../estoque/stockStore';
import { useCatalogStore } from '../catalogo/catalogStore';
import { DEFAULT_RENTALS } from './defaults';
import { computeRentalFinancials } from './rentalPricing';
import type { PaymentEntry, RentalContract, RentalStatus } from './types';

const STORAGE_KEY = 'zinc_locacoes_v1';

function canUseStorage(): boolean {
  return typeof globalThis !== 'undefined' && typeof globalThis.localStorage !== 'undefined';
}

function loadRentals(): RentalContract[] {
  if (canUseStorage()) {
    try {
      const raw = globalThis.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as RentalContract[];
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Fallback para dados demo
    }
  }
  return DEFAULT_RENTALS;
}

function saveRentals(rentals: RentalContract[]): void {
  if (!canUseStorage()) return;
  try {
    globalThis.localStorage.setItem(STORAGE_KEY, JSON.stringify(rentals));
  } catch {
    // Mantém em memória caso armazenamento esteja cheio
  }
}

function nextRentalNumber(rentals: RentalContract[]): string {
  let max = 159;
  for (const r of rentals) {
    const m = r.numero.match(/(\d{4})$/);
    if (m) {
      const n = Number(m[1]);
      if (n > max) max = n;
    }
  }
  return `LOC-2026-${String(max + 1).padStart(4, '0')}`;
}

function nowStamp(): string {
  const d = new Date();
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export interface RentalsStoreState {
  rentals: RentalContract[];

  createRental: (
    input: Omit<
      RentalContract,
      'id' | 'numero' | 'historico' | 'criadoEm' | 'atualizadoEm' | 'demonstracao'
    >,
    actorName: string
  ) => RentalContract;

  duplicateRental: (id: string, actorName: string) => RentalContract | null;
  advanceStatus: (id: string, nextStatus: RentalStatus, actorName: string, note?: string) => void;

  recordPayment: (
    rentalId: string,
    entries: Array<Omit<PaymentEntry, 'id'>>,
    actorName: string
  ) => void;

  performCheckout: (
    rentalId: string,
    recebedorNome: string,
    excecaoSemSinal: boolean,
    actorName: string
  ) => void;

  performReturn: (
    rentalId: string,
    conference: Array<{ lineId: string; okQty: number; brokenQty: number; lostQty: number }>,
    justificativaDanos: string,
    actorName: string
  ) => { totalDamagesCents: number };

  signRentalContract: (
    rentalId: string,
    assinaturaCliente: string,
    assinaturaEmpresa: string,
    actorName: string
  ) => void;

  applyAddendumUpdate: (input: {
    rentalId: string;
    diferencaCents: number;
    novaDataDevolucao?: string;
    novoLocalEvento?: string;
    addedItem?: {
      productId: string;
      codigo: string;
      nome: string;
      quantidade: number;
      valorUnitarioCents: number;
      valorReposicaoCents: number;
    };
    acao: string;
    detalhe: string;
    actorName: string;
  }) => void;

  resetDemoRentals: () => void;
}

export const useRentalsStore = create<RentalsStoreState>((set, get) => ({
  rentals: loadRentals(),

  createRental: (input, actorName) => {
    const now = new Date().toISOString();
    const numero = nextRentalNumber(get().rentals);
    const created: RentalContract = {
      ...input,
      id: `loc-${generateId().slice(0, 8)}`,
      numero,
      historico: [
        {
          id: `rh-${generateId().slice(0, 6)}`,
          dataHora: nowStamp(),
          usuario: actorName,
          acao: 'Locação criada',
          detalhe: `${input.itens.length} item(ns) · total ${(input.totalCents / 100).toFixed(2).replace('.', ',')}`,
        },
      ],
      criadoEm: now,
      atualizadoEm: now,
      demonstracao: false,
    };

    set((state) => {
      const rentals = [created, ...state.rentals];
      saveRentals(rentals);
      return { rentals };
    });
    return created;
  },

  duplicateRental: (id, actorName) => {
    const orig = get().rentals.find((r) => r.id === id);
    if (!orig) return null;
    const now = new Date().toISOString();
    const copy: RentalContract = {
      ...orig,
      id: `loc-${generateId().slice(0, 8)}`,
      numero: nextRentalNumber(get().rentals),
      status: 'aguardando_sinal',
      statusPagamento: 'pendente',
      valorPagoCents: 0,
      saldoCents: orig.totalCents - orig.cobrancaDanosCents,
      cobrancaDanosCents: 0,
      contratoAssinado: false,
      assinaturaCliente: undefined,
      assinaturaEmpresa: undefined,
      dataAssinatura: undefined,
      pagamentos: [],
      itens: orig.itens.map((i) => ({
        ...i,
        id: `li-${generateId().slice(0, 6)}`,
        checkedOutQty: 0,
        returnedOkQty: 0,
        returnedBrokenQty: 0,
        returnedLostQty: 0,
      })),
      historico: [
        {
          id: `rh-${generateId().slice(0, 6)}`,
          dataHora: nowStamp(),
          usuario: actorName,
          acao: 'Evento repetido (duplicada)',
          detalhe: `Cópia de ${orig.numero}`,
        },
      ],
      criadoEm: now,
      atualizadoEm: now,
      demonstracao: false,
    };
    set((state) => {
      const rentals = [copy, ...state.rentals];
      saveRentals(rentals);
      return { rentals };
    });
    return copy;
  },

  advanceStatus: (id, nextStatus, actorName, note) => {
    set((state) => {
      const rentals = state.rentals.map((r) =>
        r.id !== id
          ? r
          : {
              ...r,
              status: nextStatus,
              historico: [
                {
                  id: `rh-${generateId().slice(0, 6)}`,
                  dataHora: nowStamp(),
                  usuario: actorName,
                  acao: `Status → ${nextStatus}`,
                  detalhe: note || 'Atualização de etapa',
                },
                ...r.historico,
              ],
              atualizadoEm: new Date().toISOString(),
            }
      );
      saveRentals(rentals);
      return { rentals };
    });
  },

  recordPayment: (rentalId, entries, actorName) => {
    if (!entries.length) return;
    set((state) => {
      const rentals = state.rentals.map((r) => {
        if (r.id !== rentalId) return r;
        const added: PaymentEntry[] = entries.map((e) => ({
          ...e,
          id: `pg-${generateId().slice(0, 8)}`,
        }));
        const allPayments = [...r.pagamentos, ...added];
        const pagoLocacao = allPayments
          .filter((p) => p.objetivo !== 'caucao')
          .reduce((sum, p) => sum + p.valorCents, 0);
        const saldo = Math.max(0, r.totalCents - pagoLocacao);

        let statusPagamento: RentalContract['statusPagamento'] = 'parcial';
        if (saldo === 0) statusPagamento = 'pago';
        else if (pagoLocacao >= r.sinalSugeridoCents) statusPagamento = 'sinal_pago';
        else if (pagoLocacao === 0) statusPagamento = 'pendente';

        const nextStatus =
          r.status === 'aguardando_sinal' && (statusPagamento === 'sinal_pago' || statusPagamento === 'pago')
            ? ('confirmada' as const)
            : r.status;

        return {
          ...r,
          pagamentos: allPayments,
          valorPagoCents: pagoLocacao,
          saldoCents: saldo,
          statusPagamento,
          status: nextStatus,
          historico: [
            {
              id: `rh-${generateId().slice(0, 6)}`,
              dataHora: nowStamp(),
              usuario: actorName,
              acao: 'Pagamento recebido',
              detalhe: `${added.map((a) => a.metodo.toUpperCase()).join(' + ')} · ${(added.reduce((s, a) => s + a.valorCents, 0) / 100).toFixed(2).replace('.', ',')}`,
            },
            ...r.historico,
          ],
          atualizadoEm: new Date().toISOString(),
        };
      });
      saveRentals(rentals);
      return { rentals };
    });
  },

  performCheckout: (rentalId, recebedorNome, excecaoSemSinal, actorName) => {
    set((state) => {
      const rentals = state.rentals.map((r) =>
        r.id !== rentalId
          ? r
          : {
              ...r,
              status: 'na_rua' as const,
              itens: r.itens.map((i) => ({ ...i, checkedOutQty: i.quantidade })),
              historico: [
                {
                  id: `rh-${generateId().slice(0, 6)}`,
                  dataHora: nowStamp(),
                  usuario: actorName,
                  acao: 'Saída / entrega realizada',
                  detalhe: `Recebido por ${recebedorNome}${excecaoSemSinal ? ' (liberação excepcional sem sinal/assinatura)' : ''}`,
                },
                ...r.historico,
              ],
              atualizadoEm: new Date().toISOString(),
            }
      );
      saveRentals(rentals);
      return { rentals };
    });
  },

  performReturn: (rentalId, conference, justificativaDanos, actorName) => {
    const rental = get().rentals.find((r) => r.id === rentalId);
    if (!rental) return { totalDamagesCents: 0 };

    let totalDamagesCents = 0;
    const updatedItems = rental.itens.map((line) => {
      const conf = conference.find((c) => c.lineId === line.id);
      if (!conf) return line;

      const broken = Math.max(0, conf.brokenQty);
      const lost = Math.max(0, conf.lostQty);
      const ok = Math.max(0, conf.okQty);

      if (line.tipo === 'produto') {
        totalDamagesCents += (broken + lost) * line.valorReposicaoCents;
        // Envia peças quebradas para manutenção e devolvidas OK para higienização!
        if (broken > 0) {
          useStockStore.getState().sendToMaintenance(
            {
              productId: line.productId,
              produtoNome: line.nome,
              quantidade: broken,
              tipo: 'conserto',
              responsavel: 'Oficina pós-devolução',
              prazo: rental.dataDevolucaoPrevista,
              custoCents: 0,
              observacao: `Avaria na devolução de ${rental.numero}`,
            },
            actorName
          );
        }
        if (lost > 0) {
          useCatalogStore
            .getState()
            .adjustStock(line.productId, -lost, `Perda na locação ${rental.numero}`, 'perda', actorName);
        }
      }

      return {
        ...line,
        returnedOkQty: ok,
        returnedBrokenQty: broken,
        returnedLostQty: lost,
      };
    });

    const fin = computeRentalFinancials({
      itens: updatedItems,
      descontoCents: rental.descontoCents,
      freteCents: rental.freteCents,
      montagemCents: rental.montagemCents,
      taxaUrgenciaCents: rental.taxaUrgenciaCents,
      caucaoCents: rental.caucaoCents,
      cobrancaDanosCents: rental.cobrancaDanosCents + totalDamagesCents,
      sinalPercent: rental.sinalPercent,
      valorPagoCents: rental.valorPagoCents,
    });

    const nextStatus: RentalStatus = fin.saldoCents === 0 ? 'finalizada' : 'devolvida';

    set((state) => {
      const rentals = state.rentals.map((r) =>
        r.id !== rentalId
          ? r
          : {
              ...r,
              itens: updatedItems,
              cobrancaDanosCents: r.cobrancaDanosCents + totalDamagesCents,
              totalCents: fin.totalCents,
              saldoCents: fin.saldoCents,
              status: nextStatus,
              statusPagamento: fin.saldoCents === 0 ? ('pago' as const) : ('parcial' as const),
              historico: [
                {
                  id: `rh-${generateId().slice(0, 6)}`,
                  dataHora: nowStamp(),
                  usuario: actorName,
                  acao: 'Devolução conferida',
                  detalhe:
                    totalDamagesCents > 0
                      ? `Cobrança de reposição: R$ ${(totalDamagesCents / 100).toFixed(2).replace('.', ',')} (${justificativaDanos || 'item danificado/perdido'})`
                      : 'Todos os itens devolvidos em perfeito estado.',
                },
                ...r.historico,
              ],
              atualizadoEm: new Date().toISOString(),
            }
      );
      saveRentals(rentals);
      return { rentals };
    });

    return { totalDamagesCents };
  },

  signRentalContract: (rentalId, assinaturaCliente, assinaturaEmpresa, actorName) => {
    const hash = Math.random().toString(16).slice(2, 10) + Math.random().toString(16).slice(2, 10);
    set((state) => {
      const rentals = state.rentals.map((r) =>
        r.id !== rentalId
          ? r
          : {
              ...r,
              contratoAssinado: true,
              assinaturaCliente,
              assinaturaEmpresa,
              dataAssinatura: new Date().toISOString(),
              hashContrato: hash,
              historico: [
                {
                  id: `rh-${generateId().slice(0, 6)}`,
                  dataHora: nowStamp(),
                  usuario: actorName,
                  acao: 'Contrato assinado eletronicamente',
                  detalhe: `Hash de integridade: ${hash}`,
                },
                ...r.historico,
              ],
              atualizadoEm: new Date().toISOString(),
            }
      );
      saveRentals(rentals);
      return { rentals };
    });
  },

  applyAddendumUpdate: (input) => {
    set((state) => {
      const rentals = state.rentals.map((r) => {
        if (r.id !== input.rentalId) return r;
        const nextTotal = Math.max(0, r.totalCents + input.diferencaCents);
        const nextSaldo = Math.max(0, nextTotal - r.valorPagoCents);
        let nextItens = r.itens;
        if (input.addedItem && input.addedItem.quantidade > 0) {
          const existingIdx = r.itens.findIndex(
            (i) => i.productId === input.addedItem!.productId
          );
          if (existingIdx >= 0) {
            nextItens = r.itens.map((item, idx) =>
              idx === existingIdx
                ? { ...item, quantidade: item.quantidade + input.addedItem!.quantidade }
                : item
            );
          } else {
            nextItens = [
              ...r.itens,
              {
                id: `li-${generateId().slice(0, 6)}`,
                productId: input.addedItem.productId,
                codigo: input.addedItem.codigo,
                nome: input.addedItem.nome,
                tipo: 'produto',
                quantidade: input.addedItem.quantidade,
                valorUnitarioCents: input.addedItem.valorUnitarioCents,
                valorReposicaoCents: input.addedItem.valorReposicaoCents,
                observacao: `Incluído via ${input.acao}`,
                checkedOutQty: 0,
                returnedOkQty: 0,
                returnedBrokenQty: 0,
                returnedLostQty: 0,
              },
            ];
          }
        }
        return {
          ...r,
          itens: nextItens,
          totalCents: nextTotal,
          saldoCents: nextSaldo,
          dataDevolucaoPrevista: input.novaDataDevolucao ?? r.dataDevolucaoPrevista,
          localEvento: input.novoLocalEvento ?? r.localEvento,
          historico: [
            {
              id: `rh-${generateId().slice(0, 6)}`,
              dataHora: nowStamp(),
              usuario: input.actorName,
              acao: input.acao,
              detalhe: input.detalhe,
            },
            ...r.historico,
          ],
          atualizadoEm: new Date().toISOString(),
        };
      });
      saveRentals(rentals);
      return { rentals };
    });
  },

  resetDemoRentals: () => {
    saveRentals(DEFAULT_RENTALS);
    set({ rentals: DEFAULT_RENTALS });
  },
}));
