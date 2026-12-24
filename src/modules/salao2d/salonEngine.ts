import type { CatalogItem } from '../catalogo/types';
import { checkItemAvailabilityForRental } from '../locacao/rentalAvailabilityEngine';
import type { OptionHold } from '../locacao/advanced/types';
import type { RentalContract } from '../locacao/types';
import type { MaintenanceOrder, ThirdPartyRentalStock } from '../estoque/types';
import type { RentalRules } from '../acesso/types';
import type {
  SalonCollisionIssue,
  SalonElement,
  SalonElementKind,
  SalonElementPreset,
  SalonLayout,
  SalonLayoutMetrics,
  SalonStockCheckLine,
} from './types';

export const SALON_ELEMENT_PRESETS: SalonElementPreset[] = [
  {
    kind: 'mesa_redonda',
    label: 'Mesa Redonda 1,60m (8 lug.)',
    shape: 'circle',
    widthM: 1.6,
    heightM: 1.6,
    seats: 8,
    color: '#163BB8',
    catalogHint: 'mesa redonda',
  },
  {
    kind: 'mesa_retangular',
    label: 'Mesa Imperial 2,40×1,00m (8 lug.)',
    shape: 'rect',
    widthM: 2.4,
    heightM: 1.0,
    seats: 8,
    color: '#1E40AF',
    catalogHint: 'mesa',
  },
  {
    kind: 'mesa_bistro',
    label: 'Bistrô 0,70m (2 lug.)',
    shape: 'circle',
    widthM: 0.7,
    heightM: 0.7,
    seats: 2,
    color: '#0F766E',
    catalogHint: 'bistro',
  },
  {
    kind: 'cadeira',
    label: 'Conjunto 4 Cadeiras Tiffany',
    shape: 'rect',
    widthM: 1.0,
    heightM: 1.0,
    seats: 4,
    color: '#475569',
    catalogHint: 'cadeira',
  },
  {
    kind: 'aparador',
    label: 'Mesa Bolo / Aparador 2,20×0,90m',
    shape: 'rect',
    widthM: 2.2,
    heightM: 0.9,
    seats: 0,
    color: '#B45309',
    catalogHint: 'aparador',
  },
  {
    kind: 'lounge_sofa',
    label: 'Lounge Sofá + Poltronas (6 lug.)',
    shape: 'rect',
    widthM: 3.0,
    heightM: 2.0,
    seats: 6,
    color: '#7C3AED',
    catalogHint: 'sofa',
  },
  {
    kind: 'pista_danca',
    label: 'Pista de Dança 4,50×4,50m',
    shape: 'rect',
    widthM: 4.5,
    heightM: 4.5,
    seats: 0,
    color: '#0E7490',
    catalogHint: 'pista',
  },
  {
    kind: 'palco',
    label: 'Palco / Banda / DJ 4,00×2,50m',
    shape: 'rect',
    widthM: 4.0,
    heightM: 2.5,
    seats: 0,
    color: '#334155',
    catalogHint: 'palco',
  },
  {
    kind: 'arco_floral',
    label: 'Painel / Arco Floral 3,00×0,60m',
    shape: 'rect',
    widthM: 3.0,
    heightM: 0.6,
    seats: 0,
    color: '#BE185D',
    catalogHint: 'arco',
  },
  {
    kind: 'bar',
    label: 'Bar de Drinks 2,50×1,20m',
    shape: 'rect',
    widthM: 2.5,
    heightM: 1.2,
    seats: 0,
    color: '#0369A1',
    catalogHint: 'bar',
  },
  {
    kind: 'buffet',
    label: 'Ilha de Buffet 3,20×1,00m',
    shape: 'rect',
    widthM: 3.2,
    heightM: 1.0,
    seats: 0,
    color: '#15803D',
    catalogHint: 'buffet',
  },
  {
    kind: 'entrada',
    label: 'Porta / Recepção 1,60×0,40m',
    shape: 'rect',
    widthM: 1.6,
    heightM: 0.4,
    seats: 0,
    color: '#047857',
    catalogHint: '',
  },
  {
    kind: 'pilar',
    label: 'Pilar / Obstáculo 0,60×0,60m',
    shape: 'rect',
    widthM: 0.6,
    heightM: 0.6,
    seats: 0,
    color: '#991B1B',
    catalogHint: '',
  },
];

export function snapMeters(value: number, stepM: number): number {
  const safeStep = stepM > 0 ? stepM : 0.25;
  return Math.round(value / safeStep) * safeStep;
}

