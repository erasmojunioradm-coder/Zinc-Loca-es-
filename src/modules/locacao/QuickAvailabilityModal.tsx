import React, { useMemo, useState } from 'react';
import { ArrowRight, Copy, Search, Zap } from 'lucide-react';
import {
  ZincButton,
  ZincInput,
  ZincModal,
  ZincPagination,
  ZincStatusTag,
} from '../../components/ui/ZincPrimitives';
import { addDaysLocal, todayLocal } from '../../shared/utils/dates';
import { formatBRL } from '../../shared/utils/money';
import { useAccessStore } from '../acesso/accessStore';
import { useCatalogStore } from '../catalogo/catalogStore';
import { useStockStore } from '../estoque/stockStore';
import { useKitsGalleryStore } from '../kits_galeria/kitsGalleryStore';
import { useAdvancedRentalsStore } from './advanced/advancedStore';
import { checkItemAvailabilityForRental } from './rentalAvailabilityEngine';
import { useRentalsStore } from './rentalsStore';

const STATUS_STYLE = {
  disponivel: { label: 'Disponível', bg: '#E7F8EE', color: '#15803D' },
  parcial: { label: 'Parcial', bg: '#FEF3C7', color: '#B45309' },
  indisponivel: { label: 'Indisponível', bg: '#FEE2E2', color: '#B91C1C' },
} as const;

function formatBrDate(iso: string): string {
  const parts = iso.split('-');
  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : iso;
}

