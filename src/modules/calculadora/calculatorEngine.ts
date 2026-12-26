import type { CatalogItem } from '../catalogo/types';
import type { MaintenanceOrder, ThirdPartyRentalStock } from '../estoque/types';
import type { ThemeKit } from '../kits_galeria/types';
import type { OptionHold } from '../locacao/advanced/types';
import { checkItemAvailabilityForRental } from '../locacao/rentalAvailabilityEngine';
import type { RentalContract } from '../locacao/types';
import { sanitizeSpreadsheetCell } from '../relatorios/exportHelpers';
import { resolveCompanyDisplayName } from '../../config/brand.config';
import { formatDateBR, type LocalDate } from '../../shared/utils/dates';
import { formatBRL, multiplyCents, percentageOfCents } from '../../shared/utils/money';
import type {
  CalcAvailabilityStatus,
  CalcCategoryKey,
  CalcRequirementLine,
  CalcResolvedLine,
  CalculatorRatios,
  EventCalcInput,
  EventCalcResult,
  EventPresetId,
  EventPresetMeta,
  TableLayoutId,
} from './types';

export const DEFAULT_CALC_RATIOS: CalculatorRatios = {
  margemLoucasPercent: 10,
  margemCadeirasPercent: 5,
  tacasPorConvidado: 2,
  pratosPorConvidado: 1.5,
  guardanaposPorConvidado: 1,
  convidadosPorAparador: 60,
  convidadosPorBar: 100,
  convidadosPorBistro: 6,
  boleirasBase: 6,
  sinalPercentPadrao: 50,
  freteBaseCents: 18000,
};

export const TABLE_FORMAT_LABELS: Record<TableLayoutId, string> = {
  banquete_redondo: 'Banquete (mesas redondas)',
  imperial_retangular: 'Imperial (mesas retangulares)',
  coquetel: 'Coquetel (mesas bistrô)',
  misto: 'Misto (redondas + bistrôs)',
};

export const CALC_CATEGORY_LABELS: Record<CalcCategoryKey, string> = {
  mobiliario: 'Mobiliário',
  textil: 'Têxtil e Toalhas',
  mesa_posta: 'Mesa Posta e Louças',
  buffet_bar: 'Buffet e Bar',
  decoracao: 'Decoração e Mesa de Doces',
  infantil: 'Área Infantil',
};

