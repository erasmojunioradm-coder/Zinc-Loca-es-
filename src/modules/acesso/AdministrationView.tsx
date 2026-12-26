import React, { useEffect, useState, useRef } from 'react';
import { CONFIG_EXPORT_FILENAME } from '../../config/storageKeys';
import {
  Building2,
  Download,
  RotateCcw,
  Save,
  Sparkles,
  Upload,
  Trash2,
  AlertTriangle,
  FileSpreadsheet,
  CheckCircle2,
  FileJson,
  Lock,
  RefreshCw,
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
import { useSensitivePermission } from './permissions';
import { ContractTemplatesManager } from '../contratos/ContractTemplatesManager';
import { BackupAndUpdatePanel } from '../backup/BackupAndUpdatePanel';
import {
  previewDemoCleanup,
  purgeAllDemoData,
  type DemoCleanupPreview,
} from './demoCleanup';
import { useCustomersStore } from '../clientes/customersStore';
import { useCatalogStore } from '../catalogo/catalogStore';
import { parseBRLToCents } from '../../shared/utils/money';
import { formatPixKeyForDisplay, validateAndNormalizePixKey } from '../../shared/utils/pix';
import { todayLocal } from '../../shared/utils/dates';
import { PixKeysManagerModal } from './PixKeysManagerModal';

const ADMIN_TABS = [
  'Empresa',
  'Regras da locação',
  'Modelos',
  'Auditoria',
  'Lixeira',
  'Importar/Exportar',
  'Backup',
];

function parseCsvLine(line: string, separator: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === separator && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export const AdministrationView: React.FC<{
  initialTab?: string;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ initialTab = 'Regras da locação', onNotify }) => {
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
    logAudit,
    persistNow,
  } = useAccessStore();
  const canEditRentalRules = useSensitivePermission('alterarRegrasLocacao');

  const [templateSection, setTemplateSection] = useState<'contratos' | 'outros'>('contratos');

  const [activeTab, setActiveTab] = useState(initialTab);
  const [selectedTplId, setSelectedTplId] = useState(templates[0]?.id ?? '');
  const [auditPage, setAuditPage] = useState(1);
  const [pixManagerOpen, setPixManagerOpen] = useState(false);

  // Estados de importação e limpeza de demonstração
  const [purgePreview, setPurgePreview] = useState<DemoCleanupPreview>(() => previewDemoCleanup());
  const hasDemo = purgePreview.total > 0;
  const [showPurgeConfirm, setShowPurgeConfirm] = useState(false);
  const [isPurging, setIsPurging] = useState(false);
  const [importType, setImportType] = useState<'clientes' | 'produtos'>('clientes');
  const [importStats, setImportStats] = useState<string | null>(null);
  const jsonInputRef = useRef<HTMLInputElement>(null);
  const sheetInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (activeTab === 'Importar/Exportar') {
      setPurgePreview(previewDemoCleanup());
    }
  }, [activeTab]);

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
    a.download = CONFIG_EXPORT_FILENAME;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onNotify('Dados da empresa e regras exportados em JSON!', 'success');
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const raw = evt.target?.result as string;
        const parsed = JSON.parse(raw) as unknown;
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          onNotify('Arquivo JSON inválido: esperado objeto de configurações.', 'warning');
          return;
        }
        const obj = parsed as Record<string, unknown>;
        let importedCount = 0;
        if (obj.company && typeof obj.company === 'object' && !Array.isArray(obj.company)) {
          const safeCompanyPatch: Record<string, unknown> = {};
          const rawCompany = obj.company as Record<string, unknown>;
          for (const key of Object.keys(company)) {
            if (key in rawCompany && typeof rawCompany[key] === typeof (company as unknown as Record<string, unknown>)[key]) {
              safeCompanyPatch[key] = rawCompany[key];
            }
          }
          if (Object.keys(safeCompanyPatch).length > 0) {
            setCompany(safeCompanyPatch as Partial<typeof company>);
            importedCount += 1;
          }
        }
        if (
          obj.rentalRules &&
          typeof obj.rentalRules === 'object' &&
          !Array.isArray(obj.rentalRules)
        ) {
          const safeRulesPatch: Record<string, unknown> = {};
          const rawRules = obj.rentalRules as Record<string, unknown>;
          for (const key of Object.keys(rentalRules)) {
            const val = rawRules[key];
            const expectedType = typeof (rentalRules as unknown as Record<string, unknown>)[key];
            if (
              key in rawRules &&
              typeof val === expectedType &&
              (expectedType !== 'number' || Number.isFinite(val))
            ) {
              safeRulesPatch[key] = val;
            }
          }
          if (Object.keys(safeRulesPatch).length > 0) {
            setRentalRules(safeRulesPatch as Partial<typeof rentalRules>);
            importedCount += 1;
          }
        }
        if (Array.isArray(obj.templates)) {
          for (const tpl of obj.templates) {
            if (
              tpl &&
              typeof tpl === 'object' &&
              typeof (tpl as { id?: unknown }).id === 'string' &&
              typeof (tpl as { conteudo?: unknown }).conteudo === 'string'
            ) {
              updateTemplate(
                (tpl as { id: string }).id,
                (tpl as { conteudo: string }).conteudo
              );
              importedCount += 1;
            }
          }
        }
        if (importedCount === 0) {
          onNotify('Nenhuma configuração válida encontrada no JSON.', 'warning');
          return;
        }
        logAudit('Administração', 'Importou configurações JSON', `${importedCount} bloco(s) atualizado(s).`);
        persistNow();
        onNotify('Configurações da empresa, regras e modelos importados com sucesso!', 'success');
      } catch {
        onNotify('Arquivo JSON inválido ou corrompido.', 'warning');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleImportSheet = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const raw = (evt.target?.result as string) || '';
        let count = 0;

        if (file.name.toLowerCase().endsWith('.json')) {
          const list = JSON.parse(raw);
          if (Array.isArray(list)) {
            if (importType === 'clientes') {
              const custStore = useCustomersStore.getState();
              for (const row of list) {
                if (row && typeof row === 'object' && !Array.isArray(row) && row.nome) {
                  custStore.saveCustomer({
                    tipo: row.tipo === 'PJ' ? 'PJ' : 'PF',
                    nome: String(row.nome).trim(),
                    documento: String(row.documento || '').trim(),
                    rg: String(row.rg || '').trim(),
                    dataNascimento: row.dataNascimento || null,
                    telefone: String(row.telefone || '').trim(),
                    email: String(row.email || '').trim(),
                    instagram: String(row.instagram || '').trim(),
                    origem: 'Outro',
                    observacoes: String(row.observacoes || 'Importado via arquivo'),
                    etiquetas: [],
                    enderecos: Array.isArray(row.enderecos) ? row.enderecos : [],
                    documentos: [],
                    autorizados: [],
                    locaisFrequentes: [],
                    preferenciasEstilo: '',
                    preferenciasCores: '',
                    restricoes: '',
                    clienteDeRisco: false,
                    riscoMotivo: '',
                    limiteCreditoCents: 0,
                    pendenciasAbertasCents: 0,
                    totalGastoCents: 0,
                    locacoesCount: 0,
                    ultimaLocacaoData: null,
                    historico: [],
                    lgpdConsentimento: true,
                    lgpdDataConsentimento: todayLocal(),
                    anonimizado: false,
                  });
                  count++;
                }
              }
            } else {
              const catStore = useCatalogStore.getState();
              for (const row of list) {
                if (row && typeof row === 'object' && !Array.isArray(row) && row.nome) {
                  const rawValor =
                    typeof row.valorLocacaoCents === 'number' && Number.isFinite(row.valorLocacaoCents)
                      ? row.valorLocacaoCents
                      : (parseBRLToCents(String(row.valor || row.preco || '0')) ?? 0);
                  const valorCents = Math.max(0, Math.round(rawValor));
                  const rawReposicao =
                    typeof row.valorReposicaoCents === 'number' && Number.isFinite(row.valorReposicaoCents)
                      ? row.valorReposicaoCents
                      : (parseBRLToCents(String(row.reposicao || '0')) ?? valorCents * 4);
                  const reposicaoCents = Math.max(0, Math.round(rawReposicao));
                  const rawQtd = Number(row.estoqueTotal ?? row.quantidade ?? 1);
                  const estoqueTotal = Math.max(1, Number.isFinite(rawQtd) ? Math.floor(rawQtd) : 1);
                  catStore.saveItem({
                    nome: String(row.nome).trim(),
                    codigo: '',
                    categoriaId: row.categoriaId || catStore.categories[0]?.id || 'cat-geral',
                    subcategoriaId: null,
                    descricao: String(row.descricao || 'Importado via arquivo'),
                    tipo: 'locacao',
                    unidade: row.unidade || 'UN',
                    status: 'ativo',
                    temas: [],
                    cores: [],
                    medidas: '',
                    pesoKg: null,
                    tags: [],
                    fotos: [],
                    valorLocacaoCents: valorCents,
                    precoVendaCents: 0,
                    valorReposicaoCents: reposicaoCents,
                    custoCompraCents: 0,
                    dataCompra: null,
                    descontosPorQtd: [],
                    sobConsulta: false,
                    estoqueTotal,
                    estoqueMinimo: 1,
                    localDeposito: 'Geral',
                    folgaHigienizacaoHoras: 0,
                    naturezaItem: 'duravel',
                    toleranciaQuebraPercent: 0,
                    variacoes: [],
                    controlePorPeca: false,
                    unidades: [],
                    modoCobrancaServico: 'fixo',
                    duracaoHorasPadrao: null,
                    valorPorKmCents: 0,
                    similaresIds: [],
                    movimentacoes: [],
                    demonstracao: false,
                  });
                  count++;
                }
              }
            }
          }
        } else {
          const lines = raw.split(/\r?\n/).filter((l) => l.trim().length > 0);
          if (lines.length > 1) {
            const separator = lines[0].includes(';') ? ';' : ',';
            const headers = parseCsvLine(lines[0].replace(/^\uFEFF/, ''), separator).map((h) =>
              h.toLowerCase()
            );
            const dataRows = lines.slice(1);

            if (importType === 'clientes') {
              const custStore = useCustomersStore.getState();
              for (const line of dataRows) {
                const cols = parseCsvLine(line, separator);
                const rowObj: Record<string, string> = {};
                headers.forEach((h, i) => {
                  rowObj[h] = cols[i] || '';
                });

                const nome = rowObj['nome'] || rowObj['cliente'] || cols[0];
                if (nome && nome.toLowerCase() !== 'nome') {
                  custStore.saveCustomer({
                    tipo: 'PF',
                    nome,
                    documento: rowObj['documento'] || rowObj['cpf'] || rowObj['cnpj'] || '',
                    rg: '',
                    dataNascimento: null,
                    telefone: rowObj['telefone'] || rowObj['whatsapp'] || rowObj['celular'] || '',
                    email: rowObj['email'] || '',
                    instagram: rowObj['instagram'] || '',
                    origem: 'Outro',
                    observacoes: 'Importado via planilha de clientes',
                    etiquetas: [],
                    enderecos: rowObj['endereco']
                      ? [
                          {
                            id: `end-${Date.now()}-${count}`,
                            tipo: 'residencia',
                            apelido: 'Principal',
                            cep: rowObj['cep'] || '',
                            logradouro: rowObj['endereco'],
                            numero: rowObj['numero'] || 'S/N',
                            complemento: rowObj['complemento'] || '',
                            bairro: rowObj['bairro'] || '',
                            cidade: rowObj['cidade'] || '',
                            uf: 'SP',
                            pontoReferencia: '',
                            linkMapa: '',
                          },
                        ]
                      : [],
                    documentos: [],
                    autorizados: [],
                    locaisFrequentes: [],
                    preferenciasEstilo: '',
                    preferenciasCores: '',
                    restricoes: '',
                    clienteDeRisco: false,
                    riscoMotivo: '',
                    limiteCreditoCents: 0,
                    pendenciasAbertasCents: 0,
                    totalGastoCents: 0,
                    locacoesCount: 0,
                    ultimaLocacaoData: null,
                    historico: [],
                    lgpdConsentimento: true,
                    lgpdDataConsentimento: todayLocal(),
                    anonimizado: false,
                  });
                  count++;
                }
              }
            } else {
              const catStore = useCatalogStore.getState();
              for (const line of dataRows) {
                const cols = parseCsvLine(line, separator);
                const rowObj: Record<string, string> = {};
                headers.forEach((h, i) => {
                  rowObj[h] = cols[i] || '';
                });

                const nome = rowObj['nome'] || rowObj['produto'] || cols[0];
                if (nome && nome.toLowerCase() !== 'nome') {
                  const valorStr = rowObj['preco'] || rowObj['valor'] || rowObj['locacao'] || cols[1] || '0';
                  const valorCents = Math.max(0, parseBRLToCents(valorStr) ?? 0);
                  const reposicaoStr = rowObj['reposicao'] || cols[2] || '';
                  const reposicaoCents = Math.max(0, parseBRLToCents(reposicaoStr) ?? valorCents * 4);
                  const qtd = Math.max(1, parseInt(rowObj['quantidade'] || rowObj['qtd'] || cols[3] || '1', 10) || 1);

                  catStore.saveItem({
                    nome,
                    codigo: '',
                    categoriaId: catStore.categories[0]?.id || 'cat-geral',
                    subcategoriaId: null,
                    descricao: rowObj['descricao'] || 'Importado via planilha',
                    tipo: 'locacao',
                    unidade: 'UN',
                    status: 'ativo',
                    temas: [],
                    cores: [],
                    medidas: '',
                    pesoKg: null,
                    tags: [],
                    fotos: [],
                    valorLocacaoCents: valorCents,
                    precoVendaCents: 0,
                    valorReposicaoCents: reposicaoCents,
                    custoCompraCents: 0,
                    dataCompra: null,
                    descontosPorQtd: [],
                    sobConsulta: false,
                    estoqueTotal: qtd,
                    estoqueMinimo: 1,
                    localDeposito: 'Geral',
                    folgaHigienizacaoHoras: 0,
                    naturezaItem: 'duravel',
                    toleranciaQuebraPercent: 0,
                    variacoes: [],
                    controlePorPeca: false,
                    unidades: [],
                    modoCobrancaServico: 'fixo',
                    duracaoHorasPadrao: null,
                    valorPorKmCents: 0,
                    similaresIds: [],
                    movimentacoes: [],
                    demonstracao: false,
                  });
                  count++;
                }
              }
            }
          }
        }

        if (count === 0) {
          setImportStats('Nenhum registro válido encontrado no arquivo.');
          onNotify('Nenhum registro válido encontrado para importar.', 'warning');
          return;
        }
        logAudit('Administração', 'Importou planilha/JSON', `${count} registro(s) em ${importType}.`);
        setImportStats(`${count} registro(s) importado(s) com sucesso em ${importType}!`);
        onNotify(`${count} ${importType} importados com sucesso!`, 'success');
      } catch {
        onNotify('Falha ao processar arquivo. Verifique o formato CSV ou JSON.', 'warning');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleConfirmPurge = async () => {
    setIsPurging(true);
    try {
      const res = await purgeAllDemoData();
      setPurgePreview(previewDemoCleanup());
      setShowPurgeConfirm(false);
      onNotify(
        `Limpeza concluída com backup prévio! Removidos: ${res.clientesRemovidos} clientes, ${res.produtosRemovidos} produtos, ${res.locacoesRemovidas} locações, ${res.orcamentosRemovidos} orçamentos e ${res.financeiroRemovidos} lançamentos de exemplo. Dados reais foram preservados.`,
        'success'
      );
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Erro ao limpar dados de demonstração. Nenhum registro foi removido.';
      onNotify(msg, 'warning');
    } finally {
      setIsPurging(false);
    }
  };

  return (
    <div className="w-full h-full flex flex-col gap-4 p-[1.25rem] min-h-0 overflow-hidden bg-[#F1F5FC]">
      <div className="flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-11 h-11 rounded-2xl bg-[#E8EEFC] border border-[#CFDCF8] flex items-center justify-center shrink-0">
            <Building2 className="w-5 h-5 text-[#163BB8]" />
          </div>
          <div className="min-w-0">
            <h1 className="text-[1.25rem] font-bold text-[#0E1A3B] truncate">Administração</h1>
            <p className="text-[0.8rem] text-[#526082] truncate">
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
            <ZincInput
              label="Endereço completo"
              value={company.endereco}
              onChange={(e) => setCompany({ endereco: e.target.value })}
            />
            <ZincInput
              label="Cidade (para Pix)"
              placeholder="Ex.: Sua cidade"
              value={company.cidade ?? ''}
              onChange={(e) => setCompany({ cidade: e.target.value })}
            />
            <div className="col-span-3 rounded-2xl bg-[#F5F8FE] border border-[#CED8EC] p-3.5 flex items-center justify-between gap-4">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <h4 className="text-[0.84rem] font-bold text-[#0E1A3B]">Chaves Pix de Cobrança</h4>
                  <span className="text-[0.68rem] font-bold text-[#163BB8] bg-[#E8EEFC] px-2 py-0.5 rounded-full border border-[#CED8EC]">
                    {company.chavesPix?.length || (company.chavePix ? 1 : 0)} cadastrada(s)
                  </span>
                </div>
                {company.chavePix.trim() ? (
                  (() => {
                    const principal = company.chavesPix?.find((k) => k.principal) ?? company.chavesPix?.[0];
                    const res = validateAndNormalizePixKey(company.chavePix);
                    return (
                      <div className="flex items-center gap-2 mt-1 text-[0.73rem] text-[#15803D]">
                        <span className="font-bold">Principal:</span>
                        <span>
                          {principal?.descricao || 'Padrão'} ·{' '}
                          <strong className="font-mono">
                            {principal
                              ? formatPixKeyForDisplay(principal.tipo, principal.chave)
                              : res.valid
                              ? formatPixKeyForDisplay(res.type, res.normalized)
                              : company.chavePix}
                          </strong>
                        </span>
                      </div>
                    );
                  })()
                ) : (
                  <p className="text-[0.72rem] text-[#92400E] mt-0.5">
                    Nenhuma chave Pix cadastrada. Códigos Pix ficarão bloqueados em locações, orçamentos e PDV.
                  </p>
                )}
              </div>

              <ZincButton size="sm" onClick={() => setPixManagerOpen(true)}>
                Gerenciar Chaves Pix
              </ZincButton>
            </div>
          </div>
          <div className="flex justify-end pt-2 border-t border-[#F1F5FC]">
            <ZincButton
              onClick={() => {
                persistNow();
                logAudit('Administração', 'Salvou dados da empresa', company.nomeFantasia);
                onNotify('Dados da empresa salvos e auditados!', 'success');
              }}
            >
              <Save className="w-4 h-4" />
              Salvar dados
            </ZincButton>
          </div>
        </ZincCard>
      )}

      <PixKeysManagerModal
        open={pixManagerOpen}
        onClose={() => setPixManagerOpen(false)}
        onNotify={onNotify}
      />

      {activeTab === 'Regras da locação' && (
        <ZincCard className="flex-1 min-h-0 p-4 flex flex-col justify-between gap-3">
          <div className="flex items-center justify-between shrink-0">
            <p className="text-[0.8rem] text-[#526082]">
              Modelo oficial: <strong className="text-[#0E1A3B]">valor único por locação</strong> (sem cobrança por diária). Valores iniciais sugeridos — <span className="text-[#163BB8] font-semibold">ajuste ao seu negócio</span>.
            </p>
            <ZincStatusTag
              label={canEditRentalRules ? 'Editável por contrato' : 'Somente leitura'}
              bg={canEditRentalRules ? undefined : '#FEF3C7'}
              color={canEditRentalRules ? undefined : '#92400E'}
            />
          </div>

          {!canEditRentalRules && (
            <div className="rounded-xl border border-[#FDE68A] bg-[#FEF3C7] px-3 py-2 text-[0.74rem] text-[#92400E] flex items-center gap-2 shrink-0">
              <Lock className="w-4 h-4 shrink-0" />
              <span>Seu perfil possui acesso somente leitura. Apenas perfis autorizados podem alterar as regras da locação.</span>
            </div>
          )}

          <div className="grid grid-cols-4 gap-3 flex-1 min-h-0 content-start">
            <ZincSelect
              label="Devolução sugerida"
              disabled={!canEditRentalRules}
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
              disabled={!canEditRentalRules}
              value={rentalRules.devolucaoDiasPadrao}
              onChange={(e) => setRentalRules({ devolucaoDiasPadrao: Number(e.target.value) })}
            />
            <ZincInput
              label="Folga preparo (horas)"
              type="number"
              disabled={!canEditRentalRules}
              value={rentalRules.folgaPreparoHoras}
              onChange={(e) => setRentalRules({ folgaPreparoHoras: Number(e.target.value) })}
            />
            <ZincInput
              label="Higienização louça (h)"
              type="number"
              disabled={!canEditRentalRules}
              value={rentalRules.folgaHigienizacaoLoucaHoras}
              onChange={(e) =>
                setRentalRules({ folgaHigienizacaoLoucaHoras: Number(e.target.value) })
              }
            />
            <ZincInput
              label="Higienização têxtil (h)"
              type="number"
              disabled={!canEditRentalRules}
              value={rentalRules.folgaHigienizacaoTextilHoras}
              onChange={(e) =>
                setRentalRules({ folgaHigienizacaoTextilHoras: Number(e.target.value) })
              }
            />
            <ZincInput
              label="Sinal para confirmar (%)"
              type="number"
              disabled={!canEditRentalRules}
              value={rentalRules.sinalPercentPadrao}
              onChange={(e) => setRentalRules({ sinalPercentPadrao: Number(e.target.value) })}
            />
            <ZincSelect
              label="Vencimento do saldo"
              disabled={!canEditRentalRules}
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
              disabled={!canEditRentalRules}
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
              disabled={!canEditRentalRules}
              value={rentalRules.atrasoCarenciaHoras}
              onChange={(e) => setRentalRules({ atrasoCarenciaHoras: Number(e.target.value) })}
            />
            <ZincInput
              label="Teto de atraso (%)"
              type="number"
              disabled={!canEditRentalRules}
              value={rentalRules.atrasoTetoPercent}
              onChange={(e) => setRentalRules({ atrasoTetoPercent: Number(e.target.value) })}
            />
            <ZincInput
              label="Dias até não devolvida"
              type="number"
              disabled={!canEditRentalRules}
              value={rentalRules.diasNaoDevolvida}
              onChange={(e) => setRentalRules({ diasNaoDevolvida: Number(e.target.value) })}
            />
            <ZincInput
              label="Tolerância quebra louça (%)"
              type="number"
              disabled={!canEditRentalRules}
              value={rentalRules.toleranciaQuebraLoucaPercent}
              onChange={(e) =>
                setRentalRules({ toleranciaQuebraLoucaPercent: Number(e.target.value) })
              }
            />
            <ZincInput
              label="Fechamento quantidades (dias)"
              type="number"
              disabled={!canEditRentalRules}
              value={rentalRules.fechamentoQuantidadesDias}
              onChange={(e) =>
                setRentalRules({ fechamentoQuantidadesDias: Number(e.target.value) })
              }
            />
            <ZincInput
              label="Validade orçamento (dias)"
              type="number"
              disabled={!canEditRentalRules}
              value={rentalRules.validadeOrcamentoDias}
              onChange={(e) => setRentalRules({ validadeOrcamentoDias: Number(e.target.value) })}
            />
            <ZincInput
              label="Validade opção (horas)"
              type="number"
              disabled={!canEditRentalRules}
              value={rentalRules.validadeOpcaoHoras}
              onChange={(e) => setRentalRules({ validadeOpcaoHoras: Number(e.target.value) })}
            />
            <ZincInput
              label="Remarcações grátis"
              type="number"
              disabled={!canEditRentalRules}
              value={rentalRules.remarcacoesGratis}
              onChange={(e) => setRentalRules({ remarcacoesGratis: Number(e.target.value) })}
            />
            <ZincSelect
              label="Caução automática"
              disabled={!canEditRentalRules}
              value={rentalRules.caucaoAtiva ? 'sim' : 'nao'}
              onChange={(e) => setRentalRules({ caucaoAtiva: e.target.value === 'sim' })}
              options={[
                { value: 'sim', label: 'Ativa (sugerir na locação)' },
                { value: 'nao', label: 'Desativada (opcional)' },
              ]}
            />
            <ZincInput
              label="Caução sugerida (%)"
              type="number"
              min={0}
              max={100}
              disabled={!canEditRentalRules || !rentalRules.caucaoAtiva}
              value={rentalRules.caucaoPercent}
              onChange={(e) =>
                setRentalRules({
                  caucaoPercent: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                })
              }
            />
          </div>

          <div className="flex items-center justify-between pt-2 border-t border-[#F1F5FC] shrink-0">
            <span className="text-[0.72rem] text-[#526082]">
              Cancelamento escalonado: {rentalRules.cancelamentoFaixa30DiasPercent}% (30d+) ·{' '}
              {rentalRules.cancelamentoFaixa15DiasPercent}% (15d) ·{' '}
              {rentalRules.cancelamentoFaixa7DiasPercent}% (&lt;7d)
            </span>
            <ZincButton
              size="sm"
              disabled={!canEditRentalRules}
              onClick={() => {
                if (!canEditRentalRules) {
                  onNotify('Seu perfil não possui permissão para alterar as regras da locação.', 'warning');
                  return;
                }
                persistNow();
                logAudit(
                  'Regras da locação',
                  'Salvou regras',
                  `Devolução +${rentalRules.devolucaoDiasPadrao}d · Sinal ${rentalRules.sinalPercentPadrao}%`
                );
                onNotify('Regras da locação salvas e auditadas!', 'success');
              }}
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
                  ? 'bg-[#163BB8] text-white border-[#163BB8]'
                  : 'bg-white text-[#2E3D66] border-[#CED8EC]'
              }`}
            >
              Contratos de locação (4 modelos)
            </button>
            <button
              type="button"
              onClick={() => setTemplateSection('outros')}
              className={`px-3 py-1.5 rounded-xl text-[0.76rem] font-bold border cursor-pointer ${
                templateSection === 'outros'
                  ? 'bg-[#163BB8] text-white border-[#163BB8]'
                  : 'bg-white text-[#2E3D66] border-[#CED8EC]'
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
                          ? 'bg-[#E8EEFC] border-[#163BB8]'
                          : 'bg-white border-[#DCE3F2] hover:bg-[#F5F8FE]'
                      }`}
                    >
                      <p className="text-[0.8rem] font-bold text-[#0E1A3B]">{tpl.nome}</p>
                      <p className="text-[0.68rem] text-[#526082] uppercase mt-0.5">
                        {tpl.tipo} · {tpl.versao}
                      </p>
                    </button>
                  ))}
                </ZincCard>

                <ZincCard className="p-4 flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-[0.94rem] font-bold text-[#0E1A3B]">{selectedTpl.nome}</h2>
                    <ZincStatusTag label="Variáveis: {{cliente.nome}}, {{valor_total}}" />
                  </div>
                  <textarea
                    value={selectedTpl.conteudo}
                    onChange={(e) => updateTemplate(selectedTpl.id, e.target.value)}
                    className="flex-1 min-h-0 w-full rounded-xl border border-[#CED8EC] p-3 text-[0.82rem] text-[#0E1A3B] leading-relaxed resize-none focus:border-[#163BB8] focus:outline-none"
                  />
                  <div className="flex items-center justify-between">
                    <span className="text-[0.72rem] text-[#B45309] font-medium">
                      Modelo de partida. Revise com um advogado antes de usar contratos reais.
                    </span>
                    <ZincButton
                      size="sm"
                      onClick={() => {
                        persistNow();
                        logAudit('Modelos', 'Salvou modelo de documento', selectedTpl.nome);
                        onNotify('Modelo de documento atualizado!', 'success');
                      }}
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
          <div className="flex-1 min-h-0 divide-y divide-[#F1F5FC] border border-[#DCE3F2] rounded-xl overflow-hidden">
            {pagedAudit.map((entry) => (
              <div
                key={entry.id}
                className="grid grid-cols-[10rem_11rem_10rem_1fr] items-center px-4 py-2.5 text-[0.78rem]"
              >
                <span className="font-mono text-[0.7rem] text-[#526082] zinc-tabular">
                  {new Date(entry.dataIso).toLocaleString('pt-BR')}
                </span>
                <span className="font-semibold text-[#0E1A3B] truncate pr-2">{entry.usuario}</span>
                <span className="text-[#163BB8] font-semibold truncate pr-2">{entry.acao}</span>
                <span className="text-[#526082] truncate">{entry.detalhe}</span>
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
          <p className="text-[0.78rem] text-[#526082]">
            Registros excluídos ficam guardados por 90 dias e podem ser restaurados a qualquer momento.
          </p>
          <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-[#F1F5FC] border border-[#DCE3F2] rounded-xl">
            {trashItems.length === 0 ? (
              <div className="h-full flex items-center justify-center text-[0.82rem] text-[#526082]">
                A lixeira está vazia.
              </div>
            ) : (
              trashItems.map((item) => {
                const hasSnapshot =
                  item.registroCompleto !== undefined && item.registroCompleto !== null;
                return (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 px-4 py-3 text-[0.8rem]"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-[#0E1A3B] truncate">{item.nome}</p>
                      <p className="text-[0.7rem] text-[#526082]">
                        Tabela: {item.tabela} · Excluído por {item.excluidoPor}
                        {!hasSnapshot && ' · Sem registro completo (item antigo)'}
                      </p>
                    </div>
                    <ZincButton
                      size="sm"
                      variant="secondary"
                      className="shrink-0"
                      onClick={() => {
                        const res = restoreTrashItem(item.id);
                        if (!res.ok) {
                          onNotify(
                            res.error ??
                              `Não foi possível restaurar "${item.nome}". Item mantido na lixeira.`,
                            'warning'
                          );
                          return;
                        }
                        onNotify(`"${item.nome}" restaurado com sucesso!`, 'success');
                      }}
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Restaurar
                    </ZincButton>
                  </div>
                );
              })
            )}
          </div>
        </ZincCard>
      )}

      {activeTab === 'Importar/Exportar' && (
        <div className="flex-1 min-h-0 overflow-y-auto pr-1 flex flex-col gap-4">
          {/* 1. Limpar Dados de Demonstração (Começar do Zero) */}
          <ZincCard className="p-5 flex flex-col gap-3.5 border-l-4 border-l-[#D97706]">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-[#FEF3C7] text-[#D97706] flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-[0.95rem] font-bold text-[#0E1A3B]">
                    Limpeza de Demonstração (Começar do Zero)
                  </h3>
                  <p className="text-[0.76rem] text-[#526082]">
                    Purga todos os cadastros e registros fictícios de teste, deixando o sistema 100% pronto para uso real da sua empresa.
                  </p>
                </div>
              </div>
              <ZincStatusTag
                label={hasDemo ? 'Dados de teste ativos' : 'Base limpa (Produção)'}
                bg={hasDemo ? '#FEF3C7' : '#DCFCE7'}
                color={hasDemo ? '#B45309' : '#15803D'}
              />
            </div>

            <div className="bg-[#F5F8FE] border border-[#DCE3F2] rounded-xl p-3.5 text-[0.78rem] text-[#2E3D66] leading-relaxed flex flex-col gap-1.5">
              <p>
                Ao clicar em <strong>"Limpar dados de demonstração"</strong>, um backup completo será gerado automaticamente e somente os registros comprovadamente de exemplo serão removidos.
              </p>
              <p className="text-[#526082]">
                <strong className="text-[#0E1A3B]">O que é preservado com total segurança:</strong> seus orçamentos, vendas e caixa do PDV, lançamentos financeiros, compras, logística, checklists, fechamentos contábeis, histórico do WhatsApp, modelos de contrato, dados da empresa e usuário administrador atual.
              </p>
            </div>

            {showPurgeConfirm ? (
              <div className="bg-[#FEF2F2] border border-[#FCA5A5] rounded-xl p-4 flex flex-col gap-3">
                <div className="flex items-center gap-2 text-[#991B1B] text-[0.84rem] font-bold">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>
                    {purgePreview.total > 0
                      ? `Confirmação obrigatória: ${purgePreview.total} registro(s) de exemplo serão removidos`
                      : 'Nenhum registro de exemplo encontrado para remover'}
                  </span>
                </div>
                {purgePreview.items.length > 0 ? (
                  <div className="bg-white/80 border border-[#FECACA] rounded-lg p-3 grid grid-cols-2 gap-x-4 gap-y-1 text-[0.75rem] text-[#7F1D1D]">
                    {purgePreview.items.map((item) => (
                      <div key={item.label} className="flex items-center justify-between gap-2">
                        <span className="truncate">{item.label}</span>
                        <strong className="tabular-nums shrink-0">{item.count}</strong>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-[0.76rem] text-[#7F1D1D]">
                    Todos os registros atuais foram preservados por não serem de demonstração.
                  </p>
                )}
                <p className="text-[0.74rem] text-[#7F1D1D]">
                  Um backup automático será criado antes da remoção. Se o backup falhar, nenhum dado será apagado.
                </p>
                <div className="flex items-center gap-2 justify-end">
                  <ZincButton
                    size="sm"
                    variant="outline"
                    onClick={() => setShowPurgeConfirm(false)}
                    disabled={isPurging}
                  >
                    Cancelar
                  </ZincButton>
                  <ZincButton
                    size="sm"
                    variant="danger"
                    onClick={handleConfirmPurge}
                    disabled={isPurging || purgePreview.total === 0}
                  >
                    {isPurging ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        Gerando backup e limpando...
                      </>
                    ) : (
                      <>
                        <Trash2 className="w-3.5 h-3.5" />
                        Sim, limpar dados de demonstração
                      </>
                    )}
                  </ZincButton>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-between pt-1">
                <span className="text-[0.72rem] text-[#526082]">
                  {hasDemo
                    ? `${purgePreview.total} registro(s) de exemplo prontos para revisão e limpeza.`
                    : 'Nenhum registro de exemplo pendente.'}
                </span>
                <ZincButton
                  size="sm"
                  variant={hasDemo ? 'danger' : 'outline'}
                  onClick={() => {
                    setPurgePreview(previewDemoCleanup());
                    setShowPurgeConfirm(true);
                  }}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Limpar dados de demonstração
                </ZincButton>
              </div>
            )}
          </ZincCard>

          {/* 2. Importação e Exportação de Configurações */}
          <div className="grid grid-cols-2 gap-4">
            <ZincCard className="p-4 flex flex-col justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#E8EEFC] text-[#163BB8] flex items-center justify-center shrink-0">
                  <FileJson className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-[0.88rem] font-bold text-[#0E1A3B]">
                    Configurações da Empresa (JSON)
                  </h3>
                  <p className="text-[0.74rem] text-[#526082]">
                    Exportar ou restaurar regras de locação, dados cadastrais e modelos.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 pt-2 border-t border-[#F1F5FC]">
                <ZincButton size="sm" variant="outline" onClick={handleExportJson}>
                  <Download className="w-3.5 h-3.5" />
                  Exportar JSON
                </ZincButton>
                <input
                  type="file"
                  ref={jsonInputRef}
                  accept=".json,application/json"
                  className="hidden"
                  onChange={handleImportJson}
                />
                <ZincButton
                  size="sm"
                  variant="secondary"
                  onClick={() => jsonInputRef.current?.click()}
                >
                  <Upload className="w-3.5 h-3.5" />
                  Restaurar JSON
                </ZincButton>
              </div>
            </ZincCard>

            {/* 3. Importador Rápido de Planilha (Clientes ou Produtos) */}
            <ZincCard className="p-4 flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#DCFCE7] text-[#15803D] flex items-center justify-center shrink-0">
                    <FileSpreadsheet className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-[0.88rem] font-bold text-[#0E1A3B]">
                      Importar Planilha (CSV ou JSON)
                    </h3>
                    <p className="text-[0.74rem] text-[#526082]">
                      Migre facilmente seu histórico de clientes ou produtos de outros sistemas.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1 bg-[#F1F5FC] p-1 rounded-lg">
                  <button
                    type="button"
                    onClick={() => setImportType('clientes')}
                    className={`px-2 py-0.5 rounded text-[0.7rem] font-bold cursor-pointer ${
                      importType === 'clientes'
                        ? 'bg-[#163BB8] text-white shadow-xs'
                        : 'text-[#526082]'
                    }`}
                  >
                    Clientes
                  </button>
                  <button
                    type="button"
                    onClick={() => setImportType('produtos')}
                    className={`px-2 py-0.5 rounded text-[0.7rem] font-bold cursor-pointer ${
                      importType === 'produtos'
                        ? 'bg-[#163BB8] text-white shadow-xs'
                        : 'text-[#526082]'
                    }`}
                  >
                    Produtos
                  </button>
                </div>
              </div>

              {importStats && (
                <div className="flex items-center gap-2 text-[0.74rem] text-[#15803D] bg-[#F0FDF4] border border-[#BBF7D0] p-2 rounded-lg">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>{importStats}</span>
                </div>
              )}

              <div className="flex items-center justify-between pt-2 border-t border-[#F1F5FC]">
                <span className="text-[0.7rem] text-[#526082]">
                  {importType === 'clientes'
                    ? 'Colunas: Nome, Telefone, Email, Documento, Endereço'
                    : 'Colunas: Nome, Preço, Reposição, Quantidade'}
                </span>
                <input
                  type="file"
                  ref={sheetInputRef}
                  accept=".csv,.txt,.json"
                  className="hidden"
                  onChange={handleImportSheet}
                />
                <ZincButton
                  size="sm"
                  variant="primary"
                  onClick={() => sheetInputRef.current?.click()}
                >
                  <Upload className="w-3.5 h-3.5" />
                  Carregar arquivo ({importType})
                </ZincButton>
              </div>
            </ZincCard>
          </div>
        </div>
      )}

      {activeTab === 'Backup' && <BackupAndUpdatePanel mode="admin" onNotify={onNotify} />}
    </div>
  );
};
