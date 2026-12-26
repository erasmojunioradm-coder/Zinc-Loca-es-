import { resolveCompanyDisplayName } from '../../config/brand.config';
import { formatDateBR, type LocalDate } from '../../shared/utils/dates';
import { formatBRL, multiplyCents, roundHalfUp, type Cents } from '../../shared/utils/money';
import type { CompanyInfo } from '../acesso/types';
import type { CatalogItem } from '../catalogo/types';
import { escapeHtml } from '../checklists/checklistEngine';
import type { LostDemandEntry, MaintenanceOrder } from '../estoque/types';
import { buildCsvContent } from '../relatorios/exportHelpers';
import type {
  PurchaseOrder,
  PurchaseOrderItem,
  PurchaseOrderStatus,
  RestockSuggestion,
} from './types';

export const PURCHASE_STATUS_META: Record<
  PurchaseOrderStatus,
  { label: string; bg: string; color: string }
> = {
  rascunho: { label: 'Rascunho', bg: '#F3F4F6', color: '#4B5563' },
  enviado: { label: 'Enviado ao fornecedor', bg: '#DBEAFE', color: '#1D4ED8' },
  recebido_parcial: { label: 'Recebido parcial', bg: '#FEF3C7', color: '#B45309' },
  recebido: { label: 'Recebido', bg: '#E7F8EE', color: '#15803D' },
  cancelado: { label: 'Cancelado', bg: '#FEE2E2', color: '#B91C1C' },
};

export function computeOrderTotalCents(
  items: Pick<PurchaseOrderItem, 'quantidade' | 'custoUnitarioCents'>[],
  freteCents: Cents,
  descontoCents: Cents
): Cents {
  const subtotal = items.reduce(
    (sum, item) =>
      sum + multiplyCents(Math.max(0, item.custoUnitarioCents || 0), Math.max(0, item.quantidade || 0)),
    0
  );
  const frete = Math.max(0, Math.round(freteCents || 0));
  const desconto = Math.max(0, Math.round(descontoCents || 0));
  return Math.max(0, subtotal + frete - desconto);
}

export function computeOrderReceiptProgress(order: PurchaseOrder): {
  totalOrdered: number;
  totalReceived: number;
  percent: number;
  complete: boolean;
} {
  const totalOrdered = order.itens.reduce((s, i) => s + Math.max(0, i.quantidade), 0);
  const totalReceived = order.itens.reduce(
    (s, i) => s + Math.min(Math.max(0, i.quantidade), Math.max(0, i.quantidadeRecebida)),
    0
  );
  const percent = totalOrdered > 0 ? roundHalfUp((totalReceived * 100) / totalOrdered) : 0;
  return {
    totalOrdered,
    totalReceived,
    percent: Math.min(100, percent),
    complete: totalOrdered > 0 && totalReceived >= totalOrdered,
  };
}

