import { build } from 'esbuild';
import fs from 'node:fs';
import path from 'node:path';

const outDir = path.resolve(process.cwd(), 'dist-electron');
fs.mkdirSync(outDir, { recursive: true });

await build({
  entryPoints: {
    main: path.resolve(process.cwd(), 'electron/main.ts'),
    preload: path.resolve(process.cwd(), 'electron/preload.ts'),
  },
  outdir: outDir,
  bundle: true,
  platform: 'node',
  target: 'node20',
  format: 'cjs',
  sourcemap: true,
  outExtension: { '.js': '.cjs' },
  external: ['electron', 'better-sqlite3', 'electron-updater'],
});

console.log('Electron bundle ready at dist-electron/{main,preload}.cjs');
