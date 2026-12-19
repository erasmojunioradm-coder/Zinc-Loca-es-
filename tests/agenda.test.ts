import { beforeEach, describe, expect, it } from 'vitest';
import {
  BRAZIL_HOLIDAYS,
  buildAgendaItems,
  buildIcsContent,
  computeDailyLoad,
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
    expect(ics).toContain('BEGIN:VEVENT');
    expect(ics).toContain('END:VEVENT');
    expect(ics).toContain('END:VCALENDAR');
    expect(ics).not.toContain('Feriado: Natal');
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
});
