import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCopy,
  Download,
  ExternalLink,
  MessageCircle,
  Monitor,
  Plus,
  Printer,
  RotateCcw,
  Smartphone,
  Trash2,
} from 'lucide-react';
import {
  ZincButton,
  ZincCard,
  ZincInput,
  ZincSelect,
  ZincStatusTag,
  ZincTabs,
} from '../../shared/ui';
import { formatDateBR } from '../../shared/utils/dates';
import { formatBRL } from '../../shared/utils/money';
import { printHtmlDocument } from '../../shared/utils/printDocument';
import { useAccessStore } from '../acesso/accessStore';
import { useRentalsStore } from '../locacao/rentalsStore';
import { normalizeBrPhoneForWa } from '../whatsapp/whatsappProvider';
import {
  CHECKLIST_PHASE_META,
  buildChecklistWhatsAppMessage,
  buildClientEventPortalHtml,
  computeChecklistProgress,
} from './checklistEngine';
import { useChecklistsStore } from './checklistStore';
import type { ChecklistPhaseId, PortalBuildOptions } from './types';

const VIEW_TABS = ['Checklists por locação', 'Portal do cliente', 'Modelos padrão'];
const PHASES: ChecklistPhaseId[] = ['entrega', 'devolucao', 'higienizacao', 'cliente'];

