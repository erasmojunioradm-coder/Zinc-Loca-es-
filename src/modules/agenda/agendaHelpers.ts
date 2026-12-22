import { todayLocal, type LocalDate } from '../../shared/utils/dates';
import type { MaintenanceOrder } from '../estoque/types';
import type { RentalContract } from '../locacao/types';
import type { QuoteRecord } from '../orcamentos/types';
import type { AgendaItem, CustomAgendaEntry } from './types';

export const BRAZIL_HOLIDAYS: Array<{ date: LocalDate; name: string }> = [
  { date: '2026-12-25', name: 'Natal' },
  { date: '2026-12-31', name: 'Véspera de Ano Novo' },
  { date: '2027-01-01', name: 'Confraternização Universal' },
  { date: '2027-02-09', name: 'Carnaval' },
  { date: '2027-03-26', name: 'Sexta-feira Santa' },
  { date: '2027-04-21', name: 'Tiradentes' },
  { date: '2027-05-01', name: 'Dia do Trabalho' },
  { date: '2027-09-07', name: 'Independência do Brasil' },
  { date: '2027-10-12', name: 'Nossa Senhora Aparecida' },
  { date: '2027-11-02', name: 'Finados' },
  { date: '2027-11-15', name: 'Proclamação da República' },
];

export const AGENDA_COLOR_LEGEND = [
  { label: 'Locação', bg: '#E8EEFC', color: '#163BB8' },
  { label: 'Confirmado', bg: '#E7F8EE', color: '#15803D' },
  { label: 'Orçamento', bg: '#DBEAFE', color: '#1D4ED8' },
  { label: 'Entrega/Retirada', bg: '#FFEDD5', color: '#C2410C' },
  { label: 'Atrasado', bg: '#FEE2E2', color: '#B91C1C' },
  { label: 'Bloqueio/Feriado', bg: '#F3F4F6', color: '#4B5563' },
] as const;

