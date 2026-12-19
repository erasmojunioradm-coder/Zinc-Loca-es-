import { useCallback, useEffect, useState } from 'react';
import {
  detectRuntimeMode,
  getRepository,
  type RuntimeMode,
  type SelfTestResult,
} from '../../data/repository';
import { eventBus } from '../utils';

export interface RepositoryStatusState {
  ready: boolean;
  mode: RuntimeMode;
  engineLabel: string;
  schemaVersion: number;
  tableCount: number;
  lastSelfTest: SelfTestResult | null;
  runningTest: boolean;
  error: string | null;
  runSelfTest: () => Promise<SelfTestResult>;
}

export function useRepositoryStatus(): RepositoryStatusState {
  const [ready, setReady] = useState(false);
  const [schemaVersion, setSchemaVersion] = useState(0);
  const [lastSelfTest, setLastSelfTest] = useState<SelfTestResult | null>(null);
  const [runningTest, setRunningTest] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const repo = getRepository();
  const mode = detectRuntimeMode();

  const refresh = useCallback(async () => {
    try {
      await repo.init();
      const version = await repo.getSchemaVersion();
      setSchemaVersion(version);
      setReady(true);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao iniciar banco de dados.');
      setReady(false);
    }
  }, [repo]);

  useEffect(() => {
    void refresh();
    const unsub = eventBus.on('data:changed', (payload) => {
      if (payload.action === 'migration' || payload.action === 'selftest') {
        void refresh();
      }
    });
    return unsub;
  }, [refresh]);

  const runSelfTest = useCallback(async (): Promise<SelfTestResult> => {
    setRunningTest(true);
    try {
      const result = await repo.runSelfTest();
      setLastSelfTest(result);
      if (result.ok) {
        setSchemaVersion(result.schemaVersion);
        setReady(true);
        setError(null);
      } else {
        setError(result.error ?? 'Falha no autoteste.');
      }
      return result;
    } finally {
      setRunningTest(false);
    }
  }, [repo]);

  return {
    ready,
    mode,
    engineLabel: repo.engineLabel,
    schemaVersion,
    tableCount: repo.getTableNames().length,
    lastSelfTest,
    runningTest,
    error,
    runSelfTest,
  };
}