export function computeRestockSuggestions(params: {
  catalog: CatalogItem[];
  lostDemands: LostDemandEntry[];
  maintenanceOrders: MaintenanceOrder[];
}): RestockSuggestion[] {
  const lostByProduct = new Map<string, number>();
  for (const d of params.lostDemands) {
    lostByProduct.set(d.productId, (lostByProduct.get(d.productId) ?? 0) + Math.max(0, d.quantidadeFaltante));
  }

  const maintByProduct = new Map<string, number>();
  for (const m of params.maintenanceOrders) {
    if (m.status === 'concluida') continue;
    maintByProduct.set(m.productId, (maintByProduct.get(m.productId) ?? 0) + Math.max(0, m.quantidade));
  }

  const suggestions: RestockSuggestion[] = [];

  for (const item of params.catalog) {
    if (item.tipo === 'servico' || item.status === 'descontinuado') continue;
    const lost = lostByProduct.get(item.id) ?? 0;
    const maint = maintByProduct.get(item.id) ?? 0;
    const deficit = Math.max(0, item.estoqueMinimo - item.estoqueTotal);
    const availableGap = Math.max(0, deficit + lost + Math.floor(maint / 2));

    if (availableGap <= 0 && lost === 0 && deficit === 0) continue;

    const quantidadeSugerida = Math.max(1, deficit + lost + (maint >= 3 ? Math.ceil(maint / 2) : 0));
    const custoUnit = Math.max(
      0,
      item.custoCompraCents > 0 ? item.custoCompraCents : Math.round(item.valorReposicaoCents * 0.65)
    );

    const motivos: string[] = [];
    if (deficit > 0) motivos.push(`${deficit} abaixo do mínimo`);
    if (lost > 0) motivos.push(`${lost} demanda perdida`);
    if (maint > 0) motivos.push(`${maint} em manutenção`);

    const prioridade: RestockSuggestion['prioridade'] =
      item.estoqueTotal <= 0 || lost > 0
        ? 'alta'
        : deficit > 0
          ? 'media'
          : 'baixa';

    suggestions.push({
      productId: item.id,
      codigo: item.codigo,
      nome: item.nome,
      estoqueAtual: item.estoqueTotal,
      estoqueMinimo: item.estoqueMinimo,
      demandaPerdidaQtd: lost,
      emManutencaoQtd: maint,
      quantidadeSugerida,
      custoEstimadoUnitCents: custoUnit,
      totalEstimadoCents: multiplyCents(custoUnit, quantidadeSugerida),
      prioridade,
      motivo: motivos.join(' · ') || 'Reposição preventiva',
    });
  }

  const prioRank = { alta: 0, media: 1, baixa: 2 };
  return suggestions.sort(
    (a, b) => prioRank[a.prioridade] - prioRank[b.prioridade] || b.totalEstimadoCents - a.totalEstimadoCents
  );
}

export function buildSupplierWhatsAppMessage(params: {
  order: PurchaseOrder;
  company: CompanyInfo;
}): string {
  const o = params.order;
  const lines = [
    `*Pedido de Compra ${o.numero} — ${resolveCompanyDisplayName(params.company.nomeFantasia)}*`,
    `Fornecedor: ${o.supplierNome}`,
    `Emissão: ${formatDateBR(o.dataEmissao)} · Previsão desejada: ${formatDateBR(o.previsaoEntrega)}`,
    '',
    '*Itens solicitados:*',
    ...o.itens.map(
      (i) =>
        `- ${i.quantidade}x ${i.nome} (${i.codigo}) — unit. ${formatBRL(i.custoUnitarioCents)}`
    ),
    '',
    o.freteCents > 0 ? `Frete previsto: ${formatBRL(o.freteCents)}` : '',
    o.descontoCents > 0 ? `Desconto negociado: -${formatBRL(o.descontoCents)}` : '',
    `*Total estimado: ${formatBRL(o.totalCents)}*`,
    o.observacoes.trim() ? `Obs.: ${o.observacoes.trim()}` : '',
    '',
    'Por favor, confirme disponibilidade, prazo e dados para pagamento. Obrigado!',
  ].filter(Boolean);

  return lines.join('\n');
}

