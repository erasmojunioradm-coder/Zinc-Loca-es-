import type { Cents } from '../../shared/utils/money';
import type { LocalDate } from '../../shared/utils/dates';

export type CustomerType = 'PF' | 'PJ';
export type CustomerOrigin =
  | 'Instagram'
  | 'Indicação'
  | 'Google'
  | 'WhatsApp'
  | 'Evento'
  | 'Outro';

export type CustomerTag =
  | 'VIP'
  | 'Bom pagador'
  | 'Atenção'
  | 'Cerimonialista'
  | 'Buffet parceiro'
  | 'Decoradora';

export interface CustomerAddress {
  id: string;
  tipo: 'residencia' | 'evento' | 'cobranca';
  apelido: string;
  cep: string;
  logradouro: string;
  numero: string;
  complemento: string;
  bairro: string;
  cidade: string;
  uf: string;
  pontoReferencia: string;
  linkMapa: string;
}

export interface CustomerDocumentCheck {
  id: string;
  tipo: 'rg_cpf' | 'comprovante_residencia' | 'contrato_assinado' | 'cnpj';
  label: string;
  status: 'pendente' | 'validado' | 'vencido';
  validade?: LocalDate;
  nomeArquivo?: string;
  arquivoDataUrl?: string;
}

export interface AuthorizedPickupPerson {
  id: string;
  nome: string;
  documento: string;
  telefone: string;
  fotoDataUrl?: string;
}

export interface CustomerHistoryItem {
  id: string;
  data: LocalDate;
  tipo: 'locacao' | 'orcamento' | 'pdv' | 'conversa';
  codigo: string;
  descricao: string;
  valorCents: Cents;
  status: string;
}

export interface Customer {
  id: string;
  codigo: string;
  tipo: CustomerType;
  nome: string;
  documento: string; // CPF ou CNPJ
  rg: string;
  dataNascimento: LocalDate | null;
  telefone: string; // WhatsApp principal
  email: string;
  instagram: string;
  origem: CustomerOrigin;
  etiquetas: CustomerTag[];

  enderecos: CustomerAddress[];
  documentos: CustomerDocumentCheck[];
  autorizados: AuthorizedPickupPerson[];
  locaisFrequentes: string[];

  preferenciasEstilo: string;
  preferenciasCores: string;
  restricoes: string;
  observacoes: string;

  // Risco interno (discreto no atendimento; detalhes com permissão)
  clienteDeRisco: boolean;
  riscoMotivo: string;

  // Financeiro resumido
  limiteCreditoCents: Cents;
  pendenciasAbertasCents: Cents;
  totalGastoCents: Cents;
  locacoesCount: number;
  ultimaLocacaoData: LocalDate | null;

  historico: CustomerHistoryItem[];

  // LGPD
  lgpdConsentimento: boolean;
  lgpdDataConsentimento: LocalDate | null;
  anonimizado: boolean;

  criadoEm: string;
  atualizadoEm: string;
  demonstracao: boolean;
}
