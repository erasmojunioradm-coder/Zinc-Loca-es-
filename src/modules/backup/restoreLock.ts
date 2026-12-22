/**
 * Trava global leve para bloquear gravações em memória -> localStorage
 * durante a restauração/importação de backup e até a recarga do aplicativo.
 * Mantida em arquivo isolado para evitar dependências circulares entre stores.
 */
let restoreWriteLocked = false;

export function isRestoreWriteLocked(): boolean {
  return restoreWriteLocked;
}

export function setRestoreWriteLock(locked: boolean): void {
  restoreWriteLocked = locked;
}