export const QuickAvailabilityModal: React.FC<{
  open: boolean;
  onClose: () => void;
  onOpenRentals: () => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ open, onClose, onOpenRentals, onNotify }) => {
  const catalogItems = useCatalogStore((s) => s.items);
  const rentals = useRentalsStore((s) => s.rentals);
  const maintenanceOrders = useStockStore((s) => s.maintenanceOrders);
  const thirdPartyItems = useStockStore((s) => s.thirdPartyItems);
  const kits = useKitsGalleryStore((s) => s.kits);
  const optionHolds = useAdvancedRentalsStore((s) => s.optionHolds);
  const rentalRules = useAccessStore((s) => s.rentalRules);

  const [dataRetirada, setDataRetirada] = useState(() => todayLocal());
  const [dataDevolucao, setDataDevolucao] = useState(() => addDaysLocal(todayLocal(), 3));
  const [requestedQty, setRequestedQty] = useState(10);
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    const todayIso = todayLocal();
    const safeStart = dataRetirada || todayIso;
    const safeEnd = dataDevolucao >= safeStart ? dataDevolucao : safeStart;
    const qty = Math.max(1, Number.isFinite(requestedQty) ? requestedQty : 1);

    return catalogItems
      .filter((item) => !item.excluidoEm && item.tipo !== 'servico')
      .filter(
        (item) =>
          !q ||
          item.nome.toLowerCase().includes(q) ||
          item.codigo.toLowerCase().includes(q)
      )
      .map((item) => {
        const report = checkItemAvailabilityForRental(
          item,
          qty,
          safeStart,
          safeEnd,
          catalogItems,
          rentals,
          maintenanceOrders,
          thirdPartyItems,
          {
            folgaPreparoHoras: rentalRules.folgaPreparoHoras,
            todayIso,
            kits,
            optionHolds,
          }
        );
        return { item, report };
      })
      .sort((a, b) => {
        const order = { indisponivel: 0, parcial: 1, disponivel: 2 };
        return order[a.report.status] - order[b.report.status] || a.item.nome.localeCompare(b.item.nome);
      });
  }, [
    catalogItems,
    dataDevolucao,
    dataRetirada,
    kits,
    maintenanceOrders,
    optionHolds,
    query,
    rentalRules.folgaPreparoHoras,
    rentals,
    requestedQty,
    thirdPartyItems,
  ]);

  const pageSize = 5;
  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paged = rows.slice((safePage - 1) * pageSize, safePage * pageSize);

  const handleCopyWhatsApp = async (
    itemName: string,
    unitPriceCents: number,
    availableQty: number,
    statusLabel: string,
    similarName?: string
  ) => {
    const startBr = formatBrDate(dataRetirada);
    const endBr = formatBrDate(dataDevolucao >= dataRetirada ? dataDevolucao : dataRetirada);
    const lines = [
      `Olá! Conferi a disponibilidade de *${itemName}* para o período de *${startBr} a ${endBr}*:`,
      `• Situação: *${statusLabel}* (${availableQty} un. livres)`,
      `• Valor único da locação: *${formatBRL(unitPriceCents)}* cada (não é diária)`,
    ];
    if (similarName && statusLabel !== 'Disponível') {
      lines.push(`• Opção parecida disponível para complementar: *${similarName}*`);
    }
    lines.push('Quer que eu já reserve essas peças para você?');
    const message = lines.join('\n');

    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(message);
      }
      onNotify(`Texto pronto para WhatsApp copiado (${itemName})!`, 'success');
    } catch {
      onNotify('Texto gerado! Se o navegador bloquear a cópia, permita a área de transferência.', 'warning');
    }
  };

  return (
    <ZincModal
      open={open}
      title="Consulta rápida de disponibilidade (F2)"
      subtitle="Usa o motor real de estoque com folgas de preparo/higienização e bloqueio de devoluções atrasadas."
      onClose={onClose}
      maxWidthClass="max-w-[50rem]"
    >
      <div className="grid grid-cols-12 gap-3 mb-3">
        <div className="col-span-4">
          <ZincInput
            label="Retirada / Entrega"
            type="date"
            value={dataRetirada}
            onChange={(e) => {
              setDataRetirada(e.target.value);
              setPage(1);
            }}
          />
        </div>
        <div className="col-span-4">
          <ZincInput
            label="Devolução prevista"
            type="date"
            value={dataDevolucao}
            onChange={(e) => {
              setDataDevolucao(e.target.value);
              setPage(1);
            }}
          />
        </div>
        <div className="col-span-4">
          <ZincInput
            label="Quantidade desejada"
            type="number"
            min={1}
            value={requestedQty}
            onChange={(e) => {
              setRequestedQty(Math.max(1, Number(e.target.value) || 1));
              setPage(1);
            }}
          />
        </div>
      </div>

      <div className="relative mb-3">
        <Search className="w-4 h-4 text-[#7C88A8] absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setPage(1);
          }}
          placeholder="Buscar produto ou código (ex.: Cadeira, Mesa, CAD-001)..."
          className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#CED8EC] bg-[#F5F8FE] text-[0.8rem] focus:bg-white focus:border-[#163BB8] focus:outline-none"
        />
      </div>

      <div className="rounded-xl border border-[#DCE3F2] divide-y divide-[#F1F5FC] overflow-hidden">
        {paged.map(({ item, report }) => {
          const meta = STATUS_STYLE[report.status];
          const firstConflict = report.conflicts[0];
          const firstSimilar = report.suggestedSimilars[0];

          return (
            <div
              key={item.id}
              className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-[0.79rem] hover:bg-[#F5F8FE]"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 min-w-0">
                  <p className="font-semibold text-[#0E1A3B] truncate">{item.nome}</p>
                  <span className="text-[0.68rem] text-[#7C88A8] shrink-0">{item.codigo}</span>
                </div>
                <p className="text-[0.71rem] text-[#526082] zinc-tabular">
                  {report.availableQty} livres de {item.estoqueTotal} · Bloqueio{' '}
                  {formatBrDate(report.blockStart)} a {formatBrDate(report.blockEnd)}
                  {firstConflict ? ` · Conflito: ${firstConflict.contratoNumero} (${firstConflict.quantidade} un.)` : ''}
                </p>
                {firstSimilar && report.status !== 'disponivel' && (
                  <p className="text-[0.69rem] text-[#163BB8] font-medium truncate mt-0.5">
                    Similar sugerido: {firstSimilar.nome} ({firstSimilar.codigo})
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <ZincStatusTag label={meta.label} bg={meta.bg} color={meta.color} />
                <button
                  type="button"
                  onClick={() =>
                    void handleCopyWhatsApp(
                      item.nome,
                      item.valorLocacaoCents,
                      report.availableQty,
                      meta.label,
                      firstSimilar?.nome
                    )
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#CED8EC] bg-white hover:bg-[#F1F5FC] text-[0.72rem] font-semibold text-[#0E1A3B] cursor-pointer"
                  title="Copiar resposta pronta para WhatsApp"
                >
                  <Copy className="w-3.5 h-3.5 text-[#163BB8]" />
                  WhatsApp
                </button>
              </div>
            </div>
          );
        })}

        {paged.length === 0 && (
          <div className="px-4 py-8 text-center text-[0.8rem] text-[#7C88A8]">
            Nenhum item encontrado para essa busca.
          </div>
        )}
      </div>

      <div className="mt-3 pt-2.5 border-t border-[#DCE3F2]">
        <ZincPagination
          page={safePage}
          totalPages={totalPages}
          totalItems={rows.length}
          onChange={setPage}
        />
      </div>

      <div className="flex items-center justify-between mt-3">
        <span className="inline-flex items-center gap-1.5 text-[0.72rem] text-[#526082]">
          <Zap className="w-3.5 h-3.5 text-[#163BB8]" />
          Atalho global: F2 em qualquer tela
        </span>
        <div className="flex items-center gap-2">
          <ZincButton size="sm" variant="secondary" onClick={onClose}>
            Fechar
          </ZincButton>
          <ZincButton
            size="sm"
            variant="gold"
            onClick={() => {
              onClose();
              onOpenRentals();
            }}
          >
            Criar locação
            <ArrowRight className="w-3.5 h-3.5" />
          </ZincButton>
        </div>
      </div>
    </ZincModal>
  );
};
