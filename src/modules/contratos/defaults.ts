import type {
  ContractClauseConfig,
  ContractDocumentTemplate,
  ContractStatus,
  DamageTableEntry,
} from './types';

export const CONTRACT_LEGAL_WARNING =
  'Modelo de partida. Revise com um advogado antes de usar.';

export const CONTRACT_STATUS_META: Record<
  ContractStatus,
  { label: string; bg: string; color: string }
> = {
  rascunho: { label: 'Rascunho', bg: '#F3F4F6', color: '#4B5563' },
  aguardando_assinatura: { label: 'Aguardando assinatura', bg: '#FEF3C7', color: '#B45309' },
  assinado: { label: 'Assinado', bg: '#E7F8EE', color: '#15803D' },
  aditado: { label: 'Aditado', bg: '#DBEAFE', color: '#1D4ED8' },
  encerrado: { label: 'Encerrado', bg: '#E8EEFC', color: '#163BB8' },
  cancelado: { label: 'Cancelado', bg: '#FEE2E2', color: '#B91C1C' },
};

export const CONTRACT_VARIABLES_HELP = [
  '{{empresa.nome}}',
  '{{empresa.documento}}',
  '{{cliente.nome}}',
  '{{cliente.documento}}',
  '{{cliente.telefone}}',
  '{{cliente.autorizados}}',
  '{{evento.tipo}}',
  '{{evento.local}}',
  '{{data_retirada}}',
  '{{data_evento}}',
  '{{data_devolucao}}',
  '{{itens}}',
  '{{valor_total}}',
  '{{valor_sinal}}',
  '{{valor_saldo}}',
  '{{valor_caucao}}',
  '{{regra_atraso}}',
  '{{politica_cancelamento}}',
] as const;

export const DEFAULT_DAMAGE_TABLE: DamageTableEntry[] = [
  { id: 'dmg-1', categoria: 'Mobiliário', tipoDano: 'Risco profundo, trinca ou pé quebrado', regraCobranca: 'Valor de reposição ou conserto orçado', aproveitavel: true },
  { id: 'dmg-2', categoria: 'Mobiliário', tipoDano: 'Cola, prego, parafuso ou pintura não removível', regraCobranca: 'Reposição integral do item', aproveitavel: false },
  { id: 'dmg-3', categoria: 'Louças e taças', tipoDano: 'Quebra, lasca ou extravio acima da tolerância', regraCobranca: '100% do valor de reposição por peça', aproveitavel: false },
  { id: 'dmg-4', categoria: 'Têxteis e toalhas', tipoDano: 'Mancha permanente (vinho, ferrugem, cera de vela)', regraCobranca: '50% ou reposição se irrecuperável', aproveitavel: false },
  { id: 'dmg-5', categoria: 'Têxteis e toalhas', tipoDano: 'Rasgo, furo ou queimadura', regraCobranca: '100% do valor de reposição', aproveitavel: false },
  { id: 'dmg-6', categoria: 'Geral / Retornáveis', tipoDano: 'Engradado, rack ou caixa não devolvida', regraCobranca: 'Valor de reposição da embalagem retornável', aproveitavel: false },
];

