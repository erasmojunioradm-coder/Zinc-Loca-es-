import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Edit3,
  ExternalLink,
  KanbanSquare,
  ListChecks,
  Monitor,
  Play,
  Printer,
  Send,
  SkipForward,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { BRAND_CONFIG } from '../../config/brand.config';
import {
  ZincButton,
  ZincCard,
  ZincInput,
  ZincModal,
  ZincSelect,
  ZincStatusTag,
} from '../../shared/ui';
import { formatDateBR, todayLocal } from '../../shared/utils/dates';
import { useAccessStore } from '../acesso/accessStore';
import { useStockStore } from '../estoque/stockStore';
import { useRentalsStore } from '../locacao/rentalsStore';
import type { RentalContract } from '../locacao/types';
import { useQuotesStore } from '../orcamentos/quotesStore';
import { defaultWhatsAppProvider } from '../whatsapp/whatsappProvider';
import { DEFAULT_TEAM_MEMBERS, OPERATION_COLUMNS } from './defaults';
import {
  buildEndOfDaySummaryText,
  buildTeamPerformance,
  computeDailyProgress,
  computeStepDynamicSummary,
  deriveInitialStageFromRental,
  getNextStage,
  isStepOverdue,
} from './operationHelpers';
import { OperationCardModal } from './OperationCardModal';
import { useOperationStore } from './operationStore';
import type { DailyStepRecord, OperationStageId } from './types';

type OperationsTab = 'roteiro' | 'quadro';

