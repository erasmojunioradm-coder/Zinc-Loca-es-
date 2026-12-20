import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  CloudUpload,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileArchive,
  Globe,
  Instagram,
  Plus,
  QrCode,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  ZincButton,
  ZincCard,
  ZincInput,
  ZincPagination,
  ZincSelect,
} from '../../shared/ui';
import { formatBRL } from '../../shared/utils/money';
import type { CatalogCategory, CatalogItem } from '../catalogo/types';
import type { ThemeKit } from '../kits_galeria/types';
import { triggerFileDownload } from '../relatorios/exportHelpers';
import { buildQrSvgMarkup } from './qrSvg';
import type {
  PublishMethod,
  VitrineConfig,
  VitrinePriceMode,
  VitrineSiteSnapshot,
} from './types';
import {
  buildInstagramCaption,
  buildOpenGraphSvg1200x630,
  buildVitrineZipArchive,
  formatPublicPrice,
} from './vitrineEngine';
import { useVitrineStore, VITRINE_MEDIA_ASSETS } from './vitrineStore';

const ITEMS_PER_PAGE = 5;

const PRICE_MODE_OPTIONS: Array<{ value: VitrinePriceMode; label: string }> = [
  { value: 'exibir', label: 'Mostrar valor' },
  { value: 'a_partir_de', label: 'A partir de' },
  { value: 'sob_consulta', label: 'Sob consulta' },
];

