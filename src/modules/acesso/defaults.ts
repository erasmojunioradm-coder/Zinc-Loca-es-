import type { NavRouteId } from '../../design/tokens';
import type {
  CompanyInfo,
  DocumentTemplate,
  RentalRules,
  RoleDefinition,
  RoleId,
} from './types';

const ALL_ROUTES: NavRouteId[] = [
  'painel',
  'agenda',
  'locacao',
  'orcamentos',
  'calculadora',
  'pdv',
  'clientes',
  'whatsapp',
  'etapas',
  'checklists',
  'estoque',
  'produtos',
  'kits',
  'galeria',
  'vitrine',
  'financeiro',
  'relatorios',
  'equipe',
  'administracao',
  'configuracoes',
];

const ALL_CRUD = ['ver', 'criar', 'editar', 'excluir', 'exportar'] as const;

function buildAdminModules() {
  const map: RoleDefinition['modules'] = {};
  for (const r of ALL_ROUTES) map[r] = [...ALL_CRUD];
  return map;
}

export const DEFAULT_ROLES: RoleDefinition[] = [
  {
    id: 'admin',
    name: 'Administrador',
    description: 'Acesso total ao sistema, finanças, equipe e regras da locação.',
    modules: buildAdminModules(),
    sensitive: {
      maxDescontoPercent: 100,
      alterarDevolucaoSugerida: true,
      liberarRetiradaSemSinal: true,
      aprovarAditivo: true,
      cancelarContratoAssinado: true,
      perdoarAtrasoOuDano: true,
      ajustarEstoque: true,
      verCustosELucro: true,
      verFinanceiro: true,
      fecharCaixa: true,
      alterarRegrasLocacao: true,
    },
  },
  {
    id: 'gerente',
    name: 'Gerente',
    description: 'Gestão diária da locadora, equipe operacional e relatórios.',
    modules: {
      painel: ['ver'],
      agenda: ['ver', 'criar', 'editar'],
      locacao: ['ver', 'criar', 'editar', 'exportar'],
      orcamentos: ['ver', 'criar', 'editar', 'exportar'],
      calculadora: ['ver', 'criar', 'editar', 'exportar'],
      pdv: ['ver', 'criar', 'editar'],
      clientes: ['ver', 'criar', 'editar', 'exportar'],
      whatsapp: ['ver', 'criar', 'editar'],
      etapas: ['ver', 'criar', 'editar'],
      checklists: ['ver', 'criar', 'editar', 'exportar'],
      estoque: ['ver', 'criar', 'editar', 'exportar'],
      produtos: ['ver', 'criar', 'editar'],
      kits: ['ver', 'criar', 'editar'],
      galeria: ['ver', 'criar', 'editar'],
      vitrine: ['ver', 'editar'],
      financeiro: ['ver', 'exportar'],
      relatorios: ['ver', 'exportar'],
      equipe: ['ver'],
      administracao: ['ver'],
      configuracoes: ['ver'],
    },
    sensitive: {
      maxDescontoPercent: 15,
      alterarDevolucaoSugerida: true,
      liberarRetiradaSemSinal: true,
      aprovarAditivo: true,
      cancelarContratoAssinado: false,
      perdoarAtrasoOuDano: true,
      ajustarEstoque: true,
      verCustosELucro: true,
      verFinanceiro: true,
      fecharCaixa: true,
      alterarRegrasLocacao: false,
    },
  },
  {
    id: 'atendimento',
    name: 'Atendimento/Vendas',
    description: 'Foco em orçamentos, locações, clientes, WhatsApp e PDV.',
    modules: {
      painel: ['ver'],
      agenda: ['ver'],
      locacao: ['ver', 'criar', 'editar'],
      orcamentos: ['ver', 'criar', 'editar'],
      calculadora: ['ver', 'criar', 'editar', 'exportar'],
      pdv: ['ver', 'criar'],
      clientes: ['ver', 'criar', 'editar'],
      whatsapp: ['ver', 'criar', 'editar'],
      checklists: ['ver', 'criar', 'editar', 'exportar'],
      produtos: ['ver'],
      kits: ['ver'],
      galeria: ['ver'],
    },
    sensitive: {
      maxDescontoPercent: 5,
      alterarDevolucaoSugerida: false,
      liberarRetiradaSemSinal: false,
      aprovarAditivo: false,
      cancelarContratoAssinado: false,
      perdoarAtrasoOuDano: false,
      ajustarEstoque: false,
      verCustosELucro: false,
      verFinanceiro: false,
      fecharCaixa: false,
      alterarRegrasLocacao: false,
    },
  },
  {
    id: 'operacao',
    name: 'Operação/Estoquista',
    description: 'Separação, conferência, estoque, higienização e etapas do dia.',
    modules: {
      painel: ['ver'],
      agenda: ['ver'],
      etapas: ['ver', 'editar'],
      checklists: ['ver', 'editar'],
      estoque: ['ver', 'criar', 'editar'],
      produtos: ['ver'],
      kits: ['ver'],
      galeria: ['ver'],
    },
    sensitive: {
      maxDescontoPercent: 0,
      alterarDevolucaoSugerida: false,
      liberarRetiradaSemSinal: false,
      aprovarAditivo: false,
      cancelarContratoAssinado: false,
      perdoarAtrasoOuDano: false,
      ajustarEstoque: true,
      verCustosELucro: false,
      verFinanceiro: false,
      fecharCaixa: false,
      alterarRegrasLocacao: false,
    },
  },
  {
    id: 'motorista',
    name: 'Motorista/Entregador',
    description: 'Visualização da agenda de entregas, coletas e etapas do dia.',
    modules: {
      painel: ['ver'],
      agenda: ['ver'],
      etapas: ['ver', 'editar'],
      checklists: ['ver', 'editar'],
    },
    sensitive: {
      maxDescontoPercent: 0,
      alterarDevolucaoSugerida: false,
      liberarRetiradaSemSinal: false,
      aprovarAditivo: false,
      cancelarContratoAssinado: false,
      perdoarAtrasoOuDano: false,
      ajustarEstoque: false,
      verCustosELucro: false,
      verFinanceiro: false,
      fecharCaixa: false,
      alterarRegrasLocacao: false,
    },
  },
  {
    id: 'financeiro',
    name: 'Financeiro',
    description: 'Contas a receber/pagar, fluxo de caixa, fechamentos e relatórios.',
    modules: {
      painel: ['ver'],
      locacao: ['ver'],
      pdv: ['ver', 'exportar'],
      clientes: ['ver'],
      financeiro: ['ver', 'criar', 'editar', 'exportar'],
      relatorios: ['ver', 'exportar'],
    },
    sensitive: {
      maxDescontoPercent: 5,
      alterarDevolucaoSugerida: false,
      liberarRetiradaSemSinal: true,
      aprovarAditivo: false,
      cancelarContratoAssinado: false,
      perdoarAtrasoOuDano: true,
      ajustarEstoque: false,
      verCustosELucro: true,
      verFinanceiro: true,
      fecharCaixa: true,
      alterarRegrasLocacao: false,
    },
  },
];

