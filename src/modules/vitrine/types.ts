import type { Cents } from '../../shared/utils/money';

export type VitrinePriceMode = 'exibir' | 'a_partir_de' | 'sob_consulta';

export type AvailabilityLevel =
  | 'livre'
  | 'poucas_unidades'
  | 'indisponivel'
  | 'consulte';

export type PublishMethod = 'cloudflare_auto' | 'manual_zip' | 'github_pages';

export interface VitrineFaqItem {
  id: string;
  pergunta: string;
  resposta: string;
}

export interface VitrineItemOverride {
  visible: boolean;
  featured: boolean;
  novidade: boolean;
  priceMode: VitrinePriceMode;
  order: number;
}

export interface VitrineLinkItem {
  id: string;
  label: string;
  subtitle: string;
  targetPath: string;
  highlight?: boolean;
}

export interface VitrineConfig {
  siteTitle: string;
  tagline: string;
  bannerTitle: string;
  bannerSubtitle: string;
  bannerImageUrl: string;
  logoText: string;
  primaryColor: string;
  goldColor: string;
  whatsappNumber: string;
  instagramHandle: string;
  address: string;
  openingHours: string;
  aboutText: string;
  orderIntroTemplate: string;
  faqs: VitrineFaqItem[];
  linkTreeButtons: VitrineLinkItem[];
  publishMethod: PublishMethod;
  githubVitrineRepo: string; // Ex.: usuario/minha-vitrine (separado do sistema)
  autoRepublish: boolean;
  publishedUrl: string;
  customDomain: string;
  lastPublishedAt: string | null;
  lastPublishedHash: string | null;
}

export interface PublicVitrineProduct {
  id: string;
  slug: string;
  nome: string;
  categoriaId: string;
  categoriaNome: string;
  categoriaSlug: string;
  descricao: string;
  medidas: string;
  temas: string[];
  cores: string[];
  fotos: string[];
  priceMode: VitrinePriceMode;
  valorLocacaoCents: Cents;
  featured: boolean;
  novidade: boolean;
  similaresSlugs: string[];
}

export interface PublicVitrineKit {
  id: string;
  slug: string;
  nome: string;
  tema: string;
  descricao: string;
  capacidadePessoas: number;
  fotos: string[];
  itensNomes: Array<{ nome: string; quantidade: number }>;
  priceMode: VitrinePriceMode;
  precoKitCents: Cents;
  economiaCents: Cents;
  featured: boolean;
  novidade: boolean;
}

export interface PublicVitrineCategory {
  id: string;
  slug: string;
  nome: string;
  cor: string;
  icone: string;
  count: number;
}

export interface PublicGalleryAlbum {
  id: string;
  nome: string;
  tema: string;
  descricao: string;
  fotos: Array<{ url: string; legenda: string }>;
}

/**
 * Disponibilidade aproximada de 12 meses SEM quantidades exatas e SEM nomes de clientes.
 */
export interface PublicAvailabilityPayload {
  generatedAtLabel: string; // "dd/mm às hh:mm"
  generatedIso: string;
  monthsAhead: number;
  disclaimer: string;
  /** productId -> YYYY-MM-DD -> nível ('livre' é omitido para manter arquivo ultraleve) */
  byProductDate: Record<string, Record<string, Exclude<AvailabilityLevel, 'livre'>>>;
  /** productId -> flag se nunca teve bloqueio e é serviço/sob consulta */
  alwaysConsultIds: string[];
}

export interface VitrineSiteSnapshot {
  config: VitrineConfig;
  categories: PublicVitrineCategory[];
  products: PublicVitrineProduct[];
  kits: PublicVitrineKit[];
  gallery: PublicGalleryAlbum[];
  availability: PublicAvailabilityPayload;
  contentHash: string;
}

export interface VitrineCartItem {
  kind: 'produto' | 'kit';
  id: string;
  slug: string;
  nome: string;
  quantidade: number;
  priceMode: VitrinePriceMode;
  unitCents: Cents;
  fotoUrl: string;
}

export interface VitrineBudgetRequest {
  nome: string;
  whatsapp: string;
  dataEvento: string;
  dataRetirada: string;
  convidados: string;
  cidadeBairro: string;
  observacoes: string;
  fromInstagram: boolean;
}