export const ChecklistsView: React.FC<{
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ onNotify }) => {
  const rentals = useRentalsStore((s) => s.rentals);
  const company = useAccessStore((s) => s.company);
  const rentalRules = useAccessStore((s) => s.rentalRules);

  const templates = useChecklistsStore((s) => s.templates);
  const progressByRentalId = useChecklistsStore((s) => s.progressByRentalId);
  const toggleItem = useChecklistsStore((s) => s.toggleItem);
  const addCustomItem = useChecklistsStore((s) => s.addCustomItem);
  const removeCustomItem = useChecklistsStore((s) => s.removeCustomItem);
  const setRentalNotes = useChecklistsStore((s) => s.setRentalNotes);
  const resetRentalChecklist = useChecklistsStore((s) => s.resetRentalChecklist);
  const addTemplateItem = useChecklistsStore((s) => s.addTemplateItem);
  const removeTemplateItem = useChecklistsStore((s) => s.removeTemplateItem);
  const resetDefaultTemplates = useChecklistsStore((s) => s.resetDefaultTemplates);

  const [tab, setTab] = useState('Checklists por locação');
  const [selectedRentalId, setSelectedRentalId] = useState<string>(rentals[0]?.id ?? '');
  const [activePhase, setActivePhase] = useState<ChecklistPhaseId>('entrega');
  const [newCustomText, setNewCustomText] = useState('');
  const [newCustomRequired, setNewCustomRequired] = useState(false);

  // Modelos padrão
  const [newTplPhase, setNewTplPhase] = useState<ChecklistPhaseId>('entrega');
  const [newTplText, setNewTplText] = useState('');
  const [newTplRequired, setNewTplRequired] = useState(true);

  // Portal do cliente
  const [previewDevice, setPreviewDevice] = useState<'mobile' | 'desktop'>('desktop');
  const [portalOptions, setPortalOptions] = useState<PortalBuildOptions>({
    incluirValores: true,
    incluirReposicao: false,
    incluirPix: true,
    incluirRegras: true,
    incluirChecklistCliente: true,
    mensagemExtra: '',
  });

  const activeRentals = useMemo(
    () => rentals.filter((r) => r.status !== 'cancelada'),
    [rentals]
  );

  const selectedRental = useMemo(
    () =>
      activeRentals.find((r) => r.id === selectedRentalId) ??
      activeRentals[0] ??
      null,
    [activeRentals, selectedRentalId]
  );

  const currentProgress = selectedRental
    ? progressByRentalId[selectedRental.id] ?? {
        rentalId: selectedRental.id,
        checkedIds: [],
        customItems: [],
        observacoes: '',
        atualizadoEm: '',
      }
    : null;

  const overallStats = useMemo(() => {
    if (!selectedRental || !currentProgress) {
      return { done: 0, total: 0, percent: 0, mandatoryPending: 0 };
    }
    return computeChecklistProgress({
      templateItems: templates,
      customItems: currentProgress.customItems,
      checkedIds: currentProgress.checkedIds,
    });
  }, [selectedRental, currentProgress, templates]);

  const phaseItems = useMemo(() => {
    if (!currentProgress) return [];
    const base = templates.filter((t) => t.fase === activePhase).map((t) => ({ ...t, isCustom: false }));
    const custom = currentProgress.customItems
      .filter((c) => c.fase === activePhase)
      .map((c) => ({ ...c, isCustom: true }));
    return [...base, ...custom];
  }, [templates, currentProgress, activePhase]);

  const clientCareItems = useMemo(() => {
    const base = templates.filter((t) => t.fase === 'cliente');
    const custom = currentProgress?.customItems.filter((c) => c.fase === 'cliente') ?? [];
    return [...base, ...custom];
  }, [templates, currentProgress]);

  const portalHtml = useMemo(() => {
    if (!selectedRental) return '';
    return buildClientEventPortalHtml({
      rental: selectedRental,
      company,
      rules: rentalRules,
      clientItems: clientCareItems,
      options: portalOptions,
    });
  }, [selectedRental, company, rentalRules, clientCareItems, portalOptions]);

  const handleAddCustom = () => {
    if (!selectedRental || !newCustomText.trim()) return;
    addCustomItem(selectedRental.id, activePhase, newCustomText, newCustomRequired);
    setNewCustomText('');
    onNotify('Item adicionado ao checklist desta locação.', 'success');
  };

  const handleAddTemplate = () => {
    if (!newTplText.trim()) return;
    addTemplateItem(newTplPhase, newTplText, newTplRequired);
    setNewTplText('');
    onNotify('Novo item salvo no modelo padrão!', 'success');
  };

  const handleDownloadPortal = () => {
    if (!selectedRental || !portalHtml) return;
    const blob = new Blob([portalHtml], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `portal_evento_${selectedRental.numero}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onNotify(`Portal HTML do evento ${selectedRental.numero} baixado!`, 'success');
  };

  const handleCopyWhatsApp = async () => {
    if (!selectedRental) return;
    const text = buildChecklistWhatsAppMessage({
      rental: selectedRental,
      company,
      clientItems: portalOptions.incluirChecklistCliente ? clientCareItems : [],
      includeValues: portalOptions.incluirValores,
      includePix: portalOptions.incluirPix,
    });
    try {
      await navigator.clipboard.writeText(text);
      onNotify('Resumo do evento copiado para enviar no WhatsApp!', 'success');
    } catch {
      onNotify('Não foi possível copiar automaticamente.', 'warning');
    }
  };

  const handleOpenWhatsApp = () => {
    if (!selectedRental) return;
    const text = buildChecklistWhatsAppMessage({
      rental: selectedRental,
      company,
      clientItems: portalOptions.incluirChecklistCliente ? clientCareItems : [],
      includeValues: portalOptions.incluirValores,
      includePix: portalOptions.incluirPix,
    });
    const digits = (selectedRental.clienteTelefone || '').replace(/\D/g, '');
    const waPhone = digits.length >= 10 ? normalizeBrPhoneForWa(digits) : '';
    const link = document.createElement('a');
    link.href = `https://wa.me/${waPhone}?text=${encodeURIComponent(text)}`;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.click();
    onNotify('Abrindo WhatsApp com o resumo do evento.', 'info');
  };

  return (
    <div className="w-full h-full flex flex-col gap-3.5 p-[1.25rem] min-h-0 overflow-hidden bg-[#F1F5FC]">
      {/* Cabeçalho */}
      <div className="flex items-start justify-between gap-4 shrink-0 flex-wrap">
        <div>
          <h1 className="text-[1.45rem] font-extrabold tracking-tight text-[#0E1A3B] leading-tight">
            Checklists & Portal do Cliente
          </h1>
          <p className="text-[0.8rem] text-[#526082] mt-0.5">
            Conferência completa de entrega, devolução e higienização + resumo pronto em HTML/PDF e WhatsApp.
          </p>
        </div>

        {selectedRental && (
          <div className="flex items-center gap-2 flex-wrap">
            <ZincButton variant="secondary" size="sm" onClick={handleCopyWhatsApp}>
              <ClipboardCopy className="w-3.5 h-3.5" />
              Copiar resumo
            </ZincButton>
            <ZincButton variant="secondary" size="sm" onClick={handleOpenWhatsApp}>
              <MessageCircle className="w-3.5 h-3.5 text-[#16A34A]" />
              Enviar WhatsApp
            </ZincButton>
            <ZincButton size="sm" onClick={handleDownloadPortal}>
              <Download className="w-3.5 h-3.5" />
              Baixar Portal HTML
            </ZincButton>
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-3 shrink-0 flex-wrap">
        <ZincTabs tabs={VIEW_TABS} activeTab={tab} onChange={setTab} />
        {activeRentals.length > 0 && tab !== 'Modelos padrão' && (
          <div className="w-full sm:w-80">
            <ZincSelect
              value={selectedRental?.id ?? ''}
              onChange={(e) => setSelectedRentalId(e.target.value)}
              options={activeRentals.map((r) => ({
                value: r.id,
                label: `${r.numero} · ${r.clienteNome} (${formatDateBR(r.dataEvento)})`,
              }))}
            />
          </div>
        )}
      </div>

      {/* ESTADO VAZIO */}
      {tab !== 'Modelos padrão' && !selectedRental && (
        <ZincCard className="flex-1 flex items-center justify-center p-10 text-center">
          <div>
            <CheckCircle2 className="w-10 h-10 text-[#C4C0DF] mx-auto mb-2" />
            <p className="text-[0.95rem] font-bold text-[#0E1A3B]">Nenhuma locação ativa encontrada</p>
            <p className="text-[0.78rem] text-[#526082] mt-1">
              Crie uma locação para usar os checklists por evento e gerar o portal do cliente.
            </p>
          </div>
        </ZincCard>
      )}

      {/* ABA 1: CHECKLISTS POR LOCAÇÃO */}
      {tab === 'Checklists por locação' && selectedRental && currentProgress && (
        <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
          {/* Progresso por etapa */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 shrink-0">
            <ZincCard className="p-3.5">
              <p className="text-[0.7rem] font-semibold text-[#526082]">Progresso geral</p>
              <p className="text-[1.25rem] font-extrabold text-[#163BB8] zinc-tabular mt-0.5">
                {overallStats.percent}%
              </p>
              <p className="text-[0.68rem] text-[#7C88A8]">
                {overallStats.done} de {overallStats.total} itens concluídos
              </p>
            </ZincCard>

            {PHASES.map((phase) => {
              const meta = CHECKLIST_PHASE_META[phase];
              const stats = computeChecklistProgress({
                templateItems: templates,
                customItems: currentProgress.customItems,
                checkedIds: currentProgress.checkedIds,
                phase,
              });
              const isSelected = activePhase === phase;
              return (
                <button
                  key={phase}
                  type="button"
                  onClick={() => setActivePhase(phase)}
                  className={`text-left rounded-2xl border p-3.5 transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-white border-[#163BB8] shadow-sm ring-2 ring-[#163BB8]/15'
                      : 'bg-white border-[#DCE3F2] hover:border-[#C8C4E3]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[0.74rem] font-bold text-[#0E1A3B]">
                      {meta.shortLabel}
                    </span>
                    <ZincStatusTag
                      label={`${stats.percent}%`}
                      bg={meta.bg}
                      color={meta.color}
                    />
                  </div>
                  <div className="w-full h-1.5 bg-[#DCE3F2] rounded-full overflow-hidden mt-2.5">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{ width: `${stats.percent}%`, backgroundColor: meta.color }}
                    />
                  </div>
                  <p className="text-[0.68rem] text-[#7C88A8] mt-1.5">
                    {stats.done}/{stats.total} feitos
                    {stats.mandatoryPending > 0 ? ` · ${stats.mandatoryPending} obrig.` : ''}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Lista de itens da fase + anotações */}
          <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[1fr_20rem] gap-3.5 overflow-hidden">
            <ZincCard className="p-4 flex flex-col min-h-0 overflow-hidden">
              <div className="flex items-start justify-between gap-3 mb-3 shrink-0">
                <div>
                  <h2 className="text-[0.95rem] font-bold text-[#0E1A3B]">
                    {CHECKLIST_PHASE_META[activePhase].label}
                  </h2>
                  <p className="text-[0.74rem] text-[#526082]">
                    {CHECKLIST_PHASE_META[activePhase].description}
                  </p>
                </div>
                <ZincButton
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    resetRentalChecklist(selectedRental.id);
                    onNotify('Checklist desta locação reiniciado.', 'info');
                  }}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Zerar marcações
                </ZincButton>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-[#F1EFFA] pr-1">
                {phaseItems.map((item) => {
                  const checked = currentProgress.checkedIds.includes(item.id);
                  return (
                    <div
                      key={item.id}
                      className="py-2.5 px-2 flex items-start justify-between gap-3 hover:bg-[#F5F8FE] rounded-lg"
                    >
                      <label className="flex items-start gap-2.5 flex-1 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleItem(selectedRental.id, item.id)}
                          className="mt-0.5 rounded border-[#C8C4E3] text-[#163BB8] focus:ring-[#163BB8]"
                        />
                        <div className="min-w-0">
                          <span
                            className={`text-[0.82rem] leading-snug ${
                              checked
                                ? 'line-through text-[#7C88A8]'
                                : 'text-[#0E1A3B] font-medium'
                            }`}
                          >
                            {item.texto}
                          </span>
                          <div className="flex items-center gap-1.5 mt-1">
                            {item.obrigatorio && (
                              <ZincStatusTag label="Obrigatório" bg="#FEE2E2" color="#B91C1C" />
                            )}
                            {item.isCustom && (
                              <ZincStatusTag label="Exclusivo do evento" bg="#E8EEFC" color="#163BB8" />
                            )}
                          </div>
                        </div>
                      </label>
                      {item.isCustom && (
                        <button
                          type="button"
                          onClick={() => removeCustomItem(selectedRental.id, item.id)}
                          aria-label="Remover item"
                          className="p-1 text-[#7C88A8] hover:text-[#DC2626] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Adicionar item exclusivo deste evento */}
              <div className="pt-3 mt-2 border-t border-[#DCE3F2] flex flex-wrap items-center gap-2 shrink-0">
                <input
                  type="text"
                  value={newCustomText}
                  onChange={(e) => setNewCustomText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleAddCustom();
                  }}
                  placeholder="Adicionar tarefa específica deste evento..."
                  className="flex-1 min-w-[12rem] rounded-xl border border-[#CED8EC] bg-[#F5F8FE] px-3 py-2 text-[0.8rem] focus:bg-white focus:border-[#163BB8] focus:outline-none"
                />
                <label className="flex items-center gap-1.5 text-[0.74rem] text-[#2E3D66] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newCustomRequired}
                    onChange={(e) => setNewCustomRequired(e.target.checked)}
                    className="rounded border-[#C8C4E3] text-[#163BB8]"
                  />
                  Obrig.
                </label>
                <ZincButton size="sm" onClick={handleAddCustom}>
                  <Plus className="w-3.5 h-3.5" />
                  Adicionar
                </ZincButton>
              </div>
            </ZincCard>

            {/* Resumo lateral do evento */}
            <ZincCard className="p-4 flex flex-col gap-3 min-h-0 overflow-y-auto">
              <div>
                <p className="text-[0.7rem] font-bold uppercase tracking-wider text-[#526082]">
                  Contrato selecionado
                </p>
                <h3 className="text-[0.95rem] font-extrabold text-[#0E1A3B] mt-0.5">
                  {selectedRental.numero}
                </h3>
                <p className="text-[0.78rem] text-[#2E3D66]">{selectedRental.clienteNome}</p>
                <p className="text-[0.72rem] text-[#7C88A8]">
                  {selectedRental.eventoTipo} · {selectedRental.convidados} convidados
                </p>
              </div>

              <div className="p-3 rounded-xl bg-[#F5F8FE] border border-[#DCE3F2] text-[0.76rem] flex flex-col gap-1">
                <div className="flex justify-between">
                  <span className="text-[#526082]">Retirada:</span>
                  <strong className="text-[#0E1A3B]">{formatDateBR(selectedRental.dataRetirada)}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#526082]">Evento:</span>
                  <strong className="text-[#0E1A3B]">{formatDateBR(selectedRental.dataEvento)}</strong>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#526082]">Devolução:</span>
                  <strong className="text-[#0E1A3B]">
                    {formatDateBR(selectedRental.dataDevolucaoPrevista)}
                  </strong>
                </div>
                <div className="flex justify-between pt-1 border-t border-[#DCE3F2]">
                  <span className="text-[#526082]">Saldo:</span>
                  <strong className={selectedRental.saldoCents > 0 ? 'text-[#B45309]' : 'text-[#15803D]'}>
                    {formatBRL(selectedRental.saldoCents)}
                  </strong>
                </div>
              </div>

              <div className="flex flex-col gap-1.5 flex-1">
                <label className="text-[0.74rem] font-semibold text-[#2E3D66]">
                  Observações de conferência
                </label>
                <textarea
                  value={currentProgress.observacoes}
                  onChange={(e) => setRentalNotes(selectedRental.id, e.target.value)}
                  placeholder="Ex.: portaria pede lista de placa, entregar perto da varanda coberta..."
                  className="w-full flex-1 min-h-[7rem] rounded-xl border border-[#CED8EC] bg-white p-2.5 text-[0.78rem] text-[#0E1A3B] resize-none focus:border-[#163BB8] focus:outline-none"
                />
              </div>

              <ZincButton variant="secondary" size="sm" onClick={() => setTab('Portal do cliente')}>
                <ExternalLink className="w-3.5 h-3.5" />
                Visualizar Portal do Cliente
              </ZincButton>
            </ZincCard>
          </div>
        </div>
      )}

      {/* ABA 2: PORTAL DO CLIENTE */}
      {tab === 'Portal do cliente' && selectedRental && (
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[19rem_1fr] gap-3.5 overflow-hidden">
          <ZincCard className="p-4 flex flex-col gap-3 min-h-0 overflow-y-auto">
            <div>
              <h2 className="text-[0.9rem] font-bold text-[#0E1A3B]">Personalizar página</h2>
              <p className="text-[0.72rem] text-[#526082]">
                Arquivo HTML único, leve e pronto para o cliente abrir no celular ou imprimir.
              </p>
            </div>

            {(
              [
                ['incluirValores', 'Mostrar valores e saldo'],
                ['incluirReposicao', 'Mostrar valor de reposição'],
                ['incluirPix', 'Exibir chave Pix se houver saldo'],
                ['incluirChecklistCliente', 'Incluir cuidados ao cliente'],
                ['incluirRegras', 'Incluir resumo das regras'],
              ] as const
            ).map(([key, label]) => (
              <label
                key={key}
                className="flex items-center gap-2 text-[0.78rem] text-[#0E1A3B] cursor-pointer select-none"
              >
                <input
                  type="checkbox"
                  checked={portalOptions[key]}
                  onChange={(e) =>
                    setPortalOptions((prev) => ({ ...prev, [key]: e.target.checked }))
                  }
                  className="rounded border-[#C8C4E3] text-[#163BB8]"
                />
                <span>{label}</span>
              </label>
            ))}

            <div className="flex flex-col gap-1">
              <label className="text-[0.74rem] font-semibold text-[#2E3D66]">
                Recado opcional para o cliente
              </label>
              <textarea
                value={portalOptions.mensagemExtra ?? ''}
                onChange={(e) =>
                  setPortalOptions((prev) => ({ ...prev, mensagemExtra: e.target.value }))
                }
                placeholder="Ex.: Estamos muito felizes em fazer parte do seu grande dia!"
                className="w-full min-h-[5rem] rounded-xl border border-[#CED8EC] bg-white p-2.5 text-[0.78rem] resize-none focus:border-[#163BB8] focus:outline-none"
              />
            </div>

            <div className="flex gap-2 pt-1">
              <ZincButton
                variant={previewDevice === 'desktop' ? 'primary' : 'secondary'}
                size="sm"
                className="flex-1"
                onClick={() => setPreviewDevice('desktop')}
              >
                <Monitor className="w-3.5 h-3.5" />
                Tela
              </ZincButton>
              <ZincButton
                variant={previewDevice === 'mobile' ? 'primary' : 'secondary'}
                size="sm"
                className="flex-1"
                onClick={() => setPreviewDevice('mobile')}
              >
                <Smartphone className="w-3.5 h-3.5" />
                Celular
              </ZincButton>
            </div>

            <div className="flex items-center gap-2">
              <ZincButton
                variant="gold"
                onClick={() => {
                  const ok = printHtmlDocument(
                    portalHtml,
                    'Portal_do_Cliente_ZiNC',
                    'a4-portrait'
                  );
                  onNotify(
                    ok
                      ? 'Abrindo impressão do resumo do cliente...'
                      : 'Use Baixar HTML pronto para imprimir externamente.',
                    ok ? 'info' : 'warning'
                  );
                }}
              >
                <Printer className="w-3.5 h-3.5" />
                Imprimir / PDF
              </ZincButton>
              <ZincButton onClick={handleDownloadPortal}>
                <Download className="w-3.5 h-3.5" />
                Baixar HTML pronto
              </ZincButton>
            </div>
          </ZincCard>

          <ZincCard className="p-3 min-h-0 flex flex-col items-center overflow-hidden bg-[#E9E7F4]">
            <iframe
              title="Prévia do Portal do Cliente"
              sandbox=""
              srcDoc={portalHtml}
              className={`h-full bg-white rounded-xl border border-[#D4D0EC] shadow-sm transition-all ${
                previewDevice === 'mobile' ? 'w-[390px] max-w-full' : 'w-full'
              }`}
            />
          </ZincCard>
        </div>
      )}

      {/* ABA 3: MODELOS PADRÃO */}
      {tab === 'Modelos padrão' && (
        <ZincCard className="flex-1 min-h-0 flex flex-col p-4 overflow-hidden">
          <div className="flex items-start justify-between gap-4 flex-wrap mb-3 shrink-0">
            <div>
              <h2 className="text-[0.95rem] font-bold text-[#0E1A3B]">
                Modelos reutilizáveis de checklist ({templates.length})
              </h2>
              <p className="text-[0.76rem] text-[#526082]">
                Estes itens aparecem automaticamente em todas as locações e no portal enviado ao cliente.
              </p>
            </div>
            <ZincButton
              variant="secondary"
              size="sm"
              onClick={() => {
                resetDefaultTemplates();
                onNotify('Modelos restaurados para o padrão de fábrica.', 'success');
              }}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Restaurar padrão
            </ZincButton>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-[12rem_1fr_auto_auto] gap-2.5 items-end mb-3 pb-3 border-b border-[#DCE3F2] shrink-0">
            <ZincSelect
              label="Fase"
              value={newTplPhase}
              onChange={(e) => setNewTplPhase(e.target.value as ChecklistPhaseId)}
              options={PHASES.map((p) => ({
                value: p,
                label: CHECKLIST_PHASE_META[p].shortLabel,
              }))}
            />
            <ZincInput
              label="Novo item padrão"
              value={newTplText}
              onChange={(e) => setNewTplText(e.target.value)}
              placeholder="Ex.: Conferir capa protetora de transporte..."
            />
            <label className="flex items-center gap-1.5 text-[0.76rem] text-[#2E3D66] pb-2 cursor-pointer">
              <input
                type="checkbox"
                checked={newTplRequired}
                onChange={(e) => setNewTplRequired(e.target.checked)}
                className="rounded border-[#C8C4E3] text-[#163BB8]"
              />
              Obrigatório
            </label>
            <ZincButton size="sm" className="mb-0.5" onClick={handleAddTemplate}>
              <Plus className="w-3.5 h-3.5" />
              Salvar item
            </ZincButton>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-[#F1EFFA]">
            {templates.map((tpl) => {
              const meta = CHECKLIST_PHASE_META[tpl.fase];
              return (
                <div
                  key={tpl.id}
                  className="py-2.5 px-2 flex items-center justify-between gap-3 hover:bg-[#F5F8FE] rounded-lg"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <ZincStatusTag label={meta.shortLabel} bg={meta.bg} color={meta.color} />
                    <span className="text-[0.8rem] text-[#0E1A3B] truncate">{tpl.texto}</span>
                    {tpl.obrigatorio && (
                      <ZincStatusTag label="Obrig." bg="#FEE2E2" color="#B91C1C" />
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      removeTemplateItem(tpl.id);
                      onNotify('Item removido do modelo padrão.', 'info');
                    }}
                    aria-label="Excluir modelo"
                    className="p-1 text-[#7C88A8] hover:text-[#DC2626] cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}
          </div>
        </ZincCard>
      )}
    </div>
  );
};