export function buildAgendaItems(input: {
  rentals: RentalContract[];
  quotes: QuoteRecord[];
  maintenance: MaintenanceOrder[];
  customEntries: CustomAgendaEntry[];
  todayIso?: LocalDate;
}): AgendaItem[] {
  const today = input.todayIso ?? todayLocal();
  const list: AgendaItem[] = [];

  // 1) Cada locação gera 3 marcações: Retirada/entrega, Evento e Devolução prevista
  for (const r of input.rentals) {
    if (r.status === 'cancelada') continue;
    const totalQty = r.itens.reduce((s, i) => s + i.quantidade, 0);
    const isOverdue =
      (r.status === 'na_rua' || r.status === 'aguardando_devolucao') &&
      r.dataDevolucaoPrevista < today;

    list.push({
      id: `ag-ret-${r.id}`,
      date: r.dataRetirada,
      time: r.horaRetirada,
      title: `Saída ${r.numero} · ${r.clienteNome}`,
      kind: 'retirada',
      colorBg: '#FFEDD5',
      colorText: '#C2410C',
      rentalId: r.id,
      rentalNumero: r.numero,
      clienteNome: r.clienteNome,
      clienteTelefone: r.clienteTelefone,
      localEvento: r.localEvento,
      responsavel: r.equipeResponsavel,
      itemsCount: totalQty,
      valorCents: r.totalCents,
      statusLabel: r.status,
      detailText: `Janela ${r.janelaEntrega} · ${totalQty} peça(s)`,
      blockRange: { start: r.dataRetirada, end: r.dataDevolucaoPrevista },
    });

    list.push({
      id: `ag-evt-${r.id}`,
      date: r.dataEvento,
      time: r.horaEvento,
      title: `${r.eventoTipo} · ${r.clienteNome}`,
      kind: 'evento',
      colorBg: r.status === 'confirmada' ? '#E7F8EE' : '#E8EEFC',
      colorText: r.status === 'confirmada' ? '#15803D' : '#163BB8',
      rentalId: r.id,
      rentalNumero: r.numero,
      clienteNome: r.clienteNome,
      clienteTelefone: r.clienteTelefone,
      localEvento: r.localEvento,
      responsavel: r.equipeResponsavel,
      itemsCount: totalQty,
      valorCents: r.totalCents,
      statusLabel: r.status,
      detailText: `${r.localEvento} · ${r.convidados} convidados`,
      blockRange: { start: r.dataRetirada, end: r.dataDevolucaoPrevista },
    });

    list.push({
      id: `ag-dev-${r.id}`,
      date: r.dataDevolucaoPrevista,
      time: r.horaDevolucao,
      title: `${isOverdue ? 'ATRASO' : 'Devolução'} ${r.numero} · ${r.clienteNome}`,
      kind: isOverdue ? 'atrasado' : 'devolucao',
      colorBg: isOverdue ? '#FEE2E2' : '#E7F8EE',
      colorText: isOverdue ? '#B91C1C' : '#15803D',
      rentalId: r.id,
      rentalNumero: r.numero,
      clienteNome: r.clienteNome,
      clienteTelefone: r.clienteTelefone,
      localEvento: r.localEvento,
      responsavel: r.equipeResponsavel,
      itemsCount: totalQty,
      valorCents: r.totalCents,
      statusLabel: isOverdue ? 'atrasado' : r.status,
      detailText: isOverdue
        ? `Devolução vencida em ${r.dataDevolucaoPrevista.split('-').reverse().join('/')}`
        : `Retorno previsto · ${totalQty} peça(s)`,
      blockRange: { start: r.dataRetirada, end: r.dataDevolucaoPrevista },
    });
  }

  // 2) Orçamentos em aberto
  for (const q of input.quotes) {
    if (q.status === 'convertido' || q.status === 'recusado') continue;
    list.push({
      id: `ag-orc-${q.id}`,
      date: q.dataEvento,
      time: '10:00',
      title: `Orç. ${q.numero} · ${q.clienteNome}`,
      kind: 'orcamento',
      colorBg: '#DBEAFE',
      colorText: '#1D4ED8',
      clienteNome: q.clienteNome,
      clienteTelefone: q.clienteTelefone,
      localEvento: q.localEvento,
      responsavel: q.atendente,
      itemsCount: q.itens.reduce((s, i) => s + i.quantidade, 0),
      valorCents: q.totalCents,
      statusLabel: q.status,
      detailText: `Válido até ${q.validadeAte.split('-').reverse().join('/')}`,
    });
  }

  // 3) Manutenção / higienização pendente
  for (const m of input.maintenance) {
    if (m.status === 'concluida') continue;
    list.push({
      id: `ag-mnt-${m.id}`,
      date: m.prazo,
      time: '14:00',
      title: `${m.tipo === 'higienizacao' ? 'Higienização' : 'Conserto'} · ${m.produtoNome}`,
      kind: 'manutencao',
      colorBg: '#FEF3C7',
      colorText: '#B45309',
      responsavel: m.responsavel,
      itemsCount: m.quantidade,
      valorCents: m.custoCents,
      statusLabel: m.status,
      detailText: `${m.quantidade} un. · ${m.codigo}`,
    });
  }

  // 4) Compromissos e bloqueios manuais
  for (const c of input.customEntries) {
    list.push({
      id: c.id,
      date: c.date,
      time: c.time,
      title: c.title,
      kind: c.kind,
      colorBg: c.kind === 'bloqueio' ? '#E5E7EB' : '#F3F4F6',
      colorText: '#374151',
      responsavel: c.responsavel,
      itemsCount: 0,
      valorCents: 0,
      statusLabel: c.kind,
      detailText: c.detailText,
    });
  }

  // 5) Feriados nacionais embutidos
  for (const h of BRAZIL_HOLIDAYS) {
    list.push({
      id: `ag-hol-${h.date}`,
      date: h.date,
      time: '00:00',
      title: `Feriado: ${h.name}`,
      kind: 'feriado',
      colorBg: '#F3F4F6',
      colorText: '#4B5563',
      responsavel: 'Todos',
      itemsCount: 0,
      valorCents: 0,
      statusLabel: 'feriado',
      detailText: 'Feriado nacional brasileiro',
    });
  }

  return list.sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time));
}

export function computeDailyLoad(
  items: AgendaItem[],
  dateIso: LocalDate,
  capacityLimit: number
): { eventsCount: number; deliveriesCount: number; itemsOut: number; overloaded: boolean } {
  const day = items.filter((i) => i.date === dateIso && i.kind !== 'feriado');
  const eventsCount = day.filter((i) => i.kind === 'evento').length;
  const deliveriesCount = day.filter((i) => i.kind === 'retirada' || i.kind === 'devolucao').length;
  const itemsOut = day
    .filter((i) => i.kind === 'retirada')
    .reduce((s, i) => s + i.itemsCount, 0);
  const overloaded = eventsCount + deliveriesCount > Math.max(1, capacityLimit);
  return { eventsCount, deliveriesCount, itemsOut, overloaded };
}

export function buildIcsContent(items: AgendaItem[]): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//ZiNC Decor & Festas//Agenda//PT-BR',
    'CALSCALE:GREGORIAN',
  ];
  for (const item of items.filter((i) => i.kind !== 'feriado')) {
    const dt = item.date.replace(/-/g, '');
    const hhmm = item.time.replace(':', '').padEnd(4, '0').slice(0, 4);
    lines.push(
      'BEGIN:VEVENT',
      `UID:${item.id}@zincdecorfestas`,
      `DTSTART:${dt}T${hhmm}00`,
      `SUMMARY:${item.title.replace(/\n/g, ' ')}`,
      `DESCRIPTION:${item.detailText.replace(/\n/g, ' ')}`,
      `LOCATION:${(item.localEvento ?? '').replace(/\n/g, ' ')}`,
      'END:VEVENT'
    );
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}
