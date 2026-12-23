import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  Copy,
  FolderTree,
  ImageOff,
  LayoutGrid,
  List,
  Package,
  Pencil,
  Plus,
  Search,
  Tag,
  Trash2,
  UploadCloud,
  Wallet,
  Wrench,
} from 'lucide-react';
import {
  ZincButton,
  ZincCard,
  ZincPagination,
  ZincStatusTag,
} from '../../shared/ui';
import { formatBRL } from '../../shared/utils/money';
import { useSensitivePermission } from '../acesso/permissions';
import {
  computeCatalogMetrics,
  useCatalogStore,
} from './catalogStore';
import {
  COLOR_OPTIONS,
  PRODUCT_STATUS_META,
  PRODUCT_TYPE_LABELS,
  STYLE_THEMES,
} from './defaults';
import { CategoryIcon } from './CategoryIcon';
import { CategoriesModal } from './CategoriesModal';
import { BatchPhotoImportModal } from './BatchPhotoImportModal';
import { ProductModal } from './ProductModal';
import type { CatalogItem, ProductType } from './types';

export const CatalogView: React.FC<{
  actorName: string;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ actorName, onNotify }) => {
  const canViewCosts = useSensitivePermission('verCustosELucro');
  const categories = useCatalogStore((s) => s.categories);
  const items = useCatalogStore((s) => s.items);
  const duplicateItem = useCatalogStore((s) => s.duplicateItem);
  const softDeleteItem = useCatalogStore((s) => s.softDeleteItem);
  const batchUpdateStatus = useCatalogStore((s) => s.batchUpdateStatus);
  const batchUpdateCategory = useCatalogStore((s) => s.batchUpdateCategory);
  const batchAdjustRentalPricePercent = useCatalogStore((s) => s.batchAdjustRentalPricePercent);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [viewMode, setViewMode] = useState<'tabela' | 'grade'>('tabela');
  const [query, setQuery] = useState('');
  const [catFilter, setCatFilter] = useState('');
  const [temaFilter, setTemaFilter] = useState('');
  const [corFilter, setCorFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [onlyLowStock, setOnlyLowStock] = useState(false);
  const [onlyNoPhoto, setOnlyNoPhoto] = useState(false);
  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Modals
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<CatalogItem | null>(null);
  const [newInitialType, setNewInitialType] = useState<ProductType>('locacao');
  const [categoriesModalOpen, setCategoriesModalOpen] = useState(false);
  const [batchPhotoOpen, setBatchPhotoOpen] = useState(false);

  const rootCategories = useMemo(() => categories.filter((c) => !c.paiId), [categories]);
  const categoryMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const metrics = useMemo(() => computeCatalogMetrics(items), [items]);

  // Atalhos: Ctrl+N (novo item) e Ctrl+F (busca dentro da tela)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        setEditingItem(null);
        setNewInitialType('locacao');
        setProductModalOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (item.excluidoEm) return false;
      if (catFilter && item.categoriaId !== catFilter) return false;
      if (temaFilter && !item.temas.includes(temaFilter)) return false;
      if (corFilter && !item.cores.includes(corFilter)) return false;
      if (statusFilter && item.status !== statusFilter) return false;
      if (
        onlyLowStock &&
        (item.tipo === 'servico' || item.estoqueMinimo <= 0 || item.estoqueTotal > item.estoqueMinimo)
      ) {
        return false;
      }
      if (onlyNoPhoto && (item.tipo === 'servico' || item.fotos.length > 0)) return false;
      if (q) {
        const hay = `${item.nome} ${item.codigo} ${item.tags.join(' ')} ${item.medidas}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [items, query, catFilter, temaFilter, corFilter, statusFilter, onlyLowStock, onlyNoPhoto]);

  const pageSize = viewMode === 'tabela' ? 6 : 8;
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedItems = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleSelectPage = () => {
    const pageIds = pagedItems.map((i) => i.id);
    const allSelected = pageIds.length > 0 && pageIds.every((id) => selectedIds.includes(id));
    if (allSelected) {
      setSelectedIds((prev) => prev.filter((id) => !pageIds.includes(id)));
    } else {
      setSelectedIds((prev) => Array.from(new Set([...prev, ...pageIds])));
    }
  };

  const openEdit = (item: CatalogItem) => {
    setEditingItem(item);
    setNewInitialType(item.tipo);
    setProductModalOpen(true);
  };

  return (
    <div className="w-full h-full flex flex-col gap-3 p-[1.15rem] min-h-0 overflow-hidden bg-[#F1F5FC]">
      {/* Cabeçalho */}
      <div className="flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-[#E8EEFC] border border-[#CFDCF8] flex items-center justify-center shrink-0">
            <Tag className="w-5 h-5 text-[#163BB8]" />
          </div>
          <div className="min-w-0">
            <h1 className="text-[1.2rem] font-bold text-[#0E1A3B] truncate">
              Produtos e serviços
            </h1>
            <p className="text-[0.76rem] text-[#526082] truncate">
              Catálogo de valor único por locação, reposição, variações e etiquetas por peça.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <ZincButton
            size="sm"
            variant="secondary"
            onClick={() => setCategoriesModalOpen(true)}
          >
            <FolderTree className="w-3.5 h-3.5" />
            Categorias
          </ZincButton>
          <ZincButton
            size="sm"
            variant="secondary"
            onClick={() => setBatchPhotoOpen(true)}
          >
            <UploadCloud className="w-3.5 h-3.5" />
            Fotos em lote
          </ZincButton>
          <ZincButton
            size="sm"
            variant="secondary"
            onClick={() => {
              setEditingItem(null);
              setNewInitialType('servico');
              setProductModalOpen(true);
            }}
          >
            <Wrench className="w-3.5 h-3.5" />
            Novo serviço
          </ZincButton>
          <ZincButton
            size="sm"
            onClick={() => {
              setEditingItem(null);
              setNewInitialType('locacao');
              setProductModalOpen(true);
            }}
          >
            <Plus className="w-3.5 h-3.5" />
            Novo produto
          </ZincButton>
        </div>
      </div>

      {/* 4 indicadores do topo */}
      <div className="grid grid-cols-4 gap-3 shrink-0">
        {[
          {
            label: 'Itens cadastrados',
            value: String(metrics.totalItems),
            sub: `${metrics.servicesCount} serviço(s) · ${metrics.withoutPhotoCount} sem foto`,
            icon: Package,
            bg: '#E8EEFC',
            color: '#163BB8',
          },
          {
            label: 'Patrimônio (custo)',
            value: canViewCosts ? formatBRL(metrics.patrimonyCents) : 'Acesso restrito',
            sub: canViewCosts ? 'Soma de custo × estoque próprio' : 'Visível apenas para perfis autorizados',
            icon: Wallet,
            bg: '#E7F8EE',
            color: '#15803D',
          },
          {
            label: 'Em manutenção',
            value: String(metrics.inMaintenanceCount),
            sub: 'Temporariamente indisponíveis',
            icon: Wrench,
            bg: '#FEF3C7',
            color: '#B45309',
          },
          {
            label: 'Estoque baixo',
            value: String(metrics.lowStockCount),
            sub: 'Abaixo ou igual ao mínimo',
            icon: AlertTriangle,
            bg: '#FEE2E2',
            color: '#B91C1C',
          },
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
              <div className="min-w-0">
                <p className="text-[0.68rem] font-semibold text-[#526082] truncate">{kpi.label}</p>
                <p className="text-[1.08rem] font-extrabold text-[#0E1A3B] zinc-tabular truncate leading-tight">
                  {kpi.value}
                </p>
                <p className="text-[0.64rem] text-[#7C88A8] truncate">{kpi.sub}</p>
              </div>
            </ZincCard>
          );
        })}
      </div>

      {/* Barra de filtros + seleção em lote */}
      <ZincCard className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
          <div className="relative w-56 shrink-0">
            <Search className="w-3.5 h-3.5 text-[#7C88A8] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              ref={searchInputRef}
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Buscar nome, código, tag (Ctrl+F)"
              className="w-full pl-8 pr-2.5 py-1.5 rounded-lg border border-[#CED8EC] bg-[#F5F8FE] text-[0.76rem] focus:bg-white focus:border-[#163BB8] focus:outline-none"
            />
          </div>

          <select
            value={catFilter}
            onChange={(e) => {
              setCatFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-[#CED8EC] bg-white px-2.5 py-1.5 text-[0.74rem] text-[#0E1A3B]"
          >
            <option value="">Todas categorias</option>
            {rootCategories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </select>

          <select
            value={temaFilter}
            onChange={(e) => {
              setTemaFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-[#CED8EC] bg-white px-2.5 py-1.5 text-[0.74rem] text-[#0E1A3B]"
          >
            <option value="">Tema</option>
            {STYLE_THEMES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          <select
            value={corFilter}
            onChange={(e) => {
              setCorFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-[#CED8EC] bg-white px-2.5 py-1.5 text-[0.74rem] text-[#0E1A3B]"
          >
            <option value="">Cor</option>
            {COLOR_OPTIONS.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-[#CED8EC] bg-white px-2.5 py-1.5 text-[0.74rem] text-[#0E1A3B]"
          >
            <option value="">Status</option>
            <option value="ativo">Ativo</option>
            <option value="manutencao">Em manutenção</option>
            <option value="inativo">Inativo</option>
            <option value="descontinuado">Descontinuado</option>
          </select>

          <button
            type="button"
            onClick={() => {
              setOnlyLowStock((v) => !v);
              setPage(1);
            }}
            className={`px-2.5 py-1.5 rounded-lg text-[0.72rem] font-semibold border cursor-pointer transition-colors ${
              onlyLowStock
                ? 'bg-[#FEE2E2] text-[#B91C1C] border-[#FCA5A5]'
                : 'bg-white text-[#2E3D66] border-[#CED8EC] hover:bg-[#F5F8FE]'
            }`}
          >
            Estoque baixo
          </button>

          <button
            type="button"
            onClick={() => {
              setOnlyNoPhoto((v) => !v);
              setPage(1);
            }}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[0.72rem] font-semibold border cursor-pointer transition-colors ${
              onlyNoPhoto
                ? 'bg-[#FEF3C7] text-[#B45309] border-[#FCD34D]'
                : 'bg-white text-[#2E3D66] border-[#CED8EC] hover:bg-[#F5F8FE]'
            }`}
          >
            <ImageOff className="w-3 h-3" />
            Sem foto ({metrics.withoutPhotoCount})
          </button>
        </div>

        <div className="flex items-center gap-1 p-0.5 bg-[#DCE3F2] rounded-lg shrink-0">
          <button
            type="button"
            onClick={() => setViewMode('tabela')}
            className={`p-1.5 rounded-md cursor-pointer ${
              viewMode === 'tabela' ? 'bg-white text-[#163BB8] shadow-sm' : 'text-[#526082]'
            }`}
            aria-label="Visão em tabela"
          >
            <List className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setViewMode('grade')}
            className={`p-1.5 rounded-md cursor-pointer ${
              viewMode === 'grade' ? 'bg-white text-[#163BB8] shadow-sm' : 'text-[#526082]'
            }`}
            aria-label="Visão em grade"
          >
            <LayoutGrid className="w-3.5 h-3.5" />
          </button>
        </div>
      </ZincCard>

      {/* Ações em lote */}
      {selectedIds.length > 0 && (
        <div className="px-3.5 py-2 rounded-xl bg-[#0E1A3B] text-white flex items-center justify-between gap-3 shrink-0 text-[0.76rem]">
          <span className="font-semibold">
            {selectedIds.length} item(ns) selecionado(s)
          </span>
          <div className="flex items-center gap-2">
            <select
              defaultValue=""
              onChange={(e) => {
                if (!e.target.value) return;
                batchUpdateCategory(selectedIds, e.target.value);
                onNotify('Categoria atualizada em lote!', 'success');
                setSelectedIds([]);
              }}
              className="rounded-lg bg-white/15 border border-white/25 px-2 py-1 text-[0.72rem] text-white"
            >
              <option value="" className="text-[#0E1A3B]">
                Mudar categoria...
              </option>
              {rootCategories.map((c) => (
                <option key={c.id} value={c.id} className="text-[#0E1A3B]">
                  {c.nome}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => {
                batchAdjustRentalPricePercent(selectedIds, 5);
                onNotify('Locação reajustada em +5% para os itens selecionados!', 'success');
                setSelectedIds([]);
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 cursor-pointer font-semibold"
            >
              <ArrowUpDown className="w-3 h-3" />
              +5% preço
            </button>
            <button
              type="button"
              onClick={() => {
                batchUpdateStatus(selectedIds, 'ativo');
                onNotify('Itens ativados em lote!', 'success');
                setSelectedIds([]);
              }}
              className="px-2.5 py-1 rounded-lg bg-[#16A34A] hover:bg-[#15803D] cursor-pointer font-semibold"
            >
              Ativar
            </button>
            <button
              type="button"
              onClick={() => {
                batchUpdateStatus(selectedIds, 'inativo');
                onNotify('Itens inativados em lote!', 'info');
                setSelectedIds([]);
              }}
              className="px-2.5 py-1 rounded-lg bg-[#DC2626]/85 hover:bg-[#DC2626] cursor-pointer font-semibold"
            >
              Inativar
            </button>
          </div>
        </div>
      )}

      {/* Conteúdo principal (Tabela ou Grade) */}
      <ZincCard className="flex-1 min-h-0 flex flex-col overflow-hidden">
        {viewMode === 'tabela' ? (
          <div className="flex-1 min-h-0 overflow-hidden">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#DCE3F2] bg-[#F5F8FE] text-[0.7rem] font-bold uppercase tracking-wider text-[#526082]">
                  <th className="py-2.5 pl-4 pr-2 w-9">
                    <input
                      type="checkbox"
                      checked={
                        pagedItems.length > 0 &&
                        pagedItems.every((i) => selectedIds.includes(i.id))
                      }
                      onChange={toggleSelectPage}
                      className="accent-[#163BB8]"
                    />
                  </th>
                  <th className="py-2.5 px-2">Produto / Serviço</th>
                  <th className="py-2.5 px-2">Categoria</th>
                  <th className="py-2.5 px-2 text-right">Locação (única)</th>
                  <th className="py-2.5 px-2 text-right">Reposição</th>
                  <th className="py-2.5 px-2 text-center">Estoque</th>
                  <th className="py-2.5 px-2 text-center">Status</th>
                  <th className="py-2.5 pl-2 pr-4 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5FC] text-[0.79rem]">
                {pagedItems.map((item) => {
                  const cat = categoryMap.get(item.categoriaId);
                  const sub = item.subcategoriaId ? categoryMap.get(item.subcategoriaId) : null;
                  const meta = PRODUCT_STATUS_META[item.status];
                  const isLow =
                    item.tipo !== 'servico' &&
                    item.estoqueMinimo > 0 &&
                    item.estoqueTotal <= item.estoqueMinimo;
                  const cover = item.fotos[0]?.dataUrl;

                  return (
                    <tr key={item.id} className="hover:bg-[#F5F8FE] transition-colors">
                      <td className="py-2.5 pl-4 pr-2">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(item.id)}
                          onChange={() => toggleSelect(item.id)}
                          className="accent-[#163BB8]"
                        />
                      </td>
                      <td className="py-2.5 px-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          {cover ? (
                            <img
                              src={cover}
                              alt={item.nome}
                              className="w-9 h-9 rounded-lg object-cover border border-[#DCE3F2] shrink-0"
                            />
                          ) : (
                            <CategoryIcon
                              icon={cat?.icone ?? 'sparkles'}
                              color={cat?.cor ?? '#163BB8'}
                              size="sm"
                            />
                          )}
                          <div className="min-w-0">
                            <p className="font-bold text-[#0E1A3B] truncate">{item.nome}</p>
                            <p className="text-[0.68rem] text-[#526082] zinc-tabular truncate">
                              {item.codigo} · {PRODUCT_TYPE_LABELS[item.tipo]}
                              {item.variacoes.length > 0 ? ` · ${item.variacoes.length} var.` : ''}
                              {item.controlePorPeca ? ' · QR/peça' : ''}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-2.5 px-2 text-[0.75rem] text-[#2E3D66]">
                        <p className="font-medium truncate">{cat?.nome ?? '—'}</p>
                        {sub && <p className="text-[0.67rem] text-[#7C88A8] truncate">{sub.nome}</p>}
                      </td>
                      <td className="py-2.5 px-2 text-right font-bold text-[#0E1A3B] zinc-tabular">
                        {item.sobConsulta
                          ? 'Sob consulta'
                          : item.valorLocacaoCents > 0
                          ? formatBRL(item.valorLocacaoCents)
                          : item.precoVendaCents > 0
                          ? `${formatBRL(item.precoVendaCents)} (PDV)`
                          : '—'}
                      </td>
                      <td className="py-2.5 px-2 text-right text-[#526082] zinc-tabular">
                        {item.valorReposicaoCents > 0 ? formatBRL(item.valorReposicaoCents) : '—'}
                      </td>
                      <td className="py-2.5 px-2 text-center zinc-tabular">
                        {item.tipo === 'servico' ? (
                          <span className="text-[0.7rem] text-[#7C88A8]">Serviço</span>
                        ) : (
                          <span
                            className={`font-bold ${
                              isLow ? 'text-[#B91C1C]' : 'text-[#0E1A3B]'
                            }`}
                          >
                            {item.estoqueTotal} {item.unidade}
                            {isLow && ' ⚠'}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-2 text-center">
                        <ZincStatusTag label={meta.label} bg={meta.bg} color={meta.color} />
                      </td>
                      <td className="py-2.5 pl-2 pr-4">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(item)}
                            className="p-1.5 rounded-lg text-[#163BB8] hover:bg-[#E8EEFC] cursor-pointer"
                            title="Editar"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const copy = duplicateItem(item.id, actorName);
                              if (copy) onNotify(`Duplicado como ${copy.codigo}!`, 'success');
                            }}
                            className="p-1.5 rounded-lg text-[#526082] hover:bg-[#F1F5FC] cursor-pointer"
                            title="Duplicar"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              softDeleteItem(item.id, actorName);
                              onNotify(`"${item.nome}" movido para a lixeira.`, 'info');
                            }}
                            className="p-1.5 rounded-lg text-[#7C88A8] hover:text-[#DC2626] hover:bg-[#FEE2E2] cursor-pointer"
                            title="Excluir"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {pagedItems.length === 0 && (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-[0.82rem] text-[#7C88A8]">
                      Nenhum produto ou serviço encontrado com esses filtros.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="flex-1 min-h-0 p-3.5 grid grid-cols-4 gap-3 content-start">
            {pagedItems.map((item) => {
              const cat = categoryMap.get(item.categoriaId);
              const meta = PRODUCT_STATUS_META[item.status];
              const cover = item.fotos[0]?.dataUrl;
              return (
                <div
                  key={item.id}
                  onClick={() => openEdit(item)}
                  className="rounded-xl border border-[#DCE3F2] bg-white overflow-hidden hover:border-[#B5A5F2] hover:shadow-sm transition-all cursor-pointer flex flex-col"
                >
                  <div className="h-24 bg-[#F5F3FC] flex items-center justify-center relative">
                    {cover ? (
                      <img src={cover} alt={item.nome} className="w-full h-full object-cover" />
                    ) : (
                      <CategoryIcon
                        icon={cat?.icone ?? 'sparkles'}
                        color={cat?.cor ?? '#163BB8'}
                        size="lg"
                      />
                    )}
                    <span className="absolute top-1.5 right-1.5">
                      <ZincStatusTag label={meta.label} bg={meta.bg} color={meta.color} />
                    </span>
                  </div>
                  <div className="p-2.5 flex flex-col gap-0.5">
                    <p className="text-[0.65rem] font-mono text-[#7C88A8]">{item.codigo}</p>
                    <p className="text-[0.78rem] font-bold text-[#0E1A3B] truncate">{item.nome}</p>
                    <div className="flex items-center justify-between mt-1 text-[0.74rem]">
                      <span className="font-extrabold text-[#163BB8] zinc-tabular">
                        {item.sobConsulta ? 'Consulta' : formatBRL(item.valorLocacaoCents)}
                      </span>
                      <span className="text-[#526082] zinc-tabular">
                        {item.tipo === 'servico' ? 'Serviço' : `${item.estoqueTotal} ${item.unidade}`}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        <div className="px-4 py-2.5 border-t border-[#DCE3F2] bg-[#F5F8FE] shrink-0">
          <ZincPagination
            page={safePage}
            totalPages={totalPages}
            totalItems={filtered.length}
            onChange={setPage}
          />
        </div>
      </ZincCard>

      {/* Modais */}
      <ProductModal
        open={productModalOpen}
        editingItem={editingItem}
        initialType={newInitialType}
        actorName={actorName}
        onClose={() => setProductModalOpen(false)}
        onNotify={onNotify}
      />
      <CategoriesModal
        open={categoriesModalOpen}
        onClose={() => setCategoriesModalOpen(false)}
        onNotify={onNotify}
      />
      <BatchPhotoImportModal
        open={batchPhotoOpen}
        onClose={() => setBatchPhotoOpen(false)}
        onNotify={onNotify}
      />
    </div>
  );
};
