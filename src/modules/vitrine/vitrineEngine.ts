import {
  DEFAULT_COMPANY_DISPLAY_NAME,
  resolveCompanyDisplayName,
} from '../../config/brand.config';
import { STORAGE_KEYS } from '../../config/storageKeys';
import { addDaysLocal, formatDateBR } from '../../shared/utils/dates';
import { formatBRL, multiplyCents, type Cents } from '../../shared/utils/money';
import type { RentalRules } from '../acesso/types';
import type { CatalogCategory, CatalogItem } from '../catalogo/types';
import type { MaintenanceOrder, ThirdPartyRentalStock } from '../estoque/types';
import { computeKitEconomics } from '../kits_galeria/kitCalculations';
import type { GalleryAlbum, GalleryPhoto, ThemeKit } from '../kits_galeria/types';
import {
  computeRentalBlockWindow,
  resolveProductHygieneHours,
} from '../locacao/rentalAvailabilityEngine';
import type { RentalContract, RentalStatus } from '../locacao/types';
import { createStoredZip } from '../relatorios/exportHelpers';
import { defaultWhatsAppProvider } from '../whatsapp/whatsappProvider';
import { buildQrSvgMarkup } from './qrSvg';
import type {
  AvailabilityLevel,
  PublicAvailabilityPayload,
  PublicGalleryAlbum,
  PublicVitrineCategory,
  PublicVitrineKit,
  PublicVitrineProduct,
  VitrineBudgetRequest,
  VitrineCartItem,
  VitrineConfig,
  VitrineItemOverride,
  VitrinePriceMode,
  VitrineSiteSnapshot,
} from './types';
import { VITRINE_MEDIA_ASSETS } from './vitrineStore';

const BLOCKING_STATUSES: ReadonlySet<RentalStatus> = new Set([
  'aguardando_sinal',
  'confirmada',
  'em_separacao',
  'pronta',
  'na_rua',
  'em_evento',
  'aguardando_devolucao',
]);

export function slugifyText(input: string): string {
  return (input || 'item')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'item';
}

