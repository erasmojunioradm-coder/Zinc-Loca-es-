import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar as CalendarIcon,
  Download,
  ExternalLink,
  MapPin,
  Plus,
  Printer,
  Send,
  X,
} from 'lucide-react';
import {
  ZincButton,
  ZincCard,
  ZincInput,
  ZincModal,
  ZincSelect,
  ZincStatusTag,
} from '../../shared/ui';
import { todayLocal } from '../../shared/utils/dates';
import { formatBRL } from '../../shared/utils/money';
import { useStockStore } from '../estoque/stockStore';
import { useRentalsStore } from '../locacao/rentalsStore';
import { useQuotesStore } from '../orcamentos/quotesStore';
import { defaultWhatsAppProvider } from '../whatsapp/whatsappProvider';
import {
  AGENDA_COLOR_LEGEND,
  buildAgendaItems,
  buildIcsContent,
  computeDailyLoad,
} from './agendaHelpers';
import { useAgendaStore } from './agendaStore';
import type { AgendaItem, AgendaViewMode } from './types';

const VIEW_MODES: AgendaViewMode[] = ['Mês', 'Semana', 'Dia', 'Lista', 'Equipe'];
const DECEMBER_DAYS = Array.from({ length: 31 }, (_, i) => `2026-12-${String(i + 1).padStart(2, '0')}`);

export const AgendaView: React.FC<{
  onOpenRentals?: () => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ onOpenRentals, onNotify }) => {
  const rentals = useRentalsStore((s) => s.rentals);
  const quotes = useQuotesStore((s) => s.quotes);
  const maintenance = useStockStore((s) => s.maintenanceOrders);

  const customEntries = useAgendaStore((s) => s.customEntries);
  const dailyCapacityLimit = useAgendaStore((s) => s.dailyCapacityLimit);
  const addCustomEntry = useAgendaStore((s) => s.addCustomEntry);

  const todayIso = todayLocal();
  const [mode, setMode] = useState<AgendaViewMode>('Mês');
  const [selectedDate, setSelectedDate] = useState(() => todayLocal());
  const [filterKind, setFilterKind] = useState('todos');
  const [selectedItem, setSelectedItem] = useState<AgendaItem | null>(null);
  const [newOpen, setNewOpen] = useState(false);

  const [newTitle, setNewTitle] = useState('');
  const [newTime, setNewTime] = useState('09:00');
  const [newKind, setNewKind] = useState<'compromisso' | 'bloqueio'>('compromisso');
  const [newResp, setNewResp] = useState('Equipe ZiNC');

  const allItems = useMemo(
    () => buildAgendaItems({ rentals, quotes, maintenance, customEntries, todayIso }),
    [rentals, quotes, maintenance, customEntries, todayIso]
  );

  const filtered = useMemo(
    () => (filterKind === 'todos' ? allItems : allItems.filter((i) => i.kind === filterKind)),
    [allItems, filterKind]
  );

  const weekDates = DECEMBER_DAYS.slice(13, 20); // 14 a 20/12
  const dayLoad = computeDailyLoad(allItems, selectedDate, dailyCapacityLimit);

  const handleExportIcs = () => {
    const ics = buildIcsContent(filtered);
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'ZiNC_Agenda.ics';
    a.click();
    URL.revokeObjectURL(url);
    onNotify('Arquivo ZiNC_Agenda.ics exportado!', 'success');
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
          <div>
            <h1 className="text-[1.2rem] font-bold text-[#0E1A3B]">Agenda · Dezembro 2026</h1>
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
          <ZincButton size="sm" variant="secondary" onClick={() => window.print()}>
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
            <div className="flex-1 min-h-0 grid grid-cols-7 grid-rows-5 gap-1.5">
              {DECEMBER_DAYS.map((dateIso) => {
                const items = filtered.filter((i) => i.date === dateIso);
                const load = computeDailyLoad(allItems, dateIso, dailyCapacityLimit);
                const isToday = dateIso === todayIso;
                const isSelected = dateIso === selectedDate;
                return (
                  <div
                    key={dateIso}
                    onClick={() => setSelectedDate(dateIso)}
                    className={`rounded-xl border p-1.5 flex flex-col gap-0.5 overflow-hidden cursor-pointer ${
                      isSelected
                        ? 'border-[#163BB8] bg-[#E8EEFC]/35'
                        : isToday
                        ? 'border-[#DFBC72] bg-[#FFFBEB]'
                        : 'border-[#DCE3F2] bg-white hover:bg-[#F5F8FE]'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[0.68rem] font-bold">
                      <span className={isToday ? 'text-[#B88628]' : 'text-[#0E1A3B]'}>
                        {Number(dateIso.slice(-2))}
                      </span>
                      {load.overloaded && <span className="text-[0.58rem] text-[#B91C1C]">● cheio</span>}
                    </div>
                    <div className="space-y-0.5 overflow-hidden">
                      {items.slice(0, 3).map((ev) => (
                        <button
                          key={ev.id}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedDate(dateIso);
                            setSelectedItem(ev);
                          }}
                          className="w-full text-left px-1 py-0.5 rounded text-[0.58rem] font-semibold truncate cursor-pointer"
                          style={{ backgroundColor: ev.colorBg, color: ev.colorText }}
                        >
                          {ev.title}
                        </button>
                      ))}
                      {items.length > 3 && (
                        <p className="text-[0.56rem] text-[#526082] pl-1">+{items.length - 3} mais</p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* SEMANA */}
          {mode === 'Semana' && (
            <div className="flex-1 min-h-0 grid grid-cols-7 gap-2 overflow-hidden">
              {weekDates.map((dateIso) => {
                const items = filtered.filter((i) => i.date === dateIso);
                return (
                  <div key={dateIso} className="rounded-xl border border-[#DCE3F2] bg-[#F5F8FE] p-2 flex flex-col gap-1.5 overflow-auto">
                    <p className="text-[0.74rem] font-bold text-[#0E1A3B] border-b border-[#DCE3F2] pb-1">
                      {dateIso.slice(-2)}/12
                    </p>
                    {items.map((ev) => (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => setSelectedItem(ev)}
                        className="text-left p-2 rounded-lg text-[0.66rem] font-semibold cursor-pointer"
                        style={{ backgroundColor: ev.colorBg, color: ev.colorText }}
                      >
                        <p className="opacity-80">{ev.time}</p>
                        <p className="leading-tight">{ev.title}</p>
                      </button>
                    ))}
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
