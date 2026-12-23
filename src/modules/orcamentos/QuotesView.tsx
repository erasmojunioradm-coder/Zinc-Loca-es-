import React, { useMemo, useState } from 'react';
import {
  ArrowRightCircle,
  CheckCircle2,
  ClipboardList,
  Copy,
  FileText,
  Plus,
  XCircle,
} from 'lucide-react';
import {
  ZincButton,
  ZincCard,
  ZincInput,
  ZincModal,
  ZincSelect,
  ZincStatusTag,
  ZincTabs,
} from '../../shared/ui';
import { addDaysLocal, todayLocal } from '../../shared/utils/dates';
import { formatBRL } from '../../shared/utils/money';
import { generateId } from '../../shared/utils/codes';
import { useAccessStore } from '../acesso/accessStore';
import { computeSuggestedReturnDate, useSensitivePermission } from '../acesso/permissions';
import { useCatalogStore } from '../catalogo/catalogStore';
import { useCustomersStore } from '../clientes/customersStore';
import { validateRentalDates } from '../locacao/rentalsStore';
import { QuotePdfPreviewModal } from './QuotePdfPreviewModal';
import { isQuoteExpired, QUOTE_STATUS_META, useQuotesStore } from './quotesStore';
import type { QuoteRecord } from './types';

const QUOTE_TABS = ['Todos', 'Abertos', 'Aprovados', 'Novo orçamento'];

