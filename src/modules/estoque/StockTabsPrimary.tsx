import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  MessageCircle,
  Phone,
  Search,
  Truck,
} from 'lucide-react';
import {
  ZincCard,
  ZincPagination,
  ZincStatusTag,
} from '../../shared/ui';
import { formatBRL, multiplyCents } from '../../shared/utils/money';
import { addDaysLocal, todayLocal } from '../../shared/utils/dates';
import { useSensitivePermission } from '../acesso/permissions';
import { useCatalogStore } from '../catalogo/catalogStore';
import {
  buildMonthlyAvailabilityMap,
  computePeriodAvailability,
  computeProductAvailabilityOnDate,
} from './availabilityEngine';
import { useStockStore } from './stockStore';

/* ---------- 1) VISÃO GERAL ---------- */
export const StockOverviewTab: React.FC = () => {
  const canViewCosts = useSensitivePermission('verCustosELucro');
  const categories = useCatalogStore((s) => s.categories);
  const catalogItems = useCatalogStore((s) => s.items);
  const { allocations, maintenanceOrders, onStreet, thirdPartyItems } = useStockStore();

  const rootCategories = useMemo(
    () => categories.filter((c) => !c.paiId && c.id !== 'cat-servicos'),
    [categories]
  );

  const products = useMemo(
    () => catalogItems.filter((i) => !i.excluidoEm && i.tipo !== 'servico'),
    [catalogItems]
  );

  const totals = useMemo(() => {
    let costCents = 0;
    let replCents = 0;
    let lowStock = 0;
    for (const p of products) {
      costCents += multiplyCents(p.custoCompraCents, p.estoqueTotal);
      replCents += multiplyCents(p.valorReposicaoCents, p.estoqueTotal);
      if (p.estoqueMinimo > 0 && p.estoqueTotal <= p.estoqueMinimo) lowStock += 1;
    }
    const lateContracts = onStreet.filter((c) => c.diasAtraso > 0).length;
    const pendingHygiene = maintenanceOrders.filter(
      (m) => m.tipo === 'higienizacao' && m.status !== 'concluida'
    ).length;
    return { costCents, replCents, lowStock, lateContracts, pendingHygiene };
  }, [products, onStreet, maintenanceOrders]);

  const todayIso = todayLocal();
  const categoryCards = useMemo(() => {
    return rootCategories.map((cat) => {
      const inCat = products.filter((p) => p.categoriaId === cat.id);
      let total = 0;
      let livre = 0;
      let reservado = 0;
      let naRua = 0;
      let higienizacao = 0;
      let manutencao = 0;
      for (const p of inCat) {
        const res = computeProductAvailabilityOnDate(
          p,
          todayIso,
          allocations,
          maintenanceOrders,
          thirdPartyItems
        );
        total += res.totalProprio;
        livre += res.livre;
        reservado += res.reservado;
        naRua += res.naRua;
        higienizacao += res.higienizacao;
        manutencao += res.emManutencao;
      }
      return { cat, itemsCount: inCat.length, total, livre, reservado, naRua, higienizacao, manutencao };
    });
  }, [rootCategories, products, allocations, maintenanceOrders, thirdPartyItems, todayIso]);

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
      <div className="grid grid-cols-4 gap-3 shrink-0">
        <ZincCard className="px-4 py-2.5">
          <p className="text-[0.68rem] font-semibold text-[#526082]">Patrimônio (a custo)</p>
          <p className="text-[1.1rem] font-extrabold text-[#0E1A3B] zinc-tabular">
            {canViewCosts ? formatBRL(totals.costCents) : 'Acesso restrito'}
          </p>
        </ZincCard>
        <ZincCard className="px-4 py-2.5">
          <p className="text-[0.68rem] font-semibold text-[#526082]">Patrimônio (reposição)</p>
          <p className="text-[1.1rem] font-extrabold text-[#163BB8] zinc-tabular">
            {formatBRL(totals.replCents)}
          </p>
        </ZincCard>
        <ZincCard className="px-4 py-2.5 flex items-center justify-between">
          <div>
            <p className="text-[0.68rem] font-semibold text-[#526082]">Peças atrasadas</p>
            <p className="text-[1.1rem] font-extrabold text-[#B91C1C] zinc-tabular">
              {totals.lateContracts} contrato(s)
            </p>
          </div>
          <AlertTriangle className="w-5 h-5 text-[#DC2626]" />
        </ZincCard>
        <ZincCard className="px-4 py-2.5 flex items-center justify-between">
          <div>
            <p className="text-[0.68rem] font-semibold text-[#526082]">Alertas operacionais</p>
            <p className="text-[0.8rem] font-bold text-[#B45309] zinc-tabular">
              {totals.lowStock} baixo · {totals.pendingHygiene} hig.
            </p>
          </div>
          <Truck className="w-5 h-5 text-[#D97706]" />
        </ZincCard>
      </div>

      <div className="flex-1 min-h-0 grid grid-cols-3 gap-3 content-start overflow-y-auto pr-0.5">
        {categoryCards.map((c) => (
          <ZincCard key={c.cat.id} className="p-3.5 flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: c.cat.cor }}
                />
                <h3 className="text-[0.86rem] font-bold text-[#0E1A3B] truncate">{c.cat.nome}</h3>
              </div>
              <span className="text-[0.68rem] text-[#7C88A8] zinc-tabular">
                {c.itemsCount} SKUs
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2 text-[0.72rem] pt-1">
              <div className="p-2 rounded-lg bg-[#F5F3FC]">
                <p className="text-[#526082]">Total</p>
                <p className="font-extrabold text-[#0E1A3B] zinc-tabular">{c.total}</p>
              </div>
              <div className="p-2 rounded-lg bg-[#E7F8EE]">
                <p className="text-[#15803D]">Livre hoje</p>
                <p className="font-extrabold text-[#15803D] zinc-tabular">{c.livre}</p>
              </div>
              <div className="p-2 rounded-lg bg-[#DBEAFE]">
                <p className="text-[#1D4ED8]">Na rua</p>
                <p className="font-extrabold text-[#1D4ED8] zinc-tabular">{c.naRua}</p>
              </div>
              <div className="p-2 rounded-lg bg-[#F5F8FE] border border-[#DCE3F2]">
                <p className="text-[#526082]">Reserv.</p>
                <p className="font-bold text-[#0E1A3B] zinc-tabular">{c.reservado}</p>
              </div>
              <div className="p-2 rounded-lg bg-[#FEF3C7]">
                <p className="text-[#B45309]">Higieniz.</p>
                <p className="font-bold text-[#B45309] zinc-tabular">{c.higienizacao}</p>
              </div>
              <div className="p-2 rounded-lg bg-[#FEE2E2]">
                <p className="text-[#B91C1C]">Manut.</p>
                <p className="font-bold text-[#B91C1C] zinc-tabular">{c.manutencao}</p>
              </div>
            </div>
          </ZincCard>
        ))}
      </div>
    </div>
  );
};

