import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Download,
  ExternalLink,
  MapPin,
  Plus,
  Printer,
  Send,
  X,
} from 'lucide-react';
import { BRAND_CONFIG } from '../../config/brand.config';
import {
  ZincButton,
  ZincCard,
  ZincInput,
  ZincModal,
  ZincSelect,
  ZincStatusTag,
} from '../../shared/ui';
import { addDaysLocal, getWeekdayBR, todayLocal, type LocalDate } from '../../shared/utils/dates';
import { formatBRL } from '../../shared/utils/money';
import { printCurrentViewWithTitle } from '../../shared/utils/printDocument';
import { useStockStore } from '../estoque/stockStore';
import { useRentalsStore } from '../locacao/rentalsStore';
import { useQuotesStore } from '../orcamentos/quotesStore';
import { defaultWhatsAppProvider } from '../whatsapp/whatsappProvider';
import {
  AGENDA_COLOR_LEGEND,
  AGENDA_WEEKDAY_SHORT_PT,
  buildAgendaItems,
  buildIcsContent,
  buildMonthCalendarGrid,
  buildWeekDates,
  clampDayToMonth,
  computeDailyLoad,
  formatAgendaMonthTitle,
  getYearMonthFromLocalDate,
  shiftLocalMonth,
} from './agendaHelpers';
import { useAgendaStore } from './agendaStore';
import type { AgendaItem, AgendaViewMode } from './types';

const VIEW_MODES: AgendaViewMode[] = ['Mês', 'Semana', 'Dia', 'Lista', 'Equipe'];

