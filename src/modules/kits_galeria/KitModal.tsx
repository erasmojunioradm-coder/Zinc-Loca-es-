import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Package,
  Plus,
  Save,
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
import { useCatalogStore } from '../catalogo/catalogStore';
import { STYLE_THEMES } from '../catalogo/defaults';
import { processImageFileToDataUrl } from '../catalogo/imageUtils';
import {
  computeKitAvailability,
  computeKitEconomics,
  expandKitToOrderLines,
} from './kitCalculations';
import { suggestNextKitCode, useKitsGalleryStore } from './kitsGalleryStore';
import type { KitItemEntry, ThemeKit } from './types';

function createEmptyKit(existingKits: ThemeKit[]): Omit<ThemeKit, 'id' | 'criadoEm' | 'atualizadoEm' | 'demonstracao'> {
  return {
    codigo: suggestNextKitCode(existingKits),
    nome: '',
    tema: STYLE_THEMES[0],
    descricao: '',
    precoKitCents: 0,
    capacidadePessoas: 20,
    capacidadeMesas: 2,
    itens: [],
    servicosIds: [],
    fotos: [],
    ativo: true,
    mostrarNaVitrine: true,
  };
}

export const KitModal: React.FC<{
  open: boolean;
  editingKit: ThemeKit | null;
  onClose: () => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ open, editingKit, onClose, onNotify }) => {
  const catalogItems = useCatalogStore((s) => s.items);
  const kits = useKitsGalleryStore((s) => s.kits);
  const saveKit = useKitsGalleryStore((s) => s.saveKit);

  const productsOnly = useMemo(
    () => catalogItems.filter((i) => !i.excluidoEm && i.tipo !== 'servico'),
    [catalogItems]
  );
  const servicesOnly = useMemo(
    () => catalogItems.filter((i) => !i.excluidoEm && i.tipo === 'servico'),
    [catalogItems]
  );

  const [tab, setTab] = useState('Geral');
  const [draft, setDraft] = useState(() => createEmptyKit(kits));
  const [priceText, setPriceText] = useState('');
  const [addProdId, setAddProdId] = useState('');
  const [addQty, setAddQty] = useState(1);
  const [addMandatory, setAddMandatory] = useState(true);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setTab('Geral');
    if (editingKit) {
      setDraft({ ...editingKit });
      setPriceText(
        editingKit.precoKitCents > 0
          ? formatBRL(editingKit.precoKitCents, { withSymbol: false })
          : ''
      );
    } else {
      setDraft(createEmptyKit(kits));
      setPriceText('');
    }
    setAddProdId(productsOnly[0]?.id ?? '');
    setAddQty(1);
    setAddMandatory(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editingKit?.id]);

  const liveKit: ThemeKit = useMemo(
    () => ({
      ...draft,
      id: editingKit?.id ?? 'preview',
      precoKitCents: parseBRLToCents(priceText) ?? draft.precoKitCents,
      criadoEm: '',
      atualizadoEm: '',
      demonstracao: false,
    }),
    [draft, editingKit?.id, priceText]
  );

  const economics = useMemo(
    () => computeKitEconomics(liveKit, catalogItems),
    [liveKit, catalogItems]
  );
  const availability = useMemo(
    () => computeKitAvailability(liveKit, catalogItems),
    [liveKit, catalogItems]
  );
  const expanded = useMemo(
    () => expandKitToOrderLines(liveKit, 1, catalogItems),
    [liveKit, catalogItems]
  );

  const handleAddItem = () => {
    if (!addProdId || addQty <= 0) return;
    setDraft((prev) => {
      const exists = prev.itens.find((i) => i.productId === addProdId);
      const nextItems: KitItemEntry[] = exists
        ? prev.itens.map((i) =>
            i.productId === addProdId
              ? { ...i, quantidade: i.quantidade + addQty, obrigatorio: addMandatory }
              : i
          )
        : [...prev.itens, { productId: addProdId, quantidade: addQty, obrigatorio: addMandatory }];
      return { ...prev, itens: nextItems };
    });
  };

  const handlePhotoUpload = async (files: FileList | null) => {
    if (!files || !files.length) return;
    const processed = await Promise.all(
      Array.from(files)
        .filter((f) => f.type.startsWith('image/'))
        .slice(0, 6)
        .map((f) => processImageFileToDataUrl(f, { maxWidth: 960, quality: 0.82 }))
    );
    setDraft((prev) => ({ ...prev, fotos: [...prev.fotos, ...processed] }));
    onNotify(`${processed.length} foto(s) adicionada(s) ao kit!`, 'success');
  };

  const handleSave = () => {
    if (!draft.nome.trim()) {
      setTab('Geral');
      onNotify('Informe o nome do kit.', 'warning');
      return;
    }
    const priceCents = parseBRLToCents(priceText) ?? 0;
    const saved = saveKit({
      ...draft,
      id: editingKit?.id,
      precoKitCents: priceCents,
    });
    onNotify(
      editingKit ? `Kit "${saved.nome}" atualizado!` : `Kit "${saved.nome}" criado!`,
      'success'
    );
    onClose();
  };

  return (
    <ZincModal
      open={open}
      onClose={onClose}
      title={editingKit ? `Editar kit · ${editingKit.codigo}` : 'Novo Kit (Tema)'}
      subtitle="Combo com soma automática dos itens avulsos, economia ao cliente e disponibilidade pelo item limitante."
      maxWidthClass="max-w-[56rem]"
    >
      <div className="flex flex-col gap-3 max-h-[70vh] min-h-0">
        {/* Faixa de cálculo ao vivo */}
        <div className="grid grid-cols-4 gap-2.5 p-3 rounded-xl bg-[#F5F8FE] border border-[#DCE3F2] shrink-0">
          <div>
            <p className="text-[0.66rem] font-semibold text-[#526082]">Se alugado separado</p>
            <p className="text-[0.95rem] font-bold text-[#526082] line-through zinc-tabular">
              {formatBRL(economics.separateTotalCents)}
            </p>
          </div>
          <div>
            <p className="text-[0.66rem] font-semibold text-[#526082]">Preço do kit</p>
            <p className="text-[0.95rem] font-extrabold text-[#163BB8] zinc-tabular">
              {formatBRL(economics.kitPriceCents)}
            </p>
          </div>
          <div>
            <p className="text-[0.66rem] font-semibold text-[#526082]">Economia ao cliente</p>
            <p className="text-[0.95rem] font-extrabold text-[#15803D] zinc-tabular">
              {formatBRL(economics.savingsCents)} ({economics.savingsPercent.toFixed(1)}%)
            </p>
          </div>
          <div>
            <p className="text-[0.66rem] font-semibold text-[#526082]">Disponibilidade</p>
            <p
              className={`text-[0.82rem] font-bold flex items-center gap-1 ${
                availability.availableKits > 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'
              }`}
            >
              {availability.availableKits > 0 ? (
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              )}
              <span className="truncate">
                {availability.availableKits} kit(s)
                {availability.limitingProductName
                  ? ` · ${availability.limitingProductName.split(' ')[0]}`
                  : ''}
              </span>
            </p>
          </div>
        </div>

        <ZincTabs
          tabs={['Geral', 'Itens e serviços', 'Fotos', 'Expansão']}
          activeTab={tab}
          onChange={setTab}
        />

        <div className="flex-1 min-h-[16rem] max-h-[21rem] overflow-y-auto pr-1">
          {tab === 'Geral' && (
            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2">
                <ZincInput
                  label="Nome do kit *"
                  placeholder="Ex.: Kit Mesa Posta Rústica"
                  value={draft.nome}
                  onChange={(e) => setDraft({ ...draft, nome: e.target.value })}
                />
              </div>
              <ZincInput
                label="Código"
                value={draft.codigo}
                onChange={(e) => setDraft({ ...draft, codigo: e.target.value.toUpperCase() })}
              />
              <ZincSelect
                label="Tema / estilo"
                value={draft.tema}
                onChange={(e) => setDraft({ ...draft, tema: e.target.value })}
                options={STYLE_THEMES.map((t) => ({ value: t, label: t }))}
              />
              <ZincInput
                label="Preço do kit (R$ · valor único)"
                placeholder="Ex.: 389,00"
                value={priceText}
                onChange={(e) => setPriceText(e.target.value)}
              />
              <div className="grid grid-cols-2 gap-2">
                <ZincInput
                  label="Pessoas"
                  type="number"
                  min={1}
                  value={draft.capacidadePessoas}
                  onChange={(e) =>
                    setDraft({ ...draft, capacidadePessoas: Math.max(1, Number(e.target.value)) })
                  }
                />
                <ZincInput
                  label="Mesas"
                  type="number"
                  min={0}
                  value={draft.capacidadeMesas}
                  onChange={(e) =>
                    setDraft({ ...draft, capacidadeMesas: Math.max(0, Number(e.target.value)) })
                  }
                />
              </div>
              <div className="col-span-3">
                <label className="flex flex-col gap-1">
                  <span className="text-[0.76rem] font-semibold text-[#2E3D66]">Descrição</span>
                  <textarea
                    rows={3}
                    value={draft.descricao}
                    onChange={(e) => setDraft({ ...draft, descricao: e.target.value })}
                    placeholder="O que inclui, perfil de evento e observações para o cliente..."
                    className="w-full rounded-[0.65rem] border border-[#CED8EC] bg-white px-3 py-2 text-[0.8rem] text-[#0E1A3B] focus:border-[#163BB8] focus:outline-none"
                  />
                </label>
              </div>
              <label className="inline-flex items-center gap-2 text-[0.78rem] font-semibold text-[#2E3D66] cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.mostrarNaVitrine}
                  onChange={(e) => setDraft({ ...draft, mostrarNaVitrine: e.target.checked })}
                  className="accent-[#163BB8]"
                />
                Mostrar este kit na vitrine por tema
              </label>
              <label className="inline-flex items-center gap-2 text-[0.78rem] font-semibold text-[#2E3D66] cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.ativo}
                  onChange={(e) => setDraft({ ...draft, ativo: e.target.checked })}
                  className="accent-[#163BB8]"
                />
                Kit ativo para orçamentos e locações
              </label>
            </div>
          )}

          {tab === 'Itens e serviços' && (
            <div className="flex flex-col gap-3">
              <div className="grid grid-cols-[1.8fr_0.55fr_0.8fr_auto] gap-2 items-end bg-[#F5F8FE] p-3 rounded-xl border border-[#DCE3F2]">
                <ZincSelect
                  label="Produto do catálogo"
                  value={addProdId}
                  onChange={(e) => setAddProdId(e.target.value)}
                  options={productsOnly.map((p) => ({
                    value: p.id,
                    label: `${p.codigo} · ${p.nome} (${formatBRL(p.valorLocacaoCents)})`,
                  }))}
                />
                <ZincInput
                  label="Qtd"
                  type="number"
                  min={1}
                  value={addQty}
                  onChange={(e) => setAddQty(Math.max(1, Number(e.target.value)))}
                />
                <ZincSelect
                  label="Regra"
                  value={addMandatory ? 'obrigatorio' : 'opcional'}
                  onChange={(e) => setAddMandatory(e.target.value === 'obrigatorio')}
                  options={[
                    { value: 'obrigatorio', label: 'Obrigatório' },
                    { value: 'opcional', label: 'Opcional' },
                  ]}
                />
                <ZincButton size="sm" onClick={handleAddItem}>
                  <Plus className="w-3.5 h-3.5" />
                  Incluir
                </ZincButton>
              </div>

              <div className="rounded-xl border border-[#DCE3F2] divide-y divide-[#F1F5FC]">
                {draft.itens.length === 0 ? (
                  <p className="p-4 text-center text-[0.76rem] text-[#7C88A8]">
                    Nenhum item incluído ainda. Adicione produtos acima.
                  </p>
                ) : (
                  draft.itens.map((entry) => {
                    const p = catalogItems.find((i) => i.id === entry.productId);
                    const isLimiting = availability.limitingProductId === entry.productId;
                    return (
                      <div
                        key={entry.productId}
                        className="flex items-center justify-between gap-2 px-3 py-2 text-[0.78rem]"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold text-[#0E1A3B] truncate">
                            {entry.quantidade}× {p?.nome ?? 'Item removido'}
                            {isLimiting && (
                              <span className="ml-2 text-[0.65rem] font-bold text-[#B45309] bg-[#FEF3C7] px-1.5 py-0.5 rounded">
                                Limitante ({p?.estoqueTotal ?? 0} em estoque)
                              </span>
                            )}
                          </p>
                          <p className="text-[0.68rem] text-[#526082] zinc-tabular">
                            Avulso: {formatBRL((p?.valorLocacaoCents ?? 0) * entry.quantidade)}
                          </p>
                        </div>
                        <ZincStatusTag
                          label={entry.obrigatorio ? 'Obrigatório' : 'Opcional'}
                          bg={entry.obrigatorio ? '#E8EEFC' : '#F3F4F6'}
                          color={entry.obrigatorio ? '#163BB8' : '#4B5563'}
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setDraft((prev) => ({
                              ...prev,
                              itens: prev.itens.filter((i) => i.productId !== entry.productId),
                            }))
                          }
                          className="p-1 text-[#7C88A8] hover:text-[#DC2626] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })
                )}
              </div>

              <div>
                <p className="text-[0.74rem] font-bold text-[#2E3D66] mb-1.5">
                  Serviços incluídos no kit
                </p>
                <div className="flex flex-wrap gap-2">
                  {servicesOnly.map((srv) => {
                    const checked = draft.servicosIds.includes(srv.id);
                    return (
                      <button
                        key={srv.id}
                        type="button"
                        onClick={() =>
                          setDraft((prev) => ({
                            ...prev,
                            servicosIds: checked
                              ? prev.servicosIds.filter((id) => id !== srv.id)
                              : [...prev.servicosIds, srv.id],
                          }))
                        }
                        className={`px-3 py-1.5 rounded-lg text-[0.74rem] font-semibold border cursor-pointer transition-colors ${
                          checked
                            ? 'bg-[#163BB8] text-white border-[#163BB8]'
                            : 'bg-white text-[#2E3D66] border-[#CED8EC]'
                        }`}
                      >
                        {srv.nome} · {formatBRL(srv.valorLocacaoCents)}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {tab === 'Fotos' && (
            <div className="flex flex-col gap-3">
              <div>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    void handlePhotoUpload(e.target.files);
                    e.target.value = '';
                  }}
                />
                <ZincButton size="sm" onClick={() => fileRef.current?.click()}>
                  <UploadCloud className="w-3.5 h-3.5" />
                  Adicionar fotos do kit
                </ZincButton>
              </div>
              <div className="grid grid-cols-3 gap-3">
                {draft.fotos.map((src, idx) => (
                  <div key={idx} className="rounded-xl overflow-hidden border border-[#DCE3F2] relative">
                    <img src={src} alt={`Foto ${idx + 1}`} className="w-full h-28 object-cover" />
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          fotos: prev.fotos.filter((_, i) => i !== idx),
                        }))
                      }
                      className="absolute top-1.5 right-1.5 p-1 rounded-md bg-black/60 text-white hover:bg-[#DC2626] cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'Expansão' && (
            <div className="flex flex-col gap-2.5">
              <div className="p-3 rounded-xl bg-[#E8EEFC]/60 border border-[#CFDCF8] text-[0.75rem] text-[#3F1F9E]">
                No orçamento e no contrato, o cliente vê <strong>1 única linha</strong> (&quot;{draft.nome || 'Este kit'}&quot;). Na separação e saída do estoque, ele se expande automaticamente nas peças abaixo:
              </div>
              <div className="rounded-xl border border-[#DCE3F2] divide-y divide-[#F1F5FC]">
                {expanded.map((line) => (
                  <div key={line.itemId} className="flex items-center justify-between px-3.5 py-2 text-[0.78rem]">
                    <div className="flex items-center gap-2">
                      <Package className="w-3.5 h-3.5 text-[#163BB8]" />
                      <span className="font-mono text-[0.7rem] text-[#526082]">{line.codigo}</span>
                      <span className="font-semibold text-[#0E1A3B]">{line.nome}</span>
                    </div>
                    <span className="font-bold text-[#0E1A3B] zinc-tabular">
                      {line.quantidadeTotal}×
                    </span>
                  </div>
                ))}
                {expanded.length === 0 && (
                  <p className="p-4 text-center text-[0.76rem] text-[#7C88A8]">
                    Inclua itens obrigatórios ou serviços para ver a lista de separação.
                  </p>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 pt-3 border-t border-[#DCE3F2] shrink-0">
          <ZincButton variant="secondary" size="sm" onClick={onClose}>
            Cancelar
          </ZincButton>
          <ZincButton size="sm" onClick={handleSave}>
            <Save className="w-3.5 h-3.5" />
            Salvar kit
          </ZincButton>
        </div>
      </div>
    </ZincModal>
  );
};
