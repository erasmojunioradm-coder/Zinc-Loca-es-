import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRightCircle,
  Calculator,
  CheckCircle2,
  ClipboardCopy,
  Download,
  MessageCircle,
  Printer,
  RotateCcw,
  Save,
  Trash2,
} from 'lucide-react';
import {
  ZincButton,
  ZincCard,
  ZincInput,
  ZincSelect,
  ZincStatusTag,
  ZincTabs,
} from '../../shared/ui';
import { generateId } from '../../shared/utils/codes';
import { addDaysLocal, formatDateBR, todayLocal } from '../../shared/utils/dates';
import { formatBRL, parseBRLToCents } from '../../shared/utils/money';
import { useAccessStore } from '../acesso/accessStore';
import { useMaxDiscountPercent } from '../acesso/permissions';
import { useCatalogStore } from '../catalogo/catalogStore';
import { useCustomersStore } from '../clientes/customersStore';
import { useStockStore } from '../estoque/stockStore';
import { normalizeBrPhoneForWa } from '../whatsapp/whatsappProvider';
import { useKitsGalleryStore } from '../kits_galeria/kitsGalleryStore';
import { useAdvancedRentalsStore } from '../locacao/advanced/advancedStore';
import { useRentalsStore } from '../locacao/rentalsStore';
import { useQuotesStore } from '../orcamentos/quotesStore';
import type { QuoteItemLine } from '../orcamentos/types';
import {
  CALC_CATEGORY_LABELS,
  EVENT_PRESETS,
  TABLE_FORMAT_LABELS,
  buildCalculatorCsv,
  buildCalculatorWhatsAppText,
  resolveEventCalculation,
} from './calculatorEngine';
import { useCalculatorStore } from './calculatorStore';
import type {
  EventCalcInput,
  EventPresetId,
  SavedCalculation,
  TableLayoutId,
} from './types';

const CALC_TABS = ['Calcular evento', 'Simulações salvas', 'Fórmulas e margens'];

function createDefaultInput(freteBaseCents: number): EventCalcInput {
  const baseEventDate = addDaysLocal(todayLocal(), 30);
  const preset = EVENT_PRESETS.casamento;
  return {
    eventoTipo: 'casamento',
    formatoMesas: preset.defaultLayout,
    lugaresPorMesa: preset.defaultSeats,
    convidados: 100,
    criancas: 10,
    incluirTextil: preset.incluirTextil,
    incluirLoucas: preset.incluirLoucas,
    incluirBuffet: preset.incluirBuffet,
    incluirBar: preset.incluirBar,
    incluirDecoracao: preset.incluirDecoracao,
    margemSegurancaPercent: preset.defaultMarginPercent,
    dataRetirada: addDaysLocal(baseEventDate, -1),
    dataEvento: baseEventDate,
    dataDevolucao: addDaysLocal(baseEventDate, 2),
    incluirFrete: true,
    freteCents: freteBaseCents,
    descontoPercent: 0,
  };
}

