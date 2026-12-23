import React, { useMemo, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  CreditCard,
  FileText,
  Lock,
  PackageCheck,
  Zap,
} from 'lucide-react';
import {
  ZincButton,
  ZincCard,
  ZincPagination,
  ZincStatusTag,
  ZincTabs,
} from '../../shared/ui';
import { formatBRL } from '../../shared/utils/money';
import { useAccessStore } from '../acesso/accessStore';
import { PAYMENT_STATUS_META, RENTAL_STATUS_META } from './defaults';
import { computeQuantityLockInfo } from './rentalPricing';
import { CANCELABLE_RENTAL_STATUSES, useRentalsStore } from './rentalsStore';
import { NewRentalWizard } from './NewRentalWizard';
import { PaymentPanelModal } from './PaymentPanelModal';
import { RentalOperationsModal } from './RentalOperationsModal';
import { CancelRentalModal } from './CancelRentalModal';
import { ContractPrintPreviewModal } from '../contratos/ContractPrintPreviewModal';
import { isContractLocked, useContractsStore } from '../contratos/contractsStore';
import { useFinanceStore } from '../financeiro/financeStore';
import { AdvancedRentalsPanel } from './advanced/AdvancedRentalsPanel';
import type { RentalContract } from './types';

const RENTAL_TABS = ['Nova locação', 'Em andamento', 'Na rua', 'Aditivos', 'Histórico'];

