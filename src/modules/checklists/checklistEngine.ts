import type { CompanyInfo, RentalRules } from '../acesso/types';
import type { RentalContract } from '../locacao/types';
import { resolveCompanyDisplayName } from '../../config/brand.config';
import { formatDateBR } from '../../shared/utils/dates';
import { formatBRL } from '../../shared/utils/money';
import type {
  ChecklistPhaseId,
  ChecklistTemplateItem,
  PortalBuildOptions,
  RentalChecklistCustomItem,
} from './types';

export const CHECKLIST_PHASE_META: Record<
  ChecklistPhaseId,
  { label: string; shortLabel: string; description: string; color: string; bg: string }
> = {
  entrega: {
    label: 'Entrega e Montagem',
    shortLabel: 'Entrega',
    description: 'Itens conferidos antes da saída e no momento da entrega/montagem no local.',
    color: '#163BB8',
    bg: '#E8EEFC',
  },
  devolucao: {
    label: 'Conferência de Devolução',
    shortLabel: 'Devolução',
    description: 'Checagem de quantidades, estado das peças e registros de avarias ou faltas.',
    color: '#1D4ED8',
    bg: '#DBEAFE',
  },
  higienizacao: {
    label: 'Higienização e Pós-Evento',
    shortLabel: 'Higienização',
    description: 'Limpeza, secagem, revisão estrutural e retorno organizado ao depósito.',
    color: '#15803D',
    bg: '#E7F8EE',
  },
  cliente: {
    label: 'Orientações ao Cliente',
    shortLabel: 'Cliente',
    description: 'Cuidados combinados com o locatário para preservar as peças durante o evento.',
    color: '#B45309',
    bg: '#FEF3C7',
  },
};

export const DEFAULT_CHECKLIST_TEMPLATES: ChecklistTemplateItem[] = [
  // Entrega e Montagem
  { id: 'tpl-ent-1', fase: 'entrega', texto: 'Conferir contagem total das peças com o contrato antes de carregar o veículo', obrigatorio: true },
  { id: 'tpl-ent-2', fase: 'entrega', texto: 'Proteger itens frágeis (louças, taças, vidros e boleiras) em caixas adequadas', obrigatorio: true },
  { id: 'tpl-ent-3', fase: 'entrega', texto: 'Confirmar janela de entrega, contato no local e acesso para carga/descarga', obrigatorio: true },
  { id: 'tpl-ent-4', fase: 'entrega', texto: 'Registrar foto da montagem concluída ou da entrega das peças no local', obrigatorio: false },
  { id: 'tpl-ent-5', fase: 'entrega', texto: 'Colher assinatura de recebimento do cliente ou pessoa autorizada', obrigatorio: true },

  // Conferência de Devolução
  { id: 'tpl-dev-1', fase: 'devolucao', texto: 'Recontar todas as peças item a item junto ao cliente/autorizado', obrigatorio: true },
  { id: 'tpl-dev-2', fase: 'devolucao', texto: 'Inspecionar rachaduras, lascas, manchas permanentes e ferragens soltas', obrigatorio: true },
  { id: 'tpl-dev-3', fase: 'devolucao', texto: 'Conferir caixas, capas protetoras, cabos e acessórios devolvidos', obrigatorio: false },
  { id: 'tpl-dev-4', fase: 'devolucao', texto: 'Registrar fotos imediatas em caso de avaria ou peça faltante', obrigatorio: true },

  // Higienização e Pós-Evento
  { id: 'tpl-hig-1', fase: 'higienizacao', texto: 'Encaminhar toalhas e guardanapos para lavanderia/higienização têxtil', obrigatorio: true },
  { id: 'tpl-hig-2', fase: 'higienizacao', texto: 'Lavar e secar completamente pratos, taças, bandejas e talheres', obrigatorio: true },
  { id: 'tpl-hig-3', fase: 'higienizacao', texto: 'Higienizar cadeiras e mesas e abrir ordem de manutenção se houver dano', obrigatorio: false },
  { id: 'tpl-hig-4', fase: 'higienizacao', texto: 'Guardar itens no endereço correto do depósito para liberar agenda', obrigatorio: true },

  // Orientações ao Cliente
  { id: 'tpl-cli-1', fase: 'cliente', texto: 'Não utilizar fitas adesivas fortes, pregos, grampos ou cola nos móveis', obrigatorio: true },
  { id: 'tpl-cli-2', fase: 'cliente', texto: 'Manter mobiliário de madeira/estofado protegido de chuva e sol forte', obrigatorio: true },
  { id: 'tpl-cli-3', fase: 'cliente', texto: 'Acondicionar louças e talheres sem restos de comida nas caixas originais', obrigatorio: false },
  { id: 'tpl-cli-4', fase: 'cliente', texto: 'Respeitar a data e o horário combinados para devolução/coleta', obrigatorio: true },
];