function escapeHtml(text: string): string {
  return String(text ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function simpleHash(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

export function formatPublicPrice(mode: VitrinePriceMode, cents: Cents): string {
  if (mode === 'sob_consulta' || cents <= 0) return 'Sob consulta';
  if (mode === 'a_partir_de') return `A partir de ${formatBRL(cents)}`;
  return formatBRL(cents);
}

/**
 * Gera calendário leve de disponibilidade aproximada para os próximos N meses (padrão 12 meses).
 * Nunca expõe quantidades exatas de estoque nem nomes de clientes.
 */
export function buildPublicAvailability12Months(input: {
  products: PublicVitrineProduct[];
  rawProductsById: Map<string, CatalogItem>;
  rentals: RentalContract[];
  maintenanceOrders: MaintenanceOrder[];
  thirdPartyItems: ThirdPartyRentalStock[];
  rentalRules: RentalRules;
  todayIso: string;
  generatedAtLabel: string;
  monthsAhead?: number;
}): PublicAvailabilityPayload {
  const monthsAhead = input.monthsAhead ?? 12;
  const totalDays = Math.min(366, Math.max(30, monthsAhead * 30));
  const endHorizonIso = addDaysLocal(input.todayIso, totalDays - 1);

  const dates: string[] = [];
  for (let d = 0; d < totalDays; d += 1) {
    dates.push(addDaysLocal(input.todayIso, d));
  }

  // Pré-indexa manutenção ativa por produto
  const maintByProd = new Map<string, number>();
  for (const m of input.maintenanceOrders) {
    if (m.status === 'concluida') continue;
    maintByProd.set(m.productId, (maintByProd.get(m.productId) ?? 0) + m.quantidade);
  }

  // Pré-indexa intervalos de bloqueio de locações (respeitando folga preparo/higienização)
  const intervalsByProd = new Map<
    string,
    Array<{ start: string; end: string; qty: number }>
  >();

  for (const r of input.rentals) {
    if (!BLOCKING_STATUSES.has(r.status)) continue;
    const effectiveEnd =
      (r.status === 'na_rua' || r.status === 'aguardando_devolucao') &&
      r.dataDevolucaoPrevista < input.todayIso
        ? input.todayIso
        : r.dataDevolucaoPrevista;

    for (const line of r.itens) {
      if (line.quantidade <= 0) continue;
      const raw = input.rawProductsById.get(line.productId);
      const { blockStart, blockEnd } = computeRentalBlockWindow(
        r.dataRetirada,
        effectiveEnd,
        input.rentalRules.folgaPreparoHoras,
        resolveProductHygieneHours(raw, input.rentalRules)
      );
      if (blockEnd < input.todayIso || blockStart > endHorizonIso) continue;
      const list = intervalsByProd.get(line.productId) ?? [];
      list.push({ start: blockStart, end: blockEnd, qty: line.quantidade });
      intervalsByProd.set(line.productId, list);
    }
  }

  // Pré-indexa estoque de terceiros por período
  const thirdPartyByProd = new Map<
    string,
    Array<{ start: string; end: string; qty: number }>
  >();
  for (const tp of input.thirdPartyItems) {
    const list = thirdPartyByProd.get(tp.productId) ?? [];
    list.push({ start: tp.dataInicio, end: tp.dataFim, qty: tp.quantidade });
    thirdPartyByProd.set(tp.productId, list);
  }

  const byProductDate: Record<string, Record<string, Exclude<AvailabilityLevel, 'livre'>>> = {};
  const alwaysConsultIds: string[] = [];

  for (const pub of input.products) {
    const raw = input.rawProductsById.get(pub.id);
    if (!raw || raw.tipo === 'servico' || raw.sobConsulta || pub.priceMode === 'sob_consulta') {
      alwaysConsultIds.push(pub.id);
      continue;
    }

    const baseStock =
      raw.status === 'inativo' || raw.status === 'descontinuado'
        ? 0
        : Math.max(0, raw.estoqueTotal);
    const maint = maintByProd.get(pub.id) ?? 0;
    const intervals = intervalsByProd.get(pub.id) ?? [];
    const tpList = thirdPartyByProd.get(pub.id) ?? [];

    const lowThreshold = Math.max(1, Math.floor(baseStock * 0.25));
    const dateMap: Record<string, Exclude<AvailabilityLevel, 'livre'>> = {};

    for (const dayIso of dates) {
      let blocked = 0;
      for (const iv of intervals) {
        if (dayIso >= iv.start && dayIso <= iv.end) blocked += iv.qty;
      }
      let extra = 0;
      for (const tp of tpList) {
        if (dayIso >= tp.start && dayIso <= tp.end) extra += tp.qty;
      }
      const avail = Math.max(0, baseStock + extra - maint - blocked);
      if (avail <= 0) {
        dateMap[dayIso] = 'indisponivel';
      } else if (avail <= lowThreshold && (blocked > 0 || maint > 0 || baseStock <= 2)) {
        dateMap[dayIso] = 'poucas_unidades';
      }
    }

    if (Object.keys(dateMap).length > 0) {
      byProductDate[pub.id] = dateMap;
    }
  }

  return {
    generatedAtLabel: input.generatedAtLabel,
    generatedIso: input.todayIso,
    monthsAhead,
    disclaimer: 'Disponibilidade aproximada sujeita à confirmação pela equipe.',
    byProductDate,
    alwaysConsultIds,
  };
}

export function lookupProductDateAvailability(
  availability: PublicAvailabilityPayload,
  productId: string,
  dateIso: string
): AvailabilityLevel {
  if (!dateIso) return 'consulte';
  if (availability.alwaysConsultIds.includes(productId)) return 'consulte';
  return availability.byProductDate[productId]?.[dateIso] ?? 'livre';
}

export const AVAILABILITY_LABELS: Record<
  AvailabilityLevel,
  { label: string; color: string; bg: string }
> = {
  livre: { label: 'Livre para a data', color: '#15803D', bg: '#DCFCE7' },
  poucas_unidades: { label: 'Poucas unidades', color: '#B45309', bg: '#FEF3C7' },
  indisponivel: { label: 'Indisponível na data', color: '#B91C1C', bg: '#FEE2E2' },
  consulte: { label: 'Consulte na equipe', color: '#2E3D66', bg: '#E8EEFC' },
};

export function buildVitrineSnapshot(input: {
  config: VitrineConfig;
  categories: CatalogCategory[];
  products: CatalogItem[];
  kits: ThemeKit[];
  albums: GalleryAlbum[];
  photos: GalleryPhoto[];
  rentals: RentalContract[];
  maintenanceOrders: MaintenanceOrder[];
  thirdPartyItems: ThirdPartyRentalStock[];
  rentalRules: RentalRules;
  productOverrides: Record<string, VitrineItemOverride>;
  kitOverrides: Record<string, VitrineItemOverride>;
  hiddenCategoryIds: string[];
  todayIso: string;
  nowTimeLabel: string;
}): VitrineSiteSnapshot {
  const hiddenSet = new Set(input.hiddenCategoryIds);
  const categoryMap = new Map(input.categories.map((c) => [c.id, c]));
  const rawProductsById = new Map(input.products.map((p) => [p.id, p]));

  const visibleRawProducts = input.products
    .filter((p) => {
      if (p.excluidoEm || p.status === 'descontinuado' || p.status === 'inativo') return false;
      if (hiddenSet.has(p.categoriaId)) return false;
      const ov = input.productOverrides[p.id];
      if (ov && !ov.visible) return false;
      return true;
    })
    .sort((a, b) => {
      const oa = input.productOverrides[a.id]?.order ?? 99;
      const ob = input.productOverrides[b.id]?.order ?? 99;
      return oa - ob || a.nome.localeCompare(b.nome);
    });

  // Garante slugs únicos para URLs curtas (/produto/<slug>)
  const slugCount = new Map<string, number>();
  const slugByProductId = new Map<string, string>();
  for (const p of visibleRawProducts) {
    const base = slugifyText(p.nome);
    const seen = slugCount.get(base) ?? 0;
    slugCount.set(base, seen + 1);
    slugByProductId.set(p.id, seen === 0 ? base : `${base}-${seen + 1}`);
  }

  const publicProducts: PublicVitrineProduct[] = visibleRawProducts.map((p, idx) => {
    const cat = categoryMap.get(p.categoriaId);
    const catName = cat?.nome ?? 'Acervo';
    const ov = input.productOverrides[p.id];
    const fallbackImg =
      idx % 2 === 0 ? VITRINE_MEDIA_ASSETS.themeGold : VITRINE_MEDIA_ASSETS.themeBoho;
    const photos = p.fotos.length > 0 ? p.fotos.map((f) => f.dataUrl) : [fallbackImg];

    return {
      id: p.id,
      slug: slugByProductId.get(p.id) ?? slugifyText(p.nome),
      nome: p.nome,
      categoriaId: p.categoriaId,
      categoriaNome: catName,
      categoriaSlug: slugifyText(catName),
      descricao: p.descricao || `${p.nome} disponível para locação higienizada e conferida.`,
      medidas: p.medidas || 'Medidas sob consulta',
      temas: p.temas,
      cores: p.cores,
      fotos: photos,
      priceMode: ov?.priceMode ?? (p.sobConsulta ? 'sob_consulta' : 'exibir'),
      valorLocacaoCents: p.valorLocacaoCents,
      featured: ov?.featured ?? idx < 4,
      novidade: ov?.novidade ?? idx >= Math.max(0, visibleRawProducts.length - 3),
      similaresSlugs: p.similaresIds
        .map((sid) => slugByProductId.get(sid))
        .filter((s): s is string => Boolean(s)),
    };
  });

  const publicCategories: PublicVitrineCategory[] = input.categories
    .filter((c) => !c.paiId && !hiddenSet.has(c.id))
    .map((c) => ({
      id: c.id,
      slug: slugifyText(c.nome),
      nome: c.nome,
      cor: c.cor,
      icone: c.icone,
      count: publicProducts.filter((p) => p.categoriaId === c.id).length,
    }))
    .filter((c) => c.count > 0);

  const kitSlugSeen = new Map<string, number>();
  const publicKits: PublicVitrineKit[] = input.kits
    .filter((k) => {
      if (!k.ativo) return false;
      const ov = input.kitOverrides[k.id];
      if (ov) return ov.visible;
      return k.mostrarNaVitrine;
    })
    .sort((a, b) => {
      const oa = input.kitOverrides[a.id]?.order ?? 99;
      const ob = input.kitOverrides[b.id]?.order ?? 99;
      return oa - ob || a.nome.localeCompare(b.nome);
    })
    .map((k, idx) => {
      const baseSlug = slugifyText(k.nome);
      const count = kitSlugSeen.get(baseSlug) ?? 0;
      kitSlugSeen.set(baseSlug, count + 1);
      const slug = count === 0 ? baseSlug : `${baseSlug}-${count + 1}`;
      const ov = input.kitOverrides[k.id];
      const econ = computeKitEconomics(k, input.products);
      const fallbackImg =
        idx % 2 === 0 ? VITRINE_MEDIA_ASSETS.themeGold : VITRINE_MEDIA_ASSETS.themeBoho;

      return {
        id: k.id,
        slug,
        nome: k.nome,
        tema: k.tema,
        descricao: k.descricao || `Combo completo ${k.tema} pronto para facilitar seu evento.`,
        capacidadePessoas: k.capacidadePessoas,
        fotos: k.fotos.length > 0 ? k.fotos : [fallbackImg],
        itensNomes: k.itens.map((entry) => ({
          nome: rawProductsById.get(entry.productId)?.nome ?? 'Peça do acervo',
          quantidade: entry.quantidade,
        })),
        priceMode: ov?.priceMode ?? 'exibir',
        precoKitCents: k.precoKitCents,
        economiaCents: econ.savingsCents,
        featured: ov?.featured ?? true,
        novidade: ov?.novidade ?? idx === 0,
      };
    });

  // Só publica álbuns que possuem autorização explícita de uso de imagem (LGPD)!
  const publicGallery: PublicGalleryAlbum[] = input.albums
    .filter((a) => a.autorizacaoUsoImagem)
    .map((album) => {
      const albumPhotos = input.photos
        .filter((ph) => ph.albumId === album.id && ph.usarNaVitrine)
        .sort((a, b) => a.ordem - b.ordem)
        .map((ph) => ({ url: ph.dataUrl, legenda: ph.legenda || album.nome }));
      return {
        id: album.id,
        nome: album.nome,
        tema: album.tema,
        descricao: album.descricao,
        fotos:
          albumPhotos.length > 0
            ? albumPhotos
            : [{ url: VITRINE_MEDIA_ASSETS.galleryParty, legenda: album.nome }],
      };
    });

  const availability = buildPublicAvailability12Months({
    products: publicProducts,
    rawProductsById,
    rentals: input.rentals,
    maintenanceOrders: input.maintenanceOrders,
    thirdPartyItems: input.thirdPartyItems,
    rentalRules: input.rentalRules,
    todayIso: input.todayIso,
    generatedAtLabel: `${formatDateBR(input.todayIso).slice(0, 5)} às ${input.nowTimeLabel}`,
  });

  const hashPayload = JSON.stringify({
    title: input.config.siteTitle,
    products: publicProducts.map((p) => [p.id, p.valorLocacaoCents, p.priceMode, p.featured]),
    kits: publicKits.map((k) => [k.id, k.precoKitCents, k.priceMode]),
    availCount: Object.keys(availability.byProductDate).length,
  });

  return {
    config: input.config,
    categories: publicCategories,
    products: publicProducts,
    kits: publicKits,
    gallery: publicGallery,
    availability,
    contentHash: simpleHash(hashPayload),
  };
}

/**
 * Monta mensagem organizada para WhatsApp (e divide/oferece cópia se passar de 1.600 chars).
 */
export function buildWhatsAppOrderMessages(input: {
  config: VitrineConfig;
  cart: VitrineCartItem[];
  form: VitrineBudgetRequest;
  availability: PublicAvailabilityPayload;
}): {
  messages: string[];
  primaryUrl: string;
  needsSplit: boolean;
  estimatedTotalCents: Cents;
  hasConsultOnly: boolean;
} {
  let estimatedTotalCents = 0;
  let hasConsultOnly = false;

  const itemLines = input.cart.map((item, idx) => {
    const lineCents =
      item.priceMode === 'sob_consulta'
        ? 0
        : multiplyCents(item.unitCents, item.quantidade);
    if (item.priceMode === 'sob_consulta') hasConsultOnly = true;
    else estimatedTotalCents += lineCents;

    const status =
      item.kind === 'produto' && input.form.dataEvento
        ? lookupProductDateAvailability(input.availability, item.id, input.form.dataEvento)
        : 'consulte';

    const priceText =
      item.priceMode === 'sob_consulta'
        ? 'Sob consulta'
        : `${formatPublicPrice(item.priceMode, item.unitCents)} (est. ${formatBRL(lineCents)})`;

    return `${idx + 1}. ${item.quantidade}x ${item.nome} — ${priceText} [${AVAILABILITY_LABELS[status].label}]`;
  });

  const headerLines = [
    input.config.orderIntroTemplate,
    '',
    `Cliente: ${input.form.nome || '(não informado)'}`,
    `WhatsApp: ${input.form.whatsapp || '(não informado)'}`,
    `Data do evento: ${input.form.dataEvento ? formatDateBR(input.form.dataEvento) : 'A definir'}`,
    `Retirada desejada: ${input.form.dataRetirada ? formatDateBR(input.form.dataRetirada) : 'A combinar'}`,
    `Convidados: ${input.form.convidados || 'A informar'} · Local: ${input.form.cidadeBairro || 'A informar'}`,
    input.form.fromInstagram ? 'Origem: Instagram (vitrine)' : 'Origem: Vitrine Online',
    '',
    'Itens do pedido:',
  ];

  const footerLines = [
    '',
    hasConsultOnly
      ? `Estimativa parcial dos itens com preço: ${formatBRL(estimatedTotalCents)} (+ itens sob consulta)`
      : `Estimativa inicial: ${formatBRL(estimatedTotalCents)} (frete e montagem a confirmar)`,
    input.form.observacoes ? `Observações: ${input.form.observacoes}` : '',
    'Isto é um pedido de orçamento, sem pagamento. Aguardo confirmação!',
  ].filter(Boolean);

  const fullText = [...headerLines, ...itemLines, ...footerLines].join('\n');
  const MAX_LEN = 1500;
  const messages: string[] = [];

  if (fullText.length <= MAX_LEN) {
    messages.push(fullText);
  } else {
    // Divide os itens em blocos menores para não estourar limite de URL no navegador do Instagram
    const head = headerLines.join('\n');
    let chunk = `${head}\n`;
    let part = 1;
    for (const line of itemLines) {
      if ((chunk + line).length > MAX_LEN - 180) {
        messages.push(`${chunk}\n(continua na mensagem ${part + 1})`);
        part += 1;
        chunk = `Pedido de ${input.form.nome || 'Cliente'} (parte ${part}):\n`;
      }
      chunk += `${line}\n`;
    }
    messages.push(`${chunk}${footerLines.join('\n')}`);
  }

  return {
    messages,
    primaryUrl: defaultWhatsAppProvider.buildSendUrl(input.config.whatsappNumber, messages[0]),
    needsSplit: messages.length > 1,
    estimatedTotalCents,
    hasConsultOnly,
  };
}

/**
 * Gera imagem OpenGraph 1200x630 em SVG nítido para compartilhamento em Instagram/WhatsApp.
 */
export function buildOpenGraphSvg1200x630(input: {
  siteTitle: string;
  eyebrow: string;
  title: string;
  subtitle: string;
  accentHex: string;
}): string {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">` +
    `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#071654"/><stop offset="100%" stop-color="#112D96"/></linearGradient></defs>` +
    `<rect width="1200" height="630" fill="url(#g)"/>` +
    `<rect x="56" y="56" width="1088" height="518" rx="28" fill="none" stroke="#DFBC72" stroke-opacity="0.45" stroke-width="2"/>` +
    `<text x="104" y="140" fill="#DFBC72" font-family="system-ui, sans-serif" font-size="24" font-weight="700" letter-spacing="3">${escapeHtml(input.eyebrow.toUpperCase())}</text>` +
    `<text x="104" y="258" fill="#FFFFFF" font-family="Georgia, serif" font-size="54" font-weight="700">${escapeHtml(input.title.slice(0, 36))}</text>` +
    `<text x="104" y="332" fill="#D5D0EA" font-family="system-ui, sans-serif" font-size="28">${escapeHtml(input.subtitle.slice(0, 68))}</text>` +
    `<rect x="104" y="438" width="380" height="64" rx="14" fill="${escapeHtml(input.accentHex)}"/>` +
    `<text x="136" y="480" fill="#FFFFFF" font-family="system-ui, sans-serif" font-size="24" font-weight="700">Pedir orçamento no WhatsApp</text>` +
    `<text x="104" y="544" fill="#9E96C0" font-family="system-ui, sans-serif" font-size="22">${escapeHtml(input.siteTitle)}</text>` +
    `</svg>`
  );
}

export function buildInstagramCaption(input: {
  config: VitrineConfig;
  itemTitle: string;
  itemUrl: string;
  priceText: string;
  measures?: string;
}): string {
  return [
    `✨ ${input.itemTitle} — ${input.priceText}`,
    input.measures ? `📐 Medidas: ${input.measures}` : '',
    `📅 Consulte disponibilidade para a data da sua festa e peça o orçamento pelo link:`,
    `👉 ${input.itemUrl}`,
    '',
    input.config.instagramHandle
      ? `Ou clique no link da nossa bio ${input.config.instagramHandle}`
      : 'Ou clique no link da nossa bio',
    `#decoracaodefestas #locacaodepecas #mesaposta #eventos #festas`,
  ]
    .filter(Boolean)
    .join('\n');
}

function buildHtmlHead(input: {
  title: string;
  description: string;
  ogImagePath: string;
  canonicalUrl: string;
  jsonLd: object;
}): string {
  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(input.title)}</title>
  <meta name="description" content="${escapeHtml(input.description)}" />
  <link rel="canonical" href="${escapeHtml(input.canonicalUrl)}" />
  <meta property="og:type" content="website" />
  <meta property="og:title" content="${escapeHtml(input.title)}" />
  <meta property="og:description" content="${escapeHtml(input.description)}" />
  <meta property="og:image" content="${escapeHtml(input.ogImagePath)}" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta name="twitter:card" content="summary_large_image" />
  <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
  <link rel="stylesheet" href="/assets/vitrine.css" />
  <script type="application/ld+json">${JSON.stringify(input.jsonLd).replace(/</g, '\\u003c')}</script>
</head>`;
}

/**
 * Gera todos os arquivos estáticos do site (HTML multi-rota com URLs curtas, CSS responsivo mobile-first,
 * JS leve sem frameworks, JSON público sem dados internos, sitemap.xml, robots.txt e QR/OG SVGs).
 */
export function generateStaticVitrineFiles(
  snapshot: VitrineSiteSnapshot
): Array<{ path: string; content: string }> {
  const baseUrl = (snapshot.config.customDomain || snapshot.config.publishedUrl || 'https://zinc-vitrine.pages.dev').replace(/\/$/, '');
  const files: Array<{ path: string; content: string }> = [];

  // Dados públicos estritamente filtrados (ZERO custo, fornecedor, estoque exato ou cliente)
  const publicBundle = {
    siteTitle: snapshot.config.siteTitle,
    tagline: snapshot.config.tagline,
    whatsappNumber: snapshot.config.whatsappNumber,
    instagramHandle: snapshot.config.instagramHandle,
    address: snapshot.config.address,
    openingHours: snapshot.config.openingHours,
    orderIntroTemplate: snapshot.config.orderIntroTemplate,
    generatedAtLabel: snapshot.availability.generatedAtLabel,
    categories: snapshot.categories,
    products: snapshot.products,
    kits: snapshot.kits,
    gallery: snapshot.gallery,
    availability: snapshot.availability,
  };

  files.push({
    path: 'assets/vitrine-data.json',
    content: JSON.stringify(publicBundle),
  });
  files.push({
    path: 'disponibilidade.json',
    content: JSON.stringify(snapshot.availability),
  });

  const vitrineTitle = resolveCompanyDisplayName(snapshot.config.siteTitle);
  const faviconInitial =
    (snapshot.config.logoText || vitrineTitle || DEFAULT_COMPANY_DISPLAY_NAME)
      .trim()
      .charAt(0)
      .toUpperCase() || 'S';

  files.push({
    path: 'favicon.svg',
    content: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="16" fill="${escapeHtml(snapshot.config.primaryColor)}"/><text x="32" y="42" text-anchor="middle" fill="#DFBC72" font-family="Georgia,serif" font-size="32" font-weight="700">${escapeHtml(faviconInitial)}</text></svg>`,
  });

  files.push({
    path: 'assets/qr-catalogo.svg',
    content: buildQrSvgMarkup(`${baseUrl}/links?origem=instagram`, 240),
  });

  // CSS leve mobile-first (meta < 2s em 4G, >= 44px touch targets, sem cookies)
  const css = `
:root{--bg:#F5F8FE;--surface:#FFFFFF;--ink:#0E1A3B;--muted:#526082;--border:#DCE3F2;--accent:${snapshot.config.primaryColor};--gold:${snapshot.config.goldColor};}
*{box-sizing:border-box}body{margin:0;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:var(--bg);color:var(--ink);line-height:1.5;padding-bottom:84px}
a{color:inherit;text-decoration:none}img{max-width:100%;display:block}
.wrap{max-width:1120px;margin:0 auto;padding:0 16px}
.topbar{position:sticky;top:0;z-index:20;background:rgba(255,255,255,.94);backdrop-filter:blur(8px);border-bottom:1px solid var(--border)}
.topbar-in{display:flex;align-items:center;justify-content:space-between;gap:16px;height:60px}
.brand{font-weight:800;font-size:1.05rem;white-space:nowrap}
.nav{display:flex;gap:14px;font-size:.86rem;color:var(--muted);overflow-x:auto}.nav a{white-space:nowrap}
.cta{background:var(--accent);color:#fff;padding:10px 16px;border-radius:10px;font-weight:700;font-size:.84rem;min-height:42px;display:inline-flex;align-items:center;border:none;cursor:pointer;white-space:nowrap}
.hero{padding:24px 0 16px}.hero-card{background:var(--surface);border:1px solid var(--border);border-radius:20px;padding:24px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:16px}
.card{background:var(--surface);border:1px solid var(--border);border-radius:16px;overflow:hidden;display:flex;flex-direction:column}
.card-body{padding:14px;display:flex;flex-direction:column;gap:6px;flex:1}
.price{font-weight:800;font-variant-numeric:tabular-nums;color:var(--accent)}
.muted{color:var(--muted);font-size:.84rem}
.bottom-bar{position:fixed;left:0;right:0;bottom:0;z-index:30;background:#fff;border-top:1px solid var(--border);padding:10px 16px;display:flex;align-items:center;justify-content:space-between;gap:12px}
.btn-wa{background:#15803D;color:#fff;border:none;border-radius:12px;padding:12px 18px;font-weight:700;font-size:.92rem;min-height:46px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:8px}
input,textarea,select{width:100%;padding:11px 12px;border:1px solid #CED8EC;border-radius:10px;font-size:.95rem;background:#fff;min-height:44px}
.link-btn{display:block;width:100%;padding:16px;border-radius:14px;border:1px solid var(--border);background:#fff;margin-bottom:10px;font-weight:700}
`;
  files.push({ path: 'assets/vitrine.css', content: css.trim() });

  // Script cliente leve para carrinho offline, origem Instagram e link WhatsApp
  const runtimeJs = `
(function(){
  var CART_KEY='${STORAGE_KEYS.vitrineCart}';
  var params=new URLSearchParams(window.location.search);
  if(params.get('origem')==='instagram'){try{sessionStorage.setItem('${STORAGE_KEYS.vitrineOriginIg}','1')}catch(e){}}
  function readCart(){try{return JSON.parse(localStorage.getItem(CART_KEY)||'[]')}catch(e){return[]}}
  function saveCart(c){try{localStorage.setItem(CART_KEY,JSON.stringify(c))}catch(e){console.warn('Armazenamento temporário indisponível.');}}
  function updateBar(){
    var c=readCart();var total=c.reduce(function(s,i){return s+(i.quantidade||1)},0);
    var el=document.getElementById('zinc-cart-count');if(el)el.textContent=String(total);
  }
  window.zincAddCart=function(item){
    var c=readCart();var ex=c.find(function(x){return x.id===item.id&&x.kind===item.kind});
    if(ex){ex.quantidade+=1}else{item.quantidade=1;c.push(item)}
    saveCart(c);updateBar();
  };
  document.addEventListener('DOMContentLoaded',updateBar);
})();
`.trim();
  files.push({ path: 'assets/vitrine.js', content: runtimeJs });

  const localBusinessSchema = {
    '@context': 'https://schema.org',
    '@type': 'LocalBusiness',
    name: snapshot.config.siteTitle,
    description: snapshot.config.tagline,
    address: snapshot.config.address,
    openingHours: snapshot.config.openingHours,
    url: baseUrl,
  };

  const navHtml = `
<header class="topbar">
  <div class="wrap topbar-in">
    <a class="brand" href="/">${escapeHtml(snapshot.config.logoText || snapshot.config.siteTitle)}</a>
    <nav class="nav">
      <a href="/">Início</a>
      <a href="/kits/">Kits</a>
      <a href="/galeria/">Galeria</a>
      <a href="/faq/">Dúvidas</a>
      <a href="/links/">Links</a>
    </nav>
    <a class="cta" href="/orcamento/">Orçamento (<span id="zinc-cart-count">0</span>)</a>
  </div>
</header>`;

  const bottomBarHtml = `
<div class="bottom-bar">
  <div class="muted">Atualizado em ${escapeHtml(snapshot.availability.generatedAtLabel)}</div>
  <a class="btn-wa" href="/orcamento/">Pedir orçamento no WhatsApp</a>
</div>
<script src="/assets/vitrine.js" defer></script>`;

  // 1) Página Inicial (/)
  const ogHomeSvg = buildOpenGraphSvg1200x630({
    siteTitle: snapshot.config.siteTitle,
    eyebrow: 'Catálogo Online',
    title: snapshot.config.siteTitle,
    subtitle: snapshot.config.tagline,
    accentHex: snapshot.config.primaryColor,
  });
  files.push({ path: 'og-home.svg', content: ogHomeSvg });

  const productCardsHtml = snapshot.products
    .slice(0, 12)
    .map(
      (p) => `
    <article class="card">
      <a href="/produto/${escapeHtml(p.slug)}/">
        <div class="card-body">
          <div class="muted">${escapeHtml(p.categoriaNome)}</div>
          <strong>${escapeHtml(p.nome)}</strong>
          <div class="price">${escapeHtml(formatPublicPrice(p.priceMode, p.valorLocacaoCents))}</div>
          <span class="muted">Ver detalhes e data →</span>
        </div>
      </a>
    </article>`
    )
    .join('');

  files.push({
    path: 'index.html',
    content: `${buildHtmlHead({
      title: `${snapshot.config.siteTitle} — Catálogo Online`,
      description: snapshot.config.tagline,
      ogImagePath: `${baseUrl}/og-home.svg`,
      canonicalUrl: `${baseUrl}/`,
      jsonLd: localBusinessSchema,
    })}
<body>
  ${navHtml}
  <main class="wrap">
    <section class="hero">
      <div class="hero-card">
        <h1>${escapeHtml(snapshot.config.bannerTitle)}</h1>
        <p class="muted">${escapeHtml(snapshot.config.bannerSubtitle)}</p>
        <p><a class="cta" href="/orcamento/">Montar pedido de orçamento</a></p>
      </div>
    </section>
    <section>
      <h2>Categorias</h2>
      <div class="grid">
        ${snapshot.categories
          .map(
            (c) =>
              `<a class="card" href="/categoria/${escapeHtml(c.slug)}/"><div class="card-body"><strong>${escapeHtml(c.nome)}</strong><span class="muted">${c.count} item(ns)</span></div></a>`
          )
          .join('')}
      </div>
    </section>
    <section style="margin-top:24px">
      <h2>Acervo em destaque</h2>
      <div class="grid">${productCardsHtml}</div>
    </section>
    <section style="margin-top:24px">
      <h2>Como funciona em 3 passos</h2>
      <p class="muted">1. Escolha as peças e kits · 2. Informe a data e envie no WhatsApp · 3. Receba a confirmação da equipe.</p>
      <p class="muted">${escapeHtml(snapshot.config.address)} · ${escapeHtml(snapshot.config.openingHours)}</p>
    </section>
  </main>
  ${bottomBarHtml}
</body></html>`,
  });

  // 2) Página Links estilo Linktree (/links/index.html)
  files.push({
    path: 'links/index.html',
    content: `${buildHtmlHead({
      title: `Links rápidos — ${snapshot.config.siteTitle}`,
      description: snapshot.config.tagline,
      ogImagePath: `${baseUrl}/og-home.svg`,
      canonicalUrl: `${baseUrl}/links/`,
      jsonLd: localBusinessSchema,
    })}
<body>
  <main class="wrap" style="max-width:460px;padding-top:28px">
    <h1 style="text-align:center">${escapeHtml(snapshot.config.siteTitle)}</h1>
    <p class="muted" style="text-align:center">${escapeHtml(snapshot.config.tagline)}</p>
    <div style="margin-top:20px">
      ${snapshot.config.linkTreeButtons
        .map(
          (b) =>
            `<a class="link-btn" href="${escapeHtml(b.targetPath)}"><div>${escapeHtml(b.label)}</div><div class="muted">${escapeHtml(b.subtitle)}</div></a>`
        )
        .join('')}
    </div>
  </main>
  ${bottomBarHtml}
</body></html>`,
  });

  // 3) Páginas de Categoria (/categoria/<slug>/index.html)
  for (const cat of snapshot.categories) {
    const ogCatSvg = buildOpenGraphSvg1200x630({
      siteTitle: snapshot.config.siteTitle,
      eyebrow: 'Categoria do Acervo',
      title: cat.nome,
      subtitle: `${cat.count} opções para sua festa no catálogo online`,
      accentHex: snapshot.config.primaryColor,
    });
    files.push({ path: `categoria/${cat.slug}/og.svg`, content: ogCatSvg });

    const catItems = snapshot.products.filter((p) => p.categoriaId === cat.id);
    files.push({
      path: `categoria/${cat.slug}/index.html`,
      content: `${buildHtmlHead({
        title: `${cat.nome} — ${snapshot.config.siteTitle}`,
        description: `Veja ${catItems.length} opções de ${cat.nome} para locação.`,
        ogImagePath: `${baseUrl}/categoria/${cat.slug}/og.svg`,
        canonicalUrl: `${baseUrl}/categoria/${cat.slug}/`,
        jsonLd: localBusinessSchema,
      })}
<body>
  ${navHtml}
  <main class="wrap" style="padding-top:20px">
    <h1>${escapeHtml(cat.nome)}</h1>
    <div class="grid">
      ${catItems
        .map(
          (p) =>
            `<a class="card" href="/produto/${escapeHtml(p.slug)}/"><div class="card-body"><strong>${escapeHtml(p.nome)}</strong><div class="price">${escapeHtml(formatPublicPrice(p.priceMode, p.valorLocacaoCents))}</div></div></a>`
        )
        .join('')}
    </div>
  </main>
  ${bottomBarHtml}
</body></html>`,
    });
  }

  // 4) Páginas Individuais de Produto (/produto/<slug>/index.html)
  for (const prod of snapshot.products) {
    const priceLabel = formatPublicPrice(prod.priceMode, prod.valorLocacaoCents);
    const ogProdSvg = buildOpenGraphSvg1200x630({
      siteTitle: snapshot.config.siteTitle,
      eyebrow: prod.categoriaNome,
      title: prod.nome,
      subtitle: `${priceLabel} · ${prod.medidas}`,
      accentHex: snapshot.config.primaryColor,
    });
    files.push({ path: `produto/${prod.slug}/og.svg`, content: ogProdSvg });

    const productSchema = {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: prod.nome,
      category: prod.categoriaNome,
      description: prod.descricao,
    };

    files.push({
      path: `produto/${prod.slug}/index.html`,
      content: `${buildHtmlHead({
        title: `${prod.nome} — ${snapshot.config.siteTitle}`,
        description: `${prod.descricao} (${priceLabel})`,
        ogImagePath: `${baseUrl}/produto/${prod.slug}/og.svg`,
        canonicalUrl: `${baseUrl}/produto/${prod.slug}/`,
        jsonLd: productSchema,
      })}
<body>
  ${navHtml}
  <main class="wrap" style="padding-top:20px">
    <a class="muted" href="/categoria/${escapeHtml(prod.categoriaSlug)}/">← ${escapeHtml(prod.categoriaNome)}</a>
    <h1>${escapeHtml(prod.nome)}</h1>
    <p>${escapeHtml(prod.descricao)}</p>
    <p class="muted">Medidas: ${escapeHtml(prod.medidas)}</p>
    <p class="price" style="font-size:1.25rem">${escapeHtml(priceLabel)}</p>
    <p class="muted">${escapeHtml(snapshot.availability.disclaimer)}</p>
    <button class="cta" onclick="zincAddCart(${escapeHtml(
      JSON.stringify({
        kind: 'produto',
        id: prod.id,
        slug: prod.slug,
        nome: prod.nome,
        priceMode: prod.priceMode,
        unitCents: prod.priceMode === 'sob_consulta' ? 0 : prod.valorLocacaoCents,
      })
    )})">Adicionar ao orçamento</button>
  </main>
  ${bottomBarHtml}
</body></html>`,
    });
  }

  // 5) Páginas de Kits (/kits/index.html + /kit/<slug>/index.html)
  files.push({
    path: 'kits/index.html',
    content: `${buildHtmlHead({
      title: `Kits por Tema — ${snapshot.config.siteTitle}`,
      description: 'Combos prontos com economia para festas e eventos.',
      ogImagePath: `${baseUrl}/og-home.svg`,
      canonicalUrl: `${baseUrl}/kits/`,
      jsonLd: localBusinessSchema,
    })}
<body>
  ${navHtml}
  <main class="wrap" style="padding-top:20px">
    <h1>Kits por Tema</h1>
    <div class="grid">
      ${snapshot.kits
        .map(
          (k) =>
            `<a class="card" href="/kit/${escapeHtml(k.slug)}/"><div class="card-body"><div class="muted">${escapeHtml(k.tema)}</div><strong>${escapeHtml(k.nome)}</strong><div class="price">${escapeHtml(formatPublicPrice(k.priceMode, k.precoKitCents))}</div></div></a>`
        )
        .join('')}
    </div>
  </main>
  ${bottomBarHtml}
</body></html>`,
  });

  for (const kit of snapshot.kits) {
    const priceLabel = formatPublicPrice(kit.priceMode, kit.precoKitCents);
    const ogKitSvg = buildOpenGraphSvg1200x630({
      siteTitle: snapshot.config.siteTitle,
      eyebrow: `Kit Tema · ${kit.tema}`,
      title: kit.nome,
      subtitle: `${priceLabel} · Economia de ${formatBRL(kit.economiaCents)}`,
      accentHex: snapshot.config.primaryColor,
    });
    files.push({ path: `kit/${kit.slug}/og.svg`, content: ogKitSvg });

    files.push({
      path: `kit/${kit.slug}/index.html`,
      content: `${buildHtmlHead({
        title: `${kit.nome} — ${snapshot.config.siteTitle}`,
        description: `${kit.descricao} (${priceLabel})`,
        ogImagePath: `${baseUrl}/kit/${kit.slug}/og.svg`,
        canonicalUrl: `${baseUrl}/kit/${kit.slug}/`,
        jsonLd: localBusinessSchema,
      })}
<body>
  ${navHtml}
  <main class="wrap" style="padding-top:20px">
    <a class="muted" href="/kits/">← Kits por tema</a>
    <h1>${escapeHtml(kit.nome)}</h1>
    <p>${escapeHtml(kit.descricao)}</p>
    <p class="price">${escapeHtml(priceLabel)} ${kit.economiaCents > 0 ? `(Economia de ${escapeHtml(formatBRL(kit.economiaCents))})` : ''}</p>
    <ul>
      ${kit.itensNomes.map((i) => `<li>${i.quantidade}x ${escapeHtml(i.nome)}</li>`).join('')}
    </ul>
    <button class="cta" onclick="zincAddCart(${escapeHtml(
      JSON.stringify({
        kind: 'kit',
        id: kit.id,
        slug: kit.slug,
        nome: kit.nome,
        priceMode: kit.priceMode,
        unitCents: kit.priceMode === 'sob_consulta' ? 0 : kit.precoKitCents,
      })
    )})">Adicionar kit ao orçamento</button>
  </main>
  ${bottomBarHtml}
</body></html>`,
    });
  }

  // 6) Galeria, Orçamento e FAQ
  files.push({
    path: 'galeria/index.html',
    content: `${buildHtmlHead({
      title: `Montagens Realizadas — ${snapshot.config.siteTitle}`,
      description: 'Inspirações de festas e eventos montados com nosso acervo.',
      ogImagePath: `${baseUrl}/og-home.svg`,
      canonicalUrl: `${baseUrl}/galeria/`,
      jsonLd: localBusinessSchema,
    })}
<body>
  ${navHtml}
  <main class="wrap" style="padding-top:20px">
    <h1>Montagens realizadas</h1>
    <div class="grid">
      ${snapshot.gallery
        .map(
          (g) =>
            `<article class="card"><div class="card-body"><div class="muted">${escapeHtml(g.tema)}</div><strong>${escapeHtml(g.nome)}</strong><p class="muted">${escapeHtml(g.descricao)}</p></div></article>`
        )
        .join('')}
    </div>
  </main>
  ${bottomBarHtml}
</body></html>`,
  });

  files.push({
    path: 'faq/index.html',
    content: `${buildHtmlHead({
      title: `Perguntas Frequentes — ${snapshot.config.siteTitle}`,
      description: 'Dúvidas sobre retirada, entrega, devolução e pagamento.',
      ogImagePath: `${baseUrl}/og-home.svg`,
      canonicalUrl: `${baseUrl}/faq/`,
      jsonLd: localBusinessSchema,
    })}
<body>
  ${navHtml}
  <main class="wrap" style="padding-top:20px">
    <h1>Perguntas frequentes</h1>
    ${snapshot.config.faqs
      .map(
        (f) =>
          `<details class="link-btn"><summary>${escapeHtml(f.pergunta)}</summary><p class="muted">${escapeHtml(f.resposta)}</p></details>`
      )
      .join('')}
  </main>
  ${bottomBarHtml}
</body></html>`,
  });

  files.push({
    path: 'orcamento/index.html',
    content: `${buildHtmlHead({
      title: `Pedir Orçamento — ${snapshot.config.siteTitle}`,
      description: 'Envie os itens escolhidos direto para o WhatsApp da equipe.',
      ogImagePath: `${baseUrl}/og-home.svg`,
      canonicalUrl: `${baseUrl}/orcamento/`,
      jsonLd: localBusinessSchema,
    })}
<body>
  ${navHtml}
  <main class="wrap" style="max-width:640px;padding-top:20px">
    <h1>Seu pedido de orçamento</h1>
    <p class="muted">Isto é um pedido de orçamento, sem pagamento. Responderemos em breve.</p>
    <p class="muted">${escapeHtml(snapshot.availability.disclaimer)} (Atualizado em ${escapeHtml(snapshot.availability.generatedAtLabel)})</p>
  </main>
  ${bottomBarHtml}
</body></html>`,
  });

  // 7) SEO: sitemap.xml e robots.txt
  const urls = [
    `${baseUrl}/`,
    `${baseUrl}/links/`,
    `${baseUrl}/kits/`,
    `${baseUrl}/galeria/`,
    `${baseUrl}/faq/`,
    `${baseUrl}/orcamento/`,
    ...snapshot.categories.map((c) => `${baseUrl}/categoria/${c.slug}/`),
    ...snapshot.products.map((p) => `${baseUrl}/produto/${p.slug}/`),
    ...snapshot.kits.map((k) => `${baseUrl}/kit/${k.slug}/`),
  ];

  files.push({
    path: 'sitemap.xml',
    content: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
      .map((u) => `  <url><loc>${escapeHtml(u)}</loc></url>`)
      .join('\n')}\n</urlset>`,
  });

  files.push({
    path: 'robots.txt',
    content: `User-agent: *\nAllow: /\nSitemap: ${baseUrl}/sitemap.xml\n`,
  });

  return files;
}

export function buildVitrineZipArchive(snapshot: VitrineSiteSnapshot): {
  bytes: Uint8Array;
  fileCount: number;
  files: Array<{ path: string; content: string }>;
} {
  const files = generateStaticVitrineFiles(snapshot);
  const bytes = createStoredZip(
    files.map((f) => ({ name: f.path, content: f.content }))
  );
  return { bytes, fileCount: files.length, files };
}