function getCurrentHHMM(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export const OperationsView: React.FC<{
  actorName: string;
  onOpenStock: () => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ actorName, onOpenStock, onNotify }) => {
  const companyName = useAccessStore((s) => s.company.nomeFantasia);
  const rentals = useRentalsStore((s) => s.rentals);
  const quotes = useQuotesStore((s) => s.quotes);
  const maintenanceOrders = useStockStore((s) => s.maintenanceOrders);
  const completeMaintenanceOrder = useStockStore((s) => s.releaseMaintenanceOrder);

  const dailySteps = useOperationStore((s) => s.dailySteps);
  const cardsByRentalId = useOperationStore((s) => s.cardsByRentalId);
  const setStepStatus = useOperationStore((s) => s.setStepStatus);
  const updateStepMeta = useOperationStore((s) => s.updateStepMeta);
  const ensureCard = useOperationStore((s) => s.ensureCard);
  const moveCardStage = useOperationStore((s) => s.moveCardStage);

  const [activeTab, setActiveTab] = useState<OperationsTab>('roteiro');
  const [teamFilter, setTeamFilter] = useState('todos');
  const [selectedRentalId, setSelectedRentalId] = useState<string | null>(null);
  const [teamScreenOpen, setTeamScreenOpen] = useState(false);
  const [perfModalOpen, setPerfModalOpen] = useState(false);
  const [summaryModalOpen, setSummaryModalOpen] = useState(false);

  const [skipTarget, setSkipTarget] = useState<DailyStepRecord | null>(null);
  const [skipReason, setSkipReason] = useState('');

  const [editTarget, setEditTarget] = useState<DailyStepRecord | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editTime, setEditTime] = useState('');
  const [editResp, setEditResp] = useState('');

  const todayIso = todayLocal();
  const todayBr = formatDateBR(todayIso);
  const nowHHMM = useMemo(() => getCurrentHHMM(), []);
  const progress = useMemo(() => computeDailyProgress(dailySteps, nowHHMM), [dailySteps, nowHHMM]);

  const activeRentals = useMemo(
    () => rentals.filter((r) => r.status !== 'cancelada'),
    [rentals]
  );

  const stageOf = (r: RentalContract): OperationStageId =>
    cardsByRentalId[r.id]?.stage ?? deriveInitialStageFromRental(r, todayIso);

  const responsibleOf = (r: RentalContract): string =>
    cardsByRentalId[r.id]?.responsavel || r.equipeResponsavel || DEFAULT_TEAM_MEMBERS[0];

  const filteredRentals = useMemo(() => {
    if (teamFilter === 'todos') return activeRentals;
    return activeRentals.filter((r) => responsibleOf(r) === teamFilter);
  }, [activeRentals, teamFilter, cardsByRentalId]);

  const pendingMaintenance = useMemo(
    () => maintenanceOrders.filter((m) => m.status !== 'concluida'),
    [maintenanceOrders]
  );

  const performanceRows = useMemo(
    () => buildTeamPerformance(rentals, cardsByRentalId, todayIso),
    [rentals, cardsByRentalId, todayIso]
  );

  const selectedRental = useMemo(
    () => rentals.find((r) => r.id === selectedRentalId) ?? null,
    [rentals, selectedRentalId]
  );

  const selectedCard = selectedRental ? cardsByRentalId[selectedRental.id] ?? null : null;

  const summaryText = useMemo(
    () => buildEndOfDaySummaryText(dailySteps, nowHHMM, todayBr, companyName),
    [dailySteps, nowHHMM, todayBr, companyName]
  );

  const handleOpenCard = (rental: RentalContract) => {
    ensureCard(rental, todayIso);
    setSelectedRentalId(rental.id);
  };

  const handleQuickAdvance = (e: React.MouseEvent, rental: RentalContract) => {
    e.stopPropagation();
    const cur = stageOf(rental);
    const next = getNextStage(cur);
    if (!next) return;
    moveCardStage(rental, next, actorName);
    const label = OPERATION_COLUMNS.find((c) => c.id === next)?.label ?? next;
    onNotify(`${rental.numero} → ${label}`, 'success');
  };

  const openEditStep = (step: DailyStepRecord) => {
    setEditTarget(step);
    setEditTitle(step.titulo);
    setEditTime(step.horario);
    setEditResp(step.responsavel);
  };

  return (
    <div className="h-full min-h-0 flex flex-col gap-3 p-4 overflow-hidden">
      {/* Header bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 shrink-0 zinc-no-print">
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-xl bg-white border border-[#DCE3F2] p-1 gap-1">
            <button
              type="button"
              onClick={() => setActiveTab('roteiro')}
              className={`px-3 py-1.5 rounded-lg text-[0.78rem] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                activeTab === 'roteiro'
                  ? 'bg-[#163BB8] text-white'
                  : 'text-[#445275] hover:bg-[#F1F5FC]'
              }`}
            >
              <ListChecks className="w-4 h-4" />
              Roteiro do dia
              <span
                className={`px-1.5 py-0.5 rounded-full text-[0.66rem] font-bold ${
                  activeTab === 'roteiro' ? 'bg-white/20 text-white' : 'bg-[#E8EEFC] text-[#163BB8]'
                }`}
              >
                {progress.pending}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('quadro')}
              className={`px-3 py-1.5 rounded-lg text-[0.78rem] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                activeTab === 'quadro'
                  ? 'bg-[#163BB8] text-white'
                  : 'text-[#445275] hover:bg-[#F1F5FC]'
              }`}
            >
              <KanbanSquare className="w-4 h-4" />
              Quadro de operação
            </button>
          </div>

          {progress.overdue > 0 && (
            <ZincStatusTag
              label={`⚠ ${progress.overdue} etapa(s) atrasada(s)`}
              bg="#FEE2E2"
              color="#B91C1C"
            />
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ZincButton variant="secondary" size="sm" onClick={onOpenStock}>
            <ExternalLink className="w-3.5 h-3.5" />
            Estoque &gt; Reposição
          </ZincButton>
          <ZincButton variant="secondary" size="sm" onClick={() => setPerfModalOpen(true)}>
            <Users className="w-3.5 h-3.5" />
            Desempenho
          </ZincButton>
          <ZincButton variant="secondary" size="sm" onClick={() => setTeamScreenOpen(true)}>
            <Monitor className="w-3.5 h-3.5" />
            Tela da equipe
          </ZincButton>
          <ZincButton variant="primary" size="sm" onClick={() => setSummaryModalOpen(true)}>
            <Send className="w-3.5 h-3.5" />
            Resumo do dia
          </ZincButton>
        </div>
      </div>

      {/* TAB 1: Guided daily steps */}
      {activeTab === 'roteiro' && (
        <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
          <ZincCard className="p-3.5 shrink-0">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <div>
                <h2 className="text-[0.9rem] font-bold text-[#0E1A3B]">
                  Linha do tempo do dia — {progress.percent}% concluído
                </h2>
                <p className="text-[0.72rem] text-[#526082]">
                  {progress.completed} concluídas · {progress.inProgress} em andamento · {progress.skipped} puladas · {progress.overdue} atrasada(s)
                </p>
              </div>
              <span className="text-[0.72rem] font-semibold text-[#526082] zinc-tabular">
                Horário atual: {nowHHMM}
              </span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-[#DCE3F2] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#163BB8] transition-all duration-300"
                style={{ width: `${progress.percent}%` }}
              />
            </div>
          </ZincCard>

          <div className="flex-1 min-h-0 overflow-y-auto space-y-2 pr-1">
            {dailySteps.map((step) => {
              const overdue = isStepOverdue(step, nowHHMM);
              const dynamicSummary = computeStepDynamicSummary(step.numero, {
                rentals,
                cardsByRentalId,
                quotes,
                maintenanceOrders,
                todayIso,
              });

              return (
                <div
                  key={step.id}
                  className={`rounded-2xl border p-3 flex flex-wrap items-center gap-3 transition-colors ${
                    overdue
                      ? 'bg-[#FEF2F2] border-[#FECACA]'
                      : step.status === 'concluida'
                      ? 'bg-[#F6FCF8] border-[#CBEBD6]'
                      : step.status === 'pulada'
                      ? 'bg-[#F9FAFB] border-[#E5E7EB]'
                      : 'bg-white border-[#DCE3F2]'
                  }`}
                >
                  <div
                    className={`w-8 h-8 rounded-full text-[0.78rem] font-bold flex items-center justify-center shrink-0 zinc-tabular ${
                      overdue
                        ? 'bg-[#DC2626] text-white'
                        : step.status === 'concluida'
                        ? 'bg-[#15803D] text-white'
                        : step.status === 'em_andamento'
                        ? 'bg-[#163BB8] text-white'
                        : 'bg-[#DCE3F2] text-[#445275]'
                    }`}
                  >
                    {step.status === 'concluida' ? <CheckCircle2 className="w-4 h-4" /> : step.numero}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[0.84rem] font-bold text-[#0E1A3B]">{step.titulo}</span>
                      <span className="text-[0.7rem] text-[#526082] inline-flex items-center gap-1 zinc-tabular">
                        <Clock className="w-3 h-3" />
                        {step.horario}
                      </span>
                      <span className="text-[0.7rem] text-[#526082]">· {step.responsavel}</span>
                      {overdue && (
                        <ZincStatusTag label="Atrasada" bg="#FEE2E2" color="#B91C1C" />
                      )}
                      {step.status === 'pulada' && (
                        <ZincStatusTag
                          label={`Pulada: ${step.justificativaPulo}`}
                          bg="#F3F4F6"
                          color="#4B5563"
                        />
                      )}
                    </div>
                    <p className="text-[0.74rem] font-semibold text-[#163BB8] mt-0.5">
                      {dynamicSummary}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {step.status === 'pendente' && (
                      <ZincButton
                        variant="secondary"
                        size="sm"
                        onClick={() => {
                          setStepStatus(step.id, 'em_andamento');
                          onNotify(`Etapa ${step.numero} iniciada.`, 'info');
                        }}
                      >
                        <Play className="w-3.5 h-3.5" />
                        Iniciar
                      </ZincButton>
                    )}
                    {step.status !== 'concluida' && (
                      <ZincButton
                        variant="primary"
                        size="sm"
                        onClick={() => {
                          setStepStatus(step.id, 'concluida');
                          onNotify(`Etapa ${step.numero} concluída!`, 'success');
                        }}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Concluir
                      </ZincButton>
                    )}
                    {step.status !== 'concluida' && step.status !== 'pulada' && (
                      <ZincButton
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setSkipTarget(step);
                          setSkipReason('');
                        }}
                      >
                        <SkipForward className="w-3.5 h-3.5" />
                        Pular
                      </ZincButton>
                    )}
                    <button
                      type="button"
                      onClick={() => openEditStep(step)}
                      className="p-1.5 rounded-lg text-[#526082] hover:bg-[#DCE3F2] cursor-pointer"
                      title="Editar etapa"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 2: 11-column Kanban board */}
      {activeTab === 'quadro' && (
        <div className="flex-1 min-h-0 flex flex-col gap-2.5 overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
            <p className="text-[0.76rem] text-[#526082]">
              Clique em um cartão para separação, código de barras, conferência dupla, fotos e assinatura.
            </p>
            <div className="flex items-center gap-2">
              <ZincSelect
                value={teamFilter}
                onChange={(e) => setTeamFilter(e.target.value)}
                options={[
                  { value: 'todos', label: 'Toda a equipe' },
                  ...DEFAULT_TEAM_MEMBERS.map((m) => ({ value: m, label: m })),
                ]}
              />
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-x-auto overflow-y-hidden pb-2">
            <div className="h-full flex gap-2.5 w-max pr-2">
              {OPERATION_COLUMNS.map((col) => {
                const colRentals = filteredRentals.filter((r) => stageOf(r) === col.id);
                const isHigienizacao = col.id === 'higienizacao';

                return (
                  <div
                    key={col.id}
                    className="w-[235px] h-full flex flex-col rounded-2xl border border-[#DCE3F2] bg-[#F5F8FE] overflow-hidden shrink-0"
                  >
                    <div
                      className="px-3 py-2 flex items-center justify-between shrink-0"
                      style={{ backgroundColor: col.accentBg, color: col.accentText }}
                    >
                      <span className="text-[0.74rem] font-bold truncate">{col.label}</span>
                      <span className="text-[0.7rem] font-bold zinc-tabular">
                        {colRentals.length + (isHigienizacao ? pendingMaintenance.length : 0)}
                      </span>
                    </div>

                    <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-2">
                      {colRentals.map((r) => {
                        const qty = r.itens.reduce((s, i) => s + i.quantidade, 0);
                        const overdue =
                          (r.status === 'na_rua' || r.status === 'aguardando_devolucao') &&
                          r.dataDevolucaoPrevista < todayIso;
                        const hasNext = Boolean(getNextStage(col.id));

                        return (
                          <div
                            key={r.id}
                            role="button"
                            tabIndex={0}
                            onClick={() => handleOpenCard(r)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') handleOpenCard(r);
                            }}
                            className={`rounded-xl border p-2.5 bg-white text-left cursor-pointer transition-all hover:shadow-sm ${
                              overdue ? 'border-[#FCA5A5]' : 'border-[#DCE3F2] hover:border-[#163BB8]/50'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1 mb-1">
                              <span className="text-[0.68rem] font-bold text-[#163BB8] zinc-tabular">
                                {r.numero}
                              </span>
                              {overdue && (
                                <ZincStatusTag label="Atraso" bg="#FEE2E2" color="#B91C1C" />
                              )}
                            </div>
                            <p className="text-[0.78rem] font-bold text-[#0E1A3B] truncate">
                              {r.clienteNome}
                            </p>
                            <p className="text-[0.68rem] text-[#526082] truncate">
                              {r.horaEvento} · {r.localEvento}
                            </p>
                            <div className="mt-2 pt-1.5 border-t border-[#F1F5FC] flex items-center justify-between gap-1">
                              <span className="text-[0.66rem] text-[#526082] truncate">
                                {qty} pçs · {responsibleOf(r).split(' ')[0]}
                              </span>
                              {hasNext && (
                                <button
                                  type="button"
                                  onClick={(e) => handleQuickAdvance(e, r)}
                                  className="px-1.5 py-0.5 rounded-md bg-[#E8EEFC] text-[#163BB8] text-[0.64rem] font-bold inline-flex items-center gap-0.5 hover:bg-[#D7E2FA] cursor-pointer shrink-0"
                                  title="Avançar para próxima coluna"
                                >
                                  <ArrowRight className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}

                      {/* Sync live maintenance/hygiene queue from Estoque (Prompt 7) */}
                      {isHigienizacao &&
                        pendingMaintenance.map((m) => (
                          <div
                            key={m.id}
                            className="rounded-xl border border-[#FDE68A] bg-[#FFFBEB] p-2.5 space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-[0.66rem] font-bold text-[#92400E] inline-flex items-center gap-1">
                                <Sparkles className="w-3 h-3" />
                                Estoque · {m.codigo}
                              </span>
                              <span className="text-[0.64rem] font-semibold text-[#B45309]">
                                {m.quantidade} un.
                              </span>
                            </div>
                            <p className="text-[0.74rem] font-bold text-[#0E1A3B] leading-tight">
                              {m.produtoNome}
                            </p>
                            <p className="text-[0.66rem] text-[#526082]">
                              {m.tipo === 'higienizacao' ? 'Higienização' : 'Conserto'} · {m.responsavel}
                            </p>
                            <ZincButton
                              variant="secondary"
                              size="sm"
                              onClick={() => {
                                completeMaintenanceOrder(m.id, actorName);
                                onNotify(`${m.produtoNome} liberado de volta ao estoque.`, 'success');
                              }}
                            >
                              Liberar p/ estoque
                            </ZincButton>
                          </div>
                        ))}

                      {colRentals.length === 0 && (!isHigienizacao || pendingMaintenance.length === 0) && (
                        <p className="text-[0.68rem] text-[#A29EBF] text-center py-4">Vazio</p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Card detail modal */}
      <OperationCardModal
        open={Boolean(selectedRental && selectedCard)}
        rental={selectedRental}
        card={selectedCard}
        actorName={actorName}
        onClose={() => setSelectedRentalId(null)}
        onOpenStock={() => {
          setSelectedRentalId(null);
          onOpenStock();
        }}
        onNotify={onNotify}
      />

      {/* Skip step justification modal */}
      <ZincModal
        open={Boolean(skipTarget)}
        title={`Pular etapa ${skipTarget?.numero ?? ''}`}
        subtitle={skipTarget?.titulo}
        onClose={() => setSkipTarget(null)}
      >
        <div className="space-y-3">
          <ZincInput
            label="Justificativa obrigatória"
            value={skipReason}
            onChange={(e) => setSkipReason(e.target.value)}
            placeholder="Ex.: Sem entregas agendadas hoje..."
          />
          <div className="flex justify-end gap-2">
            <ZincButton variant="secondary" size="sm" onClick={() => setSkipTarget(null)}>
              Cancelar
            </ZincButton>
            <ZincButton
              variant="primary"
              size="sm"
              onClick={() => {
                if (!skipTarget || !skipReason.trim()) {
                  onNotify('Informe uma justificativa para pular a etapa.', 'warning');
                  return;
                }
                setStepStatus(skipTarget.id, 'pulada', skipReason);
                setSkipTarget(null);
                onNotify('Etapa marcada como pulada.', 'info');
              }}
            >
              Confirmar
            </ZincButton>
          </div>
        </div>
      </ZincModal>

      {/* Edit step modal */}
      <ZincModal
        open={Boolean(editTarget)}
        title={`Editar etapa ${editTarget?.numero ?? ''}`}
        onClose={() => setEditTarget(null)}
      >
        <div className="space-y-3">
          <ZincInput
            label="Título da etapa"
            value={editTitle}
            onChange={(e) => setEditTitle(e.target.value)}
          />
          <div className="grid grid-cols-2 gap-2.5">
            <ZincInput
              label="Horário previsto"
              type="time"
              value={editTime}
              onChange={(e) => setEditTime(e.target.value)}
            />
            <ZincSelect
              label="Responsável"
              value={editResp}
              onChange={(e) => setEditResp(e.target.value)}
              options={DEFAULT_TEAM_MEMBERS.map((m) => ({ value: m, label: m }))}
            />
          </div>
          <div className="flex justify-end gap-2">
            <ZincButton variant="secondary" size="sm" onClick={() => setEditTarget(null)}>
              Cancelar
            </ZincButton>
            <ZincButton
              variant="primary"
              size="sm"
              onClick={() => {
                if (!editTarget) return;
                updateStepMeta(editTarget.id, {
                  titulo: editTitle.trim() || editTarget.titulo,
                  horario: editTime || editTarget.horario,
                  responsavel: editResp || editTarget.responsavel,
                });
                setEditTarget(null);
                onNotify('Etapa atualizada.', 'success');
              }}
            >
              Salvar
            </ZincButton>
          </div>
        </div>
      </ZincModal>

      {/* Performance modal */}
      <ZincModal
        open={perfModalOpen}
        title="Desempenho por pessoa"
        subtitle="Resumo de locações ativas, finalizadas e volume de peças sob responsabilidade."
        onClose={() => setPerfModalOpen(false)}
      >
        <div className="rounded-xl border border-[#DCE3F2] overflow-hidden">
          <table className="w-full text-[0.78rem]">
            <thead className="bg-[#F6F5FC] text-[#445275]">
              <tr>
                <th className="px-3 py-2 text-left">Pessoa</th>
                <th className="px-3 py-2 text-center">Ativas</th>
                <th className="px-3 py-2 text-center">Finalizadas</th>
                <th className="px-3 py-2 text-right">Peças</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5FC]">
              {performanceRows.map((row) => (
                <tr key={row.pessoa}>
                  <td className="px-3 py-2 font-semibold text-[#0E1A3B]">{row.pessoa}</td>
                  <td className="px-3 py-2 text-center zinc-tabular">{row.ativas}</td>
                  <td className="px-3 py-2 text-center zinc-tabular text-[#15803D] font-bold">
                    {row.finalizadas}
                  </td>
                  <td className="px-3 py-2 text-right zinc-tabular">{row.itensMovimentados}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </ZincModal>

      {/* End-of-day summary modal */}
      <ZincModal
        open={summaryModalOpen}
        title="Resumo do final do dia"
        subtitle="Envie para o dono no WhatsApp ou imprima em PDF."
        onClose={() => setSummaryModalOpen(false)}
      >
        <div className="space-y-3">
          <pre className="whitespace-pre-wrap text-[0.75rem] bg-[#F5F8FE] border border-[#DCE3F2] rounded-xl p-3 max-h-[45vh] overflow-y-auto font-sans text-[#0E1A3B] zinc-print-expand">
            {summaryText}
          </pre>
          <div className="flex flex-wrap justify-end gap-2 zinc-no-print">
            <ZincButton variant="secondary" size="sm" onClick={() => window.print()}>
              <Printer className="w-3.5 h-3.5" />
              Imprimir / PDF
            </ZincButton>
            <a
              href={defaultWhatsAppProvider.buildSendUrl('', summaryText)}
              target="_blank"
              rel="noreferrer"
              className="h-8 px-3 rounded-xl bg-[#22C55E] text-white text-[0.76rem] font-bold inline-flex items-center gap-1.5 hover:bg-[#16A34A]"
            >
              <Send className="w-3.5 h-3.5" />
              Enviar no WhatsApp
            </a>
          </div>
        </div>
      </ZincModal>

      {/* Full-screen read-only Warehouse display mode ("Tela da equipe") */}
      {teamScreenOpen && (
        <div className="fixed inset-0 z-50 bg-[#0F0C24] text-white p-6 flex flex-col gap-5 overflow-hidden">
          <div className="flex items-center justify-between border-b border-white/15 pb-4 shrink-0">
            <div>
              <h1 className="text-3xl font-extrabold tracking-tight text-[#DFBC72]">
                {BRAND_CONFIG.shortName} · Tela da Equipe (Depósito)
              </h1>
              <p className="text-lg text-white/75 mt-1">
                Progresso do dia: <strong className="text-white">{progress.percent}%</strong> · {progress.overdue} atrasada(s) · Modo leitura
              </p>
            </div>
            <button
              type="button"
              onClick={() => setTeamScreenOpen(false)}
              className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer"
            >
              <X className="w-4 h-4" />
              Sair
            </button>
          </div>

          <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-2 gap-5 overflow-hidden">
            <div className="rounded-2xl bg-white/5 border border-white/10 p-5 overflow-y-auto space-y-3">
              <h2 className="text-xl font-bold text-[#DFBC72]">Etapas de hoje</h2>
              {dailySteps.map((s) => {
                const overdue = isStepOverdue(s, nowHHMM);
                return (
                  <div
                    key={s.id}
                    className={`rounded-xl px-4 py-3 flex items-center justify-between gap-3 ${
                      overdue
                        ? 'bg-red-500/25 border border-red-400/50'
                        : s.status === 'concluida'
                        ? 'bg-emerald-500/15 border border-emerald-400/30'
                        : 'bg-white/5 border border-white/10'
                    }`}
                  >
                    <span className="text-lg font-semibold">
                      {s.numero}. {s.titulo}
                    </span>
                    <span className="text-base font-bold zinc-tabular shrink-0">
                      {s.horario} · {s.status === 'concluida' ? 'OK' : overdue ? 'ATRASO' : s.responsavel.split(' ')[0]}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="rounded-2xl bg-white/5 border border-white/10 p-5 overflow-y-auto space-y-3">
              <h2 className="text-xl font-bold text-[#DFBC72]">Pedidos em operação</h2>
              {activeRentals.map((r) => {
                const col = OPERATION_COLUMNS.find((c) => c.id === stageOf(r));
                return (
                  <div
                    key={r.id}
                    className="rounded-xl px-4 py-3 bg-white/5 border border-white/10 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-lg font-bold truncate">
                        {r.numero} · {r.clienteNome}
                      </p>
                      <p className="text-sm text-white/70 truncate">
                        {r.horaEvento} · {r.localEvento}
                      </p>
                    </div>
                    <span className="px-3 py-1 rounded-full bg-[#163BB8] text-white text-sm font-bold shrink-0">
                      {col?.shortLabel}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
