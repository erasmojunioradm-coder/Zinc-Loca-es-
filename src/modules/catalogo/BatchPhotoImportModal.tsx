import React, { useMemo, useRef, useState } from 'react';
import { CheckCircle2, ImagePlus, UploadCloud, AlertTriangle } from 'lucide-react';
import { ZincButton, ZincModal, ZincStatusTag } from '../../shared/ui';
import { useAccessStore } from '../acesso/accessStore';
import { useCatalogStore } from './catalogStore';
import { matchBatchPhotosToProducts } from './photoBatchMatcher';
import { processImageFileToDataUrl } from './imageUtils';
import type { BatchPhotoMatchItem } from './types';

export const BatchPhotoImportModal: React.FC<{
  open: boolean;
  onClose: () => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ open, onClose, onNotify }) => {
  const companyName = useAccessStore((s) => s.company.nomeFantasia);
  const items = useCatalogStore((s) => s.items);
  const attachBatchPhotos = useCatalogStore((s) => s.attachBatchPhotos);
  const activeProducts = useMemo(() => items.filter((i) => !i.excluidoEm), [items]);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const [dragging, setDragging] = useState(false);
  const [loading, setLoading] = useState(false);
  const [matches, setMatches] = useState<BatchPhotoMatchItem[]>([]);
  const [applyWatermark, setApplyWatermark] = useState(false);

  const productsWithoutPhotos = useMemo(() => {
    const matchedIds = new Set(matches.map((m) => m.matchedProductId).filter(Boolean));
    return activeProducts.filter(
      (p) => p.tipo !== 'servico' && p.fotos.length === 0 && !matchedIds.has(p.id)
    );
  }, [activeProducts, matches]);

  const unmatchedCount = useMemo(
    () => matches.filter((m) => !m.matchedProductId).length,
    [matches]
  );

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setLoading(true);
    try {
      const imageFiles = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
      if (!imageFiles.length) {
        onNotify('Selecione arquivos de imagem (JPG, PNG ou WebP).', 'warning');
        return;
      }
      const processed = await Promise.all(
        imageFiles.slice(0, 40).map(async (file) => ({
          nomeArquivo: file.name,
          dataUrl: await processImageFileToDataUrl(file, {
            maxWidth: 960,
            quality: 0.82,
            watermark: applyWatermark,
            watermarkText: companyName,
          }),
        }))
      );
      const result = matchBatchPhotosToProducts(processed, activeProducts);
      setMatches((prev) => [...prev, ...result.matched]);
      onNotify(`${processed.length} foto(s) analisada(s) pelo código e nome do produto.`, 'info');
    } finally {
      setLoading(false);
    }
  };

  const handleManualAssign = (photoId: string, productId: string) => {
    setMatches((prev) =>
      prev.map((m) =>
        m.photoId === photoId
          ? {
              ...m,
              matchedProductId: productId || null,
              matchedBy: productId ? 'manual' : 'nenhum',
            }
          : m
      )
    );
  };

  const handleCommit = () => {
    const valid = matches.filter((m) => m.matchedProductId);
    if (!valid.length) {
      onNotify('Vincule pelo menos uma foto a um produto antes de gravar.', 'warning');
      return;
    }
    const count = attachBatchPhotos(
      valid.map((m) => ({
        productId: m.matchedProductId!,
        dataUrl: m.dataUrl,
        nomeArquivo: m.nomeArquivo,
        ordem: m.ordemSugerida,
      }))
    );
    setMatches([]);
    onClose();
    onNotify(`${count} foto(s) vinculada(s) ao catálogo com sucesso!`, 'success');
  };

  return (
    <ZincModal
      open={open}
      onClose={() => {
        setMatches([]);
        onClose();
      }}
      title="Importação de fotos em lote"
      subtitle="Arraste várias fotos ou uma pasta. Ex.: CAD-001.jpg ou cadeira-tiffany-branca-2.jpg."
      maxWidthClass="max-w-[54rem]"
    >
      <div className="flex flex-col gap-3 max-h-[68vh]">
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            void handleFiles(e.dataTransfer.files);
          }}
          onClick={() => inputRef.current?.click()}
          className={`rounded-2xl border-2 border-dashed p-5 text-center cursor-pointer transition-colors ${
            dragging
              ? 'border-[#163BB8] bg-[#EEF3FE]'
              : 'border-[#CED8EC] bg-[#F5F8FE] hover:border-[#B5A5F2]'
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => {
              void handleFiles(e.target.files);
              e.target.value = '';
            }}
          />
          <UploadCloud className="w-8 h-8 text-[#163BB8] mx-auto mb-1.5" />
          <p className="text-[0.84rem] font-semibold text-[#0E1A3B]">
            {loading ? 'Processando imagens...' : 'Clique ou arraste suas fotos aqui'}
          </p>
          <p className="text-[0.72rem] text-[#526082] mt-0.5">
            Redução automática de tamanho para manter o catálogo leve.
          </p>
        </div>

        <label className="inline-flex items-center gap-2 text-[0.76rem] text-[#2E3D66] cursor-pointer w-fit">
          <input
            type="checkbox"
            checked={applyWatermark}
            onChange={(e) => setApplyWatermark(e.target.checked)}
            className="accent-[#163BB8]"
          />
          Aplicar marca d&apos;água da empresa nas fotos importadas
        </label>

        {matches.length > 0 && (
          <div className="rounded-xl border border-[#DCE3F2] overflow-hidden">
            <div className="px-3.5 py-2 bg-[#F5F8FE] border-b border-[#DCE3F2] flex items-center justify-between text-[0.74rem]">
              <span className="font-semibold text-[#0E1A3B]">
                Prévia de vínculos ({matches.length - unmatchedCount} vinculadas · {unmatchedCount} sem produto)
              </span>
              <span className="text-[#526082]">
                Ainda sem foto: <strong className="text-[#B45309]">{productsWithoutPhotos.length}</strong> produtos
              </span>
            </div>
            <div className="max-h-[14rem] overflow-y-auto divide-y divide-[#F1F5FC]">
              {matches.map((m) => (
                <div key={m.photoId} className="flex items-center gap-3 px-3.5 py-2">
                  <img
                    src={m.dataUrl}
                    alt={m.nomeArquivo}
                    className="w-10 h-10 rounded-lg object-cover border border-[#DCE3F2] shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-[0.78rem] font-semibold text-[#0E1A3B] truncate">
                      {m.nomeArquivo}
                    </p>
                    <p className="text-[0.68rem] text-[#526082]">Ordem sugerida: foto #{m.ordemSugerida}</p>
                  </div>
                  <select
                    value={m.matchedProductId ?? ''}
                    onChange={(e) => handleManualAssign(m.photoId, e.target.value)}
                    className="w-56 rounded-lg border border-[#CED8EC] bg-white px-2 py-1.5 text-[0.74rem] text-[#0E1A3B]"
                  >
                    <option value="">-- Sem vínculo --</option>
                    {activeProducts.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.codigo} · {p.nome}
                      </option>
                    ))}
                  </select>
                  {m.matchedBy === 'codigo' && (
                    <ZincStatusTag label="Por código" bg="#E7F8EE" color="#15803D" />
                  )}
                  {m.matchedBy === 'nome' && (
                    <ZincStatusTag label="Por nome" bg="#DBEAFE" color="#1D4ED8" />
                  )}
                  {m.matchedBy === 'manual' && (
                    <ZincStatusTag label="Manual" bg="#E8EEFC" color="#163BB8" />
                  )}
                  {m.matchedBy === 'nenhum' && (
                    <ZincStatusTag label="Sem produto" bg="#FEF3C7" color="#B45309" />
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {matches.length === 0 && (
          <div className="flex items-start gap-2.5 p-3 rounded-xl bg-[#FEF9EC] border border-[#F5E0A3] text-[0.76rem] text-[#7A5410]">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#B8872B]" />
            <div>
              <strong>{productsWithoutPhotos.length} produto(s) ainda estão sem foto.</strong>
              <p className="text-[0.72rem] text-[#8C6821] mt-0.5">
                Dica: nomeie suas fotos com o código (ex.: <code>CAD-001.jpg</code>) ou nome do item para vincular tudo automaticamente.
              </p>
            </div>
          </div>
        )}

        <div className="flex items-center justify-between pt-2 border-t border-[#F1F5FC]">
          <span className="inline-flex items-center gap-1.5 text-[0.72rem] text-[#526082]">
            <ImagePlus className="w-3.5 h-3.5 text-[#163BB8]" />
            Você pode corrigir manualmente qualquer vínculo acima.
          </span>
          <div className="flex items-center gap-2">
            <ZincButton variant="secondary" size="sm" onClick={onClose}>
              Cancelar
            </ZincButton>
            <ZincButton
              size="sm"
              onClick={handleCommit}
              disabled={matches.filter((m) => m.matchedProductId).length === 0}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Gravar fotos vinculadas
            </ZincButton>
          </div>
        </div>
      </div>
    </ZincModal>
  );
};