export function escapeHtml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function computeChecklistProgress(params: {
  templateItems: ChecklistTemplateItem[];
  customItems: RentalChecklistCustomItem[];
  checkedIds: string[];
  phase?: ChecklistPhaseId;
}): { done: number; total: number; percent: number; mandatoryPending: number } {
  const checkedSet = new Set(params.checkedIds);
  const all = [...params.templateItems, ...params.customItems].filter((item) =>
    params.phase ? item.fase === params.phase : true
  );
  if (all.length === 0) {
    return { done: 0, total: 0, percent: 100, mandatoryPending: 0 };
  }
  const done = all.filter((i) => checkedSet.has(i.id)).length;
  const mandatoryPending = all.filter((i) => i.obrigatorio && !checkedSet.has(i.id)).length;
  return {
    done,
    total: all.length,
    percent: Math.round((done / all.length) * 100),
    mandatoryPending,
  };
}

/**
 * Gera um resumo de evento para WhatsApp com datas, itens e cuidados combinados.
 * Nunca expõe custos internos, margens ou dados de outros clientes.
 */
export function buildChecklistWhatsAppMessage(params: {
  rental: RentalContract;
  company: CompanyInfo;
  clientItems: Array<ChecklistTemplateItem | RentalChecklistCustomItem>;
  includeValues: boolean;
  includePix: boolean;
}): string {
  const { rental, company, clientItems, includeValues, includePix } = params;
  const companyDisplayName = resolveCompanyDisplayName(company.nomeFantasia);
  const lines: string[] = [
    `*Resumo do seu Evento — ${companyDisplayName}*`,
    `Contrato: ${rental.numero}`,
    `Cliente: ${rental.clienteNome}`,
    `Evento: ${rental.eventoTipo} · ${formatDateBR(rental.dataEvento)} às ${rental.horaEvento}`,
    `Retirada/Entrega: ${formatDateBR(rental.dataRetirada)} (${rental.janelaEntrega || rental.horaRetirada})`,
    `Devolução prevista: ${formatDateBR(rental.dataDevolucaoPrevista)} às ${rental.horaDevolucao}`,
    rental.localEvento ? `Local: ${rental.localEvento}` : '',
    '',
    '*Peças reservadas:*',
    ...rental.itens.map((i) => `• ${i.quantidade}x ${i.nome}`),
  ].filter((l) => l !== '');

  if (includeValues) {
    lines.push('');
    lines.push(`*Valor único da locação:* ${formatBRL(rental.totalCents)}`);
    lines.push(`Pago até agora: ${formatBRL(rental.valorPagoCents)}`);
    lines.push(`Saldo restante: ${formatBRL(rental.saldoCents)}`);
    if (includePix && rental.saldoCents > 0 && company.chavePix) {
      lines.push(`Chave Pix: ${company.chavePix}`);
    }
  }

  if (clientItems.length > 0) {
    lines.push('');
    lines.push('*Lembretes importantes:*');
    for (const item of clientItems) {
      lines.push(`✓ ${item.texto}`);
    }
  }

  lines.push('');
  lines.push(`Qualquer dúvida, fale com a ${companyDisplayName}${company.telefone ? `: ${company.telefone}` : ''}`);
  return lines.join('\n');
}

/**
 * Gera uma página HTML única e autossuficiente (responsiva e pronta para imprimir)
 * para ser enviada ao cliente como Portal do Evento. 100% escapada contra XSS.
 */
