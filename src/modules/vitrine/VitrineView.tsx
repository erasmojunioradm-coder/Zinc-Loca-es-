import React, { useMemo, useState } from 'react';
import {
  Laptop,
  Lock,
  Smartphone,
  Store,
} from 'lucide-react';
import { ZincButton, ZincCard, ZincTabs } from '../../shared/ui';
import { todayLocal } from '../../shared/utils/dates';
import { useAccessStore } from '../acesso/accessStore';
import { useCatalogStore } from '../catalogo/catalogStore';
import { useStockStore } from '../estoque/stockStore';
import { useKitsGalleryStore } from '../kits_galeria/kitsGalleryStore';
import { useRentalsStore } from '../locacao/rentalsStore';
import {
  VitrineEditorTab,
  VitrineInstagramTab,
  VitrinePublishTab,
} from './VitrineEditorAndPublishTabs';
import { VitrinePreviewFrame } from './VitrinePreviewFrame';
import { buildVitrineSnapshot } from './vitrineEngine';
import { resolveVitrineConfigWithCompany, useVitrineStore } from './vitrineStore';

const VITRINE_TABS = [
  'Pré-visualização',
  'Editor da Vitrine',
  'Instagram & QR Code',
  'Publicar de Graça',
];

export const VitrineView: React.FC<{
  actorName: string;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ actorName, onNotify }) => {
  const [activeTab, setActiveTab] = useState('Pré-visualização');
  const [previewDevice, setPreviewDevice] = useState<'mobile' | 'desktop'>('mobile');
  const todayIso = todayLocal();

  const { users, roles, currentUserId, company, rentalRules, logAudit } = useAccessStore();
  const currentUser = users.find((u) => u.id === currentUserId) ?? users[0];
  const currentRole = roles.find((r) => r.id === currentUser?.papelId);
  const canAccessVitrine = Boolean(
    currentRole?.modules.vitrine?.includes('ver') ||
      currentRole?.id === 'admin' ||
      currentRole?.id === 'gerente'
  );

  const { items: products, categories } = useCatalogStore();
  const { kits, albums, photos } = useKitsGalleryStore();
  const rentals = useRentalsStore((s) => s.rentals);
  const { maintenanceOrders, thirdPartyItems } = useStockStore();
  const { config, productOverrides, kitOverrides, hiddenCategoryIds } = useVitrineStore();

  const nowTimeLabel = useMemo(() => {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }, []);

  const effectiveConfig = useMemo(
    () => resolveVitrineConfigWithCompany(config, company),
    [config, company]
  );

  const snapshot = useMemo(
    () =>
      buildVitrineSnapshot({
        config: effectiveConfig,
        categories,
        products,
        kits,
        albums,
        photos,
        rentals,
        maintenanceOrders,
        thirdPartyItems,
        rentalRules,
        productOverrides,
        kitOverrides,
        hiddenCategoryIds,
        todayIso,
        nowTimeLabel,
      }),
    [
      effectiveConfig,
      categories,
      products,
      kits,
      albums,
      photos,
      rentals,
      maintenanceOrders,
      thirdPartyItems,
      rentalRules,
      productOverrides,
      kitOverrides,
      hiddenCategoryIds,
      todayIso,
      nowTimeLabel,
    ]
  );

  if (!canAccessVitrine) {
    return (
      <div className="w-full h-full flex items-center justify-center p-6 bg-[#F1F5FC]">
        <ZincCard className="max-w-md p-6 text-center flex flex-col items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-[#E8EEFC] text-[#163BB8] flex items-center justify-center">
            <Lock className="w-6 h-6" />
          </div>
          <h2 className="text-[1.05rem] font-bold text-[#0E1A3B]">
            Vitrine Site restrita ao perfil atual
          </h2>
          <p className="text-[0.82rem] text-[#526082]">
            Peça ao administrador para liberar a gestão da Vitrine Online neste perfil.
          </p>
        </ZincCard>
      </div>
    );
  }

  return (
    <div className="w-full h-full flex flex-col gap-3 p-4 overflow-hidden bg-[#F1F5FC]">
      {/* Cabeçalho com resumo e seletor de celular vs computador */}
      <div className="flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#E8EEFC] text-[#163BB8] flex items-center justify-center shrink-0">
            <Store className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-[1.2rem] font-extrabold text-[#0E1A3B] leading-tight">
              Vitrine Site · Catálogo Online
            </h1>
            <p className="text-[0.76rem] text-[#526082]">
              {snapshot.products.length} produtos · {snapshot.kits.length} kits · {snapshot.gallery.length} álbuns autorizados · Site estático para Instagram e WhatsApp
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <ZincTabs tabs={VITRINE_TABS} activeTab={activeTab} onChange={setActiveTab} />
          {activeTab === 'Pré-visualização' && (
            <div className="flex items-center gap-1 p-1 bg-white border border-[#CED8EC] rounded-xl">
              <ZincButton
                size="sm"
                variant={previewDevice === 'mobile' ? 'primary' : 'ghost'}
                onClick={() => setPreviewDevice('mobile')}
              >
                <Smartphone className="w-3.5 h-3.5" /> Celular
              </ZincButton>
              <ZincButton
                size="sm"
                variant={previewDevice === 'desktop' ? 'primary' : 'ghost'}
                onClick={() => setPreviewDevice('desktop')}
              >
                <Laptop className="w-3.5 h-3.5" /> Computador
              </ZincButton>
            </div>
          )}
        </div>
      </div>

      {/* Área principal */}
      <div className="flex-1 min-h-0 overflow-hidden">
        {activeTab === 'Pré-visualização' && (
          <VitrinePreviewFrame
            snapshot={snapshot}
            device={previewDevice}
            onNotify={onNotify}
          />
        )}

        {activeTab === 'Editor da Vitrine' && (
          <VitrineEditorTab
            categories={categories}
            products={products}
            kits={kits}
            actorName={actorName}
            logAudit={logAudit}
            onNotify={onNotify}
          />
        )}

        {activeTab === 'Instagram & QR Code' && (
          <VitrineInstagramTab snapshot={snapshot} onNotify={onNotify} />
        )}

        {activeTab === 'Publicar de Graça' && (
          <VitrinePublishTab
            snapshot={snapshot}
            actorName={actorName}
            logAudit={logAudit}
            onNotify={onNotify}
          />
        )}
      </div>
    </div>
  );
};
