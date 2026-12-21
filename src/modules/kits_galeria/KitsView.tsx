import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Gift,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Store,
  Trash2,
  Users,
} from 'lucide-react';
import {
  ZincButton,
  ZincCard,
  ZincPagination,
  ZincStatusTag,
} from '../../shared/ui';
import { formatBRL } from '../../shared/utils/money';
import { useCatalogStore } from '../catalogo/catalogStore';
import { STYLE_THEMES } from '../catalogo/defaults';
import { computeKitAvailability, computeKitEconomics } from './kitCalculations';
import { useKitsGalleryStore } from './kitsGalleryStore';
import { KitModal } from './KitModal';
import type { ThemeKit } from './types';

export const KitsView: React.FC<{
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ onNotify }) => {
  const catalogItems = useCatalogStore((s) => s.items);
  const kits = useKitsGalleryStore((s) => s.kits);
  const duplicateKit = useKitsGalleryStore((s) => s.duplicateKit);
  const deleteKit = useKitsGalleryStore((s) => s.deleteKit);
  const toggleKitShowcase = useKitsGalleryStore((s) => s.toggleKitShowcase);

  const [query, setQuery] = useState('');
  const [temaFilter, setTemaFilter] = useState('');
  const [onlyShowcase, setOnlyShowcase] = useState(false);
  const [page, setPage] = useState(1);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingKit, setEditingKit] = useState<ThemeKit | null>(null);

  const enriched = useMemo(
    () =>
      kits.map((kit) => ({
        kit,
        economics: computeKitEconomics(kit, catalogItems),
        availability: computeKitAvailability(kit, catalogItems),
      })),
    [kits, catalogItems]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return enriched.filter(({ kit }) => {
      if (temaFilter && kit.tema !== temaFilter) return false;
      if (onlyShowcase && !kit.mostrarNaVitrine) return false;
      if (q && !`${kit.nome} ${kit.codigo} ${kit.tema} ${kit.descricao}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [enriched, query, temaFilter, onlyShowcase]);

  const pageSize = 4;
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  const avgSavings = useMemo(() => {
    if (!enriched.length) return 0;
    const total = enriched.reduce((sum, e) => sum + e.economics.savingsPercent, 0);
    return Math.round((total / enriched.length) * 10) / 10;
  }, [enriched]);

  const limitedCount = enriched.filter((e) => e.availability.availableKits <= 1).length;
  const showcaseCount = kits.filter((k) => k.mostrarNaVitrine).length;

  return (
    <div className="w-full h-full flex flex-col gap-3 p-[1.15rem] min-h-0 overflow-hidden bg-[#F1F5FC]">
      <div className="flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-[#FEF3C7] border border-[#F5D67B] flex items-center justify-center shrink-0">
            <Gift className="w-5 h-5 text-[#B8872B]" />
          </div>
          <div className="min-w-0">
            <h1 className="text-[1.2rem] font-bold text-[#0E1A3B] truncate">Kits (Tema)</h1>
            <p className="text-[0.76rem] text-[#526082] truncate">
              Combos por tema com economia automática, item limitante e expansão para separação.
            </p>
          </div>
        </div>
        <ZincButton
          size="sm"
          onClick={() => {
            setEditingKit(null);
            setModalOpen(true);
          }}
        >
          <Plus className="w-3.5 h-3.5" />
          Novo kit
        </ZincButton>
      </div>

      <div className="grid grid-cols-4 gap-3 shrink-0">
        {[
          { label: 'Kits cadastrados', value: String(kits.length), icon: Gift, bg: '#E8EEFC', color: '#163BB8' },
          { label: 'Publicados na vitrine', value: String(showcaseCount), icon: Store, bg: '#DBEAFE', color: '#1D4ED8' },
          { label: 'Economia média', value: `${avgSavings}%`, icon: Sparkles, bg: '#E7F8EE', color: '#15803D' },
          { label: 'Baixa disponibilidade', value: String(limitedCount), icon: AlertTriangle, bg: '#FEF3C7', color: '#B45309' },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <ZincCard key={kpi.label} className="px-4 py-2.5 flex items-center gap-3">
              <div
                className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                style={{ backgroundColor: kpi.bg, color: kpi.color }}
              >
                <Icon className="w-4.5 h-4.5" />
              </div>
              <div>
                <p className="text-[0.68rem] font-semibold text-[#526082]">{kpi.label}</p>
                <p className="text-[1.1rem] font-extrabold text-[#0E1A3B] zinc-tabular leading-tight">
                  {kpi.value}
                </p>
              </div>
            </ZincCard>
          );
        })}
      </div>

      <ZincCard className="px-3 py-2 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2">
          <div className="relative w-64">
            <Search className="w-3.5 h-3.5 text-[#7C88A8] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Buscar kit, tema ou código..."
              className="w-full pl-8 pr-2.5 py-1.5 rounded-lg border border-[#CED8EC] bg-[#F5F8FE] text-[0.76rem] focus:bg-white focus:border-[#163BB8] focus:outline-none"
            />
          </div>
          <select
            value={temaFilter}
            onChange={(e) => {
              setTemaFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-[#CED8EC] bg-white px-2.5 py-1.5 text-[0.74rem] text-[#0E1A3B]"
          >
            <option value="">Todos os temas</option>
            {STYLE_THEMES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => {
              setOnlyShowcase((v) => !v);
              setPage(1);
            }}
            className={`px-2.5 py-1.5 rounded-lg text-[0.72rem] font-semibold border cursor-pointer ${
              onlyShowcase
                ? 'bg-[#DBEAFE] text-[#1D4ED8] border-[#93C5FD]'
                : 'bg-white text-[#2E3D66] border-[#CED8EC]'
            }`}
          >
            Só na vitrine
          </button>
        </div>
      </ZincCard>

      <ZincCard className="flex-1 min-h-0 flex flex-col overflow-hidden">
        <div className="flex-1 min-h-0 p-4 grid grid-cols-2 gap-4 overflow-hidden">
          {paged.map(({ kit, economics, availability }) => (
            <div
              key={kit.id}
              className="rounded-2xl border border-[#DCE3F2] bg-white overflow-hidden flex min-h-0 hover:border-[#B5A5F2] transition-colors"
            >
              <div className="w-[40%] relative bg-[#0E1A3B] shrink-0">
                {kit.fotos[0] ? (
                  <img
                    src={kit.fotos[0]}
                    alt={kit.nome}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-[#E8C670]">
                    <Gift className="w-10 h-10" />
                  </div>
                )}
                <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md bg-black/55 text-[#E8C670] text-[0.66rem] font-bold">
                  {kit.tema}
                </span>
              </div>

              <div className="flex-1 min-w-0 p-3.5 flex flex-col justify-between gap-2">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[0.66rem] font-mono text-[#7C88A8]">{kit.codigo}</p>
                      <h3 className="text-[0.94rem] font-bold text-[#0E1A3B] truncate">
                        {kit.nome}
                      </h3>
                    </div>
                    <ZincStatusTag
                      label={kit.mostrarNaVitrine ? 'Na vitrine' : 'Interno'}
                      bg={kit.mostrarNaVitrine ? '#DBEAFE' : '#F3F4F6'}
                      color={kit.mostrarNaVitrine ? '#1D4ED8' : '#4B5563'}
                    />
                  </div>
                  <p className="text-[0.72rem] text-[#526082] mt-1 line-clamp-2">
                    {kit.descricao}
                  </p>
                  <p className="inline-flex items-center gap-1.5 text-[0.7rem] text-[#2E3D66] font-medium mt-1.5">
                    <Users className="w-3.5 h-3.5 text-[#163BB8]" />
                    {kit.capacidadePessoas} pessoas · {kit.capacidadeMesas} mesas · {kit.itens.length} itens
                  </p>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <div>
                      <span className="text-[0.68rem] text-[#7C88A8] line-through mr-1.5 zinc-tabular">
                        {formatBRL(economics.separateTotalCents)}
                      </span>
                      <span className="text-[1.05rem] font-extrabold text-[#163BB8] zinc-tabular">
                        {formatBRL(economics.kitPriceCents)}
                      </span>
                    </div>
                    {economics.savingsCents > 0 && (
                      <span className="px-2 py-0.5 rounded-md bg-[#E7F8EE] text-[#15803D] text-[0.68rem] font-bold zinc-tabular">
                        Economia {formatBRL(economics.savingsCents)} ({economics.savingsPercent.toFixed(0)}%)
                      </span>
                    )}
                  </div>

                  <div
                    className={`flex items-center gap-1.5 text-[0.7rem] font-semibold px-2 py-1 rounded-lg ${
                      availability.availableKits > 1
                        ? 'bg-[#E7F8EE]/80 text-[#15803D]'
                        : availability.availableKits === 1
                        ? 'bg-[#FEF3C7] text-[#B45309]'
                        : 'bg-[#FEE2E2] text-[#B91C1C]'
                    }`}
                  >
                    {availability.availableKits > 0 ? (
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    )}
                    <span className="truncate">
                      {availability.availableKits} kit(s) livre(s)
                      {availability.limitingProductName
                        ? ` · limitante: ${availability.limitingProductName}`
                        : ''}
                    </span>
                  </div>

                  <div className="flex items-center justify-end gap-1 pt-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        toggleKitShowcase(kit.id);
                        onNotify(
                          kit.mostrarNaVitrine
                            ? `"${kit.nome}" ocultado da vitrine.`
                            : `"${kit.nome}" publicado na vitrine!`,
                          'info'
                        );
                      }}
                      className="p-1.5 rounded-lg text-[#1D4ED8] hover:bg-[#DBEAFE] cursor-pointer"
                      title="Alternar vitrine"
                    >
                      <Store className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingKit(kit);
                        setModalOpen(true);
                      }}
                      className="p-1.5 rounded-lg text-[#163BB8] hover:bg-[#E8EEFC] cursor-pointer"
                      title="Editar"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const copy = duplicateKit(kit.id);
                        if (copy) onNotify(`Kit duplicado como ${copy.codigo}!`, 'success');
                      }}
                      className="p-1.5 rounded-lg text-[#526082] hover:bg-[#F1F5FC] cursor-pointer"
                      title="Duplicar"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        deleteKit(kit.id);
                        onNotify(`Kit "${kit.nome}" excluído.`, 'info');
                      }}
                      className="p-1.5 rounded-lg text-[#7C88A8] hover:text-[#DC2626] hover:bg-[#FEE2E2] cursor-pointer"
                      title="Excluir"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="px-4 py-2.5 border-t border-[#DCE3F2] bg-[#F5F8FE] shrink-0">
          <ZincPagination
            page={safePage}
            totalPages={totalPages}
            totalItems={filtered.length}
            onChange={setPage}
          />
        </div>
      </ZincCard>

      <KitModal
        open={modalOpen}
        editingKit={editingKit}
        onClose={() => setModalOpen(false)}
        onNotify={onNotify}
      />
    </div>
  );
};