function getEffectiveBox(el: SalonElement): { x1: number; y1: number; x2: number; y2: number } {
  const rad = ((el.rotationDeg % 360) * Math.PI) / 180;
  const cos = Math.abs(Math.cos(rad));
  const sin = Math.abs(Math.sin(rad));
  const w = el.shape === 'circle' ? el.widthM : el.widthM * cos + el.heightM * sin;
  const h = el.shape === 'circle' ? el.heightM : el.widthM * sin + el.heightM * cos;
  const cx = el.xM + el.widthM / 2;
  const cy = el.yM + el.heightM / 2;
  return {
    x1: cx - w / 2,
    y1: cy - h / 2,
    x2: cx + w / 2,
    y2: cy + h / 2,
  };
}

export function detectSalonCollisions(layout: SalonLayout): SalonCollisionIssue[] {
  const issues: SalonCollisionIssue[] = [];
  const marginTolerance = 0.02;

  for (const el of layout.elements) {
    const box = getEffectiveBox(el);
    if (
      box.x1 < -marginTolerance ||
      box.y1 < -marginTolerance ||
      box.x2 > layout.widthM + marginTolerance ||
      box.y2 > layout.lengthM + marginTolerance
    ) {
      issues.push({
        id: `oob-${el.id}`,
        elementAId: el.id,
        kind: 'out_of_bounds',
        message: `"${el.label}" ultrapassa os limites da planta (${layout.widthM.toFixed(1)}m × ${layout.lengthM.toFixed(1)}m).`,
      });
    }
  }

  for (let i = 0; i < layout.elements.length; i += 1) {
    for (let j = i + 1; j < layout.elements.length; j += 1) {
      const a = layout.elements[i];
      const b = layout.elements[j];
      if (a.kind === 'entrada' || b.kind === 'entrada') continue;
      const ba = getEffectiveBox(a);
      const bb = getEffectiveBox(b);

      if (a.shape === 'circle' && b.shape === 'circle') {
        const ax = a.xM + a.widthM / 2;
        const ay = a.yM + a.heightM / 2;
        const bx = b.xM + b.widthM / 2;
        const by = b.yM + b.heightM / 2;
        const dist = Math.hypot(ax - bx, ay - by);
        const minSum = (a.widthM + b.widthM) / 2 - 0.05;
        if (dist < minSum) {
          issues.push({
            id: `ov-${a.id}-${b.id}`,
            elementAId: a.id,
            elementBId: b.id,
            kind: 'overlap',
            message: `Sobreposição entre "${a.label}" e "${b.label}".`,
          });
        }
        continue;
      }

      const overlapX = Math.min(ba.x2, bb.x2) - Math.max(ba.x1, bb.x1);
      const overlapY = Math.min(ba.y2, bb.y2) - Math.max(ba.y1, bb.y1);
      if (overlapX > 0.05 && overlapY > 0.05) {
        issues.push({
          id: `ov-${a.id}-${b.id}`,
          elementAId: a.id,
          elementBId: b.id,
          kind: 'overlap',
          message: `Sobreposição entre "${a.label}" e "${b.label}".`,
        });
      }
    }
  }

  return issues;
}