export const CalculatorView: React.FC<{
  actorName: string;
  onOpenQuotes?: () => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ actorName, onOpenQuotes, onNotify }) => {
  const maxDiscountPercent = useMaxDiscountPercent();
  const ratios = useCalculatorStore((s) => s.ratios);
  const saved = useCalculatorStore((s) => s.saved);
  const saveSimulation = useCalculatorStore((s) => s.saveSimulation);
  const deleteSimulation = useCalculatorStore((s) => s.deleteSimulation);
  const updateRatios = useCalculatorStore((s) => s.updateRatios);
  const resetRatios = useCalculatorStore((s) => s.resetRatios);

  const catalog = useCatalogStore((s) => s.items);
  const rentals = useRentalsStore((s) => s.rentals);
  const maintenanceOrders = useStockStore((s) => s.maintenanceOrders);
  const thirdPartyItems = useStockStore((s) => s.thirdPartyItems);
  const kits = useKitsGalleryStore((s) => s.kits);
  const optionHolds = useAdvancedRentalsStore((s) => s.optionHolds);
  const customers = useCustomersStore((s) => s.customers);
  const company = useAccessStore((s) => s.company);
  const createQuote = useQuotesStore((s) => s.createQuote);

  const [tab, setTab] = useState('Calcular evento');
  const [input, setInput] = useState<EventCalcInput>(() =>
    createDefaultInput(ratios.freteBaseCents)
  );
  const [freteText, setFreteText] = useState(() =>
    (ratios.freteBaseCents / 100).toFixed(2).replace('.', ',')
  );
  const [simTitulo, setSimTitulo] = useState('Casamento · 100 convidados');
  const [selectedCustomerId, setSelectedCustomerId] = useState(customers[0]?.id ?? '');
  const [overridesQty, setOverridesQty] = useState<Record<string, number>>({});
  const [overridesProductId, setOverridesProductId] = useState<Record<string, string>>({});

  const activeCatalogOptions = useMemo(
    () =>
      catalog
        .filter((i) => !i.excluidoEm && i.status === 'ativo' && i.tipo !== 'servico')
        .map((i) => ({
          value: i.id,
          label: `${i.nome} (${formatBRL(i.valorLocacaoCents)})`,
        })),
    [catalog]
  );

  const result = useMemo(
    () =>
      resolveEventCalculation({
        input,
        ratios,
        catalog,
        rentals,
        maintenanceOrders,
        thirdPartyItems,
        overridesQty,
        overridesProductId,
        todayIso: todayLocal(),
        kits,
        optionHolds,
      }),
    [input, ratios, catalog, rentals, maintenanceOrders, thirdPartyItems, overridesQty, overridesProductId, kits, optionHolds]
  );

  const applyPreset = (presetId: EventPresetId) => {
    const preset = EVENT_PRESETS[presetId];
    setInput((prev) => ({
      ...prev,
      eventoTipo: presetId,
      formatoMesas: preset.defaultLayout,
      lugaresPorMesa: preset.defaultSeats,
      margemSegurancaPercent: preset.defaultMarginPercent,
      incluirTextil: preset.incluirTextil,
      incluirLoucas: preset.incluirLoucas,
      incluirBuffet: preset.incluirBuffet,
      incluirBar: preset.incluirBar,
      incluirDecoracao: preset.incluirDecoracao,
    }));
    setOverridesQty({});
    setSimTitulo(`${preset.label} · ${input.convidados} convidados`);
  };

  const handleEventDateChange = (newEventDate: string) => {
    if (!newEventDate) return;
    setInput((prev) => ({
      ...prev,
      dataEvento: newEventDate,
      dataRetirada: addDaysLocal(newEventDate, -1),
      dataDevolucao: addDaysLocal(newEventDate, 2),
    }));
  };

  const handleFreteBlur = () => {
    const cents = parseBRLToCents(freteText);
    const safeCents = Math.max(0, cents ?? 0);
    setInput((prev) => ({ ...prev, freteCents: safeCents }));
    setFreteText((safeCents / 100).toFixed(2).replace('.', ','));
  };

  const handleSaveSimulation = () => {
    const cli = customers.find((c) => c.id === selectedCustomerId);
    const entry = saveSimulation({
      titulo: simTitulo || `${EVENT_PRESETS[input.eventoTipo].label} · ${input.convidados} conv.`,
      clienteNome: cli?.nome ?? 'Cliente em consulta',
      input,
      overridesQty,
      overridesProductId,
      totalEstimadoCents: result.summary.totalCents,
      totalPecas: result.summary.totalPecas,
    });
    onNotify(`Simulação “${entry.titulo}” salva com sucesso!`, 'success');
  };

  const handleLoadSimulation = (sim: SavedCalculation) => {
    setInput(sim.input);
    setFreteText((sim.input.freteCents / 100).toFixed(2).replace('.', ','));
    setOverridesQty(sim.overridesQty);
    setOverridesProductId(sim.overridesProductId);
    setSimTitulo(sim.titulo);
    setTab('Calcular evento');
    onNotify(`Simulação “${sim.titulo}” carregada.`, 'info');
  };

  const handleCreateQuoteFromResult = (
    targetInput: EventCalcInput = input,
    targetResult = result,
    targetCustomerId = selectedCustomerId
  ) => {
    const cli = customers.find((c) => c.id === targetCustomerId) ?? customers[0];
    if (!cli) {
      onNotify('Cadastre ao menos um cliente para gerar orçamento.', 'warning');
      return;
    }

    const itens: QuoteItemLine[] = targetResult.lines
      .filter((l) => l.productId && l.quantidadeFinal > 0)
      .map((l) => ({
        id: `qi-${generateId().slice(0, 8)}`,
        productId: l.productId as string,
        codigo: l.productCodigo,
        nome: l.productNome,
        tipo: 'produto',
        quantidade: l.quantidadeFinal,
        valorUnitarioCents: l.valorUnitarioCents,
        valorReposicaoCents: l.valorReposicaoCents,
      }));

    if (itens.length === 0) {
      onNotify('Vincule ao menos um produto do catálogo antes de gerar o orçamento.', 'warning');
      return;
    }

    const quote = createQuote({
      clienteId: cli.id,
      clienteNome: cli.nome,
      clienteTelefone: cli.telefone,
      eventoTipo: EVENT_PRESETS[targetInput.eventoTipo].label,
      convidados: Math.max(1, targetInput.convidados + targetInput.criancas),
      localEvento: 'A confirmar',
      dataRetirada: targetInput.dataRetirada,
      dataEvento: targetInput.dataEvento,
      dataDevolucaoPrevista: targetInput.dataDevolucao,
      validadeAte: addDaysLocal(todayLocal(), 7),
      atendente: actorName,
      itens,
      freteCents: targetResult.summary.freteCents,
      descontoCents: targetResult.summary.descontoCents,
      sinalPercent: targetResult.summary.sinalPercent,
      mostrarValorUnitario: true,
      observacoes: `Gerado pela Calculadora de Eventos (${TABLE_FORMAT_LABELS[targetInput.formatoMesas]}, margem ${targetInput.margemSegurancaPercent}%).`,
      holdOption24h: false,
    });

    onNotify(`Orçamento ${quote.numero} criado com ${itens.length} item(ns)!`, 'success');
    onOpenQuotes?.();
  };

  const handleCopyWhatsApp = async () => {
    const text = buildCalculatorWhatsAppText(result, company.nomeFantasia);
    try {
      await navigator.clipboard.writeText(text);
      onNotify('Resumo formatado copiado para a área de transferência!', 'success');
    } catch {
      onNotify('Não foi possível copiar automaticamente.', 'warning');
    }
  };

  const handleOpenWhatsApp = () => {
    const text = buildCalculatorWhatsAppText(result, company.nomeFantasia);
    const cli = customers.find((c) => c.id === selectedCustomerId);
    const phoneDigits = (cli?.telefone || '').replace(/\D/g, '');
    const waPhone = phoneDigits.length >= 10 ? normalizeBrPhoneForWa(phoneDigits) : '';
    const url = `https://wa.me/${waPhone}?text=${encodeURIComponent(text)}`;
    const link = document.createElement('a');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.click();
    onNotify('Abrindo WhatsApp com a estimativa do evento.', 'info');
  };

  const handleExportCsv = () => {
    const csv = buildCalculatorCsv(result);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `calculadora_evento_${input.dataEvento}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onNotify('Planilha CSV da estimativa exportada com sucesso!', 'success');
  };

  return (
    <div className="w-full h-full flex flex-col gap-3.5 p-[1.25rem] min-h-0 overflow-hidden bg-[#F1F5FC]">
      {/* Cabeçalho */}
      <div className="flex items-start justify-between gap-4 shrink-0 flex-wrap">
        <div>
          <h1 className="text-[1.45rem] font-extrabold tracking-tight text-[#0E1A3B] leading-tight">
            Calculadora de Eventos
          </h1>
          <p className="text-[0.8rem] text-[#526082] mt-0.5">
            Estime quantidades, cruze com seu estoque real na data e converta em orçamento com 1 clique.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap zinc-no-print">
          <ZincButton variant="secondary" size="sm" onClick={handleCopyWhatsApp}>
            <ClipboardCopy className="w-3.5 h-3.5" />
            Copiar resumo
          </ZincButton>
          <ZincButton variant="secondary" size="sm" onClick={handleOpenWhatsApp}>
            <MessageCircle className="w-3.5 h-3.5 text-[#16A34A]" />
            WhatsApp
          </ZincButton>
          <ZincButton variant="secondary" size="sm" onClick={handleExportCsv}>
            <Download className="w-3.5 h-3.5" />
            CSV
          </ZincButton>
          <ZincButton variant="secondary" size="sm" onClick={() => window.print()}>
            <Printer className="w-3.5 h-3.5" />
            Imprimir
          </ZincButton>
          <ZincButton size="sm" onClick={() => handleCreateQuoteFromResult()}>
            <ArrowRightCircle className="w-3.5 h-3.5" />
            Gerar Orçamento
          </ZincButton>
        </div>
      </div>

      <div className="shrink-0 zinc-no-print">
        <ZincTabs tabs={CALC_TABS} activeTab={tab} onChange={setTab} />
      </div>

      {/* ABA 1: CALCULAR EVENTO */}
      {tab === 'Calcular evento' && (
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[20.5rem_1fr] gap-3.5 overflow-hidden">
          {/* Painel esquerdo: parâmetros */}
          <ZincCard className="p-4 flex flex-col gap-3 min-h-0 overflow-y-auto">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-[#E8EEFC] text-[#163BB8] flex items-center justify-center shrink-0">
                <Calculator className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2 className="text-[0.88rem] font-bold text-[#0E1A3B] leading-tight">
                  Dados do evento
                </h2>
                <p className="text-[0.7rem] text-[#526082] truncate">
                  {EVENT_PRESETS[input.eventoTipo].descricao}
                </p>
              </div>
            </div>

            <ZincSelect
              label="Tipo de evento"
              value={input.eventoTipo}
              onChange={(e) => applyPreset(e.target.value as EventPresetId)}
              options={Object.values(EVENT_PRESETS).map((p) => ({
                value: p.id,
                label: p.label,
              }))}
            />

            <ZincSelect
              label="Formato das mesas"
              value={input.formatoMesas}
              onChange={(e) =>
                setInput((prev) => ({
                  ...prev,
                  formatoMesas: e.target.value as TableLayoutId,
                }))
              }
              options={Object.entries(TABLE_FORMAT_LABELS).map(([value, label]) => ({
                value,
                label,
              }))}
            />

            <div className="grid grid-cols-2 gap-2.5">
              <ZincInput
                label="Adultos"
                type="number"
                min={0}
                max={5000}
                value={String(input.convidados)}
                onChange={(e) =>
                  setInput((prev) => ({
                    ...prev,
                    convidados: Math.max(0, Math.min(5000, parseInt(e.target.value || '0', 10) || 0)),
                  }))
                }
              />
              <ZincInput
                label="Crianças"
                type="number"
                min={0}
                max={1000}
                value={String(input.criancas)}
                onChange={(e) =>
                  setInput((prev) => ({
                    ...prev,
                    criancas: Math.max(0, Math.min(1000, parseInt(e.target.value || '0', 10) || 0)),
                  }))
                }
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <ZincSelect
                label="Lugares / mesa"
                value={String(input.lugaresPorMesa)}
                onChange={(e) =>
                  setInput((prev) => ({
                    ...prev,
                    lugaresPorMesa: (Number(e.target.value) as 6 | 8 | 10) || 8,
                  }))
                }
                options={[
                  { value: '6', label: '6 lugares' },
                  { value: '8', label: '8 lugares' },
                  { value: '10', label: '10 lugares' },
                ]}
              />
              <ZincInput
                label="Margem extra (%)"
                type="number"
                min={0}
                max={50}
                value={String(input.margemSegurancaPercent)}
                onChange={(e) =>
                  setInput((prev) => ({
                    ...prev,
                    margemSegurancaPercent: Math.max(
                      0,
                      Math.min(50, parseInt(e.target.value || '0', 10) || 0)
                    ),
                  }))
                }
              />
            </div>

            {/* Datas para checagem real de estoque */}
            <div className="pt-2 border-t border-[#DCE3F2] flex flex-col gap-2">
              <p className="text-[0.72rem] font-bold uppercase tracking-wider text-[#526082]">
                Datas (checagem de estoque)
              </p>
              <ZincInput
                label="Data do evento"
                type="date"
                value={input.dataEvento}
                onChange={(e) => handleEventDateChange(e.target.value)}
              />
              <div className="grid grid-cols-2 gap-2">
                <ZincInput
                  label="Retirada"
                  type="date"
                  value={input.dataRetirada}
                  onChange={(e) =>
                    setInput((prev) => ({ ...prev, dataRetirada: e.target.value }))
                  }
                />
                <ZincInput
                  label="Devolução"
                  type="date"
                  value={input.dataDevolucao}
                  onChange={(e) =>
                    setInput((prev) => ({ ...prev, dataDevolucao: e.target.value }))
                  }
                />
              </div>
            </div>

            {/* Seções incluídas */}
            <div className="pt-2 border-t border-[#DCE3F2] flex flex-col gap-1.5">
              <p className="text-[0.72rem] font-bold uppercase tracking-wider text-[#526082] mb-0.5">
                Incluir no cálculo
              </p>
              {(
                [
                  ['incluirTextil', 'Toalhas e guardanapos'],
                  ['incluirLoucas', 'Sousplats, pratos, taças e talheres'],
                  ['incluirBuffet', 'Aparadores e serviço de buffet'],
                  ['incluirBar', 'Ponto de bar / apoio de bebidas'],
                  ['incluirDecoracao', 'Centros de mesa e boleiras'],
                ] as const
              ).map(([field, label]) => (
                <label
                  key={field}
                  className="flex items-center gap-2 text-[0.78rem] text-[#0E1A3B] cursor-pointer select-none"
                >
                  <input
                    type="checkbox"
                    checked={input[field]}
                    onChange={(e) =>
                      setInput((prev) => ({ ...prev, [field]: e.target.checked }))
                    }
                    className="rounded border-[#C8C4E3] text-[#163BB8] focus:ring-[#163BB8]"
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>

            {/* Frete / Desconto / Cliente */}
            <div className="pt-2 border-t border-[#DCE3F2] flex flex-col gap-2.5">
              <div className="grid grid-cols-2 gap-2.5 items-end">
                <label className="flex flex-col gap-1">
                  <span className="flex items-center gap-1.5 text-[0.76rem] font-semibold text-[#2E3D66]">
                    <input
                      type="checkbox"
                      checked={input.incluirFrete}
                      onChange={(e) =>
                        setInput((prev) => ({ ...prev, incluirFrete: e.target.checked }))
                      }
                      className="rounded border-[#C8C4E3] text-[#163BB8]"
                    />
                    Frete (R$)
                  </span>
                  <input
                    type="text"
                    disabled={!input.incluirFrete}
                    value={freteText}
                    onChange={(e) => setFreteText(e.target.value)}
                    onBlur={handleFreteBlur}
                    className="w-full rounded-[0.65rem] border border-[#CED8EC] bg-white disabled:bg-[#F1F5FC] px-3 py-2 text-[0.82rem] text-[#0E1A3B] zinc-tabular focus:border-[#163BB8] focus:outline-none"
                  />
                </label>
                <div>
                  <ZincInput
                    label="Desconto (%)"
                    type="number"
                    min={0}
                    max={maxDiscountPercent}
                    value={String(input.descontoPercent)}
                    onChange={(e) => {
                      setInput((prev) => ({
                        ...prev,
                        descontoPercent: Math.max(
                          0,
                          Math.min(maxDiscountPercent, parseFloat(e.target.value || '0') || 0)
                        ),
                      }));
                    }}
                  />
                  <p className="mt-1 text-[0.67rem] text-[#7C88A8]">
                    Máx. permitido: {maxDiscountPercent}%
                  </p>
                </div>
              </div>

              {customers.length > 0 && (
                <ZincSelect
                  label="Cliente (opcional para orçamento/WhatsApp)"
                  value={selectedCustomerId}
                  onChange={(e) => setSelectedCustomerId(e.target.value)}
                  options={customers.map((c) => ({ value: c.id, label: c.nome }))}
                />
              )}

              <ZincInput
                label="Nome da simulação"
                value={simTitulo}
                onChange={(e) => setSimTitulo(e.target.value)}
                placeholder="Ex.: Casamento Mariana 150 conv."
              />

              <div className="flex gap-2">
                <ZincButton
                  variant="secondary"
                  size="sm"
                  onClick={handleSaveSimulation}
                  className="flex-1"
                >
                  <Save className="w-3.5 h-3.5" />
                  Salvar
                </ZincButton>
                <ZincButton
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setOverridesQty({});
                    setOverridesProductId({});
                    onNotify('Quantidades manuais e vínculos restaurados.', 'info');
                  }}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Resetar
                </ZincButton>
              </div>
            </div>
          </ZincCard>

          {/* Painel direito: KPIs + lista inteligente */}
          <div className="flex flex-col gap-3 min-h-0 overflow-hidden">
            {/* KPIs */}
            <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 shrink-0">
              <ZincCard className="p-3.5">
                <p className="text-[0.72rem] font-semibold text-[#526082]">Valor único estimado</p>
                <p className="text-[1.25rem] font-extrabold text-[#163BB8] zinc-tabular mt-0.5">
                  {formatBRL(result.summary.totalCents)}
                </p>
                <p className="text-[0.68rem] text-[#7C88A8] mt-0.5">
                  Subtotal {formatBRL(result.summary.subtotalCents)}
                </p>
              </ZincCard>

              <ZincCard className="p-3.5">
                <p className="text-[0.72rem] font-semibold text-[#526082]">
                  Sinal sugerido ({result.summary.sinalPercent}%)
                </p>
                <p className="text-[1.25rem] font-extrabold text-[#0E1A3B] zinc-tabular mt-0.5">
                  {formatBRL(result.summary.sinalCents)}
                </p>
                <p className="text-[0.68rem] text-[#7C88A8] mt-0.5">
                  Reposição {formatBRL(result.summary.reposicaoTotalCents)}
                </p>
              </ZincCard>

              <ZincCard className="p-3.5">
                <p className="text-[0.72rem] font-semibold text-[#526082]">Estrutura e volume</p>
                <p className="text-[1.25rem] font-extrabold text-[#0E1A3B] zinc-tabular mt-0.5">
                  {result.summary.totalPecas} peças
                </p>
                <p className="text-[0.68rem] text-[#7C88A8] mt-0.5">
                  {result.summary.mesasConvidados} mesas
                  {result.summary.mesasBistro > 0 ? ` · ${result.summary.mesasBistro} bistrôs` : ''}
                </p>
              </ZincCard>

              <ZincCard className="p-3.5">
                <p className="text-[0.72rem] font-semibold text-[#526082]">Estoque na data</p>
                <div className="flex items-center gap-1.5 mt-1">
                  {result.summary.itensComFalta > 0 ? (
                    <>
                      <AlertTriangle className="w-4 h-4 text-[#D97706] shrink-0" />
                      <span className="text-[1rem] font-extrabold text-[#B45309] zinc-tabular">
                        {result.summary.itensComFalta} com falta
                      </span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0" />
                      <span className="text-[1rem] font-extrabold text-[#15803D] zinc-tabular">
                        {result.summary.itensDisponiveis} livres
                      </span>
                    </>
                  )}
                </div>
                <p className="text-[0.68rem] text-[#7C88A8] mt-0.5">
                  {result.summary.itensSemVinculo > 0
                    ? `${result.summary.itensSemVinculo} sem vínculo no catálogo`
                    : `Período ${formatDateBR(input.dataRetirada)} → ${formatDateBR(input.dataDevolucao)}`}
                </p>
              </ZincCard>
            </div>

            {/* Tabela de itens sugeridos */}
            <ZincCard className="flex-1 min-h-0 flex flex-col overflow-hidden">
              <div className="px-4 py-2.5 border-b border-[#DCE3F2] flex items-center justify-between gap-2 shrink-0">
                <div>
                  <h3 className="text-[0.86rem] font-bold text-[#0E1A3B]">
                    Lista inteligente de itens ({result.lines.length})
                  </h3>
                  <p className="text-[0.7rem] text-[#526082]">
                    Ajuste a quantidade ou troque o produto real vinculado conforme a preferência do cliente.
                  </p>
                </div>
                {input.descontoPercent > 0 && (
                  <ZincStatusTag
                    label={`Desconto ${input.descontoPercent}% (-${formatBRL(result.summary.descontoCents)})`}
                    bg="#E7F8EE"
                    color="#15803D"
                  />
                )}
              </div>

              <div className="flex-1 min-h-0 overflow-auto">
                {result.lines.length === 0 ? (
                  <div className="h-full flex items-center justify-center p-8 text-center text-[0.82rem] text-[#7C88A8]">
                    Informe ao menos 1 convidado (adulto ou criança) para calcular a estrutura do evento.
                  </div>
                ) : (
                  <table className="w-full text-left border-collapse">
                    <thead className="sticky top-0 bg-[#F5F8FE] z-10 text-[0.7rem] font-bold uppercase tracking-wider text-[#526082] border-b border-[#DCE3F2]">
                      <tr>
                        <th className="py-2.5 px-3">Item sugerido</th>
                        <th className="py-2.5 px-3">Produto do catálogo</th>
                        <th className="py-2.5 px-3 w-24 text-center">Qtd</th>
                        <th className="py-2.5 px-3 text-right">Unitário</th>
                        <th className="py-2.5 px-3 text-right">Subtotal</th>
                        <th className="py-2.5 px-3 text-right">Estoque</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1EFFA] text-[0.78rem]">
                      {result.lines.map((line) => (
                        <tr key={line.key} className="hover:bg-[#F5F8FE] transition-colors">
                          <td className="py-2 px-3 align-middle">
                            <p className="font-semibold text-[#0E1A3B]">{line.nome}</p>
                            <p className="text-[0.68rem] text-[#526082]">
                              {CALC_CATEGORY_LABELS[line.categoria]} · {line.explicacao}
                            </p>
                          </td>
                          <td className="py-2 px-3 align-middle max-w-[16rem]">
                            <select
                              value={line.productId ?? ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                setOverridesProductId((prev) => {
                                  const next = { ...prev };
                                  if (val) next[line.key] = val;
                                  else delete next[line.key];
                                  return next;
                                });
                              }}
                              className="w-full rounded-lg border border-[#CED8EC] bg-white px-2 py-1 text-[0.74rem] text-[#0E1A3B] focus:border-[#163BB8] focus:outline-none"
                            >
                              {!line.productId && (
                                <option value="">Sem vínculo automático — escolha...</option>
                              )}
                              {activeCatalogOptions.map((opt) => (
                                <option key={opt.value} value={opt.value}>
                                  {opt.label}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-2 px-3 align-middle text-center">
                            <input
                              type="number"
                              min={0}
                              max={9999}
                              value={String(line.quantidadeFinal)}
                              onChange={(e) => {
                                const qty = Math.max(
                                  0,
                                  Math.min(9999, parseInt(e.target.value || '0', 10) || 0)
                                );
                                setOverridesQty((prev) => ({ ...prev, [line.key]: qty }));
                              }}
                              aria-label={`Quantidade de ${line.nome}`}
                              className="w-16 text-center rounded-lg border border-[#CED8EC] bg-white px-1.5 py-1 text-[0.78rem] font-bold text-[#0E1A3B] zinc-tabular focus:border-[#163BB8] focus:outline-none"
                            />
                          </td>
                          <td className="py-2 px-3 align-middle text-right zinc-tabular text-[#2E3D66]">
                            {line.productId ? formatBRL(line.valorUnitarioCents) : '—'}
                          </td>
                          <td className="py-2 px-3 align-middle text-right zinc-tabular font-bold text-[#0E1A3B]">
                            {line.productId ? formatBRL(line.subtotalCents) : '—'}
                          </td>
                          <td className="py-2 px-3 align-middle text-right">
                            {line.statusDisponibilidade === 'disponivel' && (
                              <ZincStatusTag
                                label={`Livre (${line.disponivelQty ?? 0})`}
                                bg="#E7F8EE"
                                color="#15803D"
                              />
                            )}
                            {line.statusDisponibilidade === 'parcial' && (
                              <ZincStatusTag
                                label={`Faltam ${line.faltamQty}`}
                                bg="#FEF3C7"
                                color="#B45309"
                              />
                            )}
                            {line.statusDisponibilidade === 'indisponivel' && (
                              <ZincStatusTag
                                label={`Indisp. (${line.disponivelQty ?? 0})`}
                                bg="#FEE2E2"
                                color="#B91C1C"
                              />
                            )}
                            {line.statusDisponibilidade === 'sem_vinculo' && (
                              <ZincStatusTag label="Sem item" bg="#F3F4F6" color="#4B5563" />
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </ZincCard>
          </div>
        </div>
      )}

      {/* ABA 2: SIMULAÇÕES SALVAS */}
      {tab === 'Simulações salvas' && (
        <ZincCard className="flex-1 min-h-0 flex flex-col overflow-hidden p-4">
          <div className="mb-3 shrink-0">
            <h2 className="text-[0.95rem] font-bold text-[#0E1A3B]">
              Histórico de simulações salvas ({saved.length})
            </h2>
            <p className="text-[0.76rem] text-[#526082]">
              Salve estimativas rápidas durante o atendimento para reabrir ou transformar em orçamento depois.
            </p>
          </div>
          {saved.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-[0.82rem] text-[#7C88A8]">
              Nenhuma simulação salva ainda. Use o botão “Salvar” na aba Calcular evento.
            </div>
          ) : (
            <div className="flex-1 min-h-0 overflow-auto divide-y divide-[#DCE3F2]">
              {saved.map((sim) => (
                <div
                  key={sim.id}
                  className="py-3 px-2 flex items-center justify-between gap-4 flex-wrap hover:bg-[#F5F8FE] rounded-lg"
                >
                  <div className="min-w-0">
                    <p className="text-[0.86rem] font-bold text-[#0E1A3B]">{sim.titulo}</p>
                    <p className="text-[0.74rem] text-[#526082]">
                      {sim.clienteNome} · {EVENT_PRESETS[sim.input.eventoTipo].label} ·{' '}
                      {sim.input.convidados} adultos
                      {sim.input.criancas > 0 ? ` + ${sim.input.criancas} crianças` : ''} · Evento{' '}
                      {formatDateBR(sim.input.dataEvento)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <div className="text-right">
                      <p className="text-[0.88rem] font-extrabold text-[#163BB8] zinc-tabular">
                        {formatBRL(sim.totalEstimadoCents)}
                      </p>
                      <p className="text-[0.68rem] text-[#7C88A8] zinc-tabular">
                        {sim.totalPecas} peças
                      </p>
                    </div>
                    <ZincButton
                      variant="secondary"
                      size="sm"
                      onClick={() => handleLoadSimulation(sim)}
                    >
                      Carregar
                    </ZincButton>
                    <ZincButton
                      variant="ghost"
                      size="sm"
                      onClick={() => {
                        deleteSimulation(sim.id);
                        onNotify('Simulação removida.', 'info');
                      }}
                    >
                      <Trash2 className="w-3.5 h-3.5 text-[#DC2626]" />
                      Excluir
                    </ZincButton>
                  </div>
                </div>
              ))}
            </div>
          )}
        </ZincCard>
      )}

      {/* ABA 3: FÓRMULAS E MARGENS */}
      {tab === 'Fórmulas e margens' && (
        <ZincCard className="p-5 overflow-y-auto flex-1 min-h-0">
          <div className="flex items-start justify-between gap-4 flex-wrap mb-4">
            <div>
              <h2 className="text-[0.98rem] font-bold text-[#0E1A3B]">
                Parâmetros padrão da calculadora
              </h2>
              <p className="text-[0.78rem] text-[#526082]">
                Ajuste as proporções de atendimento da sua locadora. As alterações ficam salvas automaticamente.
              </p>
            </div>
            <ZincButton
              variant="secondary"
              size="sm"
              onClick={() => {
                resetRatios();
                onNotify('Fórmulas restauradas para o padrão de fábrica.', 'success');
              }}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Restaurar padrão
            </ZincButton>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 max-w-4xl">
            <ZincInput
              label="Margem extra de cadeiras (%)"
              type="number"
              min={0}
              max={50}
              value={String(ratios.margemCadeirasPercent)}
              onChange={(e) =>
                updateRatios({ margemCadeirasPercent: Number(e.target.value) || 0 })
              }
            />
            <ZincInput
              label="Taças / copos por convidado"
              type="number"
              step="0.5"
              min={1}
              max={6}
              value={String(ratios.tacasPorConvidado)}
              onChange={(e) =>
                updateRatios({ tacasPorConvidado: Number(e.target.value) || 1 })
              }
            />
            <ZincInput
              label="Pratos por convidado"
              type="number"
              step="0.5"
              min={1}
              max={5}
              value={String(ratios.pratosPorConvidado)}
              onChange={(e) =>
                updateRatios({ pratosPorConvidado: Number(e.target.value) || 1 })
              }
            />
            <ZincInput
              label="Guardanapos por convidado"
              type="number"
              step="0.5"
              min={0.5}
              max={4}
              value={String(ratios.guardanaposPorConvidado)}
              onChange={(e) =>
                updateRatios({ guardanaposPorConvidado: Number(e.target.value) || 1 })
              }
            />
            <ZincInput
              label="Convidados por aparador/buffet"
              type="number"
              min={20}
              max={200}
              value={String(ratios.convidadosPorAparador)}
              onChange={(e) =>
                updateRatios({ convidadosPorAparador: Number(e.target.value) || 60 })
              }
            />
            <ZincInput
              label="Adultos por ponto de bar"
              type="number"
              min={30}
              max={300}
              value={String(ratios.convidadosPorBar)}
              onChange={(e) =>
                updateRatios({ convidadosPorBar: Number(e.target.value) || 100 })
              }
            />
            <ZincInput
              label="Convidados por mesa bistrô"
              type="number"
              min={2}
              max={16}
              value={String(ratios.convidadosPorBistro)}
              onChange={(e) =>
                updateRatios({ convidadosPorBistro: Number(e.target.value) || 6 })
              }
            />
            <ZincInput
              label="Boleiras base (mesa de doces)"
              type="number"
              min={2}
              max={30}
              value={String(ratios.boleirasBase)}
              onChange={(e) =>
                updateRatios({ boleirasBase: Number(e.target.value) || 6 })
              }
            />
            <ZincInput
              label="Sinal sugerido padrão (%)"
              type="number"
              min={0}
              max={100}
              value={String(ratios.sinalPercentPadrao)}
              onChange={(e) =>
                updateRatios({ sinalPercentPadrao: Number(e.target.value) || 0 })
              }
            />
          </div>
        </ZincCard>
      )}
    </div>
  );
};