export function buildPurchaseOrderHtml(params: {
  order: PurchaseOrder;
  company: CompanyInfo;
}): string {
  const e = escapeHtml;
  const o = params.order;
  const statusLabel = PURCHASE_STATUS_META[o.status].label;

  const rows = o.itens
    .map(
      (i) => `
      <tr>
        <td>${e(i.codigo)}</td>
        <td>${e(i.nome)}</td>
        <td class="num">${e(i.quantidade)}</td>
        <td class="num">${e(i.quantidadeRecebida)}</td>
        <td class="num">${e(formatBRL(i.custoUnitarioCents))}</td>
        <td class="num"><strong>${e(formatBRL(multiplyCents(i.custoUnitarioCents, i.quantidade)))}</strong></td>
      </tr>`
    )
    .join('');

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Pedido de Compra ${e(o.numero)}</title>
  <style>
    body { font-family:Inter,system-ui,sans-serif; margin:0; background:#F1F5FC; color:#0E1A3B; font-size:13px; }
    .wrap { max-width:860px; margin:0 auto; padding:20px 16px 40px; }
    header { background:#071654; color:#fff; padding:18px 22px; border-radius:14px; margin-bottom:14px; }
    header h1 { margin:4px 0; font-size:20px; }
    .brand { font-size:11px; color:#DFBC72; font-weight:700; letter-spacing:.08em; text-transform:uppercase; }
    .card { background:#fff; border:1px solid #DCE3F2; border-radius:12px; padding:16px; margin-bottom:14px; }
    table { width:100%; border-collapse:collapse; font-size:12.5px; }
    th, td { border-bottom:1px solid #DCE3F2; padding:8px; text-align:left; }
    th { font-size:11px; text-transform:uppercase; color:#526082; }
    .num { text-align:right; font-variant-numeric:tabular-nums; }
    .totals { max-width:300px; margin-left:auto; margin-top:12px; font-size:13px; }
    .totals div { display:flex; justify-content:space-between; padding:3px 0; }
    .totals .grand { border-top:1px solid #CED8EC; margin-top:6px; padding-top:6px; font-size:15px; font-weight:700; color:#163BB8; }
    .actions { text-align:right; margin-bottom:10px; }
    button { background:#163BB8; color:#fff; border:none; border-radius:8px; padding:8px 14px; font-weight:600; cursor:pointer; }
    @media print { .actions { display:none; } body { background:#fff; } }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="actions"><button type="button" onclick="window.print()">Imprimir / Salvar PDF</button></div>
    <header>
      <div class="brand">${e(resolveCompanyDisplayName(params.company.nomeFantasia))} · Ordem de Compra</div>
      <h1>Pedido ${e(o.numero)}</h1>
      <p>Situação: ${e(statusLabel)} · Emissão: ${e(formatDateBR(o.dataEmissao))} · Previsão: ${e(formatDateBR(o.previsaoEntrega))}</p>
    </header>
    <section class="card">
      <p><strong>Fornecedor:</strong> ${e(o.supplierNome)} ${o.supplierTelefone ? `· ${e(o.supplierTelefone)}` : ''}</p>
      <p><strong>Entregar em:</strong> ${e(params.company.endereco)}</p>
      ${o.observacoes.trim() ? `<p><strong>Observações:</strong> ${e(o.observacoes.trim())}</p>` : ''}
    </section>
    <section class="card">
      <table>
        <thead>
          <tr><th>Código</th><th>Produto</th><th class="num">Qtd</th><th class="num">Receb.</th><th class="num">Unit.</th><th class="num">Subtotal</th></tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
      <div class="totals">
        <div><span>Frete</span><span>${e(formatBRL(o.freteCents))}</span></div>
        <div><span>Desconto</span><span>-${e(formatBRL(o.descontoCents))}</span></div>
        <div class="grand"><span>Total</span><span>${e(formatBRL(o.totalCents))}</span></div>
      </div>
    </section>
  </div>
</body>
</html>`;
}

export function buildPurchaseOrdersCsv(orders: PurchaseOrder[]): string {
  const headers = [
    'Numero',
    'Fornecedor',
    'Status',
    'Emissao',
    'Previsao',
    'Qtd Pedida',
    'Qtd Recebida',
    'Total (R$)',
  ];
  const rows = orders.map((o) => {
    const prog = computeOrderReceiptProgress(o);
    return [
      o.numero,
      o.supplierNome,
      PURCHASE_STATUS_META[o.status].label,
      formatDateBR(o.dataEmissao),
      formatDateBR(o.previsaoEntrega),
      prog.totalOrdered,
      prog.totalReceived,
      (o.totalCents / 100).toFixed(2).replace('.', ','),
    ];
  });
  return buildCsvContent(headers, rows);
}

export function formatOrderNumber(year: number, seq: number): string {
  return `CMP-${year}-${String(Math.max(1, seq)).padStart(4, '0')}`;
}

export function addDaysFromDate(dateIso: LocalDate, days: number): LocalDate {
  const d = new Date(`${dateIso}T12:00:00`);
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
