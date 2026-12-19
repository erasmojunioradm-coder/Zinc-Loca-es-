import type { Cents } from '../../shared/utils/money';

export interface KitItemEntry {
  productId: string;
  quantidade: number;
  obrigatorio: boolean;
}

export interface ThemeKit {
  id: string;
  codigo: string;
  nome: string;
  tema: string;
  descricao: string;
  precoKitCents: Cents;
  capacidadePessoas: number;
  capacidadeMesas: number;
  itens: KitItemEntry[];
  servicosIds: string[];
  fotos: string[]; // dataUrls
  ativo: boolean;
  mostrarNaVitrine: boolean;
  criadoEm: string;
  atualizadoEm: string;
  demonstracao: boolean;
}

export interface KitEconomics {
  separateTotalCents: Cents;
  optionalTotalCents: Cents;
  kitPriceCents: Cents;
  savingsCents: Cents;
  savingsPercent: number;
}

export interface KitAvailability {
  availableKits: number;
  limitingProductId: string | null;
  limitingProductName: string | null;
  limitingStock: number;
  requiredPerKit: number;
  reason?: string;
}

export interface ExpandedKitLine {
  parentKitId: string;
  parentKitName: string;
  itemId: string;
  codigo: string;
  nome: string;
  tipo: 'produto' | 'servico';
  quantidadeTotal: number;
  obrigatorio: boolean;
}

export type AlbumType = 'montagens' | 'evento' | 'tema' | 'cliente';

export interface GalleryAlbum {
  id: string;
  nome: string;
  tipo: AlbumType;
  tema: string;
  clienteNome: string;
  autorizacaoUsoImagem: boolean;
  descricao: string;
  criadoEm: string;
  demonstracao: boolean;
}

export interface GalleryPhoto {
  id: string;
  albumId: string;
  nomeArquivo: string;
  dataUrl: string;
  legenda: string;
  tags: string[];
  favorita: boolean;
  ordem: number;
  vinculadaProdutosIds: string[];
  vinculadaKitsIds: string[];
  usarNaVitrine: boolean;
  usarEmOrcamentos: boolean;
  criadoEm: string;
}