/* ---------- 2) DISPONIBILIDADE POR DATA (HEATMAP) ---------- */
export const StockHeatmapTab: React.FC = () => {
  const catalogItems = useCatalogStore((s) => s.items);
  const { allocations, maintenanceOrders, thirdPartyItems } = useStockStore();

  const products = useMemo(
    () => catalogItems.filter((i) => !i.excluidoEm && i.tipo !== 'servico'),
    [catalogItems]
  );

  const initialToday = todayLocal();
  const [selectedProdId, setSelectedProdId] = useState(products[0]?.id ?? 'prd-cad-001');
  const [selectedDay, setSelectedDay] = useState<string>(initialToday);
  const [rangeStart, setRangeStart] = useState<string>(initialToday);
  const [rangeEnd, setRangeEnd] = useState<string>(() => addDaysLocal(initialToday, 3));

  const product = products.find((p) => p.id === selectedProdId) ?? products[0];

  const monthDays = useMemo(() => {
    if (!product) return [];
    const [yearStr, monthStr] = (selectedDay || initialToday).split('-');
    const year = Number(yearStr) || new Date().getFullYear();
    const monthIndex = Math.max(0, Math.min(11, (Number(monthStr) || 1) - 1));
    return buildMonthlyAvailabilityMap(
      product,
      year,
      monthIndex,
      allocations,
      maintenanceOrders,
      thirdPartyItems
    );
  }, [product, selectedDay, initialToday, allocations, maintenanceOrders, thirdPartyItems]);

  const periodCheck = useMemo(() => {
    if (!product) return null;
    return computePeriodAvailability(
      product,
      rangeStart,
      rangeEnd,
      allocations,
      maintenanceOrders,
      thirdPartyItems
    );
  }, [product, rangeStart, rangeEnd, allocations, maintenanceOrders, thirdPartyItems]);

  const activeDayInfo = monthDays.find((d) => d.date === selectedDay) ?? monthDays[0];

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
      <ZincCard className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-2">
          <Calendar className="w-4 h-4 text-[#163BB8]" />
          <select
            value={selectedProdId}
            onChange={(e) => setSelectedProdId(e.target.value)}
            className="rounded-lg border border-[#CED8EC] bg-white px-2.5 py-1.5 text-[0.78rem] font-semibold text-[#0E1A3B]"
          >
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.codigo} · {p.nome} (total {p.estoqueTotal})
              </option>
            ))}
          </select>
          <span className="text-[0.74rem] font-bold text-[#163BB8]">Dezembro / 2026</span>
        </div>

        <div className="flex items-center gap-2 text-[0.74rem]">
          <span className="font-semibold text-[#2E3D66]">Livre de</span>
          <input
            type="date"
            value={rangeStart}
            onChange={(e) => setRangeStart(e.target.value)}
            className="rounded-lg border border-[#CED8EC] px-2 py-1 bg-white"
          />
          <span className="font-semibold text-[#2E3D66]">a</span>
          <input
            type="date"
            value={rangeEnd}
            onChange={(e) => setRangeEnd(e.target.value)}
            className="rounded-lg border border-[#CED8EC] px-2 py-1 bg-white"
          />
          {periodCheck && (
            <ZincStatusTag
              label={`Mín. ${periodCheck.minFree} livres (${periodCheck.worstDate.slice(8, 10)}/${periodCheck.worstDate.slice(5, 7)})`}
              bg={periodCheck.minFree > 0 ? '#E7F8EE' : '#FEE2E2'}
              color={periodCheck.minFree > 0 ? '#15803D' : '#B91C1C'}
            />
          )}
        </div>
      </ZincCard>

      <div className="flex-1 min-h-0 grid grid-cols-[1.5fr_1fr] gap-3 overflow-hidden">
        <ZincCard className="p-3.5 flex flex-col gap-2 min-h-0">
          <div className="grid grid-cols-7 gap-1.5 text-center text-[0.66rem] font-bold uppercase text-[#7C88A8]">
            {['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map((w) => (
              <div key={w}>{w}</div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1.5 flex-1 min-h-0">
            {/* Dezembro/2026 começa na terça-feira (2 espaços vazios) */}
            <div />
            <div />
            {monthDays.map((day) => {
              const isSelected = day.date === selectedDay;
              const palette =
                day.statusHeatmap === 'livre'
                  ? 'bg-[#E7F8EE] border-[#BBF7D0] text-[#15803D]'
                  : day.statusHeatmap === 'parcial'
                  ? 'bg-[#FEF3C7] border-[#FDE68A] text-[#B45309]'
                  : 'bg-[#FEE2E2] border-[#FCA5A5] text-[#B91C1C]';
              return (
                <button
                  key={day.date}
                  type="button"
                  onClick={() => setSelectedDay(day.date)}
                  className={`rounded-xl border p-1.5 flex flex-col items-center justify-center cursor-pointer transition-all ${palette} ${
                    isSelected ? 'ring-2 ring-[#163BB8] scale-[1.03]' : 'hover:brightness-95'
                  }`}
                >
                  <span className="text-[0.64rem] font-semibold opacity-75">
                    {day.date.slice(8, 10)}
                  </span>
                  <span className="text-[0.88rem] font-extrabold zinc-tabular leading-none mt-0.5">
                    {day.livre}
                  </span>
                </button>
              );
            })}
          </div>
        </ZincCard>

        <ZincCard className="p-4 flex flex-col gap-3 min-h-0 overflow-hidden">
          {activeDayInfo && (
            <>
              <div>
                <p className="text-[0.7rem] font-bold uppercase tracking-wider text-[#526082]">
                  Detalhe do dia {activeDayInfo.date.split('-').reverse().join('/')}
                </p>
                <p className="text-[1.1rem] font-extrabold text-[#0E1A3B] zinc-tabular">
                  {activeDayInfo.livre} livres de {activeDayInfo.totalProprio}
                  {activeDayInfo.terceiros > 0 ? ` (+${activeDayInfo.terceiros} terc.)` : ''}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2 text-[0.74rem]">
                <div className="p-2 rounded-lg bg-[#DBEAFE] text-[#1D4ED8] font-semibold zinc-tabular">
                  Na rua: {activeDayInfo.naRua}
                </div>
                <div className="p-2 rounded-lg bg-[#E8EEFC] text-[#163BB8] font-semibold zinc-tabular">
                  Reservado: {activeDayInfo.reservado}
                </div>
                <div className="p-2 rounded-lg bg-[#FEF3C7] text-[#B45309] font-semibold zinc-tabular">
                  Higienização: {activeDayInfo.higienizacao}
                </div>
                <div className="p-2 rounded-lg bg-[#FEE2E2] text-[#B91C1C] font-semibold zinc-tabular">
                  Manutenção: {activeDayInfo.emManutencao}
                </div>
              </div>
              <div className="flex-1 min-h-0 overflow-y-auto rounded-xl border border-[#DCE3F2] divide-y divide-[#F1F5FC]">
                {activeDayInfo.detalhes.length === 0 ? (
                  <p className="p-4 text-[0.75rem] text-[#7C88A8] text-center">
                    Nenhum bloqueio ou contrato neste dia — estoque 100% livre.
                  </p>
                ) : (
                  activeDayInfo.detalhes.map((det, idx) => (
                    <div key={idx} className="px-3 py-2 flex items-center justify-between text-[0.74rem]">
                      <div className="min-w-0">
                        <p className="font-semibold text-[#0E1A3B] truncate">{det.label}</p>
                        <p className="text-[0.66rem] text-[#7C88A8]">{det.referencia}</p>
                      </div>
                      <span className="font-bold zinc-tabular text-[#0E1A3B] shrink-0">
                        {det.status === 'terceiros' ? `+${det.quantidade}` : `${det.quantidade} un`}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </>
          )}
        </ZincCard>
      </div>
    </div>
  );
};

/* ---------- 3) NA RUA ---------- */
export const StockOnStreetTab: React.FC<{
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ onNotify }) => {
  const onStreet = useStockStore((s) => s.onStreet);
  const sorted = useMemo(
    () => [...onStreet].sort((a, b) => b.diasAtraso - a.diasAtraso),
    [onStreet]
  );

  return (
    <ZincCard className="flex-1 min-h-0 flex flex-col overflow-hidden">
      <div className="px-4 py-3 border-b border-[#DCE3F2] bg-[#F5F8FE] flex items-center justify-between text-[0.76rem]">
        <span className="font-bold text-[#0E1A3B]">
          Peças fora por contrato (ordenadas por urgência)
        </span>
        <span className="text-[#526082]">{sorted.length} contrato(s) na rua</span>
      </div>
      <div className="flex-1 min-h-0 overflow-hidden">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-[#DCE3F2] text-[0.7rem] font-bold uppercase text-[#526082]">
              <th className="py-2.5 px-4">Contrato / Cliente</th>
              <th className="py-2.5 px-2">Itens</th>
              <th className="py-2.5 px-2 text-center">Devolução prevista</th>
              <th className="py-2.5 px-2 text-center">Situação</th>
              <th className="py-2.5 px-4 text-right">Contato rápido</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F1F5FC] text-[0.79rem]">
            {sorted.map((c) => (
              <tr key={c.id} className="hover:bg-[#F5F8FE]">
                <td className="py-3 px-4">
                  <p className="font-bold text-[#0E1A3B]">{c.clienteNome}</p>
                  <p className="text-[0.68rem] text-[#526082] zinc-tabular">
                    {c.contratoNumero} · {c.totalPecas} peça(s) · {formatBRL(c.valorTotalCents)}
                  </p>
                </td>
                <td className="py-3 px-2 text-[#2E3D66]">{c.itensResumo}</td>
                <td className="py-3 px-2 text-center font-semibold zinc-tabular">
                  {c.dataDevolucaoPrevista.split('-').reverse().join('/')}
                </td>
                <td className="py-3 px-2 text-center">
                  {c.diasAtraso > 0 ? (
                    <ZincStatusTag
                      label={`${c.diasAtraso} dia(s) atrasado`}
                      bg="#FEE2E2"
                      color="#B91C1C"
                    />
                  ) : (
                    <ZincStatusTag label="No prazo" bg="#E7F8EE" color="#15803D" />
                  )}
                </td>
                <td className="py-3 px-4 text-right">
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        const msg = `Olá ${c.clienteNome}! Passando para combinar a devolução do contrato ${c.contratoNumero} (${c.itensResumo}).`;
                        void navigator.clipboard?.writeText(msg);
                        onNotify('Mensagem pronta copiada para colar no WhatsApp!', 'success');
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#E7F8EE] text-[#15803D] text-[0.72rem] font-semibold hover:brightness-95 cursor-pointer"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      Mensagem pronta
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onNotify(`Telefone do cliente: ${c.telefone}`, 'info')
                      }
                      className="p-1.5 rounded-lg border border-[#CED8EC] text-[#2E3D66] hover:bg-[#F1F5FC] cursor-pointer"
                      title="Ver telefone"
                    >
                      <Phone className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </ZincCard>
  );
};

/* ---------- 4) MOVIMENTAÇÕES ---------- */
export const StockMovementsTab: React.FC = () => {
  const movements = useStockStore((s) => s.movements);
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [page, setPage] = useState(1);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return movements.filter((m) => {
      if (typeFilter && m.tipo !== typeFilter) return false;
      if (q && !`${m.produtoNome} ${m.motivo} ${m.documentoOrigem} ${m.usuario}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [movements, query, typeFilter]);

  const pageSize = 7;
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  return (
    <ZincCard className="flex-1 min-h-0 flex flex-col overflow-hidden">
      <div className="px-4 py-2.5 border-b border-[#DCE3F2] flex items-center gap-2 shrink-0">
        <div className="relative w-64">
          <Search className="w-3.5 h-3.5 text-[#7C88A8] absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Buscar produto, origem ou usuário..."
            className="w-full pl-8 pr-2.5 py-1.5 rounded-lg border border-[#CED8EC] bg-[#F5F8FE] text-[0.76rem]"
          />
        </div>
        <select
          value={typeFilter}
          onChange={(e) => {
            setTypeFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-[#CED8EC] bg-white px-2.5 py-1.5 text-[0.74rem]"
        >
          <option value="">Todos os tipos</option>
          <option value="entrada_compra">Entrada (compra)</option>
          <option value="entrada_devolucao">Entrada (devolução/liberação)</option>
          <option value="entrada_ajuste">Ajuste positivo</option>
          <option value="saida_retirada">Saída (retirada)</option>
          <option value="saida_perda">Perda / baixa</option>
          <option value="higienizacao">Higienização</option>
          <option value="manutencao">Manutenção</option>
        </select>
      </div>
      <div className="flex-1 min-h-0 overflow-hidden">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-[#DCE3F2] bg-[#F5F8FE] text-[0.7rem] font-bold uppercase text-[#526082]">
              <th className="py-2 px-4">Data</th>
              <th className="py-2 px-2">Produto</th>
              <th className="py-2 px-2">Origem</th>
              <th className="py-2 px-2">Motivo</th>
              <th className="py-2 px-2">Usuário</th>
              <th className="py-2 px-4 text-right">Qtd</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F1F5FC] text-[0.76rem]">
            {paged.map((m) => (
              <tr key={m.id} className="hover:bg-[#F5F8FE]">
                <td className="py-2.5 px-4 zinc-tabular text-[#526082]">{m.data}</td>
                <td className="py-2.5 px-2 font-semibold text-[#0E1A3B]">{m.produtoNome}</td>
                <td className="py-2.5 px-2 font-mono text-[0.7rem] text-[#163BB8]">
                  {m.documentoOrigem}
                </td>
                <td className="py-2.5 px-2 text-[#2E3D66]">{m.motivo}</td>
                <td className="py-2.5 px-2 text-[#526082]">{m.usuario}</td>
                <td
                  className={`py-2.5 px-4 text-right font-bold zinc-tabular ${
                    m.quantidade > 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'
                  }`}
                >
                  {m.quantidade > 0 ? `+${m.quantidade}` : m.quantidade}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="px-4 py-2 border-t border-[#DCE3F2] bg-[#F5F8FE] shrink-0">
        <ZincPagination
          page={safePage}
          totalPages={totalPages}
          totalItems={filtered.length}
          onChange={setPage}
        />
      </div>
    </ZincCard>
  );
};