export const QuotesView: React.FC<{
  actorName: string;
  onOpenRentals?: () => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ actorName, onOpenRentals, onNotify }) => {
  const quotes = useQuotesStore((s) => s.quotes);
  const createQuote = useQuotesStore((s) => s.createQuote);
  const duplicateQuote = useQuotesStore((s) => s.duplicateQuote);
  const updateQuoteStatus = useQuotesStore((s) => s.updateQuoteStatus);
  const toggleShowUnitPrice = useQuotesStore((s) => s.toggleShowUnitPrice);
  const convertQuoteToRental = useQuotesStore((s) => s.convertQuoteToRental);

  const customers = useCustomersStore((s) => s.customers);
  const catalog = useCatalogStore((s) => s.items).filter((i) => !i.excluidoEm && i.tipo !== 'servico');
  const rentalRules = useAccessStore((s) => s.rentalRules);

  const [tab, setTab] = useState('Todos');
  const [pdfQuote, setPdfQuote] = useState<QuoteRecord | null>(null);
  const [conflictModal, setConflictModal] = useState<{ quote: QuoteRecord; error: string } | null>(null);
  const [overrideReason, setOverrideReason] = useState('');

  const canAlterReturnDate = useSensitivePermission('alterarDevolucaoSugerida');

  const [clienteId, setClienteId] = useState(customers[0]?.id ?? '');
  const [eventoTipo, setEventoTipo] = useState('Casamento');
  const [localEvento, setLocalEvento] = useState('Salão Jardim');
  const [dataRetirada, setDataRetirada] = useState('2027-01-15');
  const [dataEvento, setDataEvento] = useState('2027-01-16');
  const [dataDevolucao, setDataDevolucao] = useState(() =>
    computeSuggestedReturnDate('2027-01-15', '2027-01-16', rentalRules) || '2027-01-18'
  );
  const [productId, setProductId] = useState(catalog[0]?.id ?? '');
  const [qty, setQty] = useState(30);
  const [freteReais, setFreteReais] = useState('150');
  const [hold24h, setHold24h] = useState(true);

  React.useEffect(() => {
    if (!canAlterReturnDate && (dataEvento || dataRetirada)) {
      const expected = computeSuggestedReturnDate(dataRetirada, dataEvento, rentalRules);
      if (expected) setDataDevolucao(expected);
    }
  }, [canAlterReturnDate, dataEvento, dataRetirada, rentalRules]);

  const kpis = useMemo(() => {
    const converted = quotes.filter((q) => q.status === 'convertido' || q.status === 'aprovado').length;
    const convRate = quotes.length ? Math.round((converted / quotes.length) * 100) : 0;
    const openVal = quotes
      .filter((q) => q.status === 'rascunho' || q.status === 'enviado' || q.status === 'aprovado')
      .reduce((s, q) => s + q.totalCents, 0);
    return { convRate, openVal, total: quotes.length };
  }, [quotes]);

  const list = useMemo(() => {
    if (tab === 'Abertos') return quotes.filter((q) => q.status === 'rascunho' || q.status === 'enviado');
    if (tab === 'Aprovados') return quotes.filter((q) => q.status === 'aprovado' || q.status === 'convertido');
    return quotes;
  }, [quotes, tab]);

  const handleCreate = () => {
    const cli = customers.find((c) => c.id === clienteId) ?? customers[0];
    const prod = catalog.find((p) => p.id === productId) ?? catalog[0];
    if (!cli || !prod) return;

    const dateErr = validateRentalDates(dataRetirada, dataEvento, dataDevolucao);
    if (dateErr) {
      onNotify(dateErr, 'warning');
      return;
    }

    const validadeDias = Math.max(1, rentalRules.validadeOrcamentoDias || 7);
    let q;
    try {
      q = createQuote({
        clienteId: cli.id,
        clienteNome: cli.nome,
        clienteTelefone: cli.telefone,
        eventoTipo,
        convidados: Math.max(10, qty),
        localEvento,
        dataRetirada,
        dataEvento,
        dataDevolucaoPrevista: dataDevolucao,
        validadeAte: addDaysLocal(todayLocal(), validadeDias),
        atendente: actorName,
        itens: [
          {
            id: `qi-${generateId().slice(0, 6)}`,
            productId: prod.id,
            codigo: prod.codigo,
            nome: prod.nome,
            tipo: 'produto',
            quantidade: qty,
            valorUnitarioCents: prod.valorLocacaoCents,
            valorReposicaoCents: prod.valorReposicaoCents,
          },
        ],
        freteCents: Math.round((Number(freteReais.replace(',', '.')) || 0) * 100),
        descontoCents: 0,
        sinalPercent: 50,
        mostrarValorUnitario: true,
        observacoes: hold24h ? 'Opção reservada por 24h.' : '',
        holdOption24h: hold24h,
      });
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Não foi possível criar o orçamento.',
        'warning'
      );
      return;
    }
    onNotify(
      `Orçamento ${q.numero} criado${hold24h ? ' com opção de 24h!' : '!'}`,
      'success'
    );
    setTab('Todos');
    setPdfQuote(q);
  };

  return (
    <div className="w-full h-full flex flex-col gap-3 p-[1.15rem] min-h-0 overflow-hidden bg-[#F1F5FC]">
      <div className="flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-[#DBEAFE] border border-[#BFDBFE] flex items-center justify-center shrink-0">
            <ClipboardList className="w-5 h-5 text-[#1D4ED8]" />
          </div>
          <div className="min-w-0">
            <h1 className="text-[1.2rem] font-bold text-[#0E1A3B] truncate">Orçamentos</h1>
            <p className="text-[0.76rem] text-[#526082] truncate">
              Propostas profissionais em 3 opções (Básico, Completo e Premium) com conversão em 1 clique para Locação.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <ZincCard className="px-3 py-1.5 text-center">
            <p className="text-[0.62rem] text-[#526082] uppercase font-bold">Em aberto</p>
            <p className="text-[0.86rem] font-extrabold text-[#0E1A3B] zinc-tabular">{formatBRL(kpis.openVal)}</p>
          </ZincCard>
          <ZincCard className="px-3 py-1.5 text-center">
            <p className="text-[0.62rem] text-[#526082] uppercase font-bold">Conversão</p>
            <p className="text-[0.86rem] font-extrabold text-[#15803D] zinc-tabular">{kpis.convRate}%</p>
          </ZincCard>
          <ZincButton size="sm" variant="gold" onClick={() => setTab('Novo orçamento')}>
            <Plus className="w-3.5 h-3.5" />
            Novo orçamento
          </ZincButton>
        </div>
      </div>

      <div className="shrink-0">
        <ZincTabs tabs={QUOTE_TABS} activeTab={tab} onChange={setTab} />
      </div>

      {tab === 'Novo orçamento' ? (
        <ZincCard className="flex-1 min-h-0 p-5 flex flex-col gap-3 overflow-auto">
          <h3 className="text-[0.95rem] font-bold text-[#0E1A3B]">Criar orçamento rápido</h3>
          <div className="grid grid-cols-3 gap-3">
            <ZincSelect
              label="Cliente"
              value={clienteId}
              onChange={(e) => setClienteId(e.target.value)}
              options={customers.map((c) => ({ value: c.id, label: c.nome }))}
            />
            <ZincInput label="Tipo de evento" value={eventoTipo} onChange={(e) => setEventoTipo(e.target.value)} />
            <ZincInput label="Local" value={localEvento} onChange={(e) => setLocalEvento(e.target.value)} />
            <ZincInput label="Retirada / Entrega" type="date" value={dataRetirada} onChange={(e) => setDataRetirada(e.target.value)} />
            <ZincInput label="Data do evento" type="date" min={dataRetirada || undefined} value={dataEvento} onChange={(e) => setDataEvento(e.target.value)} />
            <div className="space-y-1">
              <ZincInput
                label="Devolução prevista"
                type="date"
                value={dataDevolucao}
                min={(dataEvento && dataEvento >= dataRetirada ? dataEvento : dataRetirada) || undefined}
                disabled={!canAlterReturnDate}
                onChange={(e) => setDataDevolucao(e.target.value)}
              />
              {!canAlterReturnDate && (
                <p className="text-[0.67rem] text-[#7C88A8]">
                  Calculada automaticamente pelas regras.
                </p>
              )}
            </div>
            <ZincSelect
              label="Produto principal"
              value={productId}
              onChange={(e) => setProductId(e.target.value)}
              options={catalog.map((p) => ({ value: p.id, label: `${p.nome} (${formatBRL(p.valorLocacaoCents)})` }))}
            />
            <ZincInput label="Quantidade" type="number" min={1} value={qty} onChange={(e) => setQty(Math.max(1, Number(e.target.value) || 1))} />
            <ZincInput label="Frete (R$)" value={freteReais} onChange={(e) => setFreteReais(e.target.value)} />
          </div>
          <label className="inline-flex items-center gap-2 text-[0.78rem] font-medium text-[#0E1A3B] cursor-pointer">
            <input type="checkbox" checked={hold24h} onChange={(e) => setHold24h(e.target.checked)} className="accent-[#163BB8]" />
            Segurar os itens como OPÇÃO por 24h (aparece em Locação &gt; Aditivos &gt; Opções)
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <ZincButton variant="secondary" onClick={() => setTab('Todos')}>Cancelar</ZincButton>
            <ZincButton variant="gold" onClick={handleCreate}>Gerar proposta e abrir PDF</ZincButton>
          </div>
        </ZincCard>
      ) : (
        <ZincCard className="flex-1 min-h-0 flex flex-col overflow-hidden">
          <div className="flex-1 min-h-0 overflow-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#DCE3F2] bg-[#F5F8FE] text-[0.7rem] font-bold uppercase text-[#526082]">
                  <th className="py-2.5 px-4">Proposta / Cliente</th>
                  <th className="py-2.5 px-2">Evento / Validade</th>
                  <th className="py-2.5 px-2 text-right">Valor único</th>
                  <th className="py-2.5 px-2 text-center">Status</th>
                  <th className="py-2.5 px-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5FC] text-[0.78rem]">
                {list.map((q) => {
                  const expired = isQuoteExpired(q);
                  const effectiveStatus = expired ? 'expirado' : q.status;
                  const st = QUOTE_STATUS_META[effectiveStatus];
                  const canMutateOrConvert =
                    q.status !== 'convertido' && q.status !== 'recusado' && !expired;
                  return (
                    <tr key={q.id} className="hover:bg-[#F5F8FE]">
                      <td className="py-2.5 px-4">
                        <p className="font-bold text-[#0E1A3B]">{q.numero} (v{q.versao}) · {q.clienteNome}</p>
                        <p className="text-[0.68rem] text-[#526082]">Atendente: {q.atendente} · {q.itens.length} item(ns)</p>
                      </td>
                      <td className="py-2.5 px-2 text-[0.73rem] text-[#2E3D66]">
                        {q.eventoTipo} · {q.dataEvento.split('-').reverse().join('/')}
                        <p className={`text-[0.66rem] ${expired ? 'text-[#B45309] font-semibold' : 'text-[#7C88A8]'}`}>
                          {expired ? 'Vencido em ' : 'Válido até '}{q.validadeAte.split('-').reverse().join('/')}
                        </p>
                      </td>
                      <td className="py-2.5 px-2 text-right font-bold zinc-tabular text-[#0E1A3B]">
                        {formatBRL(q.totalCents)}
                      </td>
                      <td className="py-2.5 px-2 text-center">
                        <ZincStatusTag label={st.label} bg={st.bg} color={st.color} />
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <ZincButton size="sm" variant="secondary" onClick={() => setPdfQuote(q)}>
                            <FileText className="w-3.5 h-3.5" />
                            PDF
                          </ZincButton>
                          {canMutateOrConvert && (
                            <>
                              <ZincButton
                                size="sm"
                                variant="secondary"
                                onClick={() => {
                                  updateQuoteStatus(q.id, 'aprovado');
                                  onNotify(`${q.numero} marcado como Aprovado!`, 'success');
                                }}
                                title="Aprovar"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5 text-[#15803D]" />
                              </ZincButton>
                              <ZincButton
                                size="sm"
                                variant="gold"
                                onClick={() => {
                                  const res = convertQuoteToRental(q.id, actorName);
                                  if (res.ok) {
                                    onNotify(`Convertido na locação ${res.rentalNumero}!`, 'success');
                                    onOpenRentals?.();
                                  } else if (res.canAdminOverride) {
                                    setOverrideReason('');
                                    setConflictModal({
                                      quote: q,
                                      error: res.error || 'Conflito de estoque neste período.',
                                    });
                                  } else {
                                    onNotify(res.error || 'Erro ao converter', 'warning');
                                  }
                                }}
                              >
                                <ArrowRightCircle className="w-3.5 h-3.5" />
                                Virar locação
                              </ZincButton>
                              <button
                                type="button"
                                onClick={() => {
                                  updateQuoteStatus(q.id, 'recusado', 'Preço / data');
                                  onNotify(`${q.numero} marcado como recusado.`, 'info');
                                }}
                                className="p-1.5 rounded-lg text-[#B91C1C] hover:bg-[#FEE2E2] cursor-pointer"
                                title="Recusar"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              const copy = duplicateQuote(q.id);
                              if (copy) onNotify(`Nova versão ${copy.numero} (v${copy.versao}) criada!`, 'info');
                            }}
                            className="p-1.5 rounded-lg text-[#526082] hover:bg-[#F1F5FC] cursor-pointer"
                            title="Duplicar nova versão"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </ZincCard>
      )}

      <QuotePdfPreviewModal
        quote={pdfQuote ? quotes.find((q) => q.id === pdfQuote.id) ?? pdfQuote : null}
        onClose={() => setPdfQuote(null)}
        onToggleUnit={toggleShowUnitPrice}
        onNotify={onNotify}
      />

      <ZincModal
        open={Boolean(conflictModal)}
        title="Conflito de estoque ao converter orçamento"
        subtitle={conflictModal ? `${conflictModal.quote.numero} · ${conflictModal.quote.clienteNome}` : undefined}
        onClose={() => setConflictModal(null)}
        maxWidthClass="max-w-[34rem]"
      >
        {conflictModal && (
          <div className="space-y-3 text-[0.78rem]">
            <div className="p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B]">
              {conflictModal.error}
            </div>
            <p className="text-[#2E3D66]">
              Como <strong>Administrador</strong>, você pode autorizar a exceção para concluir a conversão (o registro ficará salvo na auditoria e no histórico da locação).
            </p>
            <ZincInput
              label="Motivo da exceção (opcional)"
              value={overrideReason}
              onChange={(e) => setOverrideReason(e.target.value)}
              placeholder="Ex.: Sublocação combinada com parceiro"
            />
            <div className="flex justify-end gap-2 pt-2">
              <ZincButton variant="secondary" size="sm" onClick={() => setConflictModal(null)}>
                Cancelar
              </ZincButton>
              <ZincButton
                variant="gold"
                size="sm"
                onClick={() => {
                  const res = convertQuoteToRental(conflictModal.quote.id, actorName, {
                    allowStockConflict: true,
                    conflictReason: overrideReason.trim() || undefined,
                  });
                  if (res.ok) {
                    setConflictModal(null);
                    onNotify(`Convertido na locação ${res.rentalNumero} com exceção de administrador.`, 'warning');
                    onOpenRentals?.();
                  } else {
                    onNotify(res.error || 'Não foi possível converter.', 'warning');
                  }
                }}
              >
                Autorizar exceção e converter
              </ZincButton>
            </div>
          </div>
        )}
      </ZincModal>
    </div>
  );
};
