import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileText,
  MessageCircle,
  PackagePlus,
  Plus,
  Printer,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import { ZincButton, ZincCard, ZincTabs } from '../../shared/ui';
import { formatDateBR, todayLocal } from '../../shared/utils/dates';
import { formatBRL, multiplyCents, parseBRLToCents } from '../../shared/utils/money';
import { printHtmlDocument } from '../../shared/utils/printDocument';
import { useAccessStore } from '../acesso/accessStore';
import { useCatalogStore } from '../catalogo/catalogStore';
import { useStockStore } from '../estoque/stockStore';
import { useFinanceStore } from '../financeiro/financeStore';
import {
  PURCHASE_STATUS_META,
  addDaysFromDate,
  buildPurchaseOrderHtml,
  buildPurchaseOrdersCsv,
  buildSupplierWhatsAppMessage,
  computeOrderReceiptProgress,
  computeOrderTotalCents,
  computeRestockSuggestions,
} from './purchaseEngine';
import { usePurchaseStore } from './purchaseStore';
import type { PurchaseOrder, PurchaseOrderStatus, RestockSuggestion } from './types';

const PURCHASE_TABS = ['Sugestões de compra', 'Pedidos', 'Novo pedido'];

function downloadTextFile(filename: string, content: string, mime: string): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function buildWhatsAppUrl(phone: string, text: string): string {
  const digits = phone.replace(/\D/g, '');
  const normalized = digits.length >= 10 && digits.length <= 11 ? `55${digits}` : digits;
  const base = normalized ? `https://wa.me/${normalized}` : 'https://wa.me/';
  return `${base}?text=${encodeURIComponent(text)}`;
}

interface DraftItem {
  productId: string;
  codigo: string;
  nome: string;
  quantidade: number;
  custoText: string;
}

const PRIO_META = {
  alta: { label: 'Alta', bg: '#FEE2E2', color: '#B91C1C' },
  media: { label: 'Média', bg: '#FEF3C7', color: '#B45309' },
  baixa: { label: 'Baixa', bg: '#E8F0FE', color: '#1D4ED8' },
} as const;

