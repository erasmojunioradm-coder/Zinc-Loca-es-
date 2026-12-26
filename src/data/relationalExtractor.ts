import type { RelationalSyncBatch, RelationalSyncRow } from './types';
import { STORAGE_KEYS } from '../config/storageKeys';
import { APP_TABLES, type AppTableName } from './schema';

const ZINC_TABLE_SET = new Set<string>(APP_TABLES);

/**
 * Ordem canônica das 27 chaves de negócio para migração segura
 * (da base de acesso/configurações -> catálogos -> operações -> finanças -> apoio).
 */
export const ZINC_MIGRATABLE_KEYS: readonly string[] = [
  STORAGE_KEYS.acesso,
  STORAGE_KEYS.catalogo,
  STORAGE_KEYS.precificacao,
  STORAGE_KEYS.clientes,
  STORAGE_KEYS.kitsGaleria,
  STORAGE_KEYS.orcamentos,
  STORAGE_KEYS.locacoes,
  STORAGE_KEYS.locacaoAvancada,
  STORAGE_KEYS.contratos,
  STORAGE_KEYS.estoque,
  STORAGE_KEYS.operacao,
  STORAGE_KEYS.checklists,
  STORAGE_KEYS.logistica,
  STORAGE_KEYS.compras,
  STORAGE_KEYS.financeiro,
  STORAGE_KEYS.financeiroMetas,
  STORAGE_KEYS.contador,
  STORAGE_KEYS.pdv,
  STORAGE_KEYS.whatsapp,
  STORAGE_KEYS.agenda,
  STORAGE_KEYS.fidelizacao,
  STORAGE_KEYS.calculadora,
  STORAGE_KEYS.salao2d,
  STORAGE_KEYS.assistente,
  STORAGE_KEYS.vitrine,
  STORAGE_KEYS.alertPrefs,
  STORAGE_KEYS.backup,
] as const;

export const ZINC_MIGRATABLE_KEY_SET = new Set<string>(ZINC_MIGRATABLE_KEYS);