export function buildBaseClauses(mode: 'retirada' | 'entrega' | 'kit' | 'balcao'): ContractClauseConfig[] {
  const deliveryLine =
    mode === 'entrega'
      ? 'A LOCADORA realizará entrega, montagem e desmontagem no endereço {{evento.local}} dentro da janela acordada, sendo de responsabilidade do LOCATÁRIO garantir acesso livre, elevador ou autorização do local.'
      : mode === 'retirada'
      ? 'O LOCATÁRIO (ou pessoa autorizada) fará a retirada e devolução diretamente no depósito da LOCADORA, conferindo as peças na saída e na volta.'
      : mode === 'kit'
      ? 'Este contrato abrange o conjunto temático (Kit) discriminado abaixo, com eventuais serviços de montagem combinados entre as partes.'
      : 'Na modalidade rápida de balcão, a retirada é imediata e a devolução deve ocorrer no prazo combinado em {{data_devolucao}}.';

  return [
    {
      id: 'cl-1',
      numero: 1,
      titulo: 'Qualificação das partes',
      texto: 'LOCADORA: {{empresa.nome}} ({{empresa.documento}}), situada em {{empresa.endereco}}, contato {{empresa.telefone}}. LOCATÁRIO(A): {{cliente.nome}} ({{cliente.documento}}), telefone {{cliente.telefone}}. Pessoas autorizadas a retirar: {{cliente.autorizados}}.',
      obrigatoria: true,
      ativa: true,
    },
    {
      id: 'cl-2',
      numero: 2,
      titulo: 'Objeto da locação',
      texto: 'O presente contrato tem por objeto a locação temporária dos bens descritos abaixo, conferidos em perfeito estado de uso e conservação (padrão A, salvo observação no Anexo A): {{itens}}.',
      obrigatoria: true,
      ativa: true,
    },
    {
      id: 'cl-3',
      numero: 3,
      titulo: 'Valor único, sinal, saldo e caução',
      texto: 'O valor total desta locação é ÚNICO pelo período combinado (NÃO é cobrança por diária): {{valor_total}}. Sinal para reserva: {{valor_sinal}}. Saldo restante: {{valor_saldo}}, com vencimento combinado antes da saída/evento. Caução de garantia (devolvida após conferência sem avarias): {{valor_caucao}}.',
      obrigatoria: true,
      ativa: true,
    },
    {
      id: 'cl-4',
      numero: 4,
      titulo: 'Prazo, evento e devolução',
      texto: 'Retirada/entrega em: {{data_retirada}}. Evento ({{evento.tipo}}) em: {{data_evento}}, no local: {{evento.local}}. Devolução obrigatória até: {{data_devolucao}}.',
      obrigatoria: true,
      ativa: true,
    },
    {
      id: 'cl-5',
      numero: 5,
      titulo: 'Obrigações da locadora',
      texto: 'Entregar os bens limpos, higienizados e em perfeitas condições de uso na data combinada, emitir romaneio de saída (Anexo A) e prestar orientação básica sobre cuidados de manuseio.',
      obrigatoria: true,
      ativa: true,
    },
    {
      id: 'cl-6',
      numero: 6,
      titulo: 'Obrigações do locatário',
      texto: 'Guardar e conservar os itens com zelo; utilizá-los exclusivamente no evento e endereço informados; NÃO sublocar nem emprestar a terceiros; NÃO pregar, furar, colar, pintar ou alterar peças; manter cuidado com fogo, velas, fogos de artifício e líquidos; supervisionar crianças próximas a vidros/louças; devolver os itens com limpeza básica (sem restos de comida).',
      obrigatoria: true,
      ativa: true,
    },
    {
      id: 'cl-7',
      numero: 7,
      titulo: 'Quebra, perda, dano e furto',
      texto: 'Em caso de quebra, perda, dano ou furto, o LOCATÁRIO ressarcirá o valor de reposição constante no Anexo B, respeitada a tolerância de quebra configurada para louças e taças quando aplicável.',
      obrigatoria: true,
      ativa: true,
    },
    {
      id: 'cl-8',
      numero: 8,
      titulo: 'Devolução e atraso (sem cobrança de diária)',
      texto: 'Caso a devolução não ocorra na data e hora combinadas ({{data_devolucao}}), aplica-se a regra de atraso vigente (não é nova diária): {{regra_atraso}}. Após o prazo máximo previsto nas regras da empresa, peças não devolvidas poderão ser cobradas pelo valor integral de reposição.',
      obrigatoria: true,
      ativa: true,
    },
    {
      id: 'cl-9',
      numero: 9,
      titulo: 'Higienização e taxa de limpeza',
      texto: 'A higienização comum já está incluída. Devoluções com sujeira pesada (cera derretida, gordura excessiva, tinta, lama ou resíduos que exijam lavagem especial) estarão sujeitas à taxa extra de limpeza.',
      obrigatoria: false,
      ativa: true,
    },
    {
      id: 'cl-10',
      numero: 10,
      titulo: 'Cancelamento e remarcação',
      texto: 'Em caso de cancelamento ou remarcação pelo LOCATÁRIO, valem as faixas abaixo (conforme Anexo D): {{politica_cancelamento}}.',
      obrigatoria: true,
      ativa: true,
    },
    {
      id: 'cl-11',
      numero: 11,
      titulo: 'Caução, garantia e retenção',
      texto: 'Havendo caução registrada ({{valor_caucao}}), ela será devolvida integralmente após conferência de retorno sem pendências, ou abatida de eventuais avarias, perdas, limpeza especial ou atraso comprovados.',
      obrigatoria: false,
      ativa: true,
    },
    {
      id: 'cl-12',
      numero: 12,
      titulo: 'Chuva, força maior e impedimentos do local',
      texto: 'Eventos ao ar livre exigem área coberta para proteção contra chuva, sol forte ou vento. Em casos de força maior comprovada, as partes negociarão nova data conforme disponibilidade do estoque.',
      obrigatoria: false,
      ativa: true,
    },
    {
      id: 'cl-13',
      numero: 13,
      titulo: 'Montagem, desmontagem e acesso',
      texto: deliveryLine,
      obrigatoria: true,
      ativa: true,
    },
    {
      id: 'cl-14',
      numero: 14,
      titulo: 'Aditivos e alterações',
      texto: 'Depois de assinado, este contrato não pode ter valores, itens ou datas alterados diretamente. Qualquer mudança dependerá de disponibilidade e será registrada por Termo Aditivo numerado (versão 2, 3...).',
      obrigatoria: true,
      ativa: true,
    },
    {
      id: 'cl-15',
      numero: 15,
      titulo: 'Proteção de dados (LGPD)',
      texto: 'Os dados pessoais informados neste contrato serão usados exclusivamente para execução da locação, emissão de documentos, contato operacional e cumprimento de obrigações legais, em conformidade com a Lei Geral de Proteção de Dados (Lei nº 13.709/2018).',
      obrigatoria: true,
      ativa: true,
    },
    {
      id: 'cl-16',
      numero: 16,
      titulo: 'Disposições gerais e foro',
      texto: 'As partes elegem o foro da comarca da sede da LOCADORA para resolver eventuais questões deste contrato. Este documento utiliza assinatura eletrônica simples, com código de verificação e hash SHA-256 de integridade.',
      obrigatoria: true,
      ativa: true,
    },
  ];
}

