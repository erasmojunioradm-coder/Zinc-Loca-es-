import { create } from 'zustand';
import { STORAGE_KEYS } from '../../config/storageKeys';
import {
  isPlainObject,
  registerStoreRehydrator,
  safeReadJson,
  safeWriteJson,
} from '../../shared/storage/safeLocalStorage';
import type { GalleryAlbum, GalleryPhoto, ThemeKit } from './types';
import { DEFAULT_ALBUMS, DEFAULT_GALLERY_PHOTOS, DEFAULT_KITS } from './defaults';
import { generateId, generateInternalCode } from '../../shared/utils/codes';

const STORAGE_KEY = STORAGE_KEYS.kitsGaleria;

interface PersistedState {
  kits: ThemeKit[];
  albums: GalleryAlbum[];
  photos: GalleryPhoto[];
}

function canUseStorage(): boolean {
  return typeof globalThis !== 'undefined' && typeof globalThis.localStorage !== 'undefined';
}

function loadState(): PersistedState {
  const res = safeReadJson(
    STORAGE_KEY,
    (val): val is Partial<PersistedState> =>
      isPlainObject(val) &&
      Array.isArray(val.kits) &&
      Array.isArray(val.albums) &&
      Array.isArray(val.photos)
  );
  if (res.status === 'corrupted') {
    return { kits: [], albums: [], photos: [] };
  }
  if (res.status === 'ok') {
    return {
      kits: res.value.kits ?? [],
      albums: res.value.albums ?? [],
      photos: res.value.photos ?? [],
    };
  }
  return {
    kits: DEFAULT_KITS,
    albums: DEFAULT_ALBUMS,
    photos: DEFAULT_GALLERY_PHOTOS,
  };
}

function saveState(state: PersistedState): void {
  safeWriteJson(STORAGE_KEY, state);
}

export function suggestNextKitCode(kits: ThemeKit[]): string {
  let max = 0;
  for (const k of kits) {
    if (k.codigo.startsWith('KIT-')) {
      const n = Number(k.codigo.split('-')[1]);
      if (Number.isInteger(n) && n > max) max = n;
    }
  }
  return generateInternalCode('KIT', max + 1).replace(/-0(\d{3})$/, '-$1');
}

export interface KitsGalleryState extends PersistedState {
  saveKit: (
    kit: Omit<ThemeKit, 'id' | 'criadoEm' | 'atualizadoEm' | 'demonstracao'> & {
      id?: string;
      demonstracao?: boolean;
    }
  ) => ThemeKit;
  duplicateKit: (id: string) => ThemeKit | null;
  deleteKit: (id: string) => void;
  toggleKitShowcase: (id: string) => void;

  saveAlbum: (
    album: Omit<GalleryAlbum, 'id' | 'criadoEm' | 'demonstracao'> & { id?: string }
  ) => GalleryAlbum;
  deleteAlbum: (id: string) => void;

  addPhotosToAlbum: (
    albumId: string,
    newPhotos: Array<{ nomeArquivo: string; dataUrl: string; legenda?: string }>
  ) => number;
  updatePhoto: (id: string, patch: Partial<GalleryPhoto>) => void;
  deletePhoto: (id: string) => void;
  reorderPhotoInAlbum: (albumId: string, fromPhotoId: string, toPhotoId: string) => void;
  resetDemoKitsGallery: () => void;
}

const initial = loadState();