function isObj(v: unknown): v is Record<string, unknown> {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

function asArray(v: unknown): Record<string, unknown>[] {
  if (!Array.isArray(v)) return [];
  return v.filter((item): item is Record<string, unknown> => isObj(item));
}

function safeId(raw: unknown, prefix: string, index: number): string {
  if (typeof raw === 'string' && raw.trim().length > 0) {
    return raw.trim();
  }
  return `${prefix}_${index}`;
}

const FACTORY_DEMO_ADDENDUM_IDS = new Set(['adt-1']);
const FACTORY_DEMO_OPTION_HOLD_IDS = new Set(['opt-1']);
const FACTORY_DEMO_QUOTE_IDS = new Set(['orc-1', 'orc-2']);
const FACTORY_DEMO_MANUAL_RECEIVABLE_IDS = new Set(['rec-man-001']);
const FACTORY_DEMO_PAYABLE_IDS = new Set([
  'pag-001',
  'pag-002',
  'pag-003',
  'pag-004',
  'pag-005',
  'pag-006',
]);
const FACTORY_DEMO_STOCK_MOVEMENT_IDS = new Set(['smv-1', 'smv-2', 'smv-3', 'smv-4']);
const FACTORY_DEMO_MAINTENANCE_IDS = new Set(['os-1', 'os-2']);
const FACTORY_DEMO_WA_QUEUE_IDS = new Set(['wa-q1', 'wa-q2', 'wa-q3', 'wa-q4']);
const FACTORY_DEMO_WA_FUNNEL_IDS = new Set(['fn-1', 'fn-2', 'fn-3', 'fn-4']);

/**
 * Mapa de IDs de exemplo de fábrica nas tabelas relacionais (garante remoção completa na limpeza de demonstração).
 */
export const FACTORY_DEMO_RELATIONAL_IDS: Partial<Record<AppTableName, readonly string[]>> = {
  aditivos: ['adt-1'],
  reservas: ['opt-1'],
  orcamentos: ['orc-1', 'orc-2'],
  lancamentos: [
    'rec:rec-man-001',
    'pag:pag-001',
    'pag:pag-002',
    'pag:pag-003',
    'pag:pag-004',
    'pag:pag-005',
    'pag:pag-006',
  ],
  movimentacoes_estoque: ['smv-1', 'smv-2', 'smv-3', 'smv-4'],
  manutencoes: ['os-1', 'os-2'],
  atendimentos: ['fn-1', 'fn-2', 'fn-3', 'fn-4'],
  mensagens_whatsapp: ['wa-q1', 'wa-q2', 'wa-q3', 'wa-q4'],
};

function toSyncRow(
  item: Record<string, unknown>,
  fallbackPrefix: string,
  index: number,
  options?: {
    idKey?: string;
    numeroKey?: string;
    createdKey?: string;
    updatedKey?: string;
    demoKey?: string;
    deletedKey?: string;
    factoryDemoIds?: ReadonlySet<string>;
  }
): RelationalSyncRow {
  const id = safeId(item[options?.idKey ?? 'id'], fallbackPrefix, index);
  const numeroVal = options?.numeroKey ? item[options.numeroKey] : item.numero;
  const numero =
    typeof numeroVal === 'string' && numeroVal.trim().length > 0 ? numeroVal.trim() : null;
  const createdRaw = options?.createdKey ? item[options.createdKey] : item.criadoEm ?? item.criado_em;
  const updatedRaw = options?.updatedKey
    ? item[options.updatedKey]
    : item.atualizadoEm ?? item.atualizado_em;
  const demoVal = options?.demoKey ? item[options.demoKey] : item.demonstracao;
  const deletedRaw = options?.deletedKey
    ? item[options.deletedKey]
    : item.excluidoEm ?? item.excluido_em;
  const isFactoryDemo = demoVal !== false && Boolean(options?.factoryDemoIds?.has(id));

  return {
    id,
    numero,
    criado_em: typeof createdRaw === 'string' && createdRaw ? createdRaw : undefined,
    atualizado_em: typeof updatedRaw === 'string' && updatedRaw ? updatedRaw : undefined,
    criado_por: typeof item.criadoPor === 'string' ? item.criadoPor : 'migracao_localStorage',
    excluido_em: typeof deletedRaw === 'string' && deletedRaw ? deletedRaw : null,
    demonstracao: demoVal === true || isFactoryDemo,
    dados: item,
  };
}

function makeBatch(table: AppTableName, rows: RelationalSyncRow[]): RelationalSyncBatch {
  return { table, rows };
}

/**
 * Calcula hash SHA-256 em hex (WebCrypto ou fallback determinístico FNV+SHA-like em ambientes sem subtle).
 */
export async function sha256HexFast(text: string): Promise<string> {
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.subtle) {
    const bytes = new TextEncoder().encode(text);
    const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  // Fallback determinístico multi-pass 256-bit quando WebCrypto subtle não estiver disponível
  const h = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    for (let s = 0; s < 8; s += 1) {
      h[s] = Math.imul(h[s] ^ (code + i + s * 31), 0x01000193) >>> 0;
    }
  }
  return Array.from(h)
    .map((n) => n.toString(16).padStart(8, '0'))
    .join('');
}

/**
 * Conta registros de domínio dentro do payload JSON de cada chave `locadecora_*`.
 */