export const DEFAULT_CONTRACT_TEMPLATES: ContractDocumentTemplate[] = [
  {
    id: 'ctpl-retirada',
    kind: 'retirada_cliente',
    nome: 'Retirada pelo cliente',
    descricao: 'Quando o próprio cliente ou terceiro autorizado busca e devolve no depósito.',
    versao: 'v1.0',
    atualizadoEm: '2026-12-19',
    cabecalhoIntro:
      'Pelo presente instrumento particular de locação de bens móveis para eventos (modalidade Retirada pelo Cliente), as partes abaixo firmam os termos e condições em português claro.',
    clausulas: buildBaseClauses('retirada'),
  },
  {
    id: 'ctpl-entrega',
    kind: 'entrega_montagem',
    nome: 'Entrega e montagem',
    descricao: 'Ideal para casamentos, eventos corporativos e festas com equipe de entrega e montagem.',
    versao: 'v1.0',
    atualizadoEm: '2026-12-19',
    cabecalhoIntro:
      'Pelo presente instrumento particular de locação com serviço de Entrega e Montagem, as partes ajustam o uso temporário dos itens e o acesso ao local do evento.',
    clausulas: buildBaseClauses('entrega'),
  },
  {
    id: 'ctpl-kit',
    kind: 'kit_tema',
    nome: 'Kit / tema',
    descricao: 'Voltado para pacotes temáticos fechados e decoração completa.',
    versao: 'v1.0',
    atualizadoEm: '2026-12-19',
    cabecalhoIntro:
      'Pelo presente instrumento particular de locação de Kit / Tema decorativo completo, as partes definem os itens que compõem o conjunto e as regras de preservação.',
    clausulas: buildBaseClauses('kit'),
  },
  {
    id: 'ctpl-balcao',
    kind: 'rapida_balcao',
    nome: 'Locação rápida de balcão',
    descricao: 'Modelo enxuto para retiradas de última hora com devolução rápida.',
    versao: 'v1.0',
    atualizadoEm: '2026-12-19',
    cabecalhoIntro:
      'Termo simplificado de Locação Rápida de Balcão: retirada imediata mediante conferência, valor único e devolução na data combinada.',
    clausulas: buildBaseClauses('balcao'),
  },
];
