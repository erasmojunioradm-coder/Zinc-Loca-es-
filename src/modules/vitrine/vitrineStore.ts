import { create } from 'zustand';
import {
  isPlainObject,
  registerStoreRehydrator,
  safeReadJson,
  safeWriteJson,
} from '../../shared/storage/safeLocalStorage';
import { resolveCompanyDisplayName } from '../../config/brand.config';
import { DEFAULT_COMPANY_INFO } from '../acesso/defaults';
import type { CompanyInfo } from '../acesso/types';
import type {
  PublishMethod,
  VitrineConfig,
  VitrineFaqItem,
  VitrineItemOverride,
  VitrineLinkItem,
} from './types';

const STORAGE_KEY = 'zinc_vitrine_v1';

export const VITRINE_MEDIA_ASSETS = {
  heroBanner: './src/assets/images/vitrine_hero_banner_1797740471584.jpg',
  themeGold: './src/assets/images/vitrine_theme_gold_1797740472919.jpg',
  themeBoho: './src/assets/images/vitrine_theme_boho_1797740471815.jpg',
  galleryParty: './src/assets/images/vitrine_gallery_party_1797740472188.jpg',
} as const;

export const DEFAULT_VITRINE_FAQS: VitrineFaqItem[] = [
  {
    id: 'faq-1',
    pergunta: 'Como funciona o pedido pelo catálogo?',
    resposta:
      'Escolha as peças ou kits que você gostou, informe a data do evento e envie o pedido no WhatsApp. Não há pagamento no site: nossa equipe confirma a disponibilidade exata e envia o orçamento oficial.',
  },
  {
    id: 'faq-2',
    pergunta: 'Vocês fazem entrega e montagem ou posso retirar?',
    resposta:
      'Você pode retirar no nosso depósito sem frete ou contratar entrega, montagem e retirada no local. O valor varia conforme o endereço e o volume de peças.',
  },
  {
    id: 'faq-3',
    pergunta: 'Qual o prazo para devolução das peças?',
    resposta:
      'Trabalhamos com valor único por locação (sem cobrança por diária corrida dentro do período combinado), normalmente com devolução no próximo dia útil após o evento.',
  },
  {
    id: 'faq-4',
    pergunta: 'Quais são as formas de pagamento e garantia?',
    resposta:
      'Aceitamos Pix, cartão e transferência com sinal na reserva e saldo antes da retirada/entrega. Contratos podem incluir caução reembolsável conforme os itens.',
  },
];

export const DEFAULT_VITRINE_LINKS: VitrineLinkItem[] = [
  {
    id: 'lnk-1',
    label: 'Ver catálogo completo',
    subtitle: 'Móveis, painéis, mesas postas e peças avulsas',
    targetPath: '/?origem=instagram',
    highlight: true,
  },
  {
    id: 'lnk-2',
    label: 'Kits por tema (com economia)',
    subtitle: 'Combos prontos para festa e casamento',
    targetPath: '/kits?origem=instagram',
  },
  {
    id: 'lnk-3',
    label: 'Pedir orçamento no WhatsApp',
    subtitle: 'Atendimento rápido informando a data do evento',
    targetPath: '/orcamento?origem=instagram',
  },
  {
    id: 'lnk-4',
    label: 'Montagens realizadas',
    subtitle: 'Fotos reais de festas e eventos decorados',
    targetPath: '/galeria?origem=instagram',
  },
  {
    id: 'lnk-5',
    label: 'Endereço e horário de atendimento',
    subtitle: 'Como chegar ao nosso acervo',
    targetPath: '/faq?origem=instagram',
  },
];