export const DEFAULT_COMPANY_INFO: CompanyInfo = {
  nomeFantasia: 'ZiNC Decor & Festas',
  razaoSocial: 'ZiNC Locações de Artigos para Eventos LTDA',
  documento: '00.000.000/0001-00',
  telefone: '(11) 99999-0000',
  email: 'contato@zincdecorfestas.com.br',
  endereco: 'Rua das Flores, 120 — Centro',
  instagram: '@zincdecorfestas',
  chavePix: 'contato@zincdecorfestas.com.br',
};

export const DEFAULT_RENTAL_RULES: RentalRules = {
  devolucaoModo: 'evento_mais_dias',
  devolucaoDiasPadrao: 2,
  folgaPreparoHoras: 12,
  folgaHigienizacaoLoucaHoras: 24,
  folgaHigienizacaoTextilHoras: 48,
  sinalPercentPadrao: 50,
  permitirRetiradaSemSinal: false,
  vencimentoSaldo: 'retirada',
  caucaoAtiva: true,
  caucaoPercent: 20,
  atrasoTipo: 'valor_fixo_dia',
  atrasoValorCentavos: 8000, // R$ 80,00 por dia de atraso (sem diária)
  atrasoPercentDia: 10,
  atrasoCarenciaHoras: 4,
  atrasoTetoPercent: 100,
  diasNaoDevolvida: 7,
  prorrogacaoTaxaDiaPercent: 10,
  fechamentoQuantidadesDias: 5,
  validadeOrcamentoDias: 7,
  validadeOpcaoHoras: 24,
  toleranciaQuebraLoucaPercent: 2,
  remarcacoesGratis: 1,
  cancelamentoFaixa30DiasPercent: 20,
  cancelamentoFaixa15DiasPercent: 50,
  cancelamentoFaixa7DiasPercent: 100,
};

export const DEFAULT_TEMPLATES: DocumentTemplate[] = [
  {
    id: 'tpl-contrato-padrao',
    tipo: 'contrato',
    nome: 'Contrato Padrão — Retirada ou Entrega',
    versao: 'v1.0',
    conteudo:
      'LOCATÁRIO: {{cliente.nome}} ({{cliente.documento}}). VALOR ÚNICO DA LOCAÇÃO: {{valor_total}}. RETIRADA: {{data_retirada}}. DEVOLUÇÃO PREVISTA: {{data_devolucao}}. Modelo de partida: revise com um advogado antes de usar.',
  },
  {
    id: 'tpl-orcamento-padrao',
    tipo: 'orcamento',
    nome: 'Proposta Comercial — Orçamento',
    versao: 'v1.0',
    conteudo:
      'Olá, {{cliente.nome}}! Preparamos a sua proposta para o evento em {{data_evento}}. Validade: {{validade}}. Para aprovar, responda esta mensagem no WhatsApp.',
  },
  {
    id: 'tpl-whatsapp-entrega',
    tipo: 'whatsapp',
    nome: 'Lembrete de Entrega / Retirada',
    versao: 'v1.0',
    conteudo:
      'Olá, {{cliente.nome}}! Passando para confirmar a retirada/entrega do seu evento em {{data_retirada}} e devolução prevista para {{data_devolucao}}.',
  },
];

export function canAccessRoute(roles: RoleDefinition[], roleId: RoleId, route: NavRouteId): boolean {
  const role = roles.find((r) => r.id === roleId);
  if (!role) return false;
  const actions = role.modules[route];
  return Array.isArray(actions) && actions.includes('ver');
}
