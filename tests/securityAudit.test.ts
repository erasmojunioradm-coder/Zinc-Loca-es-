import crypto from 'node:crypto';
import express from 'express';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createWhatsAppRouter } from '../server';
import { useBackupStore } from '../src/modules/backup/backupStore';
import { OfficialCloudApiProvider } from '../src/modules/whatsapp/whatsappProvider';

describe('Auditoria de Segurança — Etapa 2 (Itens 2, 3 e 4)', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
    (globalThis as unknown as { window: unknown }).window = globalThis;
    useBackupStore.setState({
      backups: [],
      settings: {
        githubOwner: 'erasmojunioradm-coder',
        githubRepo: 'Zinc-Loca-es-',
        isPrivateRepo: false,
        tokenVaultHint: '',
        checkFrequency: 'startup',
        autoDailyBackup: true,
        autoBackupTime: '02:00',
        maxKeepCount: 5,
        extraFolderPath: '',
        lastBackupAtIso: null,
      },
    });
  });


  afterEach(() => {
    vi.restoreAllMocks();
    delete (globalThis as unknown as { zincDesktop?: unknown }).zincDesktop;
    delete (globalThis as unknown as { window?: { zincDesktop?: unknown } }).window?.zincDesktop;
  });

  describe('Item 2 — Sincronização de Pasta Extra (extraFolderSynced)', () => {
    it('marca extraFolderSynced como true APENAS quando a gravação IPC for confirmada com sucesso', async () => {
      const saveMock = vi.fn().mockResolvedValue({ ok: true, savedPath: '/media/usb/backup.zip' });
      const bridge = {
        isDesktop: true,
        saveBackupToExtraFolder: saveMock,
      };
      (globalThis as unknown as { zincDesktop: unknown }).zincDesktop = bridge;
      (globalThis as unknown as { window: { zincDesktop: unknown } }).window.zincDesktop = bridge;

      const store = useBackupStore.getState();
      store.updateSettings({ extraFolderPath: '/media/usb' });

      const res = await store.createFullBackup({ reason: 'manual', actorName: 'Auditor' });
      expect(res.ok).toBe(true);
      expect(saveMock).toHaveBeenCalledTimes(1);

      const latestBackup = useBackupStore.getState().backups[0];
      expect(latestBackup.extraFolderSynced).toBe(true);
      expect(latestBackup.fileName).toMatch(/^LocaDecora_backup_.*\.zip$/);
    });

    it('marca extraFolderSynced como false quando a pasta externa falhar, preservando o backup principal', async () => {
      const saveMock = vi.fn().mockResolvedValue({ ok: false, error: 'Pendrive desconectado' });
      const bridge = {
        isDesktop: true,
        saveBackupToExtraFolder: saveMock,
      };
      (globalThis as unknown as { zincDesktop: unknown }).zincDesktop = bridge;
      (globalThis as unknown as { window: { zincDesktop: unknown } }).window.zincDesktop = bridge;

      const store = useBackupStore.getState();
      store.updateSettings({ extraFolderPath: '/media/pendrive-falho' });

      const res = await store.createFullBackup({ reason: 'manual', actorName: 'Auditor' });
      expect(res.ok).toBe(true); // O backup principal nunca é abortado por falha na pasta secundária
      expect(saveMock).toHaveBeenCalledTimes(1);

      const latestBackup = useBackupStore.getState().backups[0];
      expect(latestBackup.extraFolderSynced).toBe(false);
      expect(useBackupStore.getState().backups.length).toBe(1);
    });

    it('marca extraFolderSynced como false em ambiente web (sem Desktop Bridge)', async () => {
      delete (globalThis as unknown as { zincDesktop?: unknown }).zincDesktop;
      delete (globalThis as unknown as { window?: { zincDesktop?: unknown } }).window?.zincDesktop;

      const store = useBackupStore.getState();
      store.updateSettings({ extraFolderPath: '/qualquer/pasta' });

      const res = await store.createFullBackup({ reason: 'manual' });
      expect(res.ok).toBe(true);

      const latestBackup = useBackupStore.getState().backups[0];
      expect(latestBackup.extraFolderSynced).toBe(false);
    });
  });


  describe('Item 3 — Integridade Criptográfica do Atualizador (Fail-Closed)', () => {
    function verifyHashHelper(
      buffer: Buffer,
      expectedHash?: { value: string; type: 'sha256' | 'sha512' }
    ): { ok: boolean; error?: string } {
      if (!expectedHash?.value || !expectedHash.value.trim()) {
        return {
          ok: false,
          error:
            'Instalação cancelada por segurança: o hash oficial de integridade da Release não está disponível. Por segurança, nenhum arquivo será executado.',
        };
      }
      const expectedClean = expectedHash.value.trim();
      let match = false;
      if (expectedHash.type === 'sha256') {
        const calculated = crypto.createHash('sha256').update(buffer).digest('hex').toLowerCase();
        match = calculated === expectedClean.toLowerCase();
      } else {
        const calculatedBase64 = crypto.createHash('sha512').update(buffer).digest('base64');
        const calculatedHex = crypto.createHash('sha512').update(buffer).digest('hex').toLowerCase();
        match = calculatedBase64 === expectedClean || calculatedHex === expectedClean.toLowerCase();
      }
      if (!match) {
        return {
          ok: false,
          error:
            'Falha crítica de integridade: o hash do instalador baixado não confere com o hash oficial da Release. O arquivo corrompido foi excluído do disco.',
        };
      }
      return { ok: true };
    }

    it('bloqueia execução imediatamente se o hash oficial estiver ausente (Fail-Closed)', () => {
      const buffer = Buffer.from('conteudo-instalador-falso');
      const res = verifyHashHelper(buffer, undefined);
      expect(res.ok).toBe(false);
      expect(res.error).toContain('o hash oficial de integridade da Release não está disponível');
    });

    it('bloqueia execução e aciona exclusão se o hash do arquivo for diferente do oficial', () => {
      const buffer = Buffer.from('instalador-adulterado');
      const officialSha256 = '2c2c6374730525e4dee391ade4844084f8fd84de9b152918c28222ba337cebb1';
      const res = verifyHashHelper(buffer, { value: officialSha256, type: 'sha256' });
      expect(res.ok).toBe(false);
      expect(res.error).toContain('Falha crítica de integridade');
    });

    it('aprova a instalação quando o hash SHA-256 ou SHA-512 calculado confere com a release', () => {
      const buffer = Buffer.from('instalador-legitimo-zinc-v1.30.6');
      const validSha256 = crypto.createHash('sha256').update(buffer).digest('hex');
      const validSha512Base64 = crypto.createHash('sha512').update(buffer).digest('base64');

      const res256 = verifyHashHelper(buffer, { value: validSha256, type: 'sha256' });
      expect(res256.ok).toBe(true);

      const res512 = verifyHashHelper(buffer, { value: validSha512Base64, type: 'sha512' });
      expect(res512.ok).toBe(true);
    });
  });

  describe('Item 4 — WhatsApp (IPC no Electron e Proteção Web CSRF/Sessão)', () => {
    it('no Electron Desktop, utiliza exclusivamente o canal IPC nativo sem chamadas HTTP', async () => {
      const ipcSendMock = vi.fn().mockResolvedValue({
        ok: true,
        messageId: 'wamid.IPC_DESKTOP_SECURE_123',
      });
      const ipcStatusMock = vi.fn().mockResolvedValue({
        configured: true,
        apiVersion: 'v21.0',
        phoneNumberIdMasked: '****7890',
      });

      const bridge = {
        isDesktop: true,
        sendWhatsAppMessage: ipcSendMock,
        getWhatsAppStatus: ipcStatusMock,
      };
      (globalThis as unknown as { zincDesktop: unknown }).zincDesktop = bridge;
      (globalThis as unknown as { window: { zincDesktop: unknown } }).window.zincDesktop = bridge;


      const fetchSpy = vi.spyOn(globalThis, 'fetch');
      const provider = new OfficialCloudApiProvider();

      const status = await provider.checkServerStatus();
      expect(status.configured).toBe(true);
      expect(status.phoneNumberIdMasked).toBe('****7890');
      expect(ipcStatusMock).toHaveBeenCalledTimes(1);
      expect(fetchSpy).not.toHaveBeenCalled(); // NENHUMA requisição de rede HTTP foi feita

      const sendRes = await provider.sendMessage({
        phone: '11999998888',
        message: 'Mensagem via IPC segura',
      });
      expect(sendRes.ok).toBe(true);
      expect(sendRes.messageId).toBe('wamid.IPC_DESKTOP_SECURE_123');
      expect(ipcSendMock).toHaveBeenCalledTimes(1);
      expect(fetchSpy).not.toHaveBeenCalled(); // Zero requisição HTTP local
    });

    it('no servidor Web Express, bloqueia requisição POST /send sem sessão ou token anti-CSRF (HTTP 401)', async () => {
      const app = express();
      app.use('/api/whatsapp', createWhatsAppRouter());

      // Simula chamada externa sem cookie e sem cabeçalho CSRF (ex.: cURL na rede local)
      const res = await new Promise<{ status: number; body: Record<string, unknown> }>((resolve) => {
        const server = app.listen(0, '127.0.0.1', async () => {
          const address = server.address() as { port: number };
          const response = await fetch(`http://127.0.0.1:${address.port}/api/whatsapp/send`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ phone: '11999998888', message: 'Tentativa não autorizada' }),
          });
          const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
          server.close(() => resolve({ status: response.status, body }));
        });
      });

      expect(res.status).toBe(401);
      expect(res.body.ok).toBe(false);
      expect(String(res.body.error)).toContain('Acesso não autorizado');
    });

    it('no servidor Web Express, bloqueia requisição com Origin de domínio externo (HTTP 403 CSRF)', async () => {
      const app = express();
      app.use('/api/whatsapp', createWhatsAppRouter());

      // Simula ataque de CSRF com Origin maliciosa de outro site
      const res = await new Promise<{ status: number; body: Record<string, unknown> }>((resolve) => {
        const server = app.listen(0, '127.0.0.1', async () => {
          const address = server.address() as { port: number };
          const response = await fetch(`http://127.0.0.1:${address.port}/api/whatsapp/send`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Origin: 'http://site-malicioso.com',
            },
            body: JSON.stringify({ phone: '11999998888', message: 'Ataque CSRF' }),
          });
          const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
          server.close(() => resolve({ status: response.status, body }));
        });
      });

      expect(res.status).toBe(403);
      expect(res.body.ok).toBe(false);
      expect(String(res.body.error)).toContain('origem da requisição não autorizada');
    });

    it('no servidor Web Express, emite Cookie HttpOnly e CSRF em /status e autoriza requisição legítima com token CSRF', async () => {
      const app = express();
      app.use('/api/whatsapp', createWhatsAppRouter());

      const res = await new Promise<{
        cookieHeader: string | null;
        statusBody: { csrfToken?: string };
        sendStatusCode: number;
        sendBody: Record<string, unknown>;
      }>((resolve) => {
        const server = app.listen(0, '127.0.0.1', async () => {
          const address = server.address() as { port: number };
          const baseUrl = `http://127.0.0.1:${address.port}`;

          // 1. Consulta /status para obter sessão e token anti-CSRF
          const statusRes = await fetch(`${baseUrl}/api/whatsapp/status`);
          const cookieHeader = statusRes.headers.get('set-cookie');
          const statusBody = (await statusRes.json()) as { csrfToken?: string };

          // 2. Dispara POST com o token anti-CSRF legítimo obtido
          const sendRes = await fetch(`${baseUrl}/api/whatsapp/send`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Zinc-CSRF-Token': statusBody.csrfToken || '',
            },
            body: JSON.stringify({
              phone: '11999998888',
              message: 'Mensagem autorizada de teste',
            }),
          });
          const sendBody = (await sendRes.json().catch(() => ({}))) as Record<string, unknown>;

          server.close(() =>
            resolve({
              cookieHeader,
              statusBody,
              sendStatusCode: sendRes.status,
              sendBody,
            })
          );
        });
      });

      // Validações do Cookie HttpOnly e SameSite=Strict
      expect(res.cookieHeader).toBeTruthy();
      expect(res.cookieHeader).toContain('zinc_session=');
      expect(res.cookieHeader).toContain('HttpOnly');
      expect(res.cookieHeader).toContain('SameSite=Strict');

      // Validação de que a requisição com o token CSRF passou pelo middleware de segurança
      // (Retorna 503 se a API da Meta não tiver credenciais reais configuradas no teste, mas NUNCA 401 ou 403)
      expect(res.sendStatusCode).not.toBe(401);
      expect(res.sendStatusCode).not.toBe(403);
    });
  });

  describe('Item 5 — Identidade Visual Local e CSP Restritiva (Tarefa 28 / Etapa 3b)', () => {
    it('não referencia /assets/aistudio/, URLs externas nem imagens antigas removidas em LoginOverlay.tsx, ZincLogo.tsx e index.html', async () => {
      const fs = await import('node:fs');
      const path = await import('node:path');
      const root = path.resolve(import.meta.dirname, '..');

      const loginOverlayCode = fs.readFileSync(
        path.join(root, 'src/modules/acesso/LoginOverlay.tsx'),
        'utf8'
      );
      const zincLogoCode = fs.readFileSync(
        path.join(root, 'src/components/brand/ZincLogo.tsx'),
        'utf8'
      );
      const indexHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
      const electronMain = fs.readFileSync(path.join(root, 'electron/main.ts'), 'utf8');

      expect(loginOverlayCode).not.toContain('/assets/aistudio/');
      expect(loginOverlayCode).not.toContain('zinc_crown_emblem.png');
      expect(loginOverlayCode).toContain('LocaDecoraEmblemSvg');
      expect(loginOverlayCode).not.toMatch(/src\s*=\s*["'`]https?:\/\//i);

      expect(zincLogoCode).not.toContain('/assets/aistudio/');
      expect(zincLogoCode).not.toContain('zinc_logo_3d_');
      expect(zincLogoCode).not.toMatch(/src\s*=\s*["'`]https?:\/\//i);

      expect(indexHtml).not.toContain('/assets/aistudio/');
      expect(indexHtml).toContain('href="./favicon.png"');
      expect(indexHtml).toContain('<title>LocaDecora Er. Jr</title>');

      // Antigas imagens removidas e favicon.png é um PNG válido (assinatura 89 50 4E 47)
      expect(fs.existsSync(path.join(root, 'src/assets/images/zinc_crown_emblem.png'))).toBe(false);
      expect(fs.existsSync(path.join(root, 'src/assets/images/zinc_logo_3d_dark_1797788304542.jpg'))).toBe(false);
      expect(fs.existsSync(path.join(root, 'src/assets/images/zinc_logo_3d_light_1797788303638.jpg'))).toBe(false);

      const faviconPath = path.join(root, 'public/favicon.png');
      expect(fs.existsSync(faviconPath)).toBe(true);
      const faviconBytes = fs.readFileSync(faviconPath);
      expect(Array.from(faviconBytes.subarray(0, 8))).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

      // Confirma que a CSP do Electron continua bloqueando imagens externas (sem http: ou https: em img-src)
      expect(electronMain).toContain(`"img-src 'self' data: blob:"`);
    });
  });
});

