import {
  BarChart3,
  Building2,
  Calculator,
  CalendarDays,
  CircleDollarSign,
  ClipboardCheck,
  ClipboardList,
  FileText,
  Gift,
  Heart,
  Home,
  Image,
  MessageCircle,
  Package,
  Percent,
  Route,
  Ruler,
  ShoppingBag,
  ShoppingCart,
  SlidersHorizontal,
  Store,
  Tag,
  TrendingUp,
  Truck,
  UserCog,
  Users,
  type LucideIcon,
} from 'lucide-react';

export type NavRouteId =
  | 'painel'
  | 'assistente'
  | 'agenda'
  | 'locacao'
  | 'orcamentos'
  | 'calculadora'
  | 'salao2d'
  | 'pdv'
  | 'clientes'
  | 'fidelizacao'
  | 'whatsapp'
  | 'etapas'
  | 'checklists'
  | 'logistica'
  | 'estoque'
  | 'compras'
  | 'produtos'
  | 'kits'
  | 'galeria'
  | 'vitrine'
  | 'financeiro'
  | 'precificacao'
  | 'relatorios'
  | 'equipe'
  | 'administracao'
  | 'configuracoes';

export type SidebarTheme = 'dark' | 'light';

export interface NavItemDef {
  id: NavRouteId;
  label: string;
  section?: 'ATENDIMENTO' | 'OPERAÇÃO' | 'CATÁLOGO' | 'FINANCEIRO' | 'ADMINISTRAÇÃO';
  icon: LucideIcon;
  iconAccent?: string;
  badgeCount?: number;
  badgeTone?: 'wine' | 'green';
  description: string;
  phaseLabel: string;
  tabs: string[];
  columnsHint: string[];
  sampleRows: Array<{ col1: string; col2: string; col3: string; col4: string }>;
}

import { PRODUCT_VERSION } from '../version';

export const APP_VERSION = PRODUCT_VERSION;
export const DEMO_USER_NAME = 'Responsável Exemplo';

/**
 * Ordem FIXA do menu exatamente conforme ZiNC Guia Mestre v2.1 (Prompt 2).
 * Menu reto, sem submenus: sub-seções viram abas internas em cada tela.
 */
