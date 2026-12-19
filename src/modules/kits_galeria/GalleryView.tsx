import React, { useMemo, useRef, useState } from 'react';
import {
  FileText,
  FolderPlus,
  Image as ImageIcon,
  Plus,
  Search,
  ShieldCheck,
  Star,
  Store,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import {
  ZincButton,
  ZincCard,
  ZincInput,
  ZincModal,
  ZincPagination,
  ZincSelect,
  ZincStatusTag,
} from '../../shared/ui';
import { useCatalogStore } from '../catalogo/catalogStore';
import { STYLE_THEMES } from '../catalogo/defaults';
import { processImageFileToDataUrl } from '../catalogo/imageUtils';
import { useKitsGalleryStore } from './kitsGalleryStore';
import type { AlbumType, GalleryPhoto } from './types';

const ALBUM_TYPE_LABELS: Record<AlbumType, string> = {
  montagens: 'Montagens realizadas',
  evento: 'Evento',
  tema: 'Tema / Inspiração',
  cliente: 'Cliente',
};

export const GalleryView: React.FC<{
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ onNotify }) => {
  const catalogItems = useCatalogStore((s) => s.items);
  const kits = useKitsGalleryStore((s) => s.kits);
  const albums = useKitsGalleryStore((s) => s.albums);
  const photos = useKitsGalleryStore((s) => s.photos);
  const saveAlbum = useKitsGalleryStore((s) => s.saveAlbum);
  const deleteAlbum = useKitsGalleryStore((s) => s.deleteAlbum);
  const addPhotosToAlbum = useKitsGalleryStore((s) => s.addPhotosToAlbum);
  const updatePhoto = useKitsGalleryStore((s) => s.updatePhoto);
  const deletePhoto = useKitsGalleryStore((s) => s.deletePhoto);
  const reorderPhotoInAlbum = useKitsGalleryStore((s) => s.reorderPhotoInAlbum);

  const [selectedAlbumId, setSelectedAlbumId] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [filterFlag, setFilterFlag] = useState<'all' | 'favorita' | 'vitrine' | 'orcamento'>('all');
  const [page, setPage] = useState(1);
  const [draggedPhotoId, setDraggedPhotoId] = useState<string | null>(null);

  // New album modal
  const [albumModalOpen, setAlbumModalOpen] = useState(false);
  const [albNome, setAlbNome] = useState('');
  const [albTipo, setAlbTipo] = useState<AlbumType>('evento');
  const [albTema, setAlbTema] = useState<string>(STYLE_THEMES[0]);
  const [albCliente, setAlbCliente] = useState('');
  const [albAuth, setAlbAuth] = useState(true);
  const [albDesc, setAlbDesc] = useState('');

  // Photo detail modal
  const [editingPhoto, setEditingPhoto] = useState<GalleryPhoto | null>(null);
  const [tagsText, setTagsText] = useState('');

  const uploadRef = useRef<HTMLInputElement | null>(null);

  const activeAlbum = useMemo(
    () => (selectedAlbumId === 'all' ? null : albums.find((a) => a.id === selectedAlbumId) ?? null),
    [selectedAlbumId, albums]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return photos
      .filter((p) => {
        if (selectedAlbumId !== 'all' && p.albumId !== selectedAlbumId) return false;
        if (filterFlag === 'favorita' && !p.favorita) return false;
        if (filterFlag === 'vitrine' && !p.usarNaVitrine) return false;
        if (filterFlag === 'orcamento' && !p.usarEmOrcamentos) return false;
        if (q && !`${p.legenda} ${p.nomeArquivo} ${p.tags.join(' ')}`.toLowerCase().includes(q)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => a.ordem - b.ordem);
  }, [photos, selectedAlbumId, filterFlag, query]);

  const pageSize = 8;
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paged = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  const handleUploadPhotos = async (files: FileList | null) => {
    if (!files || !files.length) return;
    const targetAlbumId = selectedAlbumId === 'all' ? albums[0]?.id : selectedAlbumId;
    if (!targetAlbumId) {
      onNotify('Crie um álbum antes de enviar fotos.', 'warning');
      return;
    }
    const imageFiles = Array.from(files).filter((f) => f.type.startsWith('image/'));
    if (!imageFiles.length) {
      onNotify('Selecione arquivos de imagem (JPG, PNG ou WebP).', 'warning');
      return;
    }
    const processed = await Promise.all(
      imageFiles.slice(0, 30).map(async (f) => ({
        nomeArquivo: f.name,
        dataUrl: await processImageFileToDataUrl(f, { maxWidth: 960, quality: 0.8 }),
      }))
    );
    const count = addPhotosToAlbum(targetAlbumId, processed);
    onNotify(`${count} foto(s) comprimida(s) e salva(s) no álbum!`, 'success');
  };

  const handleCreateAlbum = (e: React.FormEvent) => {
    e.preventDefault();
    if (!albNome.trim()) {
      onNotify('Informe o nome do álbum.', 'warning');
      return;
    }
    const saved = saveAlbum({
      nome: albNome,
      tipo: albTipo,
      tema: albTema,
      clienteNome: albCliente,
      autorizacaoUsoImagem: albAuth,
      descricao: albDesc,
    });
    setSelectedAlbumId(saved.id);
    setAlbNome('');
    setAlbCliente('');
    setAlbDesc('');
    setAlbumModalOpen(false);
    onNotify(`Álbum "${saved.nome}" criado!`, 'success');
  };

  const openPhotoDetail = (photo: GalleryPhoto) => {
    setEditingPhoto(photo);
    setTagsText(photo.tags.join(', '));
  };

  return (
    <div className="w-full h-full flex flex-col gap-3 p-[1.15rem] min-h-0 overflow-hidden bg-[#F3F2FA]">
      <div className="flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-[#DBEAFE] border border-[#BFDBFE] flex items-center justify-center shrink-0">
            <ImageIcon className="w-5 h-5 text-[#1D4ED8]" />
          </div>
          <div className="min-w-0">
            <h1 className="text-[1.2rem] font-bold text-[#1E1B3A] truncate">Galeria de fotos</h1>
            <p className="text-[0.76rem] text-[#6B6A86] truncate">
              Álbuns por evento, tema ou cliente (com autorização), ligados à vitrine e aos orçamentos.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <input
            ref={uploadRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => {
              void handleUploadPhotos(e.target.files);
              e.target.value = '';
            }}
          />
          <ZincButton size="sm" variant="secondary" onClick={() => setAlbumModalOpen(true)}>
            <FolderPlus className="w-3.5 h-3.5" />
            Novo álbum
          </ZincButton>
          <ZincButton size="sm" onClick={() => uploadRef.current?.click()}>
            <UploadCloud className="w-3.5 h-3.5" />
            Enviar fotos
          </ZincButton>
        </div>
      </div>

      {/* Layout em 2 colunas: Álbuns | Grade de fotos */}
      <div className="flex-1 min-h-0 grid grid-cols-[15.5rem_1fr] gap-3 overflow-hidden">
        <ZincCard className="p-3 flex flex-col gap-2 min-h-0 overflow-hidden">
          <p className="text-[0.7rem] font-bold uppercase tracking-wider text-[#6B6A86] px-1">
            Álbuns ({albums.length})
          </p>
          <div className="flex-1 min-h-0 overflow-y-auto space-y-1 pr-0.5">
            <button
              type="button"
              onClick={() => {
                setSelectedAlbumId('all');
                setPage(1);
              }}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-[0.78rem] font-semibold cursor-pointer transition-colors ${
                selectedAlbumId === 'all'
                  ? 'bg-[#5B2FD8] text-white'
                  : 'text-[#1E1B3A] hover:bg-[#F3F2FA]'
              }`}
            >
              <span>Todas as fotos</span>
              <span className="text-[0.7rem] opacity-80 zinc-tabular">{photos.length}</span>
            </button>

            {albums.map((alb) => {
              const count = photos.filter((p) => p.albumId === alb.id).length;
              const active = selectedAlbumId === alb.id;
              return (
                <div
                  key={alb.id}
                  onClick={() => {
                    setSelectedAlbumId(alb.id);
                    setPage(1);
                  }}
                  className={`group rounded-xl px-3 py-2 cursor-pointer transition-colors ${
                    active ? 'bg-[#EFEAFE] text-[#5B2FD8]' : 'hover:bg-[#FAF9FE] text-[#1E1B3A]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="text-[0.78rem] font-bold truncate">{alb.nome}</span>
                    <span className="text-[0.68rem] opacity-75 zinc-tabular shrink-0">{count}</span>
                  </div>
                  <div className="flex items-center justify-between mt-0.5 text-[0.66rem] text-[#6B6A86]">
                    <span>{ALBUM_TYPE_LABELS[alb.tipo]}</span>
                    {alb.autorizacaoUsoImagem && (
                      <span className="inline-flex items-center gap-0.5 text-[#15803D]" title="Imagem autorizada">
                        <ShieldCheck className="w-3 h-3" />
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {activeAlbum && !activeAlbum.demonstracao && (
            <button
              type="button"
              onClick={() => {
                deleteAlbum(activeAlbum.id);
                setSelectedAlbumId('all');
                onNotify(`Álbum "${activeAlbum.nome}" removido.`, 'info');
              }}
              className="mt-auto text-[0.72rem] text-[#DC2626] hover:bg-[#FEE2E2] py-1.5 rounded-lg flex items-center justify-center gap-1 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Excluir álbum
            </button>
          )}
        </ZincCard>

        <ZincCard className="flex flex-col min-h-0 overflow-hidden">
          {/* Filtros */}
          <div className="px-3.5 py-2.5 border-b border-[#ECEAF7] flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="relative w-64">
              <Search className="w-3.5 h-3.5 text-[#8E8AAE] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Buscar legenda ou tag..."
                className="w-full pl-8 pr-2.5 py-1.5 rounded-lg border border-[#DEDBF0] bg-[#FAF9FE] text-[0.76rem] focus:bg-white focus:border-[#5B2FD8] focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-1.5">
              {[
                { id: 'all', label: 'Todas' },
                { id: 'favorita', label: 'Favoritas' },
                { id: 'vitrine', label: 'Vitrine' },
                { id: 'orcamento', label: 'Orçamentos' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => {
                    setFilterFlag(f.id as typeof filterFlag);
                    setPage(1);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[0.72rem] font-semibold border cursor-pointer ${
                    filterFlag === f.id
                      ? 'bg-[#5B2FD8] text-white border-[#5B2FD8]'
                      : 'bg-white text-[#4B4968] border-[#DEDBF0]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* Grade de fotos */}
          <div className="flex-1 min-h-0 p-3.5 grid grid-cols-4 gap-3 content-start overflow-hidden">
            {paged.map((photo) => (
              <div
                key={photo.id}
                draggable={selectedAlbumId !== 'all'}
                onDragStart={() => setDraggedPhotoId(photo.id)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (draggedPhotoId && selectedAlbumId !== 'all') {
                    reorderPhotoInAlbum(selectedAlbumId, draggedPhotoId, photo.id);
                    onNotify('Ordem da foto atualizada!', 'info');
                  }
                  setDraggedPhotoId(null);
                }}
                className="rounded-xl border border-[#ECEAF7] bg-white overflow-hidden flex flex-col hover:border-[#B5A5F2] transition-all"
              >
                <div
                  onClick={() => openPhotoDetail(photo)}
                  className="aspect-[16/10] bg-[#1E1B3A] relative cursor-pointer overflow-hidden"
                >
                  <img
                    src={photo.dataUrl}
                    alt={photo.legenda}
                    className="w-full h-full object-cover hover:scale-[1.03] transition-transform"
                  />
                  <div className="absolute top-1.5 right-1.5 flex items-center gap-1">
                    {photo.favorita && (
                      <span className="p-1 rounded-md bg-black/55 text-[#FBBF24]">
                        <Star className="w-3 h-3 fill-current" />
                      </span>
                    )}
                    {photo.usarNaVitrine && (
                      <span className="p-1 rounded-md bg-[#1D4ED8]/85 text-white" title="Na vitrine">
                        <Store className="w-3 h-3" />
                      </span>
                    )}
                    {photo.usarEmOrcamentos && (
                      <span className="p-1 rounded-md bg-[#5B2FD8]/85 text-white" title="Em orçamentos">
                        <FileText className="w-3 h-3" />
                      </span>
                    )}
                  </div>
                </div>
                <div className="p-2 flex flex-col gap-1">
                  <p className="text-[0.74rem] font-semibold text-[#1E1B3A] truncate">
                    {photo.legenda}
                  </p>
                  <div className="flex items-center justify-between text-[0.68rem]">
                    <span className="text-[#6B6A86] truncate">
                      {photo.vinculadaProdutosIds.length + photo.vinculadaKitsIds.length} vínculo(s)
                    </span>
                    <div className="flex items-center gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => updatePhoto(photo.id, { favorita: !photo.favorita })}
                        className={`p-1 rounded hover:bg-[#FEF3C7] cursor-pointer ${
                          photo.favorita ? 'text-[#D97706]' : 'text-[#9896B0]'
                        }`}
                        title="Favoritar"
                      >
                        <Star className={`w-3.5 h-3.5 ${photo.favorita ? 'fill-current' : ''}`} />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          deletePhoto(photo.id);
                          onNotify('Foto removida da galeria.', 'info');
                        }}
                        className="p-1 rounded text-[#9896B0] hover:text-[#DC2626] hover:bg-[#FEE2E2] cursor-pointer"
                        title="Excluir"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
            {paged.length === 0 && (
              <div className="col-span-4 py-12 text-center text-[0.82rem] text-[#8E8AAE]">
                Nenhuma foto neste filtro. Clique em <strong>Enviar fotos</strong> para adicionar!
              </div>
            )}
          </div>

          <div className="px-4 py-2.5 border-t border-[#ECEAF7] bg-[#FAF9FE] shrink-0">
            <ZincPagination
              page={safePage}
              totalPages={totalPages}
              totalItems={filtered.length}
              onChange={setPage}
            />
          </div>
        </ZincCard>
      </div>

      {/* Modal: Novo álbum */}
      <ZincModal
        open={albumModalOpen}
        onClose={() => setAlbumModalOpen(false)}
        title="Novo álbum de fotos"
        subtitle="Organize montagens realizadas por evento, tema ou cliente."
        maxWidthClass="max-w-[34rem]"
      >
        <form onSubmit={handleCreateAlbum} className="flex flex-col gap-3">
          <ZincInput
            label="Nome do álbum *"
            placeholder="Ex.: Casamento Sofia & Rafael"
            value={albNome}
            onChange={(e) => setAlbNome(e.target.value)}
          />
          <div className="grid grid-cols-2 gap-3">
            <ZincSelect
              label="Tipo"
              value={albTipo}
              onChange={(e) => setAlbTipo(e.target.value as AlbumType)}
              options={Object.entries(ALBUM_TYPE_LABELS).map(([value, label]) => ({ value, label }))}
            />
            <ZincSelect
              label="Tema"
              value={albTema}
              onChange={(e) => setAlbTema(e.target.value)}
              options={STYLE_THEMES.map((t) => ({ value: t, label: t }))}
            />
          </div>
          <ZincInput
            label="Cliente (opcional)"
            placeholder="Nome do cliente para referência"
            value={albCliente}
            onChange={(e) => setAlbCliente(e.target.value)}
          />
          <label className="inline-flex items-center gap-2 text-[0.78rem] font-semibold text-[#4B4968] cursor-pointer">
            <input
              type="checkbox"
              checked={albAuth}
              onChange={(e) => setAlbAuth(e.target.checked)}
              className="accent-[#15803D]"
            />
            Cliente autorizou uso das imagens na vitrine e redes sociais
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <ZincButton variant="secondary" size="sm" onClick={() => setAlbumModalOpen(false)}>
              Cancelar
            </ZincButton>
            <ZincButton type="submit" size="sm">
              <Plus className="w-3.5 h-3.5" />
              Criar álbum
            </ZincButton>
          </div>
        </form>
      </ZincModal>

      {/* Modal: Detalhes / vínculos da foto */}
      <ZincModal
        open={Boolean(editingPhoto)}
        onClose={() => setEditingPhoto(null)}
        title="Detalhes e vínculos da foto"
        subtitle={editingPhoto?.nomeArquivo}
        maxWidthClass="max-w-[46rem]"
      >
        {editingPhoto && (
          <div className="grid grid-cols-[1.05fr_1fr] gap-4">
            <div className="flex flex-col gap-3">
              <img
                src={editingPhoto.dataUrl}
                alt={editingPhoto.legenda}
                className="w-full h-48 rounded-xl object-cover border border-[#ECEAF7]"
              />
              <ZincInput
                label="Legenda"
                value={editingPhoto.legenda}
                onChange={(e) => setEditingPhoto({ ...editingPhoto, legenda: e.target.value })}
              />
              <ZincInput
                label="Tags (separadas por vírgula)"
                value={tagsText}
                onChange={(e) => setTagsText(e.target.value)}
              />
              <div className="flex flex-wrap gap-3 text-[0.76rem] font-semibold text-[#4B4968]">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingPhoto.usarNaVitrine}
                    onChange={(e) =>
                      setEditingPhoto({ ...editingPhoto, usarNaVitrine: e.target.checked })
                    }
                    className="accent-[#1D4ED8]"
                  />
                  Usar na vitrine
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingPhoto.usarEmOrcamentos}
                    onChange={(e) =>
                      setEditingPhoto({ ...editingPhoto, usarEmOrcamentos: e.target.checked })
                    }
                    className="accent-[#5B2FD8]"
                  />
                  Usar em orçamentos
                </label>
              </div>
            </div>

            <div className="flex flex-col gap-3 max-h-[21rem] overflow-y-auto pr-1">
              <div>
                <p className="text-[0.74rem] font-bold text-[#1E1B3A] mb-1.5">
                  Vincular a produtos
                </p>
                <div className="rounded-xl border border-[#ECEAF7] divide-y divide-[#F3F2FA] max-h-36 overflow-y-auto">
                  {catalogItems
                    .filter((i) => !i.excluidoEm && i.tipo !== 'servico')
                    .map((p) => {
                      const checked = editingPhoto.vinculadaProdutosIds.includes(p.id);
                      return (
                        <label
                          key={p.id}
                          className="flex items-center gap-2 px-2.5 py-1.5 text-[0.74rem] cursor-pointer hover:bg-[#FAF9FE]"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setEditingPhoto({
                                ...editingPhoto,
                                vinculadaProdutosIds: checked
                                  ? editingPhoto.vinculadaProdutosIds.filter((id) => id !== p.id)
                                  : [...editingPhoto.vinculadaProdutosIds, p.id],
                              })
                            }
                            className="accent-[#5B2FD8]"
                          />
                          <span className="truncate">{p.nome}</span>
                        </label>
                      );
                    })}
                </div>
              </div>

              <div>
                <p className="text-[0.74rem] font-bold text-[#1E1B3A] mb-1.5">Vincular a kits</p>
                <div className="flex flex-wrap gap-1.5">
                  {kits.map((k) => {
                    const checked = editingPhoto.vinculadaKitsIds.includes(k.id);
                    return (
                      <button
                        key={k.id}
                        type="button"
                        onClick={() =>
                          setEditingPhoto({
                            ...editingPhoto,
                            vinculadaKitsIds: checked
                              ? editingPhoto.vinculadaKitsIds.filter((id) => id !== k.id)
                              : [...editingPhoto.vinculadaKitsIds, k.id],
                          })
                        }
                        className={`px-2.5 py-1 rounded-lg text-[0.7rem] font-semibold border cursor-pointer ${
                          checked
                            ? 'bg-[#5B2FD8] text-white border-[#5B2FD8]'
                            : 'bg-white text-[#4B4968] border-[#DEDBF0]'
                        }`}
                      >
                        {k.nome}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-auto pt-2 flex justify-between items-center border-t border-[#F3F2FA]">
                <ZincStatusTag
                  label="Pasta de mídia (backup)"
                  bg="#E7F8EE"
                  color="#15803D"
                />
                <ZincButton
                  size="sm"
                  onClick={() => {
                    updatePhoto(editingPhoto.id, {
                      ...editingPhoto,
                      tags: tagsText
                        .split(',')
                        .map((t) => t.trim())
                        .filter(Boolean),
                    });
                    setEditingPhoto(null);
                    onNotify('Detalhes e vínculos da foto salvos!', 'success');
                  }}
                >
                  Salvar foto
                </ZincButton>
              </div>
            </div>
          </div>
        )}
      </ZincModal>
    </div>
  );
};
