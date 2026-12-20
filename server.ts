import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { z } from 'zod';

const SendWhatsAppSchema = z.object({
  phone: z.string().min(8).max(24),
  message: z.string().min(1).max(4096),
  templateName: z.string().regex(/^[a-z0-9_]{2,128}$/).optional(),
  languageCode: z.string().min(2).max(16).optional(),
  templateParams: z.array(z.string().max(512)).max(10).optional(),
});

function normalizeBrPhoneForApi(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  return digits.startsWith('55') ? digits : `55${digits}`;
}

function getWhatsAppServerConfig() {
  const apiVersion = (process.env.WHATSAPP_API_VERSION || 'v21.0').trim();
  const phoneNumberId = (process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim();
  const accessToken = (process.env.WHATSAPP_ACCESS_TOKEN || '').trim();
  const configured = Boolean(phoneNumberId && accessToken);
  const phoneNumberIdMasked =
    phoneNumberId.length >= 4
      ? `${'*'.repeat(Math.max(0, phoneNumberId.length - 4))}${phoneNumberId.slice(-4)}`
      : phoneNumberId
        ? '****'
        : null;

  return {
    apiVersion,
    phoneNumberId,
    accessToken,
    configured,
    phoneNumberIdMasked,
  };
}

export function createWhatsAppRouter(): express.Router {
  const router = express.Router();
  router.use(express.json({ limit: '64kb' }));

  router.get('/status', (_req: Request, res: Response) => {
    const cfg = getWhatsAppServerConfig();
    res.json({
      configured: cfg.configured,
      apiVersion: cfg.apiVersion,
      phoneNumberIdMasked: cfg.phoneNumberIdMasked,
    });
  });

  router.post('/send', async (req: Request, res: Response) => {
    const parsed = SendWhatsAppSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        ok: false,
        error: 'Dados inválidos para disparo no WhatsApp.',
      });
      return;
    }

    const cfg = getWhatsAppServerConfig();
    if (!cfg.configured) {
      res.status(503).json({
        ok: false,
        configured: false,
        error:
          'API Oficial do WhatsApp não configurada no servidor (WHATSAPP_PHONE_NUMBER_ID / WHATSAPP_ACCESS_TOKEN). Use o envio por link wa.me.',
      });
      return;
    }

    const to = normalizeBrPhoneForApi(parsed.data.phone);
    if (to.length < 12 || to.length > 15) {
      res.status(400).json({
        ok: false,
        error: 'Telefone inválido para padrão internacional E.164 (ex.: +55 DDD + número).',
      });
      return;
    }

    const graphBody = parsed.data.templateName
      ? {
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to,
          type: 'template',
          template: {
            name: parsed.data.templateName,
            language: { code: parsed.data.languageCode || 'pt_BR' },
            ...(parsed.data.templateParams && parsed.data.templateParams.length > 0
              ? {
                  components: [
                    {
                      type: 'body',
                      parameters: parsed.data.templateParams.map((text) => ({
                        type: 'text',
                        text,
                      })),
                    },
                  ],
                }
              : {}),
          },
        }
      : {
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to,
          type: 'text',
          text: {
            preview_url: false,
            body: parsed.data.message,
          },
        };

    const endpoint = `https://graph.facebook.com/${encodeURIComponent(cfg.apiVersion)}/${encodeURIComponent(cfg.phoneNumberId)}/messages`;

    try {
      const upstream = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${cfg.accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(graphBody),
      });

      const payload = (await upstream.json().catch(() => ({}))) as {
        messages?: Array<{ id?: string }>;
        error?: { message?: string };
      };

      if (!upstream.ok) {
        res.status(upstream.status >= 400 && upstream.status < 600 ? upstream.status : 502).json({
          ok: false,
          error: payload.error?.message || `Erro HTTP ${upstream.status} na Meta Cloud API.`,
        });
        return;
      }

      const messageId = payload.messages?.[0]?.id;
      res.json({
        ok: true,
        messageId,
        status: 'sent',
      });
    } catch {
      res.status(502).json({
        ok: false,
        error: 'Falha de comunicação com os servidores da Meta WhatsApp Cloud API.',
      });
    }
  });

  return router;
}

export async function createAppServer() {
  const app = express();
  app.use('/api/whatsapp', createWhatsAppRouter());

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  return app;
}

const isEntrypoint =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isEntrypoint && !process.env.VITEST) {
  const port = Number(process.env.PORT || 3000);
  void createAppServer().then((app) => {
    app.listen(port, '0.0.0.0', () => {
      console.log(`ZiNC server listening on http://0.0.0.0:${port}`);
    });
  });
}
