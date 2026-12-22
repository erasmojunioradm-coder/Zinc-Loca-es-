import type { NavRouteId } from '../../design/tokens';

export type RoleId =
  | 'admin'
  | 'gerente'
  | 'atendimento'
  | 'operacao'
  | 'motorista'
  | 'financeiro';

export type CrudAction = 'ver' | 'criar' | 'editar' | 'excluir' | 'exportar';

export interface SensitivePermissions {
  maxDescontoPercent: number;
  alterarDevolucaoSugerida: boolean;
  liberarRetiradaSemSinal: boolean;
  aprovarAditivo: boolean;
  cancelarContratoAssinado: boolean;
  perdoarAtrasoOuDano: boolean;
  ajustarEstoque: boolean;
  verCustosELucro: boolean;
  verFinanceiro: boolean;
  fecharCaixa: boolean;
  alterarRegrasLocacao: boolean;
}

export interface RoleDefinition {
  id: RoleId;
  name: string;
  description: string;
  modules: Partial<Record<NavRouteId, CrudAction[]>>;
  sensitive: SensitivePermissions;
}

export interface TeamUser {
  id: string;
  nome: string;
  email: string;
  telefone: string;
  cargo: string;
  papelId: RoleId;
  ativo: boolean;
  pinPdv: string;
  comissaoPercent: number;
  senhaHash: string;
  demonstracao: boolean;
}

export interface PixKeyEntry {
  id: string;
  tipo: 'phone' | 'cnpj' | 'cpf' | 'email' | 'evp';
  chave: string;
  descricao: string;
  titular?: string;
  banco?: string;
  principal: boolean;
  criadaEm: string;
}

export interface CompanyInfo {
  nomeFantasia: string;
  razaoSocial: string;
  documento: string;
  telefone: string;
  email: string;
  endereco: string;
  cidade?: string;
  instagram: string;
  chavePix: string;
  chavesPix?: PixKeyEntry[];
}

export interface RentalRules {
  devolucaoModo: 'evento_mais_dias' | 'dia_seguinte' | 'retirada_mais_dias';
  devolucaoDiasPadrao: number;
  folgaPreparoHoras: number;
  folgaHigienizacaoLoucaHoras: number;
  folgaHigienizacaoTextilHoras: number;
  sinalPercentPadrao: number;
  permitirRetiradaSemSinal: boolean;
  vencimentoSaldo: 'retirada' | 'evento' | 'data_fixa';
  caucaoAtiva: boolean;
  caucaoPercent: number;
  atrasoTipo: 'valor_fixo_dia' | 'percentual_dia' | 'valor_unico';
  atrasoValorCentavos: number;
  atrasoPercentDia: number;
  atrasoCarenciaHoras: number;
  atrasoTetoPercent: number;
  diasNaoDevolvida: number;
  prorrogacaoTaxaDiaPercent: number;
  fechamentoQuantidadesDias: number;
  validadeOrcamentoDias: number;
  validadeOpcaoHoras: number;
  toleranciaQuebraLoucaPercent: number;
  remarcacoesGratis: number;
  cancelamentoFaixa30DiasPercent: number;
  cancelamentoFaixa15DiasPercent: number;
  cancelamentoFaixa7DiasPercent: number;
}

export interface DocumentTemplate {
  id: string;
  tipo: 'contrato' | 'orcamento' | 'whatsapp';
  nome: string;
  versao: string;
  conteudo: string;
}

export interface AuditEntry {
  id: string;
  dataIso: string;
  usuario: string;
  acao: string;
  modulo: string;
  detalhe: string;
}

export interface TrashItem {
  id: string;
  tabela: string;
  nome: string;
  excluidoEmIso: string;
  excluidoPor: string;
  registroCompleto?: unknown;
}
