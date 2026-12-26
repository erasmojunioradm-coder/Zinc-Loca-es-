import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BRAZIL_HOLIDAYS,
  buildAgendaItems,
  buildIcsContent,
  buildMonthCalendarGrid,
  buildWeekDates,
  clampDayToMonth,
  computeDailyLoad,
  formatAgendaMonthTitle,
  shiftLocalMonth,
} from '../src/modules/agenda/agendaHelpers';
import { useAgendaStore } from '../src/modules/agenda/agendaStore';
import { DEFAULT_RENTALS } from '../src/modules/locacao/defaults';
import { useQuotesStore } from '../src/modules/orcamentos/quotesStore';
import { useStockStore } from '../src/modules/estoque/stockStore';

describe('Agenda (Prompt 15)', () => {
  beforeEach(() => {
    useAgendaStore.getState().resetDemoAgenda();
  });

  it('gera 3 marcações por locação ativa, sinaliza atraso e inclui feriados nacionais', () => {
    const maintenance = useStockStore.getState().maintenanceOrders;
    const customEntries = useAgendaStore.getState().customEntries;

    const items = buildAgendaItems({
      rentals: DEFAULT_RENTALS,
      quotes: useQuotesStore.getState().quotes,
      maintenance,
      customEntries,
      todayIso: '2026-12-19',
    });

    const activeRentals = DEFAULT_RENTALS.filter((r) => r.status !== 'cancelada');
    expect(activeRentals.length).toBeGreaterThan(0);

    for (const rental of activeRentals) {
      const rentalItems = items.filter((i) => i.rentalId === rental.id);
      expect(rentalItems).toHaveLength(3);
      expect(rentalItems.some((i) => i.kind === 'retirada')).toBe(true);
      expect(rentalItems.some((i) => i.kind === 'evento')).toBe(true);
      expect(rentalItems.some((i) => i.kind === 'devolucao' || i.kind === 'atrasado')).toBe(true);
    }

    const overdue = items.find(
      (i) => i.rentalNumero === 'LOC-2026-0135' && i.kind === 'atrasado'
    );
    expect(overdue).toBeDefined();
    expect(overdue?.colorText).toBe('#B91C1C');

    const christmas = items.find((i) => i.date === '2026-12-25' && i.kind === 'feriado');
    expect(christmas).toBeDefined();
    expect(christmas?.title).toContain('Natal');
    expect(BRAZIL_HOLIDAYS.some((h) => h.date === '2026-12-25')).toBe(true);
  });

  it('calcula carga diária e alerta sobrecarga quando ultrapassa o limite', () => {
    const sampleItems = [
      {
        id: '1',
        date: '2026-12-20',
        time: '09:00',
        title: 'Saída A',
        kind: 'retirada' as const,
        colorBg: '#FFEDD5',
        colorText: '#C2410C',
        responsavel: 'Equipe',
        itemsCount: 12,
        valorCents: 0,
        statusLabel: 'confirmada',
        detailText: '',
      },
      {
        id: '2',
        date: '2026-12-20',
        time: '15:00',
        title: 'Evento A',
        kind: 'evento' as const,
        colorBg: '#E7F8EE',
        colorText: '#15803D',
        responsavel: 'Equipe',
        itemsCount: 12,
        valorCents: 0,
        statusLabel: 'confirmada',
        detailText: '',
      },
      {
        id: '3',
        date: '2026-12-20',
        time: '18:00',
        title: 'Devolução B',
        kind: 'devolucao' as const,
        colorBg: '#E7F8EE',
        colorText: '#15803D',
        responsavel: 'Equipe',
        itemsCount: 5,
        valorCents: 0,
        statusLabel: 'na_rua',
        detailText: '',
      },
      {
        id: '4',
        date: '2026-12-20',
        time: '00:00',
        title: 'Feriado teste',
        kind: 'feriado' as const,
        colorBg: '#F3F4F6',
        colorText: '#4B5563',
        responsavel: 'Todos',
        itemsCount: 0,
        valorCents: 0,
        statusLabel: 'feriado',
        detailText: '',
      },
    ];

    const overloadedLoad = computeDailyLoad(sampleItems, '2026-12-20', 2);
    expect(overloadedLoad.eventsCount).toBe(1);
    expect(overloadedLoad.deliveriesCount).toBe(2);
    expect(overloadedLoad.itemsOut).toBe(12);
    expect(overloadedLoad.overloaded).toBe(true);

    const okLoad = computeDailyLoad(sampleItems, '2026-12-20', 3);
    expect(okLoad.overloaded).toBe(false);
  });

  it('exporta conteúdo .ics válido no padrão RFC 5545 sem incluir feriados duplicados', () => {
    const items = buildAgendaItems({
      rentals: DEFAULT_RENTALS.slice(0, 1),
      quotes: [],
      maintenance: [],
      customEntries: [],
      todayIso: '2026-12-19',
    });

    const ics = buildIcsContent(items);
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('VERSION:2.0');
    expect(ics).toContain('PRODID:-//LocaDecora//Agenda//PT-BR');
    expect(ics).toContain('@locadecora');
    expect(ics).toContain('BEGIN:VEVENT');
    expect(ics).toContain('END:VEVENT');
    expect(ics).toContain('END:VCALENDAR');
    expect(ics).not.toContain('Feriado: Natal');

    const escapedIcs = buildIcsContent([
      {
        ...items[0],
        id: 'evt-esc-1',
        kind: 'evento',
        title: 'Casamento Silva, Souza; VIP',
        detailText: 'Linha 1\nLinha 2; detalhe, final',
        localEvento: 'Salão A, Bloco B; Centro',
      },
    ]);
    expect(escapedIcs).toContain('UID:evt-esc-1@locadecora');
    expect(escapedIcs).toContain('SUMMARY:Casamento Silva\\, Souza\\; VIP');
    expect(escapedIcs).toContain('DESCRIPTION:Linha 1\\nLinha 2\\; detalhe\\, final');
    expect(escapedIcs).toContain('LOCATION:Salão A\\, Bloco B\\; Centro');
  });

  it('permite cadastrar compromisso ou bloqueio manual na agenda', () => {
    const before = useAgendaStore.getState().customEntries.length;
    useAgendaStore.getState().addCustomEntry({
      date: '2026-12-28',
      time: '08:00',
      title: 'Bloqueio inventário anual',
      kind: 'bloqueio',
      responsavel: 'Equipe ZiNC',
      detailText: 'Fechamento para contagem de peças.',
    });

    const after = useAgendaStore.getState().customEntries;
    expect(after.length).toBe(before + 1);
    expect(after[0].title).toBe('Bloqueio inventário anual');
    expect(after[0].kind).toBe('bloqueio');
  });

  it('gera grade mensal, semana e feriados dinâmicos ao avançar para janeiro de 2027 e outros anos', () => {
    const dec2026 = buildMonthCalendarGrid(2026, 11);
    expect(dec2026).toHaveLength(35);
    expect(dec2026.filter((c) => c.inMonth)).toHaveLength(31);

    const jan2027 = shiftLocalMonth(2026, 11, 1);
    expect(jan2027).toEqual({ year: 2027, monthIndex0: 0 });
    expect(formatAgendaMonthTitle(jan2027.year, jan2027.monthIndex0)).toBe('Janeiro 2027');

    // Janeiro de 2027 começa sexta-feira e tem 31 dias -> 6 semanas (42 células) sem cortar o dia 31
    const janGrid = buildMonthCalendarGrid(jan2027.year, jan2027.monthIndex0);
    expect(janGrid).toHaveLength(42);
    expect(janGrid.some((c) => c.dateIso === '2027-01-31' && c.inMonth)).toBe(true);
    expect(clampDayToMonth(2027, 1, 31)).toBe('2027-02-28');

    // Semana da virada de ano: 27/12/2026 a 02/01/2027
    const turnWeek = buildWeekDates('2026-12-30');
    expect(turnWeek[0]).toBe('2026-12-27');
    expect(turnWeek[6]).toBe('2027-01-02');

    // Feriados calculados dinamicamente para o ano exibido (2027 e 2028)
    const items2027 = buildAgendaItems({
      rentals: [],
      quotes: [],
      maintenance: [],
      customEntries: [],
      todayIso: '2026-12-21',
      holidayYear: 2027,
    });
    expect(items2027.some((i) => i.date === '2027-01-01' && i.kind === 'feriado')).toBe(true);
    expect(items2027.some((i) => i.date === '2027-05-27' && i.title.includes('Corpus Christi'))).toBe(true);

    const items2028 = buildAgendaItems({
      rentals: [],
      quotes: [],
      maintenance: [],
      customEntries: [],
      todayIso: '2026-12-21',
      holidayYear: 2028,
    });
    expect(items2028.some((i) => i.date === '2028-01-01' && i.kind === 'feriado')).toBe(true);
    expect(items2028.some((i) => i.date === '2028-04-14' && i.title.includes('Sexta-feira Santa'))).toBe(true);
  });

  it('renderiza AgendaView a partir da data atual com navegação e locação em janeiro de 2027', async () => {
    const originalLocalStorage = globalThis.localStorage;
    const map = new Map<string, string>();
    const memStorage: Storage = {
      get length() {
        return map.size;
      },
      clear: () => map.clear(),
      getItem: (key: string) => map.get(key) ?? null,
      key: (index: number) => Array.from(map.keys())[index] ?? null,
      removeItem: (key: string) => {
        map.delete(key);
      },
      setItem: (key: string, value: string) => {
        map.set(key, String(value));
      },
    };
    memStorage.setItem(
      'locadecora_locacoes_v1',
      JSON.stringify([
        {
          ...DEFAULT_RENTALS[0],
          id: 'loc-jan-2027',
          numero: 'LOC-2027-0009',
          clienteNome: 'Casamento Janeiro',
          eventoTipo: 'Bodas de Prata',
          dataRetirada: '2027-01-15',
          dataEvento: '2027-01-16',
          dataDevolucaoPrevista: '2027-01-18',
        },
      ])
    );

    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date(2027, 0, 15, 10, 0, 0));
      Object.defineProperty(globalThis, 'localStorage', {
        value: memStorage,
        configurable: true,
        writable: true,
      });
      vi.resetModules();
      const { AgendaView: FreshAgendaView } = await import('../src/modules/agenda/AgendaView');

      const html = renderToStaticMarkup(
        React.createElement(FreshAgendaView, {
          onNotify: () => {},
        })
      );

      expect(html).toContain('Agenda · Janeiro 2027');
      expect(html).toContain('Período anterior');
      expect(html).toContain('>Hoje<');
      expect(html).toContain('Próximo período');
      expect(html).toContain('Feriado: Confraternização Universal');
      expect(html).toContain('Bodas de Prata · Casamento Janeiro');
      expect(html).toContain('31');
    } finally {
      vi.useRealTimers();
      Object.defineProperty(globalThis, 'localStorage', {
        value: originalLocalStorage,
        configurable: true,
        writable: true,
      });
    }
  });
});
