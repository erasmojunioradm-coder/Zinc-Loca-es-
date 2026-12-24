import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Cake,
  Clock,
  Pencil,
  Plus,
  Search,
  Trophy,
  Users,
  Zap,
} from 'lucide-react';
import {
  ZincButton,
  ZincCard,
  ZincPagination,
  ZincStatusTag,
  ZincTabs,
} from '../../shared/ui';
import { formatBRL } from '../../shared/utils/money';
import { todayLocal } from '../../shared/utils/dates';
import { getBirthdaysOfMonth, getInactiveCustomers } from './customerUtils';
import { CUSTOMER_TAGS, CUSTOMER_TAG_COLORS } from './defaults';
import { useCustomersStore } from './customersStore';
import { QuickCustomerModal } from './QuickCustomerModal';
import { CustomerModal } from './CustomerModal';
import type { Customer, CustomerTag } from './types';

export const CustomersView: React.FC<{
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ onNotify }) => {
  const customers = useCustomersStore((s) => s.customers);

  const [tab, setTab] = useState('Todos');
  const [query, setQuery] = useState('');
  const [tagFilter, setTagFilter] = useState<string>('');
  const [page, setPage] = useState(1);

  const [quickOpen, setQuickOpen] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<Customer | null>(null);

  const todayIso = todayLocal();
  const activeCustomers = useMemo(() => customers.filter((c) => !c.anonimizado), [customers]);
  const birthdays = useMemo(() => getBirthdaysOfMonth(activeCustomers, 12), [activeCustomers]);
  const inactive = useMemo(
    () => getInactiveCustomers(activeCustomers, todayIso, 3),
    [activeCustomers, todayIso]
  );
  const pendingCount = activeCustomers.filter((c) => c.pendenciasAbertasCents > 0).length;

  const listForTab = useMemo(() => {
    let base = activeCustomers;
    if (tab === 'Aniversariantes') base = birthdays;
    else if (tab === 'Reativar (+3m)') base = inactive;
    else if (tab === 'Ranking VIP') {
      base = [...activeCustomers].sort((a, b) => b.totalGastoCents - a.totalGastoCents);
    }

    const q = query.trim().toLowerCase();
    return base.filter((c) => {
      if (tagFilter && !c.etiquetas.includes(tagFilter as CustomerTag)) return false;
      if (q && !`${c.nome} ${c.codigo} ${c.documento} ${c.telefone} ${c.email}`.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [activeCustomers, birthdays, inactive, tab, query, tagFilter]);

  const pageSize = 6;
  const totalPages = Math.max(1, Math.ceil(listForTab.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paged = listForTab.slice((safePage - 1) * pageSize, safePage * pageSize);

  return (
    <div className="w-full h-full flex flex-col gap-3 p-[1.15rem] min-h-0 overflow-hidden bg-[#F1F5FC]">
      <div className="flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-[#E8EEFC] border border-[#CFDCF8] flex items-center justify-center shrink-0">
            <Users className="w-5 h-5 text-[#163BB8]" />
          </div>
          <div className="min-w-0">
            <h1 className="text-[1.2rem] font-bold text-[#0E1A3B] truncate">Clientes</h1>
            <p className="text-[0.76rem] text-[#526082] truncate">
              Cadastro PF/PJ, endereços, autorizados a retirar, documentos, risco interno e LGPD.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <ZincButton size="sm" variant="gold" onClick={() => setQuickOpen(true)}>
            <Zap className="w-3.5 h-3.5" />
            Cliente rápido
          </ZincButton>
          <ZincButton
            size="sm"
            onClick={() => {
              setEditingCustomer(null);
              setModalOpen(true);
            }}
          >
            <Plus className="w-3.5 h-3.5" />
            Novo cliente
          </ZincButton>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-4 gap-3 shrink-0">
        {[
          { label: 'Clientes ativos', value: String(activeCustomers.length), icon: Users, bg: '#E8EEFC', color: '#163BB8' },
          { label: 'Aniversariantes (Dez)', value: String(birthdays.length), icon: Cake, bg: '#FCE7F3', color: '#BE185D' },
          { label: 'Sem locar (+3 meses)', value: String(inactive.length), icon: Clock, bg: '#FEF3C7', color: '#B45309' },
          { label: 'Com pendências', value: String(pendingCount), icon: AlertTriangle, bg: '#FEE2E2', color: '#B91C1C' },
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

      <div className="flex items-center justify-between gap-3 shrink-0">
        <ZincTabs
          tabs={['Todos', 'Aniversariantes', 'Reativar (+3m)', 'Ranking VIP']}
          activeTab={tab}
          onChange={(t) => {
            setTab(t);
            setPage(1);
          }}
        />
        <div className="flex items-center gap-2">
          <div className="relative w-60">
            <Search className="w-3.5 h-3.5 text-[#7C88A8] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Buscar nome, CPF/CNPJ, tel..."
              className="w-full pl-8 pr-2.5 py-1.5 rounded-lg border border-[#CED8EC] bg-white text-[0.76rem]"
            />
          </div>
          <select
            value={tagFilter}
            onChange={(e) => {
              setTagFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-[#CED8EC] bg-white px-2.5 py-1.5 text-[0.74rem]"
          >
            <option value="">Todas etiquetas</option>
            {CUSTOMER_TAGS.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>
      </div>

      <ZincCard className="flex-1 min-h-0 flex flex-col overflow-hidden">
        <div className="flex-1 min-h-0 overflow-hidden">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#DCE3F2] bg-[#F5F8FE] text-[0.7rem] font-bold uppercase text-[#526082]">
                <th className="py-2.5 px-4">Cliente</th>
                <th className="py-2.5 px-2">Contato</th>
                <th className="py-2.5 px-2">Etiquetas</th>
                <th className="py-2.5 px-2 text-right">Total locado</th>
                <th className="py-2.5 px-2 text-center">Locações</th>
                <th className="py-2.5 px-4 text-right">Ação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5FC] text-[0.79rem]">
              {paged.map((cli, idx) => (
                <tr key={cli.id} className="hover:bg-[#F5F8FE] transition-colors">
                  <td className="py-2.5 px-4">
                    <div className="flex items-center gap-2">
                      {tab === 'Ranking VIP' && idx < 3 && (
                        <Trophy className="w-4 h-4 text-[#D97706] shrink-0" />
                      )}
                      <div className="min-w-0">
                        <p className="font-bold text-[#0E1A3B] flex items-center gap-1.5 truncate">
                          {cli.nome}
                          {cli.clienteDeRisco && (
                            <span
                              className="w-2 h-2 rounded-full bg-[#DC2626] shrink-0"
                              title="Atenção interna"
                            />
                          )}
                        </p>
                        <p className="text-[0.68rem] text-[#526082] zinc-tabular">
                          {cli.codigo} · {cli.tipo} {cli.documento ? `· ${cli.documento}` : '· Sem doc.'}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="py-2.5 px-2 text-[0.74rem] text-[#2E3D66]">
                    <p className="font-medium">{cli.telefone || '—'}</p>
                    <p className="text-[0.67rem] text-[#7C88A8] truncate">{cli.email || cli.origem}</p>
                  </td>
                  <td className="py-2.5 px-2">
                    <div className="flex flex-wrap gap-1">
                      {cli.etiquetas.map((t) => (
                        <ZincStatusTag
                          key={t}
                          label={t}
                          bg={CUSTOMER_TAG_COLORS[t].bg}
                          color={CUSTOMER_TAG_COLORS[t].color}
                        />
                      ))}
                      {cli.pendenciasAbertasCents > 0 && (
                        <ZincStatusTag
                          label={`Pend. ${formatBRL(cli.pendenciasAbertasCents)}`}
                          bg="#FEE2E2"
                          color="#B91C1C"
                        />
                      )}
                    </div>
                  </td>
                  <td className="py-2.5 px-2 text-right font-bold zinc-tabular text-[#0E1A3B]">
                    {formatBRL(cli.totalGastoCents)}
                  </td>
                  <td className="py-2.5 px-2 text-center zinc-tabular text-[#2E3D66]">
                    {cli.locacoesCount}
                  </td>
                  <td className="py-2.5 px-4 text-right">
                    <ZincButton
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setEditingCustomer(cli);
                        setModalOpen(true);
                      }}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      Ficha
                    </ZincButton>
                  </td>
                </tr>
              ))}
              {paged.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-[0.8rem] text-[#7C88A8]">
                    Nenhum cliente encontrado neste filtro.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="px-4 py-2.5 border-t border-[#DCE3F2] bg-[#F5F8FE] shrink-0">
          <ZincPagination
            page={safePage}
            totalPages={totalPages}
            totalItems={listForTab.length}
            onChange={setPage}
          />
        </div>
      </ZincCard>

      <QuickCustomerModal
        open={quickOpen}
        onClose={() => setQuickOpen(false)}
        onNotify={onNotify}
      />
      <CustomerModal
        open={modalOpen}
        editingCustomer={editingCustomer}
        onClose={() => setModalOpen(false)}
        onNotify={onNotify}
      />
    </div>
  );
};