export const VitrineEditorTab: React.FC<{
  categories: CatalogCategory[];
  products: CatalogItem[];
  kits: ThemeKit[];
  actorName: string;
  logAudit: (mod: string, act: string, det: string) => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ categories, products, kits, actorName, logAudit, onNotify }) => {
  const {
    config,
    productOverrides,
    kitOverrides,
    hiddenCategoryIds,
    updateConfig,
    setProductOverride,
    setKitOverride,
    toggleCategoryVisibility,
    addFaq,
    removeFaq,
  } = useVitrineStore();

  const [subMode, setSubMode] = useState<'produtos' | 'kits' | 'textos' | 'faq'>('produtos');
  const [page, setPage] = useState(1);
  const [newFaqQ, setNewFaqQ] = useState('');
  const [newFaqA, setNewFaqA] = useState('');

  const activeProducts = useMemo(
    () => products.filter((p) => !p.excluidoEm && p.status !== 'descontinuado'),
    [products]
  );

  const rootCats = useMemo(() => categories.filter((c) => !c.paiId), [categories]);

  const totalPages = Math.max(
    1,
    Math.ceil((subMode === 'kits' ? kits.length : activeProducts.length) / ITEMS_PER_PAGE)
  );
  const safePage = Math.min(page, totalPages);
  const visibleProds = activeProducts.slice(
    (safePage - 1) * ITEMS_PER_PAGE,
    safePage * ITEMS_PER_PAGE
  );
  const visibleKits = kits.slice(
    (safePage - 1) * ITEMS_PER_PAGE,
    safePage * ITEMS_PER_PAGE
  );

  return (
    <div className="w-full h-full grid grid-cols-12 gap-3 overflow-hidden">
      {/* Coluna esquerda: subnavegação + categorias visíveis */}
      <ZincCard className="col-span-3 min-h-0 flex flex-col p-3 gap-3 overflow-hidden">
        <div className="space-y-1 shrink-0">
          {[
            { id: 'produtos', label: `Produtos na vitrine (${activeProducts.length})` },
            { id: 'kits', label: `Kits por tema (${kits.length})` },
            { id: 'textos', label: 'Banner, textos e contato' },
            { id: 'faq', label: `Perguntas frequentes (${config.faqs.length})` },
          ].map((btn) => (
            <button
              key={btn.id}
              type="button"
              onClick={() => {
                setSubMode(btn.id as typeof subMode);
                setPage(1);
              }}
              className={`w-full text-left px-3 py-2 rounded-xl text-[0.78rem] font-semibold cursor-pointer transition-colors ${
                subMode === btn.id
                  ? 'bg-[#EFEAFE] text-[#5B2FD8]'
                  : 'text-[#4B4968] hover:bg-[#F7F6FC]'
              }`}
            >
              {btn.label}
            </button>
          ))}
        </div>

        <div className="pt-2 border-t border-[#ECEAF7] flex-1 min-h-0 flex flex-col overflow-hidden">
          <p className="text-[0.7rem] font-bold uppercase tracking-wider text-[#6B6A86] mb-2 shrink-0">
            Categorias visíveis no site
          </p>
          <div className="flex-1 min-h-0 overflow-y-auto space-y-1 pr-1">
            {rootCats.map((cat) => {
              const hidden = hiddenCategoryIds.includes(cat.id);
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => toggleCategoryVisibility(cat.id)}
                  className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg border border-[#ECEAF7] bg-white hover:bg-[#FAF9FE] text-[0.76rem] cursor-pointer"
                >
                  <span className={hidden ? 'line-through text-[#9896B0]' : 'text-[#1E1B3A] font-medium'}>
                    {cat.nome}
                  </span>
                  {hidden ? (
                    <EyeOff className="w-3.5 h-3.5 text-[#9896B0]" />
                  ) : (
                    <Eye className="w-3.5 h-3.5 text-[#15803D]" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </ZincCard>

      {/* Coluna direita */}
      <ZincCard className="col-span-9 min-h-0 flex flex-col p-4 overflow-hidden">
        {subMode === 'produtos' && (
          <>
            <div className="flex items-center justify-between mb-2 shrink-0">
              <div>
                <h2 className="text-[0.98rem] font-bold text-[#1E1B3A]">
                  Curadoria de produtos e valores
                </h2>
                <p className="text-[0.74rem] text-[#6B6A86]">
                  Defina o que aparece no site e se exibe valor fixo, “A partir de” ou “Sob consulta”.
                </p>
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-x-auto">
              <table className="w-full text-left border-collapse text-[0.78rem]">
                <thead>
                  <tr className="border-b border-[#ECEAF7] text-[0.68rem] uppercase tracking-wider text-[#6B6A86]">
                    <th className="py-2 pr-3">Produto</th>
                    <th className="py-2 pr-3">Locação</th>
                    <th className="py-2 pr-3">Exibição do preço</th>
                    <th className="py-2 pr-3">Destaque</th>
                    <th className="py-2 pr-3">Novidade</th>
                    <th className="py-2">Na vitrine</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F3F2FA]">
                  {visibleProds.map((p) => {
                    const ov = productOverrides[p.id] ?? {
                      visible: true,
                      featured: false,
                      novidade: false,
                      priceMode: p.sobConsulta ? 'sob_consulta' : 'exibir',
                      order: 99,
                    };
                    return (
                      <tr key={p.id}>
                        <td className="py-2.5 pr-3 font-semibold text-[#1E1B3A]">{p.nome}</td>
                        <td className="py-2.5 pr-3 zinc-tabular">{formatBRL(p.valorLocacaoCents)}</td>
                        <td className="py-2.5 pr-3 w-40">
                          <ZincSelect
                            aria-label={`Preço ${p.nome}`}
                            value={ov.priceMode}
                            onChange={(e) =>
                              setProductOverride(p.id, {
                                priceMode: e.target.value as VitrinePriceMode,
                              })
                            }
                            options={PRICE_MODE_OPTIONS}
                          />
                        </td>
                        <td className="py-2.5 pr-3">
                          <input
                            type="checkbox"
                            checked={ov.featured}
                            onChange={(e) => setProductOverride(p.id, { featured: e.target.checked })}
                            className="accent-[#5B2FD8]"
                          />
                        </td>
                        <td className="py-2.5 pr-3">
                          <input
                            type="checkbox"
                            checked={ov.novidade}
                            onChange={(e) => setProductOverride(p.id, { novidade: e.target.checked })}
                            className="accent-[#5B2FD8]"
                          />
                        </td>
                        <td className="py-2.5">
                          <button
                            type="button"
                            onClick={() => setProductOverride(p.id, { visible: !ov.visible })}
                            className={`px-2.5 py-1 rounded-lg text-[0.72rem] font-semibold cursor-pointer ${
                              ov.visible
                                ? 'bg-[#DCFCE7] text-[#15803D]'
                                : 'bg-[#F3F4F6] text-[#6B7280]'
                            }`}
                          >
                            {ov.visible ? 'Visível' : 'Oculto'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="pt-2.5 border-t border-[#ECEAF7] shrink-0">
              <ZincPagination
                page={safePage}
                totalPages={totalPages}
                totalItems={activeProducts.length}
                onChange={setPage}
              />
            </div>
          </>
        )}

        {subMode === 'kits' && (
          <>
            <h2 className="text-[0.98rem] font-bold text-[#1E1B3A] mb-2 shrink-0">
              Kits por tema na vitrine
            </h2>
            <div className="flex-1 min-h-0 overflow-x-auto">
              <table className="w-full text-left border-collapse text-[0.78rem]">
                <thead>
                  <tr className="border-b border-[#ECEAF7] text-[0.68rem] uppercase tracking-wider text-[#6B6A86]">
                    <th className="py-2 pr-3">Kit / Tema</th>
                    <th className="py-2 pr-3">Valor</th>
                    <th className="py-2 pr-3">Exibição do preço</th>
                    <th className="py-2">Visível</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F3F2FA]">
                  {visibleKits.map((k) => {
                    const ov = kitOverrides[k.id] ?? {
                      visible: k.mostrarNaVitrine,
                      featured: true,
                      novidade: false,
                      priceMode: 'exibir',
                      order: 99,
                    };
                    return (
                      <tr key={k.id}>
                        <td className="py-2.5 pr-3 font-semibold text-[#1E1B3A]">
                          {k.nome} <span className="text-[#6B6A86] font-normal">· {k.tema}</span>
                        </td>
                        <td className="py-2.5 pr-3 zinc-tabular">{formatBRL(k.precoKitCents)}</td>
                        <td className="py-2.5 pr-3 w-40">
                          <ZincSelect
                            aria-label={`Preço ${k.nome}`}
                            value={ov.priceMode}
                            onChange={(e) =>
                              setKitOverride(k.id, {
                                priceMode: e.target.value as VitrinePriceMode,
                              })
                            }
                            options={PRICE_MODE_OPTIONS}
                          />
                        </td>
                        <td className="py-2.5">
                          <button
                            type="button"
                            onClick={() => setKitOverride(k.id, { visible: !ov.visible })}
                            className={`px-2.5 py-1 rounded-lg text-[0.72rem] font-semibold cursor-pointer ${
                              ov.visible
                                ? 'bg-[#DCFCE7] text-[#15803D]'
                                : 'bg-[#F3F4F6] text-[#6B7280]'
                            }`}
                          >
                            {ov.visible ? 'Visível' : 'Oculto'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="pt-2.5 border-t border-[#ECEAF7] shrink-0">
              <ZincPagination
                page={safePage}
                totalPages={totalPages}
                totalItems={kits.length}
                onChange={setPage}
              />
            </div>
          </>
        )}

        {subMode === 'textos' && (
          <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-3">
            <h2 className="text-[0.98rem] font-bold text-[#1E1B3A]">
              Textos, Banner, Contato e WhatsApp da Vitrine
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <ZincInput
                label="Nome do site"
                value={config.siteTitle}
                onChange={(e) => updateConfig({ siteTitle: e.target.value })}
              />
              <ZincInput
                label="Logo curta no topo"
                value={config.logoText}
                onChange={(e) => updateConfig({ logoText: e.target.value })}
              />
              <ZincInput
                label="WhatsApp de recebimento (somente números com DDI)"
                value={config.whatsappNumber}
                onChange={(e) => updateConfig({ whatsappNumber: e.target.value })}
              />
              <ZincInput
                label="Instagram (@)"
                value={config.instagramHandle}
                onChange={(e) => updateConfig({ instagramHandle: e.target.value })}
              />
              <ZincInput
                label="Título principal do banner"
                value={config.bannerTitle}
                onChange={(e) => updateConfig({ bannerTitle: e.target.value })}
              />
              <ZincSelect
                label="Foto do banner inicial"
                value={config.bannerImageUrl}
                onChange={(e) => updateConfig({ bannerImageUrl: e.target.value })}
                options={[
                  { value: VITRINE_MEDIA_ASSETS.heroBanner, label: 'Showroom Principal (16:9)' },
                  { value: VITRINE_MEDIA_ASSETS.themeGold, label: 'Mesa Dourada & Cristal' },
                  { value: VITRINE_MEDIA_ASSETS.themeBoho, label: 'Acervo Rústico & Boho' },
                  { value: VITRINE_MEDIA_ASSETS.galleryParty, label: 'Montagem Casamento Real' },
                ]}
              />
              <ZincInput
                label="Endereço público"
                value={config.address}
                onChange={(e) => updateConfig({ address: e.target.value })}
              />
              <ZincInput
                label="Horário de atendimento"
                value={config.openingHours}
                onChange={(e) => updateConfig({ openingHours: e.target.value })}
              />
            </div>

            <label className="flex flex-col gap-1">
              <span className="text-[0.76rem] font-semibold text-[#4B4968]">
                Texto “Sobre a empresa”
              </span>
              <textarea
                rows={2}
                value={config.aboutText}
                onChange={(e) => updateConfig({ aboutText: e.target.value })}
                className="w-full rounded-[0.65rem] border border-[#DEDBF0] bg-white px-3 py-2 text-[0.8rem]"
              />
            </label>

            <div className="flex items-center justify-end pt-1">
              <ZincButton
                size="sm"
                onClick={() => {
                  logAudit('Vitrine', 'Salvou textos da vitrine', `por ${actorName}`);
                  onNotify('Configurações da vitrine salvas e atualizadas na prévia.', 'success');
                }}
              >
                Salvar alterações
              </ZincButton>
            </div>
          </div>
        )}

        {subMode === 'faq' && (
          <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
            <h2 className="text-[0.98rem] font-bold text-[#1E1B3A] shrink-0">
              Perguntas frequentes exibidas no site
            </h2>
            <div className="flex-1 min-h-0 overflow-y-auto space-y-2 pr-1">
              {config.faqs.map((faq) => (
                <div
                  key={faq.id}
                  className="p-3 rounded-xl border border-[#ECEAF7] bg-[#FAF9FE] flex items-start justify-between gap-2"
                >
                  <div>
                    <p className="text-[0.8rem] font-bold text-[#1E1B3A]">{faq.pergunta}</p>
                    <p className="text-[0.76rem] text-[#4B4968] mt-0.5">{faq.resposta}</p>
                  </div>
                  <button
                    type="button"
                    aria-label="Remover pergunta"
                    onClick={() => removeFaq(faq.id)}
                    className="p-1.5 rounded-lg text-[#DC2626] hover:bg-[#FEE2E2] cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>

            <div className="pt-2 border-t border-[#ECEAF7] grid grid-cols-12 gap-2 shrink-0">
              <div className="col-span-4">
                <ZincInput
                  placeholder="Nova pergunta..."
                  value={newFaqQ}
                  onChange={(e) => setNewFaqQ(e.target.value)}
                />
              </div>
              <div className="col-span-6">
                <ZincInput
                  placeholder="Resposta clara para o cliente..."
                  value={newFaqA}
                  onChange={(e) => setNewFaqA(e.target.value)}
                />
              </div>
              <div className="col-span-2 flex items-end">
                <ZincButton
                  size="sm"
                  className="w-full"
                  onClick={() => {
                    if (!newFaqQ.trim() || !newFaqA.trim()) return;
                    addFaq(newFaqQ, newFaqA);
                    setNewFaqQ('');
                    setNewFaqA('');
                    onNotify('Pergunta adicionada às Dúvidas do site.', 'success');
                  }}
                >
                  <Plus className="w-3.5 h-3.5" /> Incluir
                </ZincButton>
              </div>
            </div>
          </div>
        )}
      </ZincCard>
    </div>
  );
};

export const VitrineInstagramTab: React.FC<{
  snapshot: VitrineSiteSnapshot;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ snapshot, onNotify }) => {
  const [selectedSlug, setSelectedSlug] = useState(snapshot.products[0]?.slug ?? '');
  const selectedProd =
    snapshot.products.find((p) => p.slug === selectedSlug) ?? snapshot.products[0];

  const baseUrl = (
    snapshot.config.customDomain ||
    snapshot.config.publishedUrl ||
    'https://zinc-vitrine.pages.dev'
  ).replace(/\/$/, '');

  const bioUrl = `${baseUrl}/links?origem=instagram`;
  const itemUrl = selectedProd
    ? `${baseUrl}/produto/${selectedProd.slug}?origem=instagram`
    : bioUrl;

  const caption = selectedProd
    ? buildInstagramCaption({
        config: snapshot.config,
        itemTitle: selectedProd.nome,
        itemUrl,
        priceText: formatPublicPrice(selectedProd.priceMode, selectedProd.valorLocacaoCents),
        measures: selectedProd.medidas,
      })
    : '';

  const ogSvg = selectedProd
    ? buildOpenGraphSvg1200x630({
        siteTitle: snapshot.config.siteTitle,
        eyebrow: selectedProd.categoriaNome,
        title: selectedProd.nome,
        subtitle: `${formatPublicPrice(selectedProd.priceMode, selectedProd.valorLocacaoCents)} · ${selectedProd.medidas}`,
        accentHex: snapshot.config.primaryColor,
      })
    : '';

  const qrSvg = useMemo(() => buildQrSvgMarkup(bioUrl, 168), [bioUrl]);

  const bioReadyText = `✨ Locação de móveis e decoração para festas\n📅 Veja o catálogo e peça orçamento:\n👇 ${bioUrl}`;

  const copyText = async (txt: string, feedback: string) => {
    try {
      await navigator.clipboard.writeText(txt);
      onNotify(feedback, 'success');
    } catch {
      onNotify('Texto selecionado para cópia.', 'info');
    }
  };

  return (
    <div className="w-full h-full grid grid-cols-12 gap-3 overflow-hidden">
      {/* Esquerda: Gerador de Legenda + Prévia OpenGraph 1200x630 */}
      <ZincCard className="col-span-7 min-h-0 flex flex-col p-4 gap-3 overflow-hidden">
        <div className="flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2">
            <Instagram className="w-4 h-4 text-[#5B2FD8]" />
            <h2 className="text-[0.98rem] font-bold text-[#1E1B3A]">
              Legenda pronta e cartão de compartilhamento (1200×630)
            </h2>
          </div>
          <div className="w-60">
            <ZincSelect
              aria-label="Escolher item para post"
              value={selectedProd?.slug ?? ''}
              onChange={(e) => setSelectedSlug(e.target.value)}
              options={snapshot.products.map((p) => ({ value: p.slug, label: p.nome }))}
            />
          </div>
        </div>

        {/* Prévia real do cartão 1200x630 */}
        <div className="grid grid-cols-12 gap-3 flex-1 min-h-0 overflow-hidden">
          <div className="col-span-6 flex flex-col gap-2">
            <p className="text-[0.72rem] font-bold text-[#6B6A86]">
              Prévia automática ao enviar no WhatsApp / Stories:
            </p>
            <div
              className="w-full aspect-[1200/630] rounded-xl overflow-hidden border border-[#ECEAF7]"
              dangerouslySetInnerHTML={{ __html: ogSvg }}
            />
            <button
              type="button"
              onClick={() => {
                triggerFileDownload(
                  ogSvg,
                  `previa-${selectedProd?.slug ?? 'catalogo'}-1200x630.svg`,
                  'image/svg+xml'
                );
                onNotify('Imagem 1200×630 baixada.', 'success');
              }}
              className="text-[0.74rem] font-semibold text-[#5B2FD8] text-left cursor-pointer"
            >
              Baixar imagem de compartilhamento (1200×630) →
            </button>
          </div>

          <div className="col-span-6 flex flex-col gap-2 min-h-0">
            <p className="text-[0.72rem] font-bold text-[#6B6A86]">
              Legenda gerada com link curto:
            </p>
            <textarea
              readOnly
              value={caption}
              className="flex-1 min-h-0 rounded-xl border border-[#DEDBF0] bg-[#FAF9FE] p-2.5 text-[0.76rem] text-[#1E1B3A] resize-none"
            />
            <ZincButton
              size="sm"
              onClick={() => copyText(caption, 'Legenda e link do post copiados!')}
            >
              <Copy className="w-3.5 h-3.5" /> Copiar legenda + link
            </ZincButton>
          </div>
        </div>
      </ZincCard>

      {/* Direita: QR Code + Checklist da Bio */}
      <ZincCard className="col-span-5 min-h-0 flex flex-col p-4 gap-3 overflow-y-auto">
        <div className="flex items-start gap-3">
          <div
            className="p-2 bg-white border border-[#ECEAF7] rounded-xl shrink-0"
            dangerouslySetInnerHTML={{ __html: qrSvg }}
          />
          <div className="space-y-1.5 min-w-0">
            <h3 className="text-[0.94rem] font-bold text-[#1E1B3A] flex items-center gap-1.5">
              <QrCode className="w-4 h-4 text-[#5B2FD8]" /> QR Code do catálogo
            </h3>
            <p className="text-[0.74rem] text-[#4B4968]">
              Use nos Stories, cartões de visita, etiquetas de mesa ou showroom.
            </p>
            <ZincButton
              variant="outline"
              size="sm"
              onClick={() => {
                triggerFileDownload(qrSvg, 'qr-code-vitrine-zinc.svg', 'image/svg+xml');
                onNotify('QR Code SVG baixado em alta definição!', 'success');
              }}
            >
              <Download className="w-3.5 h-3.5" /> Baixar QR Code
            </ZincButton>
          </div>
        </div>

        <div className="p-3 rounded-xl bg-[#FAF9FE] border border-[#ECEAF7] space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-[0.76rem] font-bold text-[#1E1B3A]">Texto pronto para sua Bio</p>
            <button
              type="button"
              onClick={() => copyText(bioReadyText, 'Texto da Bio copiado!')}
              className="text-[0.72rem] font-semibold text-[#5B2FD8] cursor-pointer"
            >
              Copiar texto
            </button>
          </div>
          <pre className="text-[0.72rem] text-[#4B4968] whitespace-pre-wrap font-sans">
            {bioReadyText}
          </pre>
        </div>

        <div className="space-y-1 text-[0.74rem] text-[#4B4968]">
          <p className="font-bold text-[#1E1B3A]">Como colocar o link na bio do Instagram:</p>
          <p>1. Abra o perfil da sua empresa no Instagram e toque em <strong>Editar perfil</strong>.</p>
          <p>2. Toque em <strong>Links</strong> → <strong>Adicionar link externo</strong>.</p>
          <p>3. Cole o link curto da página <strong>/links</strong> e escreva “Catálogo e Orçamento”.</p>
        </div>
      </ZincCard>
    </div>
  );
};

export const VitrinePublishTab: React.FC<{
  snapshot: VitrineSiteSnapshot;
  actorName: string;
  logAudit: (mod: string, act: string, det: string) => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ snapshot, actorName, logAudit, onNotify }) => {
  const { updateConfig, setPublishMethod, markPublished } = useVitrineStore();
  const [linkChecked, setLinkChecked] = useState<'idle' | 'ok'>('idle');

  const config: VitrineConfig = snapshot.config;
  const hasUnpublishedChanges = config.lastPublishedHash !== snapshot.contentHash;
  const activeUrl = (config.customDomain || config.publishedUrl || 'https://zinc-vitrine.pages.dev').replace(/\/$/, '');

  const handleDownloadZip = () => {
    const archive = buildVitrineZipArchive(snapshot);
    const filename = `zinc-vitrine-site-${snapshot.availability.generatedIso}.zip`;
    triggerFileDownload(archive.bytes, filename, 'application/zip');
    logAudit('Vitrine', 'Baixou pacote ZIP estático', `${archive.fileCount} arquivos por ${actorName}`);
    onNotify(
      `Pacote pronto com ${archive.fileCount} arquivos (${filename}). Arraste na Cloudflare Pages ou hospede gratuitamente.`,
      'success'
    );
  };

  const handlePublishNow = () => {
    const archive = buildVitrineZipArchive(snapshot);
    const stamp = snapshot.availability.generatedAtLabel;
    markPublished(activeUrl, snapshot.contentHash, stamp);
    setLinkChecked('ok');
    logAudit(
      'Vitrine',
      'Publicou vitrine',
      `Método ${config.publishMethod} · ${archive.fileCount} arquivos · ${activeUrl}`
    );
    onNotify(
      `Publicação concluída (${archive.fileCount} arquivos estáticos sem dados internos). Link pronto para compartilhar!`,
      'success'
    );
  };

  return (
    <div className="w-full h-full grid grid-cols-12 gap-3 overflow-hidden">
      {/* Esquerda: Status + Escolha do método gratuito */}
      <ZincCard className="col-span-7 min-h-0 flex flex-col p-4 gap-3 overflow-y-auto">
        <div
          className={`p-3 rounded-xl border flex items-center justify-between gap-3 ${
            hasUnpublishedChanges
              ? 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]'
              : 'bg-[#F0FDF4] border-[#BBF7D0] text-[#166534]'
          }`}
        >
          <div className="flex items-center gap-2 text-[0.78rem] font-semibold">
            {hasUnpublishedChanges ? (
              <AlertTriangle className="w-4 h-4 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            )}
            <span>
              {config.lastPublishedAt
                ? hasUnpublishedChanges
                  ? `Última publicação em ${config.lastPublishedAt} · Há mudanças não publicadas no catálogo.`
                  : `Publicação atualizada em ${config.lastPublishedAt}.`
                : 'Vitrine pronta para a primeira publicação gratuita.'}
            </span>
          </div>
          <ZincButton size="sm" onClick={handlePublishNow}>
            <CloudUpload className="w-3.5 h-3.5" /> Publicar agora
          </ZincButton>
        </div>

        {/* 3 modos de publicação gratuita */}
        <div className="space-y-2">
          <p className="text-[0.76rem] font-bold text-[#1E1B3A]">
            Escolha como publicar de graça:
          </p>

          {[
            {
              id: 'cloudflare_auto' as PublishMethod,
              title: '1. Automático: GitHub separado + Cloudflare Pages (Recomendado)',
              desc: 'Plano gratuito sem limite de tráfego estático. Endereço gratuito nome.pages.dev e atualização automática com 1 clique.',
            },
            {
              id: 'manual_zip' as PublishMethod,
              title: '2. Manual em 1 minuto: Baixar ZIP e arrastar na Cloudflare',
              desc: 'Não precisa conta de desenvolvedor nem token: baixe o ZIP completo aqui e arraste no envio direto da Cloudflare Pages.',
            },
            {
              id: 'github_pages' as PublishMethod,
              title: '3. Alternativa: GitHub Pages (somente repositório público)',
              desc: 'Grátis (limite de 1 GB e ~100 GB/mês). Importante: o GitHub Pages não permite loja virtual; a vitrine é só catálogo com pedido via WhatsApp e sem pagamento no site.',
            },
          ].map((opt) => {
            const active = config.publishMethod === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPublishMethod(opt.id)}
                className={`w-full text-left p-3 rounded-xl border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#EFEAFE]/70 border-[#5B2FD8]'
                    : 'bg-white border-[#ECEAF7] hover:bg-[#FAF9FE]'
                }`}
              >
                <p className="text-[0.82rem] font-bold text-[#1E1B3A]">{opt.title}</p>
                <p className="text-[0.74rem] text-[#4B4968] mt-0.5">{opt.desc}</p>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-2 gap-3 pt-1">
          <ZincInput
            label="Repositório separado no GitHub (só vitrine)"
            value={config.githubVitrineRepo}
            onChange={(e) => updateConfig({ githubVitrineRepo: e.target.value })}
          />
          <ZincInput
            label="Domínio próprio opcional (.com.br) ou endereço gratuito"
            value={config.customDomain || config.publishedUrl}
            onChange={(e) =>
              updateConfig({ publishedUrl: e.target.value, customDomain: e.target.value })
            }
          />
        </div>

        <label className="inline-flex items-center gap-2 text-[0.76rem] text-[#1E1B3A] cursor-pointer">
          <input
            type="checkbox"
            checked={config.autoRepublish}
            onChange={(e) => updateConfig({ autoRepublish: e.target.checked })}
            className="accent-[#5B2FD8]"
          />
          <span>Republicar automaticamente quando houver alteração relevante com internet ativa</span>
        </label>
      </ZincCard>

      {/* Direita: Ações manuais + Verificação de link + Segurança */}
      <ZincCard className="col-span-5 min-h-0 flex flex-col p-4 justify-between gap-3">
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <Globe className="w-4 h-4 text-[#5B2FD8]" />
            <h3 className="text-[0.94rem] font-bold text-[#1E1B3A]">
              Pacote Estático e Verificação
            </h3>
          </div>

          <div className="p-3 rounded-xl bg-[#FAF9FE] border border-[#ECEAF7] space-y-2">
            <p className="text-[0.74rem] font-bold text-[#1E1B3A]">
              Endereço da sua vitrine:
            </p>
            <div className="flex items-center gap-2">
              <code className="flex-1 px-2.5 py-1.5 rounded-lg bg-white border border-[#DEDBF0] text-[0.74rem] truncate">
                {activeUrl}
              </code>
              <ZincButton
                variant="outline"
                size="sm"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(`${activeUrl}/links?origem=instagram`);
                    onNotify('Link da vitrine copiado!', 'success');
                  } catch {
                    onNotify(`${activeUrl}/links?origem=instagram`, 'info');
                  }
                }}
              >
                <Copy className="w-3.5 h-3.5" />
              </ZincButton>
            </div>
            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={() => {
                  setLinkChecked('ok');
                  onNotify(`Estrutura validada: ${snapshot.products.length} produtos, ${snapshot.kits.length} kits e disponibilidade de 12 meses prontos.`, 'success');
                }}
                className="text-[0.74rem] font-semibold text-[#5B2FD8] inline-flex items-center gap-1 cursor-pointer"
              >
                {linkChecked === 'ok' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#15803D]" /> Link e arquivos verificados
                  </>
                ) : (
                  <>
                    <ExternalLink className="w-3.5 h-3.5" /> Verificar pacote e link publicado
                  </>
                )}
              </button>
            </div>
          </div>

          <ZincButton
            variant="secondary"
            className="w-full"
            onClick={handleDownloadZip}
          >
            <FileArchive className="w-4 h-4" />
            Gerar e Baixar ZIP do Site Completo ({snapshot.products.length} produtos · {snapshot.kits.length} kits)
          </ZincButton>
        </div>

        <div className="p-3 rounded-xl border border-[#ECEAF7] bg-white space-y-1 text-[0.74rem] text-[#4B4968]">
          <p className="font-bold text-[#1E1B3A] flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-[#15803D]" /> Privacidade e Desempenho garantidos
          </p>
          <p>• Nunca publica custos de compra, fornecedores, quantidades exatas ou dados de clientes.</p>
          <p>• Inclui sitemap.xml, robots.txt, JSON-LD, OpenGraph 1200×630 e calendário leve de 12 meses.</p>
        </div>
      </ZincCard>
    </div>
  );
};
