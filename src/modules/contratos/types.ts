import type { Cents } from '../../shared/utils/money';

export type ContractTemplateKind =
  | 'retirada_cliente'
  | 'entrega_montagem'
  | 'kit_tema'
  | 'rapida_balcao';

export type ContractStatus =
  | 'rascunho'
  | 'aguardando_assinatura'
  | 'assinado'
  | 'aditado'
  | 'encerrado'
  | 'cancelado';

export type SignatureMethod = 'tela' | 'papel_anexado' | 'externa_govbr';

export interface ContractClauseConfig {
  id: string;
  numero: number;
  titulo: string;
  texto: string;
  obrigatoria: boolean;
  ativa: boolean;
}

export interface ContractDocumentTemplate {
  id: string;
  kind: ContractTemplateKind;
  nome: string;
  descricao: string;
  versao: string;
  atualizadoEm: string;
  cabecalhoIntro: string;
  clausulas: ContractClauseConfig[];
}

export interface DamageTableEntry {
  id: string;
  categoria: string;
  tipoDano: string;
  regraCobranca: string;
  aproveitavel: boolean;
}

export interface ContractRenderedClause {
  numero: number;
  titulo: string;
  texto: string;
}

export interface ContractAttachment {
  codigo: 'A' | 'B' | 'C' | 'D';
  titulo: string;
  resumo: string;
  linhas: string[];
}

export interface ContractHistoryItem {
  id: string;
  dataHora: string;
  usuario: string;
  acao: string;
  detalhe: string;
}

export interface RentalContractDocument {
  id: string;
  numero: string; // CTR-AAAA-NNNN
  versao: number;
  rentalId: string;
  rentalNumero: string;
  templateId: string;
  templateKind: ContractTemplateKind;
  templateNome: string;
  status: ContractStatus;

  // Snapshot dos dados financeiros no momento da geração/assinatura
  clienteNome: string;
  clienteDocumento: string;
  clienteTelefone: string;
  clienteEmail: string;
  totalCents: Cents;
  sinalCents: Cents;
  saldoCents: Cents;
  caucaoCents: Cents;
  dataRetirada: string;
  dataEvento: string;
  dataDevolucaoPrevista: string;
  itensCount: number;
  itensResumo: Array<{
    codigo: string;
    nome: string;
    quantidade: number;
    estadoSaida: 'A' | 'B' | 'C';
    valorUnitarioCents: Cents;
    valorReposicaoCents: Cents;
  }>;

  // Conteúdo renderizado completo (16 cláusulas + 4 anexos)
  introducao: string;
  clausulas: ContractRenderedClause[];
  anexos: ContractAttachment[];

  // Assinatura eletrônica simples / arquivo anexado
  metodoAssinatura?: SignatureMethod;
  assinaturaClienteNome?: string;
  assinaturaClienteDataUrl?: string;
  assinaturaEmpresaNome?: string;
  assinaturaEmpresaDataUrl?: string;
  testemunha1?: string;
  testemunha2?: string;
  arquivoExternoNome?: string;
  arquivoExternoTamanhoBytes?: number;
  arquivoExternoStorageKey?: string;
  arquivoExternoMimeType?: string;
  arquivoExternoSha256?: string;
  assinadoEm?: string;
  assinadoPorUsuario?: string;

  // Trava de integridade SHA-256
  hashSha256?: string;
  codigoVerificacao?: string;
  conteudoSelado?: string;
  /** Campo usado apenas para simular ou detectar adulteração externa do arquivo */
  conteudoAtualOverride?: string | null;

  historico: ContractHistoryItem[];
  criadoEm: string;
  atualizadoEm: string;
  demonstracao: boolean;
}
