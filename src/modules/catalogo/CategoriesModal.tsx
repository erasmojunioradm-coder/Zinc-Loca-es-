import React, { useMemo, useState } from 'react';
import { FolderPlus, Plus, Trash2 } from 'lucide-react';
import { ZincButton, ZincInput, ZincModal, ZincSelect } from '../../shared/ui';
import { useCatalogStore } from './catalogStore';
import { CATEGORY_ICON_OPTIONS, CategoryIcon } from './CategoryIcon';
import type { CategoryIconKey } from './types';

const COLOR_SWATCHES = ['#5B2FD8', '#2563EB', '#D97706', '#B0185A', '#047857', '#B8872B', '#475569'];

export const CategoriesModal: React.FC<{
  open: boolean;
  onClose: () => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ open, onClose, onNotify }) => {
  const categories = useCatalogStore((s) => s.categories);
  const saveCategory = useCatalogStore((s) => s.saveCategory);
  const deleteCategory = useCatalogStore((s) => s.deleteCategory);

  const rootCategories = useMemo(() => categories.filter((c) => !c.paiId), [categories]);
  const [selectedRootId, setSelectedRootId] = useState<string>(rootCategories[0]?.id ?? '');

  const [newName, setNewName] = useState('');
  const [newParentId, setNewParentId] = useState<string>('');
  const [newIcon, setNewIcon] = useState<CategoryIconKey>('sparkles');
  const [newColor, setNewColor] = useState(COLOR_SWATCHES[0]);
  const [newFolga, setNewFolga] = useState(12);
  const [newTol, setNewTol] = useState(2);

  const selectedRoot =
    rootCategories.find((c) => c.id === selectedRootId) ?? rootCategories[0] ?? null;
  const subCategories = useMemo(
    () => (selectedRoot ? categories.filter((c) => c.paiId === selectedRoot.id) : []),
    [categories, selectedRoot]
  );

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) {
      onNotify('Informe o nome da categoria ou subcategoria.', 'warning');
      return;
    }
    const parent = newParentId ? categories.find((c) => c.id === newParentId) : null;
    const saved = saveCategory({
      nome: newName,
      paiId: newParentId || null,
      icone: parent?.icone ?? newIcon,
      cor: parent?.cor ?? newColor,
      folgaHigienizacaoHoras: Number(newFolga) || 0,
      toleranciaQuebraPercent: Number(newTol) || 0,
    });
    if (!saved.paiId) setSelectedRootId(saved.id);
    setNewName('');
    onNotify(
      saved.paiId
        ? `Subcategoria "${saved.nome}" adicionada!`
        : `Categoria "${saved.nome}" criada!`,
      'success'
    );
  };

  return (
    <ZincModal
      open={open}
      onClose={onClose}
      title="Categorias e subcategorias"
      subtitle="Categorias de fábrica editáveis. A folga de higienização e a tolerância de quebra são herdadas pelos produtos."
      maxWidthClass="max-w-[54rem]"
    >
      <div className="grid grid-cols-[1.1fr_1fr] gap-4 max-h-[65vh] min-h-0">
        {/* Lista de categorias e subcategorias */}
        <div className="flex flex-col gap-2 min-h-0">
          <p className="text-[0.74rem] font-bold uppercase tracking-wider text-[#6B6A86]">
            Categorias principais ({rootCategories.length})
          </p>
          <div className="rounded-xl border border-[#ECEAF7] divide-y divide-[#F3F2FA] max-h-[14rem] overflow-y-auto">
            {rootCategories.map((cat) => {
              const active = cat.id === selectedRoot?.id;
              const subCount = categories.filter((c) => c.paiId === cat.id).length;
              return (
                <div
                  key={cat.id}
                  onClick={() => setSelectedRootId(cat.id)}
                  className={`flex items-center gap-2.5 px-3 py-2 cursor-pointer transition-colors ${
                    active ? 'bg-[#F5F2FF]' : 'hover:bg-[#FAF9FE]'
                  }`}
                >
                  <CategoryIcon icon={cat.icone} color={cat.cor} size="sm" />
                  <div className="flex-1 min-w-0">
                    <p className="text-[0.8rem] font-semibold text-[#1E1B3A] truncate">{cat.nome}</p>
                    <p className="text-[0.68rem] text-[#6B6A86] zinc-tabular">
                      {subCount} subcategorias · folga {cat.folgaHigienizacaoHoras}h · quebra {cat.toleranciaQuebraPercent}%
                    </p>
                  </div>
                  {!cat.demonstracao && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        deleteCategory(cat.id);
                        onNotify(`Categoria "${cat.nome}" removida.`, 'info');
                      }}
                      className="p-1 rounded-md text-[#9896B0] hover:text-[#DC2626] hover:bg-[#FEE2E2] cursor-pointer"
                      aria-label={`Remover ${cat.nome}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {selectedRoot && (
            <div className="mt-1">
              <p className="text-[0.72rem] font-bold text-[#4B4968] mb-1.5">
                Subcategorias de {selectedRoot.nome} ({subCategories.length})
              </p>
              <div className="flex flex-wrap gap-1.5 max-h-[6.5rem] overflow-y-auto p-2 rounded-xl bg-[#FAF9FE] border border-[#ECEAF7]">
                {subCategories.length === 0 ? (
                  <span className="text-[0.72rem] text-[#8E8AAE]">
                    Nenhuma subcategoria cadastrada.
                  </span>
                ) : (
                  subCategories.map((sub) => (
                    <span
                      key={sub.id}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-[#DEDBF0] text-[0.72rem] font-medium text-[#1E1B3A]"
                    >
                      {sub.nome}
                      <button
                        type="button"
                        onClick={() => {
                          deleteCategory(sub.id);
                          onNotify(`Subcategoria "${sub.nome}" removida.`, 'info');
                        }}
                        className="text-[#9896B0] hover:text-[#DC2626] cursor-pointer"
                        aria-label={`Excluir ${sub.nome}`}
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

        {/* Formulário nova categoria/subcategoria */}
        <form
          onSubmit={handleCreate}
          className="rounded-xl border border-[#ECEAF7] bg-[#FAF9FE] p-4 flex flex-col gap-3"
        >
          <div className="flex items-center gap-2 text-[#1E1B3A]">
            <FolderPlus className="w-4 h-4 text-[#5B2FD8]" />
            <h3 className="text-[0.86rem] font-bold">Nova categoria ou subcategoria</h3>
          </div>

          <ZincInput
            label="Nome"
            placeholder="Ex.: Iluminação cênica"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
          />

          <ZincSelect
            label="Dentro de (opcional)"
            value={newParentId}
            onChange={(e) => setNewParentId(e.target.value)}
            options={[
              { value: '', label: 'Categoria principal (raiz)' },
              ...rootCategories.map((c) => ({ value: c.id, label: `Subcategoria de ${c.nome}` })),
            ]}
          />

          {!newParentId && (
            <>
              <ZincSelect
                label="Ícone"
                value={newIcon}
                onChange={(e) => setNewIcon(e.target.value as CategoryIconKey)}
                options={CATEGORY_ICON_OPTIONS.map((o) => ({ value: o.key, label: o.label }))}
              />
              <div>
                <span className="text-[0.76rem] font-semibold text-[#4B4968] block mb-1.5">
                  Cor de identificação
                </span>
                <div className="flex items-center gap-2">
                  {COLOR_SWATCHES.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setNewColor(c)}
                      className={`w-6 h-6 rounded-full cursor-pointer transition-transform ${
                        newColor === c ? 'ring-2 ring-offset-2 ring-[#5B2FD8] scale-110' : ''
                      }`}
                      style={{ backgroundColor: c }}
                      aria-label={`Cor ${c}`}
                    />
                  ))}
                </div>
              </div>
            </>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            <ZincInput
              label="Folga higienização (h)"
              type="number"
              min={0}
              value={newFolga}
              onChange={(e) => setNewFolga(Number(e.target.value))}
            />
            <ZincInput
              label="Tolerância quebra (%)"
              type="number"
              min={0}
              max={100}
              value={newTol}
              onChange={(e) => setNewTol(Number(e.target.value))}
            />
          </div>

          <div className="flex justify-end pt-2 mt-auto">
            <ZincButton type="submit" size="sm">
              <Plus className="w-3.5 h-3.5" />
              Adicionar
            </ZincButton>
          </div>
        </form>
      </div>
    </ZincModal>
  );
};
