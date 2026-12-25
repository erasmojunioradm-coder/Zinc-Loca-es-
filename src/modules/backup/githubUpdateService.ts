import {
  compareSemver,
  isRemoteVersionNewer,
  normalizeVersion,
  parseSemver,
} from '../../shared/utils/semver';
import type { AvailableRelease, ReleaseAssetInfo } from './types';

export { compareSemver, isRemoteVersionNewer, normalizeVersion, parseSemver };

export function detectClientOs(): 'windows' | 'linux' {
  if (typeof navigator === 'undefined') return 'linux';
  const ua = (navigator.userAgent || '').toLowerCase();
  return ua.includes('win') ? 'windows' : 'linux';
}

export function formatBytesReadable(bytes: number): string {
  if (bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function createSimulatedTestRelease(targetVersion = '1.0.1'): AvailableRelease {
  const cleanVer = targetVersion.replace(/^v/i, '');
  const tagName = `v${cleanVer}`;
  return {
    tagName,
    version: cleanVer,
    publishedAtIso: new Date().toISOString(),
    publishedAtLabel: 'Hoje · Modo de Teste',
    totalSizeBytes: 84_500_000,
    releaseNotes:
      `Novidades da versão ${tagName} (Simulação de Teste):\n` +
      `• Melhoria de desempenho na abertura da Agenda e Financeiro.\n` +
      `• Correção automática de compatibilidade de datas em aditivos.\n` +
      `• Backup automático antes da instalação verificado com sucesso.`,
    htmlUrl: `https://github.com/erasmojunioradm-coder/Zinc-Loca-es-/releases/tag/${tagName}`,
    assets: [
      {
        name: `ZiNC-Setup-${cleanVer}.exe`,
        sizeBytes: 84_500_000,
        downloadUrl: `https://github.com/erasmojunioradm-coder/Zinc-Loca-es-/releases/download/${tagName}/ZiNC-Setup-${cleanVer}.exe`,
        platform: 'windows',
      },
      {
        name: `zinc-decor-festas_${cleanVer}_amd64.deb`,
        sizeBytes: 76_200_000,
        downloadUrl: `https://github.com/erasmojunioradm-coder/Zinc-Loca-es-/releases/download/${tagName}/zinc-decor-festas_${cleanVer}_amd64.deb`,
        platform: 'linux',
      },
    ],
    isSimulatedTest: true,
  };
}

function isSafeHttpsUrl(rawUrl: unknown): rawUrl is string {
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) return false;
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export async function fetchLatestGithubRelease(input: {
  owner: string;
  repo: string;
  currentVersion: string;
  token?: string;
}): Promise<{
  status: 'up_to_date' | 'update_available' | 'offline' | 'error';
  release?: AvailableRelease;
  message: string;
}> {
  const owner = input.owner.trim();
  const repo = input.repo.trim();
  if (!owner || !repo) {
    return {
      status: 'error',
      message: 'Informe o usuário e repositório do GitHub (ex.: erasmojunioradm-coder/Zinc-Loca-es-).',
    };
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      status: 'offline',
      message: 'Sem conexão com a internet no momento. O sistema continua funcionando normalmente.',
    };
  }

  const safeOwner = encodeURIComponent(owner);
  const safeRepo = encodeURIComponent(repo);

  try {
    const headers: Record<string, string> = {
      Accept: 'application/vnd.github+json',
    };
    if (input.token?.trim()) {
      headers.Authorization = `Bearer ${input.token.trim()}`;
    }

    const res = await fetch(`https://api.github.com/repos/${safeOwner}/${safeRepo}/releases/latest`, {
      headers,
      signal: AbortSignal.timeout(10_000),
    });

    if (res.status === 404) {
      return {
        status: 'up_to_date',
        message: 'Nenhuma versão publicada encontrada ainda neste repositório.',
      };
    }

    if (!res.ok) {
      return {
        status: 'error',
        message: `O GitHub respondeu com código ${res.status}. Verifique o repositório ou token.`,
      };
    }

    const raw = (await res.json()) as {
      tag_name?: string;
      published_at?: string;
      body?: string;
      html_url?: string;
      assets?: Array<{
        name: string;
        size: number;
        browser_download_url: string;
      }>;
    };

    const currentVersion = normalizeVersion(input.currentVersion);
    const tagName = (raw.tag_name ?? '').trim();
    const version = normalizeVersion(tagName);
    const assets: ReleaseAssetInfo[] = (raw.assets ?? [])
      .filter((a) => isSafeHttpsUrl(a?.browser_download_url))
      .map((a) => ({
        name: a.name,
        sizeBytes: a.size ?? 0,
        downloadUrl: a.browser_download_url,
        platform: a.name.endsWith('.exe')
          ? 'windows'
          : a.name.endsWith('.deb')
          ? 'linux'
          : 'other',
      }));

    const release: AvailableRelease = {
      tagName: tagName || `v${version}`,
      version,
      publishedAtIso: raw.published_at ?? new Date().toISOString(),
      publishedAtLabel: raw.published_at
        ? new Date(raw.published_at).toLocaleDateString('pt-BR')
        : 'Recente',
      totalSizeBytes: assets.reduce((s, a) => s + a.sizeBytes, 0),
      releaseNotes: raw.body?.trim() || 'Melhorias de estabilidade e correções.',
      htmlUrl: isSafeHttpsUrl(raw.html_url)
        ? raw.html_url
        : `https://github.com/${safeOwner}/${safeRepo}/releases`,
      assets,
    };

    if (isRemoteVersionNewer(version, currentVersion)) {
      return {
        status: 'update_available',
        release,
        message: `Nova versão v${version} disponível!`,
      };
    }

    return {
      status: 'up_to_date',
      message: `Você já está na versão mais recente (v${currentVersion}).`,
    };
  } catch (err) {
    const isTimeout =
      (err instanceof DOMException || err instanceof Error) && err.name === 'TimeoutError';
    if (isTimeout) {
      return {
        status: 'offline',
        message: 'A consulta de atualizações no GitHub demorou demais para responder. Tente novamente em instantes.',
      };
    }
    const errMessage = err instanceof Error ? err.message : String(err);
    const isNetwork =
      errMessage.includes('fetch') ||
      errMessage.includes('network') ||
      errMessage.includes('timeout') ||
      errMessage.includes('ENOTFOUND') ||
      errMessage.includes('Failed to fetch');
    return {
      status: 'offline',
      message: isNetwork
        ? 'Não foi possível conectar ao GitHub por falha de rede. Verifique sua conexão com a internet.'
        : 'Sem conexão com o GitHub no momento (modo offline seguro).',
    };
  }
}