export const EVENT_PRESETS: Record<EventPresetId, EventPresetMeta> = {
  casamento: {
    id: 'casamento',
    label: 'Casamento',
    descricao: 'Banquete completo com mesa posta, buffet, bar e mesa de doces.',
    defaultLayout: 'banquete_redondo',
    defaultSeats: 8,
    defaultMarginPercent: 10,
    incluirTextil: true,
    incluirLoucas: true,
    incluirBuffet: true,
    incluirBar: true,
    incluirDecoracao: true,
  },
  '15anos': {
    id: '15anos',
    label: '15 Anos',
    descricao: 'Combinação de mesas de convidados, lounges bistrô e pista/doces.',
    defaultLayout: 'misto',
    defaultSeats: 8,
    defaultMarginPercent: 10,
    incluirTextil: true,
    incluirLoucas: true,
    incluirBuffet: true,
    incluirBar: true,
    incluirDecoracao: true,
  },
  aniversario: {
    id: 'aniversario',
    label: 'Aniversário adulto',
    descricao: 'Estrutura prática com mesas, cadeiras, aparador e doces.',
    defaultLayout: 'banquete_redondo',
    defaultSeats: 8,
    defaultMarginPercent: 5,
    incluirTextil: true,
    incluirLoucas: true,
    incluirBuffet: true,
    incluirBar: false,
    incluirDecoracao: true,
  },
  corporativo: {
    id: 'corporativo',
    label: 'Corporativo / Confraternização',
    descricao: 'Foco em fluxo ágil, bistrôs ou mesas de apoio e coffee break.',
    defaultLayout: 'misto',
    defaultSeats: 8,
    defaultMarginPercent: 5,
    incluirTextil: true,
    incluirLoucas: true,
    incluirBuffet: true,
    incluirBar: true,
    incluirDecoracao: false,
  },
  formatura: {
    id: 'formatura',
    label: 'Formatura',
    descricao: 'Grande volume de assentos, toalhas padronizadas e bar.',
    defaultLayout: 'banquete_redondo',
    defaultSeats: 10,
    defaultMarginPercent: 10,
    incluirTextil: true,
    incluirLoucas: true,
    incluirBuffet: true,
    incluirBar: true,
    incluirDecoracao: true,
  },
  infantil: {
    id: 'infantil',
    label: 'Festa infantil',
    descricao: 'Mesas para famílias, espaço kids e suporte farto para doces.',
    defaultLayout: 'imperial_retangular',
    defaultSeats: 6,
    defaultMarginPercent: 8,
    incluirTextil: true,
    incluirLoucas: false,
    incluirBuffet: true,
    incluirBar: false,
    incluirDecoracao: true,
  },
  churrasco: {
    id: 'churrasco',
    label: 'Churrasco / Almoço',
    descricao: 'Configuração leve com assentos extras e poucos itens frágeis.',
    defaultLayout: 'imperial_retangular',
    defaultSeats: 8,
    defaultMarginPercent: 5,
    incluirTextil: true,
    incluirLoucas: true,
    incluirBuffet: true,
    incluirBar: true,
    incluirDecoracao: false,
  },
  jantar: {
    id: 'jantar',
    label: 'Jantar intimista',
    descricao: 'Mesa posta refinada com sousplats, guardanapos e taças.',
    defaultLayout: 'imperial_retangular',
    defaultSeats: 6,
    defaultMarginPercent: 10,
    incluirTextil: true,
    incluirLoucas: true,
    incluirBuffet: false,
    incluirBar: false,
    incluirDecoracao: true,
  },
};

function safePositiveInt(raw: number, fallback = 0): number {
  if (!Number.isFinite(raw)) return fallback;
  return Math.max(0, Math.floor(raw));
}

function applyMarginCeil(base: number, percent: number): number {
  const clamped = Number.isFinite(percent) ? Math.max(0, Math.min(50, percent)) : 0;
  return Math.ceil(Math.round(base * (100 + clamped) * 1000) / 100000);
}

