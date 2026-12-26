import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  ClipboardPaste,
  Copy,
  ImagePlus,
  Plus,
  Printer,
  QrCode,
  Save,
  Star,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import {
  ZincButton,
  ZincInput,
  ZincModal,
  ZincSelect,
  ZincStatusTag,
  ZincTabs,
} from '../../shared/ui';
import { formatBRL, parseBRLToCents } from '../../shared/utils/money';
import { generateId } from '../../shared/utils/codes';
import { useAccessStore } from '../acesso/accessStore';
import { useSensitivePermission } from '../acesso/permissions';
import { suggestNextProductCode, useCatalogStore } from './catalogStore';
import {
  COLOR_OPTIONS,
  ITEM_NATURE_LABELS,
  PRODUCT_TYPE_LABELS,
  STYLE_THEMES,
} from './defaults';
import { extractDataUrlFromCanvas, processImageFileToDataUrl } from './imageUtils';
import type {
  CatalogItem,
  ItemNature,
  ProductPhoto,
  ProductStatus,
  ProductType,
  ProductVariation,
  ServiceBillingMode,
} from './types';

function centsToInput(cents: number): string {
  return cents > 0 ? formatBRL(cents, { withSymbol: false }) : '';
}

function createEmptyDraft(
  existingItems: CatalogItem[],
  defaultCategoryId: string,
  defaultFolga: number,
  defaultTol: number,
  initialType: ProductType = 'locacao'
): Omit<CatalogItem, 'id' | 'criadoEm' | 'atualizadoEm' | 'excluidoEm' | 'demonstracao'> {
  const prefix = initialType === 'servico' ? 'SRV' : 'ITM';
  return {
    codigo: suggestNextProductCode(existingItems, prefix),
    nome: '',
    categoriaId: initialType === 'servico' ? 'cat-servicos' : defaultCategoryId,
    subcategoriaId: null,
    descricao: '',
    tipo: initialType,
    unidade: initialType === 'servico' ? 'serv' : 'un',
    status: 'ativo',
    temas: [],
    cores: [],
    medidas: '',
    pesoKg: null,
    tags: [],
    fotos: [],
    valorLocacaoCents: 0,
    precoVendaCents: 0,
    valorReposicaoCents: 0,
    custoCompraCents: 0,
    dataCompra: null,
    descontosPorQtd: [],
    sobConsulta: false,
    estoqueTotal: 0,
    estoqueMinimo: 0,
    localDeposito: '',
    folgaHigienizacaoHoras: initialType === 'servico' ? 0 : defaultFolga,
    naturezaItem: 'duravel',
    toleranciaQuebraPercent: initialType === 'servico' ? 0 : defaultTol,
    variacoes: [],
    controlePorPeca: false,
    unidades: [],
    modoCobrancaServico: 'fixo',
    duracaoHorasPadrao: initialType === 'servico' ? 2 : null,
    valorPorKmCents: 0,
    similaresIds: [],
    movimentacoes: [],
  };
}