export const NAV_ITEMS: NavItemDef[] = [
  {
    id: 'painel',
    label: 'Painel',
    icon: Home,
    description: 'Visão executiva do negócio, indicadores do mês, atalhos rápidos e rotina de hoje.',
    phaseLabel: 'Prompts 2 e 17',
    tabs: ['Visão Geral', 'Hoje'],
    columnsHint: [],
    sampleRows: [],
  },
  {
    id: 'assistente',
    label: 'Assistente Offline',
    icon: TrendingUp,
    description: 'Previsão sazonal de receita (8 a 12 semanas), prioridades da semana, curva ABC e simulador E se.',
    phaseLabel: 'Prompt 27',
    tabs: ['Resumo da Semana', 'Previsão 8–12 Semanas', 'Curva ABC & Simulador'],
    columnsHint: [],
    sampleRows: [],
  },
  {
    id: 'agenda',
    label: 'Agenda',
    icon: CalendarDays,
    description: 'Calendário de locações com retirada, evento e devolução prevista, bloqueios e feriados.',
    phaseLabel: 'Prompt 15',
    tabs: ['Mês', 'Semana', 'Dia', 'Lista', 'Linha do tempo'],
    columnsHint: ['Data', 'Evento', 'Cliente', 'Situação'],
    sampleRows: [
      { col1: '17/12/2026', col2: 'Aniversário 15 Anos', col3: 'Mariana Souza', col4: 'Locação' },
      { col1: '18/12/2026', col2: 'Casamento Jardim', col3: 'Lucas & Camila', col4: 'Confirmado' },
      { col1: '20/12/2026', col2: 'Confraternização', col3: 'Grupo Horizon', col4: 'Orçamento' },
    ],
  },
  {
    id: 'locacao',
    label: 'Locação (Contrato)',
    section: 'ATENDIMENTO',
    icon: FileText,
    badgeCount: 4,
    badgeTone: 'wine',
    description: 'Módulo principal: valor único por locação, devolução definida por contrato, saída, devolução e aditivos.',
    phaseLabel: 'Prompts 9, 10 e 11',
    tabs: ['Nova locação', 'Em andamento', 'Na rua', 'Aditivos', 'Histórico'],
    columnsHint: ['Contrato', 'Cliente', 'Período', 'Valor único'],
    sampleRows: [
      { col1: 'LOC-2026-0041', col2: 'Mariana Souza', col3: '16/12 a 19/12', col4: 'R$ 3.450,00' },
      { col1: 'LOC-2026-0042', col2: 'Lucas & Camila', col3: '17/12 a 21/12', col4: 'R$ 6.890,00' },
      { col1: 'LOC-2026-0043', col2: 'Buffet Primavera', col3: '18/12 a 20/12', col4: 'R$ 2.180,00' },
    ],
  },
  {
    id: 'orcamentos',
    label: 'Orçamentos',
    icon: ClipboardList,
    description: 'Propostas profissionais com fotos, reserva provisória (opção) e conversão em locação em 1 clique.',
    phaseLabel: 'Prompt 12',
    tabs: ['Em aberto', 'Novo orçamento', 'Aprovados', 'Expirando', 'Indicadores'],
    columnsHint: ['Proposta', 'Cliente', 'Evento', 'Total'],
    sampleRows: [
      { col1: 'ORC-2026-0118', col2: 'Grupo Horizon', col3: '20/12/2026', col4: 'R$ 4.720,00' },
      { col1: 'ORC-2026-0119', col2: 'Renata Oliveira', col3: '10/01/2027', col4: 'R$ 1.890,00' },
      { col1: 'ORC-2026-0120', col2: 'Clube Aurora', col3: '24/01/2027', col4: 'R$ 5.340,00' },
    ],
  },
  {
    id: 'calculadora',
    label: 'Calculadora',
    icon: Calculator,
    description: 'Estime mesas, cadeiras, louças e valores por tipo de evento, checando estoque real e gerando orçamento.',
    phaseLabel: 'Prompt 24',
    tabs: ['Calcular evento', 'Simulações salvas', 'Fórmulas e margens'],
    columnsHint: ['Item', 'Produto', 'Qtd', 'Subtotal'],
    sampleRows: [],
  },
  {
    id: 'salao2d',
    label: 'Layout do Salão 2D',
    icon: Ruler,
    description: 'Planta baixa 2D em escala real com mesas, aparadores, checagem de colisão, estoque real e impressão.',
    phaseLabel: 'Prompt 25',
    tabs: ['Planta 2D', 'Estoque & Validação', 'Imprimir / SVG'],
    columnsHint: ['Elemento', 'Medidas', 'Lugares'],
    sampleRows: [],
  },
  {
    id: 'pdv',
    label: 'PDV · Vendas',
    icon: ShoppingCart,
    description: 'Frente de caixa ágil com atalhos de teclado, Pix com QR Code, pagamento dividido e fechamento.',
    phaseLabel: 'Prompt 13',
    tabs: ['Caixa rápido', 'Vendas suspensas', 'Histórico', 'Fechamento'],
    columnsHint: ['Venda', 'Operador', 'Forma', 'Total'],
    sampleRows: [
      { col1: 'PDV-2026-0309', col2: 'Responsável Exemplo', col3: 'Pix', col4: 'R$ 380,00' },
      { col1: 'PDV-2026-0310', col2: 'Ana Paula', col3: 'Crédito 2x', col4: 'R$ 620,00' },
      { col1: 'PDV-2026-0311', col2: 'Responsável Exemplo', col3: 'Dividido', col4: 'R$ 490,00' },
    ],
  },
  {
    id: 'clientes',
    label: 'Clientes',
    icon: Users,
    description: 'Cadastro completo PF/PJ, documentos exigidos, autorizados a retirar, histórico e aniversariantes.',
    phaseLabel: 'Prompt 8',
    tabs: ['Lista', 'Aniversariantes', 'Ranking', 'Inativos'],
    columnsHint: ['Cliente', 'WhatsApp', 'Último evento', 'Etiqueta'],
    sampleRows: [
      { col1: 'Mariana Souza', col2: '(11) 98421-3310', col3: '17/12/2026', col4: 'VIP' },
      { col1: 'Buffet Primavera', col2: '(11) 97110-4821', col3: '18/12/2026', col4: 'Parceiro' },
      { col1: 'Lucas & Camila', col2: '(11) 99302-7745', col3: '18/12/2026', col4: 'Bom pagador' },
    ],
  },
  {
    id: 'fidelizacao',
    label: 'Fidelização & NPS',
    icon: Heart,
    description: 'Pesquisa NPS pós-evento, cashback automático, níveis VIP, reativação de inativos e cupons.',
    phaseLabel: 'Prompt 30',
    tabs: ['Pós-evento & NPS', 'Cashback & Níveis', 'Cupons & Regras'],
    columnsHint: ['Cliente', 'Nível', 'Locações', 'Saldo'],
    sampleRows: [],
  },
  {
    id: 'whatsapp',
    label: 'WhatsApp',
    icon: MessageCircle,
    iconAccent: '#22C55E',
    badgeCount: 7,
    badgeTone: 'green',
    description: 'Central de atendimento via links oficiais wa.me: fila do dia, funil Kanban, modelos e automações.',
    phaseLabel: 'Prompts 14 e 31',
    tabs: ['Hoje', 'Funil', 'Conversas', 'Modelos', 'Automações', 'Configuração'],
    columnsHint: ['Cliente', 'Motivo', 'Canal', 'Situação'],
    sampleRows: [
      { col1: 'Mariana Souza', col2: 'Lembrete de entrega', col3: 'wa.me oficial', col4: 'Pendente' },
      { col1: 'Renata Oliveira', col2: 'Retorno de orçamento', col3: 'wa.me oficial', col4: 'Pendente' },
      { col1: 'Clube Aurora', col2: 'Confirmação de sinal', col3: 'wa.me oficial', col4: 'Enviada' },
    ],
  },
  {
    id: 'etapas',
    label: 'Etapas do dia',
    section: 'OPERAÇÃO',
    icon: Truck,
    badgeCount: 3,
    badgeTone: 'wine',
    description: 'Roteiro guiado das 11 etapas do dia e quadro de operação (separação, conferência, entrega e coleta).',
    phaseLabel: 'Prompt 16',
    tabs: ['Roteiro do dia', 'Quadro de operação', 'Tela da equipe'],
    columnsHint: ['Etapa', 'Responsável', 'Horário', 'Progresso'],
    sampleRows: [
      { col1: 'Separação dos pedidos', col2: 'Equipe Depósito', col3: '08:30', col4: '3 de 4 feitos' },
      { col1: 'Conferência dupla', col2: 'Carlos Lima', col3: '10:00', col4: 'Em andamento' },
      { col1: 'Entregas e montagens', col2: 'Marcos Alves', col3: '13:30', col4: 'Agendado' },
    ],
  },
  {
    id: 'checklists',
    label: 'Checklists & Portal',
    icon: ClipboardCheck,
    description: 'Checklists de entrega, devolução e higienização por locação + resumo HTML/PDF pronto para o cliente.',
    phaseLabel: 'Prompt 25',
    tabs: ['Checklists por locação', 'Portal do cliente', 'Modelos padrão'],
    columnsHint: ['Etapa', 'Item', 'Status'],
    sampleRows: [],
  },
  {
    id: 'logistica',
    label: 'Rotas & Romaneio',
    icon: Route,
    description: 'Ordem de entregas e coletas, capacidade do veículo, carga consolidada e romaneio imprimível.',
    phaseLabel: 'Prompt 27',
    tabs: ['Rota do dia', 'Romaneio HTML', 'Frota'],
    columnsHint: ['Parada', 'Tipo', 'Cliente', 'Peças'],
    sampleRows: [],
  },
  {
    id: 'estoque',
    label: 'Estoque',
    icon: Package,
    description: 'Disponibilidade por data, peças na rua, inventário, manutenção, higienização, reposição e etiquetas.',
    phaseLabel: 'Prompt 7',
    tabs: ['Visão geral', 'Disponibilidade', 'Na rua', 'Movimentações', 'Inventário', 'Manutenção', 'Reposição', 'Etiquetas'],
    columnsHint: ['Item', 'Total', 'Na rua', 'Livre hoje'],
    sampleRows: [
      { col1: 'Cadeira Tiffany Branca', col2: '160 un', col3: '72 un', col4: '88 un' },
      { col1: 'Mesa Redonda 1,80m', col2: '40 un', col3: '18 un', col4: '22 un' },
      { col1: 'Sousplat Dourado', col2: '240 un', col3: '90 un', col4: '150 un' },
    ],
  },
  {
    id: 'compras',
    label: 'Compras & Reposição',
    icon: ShoppingBag,
    description: 'Sugestões de reposição, pedidos a fornecedores, entrada automática no estoque e Contas a pagar.',
    phaseLabel: 'Prompt 29',
    tabs: ['Sugestões de compra', 'Pedidos', 'Novo pedido'],
    columnsHint: ['Pedido', 'Fornecedor', 'Status', 'Total'],
    sampleRows: [],
  },
  {
    id: 'produtos',
    label: 'Produtos e serviços',
    section: 'CATÁLOGO',
    icon: Tag,
    description: 'Catálogo completo com valor de locação único, valor de reposição, variações, fotos e similares.',
    phaseLabel: 'Prompt 5',
    tabs: ['Catálogo', 'Serviços', 'Categorias', 'Importar fotos'],
    columnsHint: ['Código', 'Produto', 'Locação', 'Reposição'],
    sampleRows: [
      { col1: 'CAD-001', col2: 'Cadeira Tiffany Branca', col3: 'R$ 12,00', col4: 'R$ 145,00' },
      { col1: 'MES-004', col2: 'Mesa Redonda 1,80m', col3: 'R$ 55,00', col4: 'R$ 420,00' },
      { col1: 'TEX-012', col2: 'Toalha Jacquard Branca', col3: 'R$ 28,00', col4: 'R$ 130,00' },
    ],
  },
  {
    id: 'kits',
    label: 'Kits (Tema)',
    icon: Gift,
    description: 'Combos por tema com cálculo automático de economia em relação aos itens avulsos e disponibilidade.',
    phaseLabel: 'Prompt 6',
    tabs: ['Todos os kits', 'Por tema', 'Novo kit'],
    columnsHint: ['Kit', 'Tema', 'Itens', 'Preço do kit'],
    sampleRows: [
      { col1: 'Kit Festa Completo', col2: 'Clássico', col3: '14 itens', col4: 'R$ 1.850,00' },
      { col1: 'Kit Mesa Posta Rústica', col2: 'Rústico', col3: '6 itens', col4: 'R$ 690,00' },
      { col1: 'Kit Boho 15 Anos', col2: 'Boho', col3: '10 itens', col4: 'R$ 1.420,00' },
    ],
  },
  {
    id: 'galeria',
    label: 'Galeria de fotos',
    icon: Image,
    description: 'Álbuns de montagens realizadas vinculados aos produtos, orçamentos e vitrine online.',
    phaseLabel: 'Prompt 6',
    tabs: ['Álbuns', 'Montagens realizadas', 'Favoritas'],
    columnsHint: ['Álbum', 'Tema', 'Fotos', 'Vitrine'],
    sampleRows: [
      { col1: 'Casamento Jardim 2026', col2: 'Clássico', col3: '24 fotos', col4: 'Visível' },
      { col1: '15 Anos Rose Gold', col2: 'Luxo', col3: '18 fotos', col4: 'Visível' },
      { col1: 'Mesa Posta Outono', col2: 'Rústico', col3: '12 fotos', col4: 'Oculto' },
    ],
  },
  {
    id: 'vitrine',
    label: 'Vitrine Site (Catálogo)',
    icon: Store,
    description: 'Catálogo estático gratuito para celular e link da bio do Instagram, com pedido no WhatsApp.',
    phaseLabel: 'Prompt 20',
    tabs: ['Editor', 'Prévia celular', 'Disponibilidade', 'Publicar'],
    columnsHint: ['Seção', 'Itens', 'Valores', 'Situação'],
    sampleRows: [
      { col1: 'Kits por tema', col2: '8 kits', col3: 'Visíveis', col4: 'Publicado' },
      { col1: 'Mobiliário', col2: '42 itens', col3: 'Visíveis', col4: 'Publicado' },
      { col1: 'Louças e taças', col2: '65 itens', col3: 'Sob consulta', col4: 'Publicado' },
    ],
  },
  {
    id: 'financeiro',
    label: 'Financeiro',
    section: 'FINANCEIRO',
    icon: CircleDollarSign,
    description: 'Contas a receber e a pagar, fluxo de caixa, caixas do PDV, caução, comissões e resultado.',
    phaseLabel: 'Prompts 18 e 28',
    tabs: ['Resumo', 'Contas a receber', 'Contas a pagar', 'Fluxo de caixa', 'Metas & Cobrança', 'Caixas', 'Fornecedores'],
    columnsHint: ['Descrição', 'Vencimento', 'Tipo', 'Valor'],
    sampleRows: [
      { col1: 'Sinal LOC-2026-0041', col2: '16/12/2026', col3: 'Receita', col4: 'R$ 1.725,00' },
      { col1: 'Lavanderia Têxtil Express', col2: '20/12/2026', col3: 'Despesa', col4: 'R$ 640,00' },
      { col1: 'Saldo LOC-2026-0042', col2: '17/12/2026', col3: 'Receita', col4: 'R$ 3.445,00' },
    ],
  },
  {
    id: 'precificacao',
    label: 'Lucro & Precificação',
    icon: Percent,
    description: 'Simule custos reais, lucro líquido, desconto máximo seguro e impacto das taxas de cartão por evento.',
    phaseLabel: 'Prompt 26',
    tabs: ['Simulador de lucro', 'Cenários salvos', 'Premissas e taxas'],
    columnsHint: ['Indicador', 'Valor', 'Margem'],
    sampleRows: [],
  },
  {
    id: 'relatorios',
    label: 'Relatórios',
    icon: BarChart3,
    description: 'Faturamento, utilização de estoque, retorno (ROI) por peça, avarias, conversão e relatório mensal.',
    phaseLabel: 'Prompt 19',
    tabs: ['Faturamento', 'Estoque e ROI', 'Clientes', 'Orçamentos', 'Operação'],
    columnsHint: ['Relatório', 'Período', 'Destaque', 'Formato'],
    sampleRows: [
      { col1: 'Utilização de estoque', col2: 'Dez/2026', col3: '78% ocupação', col4: 'PDF · XLSX' },
      { col1: 'ROI por peça', col2: '2026', col3: 'Top: Cadeira Tiffany', col4: 'PDF · CSV' },
      { col1: 'Resumo do dono', col2: 'Dez/2026', col3: '1 página executiva', col4: 'PDF' },
    ],
  },
  {
    id: 'equipe',
    label: 'Equipe Usuários',
    section: 'ADMINISTRAÇÃO',
    icon: UserCog,
    description: 'Contas de acesso, papéis, matriz detalhada de permissões e atividade recente da equipe.',
    phaseLabel: 'Prompt 4',
    tabs: ['Usuários', 'Papéis e permissões', 'Atividade da equipe'],
    columnsHint: ['Usuário', 'Papel', 'Comissão', 'Status'],
    sampleRows: [
      { col1: 'Responsável Exemplo', col2: 'Administrador', col3: '0%', col4: 'Ativo' },
      { col1: 'Ana Paula Mendes', col2: 'Atendimento/Vendas', col3: '5%', col4: 'Ativo' },
      { col1: 'Carlos Lima', col2: 'Operação/Estoquista', col3: '0%', col4: 'Ativo' },
    ],
  },
  {
    id: 'administracao',
    label: 'Administração',
    icon: Building2,
    description: 'Dados da empresa, regras da locação, modelos de contrato, auditoria, lixeira e backup.',
    phaseLabel: 'Prompts 4 e 21',
    tabs: ['Empresa', 'Regras da locação', 'Modelos', 'Auditoria', 'Lixeira', 'Importar', 'Backup'],
    columnsHint: ['Regra', 'Valor atual', 'Observação', 'Edição'],
    sampleRows: [
      { col1: 'Devolução sugerida', col2: 'Evento + 2 dias', col3: 'Editável por contrato', col4: 'Configurado' },
      { col1: 'Folga de higienização', col2: '24 h louça · 48 h têxtil', col3: 'Bloqueio automático', col4: 'Configurado' },
      { col1: 'Regra de atraso', col2: 'Fixo/dia · Carência 4h', col3: 'Sem cobrança de diária', col4: 'Configurado' },
    ],
  },
  {
    id: 'configuracoes',
    label: 'Configurações',
    icon: SlidersHorizontal,
    description: 'Aparência do sistema, sistema de design (tokens e componentes), impressão, alertas e diagnóstico.',
    phaseLabel: 'Prompts 3 e 4',
    tabs: ['Aparência', 'Guia de Design', 'Impressão', 'Pagamentos', 'Alertas', 'Diagnóstico e logs'],
    columnsHint: [],
    sampleRows: [],
  },
];

