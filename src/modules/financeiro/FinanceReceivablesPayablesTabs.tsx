import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  MessageCircle,
  Paperclip,
  Plus,
  Printer,
  RotateCcw,
  Search,
  ShieldAlert,
  Truck,
} from 'lucide-react';
import {
  ZincButton,
  ZincCard,
  ZincInput,
  ZincModal,
  ZincPagination,
  ZincSelect,
  ZincStatusTag,
} from '../../shared/ui';
import { todayLocal } from '../../shared/utils/dates';
import { formatBRL, parseBRLToCents } from '../../shared/utils/money';
import { resolveCompanyDisplayName } from '../../config/brand.config';
import { printCurrentViewWithTitle } from '../../shared/utils/printDocument';
import { useAccessStore } from '../acesso/accessStore';
import { useSensitivePermission } from '../acesso/permissions';
import { defaultWhatsAppProvider } from '../whatsapp/whatsappProvider';
import { useFinanceStore } from './financeStore';
import type {
  ComputedPayable,
  ComputedReceivable,
  CostCenter,
  FinancePaymentMethod,
  FinancialEntryStatus,
  PayableCategory,
  RecurrenceMode,
  Supplier,
} from './types';

function formatDateBr(iso: string): string {
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

const STATUS_STYLE: Record<FinancialEntryStatus, { label: string; bg: string; color: string }> = {
  a_vencer: { label: 'A vencer', bg: '#E8F0FE', color: '#1D4ED8' },
  vence_hoje: { label: 'Vence hoje', bg: '#FEF3C7', color: '#B45309' },
  atrasado: { label: 'Atrasado', bg: '#FEE2E2', color: '#B91C1C' },
  pago: { label: 'Pago', bg: '#E7F8EE', color: '#15803D' },
  estornado: { label: 'Estornado', bg: '#F1F5FC', color: '#526082' },
};

/* ==========================================================================
   CONTAS A RECEBER
   ========================================================================== */
export const FinanceReceivablesTab: React.FC<{
  receivables: ComputedReceivable[];
  actorName: string;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ receivables, actorName, onNotify }) => {
  const company = useAccessStore((s) => s.company);
  const printHeader = useAccessStore((s) => s.printHeader);
  const printFooter = useAccessStore((s) => s.printFooter);
  const {
    accounts,
    receiveReceivable,
    refundReceivable,
    createManualReceivables,
  } = useFinanceStore();

  const [statusFilter, setStatusFilter] = useState<'todos' | FinancialEntryStatus>('todos');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  // Modal receber pagamento
  const [payingTarget, setPayingTarget] = useState<ComputedReceivable | null>(null);
  const [payValueText, setPayValueText] = useState('');
  const [payMethod, setPayMethod] = useState<FinancePaymentMethod>('pix');
  const [payAccountId, setPayAccountId] = useState(accounts[1]?.id ?? accounts[0]?.id ?? 'acc-banco');
  const canForgiveLateFees = useSensitivePermission('perdoarAtrasoOuDano');
  const [payProof, setPayProof] = useState('');
  const [waiveLateFees, setWaiveLateFees] = useState(false);

  // Modal nova conta manual
  const [newOpen, setNewOpen] = useState(false);
  const [newClient, setNewClient] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newTotal, setNewTotal] = useState('500,00');
  const [newParcelas, setNewParcelas] = useState(1);
  const [newDue, setNewDue] = useState(todayLocal());

  // Modal recibo PDF/impressão
  const [receiptTarget, setReceiptTarget] = useState<ComputedReceivable | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return receivables.filter((r) => {
      if (statusFilter !== 'todos' && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.codigo.toLowerCase().includes(q) ||
        r.clienteNome.toLowerCase().includes(q) ||
        r.descricao.toLowerCase().includes(q)
      );
    });
  }, [receivables, statusFilter, search]);

  const pageSize = 6;
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  const openReceiveModal = (item: ComputedReceivable) => {
    setPayingTarget(item);
    setPayValueText((item.saldoAbertoCents / 100).toFixed(2).replace('.', ','));
    setPayMethod('pix');
    setPayProof('');
  };

  const companyDisplayName = resolveCompanyDisplayName(company.nomeFantasia);

  const buildReminderMsg = (item: ComputedReceivable) =>
    `Olá ${item.clienteNome}! Passando para lembrar do pagamento referente a ${item.descricao} (${item.codigo}), vencimento ${formatDateBr(item.vencimento)}, no valor de ${formatBRL(item.saldoAbertoCents)}. Qualquer dúvida estamos à disposição! — ${companyDisplayName}`;

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
      <ZincCard className="p-3.5 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-1.5 flex-wrap">
          {(['todos', 'a_vencer', 'vence_hoje', 'atrasado', 'pago', 'estornado'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => {
                setStatusFilter(st);
                setPage(1);
              }}
              className={`px-3 py-1 rounded-lg text-[0.74rem] font-semibold cursor-pointer ${
                statusFilter === st
                  ? 'bg-[#163BB8] text-white'
                  : 'bg-[#F1F5FC] text-[#2E3D66] hover:bg-[#E7E4F8]'
              }`}
            >
              {st === 'todos' ? 'Todos' : STATUS_STYLE[st].label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="relative w-60">
            <Search className="w-3.5 h-3.5 text-[#7C88A8] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Buscar cliente ou contrato..."
              className="w-full rounded-lg border border-[#CED8EC] pl-8 pr-3 py-1.5 text-[0.76rem]"
            />
          </div>
          <ZincButton size="sm" onClick={() => setNewOpen(true)}>
            <Plus className="w-3.5 h-3.5" />
            Nova cobrança
          </ZincButton>
        </div>
      </ZincCard>

      <ZincCard className="flex-1 min-h-0 p-4 flex flex-col justify-between gap-2 overflow-hidden">
        <div className="flex-1 min-h-0 overflow-hidden">
          <table className="w-full text-left text-[0.76rem]">
            <thead>
              <tr className="border-b border-[#DCE3F2] text-[#526082]">
                <th className="py-2">Código / Origem</th>
                <th className="py-2">Cliente &amp; Descrição</th>
                <th className="py-2">Vencimento</th>
                <th className="py-2 text-right">Valor</th>
                <th className="py-2 text-right">Em aberto</th>
                <th className="py-2">Status</th>
                <th className="py-2 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5FC]">
              {paged.map((item) => {
                const st = STATUS_STYLE[item.status];
                return (
                  <tr key={item.id}>
                    <td className="py-2.5">
                      <span className="font-mono font-bold text-[#163BB8] block">{item.codigo}</span>
                      <span className="text-[0.66rem] text-[#526082]">
                        Parc. {item.parcelaAtual}/{item.totalParcelas}
                      </span>
                    </td>
                    <td className="py-2.5">
                      <p className="font-bold text-[#0E1A3B] truncate max-w-[16rem]">{item.clienteNome}</p>
                      <p className="text-[0.68rem] text-[#526082] truncate max-w-[16rem]">{item.descricao}</p>
                    </td>
                    <td className="py-2.5 zinc-tabular text-[#0E1A3B]">
                      {formatDateBr(item.vencimento)}
                      {item.diasAtraso > 0 && (
                        <span className="block text-[0.66rem] font-semibold text-[#B91C1C]">
                          {item.diasAtraso} dia(s) atraso
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 text-right zinc-tabular text-[#526082]">
                      {formatBRL(item.valorOriginalCents)}
                      {(item.jurosCents > 0 || item.multaCents > 0) && (
                        <span className="block text-[0.65rem] text-[#B91C1C]">
                          +{formatBRL(item.jurosCents + item.multaCents)} enc.
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 text-right zinc-tabular font-bold text-[#0E1A3B]">
                      {formatBRL(item.saldoAbertoCents)}
                    </td>
                    <td className="py-2.5">
                      <ZincStatusTag label={st.label} bg={st.bg} color={st.color} />
                    </td>
                    <td className="py-2.5">
                      <div className="flex items-center justify-end gap-1">
                        {item.status !== 'pago' && item.status !== 'estornado' && (
                          <>
                            <ZincButton size="sm" onClick={() => openReceiveModal(item)}>
                              Receber
                            </ZincButton>
                            {item.clienteTelefone ? (
                              <a
                                href={defaultWhatsAppProvider.buildSendUrl(
                                  item.clienteTelefone,
                                  buildReminderMsg(item)
                                )}
                                target="_blank"
                                rel="noopener noreferrer"
                                onClick={() =>
                                  onNotify(
                                    `Lembrete de cobrança aberto para ${item.clienteNome}!`,
                                    'success'
                                  )
                                }
                                title="Enviar lembrete de cobrança no WhatsApp"
                                className="p-1.5 rounded-lg bg-[#E7F8EE] text-[#15803D] hover:bg-[#DCFCE7] inline-flex items-center justify-center"
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                              </a>
                            ) : (
                              <button
                                type="button"
                                onClick={() => {
                                  void navigator.clipboard.writeText(buildReminderMsg(item)).catch(() => {});
                                  onNotify('Mensagem de cobrança copiada para enviar no WhatsApp!', 'info');
                                }}
                                title="Copiar mensagem de cobrança"
                                className="p-1.5 rounded-lg bg-[#E7F8EE] text-[#15803D] hover:bg-[#DCFCE7] cursor-pointer"
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </>
                        )}
                        {item.valorPagoCents > 0 && (
                          <button
                            type="button"
                            onClick={() => setReceiptTarget(item)}
                            title="Recibo em PDF / Impressão"
                            className="p-1.5 rounded-lg bg-[#E8EEFC] text-[#163BB8] hover:bg-[#D7E2FA] cursor-pointer"
                          >
                            <Printer className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {item.status !== 'estornado' && (
                          <button
                            type="button"
                            onClick={() => {
                              try {
                                refundReceivable(item.id, 'Estorno operacional', actorName);
                                onNotify(`${item.codigo} estornado com registro em auditoria.`, 'warning');
                              } catch (err) {
                                onNotify(
                                  err instanceof Error
                                    ? err.message
                                    : 'Não foi possível estornar o lançamento.',
                                  'warning'
                                );
                              }
                            }}
                            title="Estornar lançamento"
                            className="p-1.5 rounded-lg bg-[#F1F5FC] text-[#526082] hover:bg-[#FEE2E2] hover:text-[#B91C1C] cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="pt-2 border-t border-[#DCE3F2] shrink-0">
          <ZincPagination
            page={safePage}
            totalPages={totalPages}
            totalItems={filtered.length}
            onChange={setPage}
          />
        </div>
      </ZincCard>

      {/* Modal Baixa de Recebimento */}
      <ZincModal
        open={Boolean(payingTarget)}
        title="Receber pagamento"
        subtitle={payingTarget ? `${payingTarget.codigo} · ${payingTarget.clienteNome}` : ''}
        onClose={() => {
          setWaiveLateFees(false);
          setPayingTarget(null);
        }}
      >
        {payingTarget && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const cents = parseBRLToCents(payValueText) ?? 0;
              if (cents <= 0) {
                onNotify('Informe um valor válido maior que zero.', 'warning');
                return;
              }
              try {
                receiveReceivable({
                  receivable: payingTarget,
                  valorCents: cents,
                  metodo: payMethod,
                  contaId: payAccountId,
                  dataPagamento: todayLocal(),
                  comprovanteNome: payProof || undefined,
                  actorName,
                  waiveLateFees,
                });
                setWaiveLateFees(false);
                setPayingTarget(null);
                onNotify(`Recebimento de ${formatBRL(cents)} registrado com sucesso!`, 'success');
              } catch (err) {
                onNotify(
                  err instanceof Error ? err.message : 'Não foi possível registrar o recebimento.',
                  'warning'
                );
              }
            }}
            className="flex flex-col gap-3"
          >
            <div className="rounded-xl bg-[#F5F8FE] border border-[#DCE3F2] p-3 text-[0.76rem] flex justify-between">
              <span>Saldo atualizado (c/ multa e juros se aplicável):</span>
              <strong className="text-[#163BB8] zinc-tabular">{formatBRL(payingTarget.saldoAbertoCents)}</strong>
            </div>

            {payingTarget.multaCents + payingTarget.jurosCents > 0 && (
              <div className="rounded-xl bg-[#FEF3C7] border border-[#FDE68A] px-3 py-2 space-y-1 text-[0.74rem]">
                <label
                  className={`flex items-center gap-2 font-semibold text-[#92400E] ${
                    canForgiveLateFees ? 'cursor-pointer' : 'opacity-60 cursor-not-allowed'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={waiveLateFees && canForgiveLateFees}
                    disabled={!canForgiveLateFees}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setWaiveLateFees(checked);
                      const principalRemaining = Math.max(
                        0,
                        payingTarget.valorOriginalCents - payingTarget.valorPagoCents
                      );
                      setPayValueText(
                        ((checked ? principalRemaining : payingTarget.saldoAbertoCents) / 100)
                          .toFixed(2)
                          .replace('.', ',')
                      );
                    }}
                    className="accent-[#B45309]"
                  />
                  <span>
                    Perdoar multa/juros ({formatBRL(payingTarget.multaCents + payingTarget.jurosCents)})
                  </span>
                </label>
                {!canForgiveLateFees && (
                  <p className="text-[0.68rem] text-[#92400E]">
                    Seu perfil não possui autorização para perdoar multa ou juros de atraso.
                  </p>
                )}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <ZincInput
                label="Valor recebido (R$) — parcial ou total"
                value={payValueText}
                onChange={(e) => setPayValueText(e.target.value)}
                required
              />
              <ZincSelect
                label="Forma de pagamento"
                value={payMethod}
                onChange={(e) => setPayMethod(e.target.value as FinancePaymentMethod)}
                options={[
                  { value: 'pix', label: 'Pix' },
                  { value: 'dinheiro', label: 'Dinheiro' },
                  { value: 'debito', label: 'Cartão de débito' },
                  { value: 'credito', label: 'Cartão de crédito' },
                  { value: 'transferencia', label: 'Transferência bancária' },
                ]}
              />
            </div>

            <ZincSelect
              label="Conta de destino"
              value={payAccountId}
              onChange={(e) => setPayAccountId(e.target.value)}
              options={accounts.filter((a) => a.ativo).map((a) => ({ value: a.id, label: a.nome }))}
            />

            <label className="flex items-center justify-between gap-2 rounded-xl border border-dashed border-[#C7C1E5] px-3 py-2 text-[0.74rem] cursor-pointer">
              <span className="flex items-center gap-2 text-[#2E3D66]">
                <Paperclip className="w-3.5 h-3.5 text-[#163BB8]" />
                {payProof ? `Comprovante anexado: ${payProof}` : 'Anexar comprovante (opcional)'}
              </span>
              <input
                type="file"
                className="hidden"
                onChange={(e) => setPayProof(e.target.files?.[0]?.name ?? '')}
              />
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <ZincButton variant="outline" onClick={() => setPayingTarget(null)}>
                Cancelar
              </ZincButton>
              <ZincButton type="submit">
                <CheckCircle2 className="w-4 h-4" />
                Confirmar baixa
              </ZincButton>
            </div>
          </form>
        )}
      </ZincModal>

      {/* Modal Nova Cobrança Manual */}
      <ZincModal
        open={newOpen}
        title="Nova conta a receber"
        subtitle="Gere lançamentos avulsos ou parcelados com vencimento automático."
        onClose={() => setNewOpen(false)}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const totalCents = parseBRLToCents(newTotal) ?? 0;
            if (!newClient.trim() || totalCents <= 0) return;
            try {
              createManualReceivables({
                clienteNome: newClient.trim(),
                clienteTelefone: newPhone.trim(),
                descricao: newDesc.trim() || 'Cobrança avulsa',
                valorTotalCents: totalCents,
                parcelas: newParcelas,
                primeiroVencimento: newDue,
                jurosPercentMes: 2,
                multaPercent: 2,
                contaId: payAccountId,
                actorName,
              });
              setNewClient('');
              setNewPhone('');
              setNewDesc('');
              setNewOpen(false);
              onNotify('Cobrança lançada em Contas a receber!', 'success');
            } catch (err) {
              onNotify(
                err instanceof Error ? err.message : 'Não foi possível lançar a cobrança.',
                'warning'
              );
            }
          }}
          className="flex flex-col gap-3"
        >
          <div className="grid grid-cols-2 gap-3">
            <ZincInput label="Cliente" value={newClient} onChange={(e) => setNewClient(e.target.value)} required />
            <ZincInput label="Telefone (WhatsApp)" value={newPhone} onChange={(e) => setNewPhone(e.target.value)} />
          </div>
          <ZincInput label="Descrição" value={newDesc} onChange={(e) => setNewDesc(e.target.value)} required />
          <div className="grid grid-cols-3 gap-3">
            <ZincInput label="Valor total (R$)" value={newTotal} onChange={(e) => setNewTotal(e.target.value)} required />
            <ZincInput
              label="Parcelas"
              type="number"
              min={1}
              max={12}
              value={newParcelas}
              onChange={(e) => setNewParcelas(Math.max(1, Number(e.target.value)))}
            />
            <ZincInput label="1º vencimento" type="date" value={newDue} onChange={(e) => setNewDue(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <ZincButton variant="outline" onClick={() => setNewOpen(false)}>Cancelar</ZincButton>
            <ZincButton type="submit">Lançar parcelas</ZincButton>
          </div>
        </form>
      </ZincModal>

      {/* Modal Recibo PDF */}
      <ZincModal
        open={Boolean(receiptTarget)}
        title={`Recibo de Pagamento — ${companyDisplayName}`}
        subtitle={receiptTarget ? `Documento ${receiptTarget.codigo}` : ''}
        onClose={() => setReceiptTarget(null)}
        maxWidthClass="max-w-[44rem]"
        hideHeaderOnPrint
      >
        {receiptTarget && (
          <div className="flex flex-col gap-3 text-[0.82rem]">
            <article className="rounded-xl border border-[#DCE3F2] bg-white p-6 space-y-4 zinc-print-keep">
              <header className="flex items-start justify-between gap-4 border-b-2 border-[#163BB8] pb-3">
                <div>
                  <p className="font-serif text-[1.28rem] font-bold text-[#0E1A3B] leading-tight">
                    {companyDisplayName}
                  </p>
                  <p className="text-[0.72rem] text-[#526082]">
                    {[company.razaoSocial, company.documento].filter(Boolean).join(' · ')}
                  </p>
                  {(company.endereco || company.telefone) && (
                    <p className="text-[0.7rem] text-[#526082]">
                      {[company.endereco, company.telefone].filter(Boolean).join(' · ')}
                    </p>
                  )}
                  {printHeader.trim() && (
                    <p className="text-[0.7rem] text-[#163BB8] font-semibold mt-1 whitespace-pre-line">
                      {printHeader}
                    </p>
                  )}
                </div>
                <div className="text-right shrink-0">
                  <p className="text-[0.7rem] uppercase font-bold text-[#526082]">Recibo</p>
                  <p className="text-[0.95rem] font-bold text-[#163BB8] font-mono">
                    {receiptTarget.codigo}
                  </p>
                  <p className="text-[0.7rem] text-[#526082] zinc-tabular">
                    {formatDateBr(receiptTarget.dataPagamento ?? todayLocal())}
                  </p>
                </div>
              </header>

              <div className="rounded-xl bg-[#F5F8FE] border border-[#DCE3F2] px-4 py-3 flex items-center justify-between gap-4">
                <span className="text-[0.76rem] font-semibold text-[#526082]">
                  Valor recebido
                </span>
                <strong className="text-[1.35rem] font-extrabold text-[#163BB8] zinc-tabular">
                  {formatBRL(receiptTarget.valorPagoCents)}
                </strong>
              </div>

              <div className="space-y-2 text-[0.82rem] text-[#0E1A3B] leading-relaxed">
                <p>
                  <strong>Recebemos de:</strong> {receiptTarget.clienteNome}
                </p>
                <p>
                  <strong>Referente a:</strong> {receiptTarget.descricao} ({receiptTarget.codigo})
                </p>
                <p>
                  <strong>Forma de pagamento:</strong>{' '}
                  {(receiptTarget.formaPagamento ?? 'pix').toUpperCase()} em{' '}
                  {formatDateBr(receiptTarget.dataPagamento ?? todayLocal())}
                </p>
                {receiptTarget.comprovanteNome && (
                  <p className="text-[0.76rem] text-[#526082]">
                    <strong>Comprovante anexado:</strong> {receiptTarget.comprovanteNome}
                  </p>
                )}
              </div>

              <div className="pt-8 grid grid-cols-2 gap-8 text-center text-[0.74rem] text-[#526082]">
                <div>
                  <div className="border-t border-[#0E1A3B] pt-1 font-semibold text-[#0E1A3B]">
                    {companyDisplayName}
                  </div>
                  <span>Emitente / Assinatura</span>
                </div>
                <div>
                  <div className="border-t border-[#0E1A3B] pt-1 font-semibold text-[#0E1A3B]">
                    {receiptTarget.clienteNome}
                  </div>
                  <span>Pagador(a)</span>
                </div>
              </div>

              {printFooter.trim() && (
                <footer className="pt-2 border-t border-[#DCE3F2] text-center text-[0.68rem] text-[#526082] whitespace-pre-line">
                  {printFooter}
                </footer>
              )}
            </article>
            <div className="flex justify-end gap-2 zinc-no-print">
              <ZincButton variant="outline" onClick={() => setReceiptTarget(null)}>Fechar</ZincButton>
              <ZincButton
                onClick={() => {
                  printCurrentViewWithTitle(
                    `Recibo_${receiptTarget.codigo}_${receiptTarget.clienteNome}`,
                    'a4-portrait'
                  );
                  onNotify('Recibo enviado para impressão / Salvar como PDF!', 'success');
                }}
              >
                <Printer className="w-4 h-4" />
                Imprimir / Salvar PDF
              </ZincButton>
            </div>
          </div>
        )}
      </ZincModal>
    </div>
  );
};

/* ==========================================================================
   CAUÇÃO LIGADA À LOCAÇÃO
   ========================================================================== */
export const FinanceDepositsTab: React.FC<{
  actorName: string;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ actorName, onNotify }) => {
  const { deposits, accounts, registerDepositAction } = useFinanceStore();
  const [rentalNum, setRentalNum] = useState('LOC-2026-0160');
  const [clientName, setClientName] = useState('');
  const [valText, setValText] = useState('350,00');
  const [retainTargetId, setRetainTargetId] = useState<string | null>(null);
  const [retainAmount, setRetainAmount] = useState('100,00');
  const [retainReason, setRetainReason] = useState('Peça danificada na devolução');

  return (
    <div className="flex-1 min-h-0 grid grid-cols-[1fr_1.6fr] gap-3 overflow-hidden">
      <ZincCard className="p-4 flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 text-[#163BB8]" />
          <h3 className="text-[0.9rem] font-bold text-[#0E1A3B]">Registrar recebimento de caução</h3>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const cents = parseBRLToCents(valText) ?? 0;
            if (!clientName.trim() || cents <= 0) return;
            try {
              registerDepositAction({
                action: 'receber',
                rentalNumero: rentalNum.trim() || 'AVULSO',
                clienteNome: clientName.trim(),
                valorCents: cents,
                contaId: accounts[1]?.id ?? 'acc-banco',
                actorName,
              });
              setClientName('');
              onNotify('Caução registrada em custódia!', 'success');
            } catch (err) {
              onNotify(
                err instanceof Error ? err.message : 'Não foi possível registrar a caução.',
                'warning'
              );
            }
          }}
          className="flex flex-col gap-3"
        >
          <ZincInput label="Nº da Locação" value={rentalNum} onChange={(e) => setRentalNum(e.target.value)} />
          <ZincInput label="Cliente" value={clientName} onChange={(e) => setClientName(e.target.value)} required />
          <ZincInput label="Valor da caução (R$)" value={valText} onChange={(e) => setValText(e.target.value)} required />
          <ZincButton type="submit">Registrar caução recebida</ZincButton>
        </form>
      </ZincCard>

      <ZincCard className="p-4 flex flex-col gap-2 min-h-0 overflow-hidden">
        <h3 className="text-[0.9rem] font-bold text-[#0E1A3B] shrink-0">Cauções registradas</h3>
        <div className="flex-1 min-h-0 overflow-y-auto space-y-2">
          {deposits.map((dep) => (
            <div key={dep.id} className="p-3 rounded-xl border border-[#DCE3F2] bg-[#F5F8FE] flex items-center justify-between gap-3 text-[0.76rem]">
              <div className="min-w-0">
                <p className="font-bold text-[#0E1A3B]">
                  {dep.rentalNumero} · {dep.clienteNome}
                </p>
                <p className="text-[#526082]">
                  Recebido {formatBRL(dep.valorCents)} em {formatDateBr(dep.dataRecebimento)}
                  {dep.motivoRetencao ? ` · Retido ${formatBRL(dep.valorRetidoCents)}: ${dep.motivoRetencao}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <ZincStatusTag
                  label={
                    dep.status === 'retido'
                      ? 'Em custódia'
                      : dep.status === 'devolvido'
                      ? 'Devolvido'
                      : 'Retido'
                  }
                  bg={dep.status === 'devolvido' ? '#E7F8EE' : dep.status === 'retido' ? '#FEF3C7' : '#FEE2E2'}
                  color={dep.status === 'devolvido' ? '#15803D' : dep.status === 'retido' ? '#B45309' : '#B91C1C'}
                />
                {dep.status === 'retido' && (
                  <>
                    <ZincButton
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        try {
                          registerDepositAction({
                            action: 'devolver',
                            depositId: dep.id,
                            valorCents: dep.valorCents,
                            contaId: dep.contaId,
                            actorName,
                          });
                          onNotify(`Caução de ${dep.clienteNome} devolvida integralmente!`, 'success');
                        } catch (err) {
                          onNotify(
                            err instanceof Error
                              ? err.message
                              : 'Não foi possível devolver a caução.',
                            'warning'
                          );
                        }
                      }}
                    >
                      Devolver
                    </ZincButton>
                    <ZincButton
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setRetainTargetId(dep.id);
                        setRetainAmount((dep.valorCents / 100).toFixed(2).replace('.', ','));
                      }}
                    >
                      Reter
                    </ZincButton>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      </ZincCard>

      <ZincModal
        open={Boolean(retainTargetId)}
        title="Reter caução com motivo"
        onClose={() => setRetainTargetId(null)}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!retainTargetId) return;
            const cents = parseBRLToCents(retainAmount) ?? 0;
            const dep = deposits.find((d) => d.id === retainTargetId);
            if (!dep) return;
            try {
              registerDepositAction({
                action: cents >= dep.valorCents ? 'reter_total' : 'reter_parcial',
                depositId: dep.id,
                valorCents: cents,
                motivo: retainReason,
                contaId: dep.contaId,
                actorName,
              });
              setRetainTargetId(null);
              onNotify('Retenção de caução registrada!', 'warning');
            } catch (err) {
              onNotify(
                err instanceof Error ? err.message : 'Não foi possível reter a caução.',
                'warning'
              );
            }
          }}
          className="flex flex-col gap-3"
        >
          <ZincInput label="Valor retido (R$)" value={retainAmount} onChange={(e) => setRetainAmount(e.target.value)} required />
          <ZincInput label="Motivo da retenção" value={retainReason} onChange={(e) => setRetainReason(e.target.value)} required />
          <div className="flex justify-end gap-2">
            <ZincButton variant="outline" onClick={() => setRetainTargetId(null)}>Cancelar</ZincButton>
            <ZincButton type="submit">Confirmar retenção</ZincButton>
          </div>
        </form>
      </ZincModal>
    </div>
  );
};

/* ==========================================================================
   CONTAS A PAGAR
   ========================================================================== */
export const FinancePayablesTab: React.FC<{
  payables: ComputedPayable[];
  actorName: string;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ payables, actorName, onNotify }) => {
  const { suppliers, accounts, createPayable, payPayable, refundPayable } = useFinanceStore();
  const [statusFilter, setStatusFilter] = useState<'todos' | FinancialEntryStatus>('todos');
  const [centerFilter, setCenterFilter] = useState<'todos' | CostCenter>('todos');
  const [page, setPage] = useState(1);

  const [newOpen, setNewOpen] = useState(false);
  const [desc, setDesc] = useState('');
  const [cat, setCat] = useState<PayableCategory>('Fornecedores');
  const [center, setCenter] = useState<CostCenter>('Estoque');
  const [supId, setSupId] = useState('');
  const [valText, setValText] = useState('250,00');
  const [due, setDue] = useState(todayLocal());
  const [recor, setRecor] = useState<RecurrenceMode>('unica');
  const [accId, setAccId] = useState(accounts[1]?.id ?? 'acc-banco');

  const filtered = useMemo(
    () =>
      payables.filter((p) => {
        if (statusFilter !== 'todos' && p.status !== statusFilter) return false;
        if (centerFilter !== 'todos' && p.centroCusto !== centerFilter) return false;
        return true;
      }),
    [payables, statusFilter, centerFilter]
  );

  const totalPages = Math.max(1, Math.ceil(filtered.length / 6));
  const safePage = Math.min(page, totalPages);
  const paged = filtered.slice((safePage - 1) * 6, safePage * 6);

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
      <ZincCard className="p-3.5 flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-1.5 flex-wrap">
          {(['todos', 'a_vencer', 'vence_hoje', 'atrasado', 'pago'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => {
                setStatusFilter(st);
                setPage(1);
              }}
              className={`px-3 py-1 rounded-lg text-[0.74rem] font-semibold cursor-pointer ${
                statusFilter === st ? 'bg-[#163BB8] text-white' : 'bg-[#F1F5FC] text-[#2E3D66]'
              }`}
            >
              {st === 'todos' ? 'Todos' : STATUS_STYLE[st].label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <div className="w-44">
            <ZincSelect
              value={centerFilter}
              onChange={(e) => {
                setCenterFilter(e.target.value as 'todos' | CostCenter);
                setPage(1);
              }}
              options={[
                { value: 'todos', label: 'Todos centros de custo' },
                { value: 'Estoque', label: 'Estoque' },
                { value: 'Frota', label: 'Frota' },
                { value: 'Marketing', label: 'Marketing' },
                { value: 'Pessoal', label: 'Pessoal' },
                { value: 'Administrativo', label: 'Administrativo' },
              ]}
            />
          </div>
          <ZincButton size="sm" onClick={() => setNewOpen(true)}>
            <Plus className="w-3.5 h-3.5" />
            Nova despesa
          </ZincButton>
        </div>
      </ZincCard>

      <ZincCard className="flex-1 min-h-0 p-4 flex flex-col justify-between gap-2 overflow-hidden">
        <div className="flex-1 min-h-0 overflow-hidden">
          <table className="w-full text-left text-[0.76rem]">
            <thead>
              <tr className="border-b border-[#DCE3F2] text-[#526082]">
                <th className="py-2">Descrição</th>
                <th className="py-2">Categoria · Centro</th>
                <th className="py-2">Vencimento</th>
                <th className="py-2">Recorrência</th>
                <th className="py-2 text-right">Valor</th>
                <th className="py-2">Status</th>
                <th className="py-2 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5FC]">
              {paged.map((p) => {
                const st = STATUS_STYLE[p.status];
                return (
                  <tr key={p.id}>
                    <td className="py-2.5">
                      <p className="font-bold text-[#0E1A3B] truncate max-w-[18rem]">{p.descricao}</p>
                      <span className="text-[0.66rem] text-[#526082]">
                        {p.codigo} {p.supplierNome ? `· ${p.supplierNome}` : ''}
                      </span>
                    </td>
                    <td className="py-2.5 text-[#2E3D66]">
                      {p.categoria} · <strong>{p.centroCusto}</strong>
                    </td>
                    <td className="py-2.5 zinc-tabular text-[#0E1A3B]">{formatDateBr(p.vencimento)}</td>
                    <td className="py-2.5 text-[#526082] capitalize">{p.recorrencia}</td>
                    <td className="py-2.5 text-right font-bold zinc-tabular text-[#0E1A3B]">
                      {formatBRL(p.valorCents)}
                    </td>
                    <td className="py-2.5">
                      <ZincStatusTag label={st.label} bg={st.bg} color={st.color} />
                    </td>
                    <td className="py-2.5">
                      <div className="flex items-center justify-end gap-1.5">
                        {p.status !== 'pago' && p.status !== 'estornado' && (
                          <ZincButton
                            size="sm"
                            onClick={() => {
                              try {
                                payPayable({
                                  payableId: p.id,
                                  valorCents: p.saldoAbertoCents,
                                  metodo: 'pix',
                                  contaId: p.contaId ?? accId,
                                  dataPagamento: todayLocal(),
                                  actorName,
                                });
                                onNotify(
                                  p.recorrencia !== 'unica'
                                    ? 'Despesa paga e próxima recorrência agendada!'
                                    : 'Despesa paga com sucesso!',
                                  'success'
                                );
                              } catch (err) {
                                onNotify(
                                  err instanceof Error
                                    ? err.message
                                    : 'Não foi possível pagar a despesa.',
                                  'warning'
                                );
                              }
                            }}
                          >
                            Pagar
                          </ZincButton>
                        )}
                        {p.status !== 'estornado' && (
                          <button
                            type="button"
                            onClick={() => {
                              try {
                                refundPayable(p.id, 'Cancelamento/estorno manual', actorName);
                                onNotify('Despesa estornada.', 'warning');
                              } catch (err) {
                                onNotify(
                                  err instanceof Error
                                    ? err.message
                                    : 'Não foi possível estornar a despesa.',
                                  'warning'
                                );
                              }
                            }}
                            title="Estornar"
                            className="p-1.5 rounded-lg bg-[#F1F5FC] text-[#526082] hover:bg-[#FEE2E2] hover:text-[#B91C1C] cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="pt-2 border-t border-[#DCE3F2] shrink-0">
          <ZincPagination page={safePage} totalPages={totalPages} totalItems={filtered.length} onChange={setPage} />
        </div>
      </ZincCard>

      <ZincModal open={newOpen} title="Nova conta a pagar" onClose={() => setNewOpen(false)}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const cents = parseBRLToCents(valText) ?? 0;
            if (!desc.trim() || cents <= 0) return;
            const sup = suppliers.find((s) => s.id === supId);
            try {
              createPayable({
                supplierId: sup?.id,
                supplierNome: sup?.nome,
                descricao: desc.trim(),
                categoria: cat,
                centroCusto: center,
                vencimento: due,
                valorCents: cents,
                recorrencia: recor,
                contaId: accId,
                actorName,
              });
              setDesc('');
              setNewOpen(false);
              onNotify('Despesa lançada em Contas a pagar!', 'success');
            } catch (err) {
              onNotify(
                err instanceof Error ? err.message : 'Não foi possível lançar a despesa.',
                'warning'
              );
            }
          }}
          className="flex flex-col gap-3"
        >
          <ZincInput label="Descrição" value={desc} onChange={(e) => setDesc(e.target.value)} required />
          <div className="grid grid-cols-2 gap-3">
            <ZincSelect
              label="Categoria"
              value={cat}
              onChange={(e) => setCat(e.target.value as PayableCategory)}
              options={[
                { value: 'Fornecedores', label: 'Fornecedores' },
                { value: 'Reposição', label: 'Reposição' },
                { value: 'Aluguel', label: 'Aluguel' },
                { value: 'Salários', label: 'Salários' },
                { value: 'Combustível', label: 'Combustível' },
                { value: 'Manutenção', label: 'Manutenção' },
                { value: 'Impostos', label: 'Impostos' },
                { value: 'Outros', label: 'Outros' },
              ]}
            />
            <ZincSelect
              label="Centro de custo"
              value={center}
              onChange={(e) => setCenter(e.target.value as CostCenter)}
              options={[
                { value: 'Estoque', label: 'Estoque' },
                { value: 'Frota', label: 'Frota' },
                { value: 'Marketing', label: 'Marketing' },
                { value: 'Pessoal', label: 'Pessoal' },
                { value: 'Administrativo', label: 'Administrativo' },
              ]}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <ZincSelect
              label="Fornecedor (opcional)"
              value={supId}
              onChange={(e) => setSupId(e.target.value)}
              options={[
                { value: '', label: 'Sem fornecedor específico' },
                ...suppliers.filter((s) => s.ativo).map((s) => ({ value: s.id, label: s.nome })),
              ]}
            />
            <ZincSelect
              label="Recorrência"
              value={recor}
              onChange={(e) => setRecor(e.target.value as RecurrenceMode)}
              options={[
                { value: 'unica', label: 'Única' },
                { value: 'semanal', label: 'Semanal' },
                { value: 'mensal', label: 'Mensal' },
              ]}
            />
          </div>
          <div className="grid grid-cols-3 gap-3">
            <ZincInput label="Valor (R$)" value={valText} onChange={(e) => setValText(e.target.value)} required />
            <ZincInput label="Vencimento" type="date" value={due} onChange={(e) => setDue(e.target.value)} />
            <ZincSelect
              label="Conta prevista"
              value={accId}
              onChange={(e) => setAccId(e.target.value)}
              options={accounts.filter((a) => a.ativo).map((a) => ({ value: a.id, label: a.nome }))}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <ZincButton variant="outline" onClick={() => setNewOpen(false)}>Cancelar</ZincButton>
            <ZincButton type="submit">Salvar despesa</ZincButton>
          </div>
        </form>
      </ZincModal>
    </div>
  );
};

/* ==========================================================================
   FORNECEDORES
   ========================================================================== */
export const FinanceSuppliersTab: React.FC<{
  payables: ComputedPayable[];
  actorName: string;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ payables, actorName, onNotify }) => {
  const { suppliers, saveSupplier, toggleSupplierActive } = useFinanceStore();
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<Omit<Supplier, 'id' | 'ativo'>>({
    nome: '',
    documento: '',
    contato: '',
    telefone: '',
    email: '',
    oQueFornece: '',
    prazoDias: 28,
    condicoesPagamento: '28 dias no boleto',
  });

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
      <ZincCard className="p-3.5 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2">
          <Truck className="w-4 h-4 text-[#163BB8]" />
          <div>
            <h3 className="text-[0.9rem] font-bold text-[#0E1A3B]">Fornecedores integrados</h3>
            <p className="text-[0.7rem] text-[#526082]">
              Usados em Contas a pagar e nas compras de reposição do Estoque.
            </p>
          </div>
        </div>
        <ZincButton size="sm" onClick={() => setModalOpen(true)}>
          <Plus className="w-3.5 h-3.5" />
          Novo fornecedor
        </ZincButton>
      </ZincCard>

      <div className="flex-1 min-h-0 grid grid-cols-3 gap-3 overflow-y-auto content-start">
        {suppliers.map((sup) => {
          const histTotal = payables
            .filter((p) => p.supplierId === sup.id || p.supplierNome === sup.nome)
            .reduce((s, p) => s + p.valorCents, 0);
          return (
            <ZincCard key={sup.id} className="p-4 flex flex-col justify-between gap-2">
              <div>
                <div className="flex items-start justify-between gap-2">
                  <strong className="text-[0.86rem] text-[#0E1A3B]">{sup.nome}</strong>
                  <button
                    type="button"
                    onClick={() => toggleSupplierActive(sup.id)}
                    className="text-[0.68rem] font-semibold text-[#163BB8] cursor-pointer"
                  >
                    {sup.ativo ? 'Ativo' : 'Inativo'}
                  </button>
                </div>
                <p className="text-[0.7rem] text-[#526082] mt-0.5">{sup.documento}</p>
                <p className="text-[0.74rem] text-[#2E3D66] mt-1.5">{sup.oQueFornece}</p>
                <p className="text-[0.7rem] text-[#526082] mt-1">
                  Contato: {sup.contato} · {sup.telefone}
                </p>
              </div>
              <div className="pt-2 border-t border-[#DCE3F2] flex items-center justify-between text-[0.72rem]">
                <span className="text-[#526082]">{sup.condicoesPagamento}</span>
                <strong className="text-[#163BB8] zinc-tabular">Hist: {formatBRL(histTotal)}</strong>
              </div>
            </ZincCard>
          );
        })}
      </div>

      <ZincModal open={modalOpen} title="Cadastrar fornecedor" onClose={() => setModalOpen(false)}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!form.nome.trim()) return;
            saveSupplier({ ...form, ativo: true }, actorName);
            setForm({
              nome: '',
              documento: '',
              contato: '',
              telefone: '',
              email: '',
              oQueFornece: '',
              prazoDias: 28,
              condicoesPagamento: '28 dias no boleto',
            });
            setModalOpen(false);
            onNotify('Fornecedor cadastrado com sucesso!', 'success');
          }}
          className="flex flex-col gap-3"
        >
          <div className="grid grid-cols-2 gap-3">
            <ZincInput label="Nome / Razão Social" value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} required />
            <ZincInput label="CNPJ / CPF" value={form.documento} onChange={(e) => setForm({ ...form, documento: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <ZincInput label="Contato" value={form.contato} onChange={(e) => setForm({ ...form, contato: e.target.value })} />
            <ZincInput label="Telefone" value={form.telefone} onChange={(e) => setForm({ ...form, telefone: e.target.value })} />
          </div>
          <ZincInput label="O que fornece" value={form.oQueFornece} onChange={(e) => setForm({ ...form, oQueFornece: e.target.value })} required />
          <div className="grid grid-cols-2 gap-3">
            <ZincInput label="Prazo (dias)" type="number" value={form.prazoDias} onChange={(e) => setForm({ ...form, prazoDias: Number(e.target.value) })} />
            <ZincInput label="Condições de pagamento" value={form.condicoesPagamento} onChange={(e) => setForm({ ...form, condicoesPagamento: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <ZincButton variant="outline" onClick={() => setModalOpen(false)}>Cancelar</ZincButton>
            <ZincButton type="submit">Salvar fornecedor</ZincButton>
          </div>
        </form>
      </ZincModal>
    </div>
  );
};
