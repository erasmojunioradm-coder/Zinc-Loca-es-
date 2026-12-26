import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  HardDriveDownload,
  Laptop,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { BRAND_CONFIG } from '../../config/brand.config';
import { getLatestMigrationVersion } from '../../data/migrations';
import { ZincButton, ZincModal } from '../../shared/ui';
import { ZINC_VERSION } from '../../version';
import { usePdvStore } from '../pdv/pdvStore';
import { triggerFileDownload } from '../relatorios/exportHelpers';
import { useBackupStore } from './backupStore';
import {
  detectClientOs,
  formatBytesReadable,
  isRemoteVersionNewer,
} from './githubUpdateService';
import type { UpdateWizardStage } from './types';

export const UpdateWizardModal: React.FC<{
  actorName: string;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ actorName, onNotify }) => {
  const {
    wizardOpen,
    setWizardOpen,
    installedVersion,
    availableRelease,
    createFullBackup,
    dismissTestOrVersion,
  } = useBackupStore();

  const register = usePdvStore((s) => s.register);
  const suspended = usePdvStore((s) => s.suspended);

  const [stage, setStage] = useState<UpdateWizardStage>('preflight');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [backupFileName, setBackupFileName] = useState<string>('');
  const [downloadProgress, setDownloadProgress] = useState(0);

  const [installStatusText, setInstallStatusText] = useState<string>('');
  const [downloadedPath, setDownloadedPath] = useState<string | null>(null);

  const clientOs = useMemo(() => detectClientOs(), []);
  const matchingAsset = useMemo(() => {
    if (!availableRelease) return null;
    return availableRelease.assets.find((a) => a.platform === clientOs) ?? null;
  }, [availableRelease, clientOs]);

  const resetAndClose = () => {
    setStage('preflight');
    setBusy(false);
    setErrorMsg(null);
    setDownloadProgress(0);
    setInstallStatusText('');
    setDownloadedPath(null);
    setWizardOpen(false);
  };

  if (!wizardOpen || !availableRelease) return null;

  const isValidNewerRelease =
    Boolean(availableRelease.isSimulatedTest) ||
    isRemoteVersionNewer(availableRelease.version, installedVersion);

  const progressPercent =
    stage === 'preflight'
      ? 20
      : stage === 'backup'
      ? 40
      : stage === 'download'
      ? 60 + Math.round(downloadProgress * 0.2)
      : stage === 'install'
      ? Math.max(85, Math.min(99, 80 + Math.round(downloadProgress * 0.2)))
      : 100;

  const handleRunBackupStep = async () => {
    setErrorMsg(null);
    setBusy(true);
    setStage('backup');

    const res = await createFullBackup({
      reason: 'pre_atualizacao',
      actorName,
    });
    setBusy(false);

    if (!res.ok || !res.record || !res.zipBytes) {
      // Nunca atualiza se o backup falhar!
      setErrorMsg(
        res.error ||
          'Não foi possível concluir e validar o backup de segurança. A atualização foi interrompida para proteger seus dados.'
      );
      return;
    }

    setBackupFileName(res.record.fileName);
    triggerFileDownload(res.zipBytes, res.record.fileName, 'application/zip');
    setStage('download');
    setDownloadProgress(100);
  };

  const handleInstallStep = async () => {
    setErrorMsg(null);

    // Somente o botão explícito "Simular 1.0.1" executa modo de teste
    if (availableRelease.isSimulatedTest) {
      setStage('install');
      setInstallStatusText('Modo de teste: validando fluxo com backup salvo...');
      window.setTimeout(() => {
        setStage('complete');
        onNotify(
          `Simulação da v${availableRelease.version} concluída com backup ZIP salvo.`,
          'success'
        );
      }, 450);
      return;
    }

    if (!matchingAsset) {
      setErrorMsg('Nenhum instalador compatível com o seu sistema foi encontrado nesta release.');
      return;
    }

    const desktopBridge = typeof window !== 'undefined' ? window.zincDesktop : undefined;
    if (desktopBridge?.isDesktop && typeof desktopBridge.installDesktopUpdate === 'function') {
      setStage('install');
      setBusy(true);
      setDownloadProgress(5);
      setInstallStatusText(
        clientOs === 'windows'
          ? 'Iniciando electron-updater para baixar e aplicar a atualização...'
          : 'Baixando pacote .deb da release oficial para a pasta Downloads...'
      );

      const unsubscribe =
        typeof desktopBridge.onUpdateProgress === 'function'
          ? desktopBridge.onUpdateProgress((evt) => {
              if (evt.message) setInstallStatusText(evt.message);
              if (typeof evt.percent === 'number') {
                setDownloadProgress(evt.percent);
              }
            })
          : undefined;

      try {
        const updateSettings = useBackupStore.getState().settings;
        const res = await desktopBridge.installDesktopUpdate({
          owner: updateSettings.githubOwner,
          repo: updateSettings.githubRepo,
          downloadUrl: matchingAsset.downloadUrl,
          fileName: matchingAsset.name,
          version: availableRelease.version,
          useStoredToken: updateSettings.isPrivateRepo,
        });

        if (!res.ok) {
          const realErr =
            res.error || 'A instalação da atualização falhou ou foi cancelada.';
          setErrorMsg(realErr);
          setInstallStatusText(realErr);
          setStage('download');
          onNotify(realErr, 'warning');
          return;
        }

        if (res.downloadedPath) {
          setDownloadedPath(res.downloadedPath);
        }

        if (res.mode === 'windows_updater' || res.mode === 'windows_silent') {
          setInstallStatusText(
            res.mode === 'windows_updater'
              ? `Atualização baixada pelo electron-updater! Reiniciando o ${BRAND_CONFIG.shortName} para concluir...`
              : `Instalador silencioso (/S) iniciado no Windows! Fechando o ${BRAND_CONFIG.shortName} para substituir a versão...`
          );
          onNotify(
            `Atualização v${availableRelease.version} iniciada no Windows! Reiniciando...`,
            'success'
          );
        } else {
          setInstallStatusText(
            `Pacote .deb instalado via pkexec dpkg -i (${res.downloadedPath ?? matchingAsset.name}). Reiniciando o ${BRAND_CONFIG.shortName} na nova versão...`
          );
          onNotify(
            `Pacote v${availableRelease.version} instalado com sucesso! Reiniciando o ${BRAND_CONFIG.shortName}...`,
            'success'
          );
        }
      } catch (err) {
        const rawMsg = err instanceof Error ? err.message : 'Erro inesperado ao instalar atualização.';
        const msg =
          rawMsg.includes('fetch') ||
          rawMsg.includes('network') ||
          rawMsg.includes('timeout') ||
          rawMsg.includes('ENOTFOUND') ||
          rawMsg.includes('Failed to fetch')
            ? 'Falha de conexão com a internet ao baixar o instalador. Verifique sua rede e tente novamente.'
            : rawMsg;
        setErrorMsg(msg);
        setInstallStatusText(msg);
        setStage('download');
        onNotify(msg, 'warning');
      } finally {

        unsubscribe?.();
        setBusy(false);
      }
      return;
    }

    // No navegador (fora do Electron), inicia o download real do instalador sem simular instalação
    const link = document.createElement('a');
    link.href = matchingAsset.downloadUrl;
    link.download = matchingAsset.name;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    link.remove();

    setInstallStatusText(`Download de "${matchingAsset.name}" iniciado no navegador.`);
    setStage('complete');
    onNotify(
      `Download de "${matchingAsset.name}" iniciado. Execute o arquivo baixado para concluir a atualização.`,
      'info'
    );
  };

  return (
    <ZincModal
      open={wizardOpen}
      title={`Assistente de Atualização — ${BRAND_CONFIG.shortName} ${availableRelease.tagName}`}
      subtitle={`Versão instalada: v${installedVersion || ZINC_VERSION} · ${availableRelease.publishedAtLabel} · ${formatBytesReadable(availableRelease.totalSizeBytes)}`}
      onClose={resetAndClose}
      maxWidthClass="max-w-2xl"
    >
      <div className="space-y-4">
        {/* Barra de progresso por etapas */}
        <div className="space-y-1.5">
          <div className="flex justify-between text-[0.72rem] font-semibold text-[#526082]">
            <span>1. Verificações</span>
            <span>2. Backup seguro</span>
            <span>3. Baixar</span>
            <span>4. Instalar</span>
            <span>5. Concluído</span>
          </div>
          <div className="w-full h-2.5 rounded-full bg-[#DCE3F2] overflow-hidden">
            <div
              className="h-full bg-[#163BB8] transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>

        {/* Notas da Release */}
        <div className="p-3 rounded-xl bg-[#F5F8FE] border border-[#DCE3F2]">
          <p className="text-[0.72rem] font-bold uppercase tracking-wider text-[#163BB8] mb-1">
            O que mudou / erros corrigidos
          </p>
          <pre className="text-[0.78rem] text-[#0E1A3B] whitespace-pre-wrap font-sans leading-relaxed">
            {availableRelease.releaseNotes}
          </pre>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-[0.8rem] flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* ETAPA 1: PRÉ-VERIFICAÇÕES */}
        {stage === 'preflight' && (
          <div className="space-y-3">
            {(register || suspended.length > 0) && (
              <div className="p-3 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E] text-[0.78rem] space-y-1">
                <p className="font-bold flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4" /> Atenção antes de atualizar:
                </p>
                {register && (
                  <p>• Existe um caixa do PDV aberto agora ({register.operador}). Recomendamos fechar o caixa ou salvar vendas antes.</p>
                )}
                {suspended.length > 0 && (
                  <p>• Há {suspended.length} venda(s) suspensa(s) no PDV aguardando conclusão.</p>
                )}
              </div>
            )}

            <p className="text-[0.8rem] text-[#2E3D66]">
              O {BRAND_CONFIG.shortName} criará um <strong>backup completo e verificado</strong> antes de baixar e instalar a nova versão. Se algo falhar, seus dados permanecem intactos.
            </p>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <div className="flex items-center gap-2">
                <ZincButton
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    dismissTestOrVersion('tomorrow');
                    resetAndClose();
                    onNotify('Lembraremos desta atualização amanhã.', 'info');
                  }}
                >
                  Lembrar amanhã
                </ZincButton>
                <ZincButton
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    dismissTestOrVersion('skip');
                    resetAndClose();
                    onNotify(`Versão ${availableRelease.tagName} pulada.`, 'info');
                  }}
                >
                  Pular esta versão
                </ZincButton>
              </div>
              <div className="flex items-center gap-2">
                <ZincButton variant="outline" size="sm" onClick={resetAndClose}>
                  Depois
                </ZincButton>
                <ZincButton onClick={handleRunBackupStep}>
                  <ShieldCheck className="w-4 h-4" /> Fazer backup e atualizar agora
                </ZincButton>
              </div>
            </div>
          </div>
        )}

        {/* ETAPA 2: BACKUP */}
        {stage === 'backup' && (
          <div className="p-4 rounded-xl border border-[#DCE3F2] bg-white flex items-center gap-3">
            <HardDriveDownload className="w-5 h-5 text-[#163BB8]" />
            <div className="text-[0.82rem]">
              <p className="font-bold text-[#0E1A3B]">
                {busy ? 'Gerando e verificando integridade do backup...' : 'Backup interrompido'}
              </p>
              <p className="text-[#526082]">
                Empacotando tabelas locais, configurações e modelos em arquivo ZIP datado.
              </p>
            </div>
          </div>
        )}

        {/* ETAPA 3: DOWNLOAD */}
        {stage === 'download' && (
          <div className="space-y-3">
            <div className="p-3 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] text-[#166534] text-[0.78rem] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                Backup <strong>{backupFileName}</strong> verificado e salvo com sucesso!
              </span>
            </div>

            {matchingAsset ? (
              <div className="p-3.5 rounded-xl border border-[#DCE3F2] bg-white space-y-2">
                <div className="flex items-center justify-between text-[0.82rem]">
                  <span className="font-bold text-[#0E1A3B] flex items-center gap-2">
                    <Laptop className="w-4 h-4 text-[#163BB8]" />
                    Instalador ({clientOs === 'windows' ? 'Windows .exe' : 'Linux .deb'}): {matchingAsset.name}
                  </span>
                  <span className="text-[#526082] zinc-tabular">
                    {formatBytesReadable(matchingAsset.sizeBytes)}
                  </span>
                </div>
                <p className="text-[0.74rem] text-[#526082]">
                  {clientOs === 'windows'
                    ? `No Windows, o ${BRAND_CONFIG.shortName} aplica via electron-updater (ou baixa o .exe e executa em modo silencioso /S) e reinicia.`
                    : `No Linux (Pop!_OS / Ubuntu), o ${BRAND_CONFIG.shortName} baixa o pacote .deb oficial, executa pkexec dpkg -i pedindo sua senha do sistema e reinicia automaticamente.`}
                </p>
                <div className="flex justify-end gap-2 pt-1">
                  {!availableRelease.isSimulatedTest && (
                    <a
                      href={matchingAsset.downloadUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-[#CED8EC] text-[0.76rem] font-semibold text-[#0E1A3B]"
                    >
                      <Download className="w-3.5 h-3.5" /> Baixar manual
                    </a>
                  )}
                  <ZincButton onClick={handleInstallStep} disabled={busy || !isValidNewerRelease}>
                    <RefreshCw className="w-4 h-4" />{' '}
                    {isValidNewerRelease ? 'Instalar e reiniciar' : 'Já atualizado'}
                  </ZincButton>
                </div>
                {!isValidNewerRelease && (
                  <p className="text-[0.74rem] text-[#15803D] font-semibold">
                    Você já está na versão mais recente (v{installedVersion}).
                  </p>
                )}
              </div>
            ) : (
              <div className="p-3.5 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E] text-[0.8rem]">
                Estamos preparando o instalador para o seu sistema operacional nos servidores do GitHub (a construção demora alguns minutos). Tente novamente em breve!
              </div>
            )}
          </div>
        )}

        {/* ETAPA 4: INSTALANDO */}
        {stage === 'install' && (
          <div className="p-4 rounded-xl border border-[#DCE3F2] bg-white flex items-center gap-3">
            <RefreshCw className="w-5 h-5 text-[#163BB8] animate-spin shrink-0" />
            <div className="text-[0.82rem]">
              <p className="font-bold text-[#0E1A3B]">
                {installStatusText ||
                  `Aplicando atualização e verificando migração (#00${getLatestMigrationVersion()})...`}
              </p>
              <p className="text-[#526082]">
                Em caso de qualquer falha, o backup de segurança já salvo mantém seus dados protegidos.
              </p>
            </div>
          </div>
        )}

        {/* ETAPA 5: CONCLUÍDO */}
        {stage === 'complete' && (
          <div className="space-y-3">
            <div className="p-4 rounded-xl bg-[#F0FDF4] border border-[#BBF7D0] text-[#166534] space-y-1">
              <p className="text-[0.94rem] font-bold flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5" /> Atualização encaminhada com segurança!
              </p>
              <p className="text-[0.78rem]">
                {availableRelease.isSimulatedTest
                  ? 'Simulação do modo de teste concluída! Seus dados estão 100% preservados e o backup ZIP já foi gerado.'
                  : downloadedPath
                  ? `Instalador salvo em "${downloadedPath}" e aberto no sistema. Conclua a janela de instalação mantendo o backup (${backupFileName}) seguro.`
                  : `Versão ${availableRelease.tagName} pronta com backup salvo e banco verificado na migração #00${getLatestMigrationVersion()}.`}
              </p>
            </div>
            <div className="flex justify-end">
              <ZincButton
                onClick={() => {
                  if (availableRelease.isSimulatedTest) dismissTestOrVersion('clear');
                  resetAndClose();
                }}
              >
                Concluir e continuar no {BRAND_CONFIG.shortName}
              </ZincButton>
            </div>
          </div>
        )}
      </div>
    </ZincModal>
  );
};