export function computeSalonMetrics(
  layout: SalonLayout,
  context?: {
    catalogItems?: CatalogItem[];
    rentals?: RentalContract[];
    maintenanceOrders?: MaintenanceOrder[];
    thirdPartyItems?: ThirdPartyRentalStock[];
    optionHolds?: OptionHold[];
    rentalRules?: RentalRules;
  }
): SalonLayoutMetrics {
  const areaM2 = Math.max(1, Number((layout.widthM * layout.lengthM).toFixed(2)));
  let totalSeats = 0;
  let occupiedAreaM2 = 0;

  const demandByProduct = new Map<string, number>();

  for (const el of layout.elements) {
    totalSeats += Math.max(0, Math.round(el.seats || 0));
    const elArea =
      el.shape === 'circle'
        ? Math.PI * (el.widthM / 2) * (el.heightM / 2)
        : el.widthM * el.heightM;
    occupiedAreaM2 += elArea;

    if (el.productId) {
      const qty = Math.max(1, Math.round(el.linkedQty ?? (el.seats > 0 && el.kind === 'cadeira' ? el.seats : 1)));
      demandByProduct.set(el.productId, (demandByProduct.get(el.productId) ?? 0) + qty);
    }
  }

  const clampedOccupied = Math.min(areaM2, Number(occupiedAreaM2.toFixed(2)));
  const circulationPercent = Math.max(0, Math.round(((areaM2 - clampedOccupied) / areaM2) * 100));
  const seatCoveragePercent =
    layout.targetGuests > 0 ? Math.round((totalSeats / layout.targetGuests) * 100) : 100;

  const collisions = detectSalonCollisions(layout);
  const stockChecks: SalonStockCheckLine[] = [];

  if (context?.catalogItems && demandByProduct.size > 0) {
    const prodMap = new Map(context.catalogItems.map((p) => [p.id, p]));
    const refDate = layout.dataEvento || new Date().toISOString().slice(0, 10);

    for (const [productId, requiredQty] of demandByProduct.entries()) {
      const prod = prodMap.get(productId);
      if (!prod) continue;

      let availableQty = prod.estoqueTotal;
      if (
        context.rentals &&
        context.maintenanceOrders &&
        context.thirdPartyItems &&
        context.optionHolds &&
        context.rentalRules
      ) {
        const res = checkItemAvailabilityForRental(
          prod,
          requiredQty,
          refDate,
          refDate,
          context.catalogItems,
          context.rentals,
          context.maintenanceOrders,
          context.thirdPartyItems,
          {
            folgaPreparoHoras: context.rentalRules.folgaPreparoHoras,
            folgaHigienizacaoTextilHoras: context.rentalRules.folgaHigienizacaoTextilHoras,
            ignoreRentalId: layout.rentalId,
            optionHolds: context.optionHolds,
          }
        );
        availableQty = res.availableQty;
      }

      stockChecks.push({
        productId,
        productName: prod.nome,
        requiredQty,
        availableQty,
        ok: availableQty >= requiredQty,
      });
    }
  }

  return {
    areaM2,
    totalSeats,
    seatCoveragePercent,
    elementCount: layout.elements.length,
    occupiedAreaM2: clampedOccupied,
    circulationPercent,
    collisions,
    stockChecks,
    hasStockAlert: stockChecks.some((c) => !c.ok),
  };
}