export const DEFAULT_VITRINE_CONFIG: VitrineConfig = {
  siteTitle: 'Sua empresa',
  tagline: 'Locação de móveis, mesas postas e peças autorais para festas inesquecíveis.',
  bannerTitle: 'Curadoria completa para sua festa, sem complicação',
  bannerSubtitle:
    'Explore o acervo real, confira a disponibilidade para a sua data e peça o orçamento em segundos pelo WhatsApp.',
  bannerImageUrl: VITRINE_MEDIA_ASSETS.heroBanner,
  logoText: 'Sua empresa',
  primaryColor: '#163BB8',
  goldColor: '#B9913F',
  whatsappNumber: '5511998881000',
  instagramHandle: '',
  address: DEFAULT_COMPANY_INFO.endereco || 'Rua das Flores, 420 · Centro',
  openingHours: 'Seg a Sex 09h às 18h · Sáb 09h às 13h',
  aboutText:
    'Somos especializados em locação de mobiliário e objetos decorativos higienizados, conferidos peça a peça e prontos para transformar casamentos, aniversários e eventos corporativos.',
  orderIntroTemplate:
    'Olá! Vi este catálogo na Vitrine Online e gostaria de um orçamento:',
  faqs: DEFAULT_VITRINE_FAQS,
  linkTreeButtons: DEFAULT_VITRINE_LINKS,
  publishMethod: 'cloudflare_auto',
  githubVitrineRepo: 'erasmojunior/zinc-vitrine-catalogo',
  autoRepublish: false,
  publishedUrl: 'https://zinc-vitrine.pages.dev',
  customDomain: '',
  lastPublishedAt: null,
  lastPublishedHash: null,
};

export function resolveVitrineConfigWithCompany(
  config: VitrineConfig,
  company?: Partial<CompanyInfo> | null
): VitrineConfig {
  const companyDisplayName = resolveCompanyDisplayName(company?.nomeFantasia);
  const hasCustomTitle =
    Boolean(config.siteTitle.trim()) &&
    config.siteTitle !== DEFAULT_VITRINE_CONFIG.siteTitle &&
    config.siteTitle !== 'ZiNC Decor & Festas';
  const hasCustomLogo =
    Boolean(config.logoText.trim()) &&
    config.logoText !== DEFAULT_VITRINE_CONFIG.logoText &&
    config.logoText !== 'ZiNC Decor';

  const siteTitle = hasCustomTitle ? config.siteTitle.trim() : companyDisplayName;
  const logoText = hasCustomLogo ? config.logoText.trim() : siteTitle;
  const address =
    !config.address.trim() && company?.endereco?.trim()
      ? company.endereco.trim()
      : config.address;
  const instagramHandle =
    !config.instagramHandle.trim() && company?.instagram?.trim() && company.instagram !== '@zincdecorfestas'
      ? company.instagram.trim()
      : config.instagramHandle;

  return {
    ...config,
    siteTitle,
    logoText,
    address,
    instagramHandle,
  };
}

interface PersistedVitrineState {
  config: VitrineConfig;
  productOverrides: Record<string, VitrineItemOverride>;
  kitOverrides: Record<string, VitrineItemOverride>;
  hiddenCategoryIds: string[];
}

function loadVitrine(): PersistedVitrineState {
  const res = safeReadJson(
    STORAGE_KEY,
    (val): val is Partial<PersistedVitrineState> => isPlainObject(val) && isPlainObject(val.config)
  );
  if (res.status === 'corrupted') {
    return {
      config: {
        ...DEFAULT_VITRINE_CONFIG,
        tagline: '',
        bannerTitle: '',
        bannerSubtitle: '',
        whatsappNumber: '',
        instagramHandle: '',
        address: '',
        openingHours: '',
        aboutText: '',
        faqs: [],
        linkTreeButtons: [],
      },
      productOverrides: {},
      kitOverrides: {},
      hiddenCategoryIds: [],
    };
  }
  if (res.status === 'ok') {
    const parsed = res.value;
    return {
      config: { ...DEFAULT_VITRINE_CONFIG, ...parsed.config },
      productOverrides: parsed.productOverrides ?? {},
      kitOverrides: parsed.kitOverrides ?? {},
      hiddenCategoryIds: parsed.hiddenCategoryIds ?? [],
    };
  }
  return {
    config: DEFAULT_VITRINE_CONFIG,
    productOverrides: {},
    kitOverrides: {},
    hiddenCategoryIds: [],
  };
}

function saveVitrine(state: PersistedVitrineState): void {
  safeWriteJson(STORAGE_KEY, state);
}

