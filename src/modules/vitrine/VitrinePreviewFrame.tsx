import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  CalendarDays,
  Check,
  Copy,
  ExternalLink,
  Instagram,
  MapPin,
  MessageCircle,
  Minus,
  Plus,
  Search,
  Share2,
  ShoppingBag,
  Trash2,
  ZoomIn,
} from 'lucide-react';
import { formatBRL, type Cents } from '../../shared/utils/money';
import {
  AVAILABILITY_LABELS,
  buildWhatsAppOrderMessages,
  formatPublicPrice,
  lookupProductDateAvailability,
} from './vitrineEngine';
import type {
  PublicVitrineKit,
  PublicVitrineProduct,
  VitrineBudgetRequest,
  VitrineCartItem,
  VitrineSiteSnapshot,
} from './types';

type PreviewRoute =
  | { page: 'home' }
  | { page: 'categoria'; slug: string }
  | { page: 'produto'; slug: string }
  | { page: 'kits' }
  | { page: 'kit'; slug: string }
  | { page: 'galeria' }
  | { page: 'orcamento' }
  | { page: 'faq' }
  | { page: 'links' };

export const VitrinePreviewFrame: React.FC<{
  snapshot: VitrineSiteSnapshot;
  device: 'mobile' | 'desktop';
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ snapshot, device, onNotify }) => {
  const [route, setRoute] = useState<PreviewRoute>({ page: 'home' });
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedThemeFilter, setSelectedThemeFilter] = useState('');
  const [selectedColorFilter, setSelectedColorFilter] = useState('');
  const [selectedPhotoIdx, setSelectedPhotoIdx] = useState(0);
  const [zoomPhotoUrl, setZoomPhotoUrl] = useState<string | null>(null);
  const [fromInstagram, setFromInstagram] = useState(true);
  const [cart, setCart] = useState<VitrineCartItem[]>([]);
  const [copiedLink, setCopiedLink] = useState(false);

  const [form, setForm] = useState<VitrineBudgetRequest>({
    nome: '',
    whatsapp: '',
    dataEvento: '',
    dataRetirada: '',
    convidados: '',
    cidadeBairro: '',
    observacoes: '',
    fromInstagram: true,
  });

  const baseUrl = (
    snapshot.config.customDomain ||
    snapshot.config.publishedUrl ||
    'https://zinc-vitrine.pages.dev'
  ).replace(/\/$/, '');

  const currentPath = useMemo(() => {
    if (route.page === 'home') return '/';
    if (route.page === 'categoria') return `/categoria/${route.slug}`;
    if (route.page === 'produto') return `/produto/${route.slug}`;
    if (route.page === 'kit') return `/kit/${route.slug}`;
    return `/${route.page}`;
  }, [route]);

  const currentFullUrl = `${baseUrl}${currentPath}${fromInstagram ? '?origem=instagram' : ''}`;

  const addToCart = (item: Omit<VitrineCartItem, 'quantidade'>) => {
    setCart((prev) => {
      const idx = prev.findIndex((x) => x.id === item.id && x.kind === item.kind);
      if (idx >= 0) {
        return prev.map((x, i) => (i === idx ? { ...x, quantidade: x.quantidade + 1 } : x));
      }
      return [...prev, { ...item, quantidade: 1 }];
    });
    onNotify(`"${item.nome}" adicionado ao pedido de orçamento.`, 'success');
  };

  const updateCartQty = (id: string, kind: 'produto' | 'kit', delta: number) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.id === id && item.kind === kind
            ? { ...item, quantidade: item.quantidade + delta }
            : item
        )
        .filter((item) => item.quantidade > 0)
    );
  };

  const clearCart = () => setCart([]);

  const cartCount = cart.reduce((s, i) => s + i.quantidade, 0);

  const waOrder = useMemo(
    () =>
      buildWhatsAppOrderMessages({
        config: snapshot.config,
        cart,
        form: { ...form, fromInstagram },
        availability: snapshot.availability,
      }),
    [snapshot.config, cart, form, fromInstagram, snapshot.availability]
  );

  const handleCopyCurrentLink = async () => {
    try {
      await navigator.clipboard.writeText(currentFullUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
      onNotify(`Link copiado: ${currentFullUrl}`, 'success');
    } catch {
      onNotify(currentFullUrl, 'info');
    }
  };

  const allThemes = useMemo(() => {
    const set = new Set<string>();
    for (const p of snapshot.products) {
      for (const t of p.temas) set.add(t);
    }
    return Array.from(set);
  }, [snapshot.products]);

  const allColors = useMemo(() => {
    const set = new Set<string>();
    for (const p of snapshot.products) {
      for (const c of p.cores) set.add(c);
    }
    return Array.from(set);
  }, [snapshot.products]);

  const openProduct = (prod: PublicVitrineProduct) => {
    setSelectedPhotoIdx(0);
    setRoute({ page: 'produto', slug: prod.slug });
  };

  const openKit = (kit: PublicVitrineKit) => {
    setSelectedPhotoIdx(0);
    setRoute({ page: 'kit', slug: kit.slug });
  };

  const renderProductCard = (prod: PublicVitrineProduct) => {
    const avail = form.dataEvento
      ? lookupProductDateAvailability(snapshot.availability, prod.id, form.dataEvento)
      : null;
    return (
      <article
        key={prod.id}
        className="group bg-white border border-[#DCE3F2] rounded-2xl overflow-hidden flex flex-col transition-transform duration-200 hover:-translate-y-0.5"
      >
        <button
          type="button"
          onClick={() => openProduct(prod)}
          className="relative aspect-[4/3] w-full bg-[#F5F4FA] overflow-hidden text-left cursor-pointer"
        >
          <img
            src={prod.fotos[0]}
            alt={prod.nome}
            loading="lazy"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </button>
        <div className="p-3 flex-1 flex flex-col justify-between gap-2">
          <div>
            <p className="text-[0.68rem] uppercase tracking-wider text-[#526082] truncate">
              {prod.categoriaNome}
              {prod.novidade ? ' · Novidade' : prod.featured ? ' · Destaque' : ''}
            </p>
            <button
              type="button"
              onClick={() => openProduct(prod)}
              className="text-[0.86rem] font-semibold text-[#0E1A3B] text-left hover:text-[#163BB8] line-clamp-2 mt-0.5 cursor-pointer"
            >
              {prod.nome}
            </button>
            {avail && (
              <p
                className="text-[0.7rem] font-semibold mt-1"
                style={{ color: AVAILABILITY_LABELS[avail].color }}
              >
                {AVAILABILITY_LABELS[avail].label}
              </p>
            )}
          </div>
          <div className="flex items-center justify-between gap-2 pt-1">
            <span className="text-[0.84rem] font-bold text-[#0E1A3B] tabular-nums">
              {formatPublicPrice(prod.priceMode, prod.valorLocacaoCents)}
            </span>
            <button
              type="button"
              onClick={() =>
                addToCart({
                  kind: 'produto',
                  id: prod.id,
                  slug: prod.slug,
                  nome: prod.nome,
                  priceMode: prod.priceMode,
                  unitCents: prod.priceMode === 'sob_consulta' ? 0 : prod.valorLocacaoCents,
                  fotoUrl: prod.fotos[0],
                })
              }
              className="px-2.5 py-1.5 min-h-[36px] rounded-lg text-[0.74rem] font-semibold text-white cursor-pointer whitespace-nowrap"
              style={{ backgroundColor: snapshot.config.primaryColor }}
            >
              + Orçamento
            </button>
          </div>
        </div>
      </article>
    );
  };

  const isMobile = device === 'mobile';
  const activeProduct =
    route.page === 'produto'
      ? snapshot.products.find((p) => p.slug === route.slug) ?? snapshot.products[0]
      : null;
  const activeKit =
    route.page === 'kit'
      ? snapshot.kits.find((k) => k.slug === route.slug) ?? snapshot.kits[0]
      : null;
  const activeCategory =
    route.page === 'categoria'
      ? snapshot.categories.find((c) => c.slug === route.slug) ?? snapshot.categories[0]
      : null;

  return (
    <div className="w-full h-full flex flex-col items-center justify-start gap-2.5 overflow-hidden">
      {/* Barra superior da simulação: endereço curto + modo Instagram */}
      <div className="w-full flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-white border border-[#DCE3F2] rounded-xl text-[0.74rem] shrink-0">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <span className="font-semibold text-[#526082] shrink-0">URL curta:</span>
          <code className="px-2 py-0.5 rounded bg-[#F3F6FC] border border-[#DCE3F2] text-[#0E1A3B] truncate">
            {currentFullUrl}
          </code>
          <button
            type="button"
            onClick={handleCopyCurrentLink}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[#CED8EC] hover:bg-[#F1F5FC] text-[#0E1A3B] font-semibold cursor-pointer shrink-0"
          >
            {copiedLink ? <Check className="w-3 h-3 text-[#15803D]" /> : <Copy className="w-3 h-3" />}
            Copiar
          </button>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <label className="inline-flex items-center gap-1.5 cursor-pointer text-[#2E3D66]">
            <input
              type="checkbox"
              checked={fromInstagram}
              onChange={(e) => setFromInstagram(e.target.checked)}
              className="accent-[#163BB8]"
            />
            <span>Simular clique via Instagram (?origem=instagram)</span>
          </label>
          <button
            type="button"
            onClick={() => setRoute({ page: 'links' })}
            className="px-2.5 py-1 rounded-lg bg-[#E8EEFC] text-[#163BB8] font-semibold cursor-pointer"
          >
            Página Links (Bio)
          </button>
        </div>
      </div>

      {/* Container da vitrine (Celular 390px ou Computador 100%) */}
      <div
        className={`flex-1 min-h-0 flex flex-col bg-[#F5F8FE] border border-[#D9D5EC] overflow-hidden relative ${
          isMobile
            ? 'w-[390px] max-w-full rounded-[28px] shadow-xl border-[6px] border-[#0E1A3B]'
            : 'w-full rounded-2xl shadow-sm'
        }`}
      >
        {/* Top bar (3 zones, single-line) */}
        <header className="bg-white/95 backdrop-blur border-b border-[#DCE3F2] px-4 h-14 flex items-center justify-between gap-4 shrink-0">
          <button
            type="button"
            onClick={() => setRoute({ page: 'home' })}
            className="text-[0.98rem] font-extrabold text-[#0E1A3B] whitespace-nowrap shrink-0 cursor-pointer"
          >
            {snapshot.config.logoText || snapshot.config.siteTitle}
          </button>

          {!isMobile && (
            <nav className="flex items-center gap-5 text-[0.82rem] font-medium text-[#526082]">
              <button
                type="button"
                onClick={() => setRoute({ page: 'home' })}
                className="hover:text-[#0E1A3B] whitespace-nowrap shrink-0 cursor-pointer"
              >
                Início
              </button>
              <button
                type="button"
                onClick={() => setRoute({ page: 'kits' })}
                className="hover:text-[#0E1A3B] whitespace-nowrap shrink-0 cursor-pointer"
              >
                Kits
              </button>
              <button
                type="button"
                onClick={() => setRoute({ page: 'galeria' })}
                className="hover:text-[#0E1A3B] whitespace-nowrap shrink-0 cursor-pointer"
              >
                Galeria
              </button>
              <button
                type="button"
                onClick={() => setRoute({ page: 'faq' })}
                className="hover:text-[#0E1A3B] whitespace-nowrap shrink-0 cursor-pointer"
              >
                Dúvidas
              </button>
            </nav>
          )}

          <button
            type="button"
            onClick={() => setRoute({ page: 'orcamento' })}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-xl text-white text-[0.78rem] font-bold whitespace-nowrap shrink-0 cursor-pointer"
            style={{ backgroundColor: snapshot.config.primaryColor }}
          >
            <ShoppingBag className="w-3.5 h-3.5" />
            <span>{cartCount}</span>
          </button>
        </header>

        {/* Área rolável interna do visitante */}
        <div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 pb-20 space-y-5">
          {/* Sub-menu rápido no modo celular */}
          {isMobile && route.page !== 'links' && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {[
                { label: 'Início', p: { page: 'home' } as PreviewRoute },
                { label: 'Kits', p: { page: 'kits' } as PreviewRoute },
                { label: 'Galeria', p: { page: 'galeria' } as PreviewRoute },
                { label: 'Dúvidas', p: { page: 'faq' } as PreviewRoute },
                { label: 'Bio Links', p: { page: 'links' } as PreviewRoute },
              ].map((tab) => (
                <button
                  key={tab.label}
                  type="button"
                  onClick={() => setRoute(tab.p)}
                  className={`px-3 py-1.5 min-h-[36px] rounded-lg text-[0.74rem] font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                    route.page === tab.p.page
                      ? 'bg-[#0E1A3B] text-white'
                      : 'bg-white border border-[#DCE3F2] text-[#2E3D66]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          )}

          {/* ---------- PÁGINA INICIAL ---------- */}
          {route.page === 'home' && (
            <>
              {/* Hero */}
              <section
                className={`bg-white border border-[#DCE3F2] rounded-2xl overflow-hidden grid ${
                  isMobile ? 'grid-cols-1' : 'grid-cols-12 items-stretch'
                }`}
              >
                <div
                  className={`${
                    isMobile ? 'p-4' : 'col-span-6 p-6 flex flex-col justify-center'
                  }`}
                >
                  <p className="text-[0.72rem] font-semibold uppercase tracking-wider text-[#526082]">
                    {snapshot.config.siteTitle} · Atualizado {snapshot.availability.generatedAtLabel}
                  </p>
                  <h2 className="text-[1.4rem] font-extrabold text-[#0E1A3B] leading-tight mt-1 text-balance">
                    {snapshot.config.bannerTitle}
                  </h2>
                  <p className="text-[0.84rem] text-[#2E3D66] mt-2 leading-relaxed">
                    {snapshot.config.bannerSubtitle}
                  </p>
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setRoute({ page: 'orcamento' })}
                      className="px-4 py-2.5 min-h-[44px] rounded-xl text-white text-[0.82rem] font-bold cursor-pointer"
                      style={{ backgroundColor: snapshot.config.primaryColor }}
                    >
                      Pedir orçamento
                    </button>
                    <button
                      type="button"
                      onClick={() => setRoute({ page: 'kits' })}
                      className="px-4 py-2.5 min-h-[44px] rounded-xl border border-[#CED8EC] bg-white text-[#0E1A3B] text-[0.82rem] font-semibold cursor-pointer"
                    >
                      Ver kits por tema
                    </button>
                  </div>
                </div>
                <div className={isMobile ? 'h-44' : 'col-span-6 min-h-[240px]'}>
                  <img
                    src={snapshot.config.bannerImageUrl}
                    alt={snapshot.config.siteTitle}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
              </section>

              {/* Seletor rápido de data + Categorias */}
              <section className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 bg-white border border-[#DCE3F2] rounded-xl p-3">
                  <div className="flex items-center gap-2 text-[0.78rem] font-semibold text-[#0E1A3B]">
                    <CalendarDays className="w-4 h-4 text-[#163BB8]" />
                    <span>Data da sua festa (ver disponibilidade):</span>
                  </div>
                  <input
                    type="date"
                    aria-label="Data da festa na vitrine"
                    value={form.dataEvento}
                    onChange={(e) => setForm((f) => ({ ...f, dataEvento: e.target.value }))}
                    className="px-3 py-1.5 min-h-[40px] rounded-lg border border-[#CED8EC] text-[0.8rem] text-[#0E1A3B]"
                  />
                </div>

                <div className="flex items-center gap-2 overflow-x-auto pb-1">
                  {snapshot.categories.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setRoute({ page: 'categoria', slug: cat.slug })}
                      className="px-3.5 py-2 min-h-[40px] rounded-xl bg-white border border-[#DCE3F2] hover:border-[#163BB8] text-[0.78rem] font-semibold text-[#0E1A3B] whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {cat.nome} ({cat.count})
                    </button>
                  ))}
                </div>
              </section>

              {/* Destaques & Novidades */}
              <section className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-[1rem] font-bold text-[#0E1A3B]">
                    Mais pedidos e novidades
                  </h3>
                  {snapshot.categories[0] && (
                    <button
                      type="button"
                      onClick={() =>
                        setRoute({ page: 'categoria', slug: snapshot.categories[0].slug })
                      }
                      className="text-[0.76rem] font-semibold text-[#163BB8] cursor-pointer"
                    >
                      Explorar tudo →
                    </button>
                  )}
                </div>
                <div
                  className={`grid gap-3 ${
                    isMobile ? 'grid-cols-2' : 'grid-cols-3'
                  }`}
                >
                  {snapshot.products.slice(0, 6).map(renderProductCard)}
                </div>
              </section>

              {/* Como funciona + Rodapé institucional */}
              <section className="bg-white border border-[#DCE3F2] rounded-2xl p-4 space-y-2">
                <h3 className="text-[0.94rem] font-bold text-[#0E1A3B]">
                  Como funciona em 3 passos
                </h3>
                <div
                  className={`grid gap-3 text-[0.78rem] text-[#2E3D66] ${
                    isMobile ? 'grid-cols-1' : 'grid-cols-3'
                  }`}
                >
                  <div>
                    <strong className="text-[#0E1A3B]">1. Escolha</strong> — Navegue por categorias ou kits e adicione ao orçamento.
                  </div>
                  <div>
                    <strong className="text-[#0E1A3B]">2. Peça no WhatsApp</strong> — Informe data e local em 1 clique.
                  </div>
                  <div>
                    <strong className="text-[#0E1A3B]">3. Confirmação</strong> — Validamos o estoque e enviamos o contrato oficial.
                  </div>
                </div>
                <div className="pt-2 border-t border-[#DCE3F2] flex flex-wrap items-center gap-3 text-[0.74rem] text-[#526082]">
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5" /> {snapshot.config.address}
                  </span>
                  <span>· {snapshot.config.openingHours}</span>
                  {snapshot.config.instagramHandle && (
                    <span className="inline-flex items-center gap-1">
                      <Instagram className="w-3.5 h-3.5" /> {snapshot.config.instagramHandle}
                    </span>
                  )}
                </div>
              </section>
            </>
          )}

          {/* ---------- PÁGINA CATEGORIA ---------- */}
          {route.page === 'categoria' && activeCategory && (
            <section className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setRoute({ page: 'home' })}
                  className="inline-flex items-center gap-1 text-[0.78rem] font-semibold text-[#163BB8] cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" /> Voltar
                </button>
                <span className="text-[0.76rem] text-[#526082]">
                  {activeCategory.nome}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#7C88A8] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Buscar peça..."
                    className="w-full pl-8 pr-3 py-2 min-h-[40px] rounded-xl border border-[#CED8EC] bg-white text-[0.8rem]"
                  />
                </div>
                <select
                  value={selectedThemeFilter}
                  onChange={(e) => setSelectedThemeFilter(e.target.value)}
                  className="px-3 py-2 min-h-[40px] rounded-xl border border-[#CED8EC] bg-white text-[0.8rem]"
                >
                  <option value="">Todos os temas</option>
                  {allThemes.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
                <select
                  value={selectedColorFilter}
                  onChange={(e) => setSelectedColorFilter(e.target.value)}
                  className="px-3 py-2 min-h-[40px] rounded-xl border border-[#CED8EC] bg-white text-[0.8rem]"
                >
                  <option value="">Todas as cores</option>
                  {allColors.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className={`grid gap-3 ${isMobile ? 'grid-cols-2' : 'grid-cols-3'}`}>
                {snapshot.products
                  .filter((p) => {
                    if (p.categoriaId !== activeCategory.id) return false;
                    if (searchQuery && !p.nome.toLowerCase().includes(searchQuery.toLowerCase())) {
                      return false;
                    }
                    if (selectedThemeFilter && !p.temas.includes(selectedThemeFilter)) return false;
                    if (selectedColorFilter && !p.cores.includes(selectedColorFilter)) return false;
                    return true;
                  })
                  .map(renderProductCard)}
              </div>
            </section>
          )}

          {/* ---------- PÁGINA PRODUTO ---------- */}
          {route.page === 'produto' && activeProduct && (
            <section className="space-y-4">
              <button
                type="button"
                onClick={() =>
                  setRoute({ page: 'categoria', slug: activeProduct.categoriaSlug })
                }
                className="inline-flex items-center gap-1 text-[0.78rem] font-semibold text-[#163BB8] cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" /> {activeProduct.categoriaNome}
              </button>

              <div
                className={`grid gap-4 ${
                  isMobile ? 'grid-cols-1' : 'grid-cols-12 items-start'
                }`}
              >
                <div className={isMobile ? '' : 'col-span-6 space-y-2'}>
                  <div className="relative aspect-[4/3] bg-white border border-[#DCE3F2] rounded-2xl overflow-hidden">
                    <img
                      src={activeProduct.fotos[selectedPhotoIdx] ?? activeProduct.fotos[0]}
                      alt={activeProduct.nome}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setZoomPhotoUrl(
                          activeProduct.fotos[selectedPhotoIdx] ?? activeProduct.fotos[0]
                        )
                      }
                      aria-label="Ampliar foto"
                      className="absolute bottom-3 right-3 p-2 rounded-full bg-white/90 border border-[#DCE3F2] text-[#0E1A3B] cursor-pointer"
                    >
                      <ZoomIn className="w-4 h-4" />
                    </button>
                  </div>
                  {activeProduct.fotos.length > 1 && (
                    <div className="flex gap-2 overflow-x-auto pt-1">
                      {activeProduct.fotos.map((url, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setSelectedPhotoIdx(idx)}
                          className={`w-16 h-12 rounded-lg overflow-hidden border-2 cursor-pointer shrink-0 ${
                            idx === selectedPhotoIdx ? 'border-[#163BB8]' : 'border-transparent'
                          }`}
                        >
                          <img src={url} alt="" className="w-full h-full object-cover" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div
                  className={`${
                    isMobile ? '' : 'col-span-6'
                  } bg-white border border-[#DCE3F2] rounded-2xl p-4 space-y-3`}
                >
                  <p className="text-[0.72rem] font-semibold uppercase tracking-wider text-[#526082]">
                    {activeProduct.categoriaNome} · {activeProduct.medidas}
                  </p>
                  <h2 className="text-[1.25rem] font-extrabold text-[#0E1A3B]">
                    {activeProduct.nome}
                  </h2>
                  <p className="text-[0.84rem] text-[#2E3D66] leading-relaxed">
                    {activeProduct.descricao}
                  </p>
                  <p className="text-[1.2rem] font-extrabold text-[#163BB8] tabular-nums">
                    {formatPublicPrice(activeProduct.priceMode, activeProduct.valorLocacaoCents)}
                  </p>

                  <div className="p-2.5 rounded-xl bg-[#F5F8FE] border border-[#DCE3F2] space-y-1.5">
                    <label className="text-[0.74rem] font-semibold text-[#2E3D66] block">
                      Consultar disponibilidade aproximada para sua data:
                    </label>
                    <input
                      type="date"
                      value={form.dataEvento}
                      onChange={(e) => setForm((f) => ({ ...f, dataEvento: e.target.value }))}
                      className="w-full px-3 py-1.5 min-h-[40px] rounded-lg border border-[#CED8EC] bg-white text-[0.8rem]"
                    />
                    {(() => {
                      const st = lookupProductDateAvailability(
                        snapshot.availability,
                        activeProduct.id,
                        form.dataEvento
                      );
                      return (
                        <p
                          className="text-[0.76rem] font-semibold"
                          style={{ color: AVAILABILITY_LABELS[st].color }}
                        >
                          {AVAILABILITY_LABELS[st].label} · {snapshot.availability.disclaimer}
                        </p>
                      );
                    })()}
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        addToCart({
                          kind: 'produto',
                          id: activeProduct.id,
                          slug: activeProduct.slug,
                          nome: activeProduct.nome,
                          priceMode: activeProduct.priceMode,
                          unitCents:
                            activeProduct.priceMode === 'sob_consulta'
                              ? 0
                              : activeProduct.valorLocacaoCents,
                          fotoUrl: activeProduct.fotos[0],
                        })
                      }
                      className="flex-1 min-h-[44px] px-4 py-2 rounded-xl text-white text-[0.84rem] font-bold cursor-pointer"
                      style={{ backgroundColor: snapshot.config.primaryColor }}
                    >
                      Adicionar ao orçamento
                    </button>
                    <button
                      type="button"
                      onClick={handleCopyCurrentLink}
                      className="min-h-[44px] px-3 py-2 rounded-xl border border-[#CED8EC] bg-white text-[#0E1A3B] text-[0.8rem] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Share2 className="w-4 h-4" /> Compartilhar
                    </button>
                  </div>
                </div>
              </div>
            </section>
          )}

          {/* ---------- PÁGINA KITS ---------- */}
          {route.page === 'kits' && (
            <section className="space-y-3">
              <h2 className="text-[1.1rem] font-bold text-[#0E1A3B]">Kits por Tema</h2>
              <div className={`grid gap-3 ${isMobile ? 'grid-cols-1' : 'grid-cols-2'}`}>
                {snapshot.kits.map((kit) => (
                  <article
                    key={kit.id}
                    className="bg-white border border-[#DCE3F2] rounded-2xl overflow-hidden flex flex-col"
                  >
                    <div className="aspect-[16/9] bg-[#F5F4FA]">
                      <img
                        src={kit.fotos[0]}
                        alt={kit.nome}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="p-3.5 space-y-1.5">
                      <p className="text-[0.7rem] uppercase tracking-wider text-[#526082]">
                        {kit.tema} · Até {kit.capacidadePessoas} convidados
                      </p>
                      <h3 className="text-[0.95rem] font-bold text-[#0E1A3B]">{kit.nome}</h3>
                      {kit.economiaCents > 0 && (
                        <p className="text-[0.74rem] font-semibold text-[#15803D]">
                          Economia de {formatBRL(kit.economiaCents)} no combo
                        </p>
                      )}
                      <div className="flex items-center justify-between pt-2">
                        <span className="text-[0.95rem] font-extrabold text-[#163BB8] tabular-nums">
                          {formatPublicPrice(kit.priceMode, kit.precoKitCents)}
                        </span>
                        <button
                          type="button"
                          onClick={() => openKit(kit)}
                          className="px-3.5 py-2 min-h-[40px] rounded-xl text-white text-[0.78rem] font-semibold cursor-pointer"
                          style={{ backgroundColor: snapshot.config.primaryColor }}
                        >
                          Ver itens do kit
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}

          {/* ---------- DETALHE DO KIT ---------- */}
          {route.page === 'kit' && activeKit && (
            <section className="space-y-3">
              <button
                type="button"
                onClick={() => setRoute({ page: 'kits' })}
                className="inline-flex items-center gap-1 text-[0.78rem] font-semibold text-[#163BB8] cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" /> Voltar aos kits
              </button>
              <div className="bg-white border border-[#DCE3F2] rounded-2xl p-4 space-y-3">
                <img
                  src={activeKit.fotos[0]}
                  alt={activeKit.nome}
                  className="w-full h-48 object-cover rounded-xl"
                />
                <h2 className="text-[1.15rem] font-extrabold text-[#0E1A3B]">
                  {activeKit.nome}
                </h2>
                <p className="text-[0.82rem] text-[#2E3D66]">{activeKit.descricao}</p>
                <div className="p-3 rounded-xl bg-[#F5F8FE] border border-[#DCE3F2]">
                  <p className="text-[0.74rem] font-bold text-[#0E1A3B] mb-1.5">
                    Itens inclusos neste kit:
                  </p>
                  <ul className="space-y-1 text-[0.78rem] text-[#2E3D66]">
                    {activeKit.itensNomes.map((it, idx) => (
                      <li key={idx}>
                        • {it.quantidade}x {it.nome}
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="flex items-center justify-between pt-2">
                  <div>
                    <p className="text-[1.1rem] font-extrabold text-[#163BB8] tabular-nums">
                      {formatPublicPrice(activeKit.priceMode, activeKit.precoKitCents)}
                    </p>
                    {activeKit.economiaCents > 0 && (
                      <p className="text-[0.72rem] text-[#15803D] font-semibold">
                        Economia de {formatBRL(activeKit.economiaCents)}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      addToCart({
                        kind: 'kit',
                        id: activeKit.id,
                        slug: activeKit.slug,
                        nome: activeKit.nome,
                        priceMode: activeKit.priceMode,
                        unitCents:
                          activeKit.priceMode === 'sob_consulta' ? 0 : activeKit.precoKitCents,
                        fotoUrl: activeKit.fotos[0],
                      })
                    }
                    className="px-4 py-2.5 min-h-[44px] rounded-xl text-white text-[0.82rem] font-bold cursor-pointer"
                    style={{ backgroundColor: snapshot.config.primaryColor }}
                  >
                    Adicionar kit ao orçamento
                  </button>
                </div>
              </div>
            </section>
          )}

          {/* ---------- GALERIA ---------- */}
          {route.page === 'galeria' && (
            <section className="space-y-3">
              <h2 className="text-[1.1rem] font-bold text-[#0E1A3B]">
                Montagens realizadas
              </h2>
              <div className={`grid gap-3 ${isMobile ? 'grid-cols-1' : 'grid-cols-2'}`}>
                {snapshot.gallery.map((album) => (
                  <article
                    key={album.id}
                    className="bg-white border border-[#DCE3F2] rounded-2xl overflow-hidden"
                  >
                    <img
                      src={album.fotos[0]?.url}
                      alt={album.nome}
                      className="w-full h-44 object-cover"
                    />
                    <div className="p-3.5">
                      <p className="text-[0.7rem] text-[#526082] uppercase">{album.tema}</p>
                      <h3 className="text-[0.94rem] font-bold text-[#0E1A3B]">{album.nome}</h3>
                      <p className="text-[0.78rem] text-[#2E3D66] mt-1">{album.descricao}</p>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          )}

          {/* ---------- ORÇAMENTO (CARRINHO) ---------- */}
          {route.page === 'orcamento' && (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-[1.1rem] font-bold text-[#0E1A3B]">
                  Pedido de orçamento
                </h2>
                {cart.length > 0 && (
                  <button
                    type="button"
                    onClick={clearCart}
                    className="text-[0.74rem] font-semibold text-[#DC2626] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Limpar lista
                  </button>
                )}
              </div>

              <p className="text-[0.76rem] text-[#2E3D66] bg-white border border-[#DCE3F2] rounded-xl px-3 py-2">
                Isto é um pedido de orçamento, sem pagamento. Responderemos em breve.
              </p>

              {cart.length === 0 ? (
                <div className="bg-white border border-[#DCE3F2] rounded-2xl p-6 text-center space-y-2">
                  <p className="text-[0.86rem] font-semibold text-[#0E1A3B]">
                    Sua lista de orçamento está vazia
                  </p>
                  <p className="text-[0.78rem] text-[#526082]">
                    Escolha peças ou kits no catálogo para montar seu pedido.
                  </p>
                  <button
                    type="button"
                    onClick={() => setRoute({ page: 'home' })}
                    className="px-4 py-2 min-h-[42px] rounded-xl text-white text-[0.8rem] font-semibold cursor-pointer"
                    style={{ backgroundColor: snapshot.config.primaryColor }}
                  >
                    Ver catálogo
                  </button>
                </div>
              ) : (
                <>
                  <div className="space-y-2">
                    {cart.map((item) => {
                      const avail =
                        item.kind === 'produto' && form.dataEvento
                          ? lookupProductDateAvailability(
                              snapshot.availability,
                              item.id,
                              form.dataEvento
                            )
                          : null;
                      const prodRef =
                        item.kind === 'produto'
                          ? snapshot.products.find((p) => p.id === item.id)
                          : null;
                      const similarProd =
                        avail === 'indisponivel' && prodRef?.similaresSlugs[0]
                          ? snapshot.products.find((p) => p.slug === prodRef.similaresSlugs[0])
                          : null;

                      return (
                        <div
                          key={`${item.kind}-${item.id}`}
                          className="bg-white border border-[#DCE3F2] rounded-xl p-3 flex flex-col gap-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-[0.84rem] font-bold text-[#0E1A3B] truncate">
                                {item.nome}
                              </p>
                              <p className="text-[0.74rem] text-[#526082] tabular-nums">
                                {formatPublicPrice(item.priceMode, item.unitCents)}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                aria-label="Diminuir quantidade"
                                onClick={() => updateCartQty(item.id, item.kind, -1)}
                                className="w-9 h-9 rounded-lg border border-[#CED8EC] flex items-center justify-center cursor-pointer"
                              >
                                <Minus className="w-3.5 h-3.5" />
                              </button>
                              <span className="w-7 text-center font-bold text-[0.84rem] tabular-nums">
                                {item.quantidade}
                              </span>
                              <button
                                type="button"
                                aria-label="Aumentar quantidade"
                                onClick={() => updateCartQty(item.id, item.kind, 1)}
                                className="w-9 h-9 rounded-lg border border-[#CED8EC] flex items-center justify-center cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {avail && (
                            <p
                              className="text-[0.72rem] font-semibold"
                              style={{ color: AVAILABILITY_LABELS[avail].color }}
                            >
                              {AVAILABILITY_LABELS[avail].label}
                              {similarProd && (
                                <button
                                  type="button"
                                  onClick={() => openProduct(similarProd)}
                                  className="ml-2 underline text-[#163BB8] cursor-pointer"
                                >
                                  Ver similar disponível: {similarProd.nome}
                                </button>
                              )}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Dados do visitante para enviar o pedido no WhatsApp */}
                  <div className="bg-white border border-[#DCE3F2] rounded-2xl p-3.5 space-y-2.5">
                    <div className={`grid gap-2 ${isMobile ? 'grid-cols-1' : 'grid-cols-2'}`}>
                      <input
                        type="text"
                        placeholder="Seu nome *"
                        value={form.nome}
                        onChange={(e) => setForm((f) => ({ ...f, nome: e.target.value }))}
                        className="px-3 py-2 min-h-[42px] rounded-xl border border-[#CED8EC] text-[0.8rem]"
                      />
                      <input
                        type="text"
                        placeholder="Seu WhatsApp *"
                        value={form.whatsapp}
                        onChange={(e) => setForm((f) => ({ ...f, whatsapp: e.target.value }))}
                        className="px-3 py-2 min-h-[42px] rounded-xl border border-[#CED8EC] text-[0.8rem]"
                      />
                      <label className="text-[0.72rem] font-semibold text-[#526082]">
                        Data do evento
                        <input
                          type="date"
                          value={form.dataEvento}
                          onChange={(e) => setForm((f) => ({ ...f, dataEvento: e.target.value }))}
                          className="mt-1 w-full px-3 py-2 min-h-[42px] rounded-xl border border-[#CED8EC] text-[0.8rem] text-[#0E1A3B]"
                        />
                      </label>
                      <label className="text-[0.72rem] font-semibold text-[#526082]">
                        Data desejada de retirada
                        <input
                          type="date"
                          value={form.dataRetirada}
                          onChange={(e) =>
                            setForm((f) => ({ ...f, dataRetirada: e.target.value }))
                          }
                          className="mt-1 w-full px-3 py-2 min-h-[42px] rounded-xl border border-[#CED8EC] text-[0.8rem] text-[#0E1A3B]"
                        />
                      </label>
                      <input
                        type="text"
                        placeholder="Nº de convidados"
                        value={form.convidados}
                        onChange={(e) => setForm((f) => ({ ...f, convidados: e.target.value }))}
                        className="px-3 py-2 min-h-[42px] rounded-xl border border-[#CED8EC] text-[0.8rem]"
                      />
                      <input
                        type="text"
                        placeholder="Cidade / Bairro"
                        value={form.cidadeBairro}
                        onChange={(e) => setForm((f) => ({ ...f, cidadeBairro: e.target.value }))}
                        className="px-3 py-2 min-h-[42px] rounded-xl border border-[#CED8EC] text-[0.8rem]"
                      />
                    </div>
                    <textarea
                      rows={2}
                      placeholder="Observações (horário, escadas, entrega ou retirada...)"
                      value={form.observacoes}
                      onChange={(e) => setForm((f) => ({ ...f, observacoes: e.target.value }))}
                      className="w-full px-3 py-2 rounded-xl border border-[#CED8EC] text-[0.8rem]"
                    />

                    <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
                      <div className="text-[0.78rem]">
                        <span className="text-[#526082]">Estimativa inicial: </span>
                        <strong className="text-[#0E1A3B] tabular-nums">
                          {formatBRL(waOrder.estimatedTotalCents)}
                        </strong>
                        {waOrder.hasConsultOnly && (
                          <span className="text-[#526082]"> (+ sob consulta)</span>
                        )}
                      </div>

                      <a
                        href={waOrder.primaryUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-[#15803D] hover:bg-[#166534] text-white text-[0.82rem] font-bold"
                      >
                        <MessageCircle className="w-4 h-4" />
                        Enviar pedido no WhatsApp
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </div>
                </>
              )}
            </section>
          )}

          {/* ---------- FAQ / SOBRE ---------- */}
          {route.page === 'faq' && (
            <section className="space-y-3">
              <div className="bg-white border border-[#DCE3F2] rounded-2xl p-4 space-y-1.5">
                <h2 className="text-[1.05rem] font-bold text-[#0E1A3B]">
                  Sobre a {snapshot.config.siteTitle}
                </h2>
                <p className="text-[0.82rem] text-[#2E3D66] leading-relaxed">
                  {snapshot.config.aboutText}
                </p>
                <p className="text-[0.76rem] text-[#526082]">
                  {snapshot.config.address} · {snapshot.config.openingHours}
                </p>
              </div>

              <div className="space-y-2">
                {snapshot.config.faqs.map((faq) => (
                  <details
                    key={faq.id}
                    className="bg-white border border-[#DCE3F2] rounded-xl p-3.5"
                  >
                    <summary className="text-[0.84rem] font-bold text-[#0E1A3B] cursor-pointer">
                      {faq.pergunta}
                    </summary>
                    <p className="text-[0.8rem] text-[#2E3D66] mt-2 leading-relaxed">
                      {faq.resposta}
                    </p>
                  </details>
                ))}
              </div>
            </section>
          )}

          {/* ---------- PÁGINA LINKS (ESTILO LINKTREE PARA BIO DO INSTAGRAM) ---------- */}
          {route.page === 'links' && (
            <section className="max-w-sm mx-auto py-3 space-y-3 text-center">
              <div
                className="w-16 h-16 rounded-2xl mx-auto flex items-center justify-center text-[#DFBC72] font-extrabold text-[1.4rem]"
                style={{ backgroundColor: snapshot.config.primaryColor }}
              >
                {snapshot.config.logoText.slice(0, 1) || snapshot.config.siteTitle.slice(0, 1) || 'S'}
              </div>
              <div>
                <h2 className="text-[1.1rem] font-extrabold text-[#0E1A3B]">
                  {snapshot.config.siteTitle}
                </h2>
                <p className="text-[0.78rem] text-[#526082] mt-0.5">
                  {[snapshot.config.instagramHandle, snapshot.config.tagline].filter(Boolean).join(' · ')}
                </p>
              </div>

              <div className="space-y-2 text-left pt-2">
                {snapshot.config.linkTreeButtons.map((btn) => (
                  <button
                    key={btn.id}
                    type="button"
                    onClick={() => {
                      if (btn.targetPath.includes('/kits')) setRoute({ page: 'kits' });
                      else if (btn.targetPath.includes('/orcamento'))
                        setRoute({ page: 'orcamento' });
                      else if (btn.targetPath.includes('/galeria'))
                        setRoute({ page: 'galeria' });
                      else if (btn.targetPath.includes('/faq')) setRoute({ page: 'faq' });
                      else setRoute({ page: 'home' });
                    }}
                    className={`w-full p-3.5 min-h-[54px] rounded-2xl border transition-colors text-left cursor-pointer ${
                      btn.highlight
                        ? 'text-white border-transparent'
                        : 'bg-white border-[#DCE3F2] hover:border-[#163BB8] text-[#0E1A3B]'
                    }`}
                    style={
                      btn.highlight
                        ? { backgroundColor: snapshot.config.primaryColor }
                        : undefined
                    }
                  >
                    <div className="text-[0.86rem] font-bold">{btn.label}</div>
                    <div
                      className={`text-[0.74rem] ${
                        btn.highlight ? 'text-white/80' : 'text-[#526082]'
                      }`}
                    >
                      {btn.subtitle}
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* Barra fixa inferior (<= 15% altura) para pedir orçamento no WhatsApp */}
        <div className="absolute left-0 right-0 bottom-0 bg-white/95 backdrop-blur border-t border-[#DCE3F2] px-3.5 py-2 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[0.72rem] font-bold text-[#0E1A3B] truncate">
              {cartCount > 0 ? `${cartCount} item(ns) no orçamento` : 'Monte seu orçamento'}
            </p>
            <p className="text-[0.64rem] text-[#526082] truncate">
              Atualizado em {snapshot.availability.generatedAtLabel}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setRoute({ page: 'orcamento' })}
            className="px-3.5 py-2 min-h-[42px] rounded-xl bg-[#15803D] hover:bg-[#166534] text-white text-[0.76rem] font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <MessageCircle className="w-4 h-4" />
            Pedir orçamento no WhatsApp ({cartCount})
          </button>
        </div>

        {/* Modal leve de zoom da foto do produto */}
        {zoomPhotoUrl && (
          <div
            onClick={() => setZoomPhotoUrl(null)}
            className="absolute inset-0 z-40 bg-black/80 flex items-center justify-center p-4 cursor-pointer"
          >
            <img
              src={zoomPhotoUrl}
              alt="Foto ampliada"
              className="max-w-full max-h-full rounded-xl object-contain"
            />
          </div>
        )}
      </div>
    </div>
  );
};
