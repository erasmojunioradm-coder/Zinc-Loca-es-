import React, { useEffect, useState } from 'react';
import { ArrowRight, Plus, Search } from 'lucide-react';
import type { NavItemDef, NavRouteId } from '../../design/tokens';
import {
  ZincButton,
  ZincCard,
  ZincPagination,
  ZincStatusTag,
  ZincTabs,
} from '../ui/ZincPrimitives';

interface ModulePlaceholderViewProps {
  item: NavItemDef;
  onNavigate: (route: NavRouteId) => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}

export const ModulePlaceholderView: React.FC<ModulePlaceholderViewProps> = ({
  item,
  onNavigate,
  onNotify,
}) => {
  const [activeTab, setActiveTab] = useState(item.tabs[0] ?? 'Geral');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    setActiveTab(item.tabs[0] ?? 'Geral');
    setSearch('');
    setPage(1);
  }, [item]);

  const Icon = item.icon;
  const filteredRows = item.sampleRows.filter((row) =>
    `${row.col1} ${row.col2} ${row.col3} ${row.col4}`
      .toLowerCase()
      .includes(search.toLowerCase())
  );

  return (
    <div className="w-full h-full flex flex-col gap-4 p-[1.25rem] min-h-0 overflow-hidden bg-[#F1F5FC]">
      {/* Page Header */}
      <div className="flex items-start justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-11 h-11 rounded-2xl bg-[#E8EEFC] border border-[#CFDCF8] flex items-center justify-center shrink-0">
            <Icon
              className="w-5 h-5 text-[#163BB8]"
              style={item.iconAccent ? { color: item.iconAccent } : undefined}
            />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <h1 className="text-[1.25rem] font-bold text-[#0E1A3B] truncate">
                {item.label}
              </h1>
              <ZincStatusTag label={`Estrutura · ${item.phaseLabel}`} />
            </div>
            <p className="text-[0.8rem] text-[#526082] mt-0.5 truncate">
              {item.description}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <ZincButton
            variant="outline"
            size="sm"
            onClick={() => onNavigate('painel')}
          >
            Voltar ao Painel
          </ZincButton>
          <ZincButton
            size="sm"
            onClick={() =>
              onNotify(
                `Design aprovado! A lógica completa de "${item.label}" será construída em ${item.phaseLabel}.`,
                'info'
              )
            }
          >
            <Plus className="w-3.5 h-3.5" />
            Novo registro
          </ZincButton>
        </div>
      </div>

      {/* Tabs row */}
      <div className="shrink-0">
        <ZincTabs tabs={item.tabs} activeTab={activeTab} onChange={setActiveTab} />
      </div>

      {/* Standardized table / preview area */}
      <ZincCard className="flex-1 min-h-0 flex flex-col p-4 gap-3.5 overflow-hidden">
        <div className="flex items-center justify-between gap-3 shrink-0">
          <div className="relative w-full max-w-[22rem]">
            <Search className="w-4 h-4 text-[#7C88A8] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`Buscar em ${item.label.toLowerCase()}...`}
              className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-[#CED8EC] bg-[#F5F8FE] text-[0.8rem] text-[#0E1A3B] placeholder:text-[#7C88A8] focus:bg-white focus:border-[#163BB8] focus:outline-none"
            />
          </div>
          <span className="text-[0.74rem] text-[#526082] shrink-0">
            Aba ativa: <strong className="text-[#0E1A3B]">{activeTab}</strong>
          </span>
        </div>

        {/* Data grid preview */}
        <div className="flex-1 min-h-0 rounded-xl border border-[#DCE3F2] overflow-hidden flex flex-col">
          <div className="grid grid-cols-4 bg-[#F3F6FC] border-b border-[#DCE3F2] px-4 py-2.5 text-[0.74rem] font-bold text-[#2E3D66] shrink-0">
            {item.columnsHint.map((col, idx) => (
              <span key={col} className={idx === 3 ? 'text-right' : ''}>
                {col}
              </span>
            ))}
          </div>

          <div className="flex-1 min-h-0 divide-y divide-[#F1F5FC] bg-white">
            {filteredRows.length > 0 ? (
              filteredRows.map((row) => (
                <div
                  key={`${row.col1}-${row.col2}`}
                  className="grid grid-cols-4 items-center px-4 py-3 text-[0.8rem] hover:bg-[#FAF9FF] transition-colors"
                >
                  <span className="font-semibold text-[#0E1A3B] zinc-tabular truncate pr-2">
                    {row.col1}
                  </span>
                  <span className="text-[#2E3D66] truncate pr-2">{row.col2}</span>
                  <span className="text-[#526082] zinc-tabular truncate pr-2">{row.col3}</span>
                  <span className="text-right font-semibold text-[#163BB8] zinc-tabular truncate">
                    {row.col4}
                  </span>
                </div>
              ))
            ) : (
              <div className="h-full flex items-center justify-center text-[0.8rem] text-[#526082]">
                Nenhum exemplo encontrado para “{search}”.
              </div>
            )}
          </div>
        </div>

        {/* Bottom notice + pagination */}
        <div className="flex items-center justify-between gap-4 shrink-0 pt-1">
          <div className="flex items-center gap-2 text-[0.74rem] text-[#526082]">
            <span>
              Tela de prévia de layout (sem barras de rolagem). Implementação funcional prevista em{' '}
              <strong className="text-[#0E1A3B]">{item.phaseLabel}</strong>.
            </span>
            <ArrowRight className="w-3.5 h-3.5 text-[#163BB8] shrink-0" />
          </div>
          <ZincPagination
            page={page}
            totalPages={1}
            totalItems={filteredRows.length}
            onChange={setPage}
          />
        </div>
      </ZincCard>
    </div>
  );
};
