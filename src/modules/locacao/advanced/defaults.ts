import type {
  DamageRuleItem,
  EventVenue,
  OptionHold,
  RentalAddendum,
  WaitlistEntry,
} from './types';

export const DEFAULT_ADDENDUMS: RentalAddendum[] = [
  {
    id: 'adt-1',
    numero: 'ADT-2026-0001',
    rentalId: 'loc-142',
    rentalNumero: 'LOC-2026-0142',
    clienteNome: 'Lucas & Camila Ferreira',
    versaoContrato: 2,
    tipo: 'acrescentar_item',
    descricao: 'Acréscimo de 10 Cadeiras Tiffany Brancas para mesa de padrinhos',
    diferencaCents: 14000,
    itemProductId: 'prd-cad-001',
    itemNome: 'Cadeira Tiffany Branca',
    itemQtd: 10,
    assinado: true,
    criadoEm: '2026-12-16 15:20',
    criadoPor: 'Responsável Exemplo',
  },
];

export const DEFAULT_OPTION_HOLDS: OptionHold[] = [
  {
    id: 'opt-1',
    clienteNome: 'Patrícia Eventos',
    clienteTelefone: '(11) 98234-1122',
    productId: 'prd-cad-001',
    produtoNome: 'Cadeira Tiffany Branca',
    quantidade: 20,
    dataRetirada: '2026-12-26',
    dataDevolucao: '2026-12-29',
    expiraEmIso: '2026-12-20T18:00:00.000Z',
    status: 'ativa',
  },
];

export const DEFAULT_WAITLIST: WaitlistEntry[] = [
  {
    id: 'wl-1',
    clienteNome: 'Marina Oliveira',
    clienteTelefone: '(11) 97122-3344',
    productId: 'prd-cad-001',
    produtoNome: 'Cadeira Tiffany Branca',
    quantidade: 40,
    dataDesejada: '2026-12-20',
    status: 'aguardando',
    criadoEm: '2026-12-18',
  },
];

export const DEFAULT_VENUES: EventVenue[] = [
  {
    id: 'ven-1',
    nome: 'Chácara Bela Vista',
    tipo: 'chacara',
    endereco: 'Estrada do Jardim, 420 · Vila Nova',
    contato: 'Sr. Roberto · (11) 98888-1111',
    horarioMontagem: '08:00 às 17:00',
    acessoCaminhao: true,
    temElevador: false,
    energia220v: true,
    restricoes: 'Proibido pregos nas árvores e som alto após 22h.',
    eventosRealizados: 14,
  },
  {
    id: 'ven-2',
    nome: 'Auditório Horizon',
    tipo: 'salao',
    endereco: 'Av. Eng. Berrini, 900 · Torre B',
    contato: 'Portaria Corporativa · (11) 3040-2000',
    horarioMontagem: '07:00 às 10:00 (doca)',
    acessoCaminhao: true,
    temElevador: true,
    energia220v: true,
    restricoes: 'Obrigatório lista prévia de CPF da equipe 24h antes.',
    eventosRealizados: 6,
  },
  {
    id: 'ven-3',
    nome: 'Clube Harmonia',
    tipo: 'buffet',
    endereco: 'Rua das Acácias, 88 · Moema',
    contato: 'Fernanda · (11) 99100-5500',
    horarioMontagem: '09:00 às 16:00',
    acessoCaminhao: false,
    temElevador: true,
    energia220v: false,
    restricoes: 'Somente vans/VUC. Uso de feltro embaixo dos móveis.',
    eventosRealizados: 9,
  },
];

export const DEFAULT_DAMAGE_RULES: DamageRuleItem[] = [
  { id: 'dr-1', categoria: 'Têxteis', tipoDano: 'Mancha de vinho / gordura leve', modo: 'fixo', valorFixoCents: 3500, percentual: 0, aproveitavel: true, exigeFotoAcimaCents: 3000 },
  { id: 'dr-2', categoria: 'Têxteis', tipoDano: 'Cera de vela / queimado / rasgo', modo: 'reposicao_total', valorFixoCents: 0, percentual: 100, aproveitavel: false, exigeFotoAcimaCents: 5000 },
  { id: 'dr-3', categoria: 'Mobiliário', tipoDano: 'Risco profundo ou trinca reparável', modo: 'percentual_reposicao', valorFixoCents: 0, percentual: 35, aproveitavel: true, exigeFotoAcimaCents: 5000 },
  { id: 'dr-4', categoria: 'Louças e taças', tipoDano: 'Quebra / lasca / faltando peça', modo: 'reposicao_total', valorFixoCents: 0, percentual: 100, aproveitavel: false, exigeFotoAcimaCents: 4000 },
  { id: 'dr-5', categoria: 'Retornáveis', tipoDano: 'Engradado / rack não devolvido', modo: 'fixo', valorFixoCents: 9500, percentual: 0, aproveitavel: false, exigeFotoAcimaCents: 5000 },
];
