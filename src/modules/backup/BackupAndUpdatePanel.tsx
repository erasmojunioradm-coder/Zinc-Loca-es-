import React, { useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FolderSync,
  Github,
  HardDriveDownload,
  Lock,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { BRAND_CONFIG } from '../../config/brand.config';
import { ZINC_SCHEMA_VERSION, ZINC_VERSION } from '../../version';
import {
  ZincButton,
  ZincCard,
  ZincInput,
  ZincPagination,
  ZincSelect,
} from '../../shared/ui';
import { useAccessStore } from '../acesso/accessStore';
import { triggerFileDownload } from '../relatorios/exportHelpers';
import {
  extractAttachmentsFromStoredZip,
  extractSnapshotJsonFromStoredZip,
  type ZipContractAttachmentEntry,
} from './backupCryptoAndZip';
import { useBackupStore } from './backupStore';
import { formatBytesReadable, isRemoteVersionNewer } from './githubUpdateService';
import type { BackupReason, UpdateCheckFrequency } from './types';

const BACKUPS_PER_PAGE = 5;

const BACKUP_REASON_LABELS: Record<BackupReason, string> = {
  manual: 'Manual',
  automatico: 'Automático',
  pre_atualizacao: 'Pré-atualização',
  pre_restauracao: 'Pré-restauração',
  pre_limpeza: 'Pré-limpeza',
  pre_treinamento: 'Pré-treinamento',
  treinamento: 'Treinamento (isolado)',
};

export const BackupAndUpdatePanel: React.FC<{
  mode: 'admin' | 'settings';
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ mode, onNotify }) => {
  const { users, currentUserId } = useAccessStore();
  const actorName = users.find((u) => u.id === currentUserId)?.nome ?? 'Administrador';

  const {
    settings,
    backups,
    installedVersion,
    checkState,
    checkMessage,
    availableRelease,
    updateSettings,
    setPrivateToken,
    setWizardOpen,
    createFullBackup,
    getBackupZipBytes,
    readBackupZipBytesAsync,
    restoreBackup,
    importExternalBackupJson,
    deleteBackup,
    checkForUpdates,
    simulateTestUpdate,
  } = useBackupStore();

  const hasValidUpdate = Boolean(
    availableRelease &&
      (availableRelease.isSimulatedTest ||
        (checkState === 'update_available' &&
          isRemoteVersionNewer(availableRelease.version, installedVersion)))
  );

  const [repoSlug, setRepoSlug] = useState(`${settings.githubOwner}/${settings.githubRepo}`);
  const [tokenInput, setTokenInput] = useState('');
  const [backupPassword, setBackupPassword] = useState('');
  const [importPassword, setImportPassword] = useState('');
  const [restorePassword, setRestorePassword] = useState('');
  const [confirmRestoreId, setConfirmRestoreId] = useState<string | null>(null);
  const [restoringBusy, setRestoringBusy] = useState(false);
  const [page, setPage] = useState(1);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const daysSinceBackup = settings.lastBackupAtIso
    ? Math.floor((Date.now() - new Date(settings.lastBackupAtIso).getTime()) / (1000 * 60 * 60 * 24))
    : 99;
  const backupOverdue = daysSinceBackup >= 7;

  const totalPages = Math.max(1, Math.ceil(backups.length / BACKUPS_PER_PAGE));
  const safePage = Math.min(page, totalPages);
  const pagedBackups = backups.slice(
    (safePage - 1) * BACKUPS_PER_PAGE,
    safePage * BACKUPS_PER_PAGE
  );

  const handleSaveRepoSlug = () => {
    const parts = repoSlug.trim().split('/');
    if (parts.length !== 2 || !parts[0] || !parts[1]) {
      onNotify('Digite no formato usuário/repositório (ex.: erasmojunioradm-coder/Zinc-Loca-es-).', 'warning');
      return;
    }
    updateSettings({ githubOwner: parts[0].trim(), githubRepo: parts[1].trim() });
    if (tokenInput.trim()) {
      setPrivateToken(tokenInput);
      setTokenInput('');
    }
  };

  const handleTestOrCheck = async () => {
    handleSaveRepoSlug();
    const res = await checkForUpdates(actorName);
    onNotify(res.message, res.status === 'error' ? 'warning' : 'success');
  };

  const handleCreateBackupNow = async () => {
    const res = await createFullBackup({
      reason: 'manual',
      password: backupPassword,
      actorName,
    });
    if (!res.ok || !res.record || !res.zipBytes) {
      if (res.zipBytes) {
        triggerFileDownload(
          res.zipBytes,
          `${BRAND_CONFIG.shortName}_backup_emergencia_v${ZINC_VERSION}.zip`,
          'application/zip'
        );
      }
      onNotify(res.error || 'Erro ao criar backup.', 'warning');
      return;
    }
    triggerFileDownload(res.zipBytes, res.record.fileName, 'application/zip');
    setBackupPassword('');
    const folderConfiguredOnDesktop = Boolean(
      settings.extraFolderPath.trim() &&
        typeof window !== 'undefined' &&
        window.zincDesktop?.saveBackupToExtraFolder
    );
    if (res.record.storageMode === 'file') {
      onNotify(
        `Backup "${res.record.fileName}" salvo na pasta configurada e baixado com sucesso!`,
        'success'
      );
    } else if (folderConfiguredOnDesktop) {
      onNotify(
        `Backup "${res.record.fileName}" criado e baixado, mas não foi possível gravar na pasta configurada. Verifique se ela existe e tem espaço.`,
        'warning'
      );
    } else {
      onNotify(
        `Backup completo "${res.record.fileName}" criado, verificado e baixado com sucesso!`,
        'success'
      );
    }
  };

  const handleChooseBackupFolder = async () => {
    if (typeof window !== 'undefined' && window.zincDesktop?.selectBackupFolder) {
      const res = await window.zincDesktop.selectBackupFolder();
      if (res.canceled) return;
      if (!res.ok || !res.path) {
        onNotify(res.error || 'Não foi possível selecionar a pasta.', 'warning');
        return;
      }
      updateSettings({ extraFolderPath: res.path });
      onNotify(`Pasta de backups definida: ${res.path}`, 'success');
      return;
    }
    onNotify(
      `No navegador, os backups são baixados como arquivo .zip. A gravação direta em pasta escolhida está disponível no app desktop (${BRAND_CONFIG.shortName} Desktop).`,
      'info'
    );
  };

  const handleDownloadBackupZip = async (backupId: string, fileName: string) => {
    const bytes = getBackupZipBytes(backupId) ?? (await readBackupZipBytesAsync(backupId));
    if (!bytes) {
      onNotify(
        'Não foi possível localizar o arquivo deste backup. Verifique a pasta configurada ou importe o .zip salvo.',
        'warning'
      );
      return;
    }
    triggerFileDownload(bytes, fileName, 'application/zip');
    onNotify(`Download de "${fileName}" iniciado.`, 'success');
  };

  const handleExportTransferSnapshot = async () => {
    if (backups[0]) {
      const bytes =
        getBackupZipBytes(backups[0].id) ?? (await readBackupZipBytesAsync(backups[0].id));
      if (bytes) {
        triggerFileDownload(bytes, backups[0].fileName, 'application/zip');
        onNotify('Pacote pronto para levar para outro computador!', 'success');
        return;
      }
    }
    void handleCreateBackupNow();
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || restoringBusy) return;
    setRestoringBusy(true);
    let restoredKeys: number | undefined;
    try {
      let envelopeText = '';
      let zipAttachments: ZipContractAttachmentEntry[] = [];
      if (file.name.toLowerCase().endsWith('.zip')) {
        const buf = new Uint8Array(await file.arrayBuffer());
        const extracted = extractSnapshotJsonFromStoredZip(buf);
        if (!extracted) {
          onNotify(`Este arquivo .zip não contém um backup válido do ${BRAND_CONFIG.shortName}.`, 'warning');
          setRestoringBusy(false);
          return;
        }
        envelopeText = extracted;
        zipAttachments = extractAttachmentsFromStoredZip(buf);
      } else {
        envelopeText = await file.text();
      }
      const res = await importExternalBackupJson({
        envelopeJson: envelopeText,
        password: importPassword || undefined,
        actorName,
        zipAttachments,
      });
      if (!res.ok) {
        onNotify(res.error || 'Arquivo inválido para importação.', 'warning');
        setRestoringBusy(false);
        return;
      }
      restoredKeys = res.restoredKeys;
    } catch {
      onNotify('Não foi possível ler o arquivo selecionado. Os dados atuais foram mantidos.', 'warning');
      setRestoringBusy(false);
      return;
    } finally {
      e.target.value = '';
    }
    onNotify(
      `Importação concluída (${restoredKeys} módulos). Recarregando o ${BRAND_CONFIG.shortName}...`,
      'success'
    );
    window.location.reload();
  };

  const handleConfirmRestore = async (backupId: string) => {
    if (restoringBusy) return;
    setRestoringBusy(true);
    let restoredKeys: number | undefined;
    try {
      const res = await restoreBackup({
        backupId,
        password: restorePassword || undefined,
        actorName,
      });
      if (!res.ok) {
        onNotify(res.error || 'Não foi possível restaurar o backup.', 'warning');
        setRestoringBusy(false);
        return;
      }
      restoredKeys = res.restoredKeys;
    } catch {
      onNotify('Erro inesperado ao restaurar. Os dados atuais foram mantidos.', 'warning');
      setRestoringBusy(false);
      return;
    }
    setConfirmRestoreId(null);
    setRestorePassword('');
    onNotify(
      `Backup restaurado com cópia de segurança prévia salva (${restoredKeys} módulos). Recarregando o ${BRAND_CONFIG.shortName}...`,
      'success'
    );
    window.location.reload();
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
      {/* Faixa de status + ações principais */}
      <div className="grid grid-cols-12 gap-3 shrink-0">
        <ZincCard className="col-span-7 p-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                backupOverdue
                  ? 'bg-[#FEF3C7] text-[#B45309]'
                  : 'bg-[#DCFCE7] text-[#15803D]'
              }`}
            >
              {backupOverdue ? (
                <AlertTriangle className="w-5 h-5" />
              ) : (
                <ShieldCheck className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0">
              <p className="text-[0.84rem] font-bold text-[#0E1A3B] truncate">
                {settings.lastBackupAtIso
                  ? `Último backup em ${new Date(settings.lastBackupAtIso).toLocaleString('pt-BR')}`
                  : 'Nenhum backup criado neste computador ainda'}
              </p>
              <p className="text-[0.72rem] text-[#526082] truncate">
                {BRAND_CONFIG.shortName} v{ZINC_VERSION} · Banco #00{ZINC_SCHEMA_VERSION} · Mantém últimos {settings.maxKeepCount} backups
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <ZincButton onClick={handleCreateBackupNow} disabled={restoringBusy}>
              <HardDriveDownload className="w-4 h-4" /> Fazer Backup Agora
            </ZincButton>
          </div>
        </ZincCard>

        <ZincCard className="col-span-5 p-3.5 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[0.82rem] font-bold text-[#0E1A3B] flex items-center gap-1.5">
              <Github className="w-4 h-4 text-[#163BB8]" />
              {hasValidUpdate && availableRelease
                ? `Nova versão ${availableRelease.tagName} pronta`
                : 'Atualização via GitHub'}
            </p>
            <p className="text-[0.72rem] text-[#526082] truncate">
              {hasValidUpdate
                ? checkMessage
                : checkState === 'up_to_date'
                ? `Você já está na versão mais recente (v${installedVersion}).`
                : checkMessage}
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {import.meta.env.DEV && (
              <ZincButton
                variant="secondary"
                size="sm"
                onClick={() => {
                  const rel = simulateTestUpdate('1.0.1');
                  setWizardOpen(true);
                  onNotify(`Modo de teste ativado: simulando ${rel.tagName}.`, 'info');
                }}
              >
                <Sparkles className="w-3.5 h-3.5" /> Simular 1.0.1
              </ZincButton>
            )}
            {hasValidUpdate && (
              <ZincButton size="sm" onClick={() => setWizardOpen(true)}>
                Atualizar
              </ZincButton>
            )}
          </div>
        </ZincCard>
      </div>

      {/* Corpo em 2 colunas */}
      <div className="flex-1 min-h-0 grid grid-cols-12 gap-3 overflow-hidden">
        {/* Coluna esquerda: Configurações (GitHub ou Backup Avançado) */}
        <ZincCard className="col-span-5 min-h-0 flex flex-col p-4 gap-3 overflow-y-auto">
          <h3 className="text-[0.92rem] font-bold text-[#0E1A3B]">
            {mode === 'settings'
              ? 'Repositório de Atualizações (GitHub)'
              : 'Regras de Backup, Criptografia e Troca de PC'}
          </h3>

          <div className="space-y-2.5">
            <div className="flex items-end gap-2">
              <ZincInput
                label="Repositório GitHub (usuário/repositório)"
                value={repoSlug}
                onChange={(e) => setRepoSlug(e.target.value)}
                placeholder="erasmojunioradm-coder/Zinc-Loca-es-"
              />
              <ZincButton variant="outline" size="sm" onClick={handleTestOrCheck}>
                <RefreshCw
                  className={`w-3.5 h-3.5 ${checkState === 'checking' ? 'animate-spin' : ''}`}
                />
                Testar
              </ZincButton>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <ZincSelect
                label="Verificar novas versões"
                value={settings.checkFrequency}
                onChange={(e) =>
                  updateSettings({ checkFrequency: e.target.value as UpdateCheckFrequency })
                }
                options={[
                  { value: 'startup', label: 'Ao abrir o sistema' },
                  { value: '6h', label: 'A cada 6 horas' },
                  { value: 'manual', label: 'Somente manual' },
                  { value: 'nunca', label: 'Nunca' },
                ]}
              />
              <ZincInput
                label="Quantidade mantida (N)"
                type="number"
                min={1}
                max={90}
                value={settings.maxKeepCount}
                onChange={(e) => updateSettings({ maxKeepCount: Number(e.target.value) || 15 })}
              />
            </div>

            <label className="inline-flex items-center gap-2 text-[0.76rem] text-[#0E1A3B] cursor-pointer">
              <input
                type="checkbox"
                checked={settings.isPrivateRepo}
                onChange={(e) => updateSettings({ isPrivateRepo: e.target.checked })}
                className="accent-[#163BB8]"
              />
              <span>Repositório privado (usar token somente-leitura no cofre seguro)</span>
            </label>

            {settings.isPrivateRepo && (
              <ZincInput
                type="password"
                label={`Token somente-leitura (${settings.tokenVaultHint || 'não salvo'})`}
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                placeholder={
                  typeof window !== 'undefined' && window.zincDesktop?.setSecretToken
                    ? 'Cole o token aqui (salvo no safeStorage)'
                    : 'Cole o token aqui (mantido apenas nesta sessão)'
                }
              />
            )}

            <div className="pt-2 border-t border-[#DCE3F2] space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 text-[0.76rem] text-[#0E1A3B] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={settings.autoDailyBackup}
                    onChange={(e) => updateSettings({ autoDailyBackup: e.target.checked })}
                    className="accent-[#163BB8]"
                  />
                  <span>Backup automático diário</span>
                </label>
                {settings.autoDailyBackup && (
                  <label className="inline-flex items-center gap-1.5 text-[0.72rem] text-[#526082]">
                    <span>Horário:</span>
                    <input
                      type="time"
                      value={settings.autoBackupTime}
                      onChange={(e) => updateSettings({ autoBackupTime: e.target.value })}
                      className="px-2 py-1 rounded-lg border border-[#CED8EC] bg-white text-[#0E1A3B] text-[0.74rem]"
                    />
                  </label>
                )}
              </div>

              <div className="flex items-end gap-2">
                <ZincInput
                  label="Pasta de backup (PC / Pen drive / Google Drive sincronizado)"
                  value={settings.extraFolderPath}
                  placeholder="Nenhuma pasta escolhida"
                  onChange={(e) => updateSettings({ extraFolderPath: e.target.value })}
                />
                <ZincButton variant="outline" size="sm" onClick={handleChooseBackupFolder}>
                  Escolher pasta
                </ZincButton>
              </div>
              {!settings.extraFolderPath.trim() && (
                <p className="text-[0.69rem] text-[#B45309]">
                  Sem pasta definida, os backups ficam limitados ao espaço do navegador e ao arquivo .zip baixado.
                </p>
              )}
              <ZincInput
                type="password"
                label="Senha opcional para proteger o próximo backup (AES-256)"
                value={backupPassword}
                onChange={(e) => setBackupPassword(e.target.value)}
                placeholder="Deixe vazio para backup sem senha"
              />
            </div>

            <div className="pt-2 border-t border-[#DCE3F2] space-y-2">
              <ZincInput
                type="password"
                label="Senha para importar arquivo protegido (opcional, AES-256)"
                value={importPassword}
                onChange={(e) => setImportPassword(e.target.value)}
                placeholder="Informe apenas se o arquivo importado tiver senha"
                disabled={restoringBusy}
              />
              <div className="flex flex-wrap gap-2">
                <ZincButton
                  variant="outline"
                  size="sm"
                  onClick={handleExportTransferSnapshot}
                  disabled={restoringBusy}
                >
                  <FolderSync className="w-3.5 h-3.5" /> Exportar para outro PC
                </ZincButton>
                <ZincButton
                  variant="outline"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={restoringBusy}
                >
                  <Upload className="w-3.5 h-3.5" />{' '}
                  {restoringBusy ? 'Restaurando...' : 'Importar arquivo (.zip / .json)'}
                </ZincButton>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".zip,.json,application/zip,application/json"
                  className="hidden"
                  onChange={handleImportFile}
                />
              </div>
            </div>
          </div>
        </ZincCard>

        {/* Coluna direita: Lista de backups & restauração segura */}
        <ZincCard className="col-span-7 min-h-0 flex flex-col p-4 overflow-hidden">
          <div className="flex items-center justify-between mb-2 shrink-0">
            <div>
              <h3 className="text-[0.92rem] font-bold text-[#0E1A3B]">
                Histórico de Backups Locais ({backups.length}/{settings.maxKeepCount})
              </h3>
              <p className="text-[0.72rem] text-[#526082]">
                Antes de restaurar qualquer ponto, o {BRAND_CONFIG.shortName} cria um backup de segurança do estado atual.
              </p>
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-[#F1F5FC] border border-[#DCE3F2] rounded-xl">
            {pagedBackups.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center p-6 text-center text-[0.8rem] text-[#526082] gap-2">
                <p>Nenhum backup salvo ainda.</p>
                <ZincButton size="sm" onClick={handleCreateBackupNow}>
                  Criar primeiro backup agora
                </ZincButton>
              </div>
            ) : (
              pagedBackups.map((b) => (
                <div key={b.id} className="p-3 flex flex-col gap-2 hover:bg-[#F5F8FE]">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[0.8rem] font-bold text-[#0E1A3B] truncate">
                        {b.fileName}
                      </p>
                      <p className="text-[0.7rem] text-[#526082] zinc-tabular">
                        {b.createdAtLabel} · {BACKUP_REASON_LABELS[b.reason] ?? b.reason} · v{b.zincVersion} · {formatBytesReadable(b.sizeBytes)}
                        {b.storageMode === 'file' ? ' · Arquivo na pasta' : ' · Cópia local'}
                        {b.encrypted ? ' · AES-256' : ''}
                        {b.integrityOk ? ' · Íntegro' : ''}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <ZincButton
                        variant="outline"
                        size="sm"
                        onClick={() => void handleDownloadBackupZip(b.id, b.fileName)}
                      >
                        <Download className="w-3.5 h-3.5" /> ZIP
                      </ZincButton>
                      <ZincButton
                        variant="secondary"
                        size="sm"
                        disabled={restoringBusy}
                        onClick={() =>
                          setConfirmRestoreId(confirmRestoreId === b.id ? null : b.id)
                        }
                      >
                        <RotateCcw className="w-3.5 h-3.5" /> Restaurar
                      </ZincButton>
                      <button
                        type="button"
                        aria-label="Excluir backup"
                        disabled={restoringBusy}
                        onClick={() => deleteBackup(b.id)}
                        className="p-1.5 rounded-lg text-[#DC2626] hover:bg-[#FEE2E2] cursor-pointer disabled:opacity-40"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {confirmRestoreId === b.id && (
                    <div className="p-2.5 rounded-xl bg-[#F5F8FE] border border-[#CED8EC] flex flex-wrap items-center justify-between gap-2">
                      {b.encrypted ? (
                        <div className="flex items-center gap-2 flex-1 min-w-[180px]">
                          <Lock className="w-3.5 h-3.5 text-[#163BB8]" />
                          <input
                            type="password"
                            placeholder="Senha AES-256 do backup"
                            value={restorePassword}
                            disabled={restoringBusy}
                            onChange={(e) => setRestorePassword(e.target.value)}
                            className="flex-1 px-2.5 py-1 rounded-lg border border-[#CED8EC] bg-white text-[0.76rem]"
                          />
                        </div>
                      ) : (
                        <span className="text-[0.74rem] text-[#0E1A3B] inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#15803D]" />
                          Confirmar restauração segura? O aplicativo será recarregado logo em seguida.
                        </span>
                      )}
                      <div className="flex items-center gap-1.5">
                        <ZincButton
                          variant="outline"
                          size="sm"
                          disabled={restoringBusy}
                          onClick={() => setConfirmRestoreId(null)}
                        >
                          Cancelar
                        </ZincButton>
                        <ZincButton
                          size="sm"
                          disabled={restoringBusy}
                          onClick={() => handleConfirmRestore(b.id)}
                        >
                          {restoringBusy ? 'Restaurando...' : 'Confirmar restauração'}
                        </ZincButton>
                      </div>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          <div className="pt-2.5 border-t border-[#DCE3F2] shrink-0">
            <ZincPagination
              page={safePage}
              totalPages={totalPages}
              totalItems={backups.length}
              onChange={setPage}
            />
          </div>
        </ZincCard>
      </div>
    </div>
  );
};
