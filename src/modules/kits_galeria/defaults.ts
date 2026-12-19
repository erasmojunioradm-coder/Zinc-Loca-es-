import type { GalleryAlbum, GalleryPhoto, ThemeKit } from './types';

const NOW_ISO = '2026-12-19T12:00:00.000Z';

/** Gera miniatura SVG elegante em data URL para prévia de álbuns e kits de demonstração. */
function makeShowcaseSvgDataUrl(
  title: string,
  subtitle: string,
  fromColor: string,
  toColor: string,
  accent: string
): string {
  const safeTitle = title.replace(/[<>&]/g, '');
  const safeSub = subtitle.replace(/[<>&]/g, '');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="420" viewBox="0 0 640 420">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${fromColor}"/>
        <stop offset="100%" stop-color="${toColor}"/>
      </linearGradient>
    </defs>
    <rect width="640" height="420" fill="url(#g)"/>
    <circle cx="540" cy="80" r="110" fill="${accent}" fill-opacity="0.16"/>
    <circle cx="110" cy="360" r="140" fill="${accent}" fill-opacity="0.12"/>
    <path d="M220 210 C270 120, 370 120, 420 210" stroke="${accent}" stroke-width="3" fill="none" stroke-opacity="0.65"/>
    <rect x="255" y="185" width="130" height="62" rx="12" fill="none" stroke="${accent}" stroke-width="2.5" stroke-opacity="0.7"/>
    <line x1="275" y1="247" x2="265" y2="290" stroke="${accent}" stroke-width="2.5" stroke-opacity="0.6"/>
    <line x1="365" y1="247" x2="375" y2="290" stroke="${accent}" stroke-width="2.5" stroke-opacity="0.6"/>
    <text x="48" y="340" font-family="Georgia, serif" font-size="30" font-weight="700" fill="#FFFFFF">${safeTitle}</text>
    <text x="48" y="374" font-family="Arial, sans-serif" font-size="16" fill="${accent}">${safeSub}</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export const DEFAULT_KITS: ThemeKit[] = [
  {
    id: 'kit-festa-completo',
    codigo: 'KIT-001',
    nome: 'Kit Festa Completo',
    tema: 'Luxo',
    descricao: 'Combo pronto para recepção de alto padrão com mesas redondas, cadeiras Tiffany, toalhas, sousplats e montagem inclusa.',
    precoKitCents: 169000, // R$ 1.690,00
    capacidadePessoas: 40,
    capacidadeMesas: 5,
    itens: [
      { productId: 'prd-cad-001', quantidade: 40, obrigatorio: true },
      { productId: 'prd-mes-001', quantidade: 5, obrigatorio: true },
      { productId: 'prd-toa-001', quantidade: 5, obrigatorio: true },
      { productId: 'prd-arc-001', quantidade: 1, obrigatorio: true },
      { productId: 'prd-bol-001', quantidade: 2, obrigatorio: false },
    ],
    servicosIds: ['srv-mon-001'],
    fotos: [makeShowcaseSvgDataUrl('Kit Festa Completo', 'Luxo · até 40 convidados', '#2A1862', '#130D36', '#E8C670')],
    ativo: true,
    mostrarNaVitrine: true,
    criadoEm: NOW_ISO,
    atualizadoEm: NOW_ISO,
    demonstracao: true,
  },
  {
    id: 'kit-mesa-rustica',
    codigo: 'KIT-002',
    nome: 'Kit Mesa Posta Rústica',
    tema: 'Rústico',
    descricao: 'Mesa posta acolhedora para 16 convidados com sousplats dourados, toalha Oxford, boleira e apoio de buffet.',
    precoKitCents: 38900, // R$ 389,00
    capacidadePessoas: 16,
    capacidadeMesas: 2,
    itens: [
      { productId: 'prd-mes-001', quantidade: 2, obrigatorio: true },
      { productId: 'prd-cad-001', quantidade: 16, obrigatorio: true },
      { productId: 'prd-toa-001', quantidade: 2, obrigatorio: true },
      { productId: 'prd-sou-001', quantidade: 16, obrigatorio: true }, // limita em 1 kit (18 estoque / 16)
      { productId: 'prd-rec-001', quantidade: 1, obrigatorio: true },
      { productId: 'prd-bol-001', quantidade: 1, obrigatorio: false },
    ],
    servicosIds: [],
    fotos: [makeShowcaseSvgDataUrl('Mesa Posta Rústica', 'Rústico · 16 lugares', '#3E2723', '#1D120E', '#F3C87B')],
    ativo: true,
    mostrarNaVitrine: true,
    criadoEm: NOW_ISO,
    atualizadoEm: NOW_ISO,
    demonstracao: true,
  },
  {
    id: 'kit-cerimonial-casamento',
    codigo: 'KIT-003',
    nome: 'Kit Cerimonial Casamento',
    tema: 'Clássico',
    descricao: 'Cenário clássico branco e dourado para cerimônia e mesa de doces com arco circular e cadeiras cristal.',
    precoKitCents: 135000,
    capacidadePessoas: 50,
    capacidadeMesas: 2,
    itens: [
      { productId: 'prd-cad-002', quantidade: 50, obrigatorio: true },
      { productId: 'prd-arc-001', quantidade: 1, obrigatorio: true },
      { productId: 'prd-apa-001', quantidade: 1, obrigatorio: true }, // em manutenção -> limita em 0!
      { productId: 'prd-bol-001', quantidade: 2, obrigatorio: true },
    ],
    servicosIds: ['srv-mon-001'],
    fotos: [makeShowcaseSvgDataUrl('Cerimonial Casamento', 'Clássico · 50 lugares', '#1F2937', '#111827', '#E8C670')],
    ativo: true,
    mostrarNaVitrine: true,
    criadoEm: NOW_ISO,
    atualizadoEm: NOW_ISO,
    demonstracao: true,
  },
  {
    id: 'kit-boho-15-anos',
    codigo: 'KIT-004',
    nome: 'Kit Boho 15 Anos',
    tema: 'Boho',
    descricao: 'Produção jovem e delicada com arco dourado, boleiras rose gold e mesa de convidados coordenada.',
    precoKitCents: 89000,
    capacidadePessoas: 24,
    capacidadeMesas: 3,
    itens: [
      { productId: 'prd-arc-001', quantidade: 1, obrigatorio: true },
      { productId: 'prd-mes-001', quantidade: 3, obrigatorio: true },
      { productId: 'prd-cad-001', quantidade: 24, obrigatorio: true },
      { productId: 'prd-toa-001', quantidade: 3, obrigatorio: true },
      { productId: 'prd-bol-001', quantidade: 2, obrigatorio: true },
    ],
    servicosIds: [],
    fotos: [makeShowcaseSvgDataUrl('Kit Boho 15 Anos', 'Boho · 24 lugares', '#6B2158', '#2C0E28', '#F6C2DF')],
    ativo: true,
    mostrarNaVitrine: false,
    criadoEm: NOW_ISO,
    atualizadoEm: NOW_ISO,
    demonstracao: true,
  },
];

export const DEFAULT_ALBUMS: GalleryAlbum[] = [
  {
    id: 'alb-montagens',
    nome: 'Montagens realizadas',
    tipo: 'montagens',
    tema: 'Luxo',
    clienteNome: '',
    autorizacaoUsoImagem: true,
    descricao: 'Portfólio oficial de eventos e cenários produzidos pela equipe ZiNC.',
    criadoEm: NOW_ISO,
    demonstracao: true,
  },
  {
    id: 'alb-casamento-jardim',
    nome: 'Casamento Jardim · Lucas & Camila',
    tipo: 'cliente',
    tema: 'Clássico',
    clienteNome: 'Lucas & Camila',
    autorizacaoUsoImagem: true,
    descricao: 'Autorização de imagem assinada para uso na vitrine e Instagram.',
    criadoEm: NOW_ISO,
    demonstracao: true,
  },
  {
    id: 'alb-mesa-rustica',
    nome: 'Inspiração Mesa Posta Rústica',
    tipo: 'tema',
    tema: 'Rústico',
    clienteNome: '',
    autorizacaoUsoImagem: true,
    descricao: 'Combinações de sousplats dourados, toalha marfim e boleiras.',
    criadoEm: NOW_ISO,
    demonstracao: true,
  },
];

export const DEFAULT_GALLERY_PHOTOS: GalleryPhoto[] = [
  {
    id: 'gal-1',
    albumId: 'alb-montagens',
    nomeArquivo: 'recepcao-luxo-tiffany.svg',
    dataUrl: makeShowcaseSvgDataUrl('Recepção Luxo', 'Cadeiras Tiffany + Arco Dourado', '#2B1866', '#100A2E', '#E8C670'),
    legenda: 'Recepção para 120 convidados com paleta branca e dourada.',
    tags: ['casamento', 'luxo', 'tiffany'],
    favorita: true,
    ordem: 1,
    vinculadaProdutosIds: ['prd-cad-001', 'prd-arc-001'],
    vinculadaKitsIds: ['kit-festa-completo'],
    usarNaVitrine: true,
    usarEmOrcamentos: true,
    criadoEm: NOW_ISO,
  },
  {
    id: 'gal-2',
    albumId: 'alb-casamento-jardim',
    nomeArquivo: 'cerimonial-ao-ar-livre.svg',
    dataUrl: makeShowcaseSvgDataUrl('Cerimonial Jardim', 'Lucas & Camila · Dez/2026', '#134E4A', '#062826', '#A7F3D0'),
    legenda: 'Passarela com cadeiras Tiffany transparentes sob luz natural.',
    tags: ['jardim', 'cerimonial', 'transparente'],
    favorita: true,
    ordem: 1,
    vinculadaProdutosIds: ['prd-cad-002', 'prd-arc-001'],
    vinculadaKitsIds: ['kit-cerimonial-casamento'],
    usarNaVitrine: true,
    usarEmOrcamentos: true,
    criadoEm: NOW_ISO,
  },
  {
    id: 'gal-3',
    albumId: 'alb-mesa-rustica',
    nomeArquivo: 'mesa-posta-dourada.svg',
    dataUrl: makeShowcaseSvgDataUrl('Mesa Posta Rústica', 'Sousplat dourado + Oxford', '#4A2C2A', '#1F1211', '#F5C97B'),
    legenda: 'Detalhe de composição de mesa para 8 lugares.',
    tags: ['mesa posta', 'rustico', 'sousplat'],
    favorita: false,
    ordem: 1,
    vinculadaProdutosIds: ['prd-sou-001', 'prd-toa-001'],
    vinculadaKitsIds: ['kit-mesa-rustica'],
    usarNaVitrine: true,
    usarEmOrcamentos: true,
    criadoEm: NOW_ISO,
  },
  {
    id: 'gal-4',
    albumId: 'alb-montagens',
    nomeArquivo: 'mesa-doces-boho.svg',
    dataUrl: makeShowcaseSvgDataUrl('Mesa de Doces Boho', '15 Anos · Rose Gold', '#701A4B', '#2A081E', '#F9A8D4'),
    legenda: 'Boleiras em cerâmica rose gold combinadas com arco circular.',
    tags: ['15 anos', 'boho', 'doces'],
    favorita: false,
    ordem: 2,
    vinculadaProdutosIds: ['prd-bol-001', 'prd-arc-001'],
    vinculadaKitsIds: ['kit-boho-15-anos'],
    usarNaVitrine: false,
    usarEmOrcamentos: true,
    criadoEm: NOW_ISO,
  },
  {
    id: 'gal-5',
    albumId: 'alb-montagens',
    nomeArquivo: 'buffet-inox-jantar.svg',
    dataUrl: makeShowcaseSvgDataUrl('Estação de Buffet', 'Rechaud Inox 9L', '#1E3A5F', '#0C1B2E', '#BAE6FD'),
    legenda: 'Montagem limpa de buffet quente para jantar corporativo.',
    tags: ['buffet', 'rechaud', 'corporativo'],
    favorita: false,
    ordem: 3,
    vinculadaProdutosIds: ['prd-rec-001'],
    vinculadaKitsIds: [],
    usarNaVitrine: true,
    usarEmOrcamentos: false,
    criadoEm: NOW_ISO,
  },
];