export const useKitsGalleryStore = create<KitsGalleryState>((set, get) => ({
  kits: initial.kits,
  albums: initial.albums,
  photos: initial.photos,

  saveKit: (input) => {
    const now = new Date().toISOString();
    const existing = input.id ? get().kits.find((k) => k.id === input.id) : undefined;
    const saved: ThemeKit = {
      ...input,
      id: existing?.id ?? `kit-${generateId().slice(0, 8)}`,
      codigo: input.codigo.trim().toUpperCase() || suggestNextKitCode(get().kits),
      nome: input.nome.trim(),
      criadoEm: existing?.criadoEm ?? now,
      atualizadoEm: now,
      demonstracao: input.demonstracao ?? existing?.demonstracao ?? false,
    };
    set((state) => {
      const kits = existing
        ? state.kits.map((k) => (k.id === saved.id ? saved : k))
        : [saved, ...state.kits];
      saveState({ kits, albums: state.albums, photos: state.photos });
      return { kits };
    });
    return saved;
  },

  duplicateKit: (id) => {
    const orig = get().kits.find((k) => k.id === id);
    if (!orig) return null;
    const now = new Date().toISOString();
    const copy: ThemeKit = {
      ...orig,
      id: `kit-${generateId().slice(0, 8)}`,
      codigo: suggestNextKitCode(get().kits),
      nome: `${orig.nome} (Cópia)`,
      criadoEm: now,
      atualizadoEm: now,
      demonstracao: false,
    };
    set((state) => {
      const kits = [copy, ...state.kits];
      saveState({ kits, albums: state.albums, photos: state.photos });
      return { kits };
    });
    return copy;
  },

  deleteKit: (id) => {
    set((state) => {
      const kits = state.kits.filter((k) => k.id !== id);
      saveState({ kits, albums: state.albums, photos: state.photos });
      return { kits };
    });
  },

  toggleKitShowcase: (id) => {
    set((state) => {
      const kits = state.kits.map((k) =>
        k.id === id
          ? { ...k, mostrarNaVitrine: !k.mostrarNaVitrine, atualizadoEm: new Date().toISOString() }
          : k
      );
      saveState({ kits, albums: state.albums, photos: state.photos });
      return { kits };
    });
  },

  saveAlbum: (input) => {
    const existing = input.id ? get().albums.find((a) => a.id === input.id) : undefined;
    const saved: GalleryAlbum = {
      ...input,
      id: existing?.id ?? `alb-${generateId().slice(0, 8)}`,
      nome: input.nome.trim(),
      criadoEm: existing?.criadoEm ?? new Date().toISOString(),
      demonstracao: existing?.demonstracao ?? false,
    };
    set((state) => {
      const albums = existing
        ? state.albums.map((a) => (a.id === saved.id ? saved : a))
        : [saved, ...state.albums];
      saveState({ kits: state.kits, albums, photos: state.photos });
      return { albums };
    });
    return saved;
  },

  deleteAlbum: (id) => {
    set((state) => {
      const albums = state.albums.filter((a) => a.id !== id);
      const photos = state.photos.filter((p) => p.albumId !== id);
      saveState({ kits: state.kits, albums, photos });
      return { albums, photos };
    });
  },

  addPhotosToAlbum: (albumId, newPhotos) => {
    if (!newPhotos.length) return 0;
    const now = new Date().toISOString();
    const existingMax = get()
      .photos.filter((p) => p.albumId === albumId)
      .reduce((m, p) => Math.max(m, p.ordem), 0);

    const created: GalleryPhoto[] = newPhotos.map((p, idx) => ({
      id: `gal-${generateId().slice(0, 8)}`,
      albumId,
      nomeArquivo: p.nomeArquivo,
      dataUrl: p.dataUrl,
      legenda: p.legenda ?? p.nomeArquivo.replace(/\.[a-z0-9]{2,5}$/i, ''),
      tags: [],
      favorita: false,
      ordem: existingMax + idx + 1,
      vinculadaProdutosIds: [],
      vinculadaKitsIds: [],
      usarNaVitrine: false,
      usarEmOrcamentos: true,
      criadoEm: now,
    }));

    set((state) => {
      const photos = [...created, ...state.photos];
      saveState({ kits: state.kits, albums: state.albums, photos });
      return { photos };
    });
    return created.length;
  },

  updatePhoto: (id, patch) => {
    set((state) => {
      const photos = state.photos.map((p) => (p.id === id ? { ...p, ...patch } : p));
      saveState({ kits: state.kits, albums: state.albums, photos });
      return { photos };
    });
  },

  deletePhoto: (id) => {
    set((state) => {
      const photos = state.photos.filter((p) => p.id !== id);
      saveState({ kits: state.kits, albums: state.albums, photos });
      return { photos };
    });
  },

  reorderPhotoInAlbum: (albumId, fromPhotoId, toPhotoId) => {
    if (fromPhotoId === toPhotoId) return;
    set((state) => {
      const inAlbum = state.photos
        .filter((p) => p.albumId === albumId)
        .sort((a, b) => a.ordem - b.ordem);
      const fromIdx = inAlbum.findIndex((p) => p.id === fromPhotoId);
      const toIdx = inAlbum.findIndex((p) => p.id === toPhotoId);
      if (fromIdx < 0 || toIdx < 0) return {};

      const [moved] = inAlbum.splice(fromIdx, 1);
      inAlbum.splice(toIdx, 0, moved);
      const orderMap = new Map(inAlbum.map((p, idx) => [p.id, idx + 1]));

      const photos = state.photos.map((p) =>
        orderMap.has(p.id) ? { ...p, ordem: orderMap.get(p.id)! } : p
      );
      saveState({ kits: state.kits, albums: state.albums, photos });
      return { photos };
    });
  },

  resetDemoKitsGallery: () => {
    const fresh = {
      kits: DEFAULT_KITS,
      albums: DEFAULT_ALBUMS,
      photos: DEFAULT_GALLERY_PHOTOS,
    };
    saveState(fresh);
    set(fresh);
  },
}));

registerStoreRehydrator(STORAGE_KEY, () => {
  useKitsGalleryStore.setState(loadState());
});