function escapeHtml(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function fitSalonLabel(
  rawLabel: string,
  boxWidthPx: number,
  maxFontSize = 10
): { text: string; fontSize: number } {
  const label = String(rawLabel ?? '').trim();
  if (!label) return { text: '', fontSize: maxFontSize };
  const innerWidth = Math.max(24, boxWidthPx - 10);
  const candidates = [maxFontSize, 9.25, 8.5, 7.75];
  for (const fontSize of candidates) {
    if (fontSize > maxFontSize) continue;
    if (label.length * (fontSize * 0.56) <= innerWidth) {
      return { text: label, fontSize };
    }
  }
  const minFont = 7.75;
  const maxChars = Math.max(4, Math.floor(innerWidth / (minFont * 0.56)) - 1);
  return {
    text: label.length > maxChars ? `${label.slice(0, maxChars)}…` : label,
    fontSize: minFont,
  };
}

export function buildSalonBlueprintSvg(layout: SalonLayout): string {
  const pxPerMeter = 52;
  const pad = 36;
  const wPx = Math.round(layout.widthM * pxPerMeter);
  const hPx = Math.round(layout.lengthM * pxPerMeter);
  const totalW = wPx + pad * 2;
  const totalH = hPx + pad * 2;

  const gridLines: string[] = [];
  for (let x = 0; x <= layout.widthM + 0.001; x += 1) {
    const px = pad + x * pxPerMeter;
    gridLines.push(
      `<line x1="${px}" y1="${pad}" x2="${px}" y2="${pad + hPx}" stroke="#E2E8F0" stroke-width="1"/>`
    );
    gridLines.push(
      `<text x="${px}" y="${pad - 10}" font-size="10" fill="#64748B" text-anchor="middle">${x}m</text>`
    );
  }
  for (let y = 0; y <= layout.lengthM + 0.001; y += 1) {
    const py = pad + y * pxPerMeter;
    gridLines.push(
      `<line x1="${pad}" y1="${py}" x2="${pad + wPx}" y2="${py}" stroke="#E2E8F0" stroke-width="1"/>`
    );
    gridLines.push(
      `<text x="${pad - 10}" y="${py + 4}" font-size="10" fill="#64748B" text-anchor="end">${y}m</text>`
    );
  }

  const shapes = layout.elements
    .map((el) => {
      const x = pad + el.xM * pxPerMeter;
      const y = pad + el.yM * pxPerMeter;
      const w = el.widthM * pxPerMeter;
      const h = el.heightM * pxPerMeter;
      const cx = x + w / 2;
      const cy = y + h / 2;
      const fitted = fitSalonLabel(el.label, el.shape === 'circle' ? w * 0.92 : w, 10);
      const labelY = el.seats > 0 ? cy - 2 : cy + fitted.fontSize * 0.35;
      const shapeTag =
        el.shape === 'circle'
          ? `<ellipse cx="${cx}" cy="${cy}" rx="${w / 2}" ry="${h / 2}" fill="${escapeHtml(el.color)}22" stroke="${escapeHtml(el.color)}" stroke-width="2"/>`
          : `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="${escapeHtml(el.color)}22" stroke="${escapeHtml(el.color)}" stroke-width="2" transform="rotate(${el.rotationDeg} ${cx} ${cy})"/>`;
      const seatTag =
        el.seats > 0
          ? `<text x="${cx}" y="${cy + 10}" font-size="8.5" fill="#526082" text-anchor="middle">${el.seats} lug.</text>`
          : '';
      return `<g><title>${escapeHtml(el.label)}</title>${shapeTag}<text x="${cx}" y="${labelY}" font-size="${fitted.fontSize}" font-weight="600" fill="#0F172A" text-anchor="middle">${escapeHtml(fitted.text)}</text>${seatTag}</g>`;
    })
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${totalW} ${totalH}" width="${totalW}" height="${totalH}" style="background:#FFFFFF;font-family:sans-serif">
    ${gridLines.join('')}
    <rect x="${pad}" y="${pad}" width="${wPx}" height="${hPx}" fill="none" stroke="#0F172A" stroke-width="2.5"/>
    ${shapes}
  </svg>`;
}

export function buildSalonPrintableHtml(
  layout: SalonLayout,
  metrics: SalonLayoutMetrics,
  companyName: string
): string {
  const svg = buildSalonBlueprintSvg(layout);
  const rows = layout.elements
    .map(
      (el, idx) => `<tr>
        <td>${idx + 1}</td>
        <td>${escapeHtml(el.label)}</td>
        <td>${el.widthM.toFixed(2)}m × ${el.heightM.toFixed(2)}m</td>
        <td>${el.xM.toFixed(2)}m, ${el.yM.toFixed(2)}m</td>
        <td style="text-align:right">${el.seats}</td>
      </tr>`
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8"/>
<title>Planta 2D — ${escapeHtml(layout.nome)}</title>
<style>
  body { font-family: system-ui, -apple-system, sans-serif; color: #0E1A3B; margin: 24px; }
  h1 { margin: 0 0 4px; font-size: 20px; }
  .meta { color: #526082; font-size: 13px; margin-bottom: 16px; }
  .grid { display: flex; gap: 16px; margin-bottom: 16px; font-size: 13px; border: 1px solid #CBD5E1; padding: 10px 14px; border-radius: 8px; }
  .svg-wrap { border: 1px solid #CBD5E1; border-radius: 8px; padding: 12px; text-align: center; overflow: hidden; }
  .svg-wrap svg { max-width: 100%; height: auto; }
  table { width: 100%; border-collapse: collapse; margin-top: 16px; font-size: 12px; }
  th, td { border: 1px solid #CBD5E1; padding: 6px 8px; text-align: left; }
  th { background: #F1F5F9; }
</style>
</head>
<body>
  <h1>${escapeHtml(layout.nome)}</h1>
  <div class="meta">${escapeHtml(companyName)} · Local: ${escapeHtml(layout.localNome || 'A definir')} · Evento: ${escapeHtml(layout.eventoTipo)}</div>
  <div class="grid">
    <div><strong>Dimensões:</strong> ${layout.widthM.toFixed(1)}m × ${layout.lengthM.toFixed(1)}m (${metrics.areaM2.toFixed(1)} m²)</div>
    <div><strong>Lugares previstos:</strong> ${metrics.totalSeats} / ${layout.targetGuests}</div>
    <div><strong>Circulação livre:</strong> ${metrics.circulationPercent}%</div>
    <div><strong>Elementos:</strong> ${metrics.elementCount}</div>
  </div>
  <div class="svg-wrap">${svg}</div>
  ${layout.observacoes ? `<p style="margin-top:12px;font-size:12px"><strong>Observações:</strong> ${escapeHtml(layout.observacoes)}</p>` : ''}
  <table>
    <thead>
      <tr><th>#</th><th>Elemento</th><th>Tamanho</th><th>Posição (X, Y)</th><th style="text-align:right">Lugares</th></tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>
</body>
</html>`;
}

export function createPresetElement(
  kind: SalonElementKind,
  id: string,
  xM = 1.5,
  yM = 1.5
): SalonElement {
  const preset = SALON_ELEMENT_PRESETS.find((p) => p.kind === kind) ?? SALON_ELEMENT_PRESETS[0];
  return {
    id,
    kind: preset.kind,
    label: preset.label.split(' (')[0],
    shape: preset.shape,
    xM,
    yM,
    widthM: preset.widthM,
    heightM: preset.heightM,
    rotationDeg: 0,
    seats: preset.seats,
    color: preset.color,
  };
}