export const AgendaView: React.FC<{
  onOpenRentals?: () => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ onOpenRentals, onNotify }) => {
  const rentals = useRentalsStore((s) => s.rentals);
  const rescheduleRentalFromAgenda = useRentalsStore((s) => s.rescheduleRentalFromAgenda);
  const quotes = useQuotesStore((s) => s.quotes);
  const maintenance = useStockStore((s) => s.maintenanceOrders);

  const customEntries = useAgendaStore((s) => s.customEntries);
  const dailyCapacityLimit = useAgendaStore((s) => s.dailyCapacityLimit);
  const addCustomEntry = useAgendaStore((s) => s.addCustomEntry);
  const updateCustomEntryDate = useAgendaStore((s) => s.updateCustomEntryDate);

  const todayIso = todayLocal();
  const [mode, setMode] = useState<AgendaViewMode>('Mês');
  const [selectedDate, setSelectedDate] = useState(() => todayLocal());
  const [displayedMonth, setDisplayedMonth] = useState(() =>
    getYearMonthFromLocalDate(todayLocal())
  );
  const [filterKind, setFilterKind] = useState('todos');
  const [selectedItem, setSelectedItem] = useState<AgendaItem | null>(null);
  const [newOpen, setNewOpen] = useState(false);
  const [draggedAgendaItem, setDraggedAgendaItem] = useState<AgendaItem | null>(null);
  const [dragOverDateIso, setDragOverDateIso] = useState<LocalDate | null>(null);

  const [newTitle, setNewTitle] = useState('');
  const [newTime, setNewTime] = useState('09:00');
  const [newKind, setNewKind] = useState<'compromisso' | 'bloqueio'>('compromisso');
  const [newResp, setNewResp] = useState('Equipe');

  const canDragAgendaItem = (ev: AgendaItem): boolean =>
    ev.kind === 'compromisso' ||
    ev.kind === 'bloqueio' ||
    (ev.kind === 'evento' && Boolean(ev.rentalId));

  const handleDropOnDate = (targetDateIso: LocalDate) => {
    const dragging = draggedAgendaItem;
    setDraggedAgendaItem(null);
    setDragOverDateIso(null);
    if (!dragging || dragging.date === targetDateIso) return;

    if (dragging.kind === 'compromisso' || dragging.kind === 'bloqueio') {
      const ok = updateCustomEntryDate(dragging.id, targetDateIso);
      if (ok) {
        setSelectedDate(targetDateIso);
        onNotify(
          `"${dragging.title}" reagendado para ${targetDateIso.split('-').reverse().join('/')}.`,
          'success'
        );
      }
      return;
    }

    if (dragging.rentalId) {
      const res = rescheduleRentalFromAgenda(dragging.rentalId, targetDateIso, 'Agenda');
      if (!res.ok) {
        onNotify(res.error || 'Não foi possível remarcar para esta data.', 'warning');
        return;
      }
      setSelectedDate(targetDateIso);
      onNotify(
        `${dragging.rentalNumero ?? 'Locação'} remarcada para ${targetDateIso.split('-').reverse().join('/')} com disponibilidade validada!`,
        'success'
      );
    }
  };

  const monthGrid = useMemo(
    () => buildMonthCalendarGrid(displayedMonth.year, displayedMonth.monthIndex0),
    [displayedMonth.year, displayedMonth.monthIndex0]
  );

  const weekDates = useMemo(() => buildWeekDates(selectedDate), [selectedDate]);

  const visibleYears = useMemo(() => {
    const years = new Set<number>([displayedMonth.year]);
    for (const c of monthGrid) years.add(Number(c.dateIso.slice(0, 4)));
    for (const d of weekDates) years.add(Number(d.slice(0, 4)));
    return Array.from(years);
  }, [displayedMonth.year, monthGrid, weekDates]);

  const allItems = useMemo(
    () =>
      buildAgendaItems({
        rentals,
        quotes,
        maintenance,
        customEntries,
        todayIso,
        holidayYears: visibleYears,
      }),
    [rentals, quotes, maintenance, customEntries, todayIso, visibleYears]
  );

  const filtered = useMemo(
    () => (filterKind === 'todos' ? allItems : allItems.filter((i) => i.kind === filterKind)),
    [allItems, filterKind]
  );

  const dayLoad = computeDailyLoad(allItems, selectedDate, dailyCapacityLimit);
  const monthWeeksCount = Math.max(4, Math.ceil(monthGrid.length / 7));

  const handleNavigatePeriod = (delta: -1 | 1) => {
    if (mode === 'Mês' || mode === 'Lista') {
      const nextMonth = shiftLocalMonth(displayedMonth.year, displayedMonth.monthIndex0, delta);
      setDisplayedMonth(nextMonth);
      const currentDay = Number(selectedDate.slice(8, 10)) || 1;
      setSelectedDate(clampDayToMonth(nextMonth.year, nextMonth.monthIndex0, currentDay));
      return;
    }
    const stepDays = mode === 'Semana' ? 7 : 1;
    const nextDate = addDaysLocal(selectedDate, delta * stepDays);
    setSelectedDate(nextDate);
    setDisplayedMonth(getYearMonthFromLocalDate(nextDate));
  };

  const handleGoToday = () => {
    const nowIso = todayLocal();
    setSelectedDate(nowIso);
    setDisplayedMonth(getYearMonthFromLocalDate(nowIso));
  };

  const handleExportIcs = () => {
    const ics = buildIcsContent(filtered);
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const fileName = `${BRAND_CONFIG.shortName}_Agenda.ics`;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
    onNotify(`Arquivo ${fileName} exportado!`, 'success');
  };

  // Agrupamento "Quem faz o quê hoje"
  const teamToday = useMemo(() => {
    const map = new Map<string, AgendaItem[]>();
    for (const item of allItems.filter((i) => i.date === selectedDate && i.kind !== 'feriado')) {
      const list = map.get(item.responsavel) ?? [];
      list.push(item);
      map.set(item.responsavel, list);
    }
    return Array.from(map.entries());
  }, [allItems, selectedDate]);

  return (
    <div className="w-full h-full flex flex-col gap-2.5 p-[1.15rem] min-h-0 overflow-hidden bg-[#F1F5FC]">
      {/* Topo */}
      <div className="flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-[#E8EEFC] border border-[#CED8EC] flex items-center justify-center shrink-0">
            <CalendarIcon className="w-5 h-5 text-[#163BB8]" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-[1.2rem] font-bold text-[#0E1A3B]">
                Agenda · {formatAgendaMonthTitle(displayedMonth.year, displayedMonth.monthIndex0)}
              </h1>
              <div className="inline-flex items-center gap-0.5 bg-white p-0.5 rounded-xl border border-[#DCE3F2] zinc-no-print">
                <button
                  type="button"
                  onClick={() => handleNavigatePeriod(-1)}
                  aria-label="Período anterior"
                  title={mode === 'Semana' ? 'Semana anterior' : mode === 'Dia' || mode === 'Equipe' ? 'Dia anterior' : 'Mês anterior'}
                  className="p-1.5 rounded-lg text-[#526082] hover:bg-[#F1F5FC] hover:text-[#0E1A3B] cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleGoToday}
                  className="px-2.5 py-1 rounded-lg text-[0.72rem] font-bold text-[#163BB8] hover:bg-[#E8EEFC] cursor-pointer"
                >
                  Hoje
                </button>
                <button
                  type="button"
                  onClick={() => handleNavigatePeriod(1)}
                  aria-label="Próximo período"
                  title={mode === 'Semana' ? 'Próxima semana' : mode === 'Dia' || mode === 'Equipe' ? 'Próximo dia' : 'Próximo mês'}
                  className="p-1.5 rounded-lg text-[#526082] hover:bg-[#F1F5FC] hover:text-[#0E1A3B] cursor-pointer"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <div className="flex items-center gap-2 text-[0.7rem] text-[#526082]">
              <span>Carga em {selectedDate.split('-').reverse().join('/')}: {dayLoad.eventsCount} evento(s) · {dayLoad.deliveriesCount} entrega/retirada · {dayLoad.itemsOut} itens saindo</span>
              {dayLoad.overloaded && (
                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#FEE2E2] text-[#B91C1C] font-bold">
                  <AlertTriangle className="w-3 h-3" />
                  Dia cheio!
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0 zinc-no-print">
          <select
            value={filterKind}
            onChange={(e) => setFilterKind(e.target.value)}
            className="px-2.5 py-1.5 rounded-xl border border-[#CED8EC] bg-white text-[0.74rem] text-[#0E1A3B]"
          >
            <option value="todos">Todos os tipos</option>
            <option value="evento">Eventos</option>
            <option value="retirada">Saídas / entregas</option>
            <option value="devolucao">Devoluções</option>
            <option value="atrasado">Atrasados</option>
            <option value="orcamento">Orçamentos</option>
            <option value="bloqueio">Bloqueios</option>
          </select>
          <ZincButton size="sm" variant="secondary" onClick={handleExportIcs}>
            <Download className="w-3.5 h-3.5" />
            .ics
          </ZincButton>
          <ZincButton
            size="sm"
            variant="secondary"
            title="Imprimir agenda (A4 paisagem)"
            onClick={() =>
              printCurrentViewWithTitle(
                `Agenda_${displayedMonth}_${mode}`,
                'a4-landscape'
              )
            }
          >
            <Printer className="w-3.5 h-3.5" />
          </ZincButton>
          <ZincButton size="sm" variant="gold" onClick={() => setNewOpen(true)}>
            <Plus className="w-3.5 h-3.5" />
            Compromisso
          </ZincButton>
        </div>
      </div>

      {/* Visões e legenda */}
      <div className="flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-[#DCE3F2]">
          {VIEW_MODES.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`px-3 py-1 rounded-lg text-[0.74rem] font-bold cursor-pointer ${
                mode === m ? 'bg-[#163BB8] text-white' : 'text-[#526082] hover:bg-[#F1F5FC]'
              }`}
            >
              {m === 'Equipe' ? 'Quem faz o quê' : m}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2 text-[0.65rem]">
          {AGENDA_COLOR_LEGEND.map((l) => (
            <span key={l.label} className="inline-flex items-center gap-1 font-semibold px-2 py-0.5 rounded-full" style={{ backgroundColor: l.bg, color: l.color }}>
              {l.label}
            </span>
          ))}
        </div>
      </div>

      {/* Corpo + Painel lateral */}
      <div className="flex-1 min-h-0 flex gap-3 overflow-hidden">
        <ZincCard className="flex-1 min-w-0 min-h-0 p-3 overflow-hidden flex flex-col">
          {/* MÊS */}
          {mode === 'Mês' && (
            <div className="flex-1 min-h-0 flex flex-col">
              <div className="grid grid-cols-7 gap-1.5 pb-1 shrink-0">
                {AGENDA_WEEKDAY_SHORT_PT.map((label) => (
                  <div
                    key={label}
                    className="text-center text-[0.65rem] font-bold uppercase text-[#526082]"
                  >
                    {label}
                  </div>
                ))}
              </div>
              <div
                className={`flex-1 min-h-0 grid grid-cols-7 gap-1.5 ${
                  monthWeeksCount === 6
                    ? 'grid-rows-6'
                    : monthWeeksCount === 4
                    ? 'grid-rows-4'
                    : 'grid-rows-5'
                }`}
              >
                {monthGrid.map((cell) => {
                  const dateIso = cell.dateIso;
                  const items = filtered.filter((i) => i.date === dateIso);
                  const load = computeDailyLoad(allItems, dateIso, dailyCapacityLimit);
                  const isToday = dateIso === todayIso;
                  const isSelected = dateIso === selectedDate;
                  const isDropTarget = dragOverDateIso === dateIso && Boolean(draggedAgendaItem);
                  return (
                    <div
                      key={dateIso}
                      onDragOver={(e) => {
                        if (!draggedAgendaItem) return;
                        e.preventDefault();
                        if (dragOverDateIso !== dateIso) setDragOverDateIso(dateIso);
                      }}
                      onDragLeave={() => {
                        if (dragOverDateIso === dateIso) setDragOverDateIso(null);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        handleDropOnDate(dateIso);
                      }}
                      onClick={() => {
                        setSelectedDate(dateIso);
                        if (!cell.inMonth) {
                          setDisplayedMonth(getYearMonthFromLocalDate(dateIso));
                        }
                      }}
                      className={`rounded-xl border p-1.5 flex flex-col gap-0.5 overflow-hidden cursor-pointer transition-colors ${
                        isDropTarget
                          ? 'border-[#163BB8] border-dashed bg-[#E8EEFC]/60 ring-2 ring-[#163BB8]/30'
                          : isSelected
                          ? 'border-[#163BB8] bg-[#E8EEFC]/35'
                          : isToday
                          ? 'border-[#DFBC72] bg-[#FFFBEB]'
                          : cell.inMonth
                          ? 'border-[#DCE3F2] bg-white hover:bg-[#F5F8FE]'
                          : 'border-[#E7ECF7] bg-[#F8FAFC] opacity-60 hover:opacity-90'
                      }`}
                    >
                      <div className="flex items-center justify-between text-[0.68rem] font-bold">
                        <span
                          className={
                            isToday
                              ? 'text-[#B88628]'
                              : cell.inMonth
                              ? 'text-[#0E1A3B]'
                              : 'text-[#7C88A8]'
                          }
                        >
                          {cell.dayNumber}
                        </span>
                        {load.overloaded && <span className="text-[0.66rem] text-[#B91C1C]">● cheio</span>}
                      </div>
                      <div className="space-y-0.5 overflow-hidden">
                        {items.slice(0, 3).map((ev) => {
                          const draggableItem = canDragAgendaItem(ev);
                          return (
                            <button
                              key={ev.id}
                              type="button"
                              draggable={draggableItem}
                              title={
                                draggableItem
                                  ? 'Arraste para outro dia para remarcar com validação de estoque'
                                  : undefined
                              }
                              onDragStart={(e) => {
                                if (!draggableItem) {
                                  e.preventDefault();
                                  return;
                                }
                                e.dataTransfer.setData('text/plain', ev.id);
                                setDraggedAgendaItem(ev);
                              }}
                              onDragEnd={() => {
                                setDraggedAgendaItem(null);
                                setDragOverDateIso(null);
                              }}
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedDate(dateIso);
                                if (!cell.inMonth) {
                                  setDisplayedMonth(getYearMonthFromLocalDate(dateIso));
                                }
                                setSelectedItem(ev);
                              }}
                              className={`w-full text-left px-1 py-0.5 rounded text-[0.66rem] font-semibold truncate ${
                                draggableItem ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
                              }`}
                              style={{ backgroundColor: ev.colorBg, color: ev.colorText }}
                            >
                              {ev.title}
                            </button>
                          );
                        })}
                        {items.length > 3 && (
                          <p className="text-[0.66rem] text-[#526082] pl-1">+{items.length - 3} mais</p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* SEMANA */}
          {mode === 'Semana' && (
            <div className="flex-1 min-h-0 grid grid-cols-7 gap-2 overflow-hidden">
              {weekDates.map((dateIso) => {
                const items = filtered.filter((i) => i.date === dateIso);
                const isToday = dateIso === todayIso;
                const isSelected = dateIso === selectedDate;
                const isDropTarget = dragOverDateIso === dateIso && Boolean(draggedAgendaItem);
                return (
                  <div
                    key={dateIso}
                    onDragOver={(e) => {
                      if (!draggedAgendaItem) return;
                      e.preventDefault();
                      if (dragOverDateIso !== dateIso) setDragOverDateIso(dateIso);
                    }}
                    onDragLeave={() => {
                      if (dragOverDateIso === dateIso) setDragOverDateIso(null);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      handleDropOnDate(dateIso);
                    }}
                    onClick={() => setSelectedDate(dateIso)}
                    className={`rounded-xl border p-2 flex flex-col gap-1.5 overflow-auto cursor-pointer transition-colors ${
                      isDropTarget
                        ? 'border-[#163BB8] border-dashed bg-[#E8EEFC]/60 ring-2 ring-[#163BB8]/30'
                        : isSelected
                        ? 'border-[#163BB8] bg-[#E8EEFC]/35'
                        : isToday
                        ? 'border-[#DFBC72] bg-[#FFFBEB]'
                        : 'border-[#DCE3F2] bg-[#F5F8FE]'
                    }`}
                  >
                    <p
                      className={`text-[0.74rem] font-bold border-b border-[#DCE3F2] pb-1 ${
                        isToday ? 'text-[#B88628]' : 'text-[#0E1A3B]'
                      }`}
                    >
                      {getWeekdayBR(dateIso, true)} {dateIso.slice(8, 10)}/{dateIso.slice(5, 7)}
                    </p>
                    {items.map((ev) => {
                      const draggableItem = canDragAgendaItem(ev);
                      return (
                        <button
                          key={ev.id}
                          type="button"
                          draggable={draggableItem}
                          onDragStart={(e) => {
                            if (!draggableItem) {
                              e.preventDefault();
                              return;
                            }
                            e.dataTransfer.setData('text/plain', ev.id);
                            setDraggedAgendaItem(ev);
                          }}
                          onDragEnd={() => {
                            setDraggedAgendaItem(null);
                            setDragOverDateIso(null);
                          }}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedDate(dateIso);
                            setSelectedItem(ev);
                          }}
                          className={`text-left p-2 rounded-lg text-[0.66rem] font-semibold ${
                            draggableItem ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
                          }`}
                          style={{ backgroundColor: ev.colorBg, color: ev.colorText }}
                        >
                          <p className="opacity-80">{ev.time}</p>
                          <p className="leading-tight">{ev.title}</p>
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          )}

          {/* DIA / LISTA */}
          {(mode === 'Dia' || mode === 'Lista') && (
            <div className="flex-1 min-h-0 overflow-auto divide-y divide-[#F1F5FC]">
              {(mode === 'Dia' ? filtered.filter((i) => i.date === selectedDate) : filtered).map((ev) => (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => setSelectedItem(ev)}
                  className="w-full py-2.5 px-3 flex items-center justify-between gap-3 text-left hover:bg-[#F5F8FE] cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-[0.8rem] font-bold text-[#0E1A3B]">
                      {ev.date.split('-').reverse().join('/')} · {ev.time} — {ev.title}
                    </p>
                    <p className="text-[0.7rem] text-[#526082]">{ev.detailText} · Resp.: {ev.responsavel}</p>
                  </div>
                  <ZincStatusTag label={ev.kind} bg={ev.colorBg} color={ev.colorText} />
                </button>
              ))}
            </div>
          )}

          {/* EQUIPE ("Quem faz o quê hoje") */}
          {mode === 'Equipe' && (
            <div className="flex-1 min-h-0 grid grid-cols-3 gap-3 overflow-auto">
              {teamToday.length > 0 ? (
                teamToday.map(([person, tasks]) => (
                  <div key={person} className="rounded-xl border border-[#DCE3F2] bg-[#F5F8FE] p-3 space-y-2">
                    <p className="font-bold text-[0.84rem] text-[#0E1A3B]">{person}</p>
                    {tasks.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setSelectedItem(t)}
                        className="w-full text-left p-2 rounded-lg text-[0.7rem] font-semibold cursor-pointer"
                        style={{ backgroundColor: t.colorBg, color: t.colorText }}
                      >
                        {t.time} — {t.title}
                      </button>
                    ))}
                  </div>
                ))
              ) : (
                <p className="col-span-3 py-12 text-center text-[0.8rem] text-[#7C88A8]">
                  Nenhuma tarefa de equipe para {selectedDate.split('-').reverse().join('/')}.
                </p>
              )}
            </div>
          )}
        </ZincCard>

        {/* Painel lateral de detalhes */}
        {selectedItem && (
          <ZincCard className="w-[20rem] shrink-0 p-4 flex flex-col gap-3 overflow-auto">
            <div className="flex items-start justify-between gap-2">
              <div>
                <ZincStatusTag label={selectedItem.statusLabel} bg={selectedItem.colorBg} color={selectedItem.colorText} />
                <h3 className="text-[0.94rem] font-bold text-[#0E1A3B] mt-1">{selectedItem.title}</h3>
              </div>
              <button type="button" onClick={() => setSelectedItem(null)} className="p-1 text-[#526082] cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-[0.76rem] text-[#2E3D66] space-y-1">
              <p><strong>Data:</strong> {selectedItem.date.split('-').reverse().join('/')} às {selectedItem.time}</p>
              <p><strong>Responsável:</strong> {selectedItem.responsavel}</p>
              {selectedItem.localEvento && <p><strong>Local:</strong> {selectedItem.localEvento}</p>}
              {selectedItem.valorCents > 0 && <p><strong>Valor:</strong> {formatBRL(selectedItem.valorCents)}</p>}
              <p>{selectedItem.detailText}</p>
            </div>
            <div className="flex flex-col gap-2 pt-2 border-t border-[#DCE3F2]">
              {selectedItem.rentalId && (
                <ZincButton size="sm" variant="gold" onClick={() => onOpenRentals?.()}>
                  <ExternalLink className="w-3.5 h-3.5" />
                  Abrir locação
                </ZincButton>
              )}
              {selectedItem.clienteTelefone && (
                <a
                  href={defaultWhatsAppProvider.buildSendUrl(
                    selectedItem.clienteTelefone,
                    `Olá, ${selectedItem.clienteNome}! Sobre seu evento em ${selectedItem.date.split('-').reverse().join('/')}:`
                  )}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#16A34A] text-white text-[0.76rem] font-bold"
                >
                  <Send className="w-3.5 h-3.5" />
                  WhatsApp
                </a>
              )}
              {selectedItem.localEvento && (
                <a
                  href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(selectedItem.localEvento)}`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-[#CED8EC] text-[0.76rem] font-semibold text-[#0E1A3B]"
                >
                  <MapPin className="w-3.5 h-3.5 text-[#163BB8]" />
                  Abrir mapa
                </a>
              )}
            </div>
          </ZincCard>
        )}
      </div>

      {/* Modal novo compromisso / bloqueio */}
      <ZincModal open={newOpen} title={`Novo item em ${selectedDate.split('-').reverse().join('/')}`} onClose={() => setNewOpen(false)}>
        <div className="space-y-3">
          <ZincInput label="Título" value={newTitle} onChange={(e) => setNewTitle(e.target.value)} placeholder="Ex.: Feriado municipal / Vistoria" />
          <div className="grid grid-cols-2 gap-2">
            <ZincSelect
              label="Tipo"
              value={newKind}
              onChange={(e) => setNewKind(e.target.value as 'compromisso' | 'bloqueio')}
              options={[
                { value: 'compromisso', label: 'Compromisso interno' },
                { value: 'bloqueio', label: 'Bloqueio de agenda/estoque' },
              ]}
            />
            <ZincInput label="Hora" value={newTime} onChange={(e) => setNewTime(e.target.value)} />
          </div>
          <ZincInput label="Responsável" value={newResp} onChange={(e) => setNewResp(e.target.value)} />
          <div className="flex justify-end gap-2">
            <ZincButton variant="secondary" onClick={() => setNewOpen(false)}>Cancelar</ZincButton>
            <ZincButton
              variant="gold"
              onClick={() => {
                if (!newTitle.trim()) return;
                addCustomEntry({
                  date: selectedDate,
                  time: newTime,
                  title: newTitle.trim(),
                  kind: newKind,
                  responsavel: newResp,
                  detailText: newKind === 'bloqueio' ? 'Bloqueio manual na agenda' : 'Compromisso interno da equipe',
                });
                setNewTitle('');
                setNewOpen(false);
                onNotify('Compromisso adicionado na agenda!', 'success');
              }}
            >
              Salvar na agenda
            </ZincButton>
          </div>
        </div>
      </ZincModal>
    </div>
  );
};
