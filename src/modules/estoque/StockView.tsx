import React, { useState } from 'react';
import { Package } from 'lucide-react';
import { ZincTabs } from '../../shared/ui';
import {
  StockHeatmapTab,
  StockMovementsTab,
  StockOnStreetTab,
  StockOverviewTab,
} from './StockTabsPrimary';
import {
  StockInventoryTab,
  StockLabelsLocationsTab,
  StockMaintenanceTab,
  StockReplenishmentTab,
} from './StockTabsOperations';

const STOCK_TABS = [
  'Visão geral',
  'Disponibilidade',
  'Na rua',
  'Movimentações',
  'Inventário',
  'Manutenção e higienização',
  'Reposição',
  'Etiquetas e locais',
];

export const StockView: React.FC<{
  actorName: string;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ actorName, onNotify }) => {
  const [activeTab, setActiveTab] = useState('Visão geral');

  return (
    <div className="w-full h-full flex flex-col gap-3 p-[1.15rem] min-h-0 overflow-hidden bg-[#F3F2FA]">
      <div className="flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-[#E7F8EE] border border-[#BBF7D0] flex items-center justify-center shrink-0">
            <Package className="w-5 h-5 text-[#15803D]" />
          </div>
          <div className="min-w-0">
            <h1 className="text-[1.2rem] font-bold text-[#1E1B3A] truncate">Estoque</h1>
            <p className="text-[0.76rem] text-[#6B6A86] truncate">
              Disponibilidade por data, peças na rua, inventário, higienização, reposição e etiquetas.
            </p>
          </div>
        </div>
      </div>

      <div className="shrink-0 zinc-no-print">
        <ZincTabs tabs={STOCK_TABS} activeTab={activeTab} onChange={setActiveTab} />
      </div>

      {activeTab === 'Visão geral' && <StockOverviewTab />}
      {activeTab === 'Disponibilidade' && <StockHeatmapTab />}
      {activeTab === 'Na rua' && <StockOnStreetTab onNotify={onNotify} />}
      {activeTab === 'Movimentações' && <StockMovementsTab />}
      {activeTab === 'Inventário' && <StockInventoryTab actorName={actorName} onNotify={onNotify} />}
      {activeTab === 'Manutenção e higienização' && (
        <StockMaintenanceTab actorName={actorName} onNotify={onNotify} />
      )}
      {activeTab === 'Reposição' && (
        <StockReplenishmentTab actorName={actorName} onNotify={onNotify} />
      )}
      {activeTab === 'Etiquetas e locais' && <StockLabelsLocationsTab onNotify={onNotify} />}
    </div>
  );
};