export function buildClientEventPortalHtml(params: {
  rental: RentalContract;
  company: CompanyInfo;
  rules: RentalRules;
  clientItems: Array<ChecklistTemplateItem | RentalChecklistCustomItem>;
  options: PortalBuildOptions;
}): string {
  const { rental, company, rules, clientItems, options } = params;
  const e = escapeHtml;
  const companyDisplayName = resolveCompanyDisplayName(company.nomeFantasia);

  const itemRows = rental.itens
    .map(
      (item) => `
        <tr>
          <td><label class="chk"><input type="checkbox" /> <span>${e(item.nome)}</span></label></td>
          <td class="num">${e(item.quantidade)}</td>
          ${options.incluirValores ? `<td class="num">${e(formatBRL(item.valorUnitarioCents))}</td>` : ''}
          ${options.incluirReposicao ? `<td class="num muted">${e(formatBRL(item.valorReposicaoCents))}</td>` : ''}
        </tr>`
    )
    .join('');

  const careList =
    options.incluirChecklistCliente && clientItems.length > 0
      ? `
      <section class="card">
        <h2>Orientações e cuidados</h2>
        <ul class="care-list">
          ${clientItems
            .map(
              (c) =>
                `<li><label class="chk"><input type="checkbox" /> <span>${e(c.texto)}</span></label></li>`
            )
            .join('')}
        </ul>
      </section>`
      : '';

  const financeSection = options.incluirValores
    ? `
      <section class="card">
        <h2>Resumo financeiro</h2>
        <div class="fin-grid">
          <div><span>Valor único da locação</span><strong>${e(formatBRL(rental.totalCents))}</strong></div>
          <div><span>Já pago</span><strong class="ok">${e(formatBRL(rental.valorPagoCents))}</strong></div>
          <div><span>Saldo em aberto</span><strong class="${rental.saldoCents > 0 ? 'warn' : 'ok'}">${e(formatBRL(rental.saldoCents))}</strong></div>
          ${rental.caucaoCents > 0 ? `<div><span>Caução / garantia</span><strong>${e(formatBRL(rental.caucaoCents))}</strong></div>` : ''}
        </div>
        ${
          options.incluirPix && rental.saldoCents > 0 && company.chavePix
            ? `<div class="pix-box"><strong>Pagamento via Pix:</strong> ${e(company.chavePix)} <span class="muted">(${e(companyDisplayName)})</span></div>`
            : ''
        }
      </section>`
    : '';

  const rulesSection = options.incluirRegras
    ? `
      <section class="card">
        <h2>Regras resumidas do contrato</h2>
        <p class="small">
          <strong>Valor único da locação:</strong> o valor combinado cobre o período completo do evento (retirada em ${e(formatDateBR(rental.dataRetirada))} e devolução prevista em ${e(formatDateBR(rental.dataDevolucaoPrevista))}).
        </p>
        <p class="small">
          <strong>Atraso na devolução:</strong> carência de ${e(rules.atrasoCarenciaHoras)}h; após esse prazo aplica-se a regra contratual prevista (teto de ${e(rules.atrasoTetoPercent)}%).
        </p>
        <p class="small">
          <strong>Cancelamento e remarcação:</strong> ${e(rules.remarcacoesGratis)} remarcação(ões) sem custo conforme disponibilidade. Tolerância de quebra para louças: ${e(rules.toleranciaQuebraLoucaPercent)}%.
        </p>
      </section>`
    : '';

  const extraNote = options.mensagemExtra?.trim()
    ? `<section class="card note"><h2>Recado da equipe</h2><p>${e(options.mensagemExtra.trim())}</p></section>`
    : '';

  return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Resumo do Evento ${e(rental.numero)} — ${e(companyDisplayName)}</title>
  <style>
    :root { --primary:#163BB8; --ink:#0E1A3B; --muted:#526082; --bg:#F1F5FC; --line:#DCE3F2; }
    * { box-sizing:border-box; }
    body { margin:0; font-family:Inter,system-ui,-apple-system,Segoe UI,Roboto,sans-serif; background:var(--bg); color:var(--ink); line-height:1.45; }
    .wrap { max-width:860px; margin:0 auto; padding:20px 16px 40px; }
    header { background:linear-gradient(135deg,#071342,#3B1FA6); color:#fff; border-radius:16px; padding:22px; margin-bottom:16px; }
    header .brand { font-size:13px; letter-spacing:.08em; text-transform:uppercase; color:#DFBC72; font-weight:700; }
    header h1 { margin:6px 0 4px; font-size:22px; }
    header p { margin:0; opacity:.88; font-size:13px; }
    .timeline { display:grid; grid-template-columns:repeat(auto-fit,minmax(160px,1fr)); gap:10px; margin-bottom:16px; }
    .step { background:#fff; border:1px solid var(--line); border-radius:12px; padding:12px; }
    .step span { font-size:11px; text-transform:uppercase; letter-spacing:.05em; color:var(--muted); font-weight:700; display:block; }
    .step strong { font-size:15px; display:block; margin-top:2px; color:var(--ink); }
    .step small { color:var(--muted); font-size:12px; }
    .card { background:#fff; border:1px solid var(--line); border-radius:14px; padding:18px; margin-bottom:14px; }
    .card h2 { margin:0 0 12px; font-size:15px; color:var(--primary); }
    .note { border-left:4px solid #DFBC72; }
    table { width:100%; border-collapse:collapse; font-size:13px; }
    th, td { text-align:left; padding:9px 8px; border-bottom:1px solid var(--line); }
    th { font-size:11px; text-transform:uppercase; color:var(--muted); letter-spacing:.04em; }
    td.num, th.num { text-align:right; font-variant-numeric:tabular-nums; }
    .muted { color:var(--muted); }
    .chk { display:flex; align-items:flex-start; gap:8px; cursor:pointer; }
    .chk input { margin-top:3px; accent-color:var(--primary); }
    .care-list { list-style:none; padding:0; margin:0; display:grid; gap:8px; font-size:13px; }
    .fin-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(150px,1fr)); gap:10px; }
    .fin-grid div { background:#F5F8FE; border:1px solid var(--line); border-radius:10px; padding:10px 12px; }
    .fin-grid span { font-size:11px; color:var(--muted); display:block; }
    .fin-grid strong { font-size:16px; font-variant-numeric:tabular-nums; }
    .ok { color:#15803D; }
    .warn { color:#B45309; }
    .pix-box { margin-top:12px; padding:10px 12px; border-radius:10px; background:#E8EEFC; font-size:13px; }
    .small { font-size:12.5px; color:#3E3C59; margin:0 0 8px; }
    .small:last-child { margin-bottom:0; }
    .sign-grid { display:grid; grid-template-columns:1fr 1fr; gap:24px; margin-top:26px; font-size:12px; color:var(--muted); text-align:center; }
    .sign-line { border-top:1px solid #7C88A8; padding-top:6px; }
    .actions { display:flex; gap:10px; justify-content:flex-end; margin-bottom:12px; }
    button { background:var(--primary); color:#fff; border:none; border-radius:10px; padding:8px 14px; font-weight:600; font-size:13px; cursor:pointer; }
    footer { text-align:center; font-size:12px; color:var(--muted); margin-top:18px; }
    @media print { .actions { display:none; } body { background:#fff; } .card, header, .step { break-inside:avoid; } }
    @media (max-width:520px) { .sign-grid { grid-template-columns:1fr; } }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="actions">
      <button type="button" onclick="window.print()">Imprimir / Salvar PDF</button>
    </div>
    <header>
      <div class="brand">${e(companyDisplayName)}</div>
      <h1>${e(rental.eventoTipo)} · ${e(rental.clienteNome)}</h1>
      <p>Contrato ${e(rental.numero)} · ${e(rental.convidados)} convidados${rental.localEvento ? ` · ${e(rental.localEvento)}` : ''}</p>
    </header>

    <div class="timeline">
      <div class="step">
        <span>Retirada / Entrega</span>
        <strong>${e(formatDateBR(rental.dataRetirada))}</strong>
        <small>${e(rental.janelaEntrega || rental.horaRetirada)}</small>
      </div>
      <div class="step">
        <span>Dia do Evento</span>
        <strong>${e(formatDateBR(rental.dataEvento))}</strong>
        <small>${e(rental.horaEvento)}</small>
      </div>
      <div class="step">
        <span>Devolução Prevista</span>
        <strong>${e(formatDateBR(rental.dataDevolucaoPrevista))}</strong>
        <small>${e(rental.horaDevolucao)}</small>
      </div>
      <div class="step">
        <span>Contato da Loja</span>
        <strong>${e(company.telefone)}</strong>
        <small>${e(company.instagram || company.email)}</small>
      </div>
    </div>

    ${extraNote}

    <section class="card">
      <h2>Checklist de itens do evento (${e(rental.itens.length)})</h2>
      <table>
        <thead>
          <tr>
            <th>Item</th>
            <th class="num">Qtd</th>
            ${options.incluirValores ? '<th class="num">Unitário</th>' : ''}
            ${options.incluirReposicao ? '<th class="num">Reposição</th>' : ''}
          </tr>
        </thead>
        <tbody>${itemRows}</tbody>
      </table>
    </section>

    ${financeSection}
    ${careList}
    ${rulesSection}

    <section class="card">
      <h2>Termo simples de conferência</h2>
      <p class="small">Conferimos os itens listados acima no momento da entrega/retirada e devolução. Este resumo facilita a comunicação entre as partes e não substitui o contrato oficial assinado.</p>
      <div class="sign-grid">
        <div class="sign-line">${e(rental.clienteNome)} (Cliente / Autorizado)</div>
        <div class="sign-line">${e(companyDisplayName)} (Equipe)</div>
      </div>
    </section>

    <footer>
      ${[companyDisplayName, company.endereco, company.telefone].filter(Boolean).map((item) => e(item)).join(' · ')}
    </footer>
  </div>
</body>
</html>`;
}
