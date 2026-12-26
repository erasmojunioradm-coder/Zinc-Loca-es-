import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  GraduationCap,
  HelpCircle,
  RotateCcw,
  Search,
  ShieldCheck,
} from 'lucide-react';
import { BRAND_CONFIG } from '../../config/brand.config';
import type { NavRouteId } from '../../design/tokens';
import { ZincButton, ZincModal } from '../../shared/ui';
import {
  HELP_ARTICLES,
  HELP_CATEGORIES,
  TRAINING_CHECKLIST,
  type HelpArticle,
  type HelpCategoryId,
} from './helpArticles';
import { useBackupStore } from '../backup/backupStore';
import {
  enterTrainingMode,
  exitTrainingMode,
  getTrainingStartedAtIso,
  isTrainingModeActive,
  loadTrainingChecklistProgress,
  saveTrainingChecklistProgress,
} from './trainingMode';

interface HelpAndTrainingModalProps {
  open: boolean;
  onClose: () => void;
  onNavigateRoute: (route: NavRouteId) => void;
  onTrainingStateChange: (active: boolean) => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}

type HelpTab = 'artigos' | 'roteiro' | 'treinamento';

export const HelpAndTrainingModal: React.FC<HelpAndTrainingModalProps> = ({
  open,
  onClose,
  onNavigateRoute,
  onTrainingStateChange,
  onNotify,
}) => {
  const [tab, setTab] = useState<HelpTab>('artigos');
  const [category, setCategory] = useState<HelpCategoryId>('todos');
  const [query, setQuery] = useState('');
  const [selectedArticleId, setSelectedArticleId] = useState<string>(HELP_ARTICLES[0].id);
  const [checklistProgress, setChecklistProgress] = useState<Record<string, boolean>>(() =>
    loadTrainingChecklistProgress()
  );
  const [trainingBusy, setTrainingBusy] = useState(false);

  const trainingActive = isTrainingModeActive();
  const trainingStartedAt = getTrainingStartedAtIso();

  const filteredArticles = useMemo(() => {
    const q = query.trim().toLowerCase();
    return HELP_ARTICLES.filter((art) => {
      if (category !== 'todos' && art.category !== category) return false;
      if (!q) return true;
      return (
        art.title.toLowerCase().includes(q) ||
        art.summary.toLowerCase().includes(q) ||
        art.categoryLabel.toLowerCase().includes(q) ||
        art.steps.some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [category, query]);

  const activeArticle: HelpArticle | undefined = useMemo(
    () =>
      filteredArticles.find((a) => a.id === selectedArticleId) ?? filteredArticles[0],
    [filteredArticles, selectedArticleId]
  );

  const completedCount = TRAINING_CHECKLIST.filter((s) => checklistProgress[s.id]).length;

  const toggleStep = (stepId: string) => {
    setChecklistProgress((prev) => {
      const next = { ...prev, [stepId]: !prev[stepId] };
      saveTrainingChecklistProgress(next);
      return next;
    });
  };

  const handleEnterTraining = async () => {
    setTrainingBusy(true);
    try {
      const backupRes = await useBackupStore.getState().createFullBackup({
        reason: 'pre_treinamento',
        actorName: 'Pré-treinamento',
      });
      if (!backupRes.ok || !backupRes.record || !backupRes.zipBytes) {
        onNotify(
          backupRes.error ||
            'Não foi possível gerar o backup em arquivo antes do treinamento. Operação cancelada.',
          'warning'
        );
        return;
      }

      // No navegador (quando não foi salvo direto em pasta do desktop), baixa o .zip verificado
      if (!backupRes.record.extraFolderSynced && typeof document !== 'undefined') {
        const blob = new Blob([new Uint8Array(backupRes.zipBytes)], { type: 'application/zip' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = backupRes.record.fileName;
        a.click();
        URL.revokeObjectURL(url);
      }

      const res = await enterTrainingMode({
        fileBackupVerified: {
          backupId: backupRes.record.id,
          fileName: backupRes.record.fileName,
          createdAtIso: backupRes.record.createdAtIso,
          sha256Prefix: backupRes.record.sha256Prefix,
        },
      });
      if (!res.ok) {
        onNotify(
          res.error || 'Não foi possível proteger seus dados; o treinamento não foi iniciado',
          'warning'
        );
        return;
      }
      onTrainingStateChange(true);
      onNotify(
        `Backup (${backupRes.record.fileName}) salvo e Modo Treinamento ativado com segurança.`,
        'success'
      );
      onClose();
    } finally {
      setTrainingBusy(false);
    }
  };

  const handleExitTraining = async () => {
    setTrainingBusy(true);
    try {
      const res = await exitTrainingMode();
      if (!res.ok) {
        onNotify(res.error || 'Falha ao restaurar dados reais.', 'warning');
        return;
      }
      onTrainingStateChange(false);
      onNotify(
        `Treinamento encerrado: ${res.restoredKeys} módulos restaurados exatamente como estavam.`,
        'success'
      );
      onClose();
    } finally {
      setTrainingBusy(false);
    }
  };

  return (
    <ZincModal
      open={open}
      onClose={onClose}
      title="Central de Ajuda Offline & Modo Treinamento"
      subtitle="Guias práticos para operação da loja, roteiro de implantação e ambiente seguro de treino."
      maxWidthClass="max-w-[60rem]"
    >
      <div className="flex flex-col gap-3">
        {/* Abas principais */}
        <div className="flex items-center justify-between gap-3 border-b border-[#DCE3F2] pb-2.5">
          <div className="flex items-center gap-1 p-1 bg-[#F1F5FC] rounded-xl">
            <button
              type="button"
              onClick={() => setTab('artigos')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[0.76rem] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === 'artigos'
                  ? 'bg-white text-[#0E1A3B] shadow-sm'
                  : 'text-[#526082] hover:text-[#0E1A3B]'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              Base de Ajuda ({HELP_ARTICLES.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('roteiro')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[0.76rem] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === 'roteiro'
                  ? 'bg-white text-[#0E1A3B] shadow-sm'
                  : 'text-[#526082] hover:text-[#0E1A3B]'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Roteiro Guiado ({completedCount}/{TRAINING_CHECKLIST.length})
            </button>
            <button
              type="button"
              onClick={() => setTab('treinamento')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[0.76rem] font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === 'treinamento'
                  ? 'bg-white text-[#0E1A3B] shadow-sm'
                  : 'text-[#526082] hover:text-[#0E1A3B]'
              }`}
            >
              <GraduationCap className="w-3.5 h-3.5" />
              Modo Treinamento
            </button>
          </div>

          <div className="text-[0.72rem] text-[#526082] whitespace-nowrap">
            {trainingActive ? 'Treinamento ativo · Dados reais protegidos' : '100% disponível offline'}
          </div>
        </div>

        {/* ABA 1: 30 Artigos Offline */}
        {tab === 'artigos' && (
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[14rem]">
                <Search className="w-3.5 h-3.5 text-[#7C88A8] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Buscar dúvida (ex.: trava, devolução, Pix, mês fechado, atalho)..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-xl border border-[#CED8EC] bg-[#F5F8FE] text-[0.78rem] text-[#0E1A3B] focus:bg-white focus:border-[#163BB8] focus:outline-none"
                />
              </div>
              <div className="flex items-center gap-1 p-1 bg-[#F1F5FC] rounded-xl overflow-x-auto">
                {HELP_CATEGORIES.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setCategory(c.id)}
                    className={`px-2.5 py-1 rounded-lg text-[0.7rem] font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                      category === c.id
                        ? 'bg-[#163BB8] text-white'
                        : 'text-[#526082] hover:text-[#0E1A3B]'
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-[19rem_1fr] gap-3 min-h-[22rem]">
              <div className="border border-[#DCE3F2] rounded-xl overflow-y-auto max-h-[23rem] divide-y divide-[#F1F5FC] bg-white">
                {filteredArticles.length === 0 ? (
                  <div className="p-6 text-center text-[0.76rem] text-[#526082]">
                    Nenhum artigo encontrado para "{query}".
                  </div>
                ) : (
                  filteredArticles.map((art) => {
                    const selected = activeArticle?.id === art.id;
                    return (
                      <button
                        key={art.id}
                        type="button"
                        onClick={() => setSelectedArticleId(art.id)}
                        className={`w-full text-left px-3 py-2.5 transition-colors cursor-pointer ${
                          selected ? 'bg-[#E8EEFC]' : 'hover:bg-[#F5F8FE]'
                        }`}
                      >
                        <p className="text-[0.68rem] text-[#526082]">
                          {art.categoryLabel}
                          {art.shortcut ? ` · ${art.shortcut}` : ''}
                        </p>
                        <p
                          className={`text-[0.78rem] font-semibold mt-0.5 leading-snug ${
                            selected ? 'text-[#163BB8]' : 'text-[#0E1A3B]'
                          }`}
                        >
                          {art.title}
                        </p>
                      </button>
                    );
                  })
                )}
              </div>

              <div className="border border-[#DCE3F2] rounded-xl p-4 bg-white flex flex-col justify-between gap-4">
                {activeArticle ? (
                  <>
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2 text-[0.72rem] text-[#526082]">
                        <span>
                          {activeArticle.categoryLabel}
                          {activeArticle.shortcut ? ` · Atalho: ${activeArticle.shortcut}` : ''}
                        </span>
                      </div>
                      <div>
                        <h3 className="text-[1rem] font-bold text-[#0E1A3B]">
                          {activeArticle.title}
                        </h3>
                        <p className="text-[0.8rem] text-[#526082] mt-1 leading-relaxed">
                          {activeArticle.summary}
                        </p>
                      </div>

                      <div className="pt-2 border-t border-[#F1F5FC] space-y-2">
                        <p className="text-[0.72rem] font-bold text-[#0E1A3B]">
                          Passo a passo recomendado
                        </p>
                        <ol className="space-y-1.5 text-[0.78rem] text-[#2E3D66] list-decimal pl-4">
                          {activeArticle.steps.map((step, idx) => (
                            <li key={idx} className="leading-relaxed">
                              {step}
                            </li>
                          ))}
                        </ol>
                      </div>

                      {activeArticle.tip && (
                        <div className="p-3 rounded-xl bg-[#F5F8FE] border border-[#DCE3F2] text-[0.76rem] text-[#2E3D66]">
                          <strong className="text-[#0E1A3B]">Observação operacional: </strong>
                          {activeArticle.tip}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-between pt-3 border-t border-[#F1F5FC]">
                      <span className="text-[0.72rem] text-[#526082]">
                        Artigo {HELP_ARTICLES.findIndex((a) => a.id === activeArticle.id) + 1} de{' '}
                        {HELP_ARTICLES.length}
                      </span>
                      <ZincButton
                        size="sm"
                        variant="primary"
                        onClick={() => {
                          onNavigateRoute(activeArticle.route);
                          onClose();
                        }}
                      >
                        {activeArticle.routeLabel}
                        <ArrowRight className="w-3.5 h-3.5" />
                      </ZincButton>
                    </div>
                  </>
                ) : (
                  <div className="flex-1 flex flex-col items-center justify-center text-center text-[0.78rem] text-[#526082]">
                    <HelpCircle className="w-8 h-8 text-[#94A3B8] mb-2" />
                    Selecione um guia ao lado ou limpe o filtro de busca.
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ABA 2: Roteiro Guiado de Implantação */}
        {tab === 'roteiro' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between px-3 py-2.5 rounded-xl bg-[#F5F8FE] border border-[#DCE3F2]">
              <div>
                <p className="text-[0.8rem] font-bold text-[#0E1A3B]">
                  Roteiro prático da equipe ({completedCount} de {TRAINING_CHECKLIST.length} etapas concluídas)
                </p>
                <p className="text-[0.72rem] text-[#526082]">
                  Marque cada etapa conforme treinar os operadores antes de iniciar atendimentos reais.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setChecklistProgress({});
                  saveTrainingChecklistProgress({});
                }}
                className="text-[0.72rem] font-semibold text-[#163BB8] hover:underline cursor-pointer whitespace-nowrap shrink-0"
              >
                Zerar progresso
              </button>
            </div>

            <div className="border border-[#DCE3F2] rounded-xl divide-y divide-[#F1F5FC] bg-white max-h-[22rem] overflow-y-auto">
              {TRAINING_CHECKLIST.map((step) => {
                const done = Boolean(checklistProgress[step.id]);
                return (
                  <div
                    key={step.id}
                    className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-[#F8FAFC]"
                  >
                    <label className="flex items-start gap-3 cursor-pointer flex-1 min-w-0">
                      <input
                        type="checkbox"
                        checked={done}
                        onChange={() => toggleStep(step.id)}
                        className="mt-1 accent-[#163BB8] cursor-pointer"
                      />
                      <div className="min-w-0">
                        <p
                          className={`text-[0.8rem] font-semibold ${
                            done ? 'line-through text-[#7C88A8]' : 'text-[#0E1A3B]'
                          }`}
                        >
                          {step.title}
                        </p>
                        <p className="text-[0.73rem] text-[#526082] mt-0.5">{step.description}</p>
                      </div>
                    </label>
                    <ZincButton
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        onNavigateRoute(step.route);
                        onClose();
                      }}
                    >
                      {step.routeLabel}
                    </ZincButton>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ABA 3: Modo Treinamento Isolado */}
        {tab === 'treinamento' && (
          <div className="border border-[#DCE3F2] rounded-xl p-5 bg-white space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#EEF3FE] border border-[#D4E0FA] flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5 text-[#163BB8]" />
              </div>
              <div className="space-y-1">
                <h3 className="text-[0.95rem] font-bold text-[#0E1A3B]">
                  Ambiente Seguro de Treinamento (Sandbox Isolada)
                </h3>
                <p className="text-[0.78rem] text-[#526082] leading-relaxed">
                  Ao ativar o Modo Treinamento, o {BRAND_CONFIG.shortName} salva automaticamente uma cópia fechada de todos os dados reais da empresa, carrega registros de prática e libera toda a equipe para testar locações, assinaturas, devoluções, PDV e fechamentos sem qualquer risco de sujar o banco oficial.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-[0.74rem]">
              <div className="p-3 rounded-xl bg-[#F5F8FE] border border-[#DCE3F2]">
                <p className="font-bold text-[#0E1A3B]">1. Retrato protegido</p>
                <p className="text-[#526082] mt-0.5">
                  Clientes, estoque, contratos e caixa reais ficam congelados antes do treino começar.
                </p>
              </div>
              <div className="p-3 rounded-xl bg-[#F5F8FE] border border-[#DCE3F2]">
                <p className="font-bold text-[#0E1A3B]">2. Prática irrestrita</p>
                <p className="text-[#526082] mt-0.5">
                  Simule cancelamentos, danos, estornos no PDV e fechamento mensal à vontade.
                </p>
              </div>
              <div className="p-3 rounded-xl bg-[#F5F8FE] border border-[#DCE3F2]">
                <p className="font-bold text-[#0E1A3B]">3. Restauração exata</p>
                <p className="text-[#526082] mt-0.5">
                  Ao encerrar, tudo o que foi feito no treino é descartado e os dados originais voltam intactos.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#F1F5FC]">
              <div className="text-[0.74rem] text-[#526082]">
                {trainingActive ? (
                  <span className="font-semibold text-[#B45309]">
                    Treinamento em andamento
                    {trainingStartedAt
                      ? ` · Iniciado em ${new Date(trainingStartedAt).toLocaleString('pt-BR')}`
                      : ''}
                  </span>
                ) : (
                  <span>Modo de operação normal ativo</span>
                )}
              </div>

              {trainingActive ? (
                <ZincButton
                  variant="gold"
                  disabled={trainingBusy}
                  onClick={() => void handleExitTraining()}
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  {trainingBusy ? 'Restaurando...' : 'Encerrar e restaurar dados reais'}
                </ZincButton>
              ) : (
                <ZincButton
                  variant="primary"
                  disabled={trainingBusy}
                  onClick={() => void handleEnterTraining()}
                >
                  <GraduationCap className="w-3.5 h-3.5" />
                  {trainingBusy ? 'Salvando backup e preparando...' : 'Salvar backup (.zip) e ativar'}
                </ZincButton>
              )}
            </div>
          </div>
        )}
      </div>
    </ZincModal>
  );
};
