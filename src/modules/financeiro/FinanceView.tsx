import React, { useMemo, useState } from 'react';
import { Archive, CircleDollarSign, Lock } from 'lucide-react';
import { ZincButton, ZincCard, ZincTabs } from '../../shared/ui';
import { todayLocal } from '../../shared/utils/dates';
import { useAccessStore } from '../acesso/accessStore';
import { useAdvancedRentalsStore } from '../locacao/advanced/advancedStore';
import { useRentalsStore } from '../locacao/rentalsStore';
import { usePdvStore } from '../pdv/pdvStore';
import {
  FinanceCashFlowTab,
  FinanceDreCommissionsTab,
  FinanceRegistersTab,
  FinanceSummaryTab,
} from './FinanceOverviewAndCashTabs';
import {
  FinanceDepositsTab,
  FinancePayablesTab,
  FinanceReceivablesTab,
  FinanceSuppliersTab,
} from './FinanceReceivablesPayablesTabs';
import { FinanceGoalsAndAgingTab } from './FinanceGoalsAndAgingTab';
import { FinanceAccountantTab } from './FinanceAccountantTab';
import {
  buildAllPayables,
  buildAllReceivables,
  useFinanceStore,
} from './financeStore';

const FINANCE_TABS = [
  'Resumo',
  'Contas a receber',
  'Contas a pagar',
  'Fluxo de caixa',
  'Metas & Cobrança',
  'Caixas',
  'Caução',
  'Fornecedores',
  'Comissões & DRE',
  'Pacote do Contador',
];

export const FinanceView: React.FC<{
  actorName: string;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ actorName, onNotify }) => {
  const [activeTab, setActiveTab] = useState('Resumo');
  const todayIso = todayLocal();

  const { users, roles, currentUserId, rentalRules } = useAccessStore();
  const currentUser = users.find((u) => u.id === currentUserId) ?? users[0];
  const currentRole = roles.find((r) => r.id === currentUser?.papelId);
  const canAccessFinance = Boolean(
    currentRole?.sensitive.verFinanceiro ||
      (currentRole?.modules.financeiro && currentRole.modules.financeiro.includes('ver'))
  );

  const rentals = useRentalsStore((s) => s.rentals);
  const addendums = useAdvancedRentalsStore((s) => s.addendums);
  const sales = usePdvStore((s) => s.sales);
  const { manualReceivables, linkedOverrides, payables } = useFinanceStore();

  const computedReceivables = useMemo(
    () =>
      buildAllReceivables({
        rentals,
        addendums,
        sales,
        manualReceivables,
        linkedOverrides,
        rentalRules,
        todayIso,
      }),
    [rentals, addendums, sales, manualReceivables, linkedOverrides, rentalRules, todayIso]
  );

  const computedPayables = useMemo(
    () => buildAllPayables(payables, todayIso),
    [payables, todayIso]
  );

  if (!canAccessFinance) {
    return (
      <div className="w-full h-full flex items-center justify-center p-6 bg-[#F1F5FC]">
        <ZincCard className="max-w-md p-6 text-center flex flex-col items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-[#FEE2E2] text-[#B91C1C] flex items-center justify-center">
            <Lock className="w-6 h-6" />
          </div>
          <h2 className="text-[1.05rem] font-bold text-[#0E1A3B]">Acesso financeiro restrito</h2>
          <p className="text-[0.8rem] text-[#526082]">
            Seu perfil atual ({currentRole?.name ?? 'Equipe'}) não possui permissão para visualizar os dados financeiros. Solicite ao Administrador em Equipe Usuários.
          </p>
        </ZincCard>
      </div>
    );
  }

  return (
    <div className="w-full h-full flex flex-col gap-3 p-[1.15rem] min-h-0 overflow-hidden bg-[#F1F5FC]">
      <div className="flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-[#E7F8EE] border border-[#BBF7D0] flex items-center justify-center shrink-0">
            <CircleDollarSign className="w-5 h-5 text-[#15803D]" />
          </div>
          <div className="min-w-0">
            <h1 className="text-[1.2rem] font-bold text-[#0E1A3B] truncate">Financeiro</h1>
            <p className="text-[0.76rem] text-[#526082] truncate">
              Resumo, contas a receber/pagar, cauções, fornecedores, fluxo de caixa, caixas, comissões, DRE e pacote contábil.
            </p>
          </div>
        </div>
        <ZincButton
          size="sm"
          variant={activeTab === 'Pacote do Contador' ? 'primary' : 'gold'}
          onClick={() => setActiveTab('Pacote do Contador')}
        >
          <Archive className="w-3.5 h-3.5" />
          Pacote do contador
        </ZincButton>
      </div>

      <div className="shrink-0">
        <ZincTabs tabs={FINANCE_TABS} activeTab={activeTab} onChange={setActiveTab} />
      </div>

      {activeTab === 'Resumo' && (
        <FinanceSummaryTab
          receivables={computedReceivables}
          payables={computedPayables}
          todayIso={todayIso}
          onJumpTab={setActiveTab}
        />
      )}

      {activeTab === 'Contas a receber' && (
        <FinanceReceivablesTab
          receivables={computedReceivables}
          actorName={actorName}
          onNotify={onNotify}
        />
      )}

      {activeTab === 'Contas a pagar' && (
        <FinancePayablesTab
          payables={computedPayables}
          actorName={actorName}
          onNotify={onNotify}
        />
      )}

      {activeTab === 'Fluxo de caixa' && (
        <FinanceCashFlowTab
          receivables={computedReceivables}
          payables={computedPayables}
          todayIso={todayIso}
        />
      )}

      {activeTab === 'Metas & Cobrança' && (
        <FinanceGoalsAndAgingTab
          receivables={computedReceivables}
          payables={computedPayables}
          todayIso={todayIso}
          actorName={actorName}
          onNotify={onNotify}
        />
      )}

      {activeTab === 'Caixas' && (
        <FinanceRegistersTab
          receivables={computedReceivables}
          payables={computedPayables}
          actorName={actorName}
          onNotify={onNotify}
        />
      )}

      {activeTab === 'Caução' && (
        <FinanceDepositsTab actorName={actorName} onNotify={onNotify} />
      )}

      {activeTab === 'Fornecedores' && (
        <FinanceSuppliersTab
          payables={computedPayables}
          actorName={actorName}
          onNotify={onNotify}
        />
      )}

      {activeTab === 'Comissões & DRE' && (
        <FinanceDreCommissionsTab
          receivables={computedReceivables}
          payables={computedPayables}
          todayIso={todayIso}
          actorName={actorName}
          onNotify={onNotify}
        />
      )}

      {activeTab === 'Pacote do Contador' && (
        <FinanceAccountantTab
          receivables={computedReceivables}
          payables={computedPayables}
          todayIso={todayIso}
          actorName={actorName}
          onNotify={onNotify}
        />
      )}
    </div>
  );
};
