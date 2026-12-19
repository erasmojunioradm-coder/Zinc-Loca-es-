import type { Cents } from '../../shared/utils/money';
import type { LocalDate } from '../../shared/utils/dates';

export type ProductType = 'locacao' | 'venda' | 'ambos' | 'servico' | 'consumivel';
export type ProductStatus = 'ativo' | 'inativo' | 'manutencao' | 'descontinuado';
export type ItemNature = 'duravel' | 'textil' | 'retornavel' | 'consumivel';
export type ServiceBillingMode = 'fixo' | 'por_hora' | 'por_distancia';

export type CategoryIconKey =
  | 'armchair'
  | 'utensils'
  | 'flame'
  | 'cake'
  | 'sparkles'
  | 'gift'
  | 'wrench';

export interface CatalogCategory {
  id: string;
  nome: string;
  paiId: string | null;
  icone: CategoryIconKey;
  cor: string;
  folgaHigienizacaoHoras: number;
  toleranciaQuebraPercent: number;
  descricao?: string;
  demonstracao: boolean;
}

export interface ProductPhoto {
  id: string;
  dataUrl: string;
  nomeArquivo: string;
  ordem: number;
  marcaDagua: boolean;
}

export interface QuantityDiscountTier {
  id: string;
  minQtd: number;
  descontoPercent: number;
}

export interface ProductVariation {
  id: string;
  nome: string;
  sku: string;
  cor: string;
  tamanho: string;
  estoqueTotal: number;
  valorLocacaoCents?: Cents;
}

export interface ProductUnit {
  id: string;
  numeroPatrimonio: string;
  codigoBarras: string;
  qrPayload: string;
  status: 'disponivel' | 'em_locacao' | 'manutencao' | 'baixa';
  locacoesCount: number;
  avariasCount: number;
  receitaAcumuladaCents: Cents;
}

export interface ProductMovement {
  id: string;
  data: LocalDate;
  tipo: 'entrada' | 'saida' | 'ajuste' | 'perda' | 'manutencao';
  quantidade: number; // positivo ou negativo
  motivo: string;
  usuario: string;
}

export interface CatalogItem {
  id: string;
  codigo: string;
  nome: string;
  categoriaId: string;
  subcategoriaId: string | null;
  descricao: string;
  tipo: ProductType;
  unidade: string;
  status: ProductStatus;
  temas: string[];
  cores: string[];
  medidas: string;
  pesoKg: number | null;
  tags: string[];

  // Fotos
  fotos: ProductPhoto[];

  // Preços em centavos (modelo oficial: valor único por locação, sem diária)
  valorLocacaoCents: Cents;
  precoVendaCents: Cents;
  valorReposicaoCents: Cents;
  custoCompraCents: Cents;
  dataCompra: LocalDate | null;
  descontosPorQtd: QuantityDiscountTier[];
  sobConsulta: boolean;

  // Estoque básico (controle avançado fica no módulo Estoque - Prompt 7)
  estoqueTotal: number;
  estoqueMinimo: number;
  localDeposito: string;
  folgaHigienizacaoHoras: number;
  naturezaItem: ItemNature;
  toleranciaQuebraPercent: number;

  // Variações e controle peça a peça
  variacoes: ProductVariation[];
  controlePorPeca: boolean;
  unidades: ProductUnit[];

  // Campos de serviço (quando tipo === 'servico')
  modoCobrancaServico: ServiceBillingMode;
  duracaoHorasPadrao: number | null;
  valorPorKmCents: Cents;

  // Relacionamentos e histórico
  similaresIds: string[];
  movimentacoes: ProductMovement[];

  // Metadados padrão
  criadoEm: string;
  atualizadoEm: string;
  excluidoEm: string | null;
  demonstracao: boolean;
}

export interface CatalogFilters {
  query: string;
  categoriaId: string;
  tema: string;
  cor: string;
  status: string;
  apenasEstoqueBaixo: boolean;
  apenasSemFoto: boolean;
  apenasServicos: boolean;
}

export interface BatchPhotoMatchItem {
  photoId: string;
  nomeArquivo: string;
  dataUrl: string;
  matchedProductId: string | null;
  matchedBy: 'codigo' | 'nome' | 'manual' | 'nenhum';
  ordemSugerida: number;
}
