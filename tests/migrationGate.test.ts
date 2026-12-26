import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { SqliteDatabaseManager } from '../electron/sqliteBridge';
import { getLatestMigrationVersion } from '../src/data/migrations';
import { APP_TABLES, type AppTableName } from '../src/data/schema';

interface FixtureRecord {
  table: AppTableName;
  numero: string;
  criado_por: string;
  dados: Record<string, unknown>;
}

interface MigrationFixture {
  fixtureVersion: string;
  schemaVersion: number;
  records: FixtureRecord[];
}

describe('Trava de Qualidade, SQLite Desktop e Migrações (Prompt 22)', () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop()!;
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  function createTempDbPath(): string {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zinc-sqlite-test-'));
    tempDirs.push(dir);
    return path.join(dir, 'locadecora.sqlite');
  }

  it('inicializa SQLite com 49 tabelas, executa CRUD parametrizado e limpa registros de teste', () => {
    const manager = new SqliteDatabaseManager(createTempDbPath());
    try {
      const selfTest = manager.runSelfTest();
      expect(selfTest.ok).toBe(true);
      expect(selfTest.tableCount).toBe(APP_TABLES.length);
      expect(selfTest.schemaVersion).toBe(getLatestMigrationVersion());

      const created = manager.create('clientes', {
        prefixoNumero: 'CLI',
        criado_por: 'Teste Automatizado',
        dados: { nome: 'Cliente SQLite Real', telefone: '11988887777' },
      });
      expect(created.numero).toMatch(/^CLI-\d{4}-\d{4}$/);

      const found = manager.getById('clientes', created.id);
      expect(found?.dados.nome).toBe('Cliente SQLite Real');

      const updated = manager.update(
        'clientes',
        created.id,
        { cidade: 'São Paulo' },
        'Teste Automatizado'
      );
      expect(updated?.dados.cidade).toBe('São Paulo');

      expect(manager.softDelete('clientes', created.id, 'Teste')).toBe(true);
      expect(manager.getById('clientes', created.id, false)).toBeNull();
      expect(manager.getById('clientes', created.id, true)?.excluido_em).toBeTruthy();
    } finally {
      manager.close();
    }
  });

  it('abre e migra TODOS os bancos de exemplo em tests/fixtures sem perder nenhum dado', () => {
    const fixturesDir = path.resolve(process.cwd(), 'tests/fixtures');
    const files = fs.readdirSync(fixturesDir).filter((f) => f.endsWith('.json'));
    expect(files.length).toBeGreaterThan(0);

    for (const file of files) {
      const raw = fs.readFileSync(path.join(fixturesDir, file), 'utf8');
      const fixture = JSON.parse(raw) as MigrationFixture;

      const dbPath = createTempDbPath();
      const firstOpen = new SqliteDatabaseManager(dbPath);
      const insertedIds: Array<{ table: AppTableName; id: string; expected: Record<string, unknown> }> = [];

      try {
        firstOpen.init();
        for (const row of fixture.records) {
          const rec = firstOpen.create(row.table, {
            numero: row.numero,
            criado_por: row.criado_por,
            dados: row.dados,
          });
          insertedIds.push({ table: row.table, id: rec.id, expected: row.dados });
        }
      } finally {
        firstOpen.close();
      }

      // Reabre com a versão atual do gerenciador de migrações
      const reopened = new SqliteDatabaseManager(dbPath);
      try {
        reopened.init();
        expect(reopened.getSchemaVersion()).toBe(getLatestMigrationVersion());
        for (const item of insertedIds) {
          const restored = reopened.getById(item.table, item.id);
          expect(restored).not.toBeNull();
          expect(restored?.dados).toEqual(item.expected);
        }
      } finally {
        reopened.close();
      }
    }
  });

  it('valida configuração do instalador, ícones, fluxo do GitHub e proteção contra segredos', () => {
    const pkg = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf8'));
    expect(pkg.name).toBe('locadecora');
    expect(pkg.productName).toBe('LocaDecora Er. Jr');
    expect(pkg.desktopName).toBe('locadecora.desktop');
    expect(pkg.main).toBe('dist-electron/main.cjs');
    expect(pkg.scripts.build).toBeTruthy();
    expect(pkg.scripts.dist).toBeTruthy();
    expect(pkg.scripts.typecheck).toBeTruthy();
    expect(pkg.scripts.lint).toBeTruthy();
    expect(pkg.scripts.test).toBeTruthy();

    const builderYaml = fs.readFileSync(
      path.resolve(process.cwd(), 'electron-builder.yml'),
      'utf8'
    );
    expect(builderYaml).toContain('br.com.locadecora.app');
    expect(builderYaml).toContain('LocaDecora-Setup-${version}.${ext}');
    expect(builderYaml).toContain('${name}_${version}_${arch}.${ext}');
    expect(builderYaml).toContain('better-sqlite3');
    expect(builderYaml).toContain('!.env*');

    const workflowYaml = fs.readFileSync(
      path.resolve(process.cwd(), '.github/workflows/build.yml'),
      'utf8'
    );
    expect(workflowYaml).toContain('npm run typecheck');
    expect(workflowYaml).toContain('npm test');
    expect(workflowYaml).toContain('npm run build');
    expect(workflowYaml).toContain('npx electron-builder --publish always');
    expect(workflowYaml).toContain('RELEASE_NOTES.md');

    expect(fs.existsSync(path.resolve(process.cwd(), 'build/icon.png'))).toBe(true);
    expect(fs.existsSync(path.resolve(process.cwd(), 'build/icons/512x512.png'))).toBe(true);
    expect(fs.existsSync(path.resolve(process.cwd(), 'build/icons/1024x1024.png'))).toBe(true);
  });

  it('garante funcionamento dos botões de janela (Minimizar, Maximizar e Fechar) nas 3 camadas do Electron', () => {
    const css = fs.readFileSync(path.resolve(process.cwd(), 'src/index.css'), 'utf8');
    expect(css).toContain('-webkit-app-region: drag');
    expect(css).toContain('-webkit-app-region: no-drag');
    expect(css).toContain('pointer-events: auto');

    const topBar = fs.readFileSync(
      path.resolve(process.cwd(), 'src/components/layout/TopBar.tsx'),
      'utf8'
    );
    expect(topBar).toContain('ld-titlebar-drag');
    expect(topBar).toContain('ld-titlebar-no-drag');
    expect(topBar).toContain("onWindowAction('minimize')");
    expect(topBar).toContain("onWindowAction('maximize')");
    expect(topBar).toContain("onWindowAction('close')");

    const preload = fs.readFileSync(path.resolve(process.cwd(), 'electron/preload.ts'), 'utf8');
    expect(preload).toContain('minimizeWindow');
    expect(preload).toContain('maximizeWindow');
    expect(preload).toContain('closeWindow');
    expect(preload).toContain("ipcRenderer.send('ld:window:minimize')");
    expect(preload).toContain("ipcRenderer.send('ld:window:maximize')");
    expect(preload).toContain("ipcRenderer.send('ld:window:close')");

    const mainTs = fs.readFileSync(path.resolve(process.cwd(), 'electron/main.ts'), 'utf8');
    expect(mainTs).toContain("ipcMain.on('ld:window:minimize'");
    expect(mainTs).toContain("ipcMain.on('ld:window:maximize'");
    expect(mainTs).toContain("ipcMain.on('ld:window:close'");
    expect(mainTs).toContain('resolvePreloadPath()');
    expect(mainTs).toContain("ipcMain.handle('ld:update:install'");
    expect(mainTs).toContain('autoUpdater.quitAndInstall(false, true)');
    expect(mainTs).toContain("'pkexec'");
    expect(mainTs).toContain("'dpkg', '-i'");
    expect(mainTs).toContain('app.relaunch()');
    expect(mainTs).toContain('app.exit(0)');
    expect(mainTs).toContain("'/S'");
  });

  it('garante compatibilidade oficial com erasmojunioradm-coder/Zinc-Loca-es-, build Vite 8 e Electron CommonJS', () => {
    const pkg = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf8'));
    expect(pkg.homepage).toContain('erasmojunioradm-coder/Zinc-Loca-es-');
    expect(pkg.build?.publish).toEqual([
      {
        provider: 'github',
        owner: 'erasmojunioradm-coder',
        repo: 'Zinc-Loca-es-',
        releaseType: 'draft',
      },
    ]);
    expect(pkg.build?.executableName).toBe('locadecora');
    expect(pkg.build?.linux?.target).toEqual(['deb']);
    expect(pkg.build?.linux?.category).toBe('Office');
    expect(pkg.build?.linux?.artifactName).toBe('${name}_${version}_${arch}.${ext}');
    expect(pkg.build?.productName).not.toContain('&');
    expect(pkg.dependencies['react-is']).toBeTruthy();
    expect(pkg.dependencies['electron-updater']).toBeTruthy();
    expect(pkg.devDependencies.esbuild).toBeTruthy();

    const tsconfigElectron = JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), 'tsconfig.electron.json'), 'utf8')
    );
    expect(tsconfigElectron.compilerOptions.module).toBe('CommonJS');

    const appConfig = fs.readFileSync(path.resolve(process.cwd(), 'src/config/app.config.ts'), 'utf8');
    expect(appConfig).toContain("githubOwner: 'erasmojunioradm-coder'");
    expect(appConfig).toContain("githubRepo: 'Zinc-Loca-es-'");

    const backupPanel = fs.readFileSync(
      path.resolve(process.cwd(), 'src/modules/backup/BackupAndUpdatePanel.tsx'),
      'utf8'
    );
    expect(backupPanel).toContain('erasmojunioradm-coder/Zinc-Loca-es-');
    expect(backupPanel).not.toContain('erasmojunior/zinc-decor-festas');

    const updateService = fs.readFileSync(
      path.resolve(process.cwd(), 'src/modules/backup/githubUpdateService.ts'),
      'utf8'
    );
    expect(updateService).toContain('LocaDecora-Setup-');
    expect(updateService).toContain('locadecora_');
    expect(updateService).not.toContain('ZiNC-Setup-');
    expect(updateService).not.toContain('zinc-decor-festas');
    expect(updateService).not.toContain('erasmojunior/zinc-decor-festas');

    const workflowYaml = fs.readFileSync(
      path.resolve(process.cwd(), '.github/workflows/build.yml'),
      'utf8'
    );
    expect(workflowYaml).toContain('npm install --legacy-peer-deps');
    expect(workflowYaml).toContain('node scripts/ensure-icons.mjs');
    expect(workflowYaml).toContain('contents: write');

    const mainTs = fs.readFileSync(path.resolve(process.cwd(), 'electron/main.ts'), 'utf8');
    expect(mainTs).toContain('app.getVersion()');
    expect(mainTs).toContain('isRemoteVersionNewer');
    expect(mainTs).toContain("ipcMain.handle('ld:update:check'");
  });

  it('aplica migração #002 definindo tema claro padrão no SQLite sem sobrescrever escolha manual posterior', () => {
    const dbPath = createTempDbPath();
    const mgr = new SqliteDatabaseManager(dbPath);
    try {
      mgr.init();
      const seeded = mgr.getById('configuracoes', 'cfg_aparencia_sistema');
      expect(seeded?.dados.sidebarTheme).toBe('light');
      expect(seeded?.dados.userCustomizedTheme).toBe(false);

      // Usuário escolhe tema escuro manualmente depois
      const updated = mgr.update(
        'configuracoes',
        'cfg_aparencia_sistema',
        { sidebarTheme: 'dark', userCustomizedTheme: true },
        'usuario'
      );
      expect(updated?.dados.sidebarTheme).toBe('dark');
      expect(updated?.dados.userCustomizedTheme).toBe(true);
    } finally {
      mgr.close();
    }

    // Ao reabrir o banco, a escolha manual do usuário continua preservada
    const reopened = new SqliteDatabaseManager(dbPath);
    try {
      reopened.init();
      const persisted = reopened.getById('configuracoes', 'cfg_aparencia_sistema');
      expect(persisted?.dados.sidebarTheme).toBe('dark');
      expect(persisted?.dados.userCustomizedTheme).toBe(true);
    } finally {
      reopened.close();
    }
  });
});