export const MONTHLY_RENTALS_DATA = [
  { mes: 'Jan', valor: 20 },
  { mes: 'Fev', valor: 23 },
  { mes: 'Mar', valor: 26 },
  { mes: 'Abr', valor: 29 },
  { mes: 'Mai', valor: 31 },
  { mes: 'Jun', valor: 23 },
  { mes: 'Jul', valor: 30 },
  { mes: 'Ago', valor: 22 },
  { mes: 'Set', valor: 25 },
  { mes: 'Out', valor: 29 },
  { mes: 'Nov', valor: 29 },
  { mes: 'Dez', valor: 38 },
];

export const TOP_PRODUCTS_DATA = [
  { rank: 1, key: 'mesa' as const, name: 'Mesa Redonda', count: 78 },
  { rank: 2, key: 'cadeira' as const, name: 'Cadeira Tiffany', count: 72 },
  { rank: 3, key: 'toalha' as const, name: 'Toalha de Mesa', count: 65 },
  { rank: 4, key: 'aparador' as const, name: 'Aparador Decorativo', count: 54 },
  { rank: 5, key: 'kit' as const, name: 'Kit Festa Completo', count: 48 },
];

export const UPCOMING_EVENTS_DATA = [
  {
    id: 'evt-1',
    date: '17/12',
    time: '18:00',
    title: 'Aniversário 15 Anos',
    tag: 'Locação',
    dotColor: '#163BB8',
    tagBg: '#E8EEFC',
    tagColor: '#163BB8',
  },
  {
    id: 'evt-2',
    date: '18/12',
    time: '14:00',
    title: 'Casamento',
    tag: 'Confirmado',
    dotColor: '#16A34A',
    tagBg: '#E7F8EE',
    tagColor: '#15803D',
  },
  {
    id: 'evt-3',
    date: '20/12',
    time: '19:00',
    title: 'Confraternização',
    tag: 'Orçamento',
    dotColor: '#B9913F',
    tagBg: '#FBF4E4',
    tagColor: '#8B6822',
  },
];

