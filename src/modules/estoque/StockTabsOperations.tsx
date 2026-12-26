import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  MapPin,
  Plus,
  Printer,
  QrCode,
  ShoppingCart,
  Sparkles,
  Wrench,
} from 'lucide-react';
import {
  ZincButton,
  ZincCard,
  ZincInput,
  ZincSelect,
  ZincStatusTag,
} from '../../shared/ui';
import { todayLocal } from '../../shared/utils/dates';
import { formatBRL, parseBRLToCents } from '../../shared/utils/money';
import { printCurrentViewWithTitle } from '../../shared/utils/printDocument';
import { useSensitivePermission } from '../acesso/permissions';
import { useCatalogStore } from '../catalogo/catalogStore';
import { useFinanceStore } from '../financeiro/financeStore';
import { useStockStore } from './stockStore';

/* ---------- 5) INVENTÁRIO ---------- */
export const StockInventoryTab: React.FC<{
  actorName: string;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ actorName, onNotify }) => {
  const {
    inventorySessions,
    cyclicSchedules,
    startInventorySession,
    updateInventoryCount,
    incrementCountByCode,
    approveInventorySession,
    addCyclicSchedule,
  } = useStockStore();

  const canAdjustStock = useSensitivePermission('ajustarEstoque');
  const [sessionName, setSessionName] = useState('Contagem Dezembro');
  const [scanCode, setScanCode] = useState('');
  const [reason, setReason] = useState('Divergência apurada em conferência física');
  const [confirmUncounted, setConfirmUncounted] = useState(false);
  const [cycTitle, setCycTitle] = useState('');

  const activeSession = inventorySessions[0] ?? null;

  const sessionStats = useMemo(() => {
    if (!activeSession) return { counted: 0, uncounted: 0, divergent: 0 };
    let counted = 0;
    let uncounted = 0;
    let divergent = 0;
    for (const line of activeSession.linhas) {
      if (line.contado === null) {
        uncounted += 1;
      } else {
        counted += 1;
        if (line.contado !== line.esperado) divergent += 1;
      }
    }
    return { counted, uncounted, divergent };
  }, [activeSession]);

  const handleScan = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSession) return;
    const res = incrementCountByCode(activeSession.id, scanCode);
    if (res.found) {
      onNotify(`+1 contado em ${res.productName} (total contado: ${res.counted ?? 1})!`, 'success');
      setScanCode('');
    } else {
      onNotify(`Código "${scanCode}" não encontrado nesta sessão (comparação exata).`, 'warning');
    }
  };

  return (
    <div className="flex-1 min-h-0 grid grid-cols-[1.55fr_0.9fr] gap-3 overflow-hidden">
      <ZincCard className="p-4 flex flex-col gap-3 min-h-0 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 flex-wrap">
            <ClipboardCheck className="w-4 h-4 text-[#163BB8]" />
            <h3 className="text-[0.88rem] font-bold text-[#0E1A3B]">
              {activeSession ? activeSession.nome : 'Nenhuma contagem aberta'}
            </h3>
            {activeSession && (
              <>
                <ZincStatusTag
                  label={activeSession.status === 'aprovada' ? 'Aprovada' : 'Em andamento'}
                  bg={activeSession.status === 'aprovada' ? '#E7F8EE' : '#FEF3C7'}
                  color={activeSession.status === 'aprovada' ? '#15803D' : '#B45309'}
                />
                <span className="text-[0.7rem] text-[#526082]">
                  Contados: <strong>{sessionStats.counted}</strong> · Não contados:{' '}
                  <strong>{sessionStats.uncounted}</strong>
                </span>
              </>
            )}
          </div>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={sessionName}
              onChange={(e) => setSessionName(e.target.value)}
              className="w-40 rounded-lg border border-[#CED8EC] px-2.5 py-1 text-[0.75rem]"
              placeholder="Nome da contagem"
            />
            <ZincButton
              size="sm"
              onClick={() => {
                startInventorySession(sessionName, 'Depósito geral');
                setConfirmUncounted(false);
                onNotify('Nova sessão de inventário aberta com contagem zerada!', 'success');
              }}
            >
              <Plus className="w-3.5 h-3.5" />
              Nova sessão
            </ZincButton>
          </div>
        </div>

        {activeSession && activeSession.status === 'em_andamento' && (
          <form onSubmit={handleScan} className="flex items-center gap-2 shrink-0">
            <input
              type="text"
              value={scanCode}
              onChange={(e) => setScanCode(e.target.value)}
              placeholder="Bipar código exato / EAN / QR (ex.: CAD-001) e Enter..."
              className="flex-1 rounded-lg border border-[#CED8EC] bg-[#F5F8FE] px-3 py-1.5 text-[0.76rem] focus:bg-white focus:border-[#163BB8] focus:outline-none"
            />
            <ZincButton type="submit" size="sm" variant="secondary">
              +1 bip
            </ZincButton>
          </form>
        )}

        <div className="flex-1 min-h-0 overflow-y-auto rounded-xl border border-[#DCE3F2]">
          {!activeSession ? (
            <p className="p-8 text-center text-[0.8rem] text-[#7C88A8]">
              Clique em <strong>Nova sessão</strong> para iniciar uma contagem de inventário com leitor USB ou digitação manual.
            </p>
          ) : (
            <table className="w-full text-left border-collapse text-[0.76rem]">
              <thead>
                <tr className="bg-[#F5F8FE] border-b border-[#DCE3F2] text-[0.68rem] uppercase text-[#526082]">
                  <th className="py-2 px-3">Código</th>
                  <th className="py-2 px-2">Produto</th>
                  <th className="py-2 px-2 text-center">Esperado</th>
                  <th className="py-2 px-2 text-center">Contado</th>
                  <th className="py-2 px-3 text-center">Diferença</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5FC]">
                {activeSession.linhas.map((line) => {
                  const isUncounted = line.contado === null;
                  const diff = isUncounted ? null : line.contado! - line.esperado;
                  return (
                    <tr key={line.productId} className={isUncounted ? 'bg-[#FAFBFE]' : ''}>
                      <td className="py-2 px-3 font-mono text-[0.7rem] text-[#526082]">
                        {line.codigo}
                      </td>
                      <td className="py-2 px-2 font-semibold text-[#0E1A3B]">{line.nome}</td>
                      <td className="py-2 px-2 text-center zinc-tabular">{line.esperado}</td>
                      <td className="py-2 px-2 text-center">
                        <input
                          type="number"
                          min={0}
                          disabled={activeSession.status === 'aprovada'}
                          value={line.contado === null ? '' : line.contado}
                          placeholder="—"
                          onChange={(e) => {
                            const raw = e.target.value.trim();
                            updateInventoryCount(
                              activeSession.id,
                              line.productId,
                              raw === '' ? null : Number(raw)
                            );
                          }}
                          className="w-16 text-center rounded-md border border-[#CED8EC] px-1.5 py-0.5 zinc-tabular"
                        />
                      </td>
                      <td
                        className={`py-2 px-3 text-center font-bold zinc-tabular ${
                          diff === null
                            ? 'text-[#7C88A8] font-normal'
                            : diff === 0
                              ? 'text-[#15803D]'
                              : diff > 0
                                ? 'text-[#1D4ED8]'
                                : 'text-[#B91C1C]'
                        }`}
                      >
                        {diff === null
                          ? confirmUncounted
                            ? `-${line.esperado} (zerar)`
                            : 'Não contado'
                          : diff > 0
                            ? `+${diff}`
                            : diff}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {activeSession && activeSession.status === 'em_andamento' && (
          <div className="flex flex-col gap-2 pt-1 shrink-0">
            {sessionStats.uncounted > 0 && (
              <label className="flex items-center gap-2 rounded-lg border border-[#FCD34D] bg-[#FEF3C7]/70 px-3 py-1.5 text-[0.72rem] text-[#92400E] cursor-pointer">
                <input
                  type="checkbox"
                  checked={confirmUncounted}
                  onChange={(e) => setConfirmUncounted(e.target.checked)}
                  className="accent-[#B45309]"
                />
                <span>
                  Confirmar ajuste também dos <strong>{sessionStats.uncounted}</strong> item(ns) não contado(s) para{' '}
                  <strong>0</strong> (sem marcar, apenas os itens contados serão ajustados)
                </span>
              </label>
            )}
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={reason}
                disabled={!canAdjustStock}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Motivo obrigatório para ajuste..."
                className="flex-1 rounded-lg border border-[#CED8EC] px-3 py-1.5 text-[0.76rem] disabled:bg-[#F1F5FC] disabled:text-[#7C88A8]"
              />
              <ZincButton
                size="sm"
                disabled={!canAdjustStock}
                title={
                  canAdjustStock
                    ? 'Aprovar e aplicar os ajustes no estoque'
                    : 'Seu perfil não possui permissão para ajustar estoque.'
                }
                onClick={() => {
                  if (!canAdjustStock) {
                    onNotify('Seu perfil não possui permissão para ajustar estoque.', 'warning');
                    return;
                  }
                  if (!reason.trim()) {
                    onNotify('Informe o motivo antes de aprovar o ajuste.', 'warning');
                    return;
                  }
                  if (sessionStats.counted === 0 && !confirmUncounted) {
                    onNotify(
                      'Bipe ou informe a contagem de ao menos um item (ou confirme ajuste dos não contados).',
                      'warning'
                    );
                    return;
                  }
                  const adjusted = approveInventorySession(activeSession.id, reason, actorName, {
                    confirmUncounted,
                  });
                  const skippedNote =
                    !confirmUncounted && sessionStats.uncounted > 0
                      ? ` (${sessionStats.uncounted} não contado(s) mantidos sem alteração)`
                      : '';
                  setConfirmUncounted(false);
                  onNotify(
                    `Inventário aprovado! ${adjusted} item(ns) ajustado(s) no estoque.${skippedNote}`,
                    'success'
                  );
                }}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Aprovar ajustes
              </ZincButton>
            </div>
            {!canAdjustStock && (
              <p className="text-[0.68rem] font-semibold text-[#92400E]">
                Seu perfil não possui permissão para aprovar ajustes manuais de estoque.
              </p>
            )}
          </div>
        )}
      </ZincCard>

      <ZincCard className="p-4 flex flex-col gap-3 min-h-0 overflow-hidden">
        <h3 className="text-[0.86rem] font-bold text-[#0E1A3B]">Contagens cíclicas agendadas</h3>
        <div className="flex-1 min-h-0 overflow-y-auto space-y-2">
          {cyclicSchedules.map((c) => (
            <div key={c.id} className="p-3 rounded-xl border border-[#DCE3F2] bg-[#F5F8FE]">
              <p className="text-[0.78rem] font-bold text-[#0E1A3B]">{c.titulo}</p>
              <p className="text-[0.7rem] text-[#526082] mt-0.5">
                {c.categoriaNome} · {c.frequencia} · próx. {c.proximaData.split('-').reverse().join('/')}
              </p>
            </div>
          ))}
        </div>
        <div className="pt-2 border-t border-[#DCE3F2] flex flex-col gap-2 shrink-0">
          <ZincInput
            label="Agendar nova rotina"
            placeholder="Ex.: Contar taças toda sexta"
            value={cycTitle}
            onChange={(e) => setCycTitle(e.target.value)}
          />
          <ZincButton
            size="sm"
            variant="secondary"
            onClick={() => {
              if (!cycTitle.trim()) return;
              addCyclicSchedule({
                titulo: cycTitle.trim(),
                frequencia: 'mensal',
                proximaData: '2027-01-10',
                categoriaNome: 'Personalizada',
              });
              setCycTitle('');
              onNotify('Contagem cíclica agendada!', 'success');
            }}
          >
            Agendar contagem
          </ZincButton>
        </div>
      </ZincCard>
    </div>
  );
};

/* ---------- 6) MANUTENÇÃO E HIGIENIZAÇÃO ---------- */
export const StockMaintenanceTab: React.FC<{
  actorName: string;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ actorName, onNotify }) => {
  const catalogItems = useCatalogStore((s) => s.items);
  const { maintenanceOrders, sendToMaintenance, releaseMaintenanceOrder } = useStockStore();

  const products = useMemo(
    () => catalogItems.filter((i) => !i.excluidoEm && i.tipo !== 'servico'),
    [catalogItems]
  );

  const [prodId, setProdId] = useState(products[0]?.id ?? 'prd-cad-001');
  const [qty, setQty] = useState(5);
  const [tipo, setTipo] = useState<'higienizacao' | 'conserto' | 'polimento' | 'descarte'>('higienizacao');
  const [resp, setResp] = useState('Equipe interna');
  const [costText, setCostText] = useState('45,00');

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    const p = products.find((x) => x.id === prodId);
    if (!p || qty <= 0) return;
    if (qty > p.estoqueTotal) {
      onNotify(`Quantidade excede o estoque atual (${p.estoqueTotal}).`, 'warning');
      return;
    }
    sendToMaintenance(
      {
        productId: p.id,
        produtoNome: p.nome,
        quantidade: qty,
        tipo,
        responsavel: resp || 'Equipe padrão',
        prazo: '2026-12-22',
        custoCents: parseBRLToCents(costText) ?? 0,
        observacao: `Envio rápido (${tipo})`,
        lavagemNumero: p.naturezaItem === 'textil' ? 15 : undefined,
      },
      actorName
    );
    onNotify(`${qty}× ${p.nome} enviado(s) para ${tipo}!`, 'success');
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
      <ZincCard className="p-3.5 shrink-0">
        <form onSubmit={handleSend} className="grid grid-cols-[1.5fr_0.5fr_0.85fr_1fr_0.7fr_auto] gap-2.5 items-end">
          <ZincSelect
            label="Produto"
            value={prodId}
            onChange={(e) => setProdId(e.target.value)}
            options={products.map((p) => ({ value: p.id, label: `${p.codigo} · ${p.nome}` }))}
          />
          <ZincInput label="Qtd" type="number" min={1} value={qty} onChange={(e) => setQty(Math.max(1, Number(e.target.value)))} />
          <ZincSelect
            label="Fila"
            value={tipo}
            onChange={(e) => setTipo(e.target.value as typeof tipo)}
            options={[
              { value: 'higienizacao', label: 'Higienização' },
              { value: 'conserto', label: 'Conserto' },
              { value: 'polimento', label: 'Polimento' },
              { value: 'descarte', label: 'Descarte' },
            ]}
          />
          <ZincInput label="Responsável" value={resp} onChange={(e) => setResp(e.target.value)} />
          <ZincInput label="Custo (R$)" value={costText} onChange={(e) => setCostText(e.target.value)} />
          <ZincButton type="submit" size="sm">
            <Wrench className="w-3.5 h-3.5" />
            Enviar
          </ZincButton>
        </form>
      </ZincCard>

      <ZincCard className="flex-1 min-h-0 overflow-hidden flex flex-col">
        <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-[#F1F5FC]">
          {maintenanceOrders.map((os) => (
            <div key={os.id} className="px-4 py-3 flex items-center justify-between gap-3 text-[0.78rem]">
              <div className="min-w-0 flex-1">
                <p className="font-bold text-[#0E1A3B] truncate">
                  {os.codigo} · {os.quantidade}× {os.produtoNome}
                  {os.lavagemNumero && (
                    <span className="ml-2 px-1.5 py-0.5 rounded bg-[#DBEAFE] text-[#1D4ED8] text-[0.65rem] font-bold">
                      Lavagem #{os.lavagemNumero}
                    </span>
                  )}
                </p>
                <p className="text-[0.7rem] text-[#526082]">
                  {os.tipo} · {os.responsavel} · prazo {os.prazo.split('-').reverse().join('/')} · custo {formatBRL(os.custoCents)}
                </p>
              </div>
              <ZincStatusTag
                label={os.status === 'concluida' ? 'Liberado' : os.status === 'em_andamento' ? 'Em andamento' : 'Pendente'}
                bg={os.status === 'concluida' ? '#E7F8EE' : '#FEF3C7'}
                color={os.status === 'concluida' ? '#15803D' : '#B45309'}
              />
              {os.status !== 'concluida' && (
                <ZincButton
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    releaseMaintenanceOrder(os.id, actorName);
                    onNotify(`${os.quantidade}× ${os.produtoNome} liberado(s) para o estoque!`, 'success');
                  }}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Liberar p/ estoque
                </ZincButton>
              )}
            </div>
          ))}
        </div>
      </ZincCard>
    </div>
  );
};

/* ---------- 7) REPOSIÇÃO ---------- */
export const StockReplenishmentTab: React.FC<{
  actorName: string;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ actorName, onNotify }) => {
  const { replenishments, lostDemands, registerPurchase } = useStockStore();

  return (
    <div className="flex-1 min-h-0 grid grid-cols-[1.4fr_1fr] gap-3 overflow-hidden">
      <ZincCard className="p-4 flex flex-col gap-3 min-h-0 overflow-hidden">
        <div className="flex items-center gap-2 shrink-0">
          <ShoppingCart className="w-4 h-4 text-[#163BB8]" />
          <h3 className="text-[0.88rem] font-bold text-[#0E1A3B]">Lista &quot;A comprar&quot;</h3>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto space-y-2">
          {replenishments.map((rep) => (
            <div key={rep.id} className="p-3 rounded-xl border border-[#DCE3F2] flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[0.8rem] font-bold text-[#0E1A3B] truncate">
                  {rep.quantidadeSugerida}× {rep.produtoNome}
                </p>
                <p className="text-[0.7rem] text-[#526082]">
                  {rep.fornecedor} · {formatBRL(rep.custoUnitarioCents)}/un · total{' '}
                  <strong>{formatBRL(rep.custoUnitarioCents * rep.quantidadeSugerida)}</strong>
                </p>
              </div>
              {rep.status === 'comprado' ? (
                <ZincStatusTag label="Comprado" bg="#E7F8EE" color="#15803D" />
              ) : (
                <ZincButton
                  size="sm"
                  onClick={() => {
                    try {
                      useFinanceStore.getState().createPayable({
                        supplierNome: rep.fornecedor,
                        descricao: `Reposição estoque: ${rep.quantidadeSugerida}× ${rep.produtoNome}`,
                        categoria: 'Reposição',
                        centroCusto: 'Estoque',
                        vencimento: todayLocal(),
                        valorCents: rep.custoUnitarioCents * rep.quantidadeSugerida,
                        recorrencia: 'unica',
                        contaId: 'acc-banco',
                        actorName,
                      });
                      registerPurchase(rep.id, actorName);
                      onNotify(
                        `Compra registrada (+${rep.quantidadeSugerida} un no estoque e lançada no Financeiro)!`,
                        'success'
                      );
                    } catch (err) {
                      onNotify(
                        err instanceof Error
                          ? err.message
                          : 'Não foi possível registrar a compra no Financeiro.',
                        'warning'
                      );
                    }
                  }}
                >
                  Registrar compra
                </ZincButton>
              )}
            </div>
          ))}
        </div>
      </ZincCard>

      <ZincCard className="p-4 flex flex-col gap-3 min-h-0 overflow-hidden">
        <h3 className="text-[0.88rem] font-bold text-[#0E1A3B]">Demanda perdida (automática)</h3>
        <p className="text-[0.72rem] text-[#526082]">
          Pedidos que não puderam ser atendidos por falta de disponibilidade ajudam a decidir onde investir.
        </p>
        <div className="flex-1 min-h-0 overflow-y-auto space-y-2">
          {lostDemands.map((ld) => (
            <div key={ld.id} className="p-3 rounded-xl bg-[#FEF9EC] border border-[#F5E0A3]">
              <p className="text-[0.78rem] font-bold text-[#7A5410]">
                Faltaram {ld.quantidadeFaltante}× {ld.produtoNome}
              </p>
              <p className="text-[0.7rem] text-[#8C6821] mt-0.5">{ld.observacao}</p>
            </div>
          ))}
        </div>
      </ZincCard>
    </div>
  );
};

