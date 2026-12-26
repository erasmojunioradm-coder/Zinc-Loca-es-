import { BRAND_CONFIG } from '../../config/brand.config';
import {
  addDaysLocal,
  getBrazilianHolidays,
  parseLocalDateToUtcMs,
  todayLocal,
  type LocalDate,
} from '../../shared/utils/dates';
import type { MaintenanceOrder } from '../estoque/types';
import type { RentalContract } from '../locacao/types';
import type { QuoteRecord } from '../orcamentos/types';
import type { AgendaItem, CustomAgendaEntry } from './types';

export const BRAZIL_HOLIDAYS: Array<{ date: LocalDate; name: string }> = [
  ...getBrazilianHolidays(2026),
  ...getBrazilianHolidays(2027),
];

export const AGENDA_MONTH_NAMES_PT = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
] as const;

export const AGENDA_WEEKDAY_SHORT_PT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'] as const;

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export interface CalendarGridCell {
  dateIso: LocalDate;
  dayNumber: number;
  inMonth: boolean;
}

export function getYearMonthFromLocalDate(dateIso: LocalDate): {
  year: number;
  monthIndex0: number;
} {
  const [yStr, mStr] = dateIso.split('-');
  const year = Number(yStr) || 2026;
  const monthIndex0 = Math.min(11, Math.max(0, (Number(mStr) || 1) - 1));
  return { year, monthIndex0 };
}

export function formatAgendaMonthTitle(year: number, monthIndex0: number): string {
  return `${AGENDA_MONTH_NAMES_PT[monthIndex0] ?? 'Mês'} ${year}`;
}

export function shiftLocalMonth(
  year: number,
  monthIndex0: number,
  deltaMonths: number
): { year: number; monthIndex0: number } {
  const dt = new Date(Date.UTC(year, monthIndex0 + deltaMonths, 1));
  return {
    year: dt.getUTCFullYear(),
    monthIndex0: dt.getUTCMonth(),
  };
}

export function clampDayToMonth(year: number, monthIndex0: number, day: number): LocalDate {
  const lastDay = new Date(Date.UTC(year, monthIndex0 + 1, 0)).getUTCDate();
  const safeDay = Math.min(lastDay, Math.max(1, day));
  return `${year}-${pad2(monthIndex0 + 1)}-${pad2(safeDay)}`;
}

export function buildMonthCalendarGrid(year: number, monthIndex0: number): CalendarGridCell[] {
  const firstDayIso: LocalDate = `${year}-${pad2(monthIndex0 + 1)}-01`;
  const firstWeekday = new Date(parseLocalDateToUtcMs(firstDayIso)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, monthIndex0 + 1, 0)).getUTCDate();
  const totalWeeks = Math.ceil((firstWeekday + daysInMonth) / 7);
  const startIso = addDaysLocal(firstDayIso, -firstWeekday);
  const targetPrefix = `${year}-${pad2(monthIndex0 + 1)}-`;

  const cells: CalendarGridCell[] = [];
  for (let i = 0; i < totalWeeks * 7; i += 1) {
    const dateIso = addDaysLocal(startIso, i);
    cells.push({
      dateIso,
      dayNumber: Number(dateIso.slice(8, 10)),
      inMonth: dateIso.startsWith(targetPrefix),
    });
  }
  return cells;
}

export function buildWeekDates(anchorIso: LocalDate): LocalDate[] {
  const weekday = new Date(parseLocalDateToUtcMs(anchorIso)).getUTCDay();
  const sundayIso = addDaysLocal(anchorIso, -weekday);
  return Array.from({ length: 7 }, (_, i) => addDaysLocal(sundayIso, i));
}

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
  holidayYear?: number;
  holidayYears?: number[];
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

  // 5) Feriados nacionais calculados para o(s) ano(s) exibido(s)
  const rawYears =
    input.holidayYears && input.holidayYears.length > 0
      ? input.holidayYears
      : input.holidayYear !== undefined
      ? [input.holidayYear]
      : [Number(today.slice(0, 4))];
  const uniqueYears = Array.from(new Set(rawYears.filter((y) => Number.isFinite(y))));
  const seenHolidayDates = new Set<string>();

  for (const year of uniqueYears) {
    for (const h of getBrazilianHolidays(year)) {
      if (seenHolidayDates.has(h.date)) continue;
      seenHolidayDates.add(h.date);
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

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

export function buildIcsContent(items: AgendaItem[]): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    `PRODID:-//${BRAND_CONFIG.shortName}//Agenda//PT-BR`,
    'CALSCALE:GREGORIAN',
  ];
  for (const item of items.filter((i) => i.kind !== 'feriado')) {
    const dt = item.date.replace(/-/g, '');
    const hhmm = item.time.replace(':', '').padEnd(4, '0').slice(0, 4);
    lines.push(
      'BEGIN:VEVENT',
      `UID:${item.id}@locadecora`,
      `DTSTART:${dt}T${hhmm}00`,
      `SUMMARY:${escapeIcsText(item.title)}`,
      `DESCRIPTION:${escapeIcsText(item.detailText)}`,
      `LOCATION:${escapeIcsText(item.localEvento ?? '')}`,
      'END:VEVENT'
    );
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}
