/**
 * Definição oficial das tabelas iniciais do ZiNC (Prompt 1 — Migração 001).
 * Todas as tabelas de negócio possuem:
 *   id (UUID), numero (opcional), criado_em, atualizado_em, criado_por,
 *   excluido_em (soft delete) e demonstracao (boolean).
 */

export const ZINC_TABLES = [
  // Configuração, acesso e sistema
  'configuracoes',
  'usuarios',
  'papeis',
  'permissoes',
  'auditoria',
  'erros',
  'notificacoes',
  // Clientes
  'clientes',
  'enderecos_cliente',
  'documentos_cliente',
  'autorizados_retirada',
  // Catálogo e estoque
  'categorias',
  'produtos',
  'variacoes',
  'unidades',
  'kits',
  'kit_itens',
  'locais_estoque',
  'movimentacoes_estoque',
  'manutencoes',
  // Locais e atendimento
  'locais_evento',
  'orcamentos',
  'orcamento_itens',
  // Locação e contratos
  'locacoes',
  'locacao_itens',
  'locacao_historico',
  'reservas',
  'contratos',
  'contrato_versoes',
  'aditivos',
  'saidas',
  'devolucoes',
  'devolucao_itens',
  'tabela_danos',
  'cobrancas_dano',
  // Financeiro e PDV
  'pagamentos',
  'lancamentos',
  'caixas',
  'caixa_movimentos',
  'vendas',
  'venda_itens',
  // Central de WhatsApp e tarefas
  'atendimentos',
  'tarefas',
  'mensagens_whatsapp',
  'modelos_mensagem',
  'automacoes_whatsapp',
  // Mídia e backups
  'midias',
  'albuns',
  'backups',
] as const;

export const ZINC_INFRA_TABLES = ['sequencias', 'schema_migrations'] as const;

export type ZincTableName = (typeof ZINC_TABLES)[number];
export type ZincInfraTableName = (typeof ZINC_INFRA_TABLES)[number];
export type AnyZincTableName = ZincTableName | ZincInfraTableName;

export const ALL_ZINC_STORES: readonly AnyZincTableName[] = [
  ...ZINC_TABLES,
  ...ZINC_INFRA_TABLES,
];

/**
 * Gera SQL DDL inicial parametrizado para o banco SQLite (modo Desktop Electron).
 */
export function buildInitialSqliteDdl(): string[] {
  const statements = ZINC_TABLES.map(
    (table) => `
CREATE TABLE IF NOT EXISTS ${table} (
  id TEXT PRIMARY KEY,
  numero TEXT,
  dados TEXT NOT NULL DEFAULT '{}',
  criado_em TEXT NOT NULL,
  atualizado_em TEXT NOT NULL,
  criado_por TEXT NOT NULL DEFAULT 'sistema',
  excluido_em TEXT,
  demonstracao INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_${table}_numero ON ${table}(numero);
CREATE INDEX IF NOT EXISTS idx_${table}_excluido ON ${table}(excluido_em);
CREATE INDEX IF NOT EXISTS idx_${table}_demo ON ${table}(demonstracao);
`.trim()
  );

  statements.push(`
CREATE TABLE IF NOT EXISTS sequencias (
  id TEXT PRIMARY KEY,
  prefixo TEXT NOT NULL,
  ano INTEGER NOT NULL,
  ultimo_valor INTEGER NOT NULL DEFAULT 0,
  atualizado_em TEXT NOT NULL
);`.trim());

  statements.push(`
CREATE TABLE IF NOT EXISTS schema_migrations (
  id TEXT PRIMARY KEY,
  version INTEGER NOT NULL UNIQUE,
  name TEXT NOT NULL,
  applied_em TEXT NOT NULL
);`.trim());

  return statements;
}
