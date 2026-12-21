import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Package,
  ScanBarcode,
  Send,
  Truck,
  Users,
} from 'lucide-react';
import {
  ZincButton,
  ZincInput,
  ZincModal,
  ZincSelect,
  ZincStatusTag,
} from '../../shared/ui';
import { useCatalogStore } from '../catalogo/catalogStore';
import type { RentalContract } from '../locacao/types';
import { defaultWhatsAppProvider } from '../whatsapp/whatsappProvider';
import {
  DEFAULT_TEAM_MEMBERS,
  DEFAULT_VEHICLES,
  OPERATION_COLUMNS,
} from './defaults';
import { getNextStage, getPrevStage } from './operationHelpers';
import { useOperationStore } from './operationStore';
import type { OperationStageId, RentalOperationCardState } from './types';

type CardTab = 'separacao' | 'conferencia' | 'carregamento' | 'entrega' | 'equipe';

interface OperationCardModalProps {
  open: boolean;
  rental: RentalContract | null;
  card: RentalOperationCardState | null;
  actorName: string;
  onClose: () => void;
  onOpenStock: () => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}

export const OperationCardModal: React.FC<OperationCardModalProps> = ({
  open,
  rental,
  card,
  actorName,
  onClose,
  onOpenStock,
  onNotify,
}) => {
  const products = useCatalogStore((s) => s.items);
  const moveCardStage = useOperationStore((s) => s.moveCardStage);
  const assignCardTeam = useOperationStore((s) => s.assignCardTeam);
  const setPickedQty = useOperationStore((s) => s.setPickedQty);
  const setCheckedQty = useOperationStore((s) => s.setCheckedQty);
  const scanCodeForCard = useOperationStore((s) => s.scanCodeForCard);
  const markMissingItem = useOperationStore((s) => s.markMissingItem);
  const toggleVehicleCheck = useOperationStore((s) => s.toggleVehicleCheck);
  const addCardPhoto = useOperationStore((s) => s.addCardPhoto);
  const saveDeliveryProof = useOperationStore((s) => s.saveDeliveryProof);
  const saveCollectionCheck = useOperationStore((s) => s.saveCollectionCheck);

  const [tab, setTab] = useState<CardTab>('separacao');
  const [scanInput, setScanInput] = useState('');
  const [missingNoteByLine, setMissingNoteByLine] = useState<Record<string, string>>({});
  const [deliveryTime, setDeliveryTime] = useState('13:30');
  const [deliveryNotes, setDeliveryNotes] = useState('');
  const [collectionNotes, setCollectionNotes] = useState('');
  const [hasDrawnSig, setHasDrawnSig] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);

  const groupedByLocation = useMemo(() => {
    if (!rental) return [];
    const groups = new Map<
      string,
      Array<{
        line: RentalContract['itens'][number];
        photo?: string;
        similars: string[];
      }>
    >();

    for (const line of rental.itens) {
      const product = products.find((p) => p.id === line.productId || p.codigo === line.codigo);
      const local = product?.localDeposito?.trim() || 'Área principal';
      const photo = product?.fotos?.[0]?.dataUrl;
      const similars = (product?.similaresIds ?? [])
        .map((id) => products.find((p) => p.id === id)?.nome)
        .filter((x): x is string => Boolean(x));

      const arr = groups.get(local) ?? [];
      arr.push({ line, photo, similars });
      groups.set(local, arr);
    }
    return Array.from(groups.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [rental, products]);

  if (!open || !rental || !card) return null;

  const currentCol = OPERATION_COLUMNS.find((c) => c.id === card.stage) ?? OPERATION_COLUMNS[0];
  const prevStage = getPrevStage(card.stage);
  const nextStage = getNextStage(card.stage);

  const handleScan = (e: React.FormEvent) => {
    e.preventDefault();
    const res = scanCodeForCard(rental, scanInput, actorName);
    if (res.matched) {
      onNotify(`Confirmado: ${res.lineName} (${res.newQty} un.)`, 'success');
      setScanInput('');
    } else {
      onNotify('Código ou nome não encontrado nesta locação.', 'warning');
    }
  };

  const handleFileUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: 'cargo' | 'setup'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        addCardPhoto(rental, kind, reader.result, actorName);
        onNotify(
          kind === 'cargo' ? 'Foto da carga adicionada ao histórico.' : 'Foto da montagem adicionada ao histórico.',
          'success'
        );
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    drawingRef.current = true;
    const pt = getCanvasPoint(e);
    ctx.strokeStyle = '#0E1A3B';
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const pt = getCanvasPoint(e);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    setHasDrawnSig(true);
  };

  const handlePointerUp = () => {
    drawingRef.current = false;
  };

  const clearSignature = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawnSig(false);
  };

  const handleSaveDelivery = () => {
    const sigUrl = hasDrawnSig ? canvasRef.current?.toDataURL('image/png') ?? '' : '';
    saveDeliveryProof(rental, sigUrl, deliveryTime, deliveryNotes, actorName);
    onNotify(`Entrega registrada para ${rental.numero}.`, 'success');
  };

  const TABS: Array<{ id: CardTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'separacao', label: 'Separação', icon: Package },
    { id: 'conferencia', label: 'Conferência dupla', icon: ClipboardCheck },
    { id: 'carregamento', label: 'Carga e veículo', icon: Truck },
    { id: 'entrega', label: 'Entrega e coleta', icon: CheckCircle2 },
    { id: 'equipe', label: 'Equipe e histórico', icon: Users },
  ];

  const diffCount = rental.itens.filter(
    (l) => (card.pickedByLine[l.id] ?? 0) !== (card.checkedByLine[l.id] ?? 0)
  ).length;

  return (
    <ZincModal
      open={open}
      title={`${rental.numero} · ${rental.clienteNome}`}
      subtitle={`${rental.eventoTipo} · ${rental.dataEvento.split('-').reverse().join('/')} ${rental.horaEvento} · ${rental.localEvento}`}
      onClose={onClose}
      maxWidthClass="max-w-4xl"
    >
      <div className="space-y-3">
        {/* Stage mover strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#DCE3F2] bg-[#F5F8FE] px-3 py-2">
          <div className="flex items-center gap-2">
            <span className="text-[0.72rem] font-semibold text-[#526082]">Coluna atual:</span>
            <ZincStatusTag
              label={currentCol.label}
              bg={currentCol.accentBg}
              color={currentCol.accentText}
            />
            {diffCount > 0 && card.conferenciaDuplaAtiva && (
              <ZincStatusTag
                label={`${diffCount} diferença(s)`}
                bg="#FEE2E2"
                color="#B91C1C"
              />
            )}
          </div>
          <div className="flex items-center gap-1.5">
            {prevStage && (
              <ZincButton
                variant="secondary"
                size="sm"
                onClick={() => {
                  moveCardStage(rental, prevStage, actorName);
                  onNotify(`Movido para ${OPERATION_COLUMNS.find((c) => c.id === prevStage)?.label}.`, 'info');
                }}
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Voltar etapa
              </ZincButton>
            )}
            {nextStage && (
              <ZincButton
                variant="primary"
                size="sm"
                onClick={() => {
                  moveCardStage(rental, nextStage, actorName);
                  onNotify(`Avançado para ${OPERATION_COLUMNS.find((c) => c.id === nextStage)?.label}!`, 'success');
                }}
              >
                Avançar etapa
                <ArrowRight className="w-3.5 h-3.5" />
              </ZincButton>
            )}
          </div>
        </div>

        {/* Sub-tabs */}
        <div className="flex flex-wrap items-center gap-1 border-b border-[#DCE3F2] pb-2">
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`px-3 py-1.5 rounded-lg text-[0.75rem] font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#163BB8] text-white'
                    : 'text-[#445275] hover:bg-[#F1F5FC]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {t.label}
              </button>
            );
          })}
        </div>

        {/* TAB 1: Picking */}
        {tab === 'separacao' && (
          <div className="space-y-3">
            <form onSubmit={handleScan} className="flex items-end gap-2">
              <div className="flex-1">
                <ZincInput
                  label="Leitura por código de barras / QR (ou digite o nome)"
                  value={scanInput}
                  onChange={(e) => setScanInput(e.target.value)}
                  placeholder="Ex.: CAD-001 ou Cadeira Tiffany..."
                />
              </div>
              <ZincButton type="submit" variant="primary" size="md">
                <ScanBarcode className="w-4 h-4" />
                Confirmar peça
              </ZincButton>
            </form>

            <div className="max-h-[42vh] overflow-y-auto space-y-3 pr-1">
              {groupedByLocation.map(([local, rows]) => (
                <div key={local} className="rounded-xl border border-[#DCE3F2] overflow-hidden">
                  <div className="px-3 py-1.5 bg-[#F6F5FC] text-[0.72rem] font-bold text-[#0E1A3B] flex items-center justify-between">
                    <span>Local no depósito: {local}</span>
                    <span className="text-[#526082]">{rows.length} item(ns)</span>
                  </div>
                  <div className="divide-y divide-[#F1F5FC]">
                    {rows.map(({ line, photo, similars }) => {
                      const picked = card.pickedByLine[line.id] ?? 0;
                      const done = picked >= line.quantidade;
                      const missingReason = card.missingLines[line.id];
                      const waUrl = defaultWhatsAppProvider.buildSendUrl(
                        rental.clienteTelefone,
                        `Olá! Sobre a locação ${rental.numero}, notamos uma pendência no item ${line.nome}. ${
                          similars.length ? `Temos como opção similar: ${similars.join(', ')}.` : ''
                        }`
                      );
                      return (
                        <div key={line.id} className="p-2.5 flex flex-wrap items-center gap-3">
                          <button
                            type="button"
                            onClick={() =>
                              setPickedQty(rental, line.id, done ? 0 : line.quantidade, actorName)
                            }
                            className={`w-6 h-6 rounded-md border flex items-center justify-center shrink-0 cursor-pointer ${
                              done
                                ? 'bg-[#15803D] border-[#15803D] text-white'
                                : 'border-[#D5D1EC] bg-white'
                            }`}
                            aria-label="Marcar item separado"
                          >
                            {done && <Check className="w-3.5 h-3.5" />}
                          </button>

                          {photo ? (
                            <img
                              src={photo}
                              alt={line.nome}
                              className="w-9 h-9 rounded-lg object-cover border border-[#DCE3F2] shrink-0"
                            />
                          ) : (
                            <div className="w-9 h-9 rounded-lg bg-[#F1F5FC] flex items-center justify-center text-[#7C88A8] shrink-0">
                              <Package className="w-4 h-4" />
                            </div>
                          )}

                          <div className="min-w-0 flex-1">
                            <p className="text-[0.8rem] font-semibold text-[#0E1A3B] truncate">
                              {line.nome}
                            </p>
                            <p className="text-[0.68rem] text-[#526082]">
                              Cód.: {line.codigo} · Pedido: {line.quantidade} un.
                            </p>
                            {missingReason && (
                              <p className="text-[0.68rem] font-semibold text-[#B91C1C] mt-0.5 flex items-center gap-1">
                                <AlertTriangle className="w-3 h-3" />
                                Falta: {missingReason}
                              </p>
                            )}
                          </div>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setPickedQty(rental, line.id, picked - 1, actorName)}
                              className="w-6 h-6 rounded border border-[#CED8EC] text-[0.8rem] font-bold hover:bg-[#F1F5FC] cursor-pointer"
                            >
                              -
                            </button>
                            <span className="w-12 text-center text-[0.76rem] font-bold zinc-tabular">
                              {picked}/{line.quantidade}
                            </span>
                            <button
                              type="button"
                              onClick={() => setPickedQty(rental, line.id, picked + 1, actorName)}
                              className="w-6 h-6 rounded border border-[#CED8EC] text-[0.8rem] font-bold hover:bg-[#F1F5FC] cursor-pointer"
                            >
                              +
                            </button>
                          </div>

                          <div className="flex items-center gap-1.5 w-full sm:w-auto">
                            <input
                              type="text"
                              value={missingNoteByLine[line.id] ?? ''}
                              onChange={(e) =>
                                setMissingNoteByLine((prev) => ({ ...prev, [line.id]: e.target.value }))
                              }
                              placeholder={similars[0] ? `Trocar por ${similars[0]}` : 'Obs. falta...'}
                              className="h-7 px-2 rounded-lg border border-[#CED8EC] text-[0.7rem] w-36 focus:outline-none focus:border-[#163BB8]"
                            />
                            <ZincButton
                              variant="secondary"
                              size="sm"
                              onClick={() => {
                                const note =
                                  missingNoteByLine[line.id]?.trim() ||
                                  (similars[0] ? `Sugerir similar: ${similars[0]}` : 'Em falta no depósito');
                                markMissingItem(rental, line.id, note, actorName);
                                onNotify(`Falta registrada em ${line.nome}.`, 'warning');
                              }}
                            >
                              Faltou item
                            </ZincButton>
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="h-7 px-2 rounded-lg bg-[#E7F8EE] text-[#15803D] text-[0.7rem] font-semibold inline-flex items-center gap-1 hover:bg-[#D1F2DF]"
                              title="Avisar atendimento/cliente no WhatsApp"
                            >
                              <Send className="w-3 h-3" />
                            </a>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* TAB 2: Dual check */}
        {tab === 'conferencia' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#DCE3F2] bg-[#F5F8FE] p-3">
              <label className="inline-flex items-center gap-2 text-[0.78rem] font-semibold text-[#0E1A3B] cursor-pointer">
                <input
                  type="checkbox"
                  checked={card.conferenciaDuplaAtiva}
                  onChange={(e) =>
                    assignCardTeam(rental, { conferenciaDuplaAtiva: e.target.checked }, actorName)
                  }
                />
                Ativar conferência em dupla (separador + conferente)
              </label>
              <div className="flex items-center gap-2">
                <ZincSelect
                  value={card.separador}
                  onChange={(e) => assignCardTeam(rental, { separador: e.target.value }, actorName)}
                  options={DEFAULT_TEAM_MEMBERS.map((m) => ({ value: m, label: `Separador: ${m}` }))}
                />
                <ZincSelect
                  value={card.conferente}
                  onChange={(e) => assignCardTeam(rental, { conferente: e.target.value }, actorName)}
                  options={DEFAULT_TEAM_MEMBERS.map((m) => ({ value: m, label: `Conferente: ${m}` }))}
                />
              </div>
            </div>

            <div className="rounded-xl border border-[#DCE3F2] overflow-hidden max-h-[38vh] overflow-y-auto">
              <table className="w-full text-[0.76rem]">
                <thead className="bg-[#F6F5FC] text-[#445275]">
                  <tr>
                    <th className="px-3 py-2 text-left">Item</th>
                    <th className="px-3 py-2 text-center">Pedido</th>
                    <th className="px-3 py-2 text-center">Separador</th>
                    <th className="px-3 py-2 text-center">Conferente</th>
                    <th className="px-3 py-2 text-right">Situação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F5FC]">
                  {rental.itens.map((line) => {
                    const picked = card.pickedByLine[line.id] ?? 0;
                    const checked = card.checkedByLine[line.id] ?? 0;
                    const mismatch = card.conferenciaDuplaAtiva && picked !== checked;
                    return (
                      <tr key={line.id} className={mismatch ? 'bg-[#FEF2F2]' : ''}>
                        <td className="px-3 py-2 font-medium text-[#0E1A3B]">{line.nome}</td>
                        <td className="px-3 py-2 text-center zinc-tabular">{line.quantidade}</td>
                        <td className="px-3 py-2 text-center zinc-tabular">{picked}</td>
                        <td className="px-3 py-2 text-center">
                          <input
                            type="number"
                            min={0}
                            max={line.quantidade}
                            value={checked}
                            onChange={(e) => setCheckedQty(rental, line.id, Number(e.target.value))}
                            className="w-16 h-7 rounded border border-[#CED8EC] text-center zinc-tabular"
                          />
                        </td>
                        <td className="px-3 py-2 text-right">
                          {mismatch ? (
                            <ZincStatusTag
                              label={`Dif.: ${checked - picked}`}
                              bg="#FEE2E2"
                              color="#B91C1C"
                            />
                          ) : (
                            <ZincStatusTag label="OK" bg="#E7F8EE" color="#15803D" />
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* TAB 3: Loading & vehicle checklist */}
        {tab === 'carregamento' && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <ZincSelect
                label="Motorista responsável"
                value={card.motorista}
                onChange={(e) => assignCardTeam(rental, { motorista: e.target.value }, actorName)}
                options={DEFAULT_TEAM_MEMBERS.map((m) => ({ value: m, label: m }))}
              />
              <ZincSelect
                label="Veículo"
                value={card.veiculo}
                onChange={(e) => assignCardTeam(rental, { veiculo: e.target.value }, actorName)}
                options={DEFAULT_VEHICLES.map((v) => ({ value: v, label: v }))}
              />
            </div>

            <div className="rounded-xl border border-[#DCE3F2] p-3 space-y-2">
              <p className="text-[0.76rem] font-bold text-[#0E1A3B]">Checklist do veículo</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {card.vehicleChecklist.map((c) => (
                  <label
                    key={c.id}
                    className="flex items-center gap-2 text-[0.75rem] p-1.5 rounded-lg hover:bg-[#F5F8FE] cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={c.checked}
                      onChange={() => toggleVehicleCheck(rental, c.id)}
                    />
                    <span className={c.checked ? 'line-through text-[#7C88A8]' : 'text-[#0E1A3B]'}>
                      {c.label}
                    </span>
                  </label>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-xl border border-[#DCE3F2] p-3">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[0.75rem] font-bold text-[#0E1A3B]">
                    Fotos da carga ({card.cargoPhotos.length})
                  </span>
                  <label className="px-2.5 py-1 rounded-lg bg-[#E8EEFC] text-[#163BB8] text-[0.7rem] font-semibold inline-flex items-center gap-1 cursor-pointer">
                    <Camera className="w-3.5 h-3.5" />
                    Anexar
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleFileUpload(e, 'cargo')}
                    />
                  </label>
                </div>
                {card.cargoPhotos.length === 0 ? (
                  <p className="text-[0.7rem] text-[#7C88A8]">Nenhuma foto anexada.</p>
                ) : (
                  <div className="flex gap-2 overflow-x-auto">
                    {card.cargoPhotos.map((url, idx) => (
                      <img key={idx} src={url} alt="Carga" className="w-16 h-16 rounded-lg object-cover border" />
                    ))}
                  </div>
                )}
              </div>

              <div className="rounded-xl border border-[#DCE3F2] p-3">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[0.75rem] font-bold text-[#0E1A3B]">
                    Fotos da montagem ({card.setupPhotos.length})
                  </span>
                  <label className="px-2.5 py-1 rounded-lg bg-[#E7F8EE] text-[#15803D] text-[0.7rem] font-semibold inline-flex items-center gap-1 cursor-pointer">
                    <Camera className="w-3.5 h-3.5" />
                    Anexar
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => handleFileUpload(e, 'setup')}
                    />
                  </label>
                </div>
                {card.setupPhotos.length === 0 ? (
                  <p className="text-[0.7rem] text-[#7C88A8]">Nenhuma foto anexada.</p>
                ) : (
                  <div className="flex gap-2 overflow-x-auto">
                    {card.setupPhotos.map((url, idx) => (
                      <img key={idx} src={url} alt="Montagem" className="w-16 h-16 rounded-lg object-cover border" />
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: Delivery & collection */}
        {tab === 'entrega' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-xl border border-[#DCE3F2] p-3 space-y-2.5">
              <p className="text-[0.78rem] font-bold text-[#0E1A3B]">Entrega e assinatura na tela</p>
              <ZincInput
                label="Horário real da entrega"
                type="time"
                value={deliveryTime}
                onChange={(e) => setDeliveryTime(e.target.value)}
              />
              <ZincInput
                label="Observações da montagem"
                value={deliveryNotes}
                onChange={(e) => setDeliveryNotes(e.target.value)}
                placeholder="Ex.: Montado no salão principal..."
              />
              <div>
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[0.72rem] font-semibold text-[#526082]">Assinatura do cliente</span>
                  <button
                    type="button"
                    onClick={clearSignature}
                    className="text-[0.68rem] font-semibold text-[#163BB8] cursor-pointer"
                  >
                    Limpar
                  </button>
                </div>
                <canvas
                  ref={canvasRef}
                  width={340}
                  height={110}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerLeave={handlePointerUp}
                  className="w-full h-[110px] rounded-xl border border-dashed border-[#C7C2E4] bg-[#F5F8FE] touch-none cursor-crosshair"
                />
                {card.deliverySignature && !hasDrawnSig && (
                  <p className="text-[0.68rem] text-[#15803D] mt-1 font-semibold">
                    Assinatura já registrada às {card.deliveryActualTime || deliveryTime}.
                  </p>
                )}
              </div>
              <ZincButton variant="primary" size="sm" onClick={handleSaveDelivery}>
                Salvar entrega (Entregue/montado)
              </ZincButton>
            </div>

            <div className="rounded-xl border border-[#DCE3F2] p-3 space-y-2.5">
              <p className="text-[0.78rem] font-bold text-[#0E1A3B]">Coleta rápida no local</p>
              <p className="text-[0.72rem] text-[#526082]">
                Registre o estado rápido das peças na retirada pós-evento.
              </p>
              <ZincInput
                label="Pendências / observações da coleta"
                value={collectionNotes}
                onChange={(e) => setCollectionNotes(e.target.value)}
                placeholder="Ex.: 1 taça faltando, devolução combinada..."
              />
              <div className="flex flex-wrap gap-2 pt-1">
                <ZincButton
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    saveCollectionCheck(rental, true, collectionNotes || 'Sem pendências', actorName);
                    onNotify('Coleta registrada como Coletado (sem pendências).', 'success');
                  }}
                >
                  Coleta OK
                </ZincButton>
                <ZincButton
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    saveCollectionCheck(
                      rental,
                      false,
                      collectionNotes || 'Com pendência para conferência',
                      actorName
                    );
                    onNotify('Enviado para A conferir com observação de pendência.', 'warning');
                  }}
                >
                  Registrar pendência
                </ZincButton>
              </div>
              <div className="pt-3 border-t border-[#F1F5FC]">
                <ZincButton variant="ghost" size="sm" onClick={onOpenStock}>
                  Abrir Estoque / Reposição
                </ZincButton>
              </div>
            </div>
          </div>
        )}

        {/* TAB 5: Team & history */}
        {tab === 'equipe' && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <ZincSelect
                label="Responsável pela locação"
                value={card.responsavel}
                onChange={(e) => assignCardTeam(rental, { responsavel: e.target.value }, actorName)}
                options={DEFAULT_TEAM_MEMBERS.map((m) => ({ value: m, label: m }))}
              />
              <ZincSelect
                label="Mover direto para coluna"
                value={card.stage}
                onChange={(e) => {
                  moveCardStage(rental, e.target.value as OperationStageId, actorName);
                  onNotify('Coluna atualizada.', 'info');
                }}
                options={OPERATION_COLUMNS.map((c) => ({ value: c.id, label: c.label }))}
              />
            </div>

            <div className="rounded-xl border border-[#DCE3F2] p-3 max-h-[34vh] overflow-y-auto space-y-1.5">
              <p className="text-[0.75rem] font-bold text-[#0E1A3B] mb-1">Histórico operacional</p>
              {card.history.map((h) => (
                <div
                  key={h.id}
                  className="text-[0.72rem] flex items-center justify-between gap-2 border-b border-[#F1F5FC] pb-1 last:border-b-0"
                >
                  <span className="text-[#0E1A3B]">
                    <strong className="text-[#163BB8]">{h.actor}:</strong> {h.message}
                  </span>
                  <span className="text-[#7C88A8] shrink-0 zinc-tabular">{h.at}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </ZincModal>
  );
};