/* ---------- 8) ETIQUETAS, LOCAIS E TERCEIROS ---------- */
export const StockLabelsLocationsTab: React.FC<{
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ onNotify }) => {
  const catalogItems = useCatalogStore((s) => s.items);
  const { locations, thirdPartyItems, saveLocation, addThirdPartyStock } = useStockStore();
  const [locName, setLocName] = useState('');
  const [locSector, setLocSector] = useState('Depósito');
  const [tpProdId, setTpProdId] = useState('prd-cad-001');
  const [tpSupplier, setTpSupplier] = useState('');
  const [tpQty, setTpQty] = useState(20);
  const [showAllLabels, setShowAllLabels] = useState(false);

  const products = useMemo(
    () => catalogItems.filter((i) => !i.excluidoEm && i.tipo !== 'servico'),
    [catalogItems]
  );
  const displayedLabels = showAllLabels ? products : products.slice(0, 6);

  return (
    <div className="flex-1 min-h-0 grid grid-cols-3 gap-3 overflow-hidden zinc-print-expand">
      <ZincCard className="p-4 flex flex-col gap-3 min-h-0 overflow-hidden zinc-print-col-full zinc-print-expand">
        <div className="flex items-center justify-between gap-2 shrink-0 flex-wrap">
          <div className="flex items-center gap-1.5">
            <QrCode className="w-4 h-4 text-[#163BB8]" />
            <h3 className="text-[0.84rem] font-bold text-[#0E1A3B]">
              Etiquetas A4 ({displayedLabels.length}/{products.length})
            </h3>
          </div>
          <div className="flex items-center gap-1.5 zinc-no-print">
            {products.length > 6 && (
              <ZincButton
                size="sm"
                variant="outline"
                onClick={() => setShowAllLabels((v) => !v)}
              >
                {showAllLabels ? 'Mostrar 6' : `Todas (${products.length})`}
              </ZincButton>
            )}
            <ZincButton
              size="sm"
              variant="secondary"
              onClick={() => {
                printCurrentViewWithTitle(
                  `Etiquetas_Estoque_${displayedLabels.length}_itens`,
                  'a4-portrait'
                );
                onNotify(`Preparando ${displayedLabels.length} etiqueta(s) em grade A4.`, 'info');
              }}
            >
              <Printer className="w-3.5 h-3.5" />
              Imprimir
            </ZincButton>
          </div>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto flex flex-col gap-2 zinc-print-expand zinc-print-labels-grid">
          {displayedLabels.map((p) => (
            <div key={p.id} className="p-2.5 rounded-xl border border-dashed border-[#C7C1E5] bg-[#F5F8FE] flex items-center justify-between gap-2 text-[0.74rem] zinc-print-keep">
              <div className="min-w-0">
                <p className="font-bold text-[#0E1A3B] font-mono">{p.codigo}</p>
                <p className="text-[0.68rem] text-[#526082] truncate max-w-[11rem]">{p.nome}</p>
              </div>
              <span className="font-mono text-[0.66rem] px-2 py-1 rounded bg-white border border-[#DCE3F2] shrink-0">
                {p.codigo}
              </span>
            </div>
          ))}
        </div>
      </ZincCard>

      <ZincCard className="p-4 flex flex-col gap-3 min-h-0 overflow-hidden zinc-no-print">
        <div className="flex items-center gap-1.5 shrink-0">
          <MapPin className="w-4 h-4 text-[#047857]" />
          <h3 className="text-[0.84rem] font-bold text-[#0E1A3B]">Locais no depósito</h3>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto space-y-1.5">
          {locations.map((l) => (
            <div key={l.id} className="p-2.5 rounded-xl bg-[#F5F8FE] border border-[#DCE3F2] text-[0.74rem]">
              <p className="font-bold text-[#0E1A3B]">{l.nome}</p>
              <p className="text-[0.68rem] text-[#526082]">{l.setor} · {l.capacidadeNota}</p>
            </div>
          ))}
        </div>
        <div className="flex gap-2 shrink-0">
          <input
            type="text"
            value={locName}
            onChange={(e) => setLocName(e.target.value)}
            placeholder="Novo local (ex.: Baia F)"
            className="flex-1 rounded-lg border border-[#CED8EC] px-2.5 py-1.5 text-[0.74rem]"
          />
          <ZincButton
            size="sm"
            onClick={() => {
              if (!locName.trim()) return;
              saveLocation({ nome: locName.trim(), setor: locSector, capacidadeNota: 'Geral' });
              setLocName('');
              setLocSector('Depósito');
              onNotify('Local cadastrado!', 'success');
            }}
          >
            +
          </ZincButton>
        </div>
      </ZincCard>

      <ZincCard className="p-4 flex flex-col gap-3 min-h-0 overflow-hidden zinc-no-print">
        <h3 className="text-[0.84rem] font-bold text-[#0E1A3B] shrink-0">
          Subaluguel (itens de terceiros)
        </h3>
        <div className="flex-1 min-h-0 overflow-y-auto space-y-2">
          {thirdPartyItems.map((tp) => (
            <div key={tp.id} className="p-2.5 rounded-xl bg-[#DBEAFE]/50 border border-[#BFDBFE] text-[0.74rem]">
              <p className="font-bold text-[#1E3A8A]">+{tp.quantidade}× {tp.produtoNome}</p>
              <p className="text-[0.68rem] text-[#1D4ED8]">{tp.fornecedor}</p>
              <p className="text-[0.66rem] text-[#3B82F6] zinc-tabular">
                {tp.dataInicio} → {tp.dataFim} · {formatBRL(tp.custoTotalCents)}
              </p>
            </div>
          ))}
        </div>
        <div className="flex flex-col gap-1.5 pt-2 border-t border-[#DCE3F2] shrink-0">
          <select
            value={tpProdId}
            onChange={(e) => setTpProdId(e.target.value)}
            className="rounded-lg border border-[#CED8EC] bg-white px-2 py-1 text-[0.72rem]"
          >
            {products.map((p) => (
              <option key={p.id} value={p.id}>{p.nome}</option>
            ))}
          </select>
          <div className="flex gap-1.5">
            <input
              type="text"
              placeholder="Fornecedor"
              value={tpSupplier}
              onChange={(e) => setTpSupplier(e.target.value)}
              className="flex-1 rounded-lg border border-[#CED8EC] px-2 py-1 text-[0.72rem]"
            />
            <input
              type="number"
              min={1}
              value={tpQty}
              onChange={(e) => setTpQty(Math.max(1, Number(e.target.value)))}
              className="w-16 rounded-lg border border-[#CED8EC] px-2 py-1 text-[0.72rem]"
            />
            <ZincButton
              size="sm"
              onClick={() => {
                const p = products.find((x) => x.id === tpProdId);
                if (!p || !tpSupplier.trim()) return;
                addThirdPartyStock({
                  productId: p.id,
                  produtoNome: p.nome,
                  fornecedor: tpSupplier.trim(),
                  quantidade: tpQty,
                  custoTotalCents: tpQty * 900,
                  dataInicio: '2026-12-20',
                  dataFim: '2026-12-23',
                });
                setTpSupplier('');
                onNotify('Subaluguel adicionado à disponibilidade temporária!', 'success');
              }}
            >
              Add
            </ZincButton>
          </div>
        </div>
      </ZincCard>
    </div>
  );
};
