/**
 * Utilitário compartilhado entre Electron (main.ts) e Frontend para normalização
 * e comparação semântica real de versões (SemVer [major, minor, patch]).
 */

export function normalizeVersion(versionRaw: string): string {
  const trimmed = String(versionRaw ?? '').trim();
  if (!trimmed) return '0.0.0';
  const match = trimmed.match(/(\d+)\.(\d+)(?:\.(\d+))?/);
  if (!match) {
    return trimmed.replace(/^v/i, '').trim();
  }
  const major = Number(match[1]);
  const minor = Number(match[2]);
  const patch = Number(match[3] ?? '0');
  if (!Number.isInteger(major) || !Number.isInteger(minor) || !Number.isInteger(patch)) {
    return trimmed.replace(/^v/i, '').trim();
  }
  return `${major}.${minor}.${patch}`;
}

export function parseSemver(versionRaw: string): [number, number, number] | null {
  const normalized = normalizeVersion(versionRaw);
  const parts = normalized.split('.');
  if (parts.length !== 3) return null;
  const nums = parts.map((p) => Number(p));
  if (nums.some((n) => !Number.isInteger(n) || n < 0)) return null;
  return [nums[0], nums[1], nums[2]];
}

/** Retorna > 0 se `a > b`, < 0 se `a < b`, 0 se iguais. */
export function compareSemver(aRaw: string, bRaw: string): number {
  const a = parseSemver(aRaw);
  const b = parseSemver(bRaw);
  if (!a || !b) return normalizeVersion(aRaw).localeCompare(normalizeVersion(bRaw));
  for (let i = 0; i < 3; i += 1) {
    if (a[i] !== b[i]) return a[i] - b[i];
  }
  return 0;
}

/** Retorna true somente quando versaoRemota > versaoAtual em SemVer numérico. */
export function isRemoteVersionNewer(remoteRaw: string, currentRaw: string): boolean {
  const remote = parseSemver(remoteRaw);
  const current = parseSemver(currentRaw);
  if (!remote || !current) return false;
  return compareSemver(remoteRaw, currentRaw) > 0;
}

/**
 * Extrai o hash SHA-512 publicado pelo electron-builder em latest.yml / latest-linux.yml.
 * Prioriza o arquivo correspondente ao targetFileName quando informado e usa o sha512 raiz como fallback.
 */
export function extractSha512FromBuilderYml(
  ymlText: string,
  targetFileName?: string
): string | undefined {
  if (!ymlText || !ymlText.trim()) return undefined;
  const cleanTarget = targetFileName?.trim();
  if (cleanTarget) {
    const lines = ymlText.split(/\r?\n/);
    for (let i = 0; i < lines.length; i += 1) {
      const urlMatch = /^\s*-?\s*(?:url|path):\s*['"]?(.+?)['"]?\s*$/.exec(lines[i]);
      if (urlMatch && urlMatch[1].trim() === cleanTarget) {
        for (let j = i + 1; j < Math.min(lines.length, i + 6); j += 1) {
          if (/^\s*-\s/.test(lines[j])) break;
          const shaMatch = /^\s*sha512:\s*['"]?([A-Za-z0-9+/=]{32,})['"]?\s*$/.exec(lines[j]);
          if (shaMatch?.[1]) {
            return shaMatch[1].trim();
          }
        }
      }
    }
  }
  const rootMatch = /^sha512:\s*['"]?([A-Za-z0-9+/=]{32,})['"]?\s*$/m.exec(ymlText);
  if (rootMatch?.[1]) return rootMatch[1].trim();
  const anyMatch = /^\s*sha512:\s*['"]?([A-Za-z0-9+/=]{32,})['"]?\s*$/m.exec(ymlText);
  return anyMatch?.[1]?.trim();
}

