import React, { useEffect, useState } from 'react';
import { Check, Moon, Palette, SlidersHorizontal, Sun } from 'lucide-react';
import {
  DESIGN_COLOR_TOKENS,
  type SidebarTheme,
} from '../../design/tokens';
import { BaseVerificationPanel } from '../../shared/ui/BaseVerificationPanel';
import { useAccessStore } from '../../modules/acesso/accessStore';
import { BackupAndUpdatePanel } from '../../modules/backup/BackupAndUpdatePanel';
import { useAlertsStore, type AlertCategory } from '../../modules/painel/dashboardEngine';
import {
  ZincButton,
  ZincCard,
  ZincInput,
  ZincModal,
  ZincSelect,
  ZincStatusTag,
  ZincTabs,
} from '../ui/ZincPrimitives';

interface SettingsAndDesignViewProps {
  sidebarTheme: SidebarTheme;
  onChangeSidebarTheme: (theme: SidebarTheme) => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
  initialTab?: string;
}

const TABS = [
  'Aparência',
  'Guia de Design',
  'Componentes Base',
  'Impressão',
  'Alertas',
  'Atualizações',
  'Diagnóstico',
];

export const SettingsAndDesignView: React.FC<SettingsAndDesignViewProps> = ({
  sidebarTheme,
  onChangeSidebarTheme,
  onNotify,
  initialTab,
}) => {
  const [activeTab, setActiveTab] = useState(initialTab ?? 'Aparência');
  const [demoModalOpen, setDemoModalOpen] = useState(false);

  const printFormat = useAccessStore((s) => s.printFormat);
  const printHeader = useAccessStore((s) => s.printHeader);
  const printFooter = useAccessStore((s) => s.printFooter);
  const alertLeadHours = useAccessStore((s) => s.alertLeadHours);
  const setPrintSettings = useAccessStore((s) => s.setPrintSettings);
  const setAlertLeadHours = useAccessStore((s) => s.setAlertLeadHours);

  const enabledCategories = useAlertsStore((s) => s.enabledCategories);
  const toggleCategory = useAlertsStore((s) => s.toggleCategory);
  const resetAlertsPrefs = useAlertsStore((s) => s.resetAlertsPrefs);

  const [pFormat, setPFormat] = useState<'80mm' | 'a4'>(printFormat);
  const [pHeader, setPHeader] = useState(printHeader);
  const [pFooter, setPFooter] = useState(printFooter);

  useEffect(() => {
    if (initialTab) setActiveTab(initialTab);
  }, [initialTab]);

  return (
    <div className="w-full h-full flex flex-col gap-4 p-[1.25rem] min-h-0 overflow-hidden bg-[#F3F2FA]">
      <div className="flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-[#EFEAFE] border border-[#DDD4FB] flex items-center justify-center">
            <SlidersHorizontal className="w-5 h-5 text-[#5B2FD8]" />
          </div>
          <div>
            <h1 className="text-[1.25rem] font-bold text-[#1E1B3A]">
              Configurações &amp; Design System
            </h1>
            <p className="text-[0.8rem] text-[#6B6A86]">
              Alterne o tema do menu, alertas, atualizações via GitHub e diagnóstico do ZiNC.
            </p>
          </div>
        </div>
      </div>

      <div className="shrink-0">
        <ZincTabs tabs={TABS} activeTab={activeTab} onChange={setActiveTab} />
      </div>

      {activeTab === 'Aparência' && (
        <div className="flex-1 min-h-0 grid grid-cols-2 gap-4">
          <ZincCard className="p-5 flex flex-col gap-4">
            <h2 className="flex items-center gap-2 text-[0.98rem] font-bold text-[#1E1B3A]">
              <Palette className="w-4.5 h-4.5 text-[#5B2FD8]" />
              <span>Tema do Menu Lateral</span>
            </h2>
            <p className="text-[0.8rem] text-[#6B6A86] leading-relaxed">
              O tema padrão segue a identidade clara em branco e lavanda com destaque dourado. Você também pode alternar para o menu escuro.
            </p>

            <div className="grid grid-cols-2 gap-3 mt-1">
              <button
                type="button"
                onClick={() => {
                  onChangeSidebarTheme('dark');
                  onNotify('Tema escuro aplicado ao menu lateral.', 'success');
                }}
                className={`p-4 rounded-xl border-2 text-left transition-all cursor-pointer ${
                  sidebarTheme === 'dark'
                    ? 'border-[#5B2FD8] bg-[#FAF8FF]'
                    : 'border-[#ECEAF7] bg-white hover:border-[#C7B8F6]'
                }`}
              >
                <div className="flex items-center justify-between mb-3">
                  <Moon className="w-4.5 h-4.5 text-[#5B2FD8]" />
                  {sidebarTheme === 'dark' && (
                    <span className="w-5 h-5 rounded-full bg-[#5B2FD8] text-white flex items-center justify-center">
                      <Check className="w-3 h-3" />
                    </span>
                  )}
                </div>
                <div className="h-14 rounded-lg mb-2.5 flex flex-col justify-center gap-1.5 px-2.5 bg-gradient-to-b from-[#0B0820] to-[#150C36]">
                  <span className="h-2 w-12 rounded bg-[#E5B65B]" />
                  <span className="h-2.5 w-full rounded bg-[#5B2FD8]" />
                  <span className="h-2 w-4/5 rounded bg-white/25" />
                </div>
                <p className="text-[0.84rem] font-bold text-[#1E1B3A]">Menu Escuro</p>
                <p className="text-[0.72rem] text-[#6B6A86]">#0B0820 → #150C36</p>
              </button>

              <button
                type="button"
                onClick={() => {
                  onChangeSidebarTheme('light');
                  onNotify('Tema claro aplicado ao menu lateral.', 'success');
                }}
                className={`p-4 rounded-xl border-2 text-left transition-all cursor-pointer ${
                  sidebarTheme === 'light'
                    ? 'border-[#5B2FD8] bg-[#FAF8FF]'
                    : 'border-[#ECEAF7] bg-white hover:border-[#C7B8F6]'
                }`}
              >
                <div className="flex items-center justify-between mb-3">
                  <Sun className="w-4.5 h-4.5 text-[#C89B3C]" />
                  {sidebarTheme === 'light' && (
                    <span className="w-5 h-5 rounded-full bg-[#5B2FD8] text-white flex items-center justify-center">
                      <Check className="w-3 h-3" />
                    </span>
                  )}
                </div>
                <div className="h-14 rounded-lg mb-2.5 flex flex-col justify-center gap-1.5 px-2.5 bg-white border border-[#ECEAF7]">
                  <span className="h-2 w-12 rounded bg-[#C89B3C]" />
                  <span className="h-2.5 w-full rounded bg-[#F1E9F6]" />
                  <span className="h-2 w-4/5 rounded bg-[#D7D4E8]" />
                </div>
                <p className="text-[0.84rem] font-bold text-[#1E1B3A]">Menu Claro (Padrão)</p>
                <p className="text-[0.72rem] text-[#6B6A86]">Branco + lavanda #F1E9F6</p>
              </button>
            </div>
          </ZincCard>

          <ZincCard className="p-5 flex flex-col gap-3">
            <h2 className="text-[0.98rem] font-bold text-[#1E1B3A]">Tipografia da Marca</h2>
            <div className="flex-1 min-h-0 flex flex-col justify-between gap-2">
              <div className="rounded-xl bg-[#0B0820] px-4 py-3 flex items-center justify-between">
                <div>
                  <p className="text-[0.68rem] text-[#8E8AAE] uppercase tracking-wider">
                    Títulos &amp; Logotipo · Playfair Display
                  </p>
                  <p className="font-serif text-[1.5rem] font-bold text-[#F3D27A] leading-tight">
                    ZiNC Decor &amp; Festas
                  </p>
                </div>
              </div>
              <div className="rounded-xl bg-[#F8F7FC] border border-[#ECEAF7] px-4 py-2.5">
                <p className="text-[0.68rem] text-[#6B6A86] uppercase tracking-wider">
                  Assinatura · Great Vibes
                </p>
                <p className="font-script text-[1.6rem] text-[#5B2FD8] leading-tight">
                  Locação que faz a diferença!
                </p>
              </div>
              <div className="rounded-xl bg-[#F8F7FC] border border-[#ECEAF7] px-4 py-2.5">
                <p className="text-[0.68rem] text-[#6B6A86] uppercase tracking-wider">
                  Interface · Plus Jakarta Sans &amp; Números · JetBrains Mono
                </p>
                <div className="flex items-baseline justify-between mt-1">
                  <span className="text-[0.88rem] font-semibold text-[#1E1B3A]">
                    Texto legível, contraste alto e respiro
                  </span>
                  <span className="font-mono text-[0.86rem] font-semibold text-[#5B2FD8] zinc-tabular">
                    R$ 32.680,00
                  </span>
                </div>
              </div>
            </div>
          </ZincCard>
        </div>
      )}

      {activeTab === 'Guia de Design' && (
        <ZincCard className="flex-1 min-h-0 p-5 flex flex-col gap-3">
          <div className="flex items-center justify-between shrink-0">
            <h2 className="text-[0.98rem] font-bold text-[#1E1B3A]">
              Paleta de Cores &amp; Tokens Semânticos
            </h2>
            <span className="text-[0.74rem] text-[#6B6A86]">
              Escala automática proporcional (1366×768 até 4K) sem barras de rolagem
            </span>
          </div>
          <div className="flex-1 min-h-0 grid grid-cols-4 gap-3 content-start">
            {DESIGN_COLOR_TOKENS.map((t) => (
              <div
                key={t.token}
                className="rounded-xl border border-[#ECEAF7] p-3 flex items-center gap-3 bg-white"
              >
                <div
                  className="w-10 h-10 rounded-lg shrink-0 border border-black/5"
                  style={{ backgroundColor: t.hex }}
                />
                <div className="min-w-0 leading-tight">
                  <p className="text-[0.8rem] font-bold text-[#1E1B3A] truncate">{t.name}</p>
                  <p className="font-mono text-[0.68rem] text-[#5B2FD8]">{t.hex}</p>
                  <p className="text-[0.68rem] text-[#6B6A86] truncate mt-0.5">{t.usage}</p>
                </div>
              </div>
            ))}
          </div>
        </ZincCard>
      )}

      {activeTab === 'Componentes Base' && (
        <div className="flex-1 min-h-0 grid grid-cols-2 gap-4">
          <ZincCard className="p-5 flex flex-col gap-4">
            <h2 className="text-[0.96rem] font-bold text-[#1E1B3A]">Botões &amp; Etiquetas</h2>
            <div className="flex flex-wrap items-center gap-2.5">
              <ZincButton onClick={() => onNotify('Botão primário clicado!', 'success')}>
                Salvar locação
              </ZincButton>
              <ZincButton variant="gold" onClick={() => onNotify('Destaque dourado da marca!', 'info')}>
                Destaque ZiNC
              </ZincButton>
              <ZincButton variant="secondary" onClick={() => onNotify('Ação secundária.', 'info')}>
                Secundário
              </ZincButton>
              <ZincButton variant="outline" onClick={() => setDemoModalOpen(true)}>
                Abrir modal
              </ZincButton>
              <ZincButton variant="danger" onClick={() => onNotify('Ação de risco.', 'warning')}>
                Excluir
              </ZincButton>
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#F3F2FA]">
              <ZincStatusTag label="Locação" bg="#EFEAFE" color="#5B2FD8" />
              <ZincStatusTag label="Confirmado" bg="#E7F8EE" color="#15803D" />
              <ZincStatusTag label="Orçamento" bg="#E8F0FE" color="#1D4ED8" />
              <ZincStatusTag label="Atrasado" bg="#FEE2E2" color="#B91C1C" />
              <ZincStatusTag label="Higienização" bg="#FEF3C7" color="#B45309" />
            </div>
          </ZincCard>

          <ZincCard className="p-5 flex flex-col gap-3">
            <h2 className="text-[0.96rem] font-bold text-[#1E1B3A]">Formulários Base</h2>
            <div className="grid grid-cols-2 gap-3">
              <ZincInput label="Nome do cliente" placeholder="Ex.: Mariana Souza" />
              <ZincInput label="WhatsApp" placeholder="(11) 98421-3310" />
              <ZincSelect
                label="Tipo de evento"
                options={[
                  { value: 'casamento', label: 'Casamento' },
                  { value: '15anos', label: 'Aniversário 15 Anos' },
                  { value: 'corporativo', label: 'Corporativo' },
                ]}
              />
              <ZincInput label="Valor único da locação" placeholder="R$ 0,00" />
            </div>
          </ZincCard>
        </div>
      )}

      {activeTab === 'Atualizações' && (
        <BackupAndUpdatePanel mode="settings" onNotify={onNotify} />
      )}

      {activeTab === 'Diagnóstico' && (
        <BaseVerificationPanel onNotify={onNotify} />
      )}

      {activeTab === 'Impressão' && (
        <ZincCard className="flex-1 min-h-0 p-5 flex flex-col gap-4 max-w-2xl">
          <h2 className="text-[1rem] font-bold text-[#1E1B3A]">Preferências de Impressão</h2>
          <ZincSelect
            label="Formato padrão de cupom / recibo"
            value={pFormat}
            onChange={(e) => setPFormat(e.target.value as '80mm' | 'a4')}
            options={[
              { value: '80mm', label: 'Térmica 80mm (PDV)' },
              { value: 'a4', label: 'Folha A4 (Contratos / Orçamentos)' },
            ]}
          />
          <ZincInput
            label="Cabeçalho padrão"
            value={pHeader}
            onChange={(e) => setPHeader(e.target.value)}
          />
          <ZincInput
            label="Rodapé padrão"
            value={pFooter}
            onChange={(e) => setPFooter(e.target.value)}
          />
          <div className="flex justify-end">
            <ZincButton
              variant="primary"
              size="sm"
              onClick={() => {
                setPrintSettings(pFormat, pHeader, pFooter);
                onNotify('Configurações de impressão salvas!', 'success');
              }}
            >
              Salvar impressão
            </ZincButton>
          </div>
        </ZincCard>
      )}

      {activeTab === 'Alertas' && (
        <ZincCard className="flex-1 min-h-0 p-5 flex flex-col gap-4 overflow-y-auto">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-[1rem] font-bold text-[#1E1B3A]">
                Preferências do Sino de Alertas
              </h2>
              <p className="text-[0.78rem] text-[#6B6A86]">
                Escolha quais tipos de aviso aparecem no sininho do topo.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <ZincSelect
                label="Antecedência (horas)"
                value={String(alertLeadHours)}
                onChange={(e) => {
                  setAlertLeadHours(Number(e.target.value));
                  onNotify('Antecedência de alertas atualizada.', 'success');
                }}
                options={[
                  { value: '12', label: '12 horas' },
                  { value: '24', label: '24 horas' },
                  { value: '48', label: '48 horas' },
                ]}
              />
              <ZincButton
                variant="secondary"
                size="sm"
                onClick={() => {
                  resetAlertsPrefs();
                  onNotify('Alertas restaurados para o padrão.', 'info');
                }}
              >
                Restaurar padrão
              </ZincButton>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {(
              [
                { id: 'atraso_devolucao', label: 'Devolução atrasada' },
                { id: 'pagamento_vencido', label: 'Pagamento vencido' },
                { id: 'sem_assinatura', label: 'Contrato sem assinatura' },
                { id: 'sem_separacao', label: 'Evento amanhã sem separação' },
                { id: 'expirando', label: 'Orçamento / opção expirando' },
                { id: 'lista_espera', label: 'Lista de espera liberada' },
                { id: 'estoque_minimo', label: 'Estoque mínimo atingido' },
                { id: 'backup', label: 'Lembrete de backup atrasado' },
                { id: 'nova_versao', label: 'Nova versão disponível' },
                { id: 'erro_sistema', label: 'Erro do sistema registrado' },
              ] as Array<{ id: AlertCategory; label: string }>
            ).map((opt) => {
              const checked = enabledCategories.includes(opt.id);
              return (
                <label
                  key={opt.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[#ECEAF7] bg-[#FAF9FE] px-3.5 py-2.5 text-[0.8rem] font-semibold text-[#1E1B3A] cursor-pointer"
                >
                  <span>{opt.label}</span>
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => {
                      toggleCategory(opt.id);
                      onNotify('Preferência de alerta atualizada.', 'info');
                    }}
                  />
                </label>
              );
            })}
          </div>
        </ZincCard>
      )}

      <ZincModal
        open={demoModalOpen}
        title="Prévia de Modal ZiNC"
        subtitle="Exemplo compacto sem barras de rolagem e com foco acessível."
        onClose={() => setDemoModalOpen(false)}
      >
        <div className="grid grid-cols-2 gap-3">
          <ZincInput label="Item" placeholder="Cadeira Tiffany Branca" />
          <ZincInput label="Quantidade" placeholder="120" />
        </div>
        <div className="flex justify-end gap-2 mt-5">
          <ZincButton variant="outline" onClick={() => setDemoModalOpen(false)}>
            Cancelar
          </ZincButton>
          <ZincButton
            onClick={() => {
              setDemoModalOpen(false);
              onNotify('Exemplo salvo na prévia visual!', 'success');
            }}
          >
            Confirmar
          </ZincButton>
        </div>
      </ZincModal>
    </div>
  );
};