export const RentalsView: React.FC<{
  actorName: string;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ actorName, onNotify }) => {
  const rentalRules = useAccessStore((s) => s.rentalRules);
  const rentals = useRentalsStore((s) => s.rentals);
  const duplicateRental = useRentalsStore((s) => s.duplicateRental);
  const recordPayment = useRentalsStore((s) => s.recordPayment);
  const performCheckout = useRentalsStore((s) => s.performCheckout);
  const performReturn = useRentalsStore((s) => s.performReturn);
  const cancelRental = useRentalsStore((s) => s.cancelRental);

  const [activeTab, setActiveTab] = useState('Em andamento');
  const [quickCounter, setQuickCounter] = useState(false);
  const [page, setPage] = useState(1);

  const [payTarget, setPayTarget] = useState<RentalContract | null>(null);
  const [opMode, setOpMode] = useState<'saida' | 'devolucao' | null>(null);
  const [opTarget, setOpTarget] = useState<RentalContract | null>(null);
  const [contractTarget, setContractTarget] = useState<RentalContract | null>(null);
  const [cancelTarget, setCancelTarget] = useState<RentalContract | null>(null);
  const contracts = useContractsStore((s) => s.contracts);

  const list = useMemo(() => {
    if (activeTab === 'Em andamento') {
      return rentals.filter((r) =>
        ['rascunho', 'aguardando_sinal', 'confirmada', 'em_separacao', 'pronta'].includes(r.status)
      );
    }
    if (activeTab === 'Na rua') {
      return rentals.filter((r) => ['na_rua', 'em_evento', 'aguardando_devolucao'].includes(r.status));
    }
    if (activeTab === 'Histórico') {
      return rentals.filter((r) => ['devolvida', 'finalizada', 'cancelada'].includes(r.status));
    }
    return rentals;
  }, [rentals, activeTab]);

  const pageSize = 6;
  const totalPages = Math.max(1, Math.ceil(list.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paged = list.slice((safePage - 1) * pageSize, safePage * pageSize);

  return (
    <div className="w-full h-full flex flex-col gap-3 p-[1.15rem] min-h-0 overflow-hidden bg-[#F1F5FC]">
      <div className="flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-[#FCE7F3] border border-[#FBCFE8] flex items-center justify-center shrink-0">
            <FileText className="w-5 h-5 text-[#B0185A]" />
          </div>
          <div className="min-w-0">
            <h1 className="text-[1.2rem] font-bold text-[#0E1A3B] truncate">Locação (Contrato)</h1>
            <p className="text-[0.76rem] text-[#526082] truncate">
              Núcleo operacional de valor único: assistente, bloqueio de datas, pagamentos, saída e devolução.
            </p>
          </div>
        </div>

        <ZincButton
          size="sm"
          variant="gold"
          className="zinc-no-print"
          onClick={() => {
            setQuickCounter(true);
            setActiveTab('Nova locação');
          }}
        >
          <Zap className="w-3.5 h-3.5" />
          Locação rápida balcão
        </ZincButton>
      </div>

      <div className="shrink-0 zinc-no-print">
        <ZincTabs
          tabs={RENTAL_TABS}
          activeTab={activeTab}
          onChange={(t) => {
            if (t !== 'Nova locação') setQuickCounter(false);
            setActiveTab(t);
            setPage(1);
          }}
        />
      </div>

      {activeTab === 'Nova locação' && (
        <NewRentalWizard
          actorName={actorName}
          quickCounterMode={quickCounter}
          onFinished={() => {
            setQuickCounter(false);
            setActiveTab('Em andamento');
          }}
          onNotify={onNotify}
        />
      )}

      {activeTab === 'Aditivos' && (
        <AdvancedRentalsPanel actorName={actorName} onNotify={onNotify} />
      )}

      {(activeTab === 'Em andamento' || activeTab === 'Na rua' || activeTab === 'Histórico') && (
        <ZincCard className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <div className="flex-1 min-h-0 overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#DCE3F2] bg-[#F5F8FE] text-[0.7rem] font-bold uppercase text-[#526082]">
                  <th className="py-2.5 px-4">Contrato / Cliente</th>
                  <th className="py-2.5 px-2">Período</th>
                  <th className="py-2.5 px-2 text-right">Total / Saldo</th>
                  <th className="py-2.5 px-2 text-center">Status</th>
                  <th className="py-2.5 px-2 text-center">Pagamento</th>
                  <th className="py-2.5 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5FC] text-[0.78rem]">
                {paged.map((r) => {
                  const st = RENTAL_STATUS_META[r.status];
                  const pg = PAYMENT_STATUS_META[r.statusPagamento];
                  return (
                    <tr key={r.id} className="hover:bg-[#F5F8FE]">
                      <td className="py-2.5 px-4">
                        <p className="font-bold text-[#0E1A3B]">
                          {r.numero} · {r.clienteNome}
                        </p>
                        <p className="text-[0.68rem] text-[#526082]">
                          {r.eventoTipo} · {r.itens.length} item(ns){' '}
                          {r.contratoAssinado ? '· Assinado ✓' : '· Sem assinatura'}
                        </p>
                      </td>
                      <td className="py-2.5 px-2 text-[0.73rem] zinc-tabular text-[#2E3D66]">
                        <p>
                          {r.dataRetirada.split('-').reverse().join('/')} →{' '}
                          {r.dataDevolucaoPrevista.split('-').reverse().join('/')}
                        </p>
                        {['rascunho', 'orcamento', 'aguardando_sinal', 'confirmada', 'em_separacao'].includes(r.status) && (() => {
                          const lockInfo = computeQuantityLockInfo(
                            r.dataEvento,
                            rentalRules.fechamentoQuantidadesDias
                          );
                          if (!lockInfo) return null;
                          const shortDate = lockInfo.deadlineIso.slice(5).split('-').reverse().join('/');
                          const cls =
                            lockInfo.state === 'vencida'
                              ? 'text-[#B91C1C] font-semibold'
                              : lockInfo.state === 'urgente'
                                ? 'text-[#B45309] font-semibold'
                                : 'text-[#7C88A8]';
                          return (
                            <p className={`text-[0.65rem] ${cls}`}>
                              Fech. qtd: {shortDate}
                              {lockInfo.state === 'vencida' ? ' (vencido)' : lockInfo.state === 'urgente' ? ' (próximo)' : ''}
                            </p>
                          );
                        })()}
                      </td>
                      <td className="py-2.5 px-2 text-right zinc-tabular">
                        <p className="font-bold text-[#0E1A3B]">{formatBRL(r.totalCents)}</p>
                        <p className="text-[0.68rem] text-[#526082]">Saldo: {formatBRL(r.saldoCents)}</p>
                      </td>
                      <td className="py-2.5 px-2 text-center">
                        <ZincStatusTag label={st.label} bg={st.bg} color={st.color} />
                      </td>
                      <td className="py-2.5 px-2 text-center">
                        <ZincStatusTag label={pg.label} bg={pg.bg} color={pg.color} />
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <ZincButton
                            size="sm"
                            variant="secondary"
                            onClick={() => setContractTarget(r)}
                            title="Gerar, visualizar, imprimir ou assinar contrato"
                          >
                            {(() => {
                              const linked = contracts.find(
                                (c) => c.rentalId === r.id && c.status !== 'cancelado'
                              );
                              return linked && isContractLocked(linked) ? (
                                <Lock className="w-3.5 h-3.5 text-[#15803D]" />
                              ) : (
                                <FileText className="w-3.5 h-3.5 text-[#163BB8]" />
                              );
                            })()}
                            Contrato
                          </ZincButton>
                          {r.saldoCents > 0 && r.status !== 'cancelada' && (
                            <ZincButton size="sm" variant="secondary" onClick={() => setPayTarget(r)}>
                              <CreditCard className="w-3.5 h-3.5" />
                              Receber
                            </ZincButton>
                          )}
                          {['aguardando_sinal', 'confirmada', 'em_separacao', 'pronta'].includes(r.status) && (
                            <ZincButton
                              size="sm"
                              onClick={() => {
                                setOpTarget(r);
                                setOpMode('saida');
                              }}
                            >
                              <PackageCheck className="w-3.5 h-3.5" />
                              Saída
                            </ZincButton>
                          )}
                          {['na_rua', 'em_evento', 'aguardando_devolucao'].includes(r.status) && (
                            <ZincButton
                              size="sm"
                              variant="gold"
                              onClick={() => {
                                setOpTarget(r);
                                setOpMode('devolucao');
                              }}
                            >
                              <ClipboardCheck className="w-3.5 h-3.5" />
                              Devolver
                            </ZincButton>
                          )}
                          {CANCELABLE_RENTAL_STATUSES.includes(r.status) && (
                            <button
                              type="button"
                              onClick={() => setCancelTarget(r)}
                              className="p-1.5 rounded-lg text-[#B91C1C] hover:bg-[#FEE2E2] cursor-pointer"
                              title="Cancelar locação"
                            >
                              <Ban className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              try {
                                const copy = duplicateRental(r.id, actorName);
                                if (copy) onNotify(`Evento repetido como ${copy.numero}!`, 'success');
                              } catch (err) {
                                onNotify(
                                  err instanceof Error
                                    ? err.message
                                    : 'Não foi possível duplicar a locação.',
                                  'warning'
                                );
                              }
                            }}
                            className="p-1.5 rounded-lg text-[#526082] hover:bg-[#F1F5FC] cursor-pointer"
                            title="Repetir evento (duplicar)"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {paged.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-[0.8rem] text-[#7C88A8]">
                      <CheckCircle2 className="w-6 h-6 mx-auto mb-1 text-[#CBD5E1]" />
                      Nenhuma locação nesta aba.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          <div className="px-4 py-2.5 border-t border-[#DCE3F2] bg-[#F5F8FE] shrink-0">
            <ZincPagination
              page={safePage}
              totalPages={totalPages}
              totalItems={list.length}
              onChange={setPage}
            />
          </div>
        </ZincCard>
      )}

      {payTarget && (
        <PaymentPanelModal
          open={Boolean(payTarget)}
          referenceCode={payTarget.numero}
          suggestedAmountCents={payTarget.saldoCents}
          maxAmountCents={payTarget.saldoCents}
          caucaoSuggestedCents={payTarget.caucaoCents}
          onClose={() => setPayTarget(null)}
          onConfirm={(entries) => {
            try {
              recordPayment(payTarget.id, entries, actorName);
              onNotify(`Pagamento registrado em ${payTarget.numero}!`, 'success');
              return true;
            } catch (err) {
              onNotify(
                err instanceof Error
                  ? err.message
                  : 'Não foi possível registrar o pagamento.',
                'warning'
              );
              return false;
            }
          }}
          onNotify={onNotify}
        />
      )}

      <RentalOperationsModal
        mode={opMode}
        rental={opTarget}
        onClose={() => {
          setOpMode(null);
          setOpTarget(null);
        }}
        onCheckout={(recebedor, excecao) => {
          if (!opTarget) return false;
          try {
            performCheckout(opTarget.id, recebedor, excecao, actorName);
            onNotify(`Saída liberada! ${opTarget.numero} agora está NA RUA.`, 'success');
            return true;
          } catch (err) {
            onNotify(
              err instanceof Error ? err.message : 'Não foi possível liberar a saída.',
              'warning'
            );
            return false;
          }
        }}
        onReturn={(conference, justificativa, options) => {
          if (!opTarget) return;
          const res = performReturn(opTarget.id, conference, justificativa, actorName, options);
          if (!res.ok) {
            onNotify(res.error || 'Não foi possível concluir a devolução.', 'warning');
            return;
          }
          onNotify(
            res.totalDamagesCents > 0
              ? `Devolução concluída com cobrança de reposição: ${formatBRL(res.totalDamagesCents)}.`
              : `Devolução de ${opTarget.numero} concluída sem avarias!`,
            res.totalDamagesCents > 0 ? 'warning' : 'success'
          );
        }}
      />

      <ContractPrintPreviewModal
        open={Boolean(contractTarget)}
        rental={contractTarget}
        actorName={actorName}
        onClose={() => setContractTarget(null)}
        onNotify={onNotify}
      />

      <CancelRentalModal
        rental={cancelTarget}
        onClose={() => setCancelTarget(null)}
        onConfirm={(motivo) => {
          if (!cancelTarget) return;
          const target = cancelTarget;
          const res = cancelRental(target.id, motivo, actorName);
          if (!res.ok) {
            onNotify(res.error || 'Não foi possível cancelar a locação.', 'warning');
            return;
          }
          useContractsStore
            .getState()
            .cancelContractsByRentalId(target.id, motivo, actorName);
          useFinanceStore
            .getState()
            .releaseDepositsForCancelledRental(target.id, target.numero, actorName);
          if (res.summary && res.summary.reembolsoTotalCents > 0) {
            useFinanceStore.getState().createCancellationRefundPayable({
              rentalId: target.id,
              rentalNumero: target.numero,
              clienteNome: target.clienteNome,
              valorCents: res.summary.reembolsoTotalCents,
              motivo,
              actorName,
            });
          }
          setCancelTarget(null);
          const refundText =
            res.summary && res.summary.reembolsoTotalCents > 0
              ? ` Reembolso de ${formatBRL(res.summary.reembolsoTotalCents)} lançado em Contas a Pagar.`
              : '';
          onNotify(
            `Locação ${target.numero} cancelada e estoque liberado.${refundText}`,
            'success'
          );
        }}
      />
    </div>
  );
};