function normalizeSearchText(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

/**
 * Calcula quantidades sugeridas de móveis, têxteis, louças, buffet e decoração
 * a partir do número de convidados, crianças, formato das mesas e margens.
 */
export function computeEventQuantities(
  input: EventCalcInput,
  ratios: CalculatorRatios = DEFAULT_CALC_RATIOS
): { lines: CalcRequirementLine[]; mesasConvidados: number; mesasBistro: number } {
  const adultos = safePositiveInt(input.convidados);
  const criancas = safePositiveInt(input.criancas);
  const totalPessoas = adultos + criancas;

  if (totalPessoas === 0) {
    return { lines: [], mesasConvidados: 0, mesasBistro: 0 };
  }

  const seatsPerTable = input.lugaresPorMesa === 6 || input.lugaresPorMesa === 10 ? input.lugaresPorMesa : 8;
  const lines: CalcRequirementLine[] = [];

  let mesasConvidados = 0;
  let mesasBistro = 0;

  // 1. Mobiliário principal
  if (input.formatoMesas === 'coquetel') {
    mesasBistro = Math.max(1, Math.ceil(adultos / Math.max(2, ratios.convidadosPorBistro)));
    const cadeirasApoio = Math.max(4, applyMarginCeil(Math.ceil(adultos * 0.4), ratios.margemCadeirasPercent));
    lines.push({
      key: 'mesas_bistro',
      categoria: 'mobiliario',
      nome: 'Mesas Bistrô / Coquetel',
      explicacao: `1 mesa para cada ${ratios.convidadosPorBistro} convidados`,
      keywords: ['bistro', 'coquetel', 'mesa alta'],
      quantidadeBase: Math.ceil(adultos / Math.max(2, ratios.convidadosPorBistro)),
      quantidadeSugerida: mesasBistro,
    });
    lines.push({
      key: 'cadeiras_adulto',
      categoria: 'mobiliario',
      nome: 'Cadeiras / Banquetas de apoio',
      explicacao: '40% dos convidados sentados simultaneamente + margem',
      keywords: ['cadeira', 'banqueta', 'tiffany'],
      quantidadeBase: Math.ceil(adultos * 0.4),
      quantidadeSugerida: cadeirasApoio,
    });
  } else {
    const seatedRatio = input.formatoMesas === 'misto' ? 0.75 : 1;
    const seatedAdults = Math.ceil(adultos * seatedRatio);
    mesasConvidados = Math.max(1, Math.ceil(seatedAdults / seatsPerTable));
    const chairsBase = seatedAdults;
    const chairsSuggested = applyMarginCeil(chairsBase, ratios.margemCadeirasPercent);

    lines.push({
      key: 'mesas_convidados',
      categoria: 'mobiliario',
      nome:
        input.formatoMesas === 'imperial_retangular'
          ? `Mesas Retangulares (${seatsPerTable} lugares)`
          : `Mesas Redondas (${seatsPerTable} lugares)`,
      explicacao: `${seatedAdults} lugares / ${seatsPerTable} por mesa`,
      keywords:
        input.formatoMesas === 'imperial_retangular'
          ? ['mesa retangular', 'pranchao', 'mesa madeira', 'mesa']
          : ['mesa redonda', 'mesa 1,80', 'mesa 1,50', 'mesa'],
      quantidadeBase: mesasConvidados,
      quantidadeSugerida: mesasConvidados,
    });

    lines.push({
      key: 'cadeiras_adulto',
      categoria: 'mobiliario',
      nome: 'Cadeiras para convidados',
      explicacao: `${chairsBase} lugares + ${ratios.margemCadeirasPercent}% de reserva`,
      keywords: ['cadeira tiffany', 'cadeira', 'dior', 'cross'],
      quantidadeBase: chairsBase,
      quantidadeSugerida: chairsSuggested,
    });

    if (input.formatoMesas === 'misto') {
      const standingAdults = Math.max(0, adultos - seatedAdults);
      mesasBistro = Math.max(1, Math.ceil(Math.max(standingAdults, 8) / Math.max(2, ratios.convidadosPorBistro)));
      lines.push({
        key: 'mesas_bistro',
        categoria: 'mobiliario',
        nome: 'Mesas Bistrô de apoio',
        explicacao: 'Área de circulação e coquetel (25% dos convidados)',
        keywords: ['bistro', 'coquetel', 'mesa alta'],
        quantidadeBase: mesasBistro,
        quantidadeSugerida: mesasBistro,
      });
    }
  }

  // 2. Área Infantil (quando há crianças)
  if (criancas > 0) {
    const mesasKids = Math.max(1, Math.ceil(criancas / 6));
    lines.push({
      key: 'mesas_infantil',
      categoria: 'infantil',
      nome: 'Mesas infantis (6 crianças/mesa)',
      explicacao: `${criancas} criança(s) em espaço dedicado`,
      keywords: ['infantil', 'kids', 'crianca', 'mesa baixa'],
      quantidadeBase: mesasKids,
      quantidadeSugerida: mesasKids,
    });
    lines.push({
      key: 'cadeiras_infantil',
      categoria: 'infantil',
      nome: 'Cadeiras infantis',
      explicacao: '1 por criança + 1 extra',
      keywords: ['cadeira infantil', 'cadeira kids', 'cadeira'],
      quantidadeBase: criancas,
      quantidadeSugerida: criancas + 1,
    });
  }

  // 3. Têxtil / Toalhas
  if (input.incluirTextil) {
    if (mesasConvidados > 0) {
      lines.push({
        key: 'toalhas_mesa',
        categoria: 'textil',
        nome: 'Toalhas para mesas de convidados',
        explicacao: '1 por mesa + 1 reserva para imprevistos',
        keywords: ['toalha', 'oxford', 'jacquard', 'linho'],
        quantidadeBase: mesasConvidados,
        quantidadeSugerida: mesasConvidados + 1,
      });
    }
    if (mesasBistro > 0) {
      lines.push({
        key: 'capas_bistro',
        categoria: 'textil',
        nome: 'Toalhas / capas para bistrô',
        explicacao: '1 capa por mesa bistrô',
        keywords: ['capa bistro', 'toalha bistro', 'toalha'],
        quantidadeBase: mesasBistro,
        quantidadeSugerida: mesasBistro,
      });
    }
    const guardBase = Math.ceil(totalPessoas * Math.max(0.5, ratios.guardanaposPorConvidado));
    lines.push({
      key: 'guardanapos',
      categoria: 'textil',
      nome: 'Guardanapos de tecido',
      explicacao: `${ratios.guardanaposPorConvidado}/pessoa + ${input.margemSegurancaPercent}% reserva`,
      keywords: ['guardanapo', 'tecido', 'linho'],
      quantidadeBase: guardBase,
      quantidadeSugerida: applyMarginCeil(guardBase, input.margemSegurancaPercent),
    });
  }

  // 4. Mesa posta e louças
  if (input.incluirLoucas) {
    const seatedPlaces = input.formatoMesas === 'coquetel' ? Math.ceil(adultos * 0.4) : adultos;
    lines.push({
      key: 'sousplat',
      categoria: 'mesa_posta',
      nome: 'Sousplats / Jogos americanos',
      explicacao: '1 por lugar sentado + margem',
      keywords: ['sousplat', 'americano', 'dourado', 'rattan'],
      quantidadeBase: seatedPlaces,
      quantidadeSugerida: applyMarginCeil(seatedPlaces, input.margemSegurancaPercent),
    });

    const pratosBase = Math.ceil(totalPessoas * Math.max(1, ratios.pratosPorConvidado));
    lines.push({
      key: 'pratos',
      categoria: 'mesa_posta',
      nome: 'Pratos (principal + apoio/sobremesa)',
      explicacao: `${ratios.pratosPorConvidado} por convidado + ${input.margemSegurancaPercent}% quebra`,
      keywords: ['prato', 'porcelana', 'louca'],
      quantidadeBase: pratosBase,
      quantidadeSugerida: applyMarginCeil(pratosBase, input.margemSegurancaPercent),
    });

    const tacasBase = Math.ceil(totalPessoas * Math.max(1, ratios.tacasPorConvidado));
    lines.push({
      key: 'tacas',
      categoria: 'mesa_posta',
      nome: 'Taças / Copos de vidro',
      explicacao: `${ratios.tacasPorConvidado} por convidado + ${input.margemSegurancaPercent}% quebra`,
      keywords: ['taca', 'copo', 'cristal', 'bico de jaca'],
      quantidadeBase: tacasBase,
      quantidadeSugerida: applyMarginCeil(tacasBase, input.margemSegurancaPercent),
    });

    const talheresBase = totalPessoas;
    lines.push({
      key: 'talheres',
      categoria: 'mesa_posta',
      nome: 'Conjuntos de talheres',
      explicacao: '1 conjunto por convidado + reserva',
      keywords: ['talher', 'faqueiro', 'garfo', 'faca'],
      quantidadeBase: talheresBase,
      quantidadeSugerida: applyMarginCeil(talheresBase, input.margemSegurancaPercent),
    });
  }

  // 5. Buffet e Bar
  if (input.incluirBuffet) {
    const aparadores = Math.max(1, Math.ceil(totalPessoas / Math.max(20, ratios.convidadosPorAparador)));
    lines.push({
      key: 'aparadores',
      categoria: 'buffet_bar',
      nome: 'Aparadores / Mesas de buffet',
      explicacao: `1 ilha para cada ${ratios.convidadosPorAparador} pessoas`,
      keywords: ['aparador', 'buffet', 'mesa apoio', 'mesa'],
      quantidadeBase: aparadores,
      quantidadeSugerida: aparadores,
    });
    const rechauds = Math.max(2, Math.ceil(totalPessoas / 45));
    lines.push({
      key: 'bandejas_buffet',
      categoria: 'buffet_bar',
      nome: 'Bandejas / Rechauds de serviço',
      explicacao: 'Mínimo de 2 peças para fluxo de servir',
      keywords: ['bandeja', 'rechaud', 'travessa', 'inox'],
      quantidadeBase: rechauds,
      quantidadeSugerida: rechauds,
    });
  }

  if (input.incluirBar) {
    const balcoes = Math.max(1, Math.ceil(adultos / Math.max(30, ratios.convidadosPorBar)));
    lines.push({
      key: 'balcao_bar',
      categoria: 'buffet_bar',
      nome: 'Balcões / Pontos de bar',
      explicacao: `1 ponto para cada ${ratios.convidadosPorBar} adultos`,
      keywords: ['bar', 'balcao', 'champanheira', 'suqueira'],
      quantidadeBase: balcoes,
      quantidadeSugerida: balcoes,
    });
  }

  // 6. Decoração e Mesa de Doces
  if (input.incluirDecoracao) {
    const centros = Math.max(1, mesasConvidados + Math.ceil(mesasBistro * 0.5));
    lines.push({
      key: 'centros_mesa',
      categoria: 'decoracao',
      nome: 'Vasos / Centros de mesa',
      explicacao: '1 por mesa de convidados + apoio nos bistrôs',
      keywords: ['vaso', 'arranjo', 'centro', 'castical', 'decor'],
      quantidadeBase: centros,
      quantidadeSugerida: centros,
    });
    const boleiras = Math.max(
      ratios.boleirasBase,
      Math.ceil(ratios.boleirasBase + totalPessoas / 50)
    );
    lines.push({
      key: 'boleiras',
      categoria: 'decoracao',
      nome: 'Boleiras e suportes de doces',
      explicacao: 'Base para mesa principal + reforço por porte',
      keywords: ['boleira', 'doce', 'suporte', 'bandeja'],
      quantidadeBase: boleiras,
      quantidadeSugerida: boleiras,
    });
    lines.push({
      key: 'mesa_bolo',
      categoria: 'decoracao',
      nome: 'Mesa principal (bolo e doces)',
      explicacao: 'Destaque central do evento',
      keywords: ['mesa bolo', 'mesa principal', 'aparador', 'trio cilindro', 'mesa'],
      quantidadeBase: 1,
      quantidadeSugerida: 1,
    });
  }

  return { lines, mesasConvidados, mesasBistro };
}

function findBestCatalogMatch(
  keywords: string[],
  catalog: CatalogItem[],
  manualProductId?: string
): CatalogItem | null {
  const active = catalog.filter(
    (item) => !item.excluidoEm && item.status === 'ativo' && item.tipo !== 'servico'
  );
  if (manualProductId) {
    const found = active.find((i) => i.id === manualProductId);
    if (found) return found;
  }

  for (const kw of keywords) {
    const normKw = normalizeSearchText(kw);
    const hit = active.find((item) => {
      const hay = normalizeSearchText(
        `${item.nome} ${item.codigo} ${item.tags.join(' ')} ${item.descricao}`
      );
      return hay.includes(normKw);
    });
    if (hit) return hit;
  }
  return null;
}

/**
 * Resolve o resultado completo da calculadora cruzando as linhas calculadas
 * com os produtos reais do catálogo e a disponibilidade nas datas do evento.
 */
export function resolveEventCalculation(params: {
  input: EventCalcInput;
  ratios?: CalculatorRatios;
  catalog: CatalogItem[];
  rentals: RentalContract[];
  maintenanceOrders: MaintenanceOrder[];
  thirdPartyItems: ThirdPartyRentalStock[];
  overridesQty?: Record<string, number>;
  overridesProductId?: Record<string, string>;
  todayIso?: LocalDate;
  kits?: ThemeKit[];
  optionHolds?: OptionHold[];
}): EventCalcResult {
  const ratios = params.ratios ?? DEFAULT_CALC_RATIOS;
  const { lines: baseLines, mesasConvidados, mesasBistro } = computeEventQuantities(
    params.input,
    ratios
  );

  const overridesQty = params.overridesQty ?? {};
  const overridesProductId = params.overridesProductId ?? {};

  const resolvedLines: CalcResolvedLine[] = baseLines.map((line) => {
    const rawOverride = overridesQty[line.key];
    const quantidadeFinal =
      typeof rawOverride === 'number' && Number.isFinite(rawOverride)
        ? Math.max(0, Math.floor(rawOverride))
        : line.quantidadeSugerida;

    const matched = findBestCatalogMatch(
      line.keywords,
      params.catalog,
      overridesProductId[line.key]
    );

    if (!matched) {
      return {
        ...line,
        quantidadeFinal,
        productId: null,
        productCodigo: '—',
        productNome: 'Vincule um item do catálogo',
        valorUnitarioCents: 0,
        valorReposicaoCents: 0,
        subtotalCents: 0,
        reposicaoSubtotalCents: 0,
        disponivelQty: null,
        faltamQty: 0,
        statusDisponibilidade: 'sem_vinculo' as CalcAvailabilityStatus,
      };
    }

    const avail = checkItemAvailabilityForRental(
      matched,
      Math.max(1, quantidadeFinal),
      params.input.dataRetirada,
      params.input.dataDevolucao,
      params.catalog,
      params.rentals,
      params.maintenanceOrders,
      params.thirdPartyItems,
      { todayIso: params.todayIso, kits: params.kits, optionHolds: params.optionHolds }
    );

    const statusDisponibilidade: CalcAvailabilityStatus =
      quantidadeFinal === 0 ? 'disponivel' : avail.status;
    const faltamQty = Math.max(0, quantidadeFinal - avail.availableQty);

    return {
      ...line,
      quantidadeFinal,
      productId: matched.id,
      productCodigo: matched.codigo,
      productNome: matched.nome,
      valorUnitarioCents: matched.valorLocacaoCents,
      valorReposicaoCents: matched.valorReposicaoCents,
      subtotalCents: multiplyCents(matched.valorLocacaoCents, quantidadeFinal),
      reposicaoSubtotalCents: multiplyCents(matched.valorReposicaoCents, quantidadeFinal),
      disponivelQty: avail.availableQty,
      faltamQty,
      statusDisponibilidade,
    };
  });

  const totalPecas = resolvedLines.reduce((sum, l) => sum + l.quantidadeFinal, 0);
  const subtotalCents = resolvedLines.reduce((sum, l) => sum + l.subtotalCents, 0);
  const reposicaoTotalCents = resolvedLines.reduce((sum, l) => sum + l.reposicaoSubtotalCents, 0);
  const freteCents = params.input.incluirFrete
    ? Math.max(0, Math.round(Number.isFinite(params.input.freteCents) ? params.input.freteCents : 0))
    : 0;
  const clampedDiscPct = Number.isFinite(params.input.descontoPercent)
    ? Math.max(0, Math.min(50, params.input.descontoPercent))
    : 0;
  const descontoCents = percentageOfCents(subtotalCents, clampedDiscPct);
  const totalCents = Math.max(0, subtotalCents + freteCents - descontoCents);
  const sinalPercent = Math.max(0, Math.min(100, ratios.sinalPercentPadrao));
  const sinalCents = percentageOfCents(totalCents, sinalPercent);

  const itensDisponiveis = resolvedLines.filter((l) => l.statusDisponibilidade === 'disponivel').length;
  const itensComFalta = resolvedLines.filter(
    (l) => l.statusDisponibilidade === 'parcial' || l.statusDisponibilidade === 'indisponivel'
  ).length;
  const itensSemVinculo = resolvedLines.filter((l) => l.statusDisponibilidade === 'sem_vinculo').length;

  return {
    input: params.input,
    lines: resolvedLines,
    summary: {
      totalPessoas: safePositiveInt(params.input.convidados) + safePositiveInt(params.input.criancas),
      mesasConvidados,
      mesasBistro,
      totalPecas,
      subtotalCents,
      freteCents,
      descontoCents,
      totalCents,
      sinalPercent,
      sinalCents,
      reposicaoTotalCents,
      itensDisponiveis,
      itensComFalta,
      itensSemVinculo,
    },
  };
}

export function buildCalculatorWhatsAppText(
  result: EventCalcResult,
  companyName?: string | null
): string {
  const preset = EVENT_PRESETS[result.input.eventoTipo];
  const header = [
    `*Estimativa de Evento — ${resolveCompanyDisplayName(companyName)}*`,
    `Tipo: ${preset.label} (${TABLE_FORMAT_LABELS[result.input.formatoMesas]})`,
    `Pessoas: ${result.input.convidados} adulto(s)${result.input.criancas > 0 ? ` + ${result.input.criancas} criança(s)` : ''}`,
    `Evento: ${formatDateBR(result.input.dataEvento)} | Retirada: ${formatDateBR(result.input.dataRetirada)} | Devolução: ${formatDateBR(result.input.dataDevolucao)}`,
    '',
    '*Lista sugerida:*',
  ];

  const itemLines = result.lines
    .filter((l) => l.quantidadeFinal > 0)
    .map((l) => {
      const unitInfo = l.productId
        ? `${l.productNome} — ${formatBRL(l.subtotalCents)}`
        : `${l.nome} (sob consulta)`;
      return `• ${l.quantidadeFinal}x ${unitInfo}`;
    });

  const footer = [
    '',
    `Subtotal estimado: ${formatBRL(result.summary.subtotalCents)}`,
    result.summary.freteCents > 0 ? `Frete/entrega estimado: ${formatBRL(result.summary.freteCents)}` : '',
    result.summary.descontoCents > 0 ? `Desconto aplicado: -${formatBRL(result.summary.descontoCents)}` : '',
    `*Valor único estimado: ${formatBRL(result.summary.totalCents)}*`,
    `Sinal sugerido (${result.summary.sinalPercent}%): ${formatBRL(result.summary.sinalCents)}`,
    '',
    '_Estimativa inicial sujeita a confirmação de estoque e valores finais._',
  ].filter(Boolean);

  return [...header, ...itemLines, ...footer].join('\n');
}

export function buildCalculatorCsv(result: EventCalcResult): string {
  const headers = [
    'Categoria',
    'Item sugerido',
    'Produto vinculado',
    'Codigo',
    'Qtd sugerida',
    'Qtd final',
    'Valor unitario',
    'Subtotal',
    'Disponivel na data',
    'Status',
  ];

  const rows = result.lines.map((l) => [
    CALC_CATEGORY_LABELS[l.categoria],
    l.nome,
    l.productNome,
    l.productCodigo,
    String(l.quantidadeSugerida),
    String(l.quantidadeFinal),
    formatBRL(l.valorUnitarioCents),
    formatBRL(l.subtotalCents),
    l.disponivelQty === null ? 'N/A' : String(l.disponivelQty),
    l.statusDisponibilidade === 'disponivel'
      ? 'Disponivel'
      : l.statusDisponibilidade === 'parcial'
      ? `Parcial (faltam ${l.faltamQty})`
      : l.statusDisponibilidade === 'indisponivel'
      ? 'Indisponivel'
      : 'Sem vinculo',
  ]);

  const encode = (cells: string[]) =>
    cells
      .map((cell) => {
        const safe = sanitizeSpreadsheetCell(cell);
        return safe.includes(';') || safe.includes('"') || safe.includes('\n')
          ? `"${safe.replace(/"/g, '""')}"`
          : safe;
      })
      .join(';');

  return '\uFEFF' + [encode(headers), ...rows.map(encode)].join('\r\n');
}
