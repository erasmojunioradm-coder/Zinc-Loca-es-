import { z } from 'zod';
import { APP_TABLES } from '../src/data/schema';

export const ALLOWED_REPO_CHANNELS = [
  'zinc:db:init',
  'zinc:db:schemaVersion',
  'zinc:db:create',
  'zinc:db:getById',
  'zinc:db:list',
  'zinc:db:update',
  'zinc:db:softDelete',
  'zinc:db:hardDeleteForTest',
  'zinc:db:nextNumber',
  'zinc:db:clearDemo',
  'zinc:db:selfTest',
  'zinc:db:saveModuleState',
  'zinc:db:getModuleState',
  'zinc:db:listModuleStates',
  'zinc:db:deleteModuleState',
  'zinc:db:createSafetySnapshotFile',
  'zinc:db:restoreSafetySnapshotFile',
  'zinc:db:recordMigrationAudit',
] as const;

export const WindowActionSchema = z.enum(['minimize', 'maximize', 'close']);

export const SecretKeySchema = z.enum(['github_update_token']);

export const SecretSetPayloadSchema = z.object({
  key: SecretKeySchema,
  value: z.string().max(1024),
});

export const SecretKeyPayloadSchema = z.object({
  key: SecretKeySchema,
});

export const UpdateCheckPayloadSchema = z.object({
  owner: z.string().regex(/^[a-zA-Z0-9._-]{1,100}$/, 'Usuário do GitHub inválido.'),
  repo: z.string().regex(/^[a-zA-Z0-9._-]{1,120}$/, 'Repositório do GitHub inválido.'),
  useStoredToken: z.boolean().optional(),
});

export const UpdateInstallPayloadSchema = z.object({
  owner: z.string().regex(/^[a-zA-Z0-9._-]{1,100}$/, 'Usuário do GitHub inválido.').optional(),
  repo: z.string().regex(/^[a-zA-Z0-9._-]{1,120}$/, 'Repositório do GitHub inválido.').optional(),
  downloadUrl: z
    .string()
    .url()
    .refine((url) => {
      try {
        const parsed = new URL(url);
        return (
          parsed.protocol === 'https:' &&
          (parsed.hostname === 'github.com' ||
            parsed.hostname.endsWith('.githubusercontent.com'))
        );
      } catch {
        return false;
      }
    }, 'URL do instalador deve ser HTTPS oficial do GitHub.'),
  fileName: z
    .string()
    .regex(/^[a-zA-Z0-9._-]{3,160}\.(exe|deb)$/, 'Nome de instalador inválido.'),
  version: z.string().min(3).max(32),
  expectedSha256: z.string().regex(/^[a-fA-F0-9]{64}$/).optional(),
  expectedSha512: z.string().optional(),
  useStoredToken: z.boolean().optional(),
});

export const ExtraFolderBackupSchema = z.object({
  targetDirectory: z.string().min(1).max(500),
  fileName: z.string().regex(/^[a-zA-Z0-9._-]{3,160}\.zip$/),
  zipBase64: z.string().min(1),
});

export const ReadBackupFileSchema = z.object({
  filePath: z
    .string()
    .min(1)
    .max(600)
    .refine((p) => p.toLowerCase().endsWith('.zip'), 'Somente arquivos .zip podem ser lidos.'),
});

export const ContractAttachmentKeySchema = z.object({
  storageKey: z
    .string()
    .regex(/^[a-zA-Z0-9._-]{3,140}\.(pdf|png|jpg|jpeg|webp)$/i, 'Identificador de anexo inválido.'),
});

export const ContractAttachmentSaveSchema = ContractAttachmentKeySchema.extend({
  fileName: z.string().min(1).max(260),
  mimeType: z.string().min(3).max(100),
  contentBase64: z.string().min(1).max(22_000_000),
});

export const WhatsAppSendPayloadSchema = z.object({
  phone: z.string().min(8).max(24),
  message: z.string().min(1).max(4096),
  templateName: z.string().regex(/^[a-z0-9_]{2,128}$/).optional(),
  languageCode: z.string().min(2).max(16).optional(),
  templateParams: z.array(z.string().max(512)).max(10).optional(),
});

export const ZincTableSchema = z.enum(APP_TABLES);

export const RepoCreatePayloadSchema = z.object({
  table: ZincTableSchema,
  input: z.object({
    numero: z.string().max(64).nullable().optional(),
    prefixoNumero: z.string().max(12).optional(),
    criado_por: z.string().max(120).optional(),
    demonstracao: z.boolean().optional(),
    dados: z.record(z.string(), z.unknown()),
  }),
});

export const RepoGetByIdPayloadSchema = z.object({
  table: ZincTableSchema,
  id: z.string().uuid(),
  includeDeleted: z.boolean().optional(),
});

export const RepoListPayloadSchema = z.object({
  table: ZincTableSchema,
  options: z
    .object({
      includeDeleted: z.boolean().optional(),
      onlyDemo: z.boolean().optional(),
      limit: z.number().int().min(1).max(500).optional(),
      offset: z.number().int().min(0).optional(),
    })
    .optional(),
});

export const RepoUpdatePayloadSchema = z.object({
  table: ZincTableSchema,
  id: z.string().uuid(),
  dadosPatch: z.record(z.string(), z.unknown()),
  actor: z.string().max(120).optional(),
});

export const RepoSoftDeletePayloadSchema = z.object({
  table: ZincTableSchema,
  id: z.string().uuid(),
  actor: z.string().max(120).optional(),
});

export const RepoNextNumberPayloadSchema = z.object({
  prefix: z.string().min(1).max(12),
  year: z.number().int().min(2000).max(2100).optional(),
});

export const ModuleStorageKeyPayloadSchema = z.object({
  storageKey: z.string().regex(/^locadecora_[a-z0-9_]{2,64}$/, 'Chave de módulo inválida.'),
});

export const SaveModuleStatePayloadSchema = z.object({
  storageKey: z.string().regex(/^locadecora_[a-z0-9_]{2,64}$/, 'Chave de módulo inválida.'),
  moduleLabel: z.string().min(1).max(120),
  payloadJson: z.string().max(25_000_000),
  recordCount: z.number().int().min(0),
  checksumSha256: z.string().regex(/^[a-fA-F0-9]{16,128}$/),
  schemaVersion: z.number().int().min(1),
  migratedFrom: z.enum(['localStorage', 'sqlite', 'dexie', 'restore', 'cleanup']),
  relationalSync: z
    .array(
      z.object({
        table: ZincTableSchema,
        rows: z
          .array(
            z.object({
              id: z.string().min(1).max(120),
              numero: z.string().max(64).nullable().optional(),
              criado_em: z.string().max(64).optional(),
              atualizado_em: z.string().max(64).optional(),
              criado_por: z.string().max(120).optional(),
              excluido_em: z.string().max(64).nullable().optional(),
              demonstracao: z.boolean().optional(),
              dados: z.record(z.string(), z.unknown()),
            })
          )
          .max(25_000),
      })
    )
    .max(12)
    .optional(),
});

export const CreateSafetySnapshotPayloadSchema = z.object({
  label: z.string().regex(/^[a-zA-Z0-9._-]{1,64}$/).optional(),
});

export const RestoreSafetySnapshotPayloadSchema = z.object({
  filePath: z.string().min(1).max(600),
});

export const RecordMigrationAuditPayloadSchema = z.object({
  migration_key: z.string().min(1).max(80),
  status: z.enum(['started', 'verified', 'rolled_back', 'failed']),
  parity_ok: z.boolean(),
  backup_path: z.string().max(600).nullable(),
  summary_json: z.string().max(500_000),
});
