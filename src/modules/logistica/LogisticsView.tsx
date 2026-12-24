import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Download,
  MapPin,
  MessageCircle,
  Plus,
  Printer,
  Trash2,
  Truck,
} from 'lucide-react';
import {
  ZincButton,
  ZincCard,
  ZincInput,
  ZincSelect,
  ZincStatusTag,
  ZincTabs,
} from '../../shared/ui';
import { addDaysLocal, formatDateBR, todayLocal } from '../../shared/utils/dates';
import { downloadHtmlDocument, printHtmlDocument } from '../../shared/utils/printDocument';
import { useAccessStore } from '../acesso/accessStore';
import { useCatalogStore } from '../catalogo/catalogStore';
import { useRentalsStore } from '../locacao/rentalsStore';
import {
  applyCustomStopOrder,
  buildDriverWhatsAppMessage,
  buildGoogleMapsLink,
  buildManifestHtml,
  computeRouteLoadStats,
  consolidateDeliveryLoad,
  buildStopsForDate,
} from './logisticsEngine';
import { useLogisticsStore } from './logisticsStore';

const LOG_TABS = ['Rota do dia', 'Romaneio HTML', 'Frota'];

export const LogisticsView: React.FC<{
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ onNotify }) => {
  const rentals = useRentalsStore((s) => s.rentals);
  const catalog = useCatalogStore((s) => s.items);
  const company = useAccessStore((s) => s.company);

  const vehicles = useLogisticsStore((s) => s.vehicles);
  const routesByDate = useLogisticsStore((s) => s.routesByDate);
  const updateRouteMeta = useLogisticsStore((s) => s.updateRouteMeta);
  const setStopOrder = useLogisticsStore((s) => s.setStopOrder);
  const toggleStopCompleted = useLogisticsStore((s) => s.toggleStopCompleted);
  const addVehicle = useLogisticsStore((s) => s.addVehicle);
  const removeVehicle = useLogisticsStore((s) => s.removeVehicle);

  const [tab, setTab] = useState('Rota do dia');
  const [selectedDate, setSelectedDate] = useState(todayLocal());
  const [includeWeek, setIncludeWeek] = useState(false);

  // Novo veículo
  const [vehNome, setVehNome] = useState('');
  const [vehPlaca, setVehPlaca] = useState('');
  const [vehKg, setVehKg] = useState('1200');
  const [vehPecas, setVehPecas] = useState('300');

  const routePlan = routesByDate[selectedDate] ?? {
    id: `rt-${selectedDate}`,
    data: selectedDate,
    vehicleId: vehicles[0]?.id ?? '',
    motorista: '',
    observacoes: '',
    stopOrder: [],
    completedStopIds: [],
  };

  const selectedVehicle =
    vehicles.find((v) => v.id === routePlan.vehicleId) ?? vehicles[0];

  const baseStops = useMemo(
    () =>
      buildStopsForDate({
        rentals,
        catalog,
        targetDate: selectedDate,
        includeWeek,
        weekEndDate: addDaysLocal(selectedDate, 6),
        todayIso: todayLocal(),
      }),
    [rentals, catalog, selectedDate, includeWeek]
  );

  const stops = useMemo(
    () => applyCustomStopOrder(baseStops, routePlan.stopOrder),
    [baseStops, routePlan.stopOrder]
  );

  const consolidated = useMemo(() => consolidateDeliveryLoad(stops), [stops]);
  const stats = useMemo(
    () => computeRouteLoadStats(stops, selectedVehicle),
    [stops, selectedVehicle]
  );

  const manifestHtml = useMemo(
    () =>
      buildManifestHtml({
        company,
        date: selectedDate,
        motorista: routePlan.motorista,
        vehicle: selectedVehicle,
        stops,
        consolidated,
        observacoes: routePlan.observacoes,
      }),
    [company, selectedDate, routePlan.motorista, routePlan.observacoes, selectedVehicle, stops, consolidated]
  );

  const moveStop = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= stops.length) return;
    const ids = stops.map((s) => s.id);
    const [moved] = ids.splice(index, 1);
    ids.splice(target, 0, moved);
    setStopOrder(selectedDate, ids);
  };

  const handleDownloadManifest = () => {
    const blob = new Blob([manifestHtml], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `romaneio_${selectedDate}.html`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onNotify(`Romaneio do dia ${formatDateBR(selectedDate)} baixado!`, 'success');
  };

  const handleSendDriverWhatsApp = () => {
    const text = buildDriverWhatsAppMessage({
      company,
      date: selectedDate,
      motorista: routePlan.motorista,
      vehicle: selectedVehicle,
      stops,
      observacoes: routePlan.observacoes,
    });
    const link = document.createElement('a');
    link.href = `https://wa.me/?text=${encodeURIComponent(text)}`;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.click();
    onNotify('Abrindo WhatsApp com o roteiro da equipe.', 'info');
  };

  const handleAddVehicle = () => {
    if (!vehNome.trim()) {
      onNotify('Informe o nome do veículo.', 'warning');
      return;
    }
    addVehicle({
      nome: vehNome,
      placa: vehPlaca || 'SEM-PLACA',
      capacidadeKg: Number(vehKg) || 600,
      maxPecas: Number(vehPecas) || 150,
      ativo: true,
    });
    setVehNome('');
    setVehPlaca('');
    onNotify('Veículo adicionado à frota!', 'success');
  };

  return (
    <div className="w-full h-full flex flex-col gap-3.5 p-[1.25rem] min-h-0 overflow-hidden bg-[#F1F5FC]">
      {/* Cabeçalho */}
      <div className="flex items-start justify-between gap-4 shrink-0 flex-wrap">
        <div>
          <h1 className="text-[1.45rem] font-extrabold tracking-tight text-[#0E1A3B] leading-tight">
            Rotas & Romaneio
          </h1>
          <p className="text-[0.8rem] text-[#526082] mt-0.5">
            Organize a ordem de entregas e coletas, confira a carga do veículo e gere o romaneio pronto.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <ZincButton variant="secondary" size="sm" onClick={handleSendDriverWhatsApp}>
            <MessageCircle className="w-3.5 h-3.5 text-[#16A34A]" />
            Enviar p/ motorista
          </ZincButton>
          <ZincButton size="sm" onClick={handleDownloadManifest}>
            <Download className="w-3.5 h-3.5" />
            Baixar Romaneio
          </ZincButton>
        </div>
      </div>

      <div className="flex items-center justify-between gap-3 shrink-0 flex-wrap">
        <ZincTabs tabs={LOG_TABS} activeTab={tab} onChange={setTab} />
        {tab !== 'Frota' && (
          <div className="flex items-center gap-3 flex-wrap">
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="rounded-[0.65rem] border border-[#CED8EC] bg-white px-3 py-1.5 text-[0.8rem] text-[#0E1A3B] focus:border-[#163BB8] focus:outline-none"
            />
            <label className="flex items-center gap-1.5 text-[0.76rem] text-[#2E3D66] cursor-pointer">
              <input
                type="checkbox"
                checked={includeWeek}
                onChange={(e) => setIncludeWeek(e.target.checked)}
                className="rounded border-[#C8C4E3] text-[#163BB8]"
              />
              Ver próximos 7 dias
            </label>
          </div>
        )}
      </div>

      {/* ABA 1: ROTA DO DIA */}
      {tab === 'Rota do dia' && (
        <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
          {/* KPIs de capacidade */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 shrink-0">
            <ZincCard className="p-3.5">
              <p className="text-[0.7rem] font-semibold text-[#526082]">Paradas na rota</p>
              <p className="text-[1.25rem] font-extrabold text-[#0E1A3B] zinc-tabular mt-0.5">
                {stats.totalStops}
              </p>
              <p className="text-[0.68rem] text-[#7C88A8]">
                {stats.deliveriesCount} entrega(s) · {stats.pickupsCount} coleta(s)
              </p>
            </ZincCard>

            <ZincCard className="p-3.5">
              <p className="text-[0.7rem] font-semibold text-[#526082]">Volume de embarque</p>
              <p className="text-[1.25rem] font-extrabold text-[#163BB8] zinc-tabular mt-0.5">
                {stats.deliveryPieces} peças
              </p>
              <p className="text-[0.68rem] text-[#7C88A8]">
                {stats.piecesUsagePercent}% da capacidade ({selectedVehicle?.maxPecas ?? 0} un)
              </p>
            </ZincCard>

            <ZincCard className="p-3.5">
              <p className="text-[0.7rem] font-semibold text-[#526082]">Peso estimado</p>
              <p className="text-[1.25rem] font-extrabold text-[#0E1A3B] zinc-tabular mt-0.5">
                {stats.deliveryWeightKg} kg
              </p>
              <p className="text-[0.68rem] text-[#7C88A8]">
                {stats.weightUsagePercent}% de {selectedVehicle?.capacidadeKg ?? 0} kg
              </p>
            </ZincCard>

            <ZincCard className="p-3.5">
              <p className="text-[0.7rem] font-semibold text-[#526082]">Situação do veículo</p>
              <div className="flex items-center gap-1.5 mt-1">
                {stats.overloaded ? (
                  <>
                    <AlertTriangle className="w-4 h-4 text-[#DC2626] shrink-0" />
                    <span className="text-[0.95rem] font-extrabold text-[#B91C1C]">Sobrecarga!</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0" />
                    <span className="text-[0.95rem] font-extrabold text-[#15803D]">Dentro do limite</span>
                  </>
                )}
              </div>
              <p className="text-[0.68rem] text-[#7C88A8] mt-0.5 truncate">
                {selectedVehicle?.nome ?? '—'}
              </p>
            </ZincCard>
          </div>

          <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[1fr_20rem] gap-3.5 overflow-hidden">
            {/* Lista ordenada de paradas */}
            <ZincCard className="p-4 flex flex-col min-h-0 overflow-hidden">
              <div className="mb-2.5 shrink-0">
                <h2 className="text-[0.92rem] font-bold text-[#0E1A3B]">
                  Sequência de paradas ({stops.length})
                </h2>
                <p className="text-[0.72rem] text-[#526082]">
                  Use as setas para definir a ordem ideal de saída e marque conforme concluir.
                </p>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto space-y-2 pr-1">
                {stops.length === 0 ? (
                  <div className="h-full flex items-center justify-center p-8 text-center text-[0.82rem] text-[#7C88A8]">
                    Nenhuma entrega ou coleta programada para {formatDateBR(selectedDate)}. Experimente marcar “Ver próximos 7 dias”.
                  </div>
                ) : (
                  stops.map((stop, idx) => {
                    const done = routePlan.completedStopIds.includes(stop.id);
                    return (
                      <div
                        key={stop.id}
                        className={`rounded-xl border p-3 flex items-start gap-3 transition-all ${
                          done
                            ? 'bg-[#F5F8FE] border-[#DCE3F2] opacity-75'
                            : stop.atrasada
                            ? 'bg-[#FEF2F2] border-[#FECACA]'
                            : 'bg-white border-[#CED8EC]'
                        }`}
                      >
                        <div className="flex flex-col items-center gap-1 shrink-0">
                          <span className="w-6 h-6 rounded-full bg-[#E8EEFC] text-[#163BB8] text-[0.72rem] font-extrabold flex items-center justify-center">
                            {idx + 1}
                          </span>
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveStop(idx, -1)}
                            aria-label="Subir parada"
                            className="p-0.5 text-[#526082] hover:text-[#163BB8] disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === stops.length - 1}
                            onClick={() => moveStop(idx, 1)}
                            aria-label="Descer parada"
                            className="p-0.5 text-[#526082] hover:text-[#163BB8] disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <ZincStatusTag
                              label={
                                stop.kind === 'entrega'
                                  ? 'Entrega'
                                  : stop.atrasada
                                  ? 'Coleta atrasada'
                                  : 'Coleta'
                              }
                              bg={
                                stop.kind === 'entrega'
                                  ? '#E8EEFC'
                                  : stop.atrasada
                                  ? '#FEE2E2'
                                  : '#DBEAFE'
                              }
                              color={
                                stop.kind === 'entrega'
                                  ? '#163BB8'
                                  : stop.atrasada
                                  ? '#B91C1C'
                                  : '#1D4ED8'
                              }
                            />
                            <strong className="text-[0.82rem] text-[#0E1A3B]">
                              {stop.numero} · {stop.clienteNome}
                            </strong>
                            <span className="text-[0.72rem] text-[#526082] ml-auto">
                              {formatDateBR(stop.data)} · {stop.horario}
                            </span>
                          </div>
                          <p className="text-[0.74rem] text-[#2E3D66] mt-1 truncate">
                            {stop.endereco}
                          </p>
                          <p className="text-[0.7rem] text-[#7C88A8] mt-0.5">
                            {stop.totalPecas} peças (~{stop.pesoEstimadoKg} kg) · Tel.: {stop.clienteTelefone}
                          </p>
                          <div className="flex items-center gap-3 mt-2">
                            <label className="flex items-center gap-1.5 text-[0.74rem] font-semibold text-[#0E1A3B] cursor-pointer">
                              <input
                                type="checkbox"
                                checked={done}
                                onChange={() => toggleStopCompleted(selectedDate, stop.id)}
                                className="rounded border-[#C8C4E3] text-[#16A34A]"
                              />
                              Concluída
                            </label>
                            <a
                              href={buildGoogleMapsLink(stop.endereco)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[0.72rem] font-semibold text-[#163BB8] hover:underline"
                            >
                              <MapPin className="w-3 h-3" />
                              Abrir no mapa
                            </a>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </ZincCard>

            {/* Equipe, veículo e carga consolidada */}
            <ZincCard className="p-4 flex flex-col gap-3 min-h-0 overflow-y-auto">
              <div className="flex items-center gap-2">
                <Truck className="w-4 h-4 text-[#163BB8]" />
                <h3 className="text-[0.88rem] font-bold text-[#0E1A3B]">Expedição</h3>
              </div>

              <ZincSelect
                label="Veículo"
                value={selectedVehicle?.id ?? ''}
                onChange={(e) => updateRouteMeta(selectedDate, { vehicleId: e.target.value })}
                options={vehicles.map((v) => ({
                  value: v.id,
                  label: `${v.nome} (${v.capacidadeKg}kg)`,
                }))}
              />

              <ZincInput
                label="Motorista / equipe"
                value={routePlan.motorista}
                onChange={(e) => updateRouteMeta(selectedDate, { motorista: e.target.value })}
                placeholder="Ex.: Marcos e Carlos"
              />

              <div className="flex flex-col gap-1">
                <label className="text-[0.74rem] font-semibold text-[#2E3D66]">
                  Observações da saída
                </label>
                <textarea
                  value={routePlan.observacoes}
                  onChange={(e) => updateRouteMeta(selectedDate, { observacoes: e.target.value })}
                  placeholder="Ex.: levar cintas extras e carrinho plataforma..."
                  className="w-full min-h-[4.5rem] rounded-xl border border-[#CED8EC] bg-white p-2.5 text-[0.76rem] resize-none focus:border-[#163BB8] focus:outline-none"
                />
              </div>

              <div className="pt-2 border-t border-[#DCE3F2]">
                <p className="text-[0.7rem] font-bold uppercase tracking-wider text-[#526082] mb-1.5">
                  Carga consolidada ({consolidated.length})
                </p>
                {consolidated.length === 0 ? (
                  <p className="text-[0.74rem] text-[#7C88A8]">Sem entregas para embarcar nesta data.</p>
                ) : (
                  <ul className="space-y-1 text-[0.76rem]">
                    {consolidated.map((item) => (
                      <li
                        key={`${item.codigo}-${item.nome}`}
                        className="flex justify-between gap-2 py-1 border-b border-[#F1F5FC]"
                      >
                        <span className="text-[#0E1A3B] truncate">{item.nome}</span>
                        <strong className="text-[#163BB8] zinc-tabular shrink-0">
                          {item.quantidadeTotal}x
                        </strong>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </ZincCard>
          </div>
        </div>
      )}

      {/* ABA 2: ROMANEIO HTML */}
      {tab === 'Romaneio HTML' && (
        <ZincCard className="flex-1 min-h-0 p-3 flex flex-col gap-2 overflow-hidden bg-[#E9E7F4]">
          <div className="flex items-center justify-between gap-2 shrink-0">
            <strong className="text-[0.84rem] text-[#0E1A3B]">
              Prévia do Romaneio de Carga
            </strong>
            <div className="flex items-center gap-2">
              <ZincButton
                size="sm"
                variant="gold"
                onClick={() => {
                  const ok = printHtmlDocument(
                    manifestHtml,
                    'Romaneio_de_Carga_ZiNC',
                    'a4-portrait'
                  );
                  onNotify(
                    ok
                      ? 'Abrindo impressão do romaneio de carga...'
                      : 'Use Baixar HTML para imprimir externamente.',
                    ok ? 'info' : 'warning'
                  );
                }}
              >
                <Printer className="w-3.5 h-3.5" />
                Imprimir / PDF
              </ZincButton>
              <ZincButton
                size="sm"
                variant="outline"
                onClick={() => {
                  downloadHtmlDocument(manifestHtml, 'romaneio-de-carga.html');
                  onNotify('Romaneio HTML salvo.', 'success');
                }}
              >
                <Download className="w-3.5 h-3.5" />
                Baixar HTML
              </ZincButton>
            </div>
          </div>
          <iframe
            title="Prévia do Romaneio de Carga"
            sandbox=""
            srcDoc={manifestHtml}
            className="flex-1 w-full bg-white rounded-xl border border-[#D4D0EC]"
          />
        </ZincCard>
      )}

      {/* ABA 3: FROTA */}
      {tab === 'Frota' && (
        <ZincCard className="flex-1 min-h-0 p-4 flex flex-col overflow-hidden">
          <h2 className="text-[0.95rem] font-bold text-[#0E1A3B] mb-3 shrink-0">
            Veículos da frota ({vehicles.length})
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-[1fr_8rem_8rem_8rem_auto] gap-2.5 items-end pb-3 mb-3 border-b border-[#DCE3F2] shrink-0">
            <ZincInput
              label="Nome do veículo"
              value={vehNome}
              onChange={(e) => setVehNome(e.target.value)}
              placeholder="Ex.: Caminhão Baú Médio"
            />
            <ZincInput
              label="Placa"
              value={vehPlaca}
              onChange={(e) => setVehPlaca(e.target.value)}
              placeholder="XYZ-9K88"
            />
            <ZincInput
              label="Cap. (kg)"
              type="number"
              value={vehKg}
              onChange={(e) => setVehKg(e.target.value)}
            />
            <ZincInput
              label="Máx. peças"
              type="number"
              value={vehPecas}
              onChange={(e) => setVehPecas(e.target.value)}
            />
            <ZincButton size="sm" className="mb-0.5" onClick={handleAddVehicle}>
              <Plus className="w-3.5 h-3.5" />
              Adicionar
            </ZincButton>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-[#F1EFFA]">
            {vehicles.map((v) => (
              <div
                key={v.id}
                className="py-3 px-2 flex items-center justify-between gap-4 hover:bg-[#F5F8FE] rounded-lg"
              >
                <div>
                  <p className="text-[0.86rem] font-bold text-[#0E1A3B]">
                    {v.nome}{' '}
                    <span className="text-[0.74rem] font-medium text-[#526082]">({v.placa})</span>
                  </p>
                  <p className="text-[0.72rem] text-[#526082]">
                    Capacidade: {v.capacidadeKg} kg · Limite sugerido: {v.maxPecas} peças
                  </p>
                </div>
                <button
                  type="button"
                  disabled={vehicles.length <= 1}
                  onClick={() => {
                    removeVehicle(v.id);
                    onNotify('Veículo removido.', 'info');
                  }}
                  aria-label="Excluir veículo"
                  className="p-1.5 text-[#7C88A8] hover:text-[#DC2626] disabled:opacity-30 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </ZincCard>
      )}
    </div>
  );
};