export const PurchasesView: React.FC<{
  actorName: string;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ actorName, onNotify }) => {
  const todayIso = todayLocal();
  const [activeTab, setActiveTab] = useState('Sugestões de compra');
  const [statusFilter, setStatusFilter] = useState<'todos' | PurchaseOrderStatus>('todos');
  const [previewOrderId, setPreviewOrderId] = useState<string | null>(null);
  const [autoCreatePayable, setAutoCreatePayable] = useState(true);

  const company = useAccessStore((s) => s.company);
  const catalog = useCatalogStore((s) => s.items);
  const lostDemands = useStockStore((s) => s.lostDemands);
  const maintenanceOrders = useStockStore((s) => s.maintenanceOrders);
  const suppliers = useFinanceStore((s) => s.suppliers);
  const { orders, createOrder, updateOrderStatus, receiveOrder, cancelOrder } = usePurchaseStore();

  // Estado do formulário "Novo pedido"
  const activeSuppliers = useMemo(() => suppliers.filter((s) => s.ativo), [suppliers]);
  const [supplierId, setSupplierId] = useState(activeSuppliers[0]?.id ?? '');
  const [supplierCustomName, setSupplierCustomName] = useState('');
  const [supplierCustomPhone, setSupplierCustomPhone] = useState('');
  const [previsaoEntrega, setPrevisaoEntrega] = useState(addDaysFromDate(todayIso, 7));
  const [freteText, setFreteText] = useState('0,00');
  const [descontoText, setDescontoText] = useState('0,00');
  const [observacoes, setObservacoes] = useState('');
  const [selectedProductId, setSelectedProductId] = useState('');
  const [draftItems, setDraftItems] = useState<DraftItem[]>([]);

  const suggestions = useMemo(
    () => computeRestockSuggestions({ catalog, lostDemands, maintenanceOrders }),
    [catalog, lostDemands, maintenanceOrders]
  );

  const filteredOrders = useMemo(() => {
    if (statusFilter === 'todos') return orders;
    return orders.filter((o) => o.status === statusFilter);
  }, [orders, statusFilter]);

  const previewOrder = orders.find((o) => o.id === previewOrderId) ?? null;
  const previewHtml = useMemo(
    () => (previewOrder ? buildPurchaseOrderHtml({ order: previewOrder, company }) : ''),
    [previewOrder, company]
  );

  const totalOpenInvestmentCents = useMemo(
    () =>
      orders
        .filter((o) => o.status === 'rascunho' || o.status === 'enviado' || o.status === 'recebido_parcial')
        .reduce((s, o) => s + o.totalCents, 0),
    [orders]
  );

  const draftTotalCents = useMemo(() => {
    const items = draftItems.map((i) => ({
      quantidade: Math.max(0, i.quantidade),
      custoUnitarioCents: Math.max(0, parseBRLToCents(i.custoText) ?? 0),
    }));
    return computeOrderTotalCents(
      items,
      Math.max(0, parseBRLToCents(freteText) ?? 0),
      Math.max(0, parseBRLToCents(descontoText) ?? 0)
    );
  }, [draftItems, freteText, descontoText]);

  const handleLoadSuggestionIntoOrder = (s: RestockSuggestion) => {
    setDraftItems((prev) => {
      const exists = prev.find((i) => i.productId === s.productId);
      if (exists) {
        return prev.map((i) =>
          i.productId === s.productId
            ? { ...i, quantidade: i.quantidade + s.quantidadeSugerida }
            : i
        );
      }
      return [
        ...prev,
        {
          productId: s.productId,
          codigo: s.codigo,
          nome: s.nome,
          quantidade: s.quantidadeSugerida,
          custoText: (s.custoEstimadoUnitCents / 100).toFixed(2).replace('.', ','),
        },
      ];
    });
    setActiveTab('Novo pedido');
    onNotify(`"${s.nome}" adicionado ao pedido de compra.`, 'info');
  };

  const handleLoadAllHighPriority = () => {
    const high = suggestions.filter((s) => s.prioridade === 'alta');
    const source = high.length > 0 ? high : suggestions.slice(0, 8);
    if (source.length === 0) return;
    setDraftItems(
      source.map((s) => ({
        productId: s.productId,
        codigo: s.codigo,
        nome: s.nome,
        quantidade: s.quantidadeSugerida,
        custoText: (s.custoEstimadoUnitCents / 100).toFixed(2).replace('.', ','),
      }))
    );
    setActiveTab('Novo pedido');
    onNotify(`${source.length} item(ns) sugerido(s) carregado(s) no novo pedido.`, 'success');
  };

  const handleAddProductToDraft = () => {
    const prod = catalog.find((p) => p.id === selectedProductId);
    if (!prod) return;
    setDraftItems((prev) => {
      if (prev.some((i) => i.productId === prod.id)) return prev;
      const defaultUnit = prod.custoCompraCents > 0 ? prod.custoCompraCents : Math.round(prod.valorReposicaoCents * 0.65);
      return [
        ...prev,
        {
          productId: prod.id,
          codigo: prod.codigo,
          nome: prod.nome,
          quantidade: 1,
          custoText: (defaultUnit / 100).toFixed(2).replace('.', ','),
        },
      ];
    });
    setSelectedProductId('');
  };

  const handleCreateOrder = () => {
    if (draftItems.length === 0) {
      onNotify('Adicione pelo menos um produto ao pedido.', 'warning');
      return;
    }
    const chosenSupplier = activeSuppliers.find((s) => s.id === supplierId);
    const nomeFornecedor = chosenSupplier ? chosenSupplier.nome : supplierCustomName.trim();
    if (!nomeFornecedor) {
      onNotify('Selecione ou informe o nome do fornecedor.', 'warning');
      return;
    }

    const order = createOrder({
      supplierId: chosenSupplier?.id,
      supplierNome: nomeFornecedor,
      supplierTelefone: chosenSupplier?.telefone ?? supplierCustomPhone,
      previsaoEntrega,
      freteCents: Math.max(0, parseBRLToCents(freteText) ?? 0),
      descontoCents: Math.max(0, parseBRLToCents(descontoText) ?? 0),
      observacoes,
      itens: draftItems.map((i) => ({
        productId: i.productId,
        codigo: i.codigo,
        nome: i.nome,
        quantidade: Math.max(1, Math.round(i.quantidade)),
        custoUnitarioCents: Math.max(0, parseBRLToCents(i.custoText) ?? 0),
      })),
    });

    setDraftItems([]);
    setObservacoes('');
    setFreteText('0,00');
    setDescontoText('0,00');
    setActiveTab('Pedidos');
    onNotify(`Pedido ${order.numero} criado com sucesso.`, 'success');
  };

  const handleSendWhatsApp = (order: PurchaseOrder) => {
    const msg = buildSupplierWhatsAppMessage({ order, company });
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(msg).catch(() => {});
    }
    if (order.status === 'rascunho') {
      updateOrderStatus(order.id, 'enviado');
    }
    const url = buildWhatsAppUrl(order.supplierTelefone, msg);
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.click();
    onNotify(`Pedido ${order.numero} copiado e pronto para envio no WhatsApp.`, 'success');
  };

  const handleReceiveFull = (order: PurchaseOrder) => {
    try {
      const result = receiveOrder({
        orderId: order.id,
        createPayable: autoCreatePayable,
        actorName,
      });
      if (!result.updatedOrder) return;
      const payMsg = result.payableCreated ? ' e lançado em Contas a pagar' : '';
      onNotify(
        `Recebimento concluído: +${result.totalUnitsEntered} peça(s) no estoque${payMsg}.`,
        'success'
      );
    } catch (err) {
      onNotify(
        err instanceof Error
          ? err.message
          : 'Não foi possível concluir o recebimento do pedido.',
        'warning'
      );
    }
  };

  const handleExportCsv = () => {
    const csv = buildPurchaseOrdersCsv(filteredOrders);
    downloadTextFile(`zinc-compras-${todayIso}.csv`, csv, 'text/csv;charset=utf-8');
    onNotify('Pedidos de compra exportados em CSV seguro.', 'success');
  };

  return (
    <div className="w-full h-full flex flex-col gap-3 p-[1.15rem] min-h-0 overflow-hidden bg-[#F1F5FC]">
      <div className="flex items-center justify-between gap-3 shrink-0 flex-wrap">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-[#E8EEFC] border border-[#D7E2FA] flex items-center justify-center shrink-0">
            <ShoppingBag className="w-5 h-5 text-[#163BB8]" />
          </div>
          <div className="min-w-0">
            <h1 className="text-[1.2rem] font-bold text-[#0E1A3B] truncate">Compras & Reposição</h1>
            <p className="text-[0.76rem] text-[#526082] truncate">
              Sugestões inteligentes de reposição, pedidos a fornecedores, entrada automática no estoque e envio ao Financeiro.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <ZincButton variant="secondary" size="sm" onClick={handleExportCsv} disabled={filteredOrders.length === 0}>
            <Download className="w-3.5 h-3.5" />
            Exportar CSV
          </ZincButton>
          <ZincButton size="sm" onClick={() => setActiveTab('Novo pedido')}>
            <Plus className="w-3.5 h-3.5" />
            Novo pedido
          </ZincButton>
        </div>
      </div>

      <div className="shrink-0">
        <ZincTabs tabs={PURCHASE_TABS} activeTab={activeTab} onChange={setActiveTab} />
      </div>

      {activeTab === 'Sugestões de compra' && (
        <div className="flex-1 min-h-0 overflow-y-auto flex flex-col gap-3 pr-1">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <ZincCard className="p-3.5">
              <span className="text-[0.72rem] text-[#526082]">Itens precisando reposição</span>
              <strong className="block text-[1.25rem] text-[#0E1A3B] tabular-nums">
                {suggestions.length}
              </strong>
            </ZincCard>
            <ZincCard className="p-3.5">
              <span className="text-[0.72rem] text-[#526082]">Investimento estimado sugerido</span>
              <strong className="block text-[1.25rem] text-[#163BB8] tabular-nums">
                {formatBRL(suggestions.reduce((s, i) => s + i.totalEstimadoCents, 0))}
              </strong>
            </ZincCard>
            <ZincCard className="p-3.5">
              <span className="text-[0.72rem] text-[#526082]">Pedidos em aberto</span>
              <strong className="block text-[1.25rem] text-[#15803D] tabular-nums">
                {formatBRL(totalOpenInvestmentCents)}
              </strong>
            </ZincCard>
          </div>

          <ZincCard className="p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <h2 className="text-[0.92rem] font-bold text-[#0E1A3B]">
                  Reposição inteligente por estoque mínimo, demanda perdida e manutenção
                </h2>
              </div>
              <ZincButton
                size="sm"
                disabled={suggestions.length === 0}
                onClick={handleLoadAllHighPriority}
              >
                <PackagePlus className="w-3.5 h-3.5" />
                Carregar prioritários no pedido
              </ZincButton>
            </div>

            {suggestions.length === 0 ? (
              <div className="rounded-xl border border-[#BBF7D0] bg-[#E7F8EE] p-4 flex items-center gap-2 text-[0.8rem] text-[#15803D]">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                Todo o estoque está acima do mínimo e sem demandas perdidas registradas.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-[0.76rem] border-collapse">
                  <thead>
                    <tr className="text-left text-[#526082] border-b border-[#DCE3F2]">
                      <th className="py-2 pr-2 font-semibold">Produto</th>
                      <th className="py-2 px-2 font-semibold">Prioridade</th>
                      <th className="py-2 px-2 font-semibold">Motivo</th>
                      <th className="py-2 px-2 font-semibold text-right">Atual / Mín.</th>
                      <th className="py-2 px-2 font-semibold text-right">Sugerido</th>
                      <th className="py-2 px-2 font-semibold text-right">Total est.</th>
                      <th className="py-2 pl-2 font-semibold text-right">Ação</th>
                    </tr>
                  </thead>
                  <tbody>
                    {suggestions.map((s) => {
                      const pm = PRIO_META[s.prioridade];
                      return (
                        <tr key={s.productId} className="border-b border-[#F1F5FC] last:border-b-0">
                          <td className="py-2 pr-2">
                            <div className="font-semibold text-[#0E1A3B]">{s.nome}</div>
                            <div className="text-[0.68rem] text-[#526082]">{s.codigo}</div>
                          </td>
                          <td className="py-2 px-2">
                            <span
                              className="px-2 py-0.5 rounded-md text-[0.68rem] font-semibold"
                              style={{ background: pm.bg, color: pm.color }}
                            >
                              {pm.label}
                            </span>
                          </td>
                          <td className="py-2 px-2 text-[#2E3D66]">{s.motivo}</td>
                          <td className="py-2 px-2 text-right tabular-nums">
                            {s.estoqueAtual} / {s.estoqueMinimo}
                          </td>
                          <td className="py-2 px-2 text-right font-bold tabular-nums text-[#163BB8]">
                            +{s.quantidadeSugerida} un
                          </td>
                          <td className="py-2 px-2 text-right font-semibold tabular-nums">
                            {formatBRL(s.totalEstimadoCents)}
                          </td>
                          <td className="py-2 pl-2 text-right">
                            <ZincButton size="sm" variant="secondary" onClick={() => handleLoadSuggestionIntoOrder(s)}>
                              Incluir
                            </ZincButton>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </ZincCard>
        </div>
      )}

      {activeTab === 'Pedidos' && (
        <div className="flex-1 min-h-0 overflow-y-auto flex flex-col gap-3 pr-1">
          <ZincCard className="p-3 flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-2 flex-wrap">
              <label className="text-[0.74rem] font-semibold text-[#526082]">Situação:</label>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'todos' | PurchaseOrderStatus)}
                className="h-8 rounded-lg border border-[#CED8EC] bg-white px-2 text-[0.76rem] text-[#0E1A3B]"
              >
                <option value="todos">Todos os pedidos</option>
                <option value="rascunho">Rascunho</option>
                <option value="enviado">Enviado ao fornecedor</option>
                <option value="recebido_parcial">Recebido parcial</option>
                <option value="recebido">Recebido</option>
                <option value="cancelado">Cancelado</option>
              </select>
            </div>
            <label className="inline-flex items-center gap-2 text-[0.74rem] text-[#0E1A3B] cursor-pointer">
              <input
                type="checkbox"
                checked={autoCreatePayable}
                onChange={(e) => setAutoCreatePayable(e.target.checked)}
              />
              Lançar em Contas a pagar ao receber
            </label>
          </ZincCard>

          {previewOrder && (
            <ZincCard className="p-3 flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <strong className="text-[0.82rem] text-[#0E1A3B]">
                  Prévia HTML/PDF — {previewOrder.numero}
                </strong>
                <div className="flex items-center gap-2">
                  <ZincButton
                    size="sm"
                    variant="gold"
                    onClick={() => {
                      const ok = printHtmlDocument(
                        previewHtml,
                        `Pedido_Compra_${previewOrder.numero}`,
                        'a4-portrait'
                      );
                      onNotify(
                        ok
                          ? 'Abrindo impressão do pedido de compra...'
                          : 'Use Baixar HTML para imprimir externamente.',
                        ok ? 'info' : 'warning'
                      );
                    }}
                  >
                    <Printer className="w-3.5 h-3.5" />
                    Imprimir / PDF
                  </ZincButton>
                  <ZincButton
                    size="sm"
                    onClick={() =>
                      downloadTextFile(
                        `zinc-pedido-${previewOrder.numero}.html`,
                        previewHtml,
                        'text/html;charset=utf-8'
                      )
                    }
                  >
                    <Download className="w-3.5 h-3.5" />
                    Baixar HTML
                  </ZincButton>
                  <ZincButton size="sm" variant="secondary" onClick={() => setPreviewOrderId(null)}>
                    Fechar
                  </ZincButton>
                </div>
              </div>
              <iframe
                title={`Prévia ${previewOrder.numero}`}
                sandbox=""
                srcDoc={previewHtml}
                className="w-full h-[360px] rounded-lg border border-[#DCE3F2] bg-white"
              />
            </ZincCard>
          )}

          {filteredOrders.length === 0 ? (
            <ZincCard className="p-6 text-center text-[0.82rem] text-[#526082]">
              Nenhum pedido de compra encontrado. Crie um novo pedido ou use as sugestões inteligentes.
            </ZincCard>
          ) : (
            <div className="flex flex-col gap-2.5 pb-3">
              {filteredOrders.map((order) => {
                const st = PURCHASE_STATUS_META[order.status];
                const prog = computeOrderReceiptProgress(order);
                const canReceive =
                  order.status !== 'recebido' && order.status !== 'cancelado';
                return (
                  <ZincCard key={order.id} className="p-4 flex flex-col gap-2.5">
                    <div className="flex items-start justify-between gap-3 flex-wrap">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <strong className="text-[0.92rem] text-[#0E1A3B]">{order.numero}</strong>
                          <span
                            className="px-2 py-0.5 rounded-md text-[0.68rem] font-semibold"
                            style={{ background: st.bg, color: st.color }}
                          >
                            {st.label}
                          </span>
                          {order.payableId && (
                            <span className="text-[0.68rem] font-semibold text-[#15803D]">
                              Financeiro lançado
                            </span>
                          )}
                        </div>
                        <div className="text-[0.75rem] text-[#526082] mt-0.5">
                          Fornecedor: <strong className="text-[#0E1A3B]">{order.supplierNome}</strong> · Emissão: {formatDateBR(order.dataEmissao)} · Previsão: {formatDateBR(order.previsaoEntrega)}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-[0.68rem] text-[#526082]">Total do pedido</div>
                        <strong className="text-[1.05rem] text-[#163BB8] tabular-nums">
                          {formatBRL(order.totalCents)}
                        </strong>
                      </div>
                    </div>

                    <div className="text-[0.73rem] text-[#2E3D66]">
                      {order.itens
                        .map((i) => `${i.quantidade}x ${i.nome} (receb.: ${i.quantidadeRecebida})`)
                        .join(' · ')}
                    </div>

                    <div className="flex items-center justify-between gap-3 flex-wrap">
                      <div className="flex items-center gap-2 min-w-[180px] flex-1 max-w-xs">
                        <div className="flex-1 h-2 rounded-full bg-[#DCE3F2] overflow-hidden">
                          <div
                            className="h-full bg-[#16A34A] transition-all"
                            style={{ width: `${prog.percent}%` }}
                          />
                        </div>
                        <span className="text-[0.69rem] font-semibold text-[#526082] tabular-nums">
                          {prog.totalReceived}/{prog.totalOrdered} ({prog.percent}%)
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <ZincButton size="sm" variant="secondary" onClick={() => handleSendWhatsApp(order)}>
                          <MessageCircle className="w-3.5 h-3.5 text-[#16A34A]" />
                          WhatsApp
                        </ZincButton>
                        <ZincButton
                          size="sm"
                          variant="secondary"
                          onClick={() => setPreviewOrderId(previewOrderId === order.id ? null : order.id)}
                        >
                          <FileText className="w-3.5 h-3.5" />
                          PDF
                        </ZincButton>
                        {canReceive && (
                          <ZincButton size="sm" onClick={() => handleReceiveFull(order)}>
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Receber no estoque
                          </ZincButton>
                        )}
                        {canReceive && (
                          <ZincButton
                            size="sm"
                            variant="secondary"
                            onClick={() => {
                              cancelOrder(order.id);
                              onNotify(`Pedido ${order.numero} cancelado.`, 'info');
                            }}
                          >
                            Cancelar
                          </ZincButton>
                        )}
                      </div>
                    </div>
                  </ZincCard>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeTab === 'Novo pedido' && (
        <div className="flex-1 min-h-0 overflow-y-auto pr-1 pb-3">
          <ZincCard className="p-4 flex flex-col gap-3 max-w-4xl">
            <h2 className="text-[0.95rem] font-bold text-[#0E1A3B]">Novo Pedido de Compra</h2>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="text-[0.72rem] font-semibold text-[#526082] block mb-1">
                  Fornecedor cadastrado
                </label>
                <select
                  value={supplierId}
                  onChange={(e) => setSupplierId(e.target.value)}
                  className="w-full h-9 rounded-lg border border-[#CED8EC] bg-white px-2 text-[0.78rem]"
                >
                  <option value="">Outro fornecedor (digitar)</option>
                  {activeSuppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nome}
                    </option>
                  ))}
                </select>
              </div>
              {!supplierId && (
                <>
                  <div>
                    <label className="text-[0.72rem] font-semibold text-[#526082] block mb-1">
                      Nome do fornecedor
                    </label>
                    <input
                      value={supplierCustomName}
                      onChange={(e) => setSupplierCustomName(e.target.value)}
                      placeholder="Ex: Cadeiras Brasil LTDA"
                      className="w-full h-9 rounded-lg border border-[#CED8EC] bg-white px-2.5 text-[0.78rem]"
                    />
                  </div>
                  <div>
                    <label className="text-[0.72rem] font-semibold text-[#526082] block mb-1">
                      WhatsApp do fornecedor
                    </label>
                    <input
                      value={supplierCustomPhone}
                      onChange={(e) => setSupplierCustomPhone(e.target.value)}
                      placeholder="(11) 99999-0000"
                      className="w-full h-9 rounded-lg border border-[#CED8EC] bg-white px-2.5 text-[0.78rem]"
                    />
                  </div>
                </>
              )}
              <div>
                <label className="text-[0.72rem] font-semibold text-[#526082] block mb-1">
                  Previsão de entrega
                </label>
                <input
                  type="date"
                  value={previsaoEntrega}
                  onChange={(e) => setPrevisaoEntrega(e.target.value)}
                  className="w-full h-9 rounded-lg border border-[#CED8EC] bg-white px-2.5 text-[0.78rem]"
                />
              </div>
            </div>

            <div className="flex items-end gap-2 pt-1 flex-wrap">
              <div className="flex-1 min-w-[220px]">
                <label className="text-[0.72rem] font-semibold text-[#526082] block mb-1">
                  Adicionar produto do catálogo
                </label>
                <select
                  value={selectedProductId}
                  onChange={(e) => setSelectedProductId(e.target.value)}
                  className="w-full h-9 rounded-lg border border-[#CED8EC] bg-white px-2 text-[0.78rem]"
                >
                  <option value="">Selecione um produto...</option>
                  {catalog
                    .filter((p) => p.tipo !== 'servico')
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.codigo} — {p.nome} (estoque: {p.estoqueTotal})
                      </option>
                    ))}
                </select>
              </div>
              <ZincButton variant="secondary" onClick={handleAddProductToDraft} disabled={!selectedProductId}>
                <Plus className="w-3.5 h-3.5" />
                Adicionar item
              </ZincButton>
            </div>

            {draftItems.length > 0 && (
              <div className="overflow-x-auto border border-[#DCE3F2] rounded-xl">
                <table className="w-full text-[0.76rem] border-collapse">
                  <thead>
                    <tr className="bg-[#F3F6FC] text-left text-[#526082] border-b border-[#DCE3F2]">
                      <th className="p-2 font-semibold">Item</th>
                      <th className="p-2 font-semibold w-24 text-right">Qtd</th>
                      <th className="p-2 font-semibold w-32 text-right">Custo unit. (R$)</th>
                      <th className="p-2 font-semibold w-28 text-right">Subtotal</th>
                      <th className="p-2 w-10" />
                    </tr>
                  </thead>
                  <tbody>
                    {draftItems.map((item) => {
                      const unit = Math.max(0, parseBRLToCents(item.custoText) ?? 0);
                      return (
                        <tr key={item.productId} className="border-b border-[#F1F5FC] last:border-b-0">
                          <td className="p-2">
                            <div className="font-semibold text-[#0E1A3B]">{item.nome}</div>
                            <div className="text-[0.67rem] text-[#526082]">{item.codigo}</div>
                          </td>
                          <td className="p-2 text-right">
                            <input
                              type="number"
                              min={1}
                              value={item.quantidade}
                              onChange={(e) =>
                                setDraftItems((prev) =>
                                  prev.map((d) =>
                                    d.productId === item.productId
                                      ? { ...d, quantidade: Math.max(1, Number(e.target.value) || 1) }
                                      : d
                                  )
                                )
                              }
                              className="h-8 w-20 rounded-lg border border-[#CED8EC] px-2 text-right tabular-nums"
                            />
                          </td>
                          <td className="p-2 text-right">
                            <input
                              type="text"
                              value={item.custoText}
                              onChange={(e) =>
                                setDraftItems((prev) =>
                                  prev.map((d) =>
                                    d.productId === item.productId ? { ...d, custoText: e.target.value } : d
                                  )
                                )
                              }
                              className="h-8 w-28 rounded-lg border border-[#CED8EC] px-2 text-right tabular-nums"
                            />
                          </td>
                          <td className="p-2 text-right font-semibold tabular-nums">
                            {formatBRL(multiplyCents(unit, item.quantidade))}
                          </td>
                          <td className="p-2 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                setDraftItems((prev) => prev.filter((d) => d.productId !== item.productId))
                              }
                              className="text-[#DC2626] hover:opacity-75 p-1"
                              title="Remover item"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="text-[0.72rem] font-semibold text-[#526082] block mb-1">
                  Frete previsto (R$)
                </label>
                <input
                  value={freteText}
                  onChange={(e) => setFreteText(e.target.value)}
                  className="w-full h-9 rounded-lg border border-[#CED8EC] bg-white px-2.5 text-[0.78rem] text-right tabular-nums"
                />
              </div>
              <div>
                <label className="text-[0.72rem] font-semibold text-[#526082] block mb-1">
                  Desconto negociado (R$)
                </label>
                <input
                  value={descontoText}
                  onChange={(e) => setDescontoText(e.target.value)}
                  className="w-full h-9 rounded-lg border border-[#CED8EC] bg-white px-2.5 text-[0.78rem] text-right tabular-nums"
                />
              </div>
              <div className="rounded-xl bg-[#E8EEFC] border border-[#D7E2FA] px-3 py-2 flex flex-col justify-center text-right">
                <span className="text-[0.68rem] text-[#163BB8] font-semibold">Total estimado</span>
                <strong className="text-[1.15rem] text-[#0E1A3B] tabular-nums">
                  {formatBRL(draftTotalCents)}
                </strong>
              </div>
            </div>

            <div>
              <label className="text-[0.72rem] font-semibold text-[#526082] block mb-1">
                Observações para o fornecedor
              </label>
              <textarea
                rows={2}
                value={observacoes}
                onChange={(e) => setObservacoes(e.target.value)}
                placeholder="Ex: Entregar no portão de carga das 08h às 17h."
                className="w-full rounded-lg border border-[#CED8EC] bg-white p-2 text-[0.78rem]"
              />
            </div>

            <div className="flex justify-end gap-2">
              <ZincButton variant="secondary" onClick={() => setActiveTab('Pedidos')}>
                Ver pedidos
              </ZincButton>
              <ZincButton onClick={handleCreateOrder}>
                Salvar pedido de compra
              </ZincButton>
            </div>
          </ZincCard>
        </div>
      )}
    </div>
  );
};