export interface VitrineStoreState extends PersistedVitrineState {
  updateConfig: (patch: Partial<VitrineConfig>) => void;
  setPublishMethod: (method: PublishMethod) => void;
  setProductOverride: (productId: string, patch: Partial<VitrineItemOverride>) => void;
  setKitOverride: (kitId: string, patch: Partial<VitrineItemOverride>) => void;
  toggleCategoryVisibility: (categoryId: string) => void;
  addFaq: (pergunta: string, resposta: string) => void;
  removeFaq: (faqId: string) => void;
  markPublished: (url: string, contentHash: string, stampLabel: string) => void;
  resetVitrineDefaults: () => void;
}

const initial = loadVitrine();

export const useVitrineStore = create<VitrineStoreState>((set) => ({
  ...initial,

  updateConfig: (patch) =>
    set((state) => {
      const next: PersistedVitrineState = {
        ...state,
        config: { ...state.config, ...patch },
      };
      saveVitrine(next);
      return next;
    }),

  setPublishMethod: (method) =>
    set((state) => {
      const next: PersistedVitrineState = {
        ...state,
        config: { ...state.config, publishMethod: method },
      };
      saveVitrine(next);
      return next;
    }),

  setProductOverride: (productId, patch) =>
    set((state) => {
      const prev = state.productOverrides[productId] ?? {
        visible: true,
        featured: false,
        novidade: false,
        priceMode: 'exibir' as const,
        order: 99,
      };
      const next: PersistedVitrineState = {
        ...state,
        productOverrides: {
          ...state.productOverrides,
          [productId]: { ...prev, ...patch },
        },
      };
      saveVitrine(next);
      return next;
    }),

  setKitOverride: (kitId, patch) =>
    set((state) => {
      const prev = state.kitOverrides[kitId] ?? {
        visible: true,
        featured: true,
        novidade: false,
        priceMode: 'exibir' as const,
        order: 99,
      };
      const next: PersistedVitrineState = {
        ...state,
        kitOverrides: {
          ...state.kitOverrides,
          [kitId]: { ...prev, ...patch },
        },
      };
      saveVitrine(next);
      return next;
    }),

  toggleCategoryVisibility: (categoryId) =>
    set((state) => {
      const exists = state.hiddenCategoryIds.includes(categoryId);
      const hiddenCategoryIds = exists
        ? state.hiddenCategoryIds.filter((id) => id !== categoryId)
        : [...state.hiddenCategoryIds, categoryId];
      const next: PersistedVitrineState = { ...state, hiddenCategoryIds };
      saveVitrine(next);
      return next;
    }),

  addFaq: (pergunta, resposta) =>
    set((state) => {
      if (!pergunta.trim() || !resposta.trim()) return state;
      const faq: VitrineFaqItem = {
        id: `faq-${Date.now()}`,
        pergunta: pergunta.trim(),
        resposta: resposta.trim(),
      };
      const next: PersistedVitrineState = {
        ...state,
        config: { ...state.config, faqs: [...state.config.faqs, faq] },
      };
      saveVitrine(next);
      return next;
    }),

  removeFaq: (faqId) =>
    set((state) => {
      const next: PersistedVitrineState = {
        ...state,
        config: {
          ...state.config,
          faqs: state.config.faqs.filter((f) => f.id !== faqId),
        },
      };
      saveVitrine(next);
      return next;
    }),

  markPublished: (url, contentHash, stampLabel) =>
    set((state) => {
      const next: PersistedVitrineState = {
        ...state,
        config: {
          ...state.config,
          publishedUrl: url.trim() || state.config.publishedUrl,
          lastPublishedHash: contentHash,
          lastPublishedAt: stampLabel,
        },
      };
      saveVitrine(next);
      return next;
    }),

  resetVitrineDefaults: () => {
    const next: PersistedVitrineState = {
      config: DEFAULT_VITRINE_CONFIG,
      productOverrides: {},
      kitOverrides: {},
      hiddenCategoryIds: [],
    };
    saveVitrine(next);
    set(next);
  },
}));

registerStoreRehydrator(STORAGE_KEY, () => {
  useVitrineStore.setState(loadVitrine());
});