export function countModuleRecords(storageKey: string, parsed: unknown): number {
  if (Array.isArray(parsed)) return parsed.length;
  if (!isObj(parsed)) return 0;

  switch (storageKey) {
    case STORAGE_KEYS.acesso:
      return (
        asArray(parsed.users).length +
        asArray(parsed.roles).length +
        asArray(parsed.auditLogs).length +
        asArray(parsed.trashItems).length
      );
    case STORAGE_KEYS.catalogo:
      return asArray(parsed.categories).length + asArray(parsed.items).length;
    case STORAGE_KEYS.kitsGaleria:
      return (
        asArray(parsed.kits).length +
        asArray(parsed.albums).length +
        asArray(parsed.photos).length
      );
    case STORAGE_KEYS.locacaoAvancada:
      return (
        asArray(parsed.addendums).length +
        asArray(parsed.optionHolds).length +
        asArray(parsed.waitlist).length +
        asArray(parsed.venues).length +
        asArray(parsed.damageRules).length
      );
    case STORAGE_KEYS.contratos:
      return asArray(parsed.templates).length + asArray(parsed.contracts).length;
    case STORAGE_KEYS.estoque:
      return (
        asArray(parsed.allocations).length +
        asArray(parsed.onStreet).length +
        asArray(parsed.movements).length +
        asArray(parsed.maintenanceOrders).length +
        asArray(parsed.inventorySessions).length +
        asArray(parsed.cyclicSchedules).length +
        asArray(parsed.lostDemands).length +
        asArray(parsed.replenishments).length +
        asArray(parsed.locations).length +
        asArray(parsed.thirdPartyItems).length
      );
    case STORAGE_KEYS.operacao:
      return (
        asArray(parsed.dailySteps).length +
        (isObj(parsed.cardsByRentalId) ? Object.keys(parsed.cardsByRentalId).length : 0)
      );
    case STORAGE_KEYS.checklists:
      return (
        asArray(parsed.templates).length +
        (isObj(parsed.progressByRentalId) ? Object.keys(parsed.progressByRentalId).length : 0)
      );
    case STORAGE_KEYS.financeiro:
      return (
        asArray(parsed.accounts).length +
        asArray(parsed.suppliers).length +
        asArray(parsed.manualReceivables).length +
        asArray(parsed.deposits).length +
        asArray(parsed.payables).length +
        asArray(parsed.paidCommissions).length +
        asArray(parsed.statementLines).length
      );
    case STORAGE_KEYS.pdv:
      return (
        (isObj(parsed.register) ? 1 : 0) +
        asArray(parsed.sales).length +
        asArray(parsed.suspended).length +
        asArray(parsed.pastRegisters).length
      );
    case STORAGE_KEYS.whatsapp:
      return (
        asArray(parsed.queue).length +
        asArray(parsed.funnel).length +
        asArray(parsed.templates).length +
        asArray(parsed.automations).length +
        asArray(parsed.notes).length +
        asArray(parsed.dispatchLogs).length
      );
    case STORAGE_KEYS.agenda:
      return asArray(parsed.customEntries).length;
    case STORAGE_KEYS.backup:
      return asArray(parsed.backups).length;
    default: {
      let sum = 0;
      let hasArrays = false;
      for (const val of Object.values(parsed)) {
        if (Array.isArray(val)) {
          sum += val.length;
          hasArrays = true;
        }
      }
      return hasArrays ? sum : 1;
    }
  }
}

/**
 * Extrai lotes relacionais normalizados para manter as 49 tabelas de domínio
 * do schema v3 sincronizadas em tempo real com cada módulo salvo.
 */
