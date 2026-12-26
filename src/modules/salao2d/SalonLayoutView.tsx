import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Download,
  Grid3X3,
  Lock,
  Plus,
  Printer,
  RotateCw,
  Trash2,
  Unlock,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  ZincButton,
  ZincCard,
  ZincInput,
  ZincModal,
  ZincSelect,
} from '../../shared/ui';
import { resolveCompanyDisplayName } from '../../config/brand.config';
import { downloadHtmlDocument, printHtmlDocument } from '../../shared/utils/printDocument';
import { useAccessStore } from '../acesso/accessStore';
import { useCatalogStore } from '../catalogo/catalogStore';
import { useStockStore } from '../estoque/stockStore';
import { useAdvancedRentalsStore } from '../locacao/advanced/advancedStore';
import { useRentalsStore } from '../locacao/rentalsStore';
import {
  SALON_ELEMENT_PRESETS,
  buildSalonBlueprintSvg,
  buildSalonPrintableHtml,
  computeSalonMetrics,
  fitSalonLabel,
  snapMeters,
} from './salonEngine';
import { useSalonStore } from './salonStore';
import type { SalonElementKind } from './types';

export const SalonLayoutView: React.FC<{
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ onNotify }) => {
  const {
    layouts,
    activeLayoutId,
    setActiveLayout,
    createLayout,
    updateLayoutMeta,
    deleteLayout,
    addElement,
    updateElement,
    duplicateElement,
    removeElement,
  } = useSalonStore();

  const companyName = useAccessStore((s) => resolveCompanyDisplayName(s.company.nomeFantasia));
  const rentalRules = useAccessStore((s) => s.rentalRules);
  const catalogItems = useCatalogStore((s) => s.items);
  const rentals = useRentalsStore((s) => s.rentals);
  const maintenanceOrders = useStockStore((s) => s.maintenanceOrders);
  const thirdPartyItems = useStockStore((s) => s.thirdPartyItems);
  const optionHolds = useAdvancedRentalsStore((s) => s.optionHolds);

  const activeLayout = useMemo(
    () =>
      layouts.find((l) => l.id === activeLayoutId) ??
      layouts[0] ?? {
        id: '__empty__',
        nome: 'Nenhuma planta cadastrada',
        localNome: '',
        eventoTipo: 'Evento',
        widthM: 12,
        lengthM: 10,
        gridStepM: 0.5,
        targetGuests: 50,
        observacoes: '',
        atualizadoEm: '',
        elements: [],
      },
    [layouts, activeLayoutId]
  );
  const hasRealLayouts = layouts.length > 0;

  const [selectedId, setSelectedId] = useState<string | null>(
    () => activeLayout?.elements[0]?.id ?? null
  );
  const [showGrid, setShowGrid] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [newModalOpen, setNewModalOpen] = useState(false);
  const [previewHtml, setPreviewHtml] = useState<string | null>(null);
  const [confirmDeleteLayoutId, setConfirmDeleteLayoutId] = useState<string | null>(null);

  const [newNome, setNewNome] = useState('');
  const [newLocal, setNewLocal] = useState('');
  const [newWidthM, setNewWidthM] = useState(12);
  const [newLengthM, setNewLengthM] = useState(10);
  const [newGuests, setNewGuests] = useState(80);
  const [newRentalId, setNewRentalId] = useState('');

  const dragRef = useRef<{
    elementId: string;
    startClientX: number;
    startClientY: number;
    origXM: number;
    origYM: number;
  } | null>(null);

  const activeProducts = useMemo(
    () => catalogItems.filter((item) => !item.excluidoEm && item.tipo !== 'servico'),
    [catalogItems]
  );

  const activeRentals = useMemo(
    () => rentals.filter((r) => r.status !== 'cancelada'),
    [rentals]
  );

  const metrics = useMemo(
    () =>
      computeSalonMetrics(activeLayout, {
        catalogItems,
        rentals,
        maintenanceOrders,
        thirdPartyItems,
        optionHolds,
        rentalRules,
      }),
    [activeLayout, catalogItems, rentals, maintenanceOrders, thirdPartyItems, optionHolds, rentalRules]
  );

  const selectedElement = useMemo(
    () => activeLayout.elements.find((e) => e.id === selectedId) ?? null,
    [activeLayout.elements, selectedId]
  );

  const pxPerMeter = 44 * zoom;
  const pad = 28;
  const svgW = Math.round(activeLayout.widthM * pxPerMeter + pad * 2);
  const svgH = Math.round(activeLayout.lengthM * pxPerMeter + pad * 2);

  const collisionIds = useMemo(() => {
    const ids = new Set<string>();
    for (const c of metrics.collisions) {
      ids.add(c.elementAId);
      if (c.elementBId) ids.add(c.elementBId);
    }
    return ids;
  }, [metrics.collisions]);

  const handleSvgPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const el = activeLayout.elements.find((item) => item.id === drag.elementId);
    if (!el || el.locked) return;

    const dxM = (e.clientX - drag.startClientX) / pxPerMeter;
    const dyM = (e.clientY - drag.startClientY) / pxPerMeter;
    const snappedX = snapMeters(drag.origXM + dxM, activeLayout.gridStepM || 0.25);
    const snappedY = snapMeters(drag.origYM + dyM, activeLayout.gridStepM || 0.25);
    const clampedX = Math.max(0, Math.min(activeLayout.widthM - el.widthM, Number(snappedX.toFixed(2))));
    const clampedY = Math.max(0, Math.min(activeLayout.lengthM - el.heightM, Number(snappedY.toFixed(2))));

    updateElement(activeLayout.id, el.id, { xM: clampedX, yM: clampedY });
  };

  const handleSvgPointerUp = () => {
    dragRef.current = null;
  };

  const handleAddPreset = (kind: SalonElementKind) => {
    const created = addElement(activeLayout.id, kind);
    if (created) {
      setSelectedId(created.id);
      onNotify(`Elemento "${created.label}" adicionado ao salão.`, 'success');
    }
  };

  const handleDownloadSvg = () => {
    const svg = buildSalonBlueprintSvg(activeLayout);
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${activeLayout.nome.replace(/[^a-zA-Z0-9_-]+/g, '_').toLowerCase()}.svg`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('Planta SVG baixada.', 'success');
  };

  const handleOpenPrintable = () => {
    setPreviewHtml(buildSalonPrintableHtml(activeLayout, metrics, companyName));
  };

  const handleCreateLayout = () => {
    const linkedRental = activeRentals.find((r) => r.id === newRentalId);
    const created = createLayout({
      nome: newNome || (linkedRental ? `Planta · ${linkedRental.clienteNome}` : 'Nova Planta 2D'),
      localNome: newLocal || linkedRental?.localEvento || '',
      eventoTipo: linkedRental?.eventoTipo || 'Casamento',
      widthM: newWidthM,
      lengthM: newLengthM,
      targetGuests: linkedRental?.convidados || newGuests,
      rentalId: linkedRental?.id,
      dataEvento: linkedRental?.dataEvento,
    });
    setSelectedId(created.elements[0]?.id ?? null);
    setNewModalOpen(false);
    setNewNome('');
    setNewLocal('');
    setNewRentalId('');
    onNotify(`Planta "${created.nome}" criada.`, 'success');
  };

  return (
    <div className="h-full min-h-0 flex flex-col bg-[#F1F5FC] overflow-hidden">
      {/* Header */}
      <div className="px-6 py-4 bg-white border-b border-[#DCE3F2] flex flex-wrap items-center justify-between gap-4 shrink-0">
        <div>
          <h1 className="text-[1.125rem] font-bold text-[#0E1A3B] tracking-tight">
            Layout do Salão 2D
          </h1>
          <p className="text-[0.76rem] text-[#526082] tabular-nums">
            <span>{activeLayout.widthM.toFixed(1)} m × {activeLayout.lengthM.toFixed(1)} m</span>
            <span className="mx-1.5 text-[#94A3B8]">·</span>
            <span>{metrics.areaM2.toFixed(1)} m²</span>
            <span className="mx-1.5 text-[#94A3B8]">·</span>
            <span>{metrics.totalSeats} de {activeLayout.targetGuests} lugares ({metrics.seatCoveragePercent}%)</span>
            <span className="mx-1.5 text-[#94A3B8]">·</span>
            <span>Circulação livre {metrics.circulationPercent}%</span>
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {hasRealLayouts && (
            <div className="min-w-[17rem] max-w-[23rem]">
              <ZincSelect
                value={activeLayout.id}
                onChange={(e) => {
                  setActiveLayout(e.target.value);
                  const target = layouts.find((l) => l.id === e.target.value);
                  setSelectedId(target?.elements[0]?.id ?? null);
                }}
                options={layouts.map((l) => ({ value: l.id, label: l.nome }))}
              />
            </div>
          )}
          <ZincButton variant="secondary" size="sm" onClick={() => setNewModalOpen(true)}>
            <Plus className="w-3.5 h-3.5" />
            Nova planta
          </ZincButton>
          <ZincButton variant="secondary" size="sm" disabled={!hasRealLayouts} onClick={handleDownloadSvg}>
            <Download className="w-3.5 h-3.5" />
            Baixar SVG
          </ZincButton>
          <ZincButton variant="primary" size="sm" disabled={!hasRealLayouts} onClick={handleOpenPrintable}>
            <Printer className="w-3.5 h-3.5" />
            Imprimir / PDF
          </ZincButton>
        </div>
      </div>

      {!hasRealLayouts ? (
        <div className="flex-1 flex items-center justify-center p-6">
          <ZincCard className="p-8 max-w-md text-center">
            <h2 className="text-[1rem] font-bold text-[#0E1A3B] mb-2">
              Nenhuma planta de salão cadastrada
            </h2>
            <p className="text-[0.8rem] text-[#526082] mb-5">
              Crie uma nova planta 2D com as medidas do espaço para organizar mesas, aparadores e validar o estoque real.
            </p>
            <ZincButton variant="primary" onClick={() => setNewModalOpen(true)}>
              <Plus className="w-4 h-4" />
              Criar primeira planta 2D
            </ZincButton>
          </ZincCard>
        </div>
      ) : (
      /* Main 3-zone Workbench */
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-4 p-5 overflow-y-auto lg:overflow-hidden">
        {/* Left Palette */}
        <div className="lg:col-span-3 min-h-0 flex flex-col">
          <ZincCard className="h-full min-h-0 max-h-[18rem] lg:max-h-none flex flex-col p-4 overflow-hidden">
            <div className="shrink-0 mb-3">
              <h2 className="text-[0.82rem] font-bold text-[#0E1A3B] mb-1">
                Biblioteca de elementos
              </h2>
              <p className="text-[0.71rem] text-[#526082]">
                Clique para inserir na planta e arraste para posicionar.
              </p>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-1.5">
              {SALON_ELEMENT_PRESETS.map((preset) => (
                <button
                  key={preset.kind}
                  type="button"
                  onClick={() => handleAddPreset(preset.kind)}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-[#E2E8F0] hover:border-[#163BB8] hover:bg-[#F5F8FE] text-left transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-[0.76rem] font-semibold text-[#0E1A3B] truncate">
                      {preset.label}
                    </p>
                    <p className="text-[0.67rem] text-[#64748B] font-mono tabular-nums">
                      {preset.widthM.toFixed(2)}m × {preset.heightM.toFixed(2)}m
                    </p>
                  </div>
                  <Plus className="w-3.5 h-3.5 text-[#163BB8] shrink-0" />
                </button>
              ))}
            </div>
          </ZincCard>
        </div>

        {/* Center 2D Architectural Canvas */}
        <div className="lg:col-span-6 min-h-[24rem] lg:min-h-0 flex flex-col gap-3">
          <ZincCard className="p-3 flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2 text-[0.75rem] text-[#526082]">
              <button
                type="button"
                onClick={() => setShowGrid((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[0.72rem] font-semibold cursor-pointer ${
                  showGrid
                    ? 'border-[#163BB8] bg-[#E8EEFC] text-[#163BB8]'
                    : 'border-[#DCE3F2] bg-white text-[#526082]'
                }`}
              >
                <Grid3X3 className="w-3.5 h-3.5" />
                Grade 1m
              </button>
              <span className="tabular-nums">
                Passo: {(activeLayout.gridStepM || 0.5).toFixed(2)}m
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.15).toFixed(2))))}
                className="p-1.5 rounded-lg border border-[#DCE3F2] hover:bg-[#F5F8FE] cursor-pointer"
                title="Reduzir zoom"
              >
                <ZoomOut className="w-3.5 h-3.5 text-[#526082]" />
              </button>
              <span className="text-[0.74rem] font-mono tabular-nums text-[#0E1A3B] px-1.5">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(1.8, Number((z + 0.15).toFixed(2))))}
                className="p-1.5 rounded-lg border border-[#DCE3F2] hover:bg-[#F5F8FE] cursor-pointer"
                title="Aumentar zoom"
              >
                <ZoomIn className="w-3.5 h-3.5 text-[#526082]" />
              </button>
            </div>
          </ZincCard>

          <ZincCard className="flex-1 min-h-0 overflow-auto p-4 bg-[#FAFCFF] flex items-start">
            <svg
              width={svgW}
              height={svgH}
              viewBox={`0 0 ${svgW} ${svgH}`}
              onPointerMove={handleSvgPointerMove}
              onPointerUp={handleSvgPointerUp}
              onPointerLeave={handleSvgPointerUp}
              className="mx-auto shrink-0 select-none touch-none bg-white border border-[#CBD5E1] rounded-lg"
            >
              {/* Grid lines */}
              {showGrid &&
                Array.from({ length: Math.floor(activeLayout.widthM) + 1 }, (_, m) => {
                  const x = pad + m * pxPerMeter;
                  return (
                    <g key={`gx-${m}`}>
                      <line
                        x1={x}
                        y1={pad}
                        x2={x}
                        y2={pad + activeLayout.lengthM * pxPerMeter}
                        stroke="#E2E8F0"
                        strokeWidth={1}
                      />
                      <text x={x} y={pad - 8} fontSize={10} fill="#64748B" textAnchor="middle">
                        {m}m
                      </text>
                    </g>
                  );
                })}
              {showGrid &&
                Array.from({ length: Math.floor(activeLayout.lengthM) + 1 }, (_, m) => {
                  const y = pad + m * pxPerMeter;
                  return (
                    <g key={`gy-${m}`}>
                      <line
                        x1={pad}
                        y1={y}
                        x2={pad + activeLayout.widthM * pxPerMeter}
                        y2={y}
                        stroke="#E2E8F0"
                        strokeWidth={1}
                      />
                      <text x={pad - 8} y={y + 4} fontSize={10} fill="#64748B" textAnchor="end">
                        {m}m
                      </text>
                    </g>
                  );
                })}

              {/* Room perimeter */}
              <rect
                x={pad}
                y={pad}
                width={activeLayout.widthM * pxPerMeter}
                height={activeLayout.lengthM * pxPerMeter}
                fill="#FFFFFF"
                fillOpacity={0.35}
                stroke="#0E1A3B"
                strokeWidth={2.2}
                onClick={() => setSelectedId(null)}
              />

              {/* Placed Elements */}
              {activeLayout.elements.map((el) => {
                const x = pad + el.xM * pxPerMeter;
                const y = pad + el.yM * pxPerMeter;
                const w = el.widthM * pxPerMeter;
                const h = el.heightM * pxPerMeter;
                const cx = x + w / 2;
                const cy = y + h / 2;
                const isSelected = el.id === selectedId;
                const hasIssue = collisionIds.has(el.id);
                const strokeColor = hasIssue ? '#DC2626' : isSelected ? '#163BB8' : el.color;
                const fitted = fitSalonLabel(el.label, el.shape === 'circle' ? w * 0.92 : w, 10);
                const labelY = el.seats > 0 ? cy - 2 : cy + fitted.fontSize * 0.35;

                return (
                  <g
                    key={el.id}
                    style={{ cursor: el.locked ? 'default' : 'grab' }}
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      setSelectedId(el.id);
                      if (el.locked) return;
                      dragRef.current = {
                        elementId: el.id,
                        startClientX: e.clientX,
                        startClientY: e.clientY,
                        origXM: el.xM,
                        origYM: el.yM,
                      };
                    }}
                  >
                    <title>{el.label}</title>
                    {el.shape === 'circle' ? (
                      <ellipse
                        cx={cx}
                        cy={cy}
                        rx={w / 2}
                        ry={h / 2}
                        fill={`${el.color}24`}
                        stroke={strokeColor}
                        strokeWidth={isSelected || hasIssue ? 2.6 : 1.7}
                      />
                    ) : (
                      <rect
                        x={x}
                        y={y}
                        width={w}
                        height={h}
                        rx={5}
                        fill={`${el.color}24`}
                        stroke={strokeColor}
                        strokeWidth={isSelected || hasIssue ? 2.6 : 1.7}
                        transform={`rotate(${el.rotationDeg} ${cx} ${cy})`}
                      />
                    )}
                    <text
                      x={cx}
                      y={labelY}
                      fontSize={fitted.fontSize}
                      fontWeight={600}
                      fill="#0E1A3B"
                      textAnchor="middle"
                      pointerEvents="none"
                    >
                      {fitted.text}
                    </text>
                    {el.seats > 0 && (
                      <text
                        x={cx}
                        y={cy + 10}
                        fontSize={8.5}
                        fill="#526082"
                        textAnchor="middle"
                        pointerEvents="none"
                      >
                        {el.seats} lug.
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          </ZincCard>

          {(metrics.collisions.length > 0 || metrics.hasStockAlert) && (
            <ZincCard className="p-3 border-[#FECACA] bg-[#FEF2F2] shrink-0">
              <div className="flex items-start gap-2 text-[0.75rem] text-[#991B1B]">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  {metrics.collisions.slice(0, 3).map((c) => (
                    <p key={c.id}>{c.message}</p>
                  ))}
                  {metrics.stockChecks
                    .filter((s) => !s.ok)
                    .map((s) => (
                      <p key={s.productId}>
                        Estoque insuficiente para "{s.productName}": requer {s.requiredQty}, disponível {s.availableQty}.
                      </p>
                    ))}
                </div>
              </div>
            </ZincCard>
          )}
        </div>

        {/* Right Inspector & Room Config */}
        <div className="lg:col-span-3 lg:min-h-0 flex flex-col gap-3 lg:overflow-y-auto pr-1">
          <ZincCard className="p-4 space-y-3 shrink-0">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[0.82rem] font-bold text-[#0E1A3B]">Propriedades da planta</h2>
              {layouts.length > 1 && (
                confirmDeleteLayoutId === activeLayout.id ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        const deletingId = activeLayout.id;
                        const nextLayout = layouts.find((l) => l.id !== deletingId);
                        deleteLayout(deletingId);
                        setConfirmDeleteLayoutId(null);
                        setSelectedId(nextLayout?.elements[0]?.id ?? null);
                        onNotify('Planta excluída.', 'info');
                      }}
                      className="px-2 py-0.5 rounded bg-[#DC2626] text-white text-[0.7rem] font-semibold hover:bg-[#B91C1C] cursor-pointer"
                    >
                      Confirmar
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteLayoutId(null)}
                      className="px-2 py-0.5 rounded border border-[#CED8EC] text-[#526082] text-[0.7rem] font-semibold hover:bg-[#F5F8FE] cursor-pointer"
                    >
                      Cancelar
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteLayoutId(activeLayout.id)}
                    className="text-[0.72rem] text-[#DC2626] hover:underline cursor-pointer"
                  >
                    Excluir
                  </button>
                )
              )}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[0.68rem] font-semibold text-[#526082] mb-1">
                  Largura (m)
                </label>
                <ZincInput
                  type="number"
                  min={4}
                  max={60}
                  step={0.5}
                  value={activeLayout.widthM}
                  onChange={(e) =>
                    updateLayoutMeta(activeLayout.id, { widthM: Math.max(4, Number(e.target.value) || 4) })
                  }
                />
              </div>
              <div>
                <label className="block text-[0.68rem] font-semibold text-[#526082] mb-1">
                  Comprimento (m)
                </label>
                <ZincInput
                  type="number"
                  min={4}
                  max={60}
                  step={0.5}
                  value={activeLayout.lengthM}
                  onChange={(e) =>
                    updateLayoutMeta(activeLayout.id, { lengthM: Math.max(4, Number(e.target.value) || 4) })
                  }
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[0.68rem] font-semibold text-[#526082] mb-1">
                  Convidados meta
                </label>
                <ZincInput
                  type="number"
                  min={1}
                  value={activeLayout.targetGuests}
                  onChange={(e) =>
                    updateLayoutMeta(activeLayout.id, { targetGuests: Math.max(1, Number(e.target.value) || 1) })
                  }
                />
              </div>
              <div>
                <label className="block text-[0.68rem] font-semibold text-[#526082] mb-1">
                  Vincular locação
                </label>
                <ZincSelect
                  value={activeLayout.rentalId || ''}
                  onChange={(e) => {
                    const r = activeRentals.find((item) => item.id === e.target.value);
                    updateLayoutMeta(activeLayout.id, {
                      rentalId: r?.id || undefined,
                      dataEvento: r?.dataEvento || activeLayout.dataEvento,
                      localNome: r?.localEvento || activeLayout.localNome,
                    });
                  }}
                  options={[
                    { value: '', label: 'Sem vínculo' },
                    ...activeRentals.map((r) => ({
                      value: r.id,
                      label: `${r.numero} · ${r.clienteNome}`,
                    })),
                  ]}
                />
              </div>
            </div>
          </ZincCard>

          <ZincCard className="p-4 space-y-3 shrink-0">
            <h2 className="text-[0.82rem] font-bold text-[#0E1A3B]">Elemento selecionado</h2>
            {!selectedElement ? (
              <p className="text-[0.75rem] text-[#526082]">
                Clique em qualquer móvel ou zona na planta para ajustar medidas, rotação e vínculo ao catálogo.
              </p>
            ) : (
              <div className="space-y-2.5">
                <div>
                  <label className="block text-[0.68rem] font-semibold text-[#526082] mb-1">Rótulo</label>
                  <ZincInput
                    value={selectedElement.label}
                    onChange={(e) =>
                      updateElement(activeLayout.id, selectedElement.id, { label: e.target.value })
                    }
                  />
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[0.68rem] font-semibold text-[#526082] mb-1">Larg. (m)</label>
                    <ZincInput
                      type="number"
                      step={0.1}
                      min={0.3}
                      value={selectedElement.widthM}
                      onChange={(e) =>
                        updateElement(activeLayout.id, selectedElement.id, {
                          widthM: Math.max(0.3, Number(e.target.value) || 0.5),
                        })
                      }
                    />
                  </div>
                  <div>
                    <label className="block text-[0.68rem] font-semibold text-[#526082] mb-1">Comp. (m)</label>
                    <ZincInput
                      type="number"
                      step={0.1}
                      min={0.3}
                      value={selectedElement.heightM}
                      onChange={(e) =>
                        updateElement(activeLayout.id, selectedElement.id, {
                          heightM: Math.max(0.3, Number(e.target.value) || 0.5),
                        })
                      }
                    />
                  </div>
                  <div>
                    <label className="block text-[0.68rem] font-semibold text-[#526082] mb-1">Lugares</label>
                    <ZincInput
                      type="number"
                      min={0}
                      value={selectedElement.seats}
                      onChange={(e) =>
                        updateElement(activeLayout.id, selectedElement.id, {
                          seats: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[0.68rem] font-semibold text-[#526082] mb-1">
                    Item do catálogo (checagem de estoque)
                  </label>
                  <ZincSelect
                    value={selectedElement.productId || ''}
                    onChange={(e) =>
                      updateElement(activeLayout.id, selectedElement.id, {
                        productId: e.target.value || undefined,
                      })
                    }
                    options={[
                      { value: '', label: 'Sem item vinculado' },
                      ...activeProducts.map((p) => ({
                        value: p.id,
                        label: `${p.codigo} · ${p.nome} (${p.estoqueTotal} un.)`,
                      })),
                    ]}
                  />
                </div>

                {selectedElement.productId && (
                  <div>
                    <label className="block text-[0.68rem] font-semibold text-[#526082] mb-1">
                      Quantidade reservada neste elemento
                    </label>
                    <ZincInput
                      type="number"
                      min={1}
                      value={selectedElement.linkedQty ?? 1}
                      onChange={(e) =>
                        updateElement(activeLayout.id, selectedElement.id, {
                          linkedQty: Math.max(1, Number(e.target.value) || 1),
                        })
                      }
                    />
                  </div>
                )}

                <div className="grid grid-cols-2 gap-1.5 pt-1">
                  <ZincButton
                    variant="secondary"
                    size="sm"
                    className="w-full"
                    onClick={() =>
                      updateElement(activeLayout.id, selectedElement.id, {
                        rotationDeg: (selectedElement.rotationDeg + 15) % 360,
                      })
                    }
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                    Girar 15°
                  </ZincButton>
                  <ZincButton
                    variant="secondary"
                    size="sm"
                    className="w-full"
                    onClick={() => {
                      const copy = duplicateElement(activeLayout.id, selectedElement.id);
                      if (copy) setSelectedId(copy.id);
                    }}
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Duplicar
                  </ZincButton>
                  <ZincButton
                    variant="secondary"
                    size="sm"
                    className="w-full"
                    onClick={() =>
                      updateElement(activeLayout.id, selectedElement.id, {
                        locked: !selectedElement.locked,
                      })
                    }
                  >
                    {selectedElement.locked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                    {selectedElement.locked ? 'Soltar' : 'Travar'}
                  </ZincButton>
                  <ZincButton
                    variant="danger"
                    size="sm"
                    className="w-full"
                    onClick={() => {
                      removeElement(activeLayout.id, selectedElement.id);
                      setSelectedId(null);
                    }}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Remover
                  </ZincButton>
                </div>
              </div>
            )}
          </ZincCard>

          {metrics.stockChecks.length > 0 && (
            <ZincCard className="p-4 space-y-2 shrink-0">
              <h2 className="text-[0.82rem] font-bold text-[#0E1A3B]">Conferência de estoque</h2>
              <div className="space-y-1.5 text-[0.74rem]">
                {metrics.stockChecks.map((s) => (
                  <div key={s.productId} className="flex items-center justify-between gap-2">
                    <span className="truncate text-[#0E1A3B]">{s.productName}</span>
                    <span
                      className={`inline-flex items-center gap-1 font-mono tabular-nums shrink-0 ${
                        s.ok ? 'text-[#15803D]' : 'text-[#DC2626]'
                      }`}
                    >
                      {s.ok ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}
                      {s.requiredQty}/{s.availableQty}
                    </span>
                  </div>
                ))}
              </div>
            </ZincCard>
          )}
        </div>
      </div>
      )}

      {/* Modal: Nova Planta */}
      <ZincModal
        open={newModalOpen}
        title="Nova Planta 2D do Salão"
        subtitle="Configure as medidas reais do espaço e vincule opcionalmente a uma locação."
        onClose={() => setNewModalOpen(false)}
      >
        <div className="space-y-3">
          <div>
            <label className="block text-[0.74rem] font-semibold text-[#526082] mb-1">Nome do layout</label>
            <ZincInput
              placeholder="Ex.: Casamento Fazenda Boa Vista · 120 conv."
              value={newNome}
              onChange={(e) => setNewNome(e.target.value)}
            />
          </div>
          <div>
            <label className="block text-[0.74rem] font-semibold text-[#526082] mb-1">Local / Espaço</label>
            <ZincInput
              placeholder="Ex.: Salão Nobre Imperial"
              value={newLocal}
              onChange={(e) => setNewLocal(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-[0.74rem] font-semibold text-[#526082] mb-1">Largura (m)</label>
              <ZincInput type="number" min={4} value={newWidthM} onChange={(e) => setNewWidthM(Number(e.target.value))} />
            </div>
            <div>
              <label className="block text-[0.74rem] font-semibold text-[#526082] mb-1">Comp. (m)</label>
              <ZincInput type="number" min={4} value={newLengthM} onChange={(e) => setNewLengthM(Number(e.target.value))} />
            </div>
            <div>
              <label className="block text-[0.74rem] font-semibold text-[#526082] mb-1">Convidados</label>
              <ZincInput type="number" min={1} value={newGuests} onChange={(e) => setNewGuests(Number(e.target.value))} />
            </div>
          </div>
          <div>
            <label className="block text-[0.74rem] font-semibold text-[#526082] mb-1">Locação (opcional)</label>
            <ZincSelect
              value={newRentalId}
              onChange={(e) => setNewRentalId(e.target.value)}
              options={[
                { value: '', label: 'Não vincular agora' },
                ...activeRentals.map((r) => ({ value: r.id, label: `${r.numero} · ${r.clienteNome}` })),
              ]}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <ZincButton variant="secondary" onClick={() => setNewModalOpen(false)}>Cancelar</ZincButton>
            <ZincButton variant="primary" onClick={handleCreateLayout}>Criar planta</ZincButton>
          </div>
        </div>
      </ZincModal>

      {/* Modal: Impressão Segura */}
      <ZincModal
        open={Boolean(previewHtml)}
        title="Prévia de Impressão — Planta 2D"
        subtitle="Revise o layout arquitetônico e a lista de peças antes de imprimir ou salvar em PDF."
        onClose={() => setPreviewHtml(null)}
        maxWidthClass="max-w-4xl"
      >
        {previewHtml && (
          <div className="space-y-3">
            <iframe
              title="Prévia da planta 2D"
              sandbox=""
              srcDoc={previewHtml}
              className="w-full h-[60vh] border border-[#DCE3F2] rounded-xl bg-white"
            />
            <div className="flex justify-end gap-2">
              <ZincButton variant="secondary" onClick={() => setPreviewHtml(null)}>Fechar</ZincButton>
              <ZincButton
                variant="outline"
                onClick={() => {
                  downloadHtmlDocument(
                    previewHtml,
                    `${activeLayout.nome.replace(/[^a-zA-Z0-9_-]+/g, '_').toLowerCase()}.html`
                  );
                  onNotify('Ficha HTML da planta salva.', 'success');
                }}
              >
                <Download className="w-3.5 h-3.5" />
                Baixar ficha HTML
              </ZincButton>
              <ZincButton
                variant="gold"
                onClick={() => {
                  const ok = printHtmlDocument(
                    previewHtml,
                    `Planta2D_${activeLayout.nome}`,
                    'a4-landscape'
                  );
                  onNotify(
                    ok
                      ? 'Abrindo impressão da planta 2D em A4 paisagem...'
                      : 'Não foi possível abrir a impressão direta. Use Baixar ficha HTML.',
                    ok ? 'info' : 'warning'
                  );
                }}
              >
                <Printer className="w-3.5 h-3.5" />
                Imprimir / PDF
              </ZincButton>
            </div>
          </div>
        )}
      </ZincModal>
    </div>
  );
};