export const ProductModal: React.FC<{
  open: boolean;
  editingItem: CatalogItem | null;
  initialType?: ProductType;
  actorName: string;
  onClose: () => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ open, editingItem, initialType = 'locacao', actorName, onClose, onNotify }) => {
  const companyName = useAccessStore((s) => s.company.nomeFantasia);
  const categories = useCatalogStore((s) => s.categories);
  const items = useCatalogStore((s) => s.items);
  const saveItem = useCatalogStore((s) => s.saveItem);
  const duplicateItem = useCatalogStore((s) => s.duplicateItem);
  const adjustStock = useCatalogStore((s) => s.adjustStock);
  const generateUnitsForProduct = useCatalogStore((s) => s.generateUnitsForProduct);

  const rootCategories = useMemo(() => categories.filter((c) => !c.paiId), [categories]);
  const defaultCat = rootCategories[0];

  const [tab, setTab] = useState('Geral');
  const [draft, setDraft] = useState(() =>
    createEmptyDraft(
      items,
      defaultCat?.id ?? 'cat-mobiliario',
      defaultCat?.folgaHigienizacaoHoras ?? 12,
      defaultCat?.toleranciaQuebraPercent ?? 1,
      initialType
    )
  );

  const canViewCosts = useSensitivePermission('verCustosELucro');
  const canAdjustStock = useSensitivePermission('ajustarEstoque');

  // Money text fields kept smoothly editable
  const [locacaoText, setLocacaoText] = useState('');
  const [vendaText, setVendaText] = useState('');
  const [reposicaoText, setReposicaoText] = useState('');
  const [custoText, setCustoText] = useState('');
  const [kmText, setKmText] = useState('');
  const [tagsText, setTagsText] = useState('');

  // Variations inline form
  const [varNome, setVarNome] = useState('');
  const [varCor, setVarCor] = useState('Branco');
  const [varTam, setVarTam] = useState('');
  const [varEst, setVarEst] = useState(0);

  // Quantity discount inline form
  const [discMin, setDiscMin] = useState(50);
  const [discPct, setDiscPct] = useState(5);

  // Units generation & stock adjust
  const [unitsToGen, setUnitsToGen] = useState(5);
  const [adjustDelta, setAdjustDelta] = useState(0);
  const [adjustMotivo, setAdjustMotivo] = useState('');
  const [adjustTipo, setAdjustTipo] = useState<'entrada' | 'saida' | 'ajuste' | 'perda'>('ajuste');

  // Photos: upload, watermark, drag-order, camera
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [applyWatermark, setApplyWatermark] = useState(false);
  const [dragPhotoIdx, setDragPhotoIdx] = useState<number | null>(null);
  const [cameraActive, setCameraActive] = useState(false);

  // Keep modal synced when opened
  useEffect(() => {
    if (!open) {
      stopCamera();
      return;
    }
    setTab('Geral');
    if (editingItem) {
      setDraft({ ...editingItem });
      setLocacaoText(centsToInput(editingItem.valorLocacaoCents));
      setVendaText(centsToInput(editingItem.precoVendaCents));
      setReposicaoText(centsToInput(editingItem.valorReposicaoCents));
      setCustoText(centsToInput(editingItem.custoCompraCents));
      setKmText(centsToInput(editingItem.valorPorKmCents));
      setTagsText(editingItem.tags.join(', '));
    } else {
      const empty = createEmptyDraft(
        items,
        defaultCat?.id ?? 'cat-mobiliario',
        defaultCat?.folgaHigienizacaoHoras ?? 12,
        defaultCat?.toleranciaQuebraPercent ?? 1,
        initialType
      );
      setDraft(empty);
      setLocacaoText('');
      setVendaText('');
      setReposicaoText('');
      setCustoText('');
      setKmText('');
      setTagsText('');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editingItem?.id, initialType]);

  const stopCamera = () => {
    const stream = videoRef.current?.srcObject as MediaStream | null;
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
    }
    if (videoRef.current) videoRef.current.srcObject = null;
    setCameraActive(false);
  };

  useEffect(() => () => stopCamera(), []);

  const isService = draft.tipo === 'servico';
  const tabs = isService
    ? ['Geral', 'Preços', 'Fotos', 'Histórico']
    : ['Geral', 'Fotos', 'Preços', 'Estoque', 'Variações', 'Por peça', 'Similares', 'Histórico'];

  const subCategories = useMemo(
    () => categories.filter((c) => c.paiId === draft.categoriaId),
    [categories, draft.categoriaId]
  );

  const otherProducts = useMemo(
    () =>
      items.filter(
        (i) => !i.excluidoEm && i.id !== editingItem?.id && i.tipo !== 'servico'
      ),
    [items, editingItem?.id]
  );

  const addProcessedPhotos = async (blobs: Array<{ blob: Blob; name: string }>) => {
    const nextPhotos: ProductPhoto[] = [];
    for (const entry of blobs) {
      const dataUrl = await processImageFileToDataUrl(entry.blob, {
        maxWidth: 960,
        quality: 0.82,
        watermark: applyWatermark,
        watermarkText: companyName,
      });
      nextPhotos.push({
        id: `ph-${generateId().slice(0, 8)}`,
        dataUrl,
        nomeArquivo: entry.name,
        ordem: draft.fotos.length + nextPhotos.length + 1,
        marcaDagua: applyWatermark,
      });
    }
    setDraft((prev) => ({ ...prev, fotos: [...prev.fotos, ...nextPhotos] }));
    onNotify(`${nextPhotos.length} foto(s) adicionada(s)!`, 'success');
  };

  const handlePastePhoto = async (e: React.ClipboardEvent) => {
    const itemsList = Array.from(e.clipboardData?.items ?? []);
    const imgItem = itemsList.find((it) => it.type.startsWith('image/'));
    if (!imgItem) return;
    const file = imgItem.getAsFile();
    if (!file) return;
    e.preventDefault();
    await addProcessedPhotos([{ blob: file, name: `colada-${Date.now()}.png` }]);
  };

  const handleStartCamera = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      onNotify('Câmera não disponível neste navegador.', 'warning');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true });
      setCameraActive(true);
      window.setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      }, 60);
    } catch {
      onNotify('Permissão de câmera negada ou câmera indisponível.', 'warning');
    }
  };

  const handleCaptureCamera = () => {
    if (!videoRef.current) return;
    const dataUrl = extractDataUrlFromCanvas(videoRef.current, applyWatermark, companyName);
    if (!dataUrl) return;
    setDraft((prev) => ({
      ...prev,
      fotos: [
        ...prev.fotos,
        {
          id: `ph-${generateId().slice(0, 8)}`,
          dataUrl,
          nomeArquivo: `camera-${Date.now()}.jpg`,
          ordem: prev.fotos.length + 1,
          marcaDagua: applyWatermark,
        },
      ],
    }));
    stopCamera();
    onNotify('Foto capturada pela câmera!', 'success');
  };

  const handleReorderPhotos = (fromIdx: number, toIdx: number) => {
    if (fromIdx === toIdx) return;
    setDraft((prev) => {
      const list = [...prev.fotos];
      const [moved] = list.splice(fromIdx, 1);
      list.splice(toIdx, 0, moved);
      return { ...prev, fotos: list.map((p, idx) => ({ ...p, ordem: idx + 1 })) };
    });
  };

  const toggleMultiChip = (field: 'temas' | 'cores', value: string) => {
    setDraft((prev) => {
      const has = prev[field].includes(value);
      return {
        ...prev,
        [field]: has ? prev[field].filter((v) => v !== value) : [...prev[field], value],
      };
    });
  };

  const handleSave = () => {
    if (!draft.nome.trim()) {
      setTab('Geral');
      onNotify('Informe o nome do produto ou serviço.', 'warning');
      return;
    }
    const valorLocacaoCents = parseBRLToCents(locacaoText) ?? 0;
    const precoVendaCents = parseBRLToCents(vendaText) ?? 0;
    const valorReposicaoCents = parseBRLToCents(reposicaoText) ?? 0;
    const custoCompraCents = canViewCosts
      ? (parseBRLToCents(custoText) ?? 0)
      : (editingItem?.custoCompraCents ?? 0);
    const valorPorKmCents = parseBRLToCents(kmText) ?? 0;
    const tags = tagsText
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    const saved = saveItem(
      {
        ...draft,
        id: editingItem?.id,
        valorLocacaoCents,
        precoVendaCents,
        valorReposicaoCents,
        custoCompraCents,
        valorPorKmCents,
        tags,
      },
      actorName
    );
    onNotify(
      editingItem
        ? `"${saved.nome}" atualizado com sucesso!`
        : `"${saved.nome}" cadastrado no catálogo!`,
      'success'
    );
    onClose();
  };

  const handleApplyInlineAdjust = () => {
    if (!editingItem || adjustDelta === 0) return;
    if (!canAdjustStock) {
      onNotify('Seu perfil não possui permissão para ajustar estoque manualmente.', 'warning');
      return;
    }
    try {
      adjustStock(editingItem.id, adjustDelta, adjustMotivo, adjustTipo, actorName);
      const refreshed = useCatalogStore.getState().items.find((i) => i.id === editingItem.id);
      if (refreshed) {
        setDraft((prev) => ({
          ...prev,
          estoqueTotal: refreshed.estoqueTotal,
          movimentacoes: refreshed.movimentacoes,
        }));
      }
      setAdjustDelta(0);
      setAdjustMotivo('');
      onNotify('Estoque ajustado e registrado no histórico!', 'success');
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Não foi possível ajustar o estoque.',
        'warning'
      );
    }
  };

  const handleGenerateUnits = () => {
    if (!editingItem) {
      onNotify('Salve o produto primeiro para gerar etiquetas por peça.', 'warning');
      return;
    }
    const created = generateUnitsForProduct(editingItem.id, unitsToGen);
    const refreshed = useCatalogStore.getState().items.find((i) => i.id === editingItem.id);
    if (refreshed) {
      setDraft((prev) => ({
        ...prev,
        controlePorPeca: true,
        unidades: refreshed.unidades,
      }));
    }
    onNotify(`${created.length} etiqueta(s) patrimonial(is) gerada(s)!`, 'success');
  };

  const handlePrintLabels = () => {
    window.print();
    onNotify('Prévia de impressão enviada para etiquetas.', 'info');
  };

  const currentUnits = editingItem
    ? useCatalogStore.getState().items.find((i) => i.id === editingItem.id)?.unidades ?? draft.unidades
    : draft.unidades;

  return (
    <ZincModal
      open={open}
      onClose={() => {
        stopCamera();
        onClose();
      }}
      title={editingItem ? `Editar · ${editingItem.codigo}` : isService ? 'Novo serviço' : 'Novo produto'}
      subtitle={
        isService
          ? 'Serviço vinculável a locações e orçamentos.'
          : 'Cadastro completo em abas · modelo de valor único por locação (sem diária).'
      }
      maxWidthClass="max-w-[58rem]"
    >
      <div className="flex flex-col gap-3.5 max-h-[70vh] min-h-0 zinc-print-expand" onPaste={(e) => void handlePastePhoto(e)}>
        <div className="shrink-0 zinc-no-print">
          <ZincTabs tabs={tabs} activeTab={tab} onChange={setTab} />
        </div>

        <div className="flex-1 min-h-[19rem] max-h-[24rem] overflow-y-auto pr-1 zinc-print-expand">
          {/* ---------- GERAL ---------- */}
          {tab === 'Geral' && (
            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2">
                <ZincInput
                  label="Nome do produto ou serviço *"
                  placeholder={isService ? 'Ex.: Montagem e desmontagem' : 'Ex.: Cadeira Tiffany Branca'}
                  value={draft.nome}
                  onChange={(e) => setDraft({ ...draft, nome: e.target.value })}
                />
              </div>
              <ZincInput
                label="Código interno"
                value={draft.codigo}
                onChange={(e) => setDraft({ ...draft, codigo: e.target.value.toUpperCase() })}
              />

              <ZincSelect
                label="Tipo"
                value={draft.tipo}
                onChange={(e) => {
                  const nextType = e.target.value as ProductType;
                  setDraft({
                    ...draft,
                    tipo: nextType,
                    categoriaId: nextType === 'servico' ? 'cat-servicos' : draft.categoriaId,
                    unidade: nextType === 'servico' ? 'serv' : draft.unidade || 'un',
                  });
                }}
                options={Object.entries(PRODUCT_TYPE_LABELS).map(([value, label]) => ({
                  value,
                  label,
                }))}
              />

              <ZincSelect
                label="Categoria"
                value={draft.categoriaId}
                onChange={(e) => {
                  const cat = categories.find((c) => c.id === e.target.value);
                  setDraft({
                    ...draft,
                    categoriaId: e.target.value,
                    subcategoriaId: null,
                    folgaHigienizacaoHoras: cat?.folgaHigienizacaoHoras ?? draft.folgaHigienizacaoHoras,
                    toleranciaQuebraPercent: cat?.toleranciaQuebraPercent ?? draft.toleranciaQuebraPercent,
                  });
                }}
                options={rootCategories.map((c) => ({ value: c.id, label: c.nome }))}
              />

              <ZincSelect
                label="Subcategoria"
                value={draft.subcategoriaId ?? ''}
                onChange={(e) => setDraft({ ...draft, subcategoriaId: e.target.value || null })}
                options={[
                  { value: '', label: 'Sem subcategoria' },
                  ...subCategories.map((c) => ({ value: c.id, label: c.nome })),
                ]}
              />

              <ZincSelect
                label="Status"
                value={draft.status}
                onChange={(e) => setDraft({ ...draft, status: e.target.value as ProductStatus })}
                options={[
                  { value: 'ativo', label: 'Ativo' },
                  { value: 'inativo', label: 'Inativo' },
                  { value: 'manutencao', label: 'Em manutenção' },
                  { value: 'descontinuado', label: 'Descontinuado' },
                ]}
              />
              <ZincInput
                label="Unidade"
                placeholder="un, conj, pct, serv"
                value={draft.unidade}
                onChange={(e) => setDraft({ ...draft, unidade: e.target.value })}
              />
              <ZincInput
                label="Medidas"
                placeholder="Ex.: 40 × 41 × 92 cm"
                value={draft.medidas}
                onChange={(e) => setDraft({ ...draft, medidas: e.target.value })}
              />

              <div className="col-span-2">
                <label className="flex flex-col gap-1">
                  <span className="text-[0.76rem] font-semibold text-[#2E3D66]">Descrição</span>
                  <textarea
                    rows={2}
                    value={draft.descricao}
                    onChange={(e) => setDraft({ ...draft, descricao: e.target.value })}
                    placeholder="Detalhes úteis para orçamento, vitrine e separação..."
                    className="w-full rounded-[0.65rem] border border-[#CED8EC] bg-white px-3 py-1.5 text-[0.8rem] text-[#0E1A3B] focus:border-[#163BB8] focus:outline-none"
                  />
                </label>
              </div>
              <ZincInput
                label="Tags (separadas por vírgula)"
                placeholder="tiffany, casamento, branca"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
              />

              <div className="col-span-3 flex flex-col gap-1.5">
                <span className="text-[0.74rem] font-semibold text-[#2E3D66]">Temas / estilos</span>
                <div className="flex flex-wrap gap-1.5">
                  {STYLE_THEMES.map((tema) => {
                    const active = draft.temas.includes(tema);
                    return (
                      <button
                        key={tema}
                        type="button"
                        onClick={() => toggleMultiChip('temas', tema)}
                        className={`px-2.5 py-1 rounded-lg text-[0.72rem] font-semibold border cursor-pointer transition-colors ${
                          active
                            ? 'bg-[#163BB8] text-white border-[#163BB8]'
                            : 'bg-white text-[#2E3D66] border-[#CED8EC] hover:bg-[#F1F5FC]'
                        }`}
                      >
                        {tema}
                      </button>
                    );
                  })}
                </div>
              </div>

              {!isService && (
                <div className="col-span-3 flex flex-col gap-1.5">
                  <span className="text-[0.74rem] font-semibold text-[#2E3D66]">Cores</span>
                  <div className="flex flex-wrap gap-1.5">
                    {COLOR_OPTIONS.map((cor) => {
                      const active = draft.cores.includes(cor);
                      return (
                        <button
                          key={cor}
                          type="button"
                          onClick={() => toggleMultiChip('cores', cor)}
                          className={`px-2.5 py-1 rounded-lg text-[0.72rem] font-semibold border cursor-pointer transition-colors ${
                            active
                              ? 'bg-[#0E1A3B] text-white border-[#0E1A3B]'
                              : 'bg-white text-[#2E3D66] border-[#CED8EC] hover:bg-[#F1F5FC]'
                          }`}
                        >
                          {cor}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ---------- FOTOS ---------- */}
          {tab === 'Fotos' && (
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      const files = Array.from(e.target.files ?? []);
                      void addProcessedPhotos(files.map((f) => ({ blob: f, name: f.name })));
                      e.target.value = '';
                    }}
                  />
                  <ZincButton size="sm" onClick={() => fileInputRef.current?.click()}>
                    <UploadCloud className="w-3.5 h-3.5" />
                    Enviar fotos
                  </ZincButton>
                  <ZincButton size="sm" variant="secondary" onClick={() => void handleStartCamera()}>
                    <Camera className="w-3.5 h-3.5" />
                    Câmera
                  </ZincButton>
                  <span className="inline-flex items-center gap-1 text-[0.72rem] text-[#526082]">
                    <ClipboardPaste className="w-3.5 h-3.5" />
                    Ou cole com Ctrl+V
                  </span>
                </div>
                <label className="inline-flex items-center gap-1.5 text-[0.74rem] text-[#2E3D66] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={applyWatermark}
                    onChange={(e) => setApplyWatermark(e.target.checked)}
                    className="accent-[#163BB8]"
                  />
                  Marca d&apos;água da empresa
                </label>
              </div>

              {cameraActive && (
                <div className="rounded-xl border border-[#CED8EC] bg-[#071342] p-3 flex flex-col items-center gap-2">
                  <video ref={videoRef} className="w-72 rounded-lg" muted playsInline />
                  <div className="flex items-center gap-2">
                    <ZincButton size="sm" variant="gold" onClick={handleCaptureCamera}>
                      Capturar foto
                    </ZincButton>
                    <ZincButton size="sm" variant="secondary" onClick={stopCamera}>
                      Fechar câmera
                    </ZincButton>
                  </div>
                </div>
              )}

              {draft.fotos.length === 0 ? (
                <div
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const files = Array.from(e.dataTransfer.files).filter((f) =>
                      f.type.startsWith('image/')
                    );
                    if (files.length) {
                      void addProcessedPhotos(files.map((f) => ({ blob: f, name: f.name })));
                    }
                  }}
                  className="rounded-2xl border-2 border-dashed border-[#CED8EC] bg-[#F5F8FE] py-10 text-center"
                >
                  <ImagePlus className="w-8 h-8 text-[#7C88A8] mx-auto mb-2" />
                  <p className="text-[0.82rem] font-semibold text-[#2E3D66]">
                    Arraste fotos aqui, cole com Ctrl+V ou use a câmera
                  </p>
                  <p className="text-[0.72rem] text-[#7C88A8] mt-0.5">
                    A primeira foto é usada como capa no catálogo e na vitrine.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-4 gap-3">
                  {draft.fotos.map((photo, idx) => (
                    <div
                      key={photo.id}
                      draggable
                      onDragStart={() => setDragPhotoIdx(idx)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => {
                        if (dragPhotoIdx !== null) handleReorderPhotos(dragPhotoIdx, idx);
                        setDragPhotoIdx(null);
                      }}
                      className="rounded-xl border border-[#DCE3F2] bg-white overflow-hidden group cursor-move"
                    >
                      <div className="relative aspect-[4/3] bg-[#F5F3FC]">
                        <img
                          src={photo.dataUrl}
                          alt={photo.nomeArquivo}
                          className="w-full h-full object-cover"
                        />
                        {idx === 0 && (
                          <span className="absolute top-1.5 left-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#163BB8] text-white text-[0.65rem] font-bold">
                            <Star className="w-2.5 h-2.5 fill-current" />
                            Capa
                          </span>
                        )}
                      </div>
                      <div className="flex items-center justify-between px-2 py-1.5 text-[0.68rem]">
                        <button
                          type="button"
                          onClick={() => handleReorderPhotos(idx, 0)}
                          className="text-[#163BB8] font-semibold hover:underline cursor-pointer"
                          disabled={idx === 0}
                        >
                          {idx === 0 ? 'Principal' : 'Usar capa'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDraft((prev) => ({
                              ...prev,
                              fotos: prev.fotos
                                .filter((p) => p.id !== photo.id)
                                .map((p, i) => ({ ...p, ordem: i + 1 })),
                            }))
                          }
                          className="text-[#7C88A8] hover:text-[#DC2626] cursor-pointer"
                          aria-label="Remover foto"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ---------- PREÇOS ---------- */}
          {tab === 'Preços' && (
            <div className="flex flex-col gap-3.5">
              <div className="p-3 rounded-xl bg-[#E8EEFC]/60 border border-[#CFDCF8] text-[0.76rem] text-[#3F1F9E]">
                <strong>Modelo oficial de valor único:</strong> o valor de locação é cobrado uma única vez pelo evento/período acordado (sem diária).
              </div>

              <div className="grid grid-cols-3 gap-3">
                <ZincInput
                  label={isService ? 'Valor do serviço (R$)' : 'Valor da locação (R$ / un)'}
                  placeholder="Ex.: 14,00"
                  value={locacaoText}
                  onChange={(e) => setLocacaoText(e.target.value)}
                />
                {isService ? (
                  <>
                    <ZincSelect
                      label="Modo de cobrança"
                      value={draft.modoCobrancaServico}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          modoCobrancaServico: e.target.value as ServiceBillingMode,
                        })
                      }
                      options={[
                        { value: 'fixo', label: 'Valor fixo' },
                        { value: 'por_hora', label: 'Por hora' },
                        { value: 'por_distancia', label: 'Por distância (km)' },
                      ]}
                    />
                    <ZincInput
                      label={
                        draft.modoCobrancaServico === 'por_distancia'
                          ? 'Valor por km (R$)'
                          : 'Duração estimada (h)'
                      }
                      placeholder={draft.modoCobrancaServico === 'por_distancia' ? '4,50' : '2'}
                      value={
                        draft.modoCobrancaServico === 'por_distancia'
                          ? kmText
                          : String(draft.duracaoHorasPadrao ?? '')
                      }
                      onChange={(e) => {
                        if (draft.modoCobrancaServico === 'por_distancia') {
                          setKmText(e.target.value);
                        } else {
                          setDraft({ ...draft, duracaoHorasPadrao: Number(e.target.value) || null });
                        }
                      }}
                    />
                  </>
                ) : (
                  <>
                    <ZincInput
                      label="Valor de reposição (R$)"
                      placeholder="Se quebrar ou perder"
                      value={reposicaoText}
                      onChange={(e) => setReposicaoText(e.target.value)}
                    />
                    <ZincInput
                      label="Preço de venda PDV (R$)"
                      placeholder="Opcional"
                      value={vendaText}
                      onChange={(e) => setVendaText(e.target.value)}
                    />
                  </>
                )}

                {canViewCosts ? (
                  <ZincInput
                    label="Custo de compra / base (R$)"
                    placeholder="Para cálculo de patrimônio"
                    value={custoText}
                    onChange={(e) => setCustoText(e.target.value)}
                  />
                ) : (
                  <ZincInput
                    label="Custo de compra / base (R$)"
                    value="Acesso restrito"
                    disabled
                    onChange={() => {}}
                  />
                )}
                <ZincInput
                  label="Data da compra"
                  type="date"
                  value={draft.dataCompra ?? ''}
                  onChange={(e) => setDraft({ ...draft, dataCompra: e.target.value || null })}
                />
                <label className="flex items-center gap-2 text-[0.78rem] font-semibold text-[#2E3D66] mt-5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.sobConsulta}
                    onChange={(e) => setDraft({ ...draft, sobConsulta: e.target.checked })}
                    className="accent-[#163BB8]"
                  />
                  Marcar como &quot;Sob consulta&quot; na vitrine
                </label>
              </div>

              {!isService && (
                <div className="rounded-xl border border-[#DCE3F2] bg-[#F5F8FE] p-3">
                  <p className="text-[0.76rem] font-bold text-[#0E1A3B] mb-2">
                    Desconto por quantidade (opcional)
                  </p>
                  <div className="flex items-end gap-2 mb-2">
                    <ZincInput
                      label="A partir de (un)"
                      type="number"
                      min={2}
                      value={discMin}
                      onChange={(e) => setDiscMin(Number(e.target.value))}
                    />
                    <ZincInput
                      label="Desconto (%)"
                      type="number"
                      min={1}
                      max={80}
                      value={discPct}
                      onChange={(e) => setDiscPct(Number(e.target.value))}
                    />
                    <ZincButton
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        if (discMin <= 0 || discPct <= 0) return;
                        setDraft((prev) => ({
                          ...prev,
                          descontosPorQtd: [
                            ...prev.descontosPorQtd,
                            { id: `d-${generateId().slice(0, 6)}`, minQtd: discMin, descontoPercent: discPct },
                          ].sort((a, b) => a.minQtd - b.minQtd),
                        }));
                      }}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Faixa
                    </ZincButton>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {draft.descontosPorQtd.length === 0 ? (
                      <span className="text-[0.72rem] text-[#7C88A8]">
                        Nenhuma faixa configurada.
                      </span>
                    ) : (
                      draft.descontosPorQtd.map((tier) => (
                        <span
                          key={tier.id}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-[#CED8EC] text-[0.72rem] font-semibold text-[#0E1A3B] zinc-tabular"
                        >
                          {tier.minQtd}+ un → -{tier.descontoPercent}%
                          <button
                            type="button"
                            onClick={() =>
                              setDraft((prev) => ({
                                ...prev,
                                descontosPorQtd: prev.descontosPorQtd.filter((t) => t.id !== tier.id),
                              }))
                            }
                            className="text-[#7C88A8] hover:text-[#DC2626] cursor-pointer"
                          >
                            ×
                          </button>
                        </span>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ---------- ESTOQUE ---------- */}
          {tab === 'Estoque' && (
            <div className="grid grid-cols-3 gap-3">
              <ZincInput
                label="Quantidade total própria"
                type="number"
                min={0}
                value={draft.estoqueTotal}
                onChange={(e) => setDraft({ ...draft, estoqueTotal: Math.max(0, Number(e.target.value)) })}
              />
              <ZincInput
                label="Estoque mínimo (alerta)"
                type="number"
                min={0}
                value={draft.estoqueMinimo}
                onChange={(e) => setDraft({ ...draft, estoqueMinimo: Math.max(0, Number(e.target.value)) })}
              />
              <ZincInput
                label="Local no depósito"
                placeholder="Ex.: Corredor A · Prat. 2"
                value={draft.localDeposito}
                onChange={(e) => setDraft({ ...draft, localDeposito: e.target.value })}
              />
              <ZincSelect
                label="Tipo / natureza do item"
                value={draft.naturezaItem}
                onChange={(e) => setDraft({ ...draft, naturezaItem: e.target.value as ItemNature })}
                options={Object.entries(ITEM_NATURE_LABELS).map(([value, label]) => ({
                  value,
                  label,
                }))}
              />
              <ZincInput
                label="Folga de higienização (horas)"
                type="number"
                min={0}
                value={draft.folgaHigienizacaoHoras}
                onChange={(e) =>
                  setDraft({ ...draft, folgaHigienizacaoHoras: Math.max(0, Number(e.target.value)) })
                }
              />
              <ZincInput
                label="Tolerância de quebra (%)"
                type="number"
                min={0}
                max={100}
                value={draft.toleranciaQuebraPercent}
                onChange={(e) =>
                  setDraft({ ...draft, toleranciaQuebraPercent: Math.max(0, Number(e.target.value)) })
                }
              />
              <div className="col-span-3 p-3 rounded-xl bg-[#F5F8FE] border border-[#DCE3F2] text-[0.74rem] text-[#526082]">
                A manutenção detalhada, controle de lavagens têxteis, perdas, inventário e itens de terceiros ficam integrados no módulo <strong>Estoque</strong> (Prompt 7).
              </div>
            </div>
          )}

          {/* ---------- VARIAÇÕES ---------- */}
          {tab === 'Variações' && (
            <div className="flex flex-col gap-3">
              <div className="grid grid-cols-5 gap-2 items-end bg-[#F5F8FE] p-3 rounded-xl border border-[#DCE3F2]">
                <div className="col-span-2">
                  <ZincInput
                    label="Nome da variação"
                    placeholder="Ex.: Toalha 3m marfim"
                    value={varNome}
                    onChange={(e) => setVarNome(e.target.value)}
                  />
                </div>
                <ZincInput label="Cor" value={varCor} onChange={(e) => setVarCor(e.target.value)} />
                <ZincInput
                  label="Estoque"
                  type="number"
                  min={0}
                  value={varEst}
                  onChange={(e) => setVarEst(Math.max(0, Number(e.target.value)))}
                />
                <ZincButton
                  size="sm"
                  onClick={() => {
                    if (!varNome.trim()) return;
                    const newVar: ProductVariation = {
                      id: `var-${generateId().slice(0, 6)}`,
                      nome: varNome.trim(),
                      sku: `${draft.codigo}-${String(draft.variacoes.length + 1).padStart(2, '0')}`,
                      cor: varCor,
                      tamanho: varTam || 'Padrão',
                      estoqueTotal: varEst,
                    };
                    setDraft((prev) => ({ ...prev, variacoes: [...prev.variacoes, newVar] }));
                    setVarNome('');
                    setVarTam('');
                    setVarEst(0);
                  }}
                >
                  <Plus className="w-3.5 h-3.5" />
                  Adicionar
                </ZincButton>
              </div>

              <div className="rounded-xl border border-[#DCE3F2] divide-y divide-[#F1F5FC]">
                {draft.variacoes.length === 0 ? (
                  <p className="p-4 text-[0.76rem] text-[#7C88A8] text-center">
                    Nenhuma variação cadastrada (opcional — ex.: cores ou tamanhos com estoque próprio).
                  </p>
                ) : (
                  draft.variacoes.map((v) => (
                    <div key={v.id} className="flex items-center justify-between px-3.5 py-2 text-[0.78rem]">
                      <div>
                        <p className="font-semibold text-[#0E1A3B]">{v.nome}</p>
                        <p className="text-[0.68rem] text-[#526082] zinc-tabular">
                          SKU: {v.sku} · Cor: {v.cor} · Tamanho: {v.tamanho}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="font-bold text-[#0E1A3B] zinc-tabular">{v.estoqueTotal} un</span>
                        <button
                          type="button"
                          onClick={() =>
                            setDraft((prev) => ({
                              ...prev,
                              variacoes: prev.variacoes.filter((x) => x.id !== v.id),
                            }))
                          }
                          className="text-[#7C88A8] hover:text-[#DC2626] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* ---------- CONTROLE POR PEÇA ---------- */}
          {tab === 'Por peça' && (
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-[#F5F8FE] p-3 rounded-xl border border-[#DCE3F2] zinc-no-print">
                <label className="inline-flex items-center gap-2 text-[0.78rem] font-semibold text-[#0E1A3B] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.controlePorPeca}
                    onChange={(e) => setDraft({ ...draft, controlePorPeca: e.target.checked })}
                    className="accent-[#163BB8]"
                  />
                  Ativar controle peça a peça (QR / Código de barras)
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={unitsToGen}
                    onChange={(e) => setUnitsToGen(Math.max(1, Number(e.target.value)))}
                    className="w-16 rounded-lg border border-[#CED8EC] bg-white px-2 py-1 text-[0.78rem]"
                  />
                  <ZincButton size="sm" onClick={handleGenerateUnits}>
                    <QrCode className="w-3.5 h-3.5" />
                    Gerar etiquetas
                  </ZincButton>
                  {currentUnits.length > 0 && (
                    <ZincButton size="sm" variant="secondary" onClick={handlePrintLabels}>
                      <Printer className="w-3.5 h-3.5" />
                      Imprimir
                    </ZincButton>
                  )}
                </div>
              </div>

              {currentUnits.length === 0 ? (
                <p className="p-6 text-center text-[0.76rem] text-[#7C88A8] rounded-xl border border-dashed border-[#CED8EC]">
                  Salve o produto e clique em &quot;Gerar etiquetas&quot; para numerar cada peça com EAN-13 e QR Code.
                </p>
              ) : (
                <div className="grid grid-cols-2 gap-2.5">
                  {currentUnits.map((u) => (
                    <div
                      key={u.id}
                      className="rounded-xl border border-[#DCE3F2] bg-white p-3 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-[0.8rem] font-bold text-[#0E1A3B] zinc-tabular">
                          {u.numeroPatrimonio}
                        </p>
                        <p className="text-[0.68rem] text-[#526082] font-mono truncate">
                          EAN: {u.codigoBarras}
                        </p>
                        <p className="text-[0.68rem] text-[#526082] zinc-tabular">
                          {u.locacoesCount} locações · ROI {formatBRL(u.receitaAcumuladaCents)}
                        </p>
                      </div>
                      <ZincStatusTag
                        label={
                          u.status === 'disponivel'
                            ? 'Livre'
                            : u.status === 'em_locacao'
                            ? 'Locada'
                            : 'Manutenção'
                        }
                        bg={
                          u.status === 'disponivel'
                            ? '#E7F8EE'
                            : u.status === 'em_locacao'
                            ? '#DBEAFE'
                            : '#FEF3C7'
                        }
                        color={
                          u.status === 'disponivel'
                            ? '#15803D'
                            : u.status === 'em_locacao'
                            ? '#1D4ED8'
                            : '#B45309'
                        }
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ---------- SIMILARES ---------- */}
          {tab === 'Similares' && (
            <div className="flex flex-col gap-2">
              <p className="text-[0.76rem] text-[#526082]">
                Marque produtos parecidos para sugerir <strong>substituição automática</strong> quando este item estiver indisponível no período.
              </p>
              <div className="rounded-xl border border-[#DCE3F2] divide-y divide-[#F1F5FC]">
                {otherProducts.map((p) => {
                  const checked = draft.similaresIds.includes(p.id);
                  return (
                    <label
                      key={p.id}
                      className="flex items-center gap-3 px-3.5 py-2 hover:bg-[#F5F8FE] cursor-pointer text-[0.78rem]"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setDraft((prev) => ({
                            ...prev,
                            similaresIds: checked
                              ? prev.similaresIds.filter((id) => id !== p.id)
                              : [...prev.similaresIds, p.id],
                          }))
                        }
                        className="accent-[#163BB8]"
                      />
                      <span className="font-mono text-[0.7rem] text-[#526082] w-16 shrink-0">
                        {p.codigo}
                      </span>
                      <span className="font-semibold text-[#0E1A3B] flex-1 truncate">{p.nome}</span>
                      <span className="text-[0.74rem] text-[#526082] zinc-tabular">
                        {formatBRL(p.valorLocacaoCents)}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {/* ---------- HISTÓRICO ---------- */}
          {tab === 'Histórico' && (
            <div className="flex flex-col gap-3">
              {editingItem && !isService && (
                canAdjustStock ? (
                  <div className="grid grid-cols-5 gap-2 items-end bg-[#F5F8FE] p-3 rounded-xl border border-[#DCE3F2]">
                    <ZincSelect
                      label="Tipo"
                      value={adjustTipo}
                      onChange={(e) => setAdjustTipo(e.target.value as typeof adjustTipo)}
                      options={[
                        { value: 'entrada', label: 'Entrada' },
                        { value: 'ajuste', label: 'Ajuste' },
                        { value: 'saida', label: 'Saída' },
                        { value: 'perda', label: 'Perda' },
                      ]}
                    />
                    <ZincInput
                      label="Qtd (+/-)"
                      type="number"
                      value={adjustDelta}
                      onChange={(e) => setAdjustDelta(Number(e.target.value))}
                    />
                    <div className="col-span-2">
                      <ZincInput
                        label="Motivo"
                        placeholder="Ex.: Quebra em evento / reposição"
                        value={adjustMotivo}
                        onChange={(e) => setAdjustMotivo(e.target.value)}
                      />
                    </div>
                    <ZincButton size="sm" onClick={handleApplyInlineAdjust}>
                      Registrar
                    </ZincButton>
                  </div>
                ) : (
                  <div className="rounded-xl border border-[#FDE68A] bg-[#FEF3C7] px-3 py-2 text-[0.74rem] text-[#92400E]">
                    Seu perfil não possui permissão para realizar ajustes manuais de estoque.
                  </div>
                )
              )}

              <div className="rounded-xl border border-[#DCE3F2] divide-y divide-[#F1F5FC]">
                {draft.movimentacoes.length === 0 ? (
                  <p className="p-6 text-center text-[0.76rem] text-[#7C88A8]">
                    Nenhuma movimentação registrada ainda para este item.
                  </p>
                ) : (
                  draft.movimentacoes.map((mv) => (
                    <div key={mv.id} className="flex items-center justify-between px-3.5 py-2 text-[0.76rem]">
                      <div>
                        <p className="font-semibold text-[#0E1A3B]">{mv.motivo}</p>
                        <p className="text-[0.68rem] text-[#526082]">
                          {mv.data} · {mv.usuario}
                        </p>
                      </div>
                      <span
                        className={`font-bold zinc-tabular ${
                          mv.quantidade > 0
                            ? 'text-[#15803D]'
                            : mv.quantidade < 0
                            ? 'text-[#B91C1C]'
                            : 'text-[#526082]'
                        }`}
                      >
                        {mv.quantidade > 0 ? `+${mv.quantidade}` : mv.quantidade}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between pt-3 border-t border-[#DCE3F2] shrink-0 zinc-no-print">
          <div>
            {editingItem && (
              <ZincButton
                variant="secondary"
                size="sm"
                onClick={() => {
                  const copy = duplicateItem(editingItem.id, actorName);
                  if (copy) {
                    onNotify(`Produto duplicado como ${copy.codigo}!`, 'success');
                    onClose();
                  }
                }}
              >
                <Copy className="w-3.5 h-3.5" />
                Duplicar produto
              </ZincButton>
            )}
          </div>
          <div className="flex items-center gap-2">
            <ZincButton variant="secondary" size="sm" onClick={onClose}>
              Cancelar
            </ZincButton>
            <ZincButton size="sm" onClick={handleSave}>
              <Save className="w-3.5 h-3.5" />
              Salvar {isService ? 'serviço' : 'produto'}
            </ZincButton>
          </div>
        </div>
      </div>
    </ZincModal>
  );
};