export function extractRelationalBatchesForModule(
  storageKey: string,
  parsed: unknown
): RelationalSyncBatch[] {
  const batches: RelationalSyncBatch[] = [];

  if (storageKey === STORAGE_KEYS.clientes) {
    batches.push(
      makeBatch(
        'clientes',
        asArray(parsed).map((c, idx) =>
          toSyncRow(c, 'cli', idx, { numeroKey: 'codigo' })
        )
      )
    );
    return batches;
  }

  if (storageKey === STORAGE_KEYS.locacoes) {
    batches.push(
      makeBatch(
        'locacoes',
        asArray(parsed).map((r, idx) => toSyncRow(r, 'loc', idx))
      )
    );
    return batches;
  }

  if (storageKey === STORAGE_KEYS.orcamentos) {
    batches.push(
      makeBatch(
        'orcamentos',
        asArray(parsed).map((q, idx) =>
          toSyncRow(q, 'orc', idx, { factoryDemoIds: FACTORY_DEMO_QUOTE_IDS })
        )
      )
    );
    return batches;
  }

  if (!isObj(parsed)) return batches;

  switch (storageKey) {
    case STORAGE_KEYS.acesso: {
      batches.push(
        makeBatch(
          'usuarios',
          asArray(parsed.users).map((u, idx) => toSyncRow(u, 'usr', idx))
        ),
        makeBatch(
          'papeis',
          asArray(parsed.roles).map((r, idx) => toSyncRow(r, 'role', idx))
        ),
        makeBatch(
          'auditoria',
          asArray(parsed.auditLogs).map((a, idx) => toSyncRow(a, 'aud', idx))
        ),
        makeBatch('configuracoes', [
          {
            id: 'cfg_empresa_regras',
            dados: {
              chave: 'empresa_regras',
              company: parsed.company,
              rentalRules: parsed.rentalRules,
              inactivityMinutes: parsed.inactivityMinutes,
              maskCpfDefault: parsed.maskCpfDefault,
              printFormat: parsed.printFormat,
            },
          },
        ])
      );
      break;
    }

    case STORAGE_KEYS.catalogo: {
      batches.push(
        makeBatch(
          'categorias',
          asArray(parsed.categories).map((c, idx) => toSyncRow(c, 'cat', idx))
        ),
        makeBatch(
          'produtos',
          asArray(parsed.items).map((p, idx) =>
            toSyncRow(p, 'prd', idx, { numeroKey: 'codigo' })
          )
        )
      );
      break;
    }

    case STORAGE_KEYS.kitsGaleria: {
      batches.push(
        makeBatch(
          'kits',
          asArray(parsed.kits).map((k, idx) =>
            toSyncRow(k, 'kit', idx, { numeroKey: 'codigo' })
          )
        ),
        makeBatch(
          'albuns',
          asArray(parsed.albums).map((a, idx) => toSyncRow(a, 'alb', idx))
        )
      );
      break;
    }

    case STORAGE_KEYS.locacaoAvancada: {
      batches.push(
        makeBatch(
          'aditivos',
          asArray(parsed.addendums).map((a, idx) =>
            toSyncRow(a, 'adt', idx, { factoryDemoIds: FACTORY_DEMO_ADDENDUM_IDS })
          )
        ),
        makeBatch(
          'reservas',
          asArray(parsed.optionHolds).map((o, idx) =>
            toSyncRow(o, 'opt', idx, { factoryDemoIds: FACTORY_DEMO_OPTION_HOLD_IDS })
          )
        ),
        makeBatch(
          'locais_evento',
          asArray(parsed.venues).map((v, idx) => toSyncRow(v, 'locv', idx))
        ),
        makeBatch(
          'tabela_danos',
          asArray(parsed.damageRules).map((d, idx) => toSyncRow(d, 'av', idx))
        )
      );
      break;
    }

    case STORAGE_KEYS.contratos: {
      batches.push(
        makeBatch(
          'contratos',
          asArray(parsed.contracts).map((c, idx) => toSyncRow(c, 'ctr', idx))
        )
      );
      break;
    }

    case STORAGE_KEYS.estoque: {
      batches.push(
        makeBatch(
          'movimentacoes_estoque',
          asArray(parsed.movements).map((m, idx) =>
            toSyncRow(m, 'smv', idx, { factoryDemoIds: FACTORY_DEMO_STOCK_MOVEMENT_IDS })
          )
        ),
        makeBatch(
          'manutencoes',
          asArray(parsed.maintenanceOrders).map((m, idx) =>
            toSyncRow(m, 'os', idx, { factoryDemoIds: FACTORY_DEMO_MAINTENANCE_IDS })
          )
        )
      );
      break;
    }

    case STORAGE_KEYS.financeiro: {
      batches.push(
        makeBatch(
          'lancamentos',
          [
            ...asArray(parsed.manualReceivables).map((r, idx) => ({
              ...toSyncRow(r, 'rec', idx, { factoryDemoIds: FACTORY_DEMO_MANUAL_RECEIVABLE_IDS }),
              id: `rec:${safeId(r.id, 'man', idx)}`,
            })),
            ...asArray(parsed.payables).map((p, idx) => ({
              ...toSyncRow(p, 'pag', idx, { factoryDemoIds: FACTORY_DEMO_PAYABLE_IDS }),
              id: `pag:${safeId(p.id, 'pay', idx)}`,
            })),
          ]
        )
      );
      break;
    }

    case STORAGE_KEYS.pdv: {
      const regList: Record<string, unknown>[] = [];
      if (isObj(parsed.register)) regList.push(parsed.register);
      regList.push(...asArray(parsed.pastRegisters));
      batches.push(
        makeBatch(
          'caixas',
          regList.map((reg, idx) => toSyncRow(reg, 'cx', idx))
        ),
        makeBatch(
          'vendas',
          asArray(parsed.sales).map((v, idx) => toSyncRow(v, 'pdv', idx))
        )
      );
      break;
    }

    case STORAGE_KEYS.whatsapp: {
      batches.push(
        makeBatch(
          'atendimentos',
          asArray(parsed.funnel).map((f, idx) =>
            toSyncRow(f, 'fn', idx, { factoryDemoIds: FACTORY_DEMO_WA_FUNNEL_IDS })
          )
        ),
        makeBatch(
          'mensagens_whatsapp',
          [
            ...asArray(parsed.queue).map((q, idx) =>
              toSyncRow(q, 'waq', idx, { factoryDemoIds: FACTORY_DEMO_WA_QUEUE_IDS })
            ),
            ...asArray(parsed.dispatchLogs).map((l, idx) => toSyncRow(l, 'wal', idx)),
          ]
        )
      );
      break;
    }

    case STORAGE_KEYS.backup: {
      batches.push(
        makeBatch(
          'backups',
          asArray(parsed.backups).map((b, idx) =>
            toSyncRow(b, 'bkp', idx, { numeroKey: 'fileName', createdKey: 'createdAtIso' })
          )
        )
      );
      break;
    }

    default:
      break;
  }

  return batches.filter((b) => ZINC_TABLE_SET.has(b.table));
}
