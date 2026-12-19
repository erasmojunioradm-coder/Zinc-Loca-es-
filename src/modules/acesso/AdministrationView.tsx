import React, { useState } from 'react';
import {
  Building2,
  Download,
  RotateCcw,
  Save,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  ZincButton,
  ZincCard,
  ZincInput,
  ZincPagination,
  ZincSelect,
  ZincStatusTag,
  ZincTabs,
} from '../../shared/ui';
import { useAccessStore } from './accessStore';
import { ContractTemplatesManager } from '../contratos/ContractTemplatesManager';

const ADMIN_TABS = [
  'Empresa',
  'Regras da locação',
  'Modelos',
  'Auditoria',
  'Lixeira',
  'Importar/Exportar',
  'Backup',
];

export const AdministrationView: React.FC<{
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ onNotify }) => {
  const {
    company,
    rentalRules,
    templates,
    auditLogs,
    trashItems,
    setCompany,
    setRentalRules,
    updateTemplate,
    restoreTrashItem,
    setWizardOpen,
  } = useAccessStore();

  const [templateSection, setTemplateSection] = useState<'contratos' | 'outros'>('contratos');

  const [activeTab, setActiveTab] = useState('Regras da locação');
  const [selectedTplId, setSelectedTplId] = useState(templates[0]?.id ?? '');
  const [auditPage, setAuditPage] = useState(1);

  const selectedTpl = templates.find((t) => t.id === selectedTplId) ?? templates[0];
  const auditPageSize = 7;
  const auditTotalPages = Math.max(1, Math.ceil(auditLogs.length / auditPageSize));
  const pagedAudit = auditLogs.slice((auditPage - 1) * auditPageSize, auditPage * auditPageSize);

  const handleExportJson = () => {
    const data = JSON.stringify({ company, rentalRules, templates }, null, 2);
    const blob = new Blob([data], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'zinc_configuracoes_empresa.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onNotify('Dados da empresa e regras exportados em JSON!', 'success');
  };

  return (
    <div className="w-full h-full flex flex-col gap-4 p-[1.25rem] min-h-0 overflow-hidden bg-[#F3F2FA]">
      <div className="flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-11 h-11 rounded-2xl bg-[#EFEAFE] border border-[#DDD4FB] flex items-center justify-center shrink-0">
            <Building2 className="w-5 h-5 text-[#5B2FD8]" />
          </div>
          <div className="min-w-0">
            <h1 className="text-[1.25rem] font-bold text-[#1E1B3A] truncate">Administração</h1>
            <p className="text-[0.8rem] text-[#6B6A86] truncate">
              Dados da empresa, regras da locação (valor único), modelos, auditoria e lixeira.
            </p>
          </div>
        </div>
        <ZincButton size="sm" variant="gold" onClick={() => setWizardOpen(true)}>
          <Sparkles className="w-3.5 h-3.5" />
          Assistente inicial
        </ZincButton>
      </div>

      <div className="shrink-0">
        <ZincTabs tabs={ADMIN_TABS} activeTab={activeTab} onChange={setActiveTab} />
      </div>

      {activeTab === 'Empresa' && (
        <ZincCard className="flex-1 min-h-0 p-5 flex flex-col justify-between gap-4">
          <div className="grid grid-cols-3 gap-3.5">
            <ZincInput
              label="Nome fantasia"
              value={company.nomeFantasia}
              onChange={(e) => setCompany({ nomeFantasia: e.target.value })}
            />
            <ZincInput
              label="Razão social"
              value={company.razaoSocial}
              onChange={(e) => setCompany({ razaoSocial: e.target.value })}
            />
            <ZincInput
              label="CNPJ / CPF"
              value={company.documento}
              onChange={(e) => setCompany({ documento: e.target.value })}
            />
            <ZincInput
              label="Telefone / WhatsApp"
              value={company.telefone}
              onChange={(e) => setCompany({ telefone: e.target.value })}
            />
            <ZincInput
              label="E-mail"
              value={company.email}
              onChange={(e) => setCompany({ email: e.target.value })}
            />
            <ZincInput
              label="Instagram"
              value={company.instagram}
              onChange={(e) => setCompany({ instagram: e.target.value })}
            />
            <div className="col-span-2">
              <ZincInput
                label="Endereço completo"
                value={company.endereco}
                onChange={(e) => setCompany({ endereco: e.target.value })}
              />
            </div>
            <ZincInput
              label="Chave Pix da empresa"
              value={company.chavePix}
              onChange={(e) => setCompany({ chavePix: e.target.value })}
            />
          </div>
          <div className="flex justify-end pt-2 border-t border-[#F3F2FA]">
            <ZincButton onClick={() => onNotify('Dados da empresa salvos e auditados!', 'success')}>
              <Save className="w-4 h-4" />
              Salvar dados
            </ZincButton>
          </div>
        </ZincCard>
      )}

      {activeTab === 'Regras da locação' && (
        <ZincCard className="flex-1 min-h-0 p-4 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between shrink-0">
            <p className="text-[0.8rem] text-[#6B6A86]">
              Modelo oficial: <strong className="text-[#1E1B3A]">valor único por locação</strong> (sem cobrança por diária). Valores iniciais sugeridos — <span className="text-[#5B2FD8] font-semibold">ajuste ao seu negócio</span>.
            </p>
            <ZincStatusTag label="Editável por contrato" />
          </div>

          <div className="grid grid-cols-4 gap-3 flex-1 min-h-0 content-start">
            <ZincSelect
              label="Devolução sugerida"
              value={rentalRules.devolucaoModo}
              onChange={(e) =>
                setRentalRules({
                  devolucaoModo: e.target.value as typeof rentalRules.devolucaoModo,
                })
              }
              options={[
                { value: 'evento_mais_dias', label: 'Data do evento + N dias' },
                { value: 'dia_seguinte', label: 'Dia seguinte ao evento' },
                { value: 'retirada_mais_dias', label: 'Retirada + N dias' },
              ]}
            />
            <ZincInput
              label="Dias após evento (padrão)"
              type="number"
              value={rentalRules.devolucaoDiasPadrao}
              onChange={(e) => setRentalRules({ devolucaoDiasPadrao: Number(e.target.value) })}
            />
            <ZincInput
              label="Folga preparo (horas)"
              type="number"
              value={rentalRules.folgaPreparoHoras}
              onChange={(e) => setRentalRules({ folgaPreparoHoras: Number(e.target.value) })}
            />
            <ZincInput
              label="Higienização louça (h)"
              type="number"
              value={rentalRules.folgaHigienizacaoLoucaHoras}
              onChange={(e) =>
                setRentalRules({ folgaHigienizacaoLoucaHoras: Number(e.target.value) })
              }
            />
            <ZincInput
              label="Higienização têxtil (h)"
              type="number"
              value={rentalRules.folgaHigienizacaoTextilHoras}
              onChange={(e) =>
                setRentalRules({ folgaHigienizacaoTextilHoras: Number(e.target.value) })
              }
            />
            <ZincInput
              label="Sinal para confirmar (%)"
              type="number"
              value={rentalRules.sinalPercentPadrao}
              onChange={(e) => setRentalRules({ sinalPercentPadrao: Number(e.target.value) })}
            />
            <ZincSelect
              label="Vencimento do saldo"
              value={rentalRules.vencimentoSaldo}
              onChange={(e) =>
                setRentalRules({
                  vencimentoSaldo: e.target.value as typeof rentalRules.vencimentoSaldo,
                })
              }
              options={[
                { value: 'retirada', label: 'Na retirada / entrega' },
                { value: 'evento', label: 'No dia do evento' },
                { value: 'data_fixa', label: 'Data definida no contrato' },
              ]}
            />
            <ZincSelect
              label="Regra de atraso (sem diária)"
              value={rentalRules.atrasoTipo}
              onChange={(e) =>
                setRentalRules({
                  atrasoTipo: e.target.value as typeof rentalRules.atrasoTipo,
                })
              }
              options={[
                { value: 'valor_fixo_dia', label: 'Valor fixo por dia' },
                { value: 'percentual_dia', label: '% da locação por dia' },
                { value: 'valor_unico', label: 'Taxa única por atraso' },
              ]}
            />
            <ZincInput
              label="Carência de atraso (horas)"
              type="number"
              value={rentalRules.atrasoCarenciaHoras}
              onChange={(e) => setRentalRules({ atrasoCarenciaHoras: Number(e.target.value) })}
            />
            <ZincInput
              label="Teto de atraso (%)"
              type="number"
              value={rentalRules.atrasoTetoPercent}
              onChange={(e) => setRentalRules({ atrasoTetoPercent: Number(e.target.value) })}
            />
            <ZincInput
              label="Dias até não devolvida"
              type="number"
              value={rentalRules.diasNaoDevolvida}
              onChange={(e) => setRentalRules({ diasNaoDevolvida: Number(e.target.value) })}
            />
            <ZincInput
              label="Tolerância quebra louça (%)"
              type="number"
              value={rentalRules.toleranciaQuebraLoucaPercent}
              onChange={(e) =>
                setRentalRules({ toleranciaQuebraLoucaPercent: Number(e.target.value) })
              }
            />
            <ZincInput
              label="Fechamento quantidades (dias)"
              type="number"
              value={rentalRules.fechamentoQuantidadesDias}
              onChange={(e) =>
                setRentalRules({ fechamentoQuantidadesDias: Number(e.target.value) })
              }
            />
            <ZincInput
              label="Validade orçamento (dias)"
              type="number"
              value={rentalRules.validadeOrcamentoDias}
              onChange={(e) => setRentalRules({ validadeOrcamentoDias: Number(e.target.value) })}
            />
            <ZincInput
              label="Validade opção (horas)"
              type="number"
              value={rentalRules.validadeOpcaoHoras}
              onChange={(e) => setRentalRules({ validadeOpcaoHoras: Number(e.target.value) })}
            />
            <ZincInput
              label="Remarcações grátis"
              type="number"
              value={rentalRules.remarcacoesGratis}
              onChange={(e) => setRentalRules({ remarcacoesGratis: Number(e.target.value) })}
            />
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-[#F3F2FA] shrink-0">
            <span className="text-[0.72rem] text-[#6B6A86]">
              Cancelamento escalonado: {rentalRules.cancelamentoFaixa30DiasPercent}% (30d+) ·{' '}
              {rentalRules.cancelamentoFaixa15DiasPercent}% (15d) ·{' '}
              {rentalRules.cancelamentoFaixa7DiasPercent}% (&lt;7d)
            </span>
            <ZincButton
              size="sm"
              onClick={() => onNotify('Regras da locação salvas e auditadas!', 'success')}
            >
              <Save className="w-3.5 h-3.5" />
              Salvar regras
            </ZincButton>
          </div>
        </ZincCard>
      )}

      {activeTab === 'Modelos' && (
        <div className="flex-1 min-h-0 flex flex-col gap-3">
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setTemplateSection('contratos')}
              className={`px-3 py-1.5 rounded-xl text-[0.76rem] font-bold border cursor-pointer ${
                templateSection === 'contratos'
                  ? 'bg-[#5B2FD8] text-white border-[#5B2FD8]'
                  : 'bg-white text-[#4B4968] border-[#DEDBF0]'
              }`}
            >
              Contratos de locação (4 modelos)
            </button>
            <button
              type="button"
              onClick={() => setTemplateSection('outros')}
              className={`px-3 py-1.5 rounded-xl text-[0.76rem] font-bold border cursor-pointer ${
                templateSection === 'outros'
                  ? 'bg-[#5B2FD8] text-white border-[#5B2FD8]'
                  : 'bg-white text-[#4B4968] border-[#DEDBF0]'
              }`}
            >
              Orçamentos e WhatsApp
            </button>
          </div>

          {templateSection === 'contratos' ? (
            <ContractTemplatesManager onNotify={onNotify} />
          ) : (
            selectedTpl && (
              <div className="flex-1 min-h-0 grid grid-cols-[18rem_1fr] gap-4">
                <ZincCard className="p-3 flex flex-col gap-1.5">
                  {templates.map((tpl) => (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => setSelectedTplId(tpl.id)}
                      className={`text-left p-3 rounded-xl border transition-all cursor-pointer ${
                        tpl.id === selectedTpl.id
                          ? 'bg-[#EFEAFE] border-[#5B2FD8]'
                          : 'bg-white border-[#ECEAF7] hover:bg-[#FAF9FE]'
                      }`}
                    >
                      <p className="text-[0.8rem] font-bold text-[#1E1B3A]">{tpl.nome}</p>
                      <p className="text-[0.68rem] text-[#6B6A86] uppercase mt-0.5">
                        {tpl.tipo} · {tpl.versao}
                      </p>
                    </button>
                  ))}
                </ZincCard>

                <ZincCard className="p-4 flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-[0.94rem] font-bold text-[#1E1B3A]">{selectedTpl.nome}</h2>
                    <ZincStatusTag label="Variáveis: {{cliente.nome}}, {{valor_total}}" />
                  </div>
                  <textarea
                    value={selectedTpl.conteudo}
                    onChange={(e) => updateTemplate(selectedTpl.id, e.target.value)}
                    className="flex-1 min-h-0 w-full rounded-xl border border-[#DEDBF0] p-3 text-[0.82rem] text-[#1E1B3A] leading-relaxed resize-none focus:border-[#5B2FD8] focus:outline-none"
                  />
                  <div className="flex items-center justify-between">
                    <span className="text-[0.72rem] text-[#B45309] font-medium">
                      Modelo de partida. Revise com um advogado antes de usar contratos reais.
                    </span>
                    <ZincButton
                      size="sm"
                      onClick={() => onNotify('Modelo de documento atualizado!', 'success')}
                    >
                      Salvar modelo
                    </ZincButton>
                  </div>
                </ZincCard>
              </div>
            )
          )}
        </div>
      )}

      {activeTab === 'Auditoria' && (
        <ZincCard className="flex-1 min-h-0 flex flex-col p-4 gap-3">
          <div className="flex-1 min-h-0 divide-y divide-[#F3F2FA] border border-[#ECEAF7] rounded-xl overflow-hidden">
            {pagedAudit.map((entry) => (
              <div
                key={entry.id}
                className="grid grid-cols-[10rem_11rem_10rem_1fr] items-center px-4 py-2.5 text-[0.78rem]"
              >
                <span className="font-mono text-[0.7rem] text-[#6B6A86] zinc-tabular">
                  {new Date(entry.dataIso).toLocaleString('pt-BR')}
                </span>
                <span className="font-semibold text-[#1E1B3A] truncate pr-2">{entry.usuario}</span>
                <span className="text-[#5B2FD8] font-semibold truncate pr-2">{entry.acao}</span>
                <span className="text-[#6B6A86] truncate">{entry.detalhe}</span>
              </div>
            ))}
          </div>
          <ZincPagination
            page={auditPage}
            totalPages={auditTotalPages}
            totalItems={auditLogs.length}
            onChange={setAuditPage}
          />
        </ZincCard>
      )}

      {activeTab === 'Lixeira' && (
        <ZincCard className="flex-1 min-h-0 p-4 flex flex-col gap-3">
          <p className="text-[0.78rem] text-[#6B6A86]">
            Registros excluídos ficam guardados por 90 dias e podem ser restaurados a qualquer momento.
          </p>
          <div className="flex-1 min-h-0 divide-y divide-[#F3F2FA] border border-[#ECEAF7] rounded-xl overflow-hidden">
            {trashItems.length === 0 ? (
              <div className="h-full flex items-center justify-center text-[0.82rem] text-[#6B6A86]">
                A lixeira está vazia.
              </div>
            ) : (
              trashItems.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between px-4 py-3 text-[0.8rem]"
                >
                  <div>
                    <p className="font-semibold text-[#1E1B3A]">{item.nome}</p>
                    <p className="text-[0.7rem] text-[#6B6A86]">
                      Tabela: {item.tabela} · Excluído por {item.excluidoPor}
                    </p>
                  </div>
                  <ZincButton
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      restoreTrashItem(item.id);
                      onNotify(`"${item.nome}" restaurado com sucesso!`, 'success');
                    }}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Restaurar
                  </ZincButton>
                </div>
              ))
            )}
          </div>
        </ZincCard>
      )}

      {activeTab === 'Importar/Exportar' && (
        <ZincCard className="flex-1 min-h-0 p-6 flex flex-col items-center justify-center text-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-[#EFEAFE] text-[#5B2FD8] flex items-center justify-center">
            <Upload className="w-6 h-6" />
          </div>
          <h2 className="text-[1.05rem] font-bold text-[#1E1B3A]">
            Importar planilha antiga e exportar configurações
          </h2>
          <p className="text-[0.82rem] text-[#6B6A86] max-w-[34rem]">
            Você já pode exportar suas regras e dados da empresa em JSON. O assistente completo de importação de clientes e produtos por planilha será expandido nos Prompts 5 e 8.
          </p>
          <ZincButton onClick={handleExportJson}>
            <Download className="w-4 h-4" />
            Exportar configurações (JSON)
          </ZincButton>
        </ZincCard>
      )}

      {activeTab === 'Backup' && (
        <ZincCard className="flex-1 min-h-0 p-6 flex flex-col items-center justify-center text-center gap-2">
          <h2 className="text-[1.05rem] font-bold text-[#1E1B3A]">
            Backup e atualização assistida
          </h2>
          <p className="text-[0.82rem] text-[#6B6A86] max-w-[34rem]">
            Espaço reservado para backup automático diário, restauração em 1 clique e atualização assistida via GitHub (implementação completa no <strong>Prompt 21</strong>).
          </p>
        </ZincCard>
      )}
    </div>
  );
};