export const FINANCIAL_TREND_DATA = [
  { d: 'S1', receita: 12400 },
  { d: 'S2', receita: 16800 },
  { d: 'S3', receita: 15900 },
  { d: 'S4', receita: 22400 },
  { d: 'S5', receita: 25100 },
  { d: 'S6', receita: 32680 },
];

export const DESIGN_COLOR_TOKENS = [
  { name: 'Azul Royal Principal', token: '--primary', hex: '#163BB8', usage: 'Item ativo, gráficos e CTAs' },
  { name: 'Azul Royal Claro', token: '--primary-light', hex: '#2553E8', usage: 'Gradientes e estados hover' },
  { name: 'Menu Azul Escuro', token: '--sidebar-start', hex: '#071342', usage: 'Topo do menu lateral escuro' },
  { name: 'Dourado Champanhe', token: '--gold', hex: '#DFBC72', usage: 'Emblema, tipografia de destaque e frisos' },
  { name: 'Fundo Gelo Royal', token: '--bg-app', hex: '#F1F5FC', usage: 'Tela principal e respiro' },
  { name: 'Texto Principal', token: '--text-main', hex: '#0E1A3B', usage: 'Títulos e leitura de alta nitidez' },
  { name: 'Texto Suave', token: '--text-muted', hex: '#526082', usage: 'Subtítulos e metadados' },
  { name: 'Borda Cartão', token: '--card-border', hex: '#DCE3F2', usage: 'Contornos sutis de 1px' },
  { name: 'Selo Vinho', token: '--wine', hex: '#B0185A', usage: 'Pendências de Locação e Etapas' },
  { name: 'Sucesso', token: '--success', hex: '#16A34A', usage: 'Confirmações, WhatsApp e altas' },
  { name: 'Alerta', token: '--warning', hex: '#F59E0B', usage: 'Atenção e prazos próximos' },
  { name: 'Perigo', token: '--danger', hex: '#DC2626', usage: 'Atrasos, erros e despesas' },
];
