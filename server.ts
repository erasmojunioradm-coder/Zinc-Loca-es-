import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { z } from 'zod';

const INTERNAL_SESSION_SECRET = crypto.randomBytes(32).toString('hex');
const CSRF_TOKEN = crypto.randomBytes(32).toString('hex');
const MAX_INBOX_EVENTS = 500;

export interface ServerInboundMessage {
  id: string;
  externalMessageId: string;
  fromPhone: string;
  contactName: string;
  text: string;
  type: 'text' | 'image' | 'document' | 'audio' | 'interactive' | 'other';
  timestampIso: string;
}

export interface ServerStatusUpdate {
  externalMessageId: string;
  recipientId: string;
  status: 'sent' | 'delivered' | 'read' | 'failed';
  timestampIso: string;
}

function parseCookies(cookieHeader?: string): Record<string, string> {
  const map: Record<string, string> = {};
  if (!cookieHeader) return map;
  for (const item of cookieHeader.split(';')) {
    const [rawKey, ...rawVal] = item.trim().split('=');
    if (rawKey) {
      try {
        map[rawKey] = decodeURIComponent(rawVal.join('='));
      } catch {
        // Ignora cookie com codificação percentual inválida em vez de gerar erro 500
      }
    }
  }
  return map;
}

const SendWhatsAppSchema = z.object({
  phone: z.string().min(8).max(24),
  message: z.string().min(1).max(4096),
  templateName: z.string().regex(/^[a-z0-9_]{2,128}$/).optional(),
  languageCode: z.string().min(2).max(16).optional(),
  templateParams: z.array(z.string().max(512)).max(10).optional(),
});

const MetaWebhookPayloadSchema = z.object({
  object: z.string().optional(),
  entry: z
    .array(
      z.object({
        id: z.string().optional(),
        changes: z
          .array(
            z.object({
              field: z.string().optional(),
              value: z
                .object({
                  contacts: z
                    .array(
                      z.object({
                        wa_id: z.string().optional(),
                        profile: z.object({ name: z.string().optional() }).optional(),
                      })
                    )
                    .optional(),
                  messages: z
                    .array(
                      z.object({
                        id: z.string(),
                        from: z.string(),
                        timestamp: z.string().optional(),
                        type: z.string().optional(),
                        text: z.object({ body: z.string().optional() }).optional(),
                        button: z.object({ text: z.string().optional() }).optional(),
                        interactive: z
                          .object({
                            button_reply: z.object({ title: z.string().optional() }).optional(),
                            list_reply: z.object({ title: z.string().optional() }).optional(),
                          })
                          .optional(),
                      })
                    )
                    .optional(),
                  statuses: z
                    .array(
                      z.object({
                        id: z.string(),
                        recipient_id: z.string().optional(),
                        status: z.enum(['sent', 'delivered', 'read', 'failed']),
                        timestamp: z.string().optional(),
                      })
                    )
                    .optional(),
                })
                .optional(),
            })
          )
          .optional(),
      })
    )
    .optional(),
});

function normalizeBrPhoneForApi(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10 || digits.length === 11) {
    return `55${digits}`;
  }
  return digits;
}

function getWhatsAppServerConfig() {
  const apiVersion = (process.env.WHATSAPP_API_VERSION || 'v21.0').trim();
  const phoneNumberId = (process.env.WHATSAPP_PHONE_NUMBER_ID || '').trim();
  const accessToken = (process.env.WHATSAPP_ACCESS_TOKEN || '').trim();
  const webhookVerifyToken = (process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN || '').trim();
  const appSecret = (process.env.WHATSAPP_APP_SECRET || '').trim();
  const configured = Boolean(phoneNumberId && accessToken);
  const webhookConfigured = Boolean(webhookVerifyToken && appSecret);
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
    webhookVerifyToken,
    appSecret,
    configured,
    webhookConfigured,
    phoneNumberIdMasked,
  };
}

function assertInternalAuth(req: Request, res: Response): boolean {
  const origin = req.headers.origin;
  const host = req.headers.host;
  if (origin) {
    try {
      const parsedOrigin = new URL(origin);
      if (
        host &&
        parsedOrigin.host !== host &&
        !['localhost:3000', '127.0.0.1:3000'].includes(parsedOrigin.host)
      ) {
        res.status(403).json({
          ok: false,
          error: 'Acesso negado: origem da requisição não autorizada (proteção anti-CSRF).',
        });
        return false;
      }
    } catch {
      res.status(403).json({
        ok: false,
        error: 'Acesso negado: formato de cabeçalho Origin inválido.',
      });
      return false;
    }
  }

  const cookies = parseCookies(req.headers.cookie);
  const sessionCookie = cookies['zinc_session'];
  const csrfHeader = req.headers['x-zinc-csrf-token'];

  const cookieValid =
    typeof sessionCookie === 'string' &&
    sessionCookie.length === INTERNAL_SESSION_SECRET.length &&
    crypto.timingSafeEqual(Buffer.from(sessionCookie), Buffer.from(INTERNAL_SESSION_SECRET));

  const csrfValid =
    typeof csrfHeader === 'string' &&
    csrfHeader.length === CSRF_TOKEN.length &&
    crypto.timingSafeEqual(Buffer.from(csrfHeader), Buffer.from(CSRF_TOKEN));

  if (!cookieValid && !csrfValid) {
    res.status(401).json({
      ok: false,
      error: 'Acesso não autorizado: sessão interna ausente ou inválida.',
    });
    return false;
  }
  return true;
}

function verifyMetaSignature(rawBody: Buffer, signatureHeader: string | undefined, appSecret: string): boolean {
  if (!signatureHeader || !signatureHeader.startsWith('sha256=') || !appSecret) {
    return false;
  }
  const providedHex = signatureHeader.slice(7).trim();
  const expectedHex = crypto.createHmac('sha256', appSecret).update(rawBody).digest('hex');
  if (providedHex.length !== expectedHex.length) {
    return false;
  }
  try {
    return crypto.timingSafeEqual(Buffer.from(providedHex, 'hex'), Buffer.from(expectedHex, 'hex'));
  } catch {
    return false;
  }
}

export function createWhatsAppRouter(): express.Router {
  const router = express.Router();
  router.use((_req: Request, res: Response, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
  const inboundMessages: ServerInboundMessage[] = [];
  const statusUpdates: ServerStatusUpdate[] = [];
  const seenExternalIds = new Set<string>();

  // Webhook POST precisa dos bytes crus antes do parser JSON para validar assinatura HMAC SHA-256
  router.post(
    '/webhook',
    express.raw({ type: 'application/json', limit: '128kb' }),
    (req: Request, res: Response) => {
      const cfg = getWhatsAppServerConfig();
      if (!cfg.appSecret) {
        res.status(503).json({
          ok: false,
          error: 'WHATSAPP_APP_SECRET não configurado no servidor (modo fail-closed).',
        });
        return;
      }

      const rawBuffer = Buffer.isBuffer(req.body)
        ? req.body
        : Buffer.from(typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? {}), 'utf8');
      const sigHeader =
        typeof req.headers['x-hub-signature-256'] === 'string'
          ? req.headers['x-hub-signature-256']
          : undefined;

      if (!verifyMetaSignature(rawBuffer, sigHeader, cfg.appSecret)) {
        res.status(403).json({
          ok: false,
          error: 'Assinatura HMAC X-Hub-Signature-256 inválida ou ausente.',
        });
        return;
      }

      let rawJson: unknown;
      try {
        rawJson = JSON.parse(rawBuffer.toString('utf8'));
      } catch {
        res.status(400).json({ ok: false, error: 'JSON inválido no webhook.' });
        return;
      }

      const parsed = MetaWebhookPayloadSchema.safeParse(rawJson);
      if (!parsed.success) {
        res.status(400).json({ ok: false, error: 'Payload de webhook incompatível.' });
        return;
      }

      for (const entry of parsed.data.entry ?? []) {
        for (const change of entry.changes ?? []) {
          const val = change.value;
          if (!val) continue;

          const contactByWaId = new Map<string, string>();
          for (const c of val.contacts ?? []) {
            if (c.wa_id && c.profile?.name) {
              contactByWaId.set(c.wa_id, c.profile.name);
            }
          }

          for (const msg of val.messages ?? []) {
            if (seenExternalIds.has(msg.id)) continue;
            seenExternalIds.add(msg.id);
            const rawSec = Number(msg.timestamp);
            const timestampIso =
              Number.isFinite(rawSec) && rawSec > 0
                ? new Date(rawSec * 1000).toISOString()
                : new Date().toISOString();
            const textBody =
              msg.text?.body ||
              msg.button?.text ||
              msg.interactive?.button_reply?.title ||
              msg.interactive?.list_reply?.title ||
              `[Mensagem ${msg.type || 'recebida'}]`;
            const msgType =
              msg.type === 'text' ||
              msg.type === 'image' ||
              msg.type === 'document' ||
              msg.type === 'audio' ||
              msg.type === 'interactive'
                ? msg.type
                : 'other';

            inboundMessages.unshift({
              id: `wa-in-${msg.id}`,
              externalMessageId: msg.id,
              fromPhone: msg.from,
              contactName: contactByWaId.get(msg.from) || msg.from,
              text: textBody.slice(0, 2000),
              type: msgType,
              timestampIso,
            });
            if (inboundMessages.length > MAX_INBOX_EVENTS) {
              const dropped = inboundMessages.pop();
              if (dropped) seenExternalIds.delete(dropped.externalMessageId);
            }
          }

          for (const st of val.statuses ?? []) {
            const rawSec = Number(st.timestamp);
            const timestampIso =
              Number.isFinite(rawSec) && rawSec > 0
                ? new Date(rawSec * 1000).toISOString()
                : new Date().toISOString();
            statusUpdates.unshift({
              externalMessageId: st.id,
              recipientId: st.recipient_id || '',
              status: st.status,
              timestampIso,
            });
            if (statusUpdates.length > MAX_INBOX_EVENTS) {
              statusUpdates.pop();
            }
          }
        }
      }

      res.status(200).json({ ok: true });
    }
  );

  // Verificação inicial do Webhook na plataforma Meta for Developers
  router.get('/webhook', (req: Request, res: Response) => {
    const cfg = getWhatsAppServerConfig();
    if (!cfg.webhookVerifyToken) {
      res.status(503).send('Webhook verify token not configured');
      return;
    }

    const mode = typeof req.query['hub.mode'] === 'string' ? req.query['hub.mode'] : '';
    const token = typeof req.query['hub.verify_token'] === 'string' ? req.query['hub.verify_token'] : '';
    const challenge = typeof req.query['hub.challenge'] === 'string' ? req.query['hub.challenge'] : '';

    const tokenMatches =
      token.length === cfg.webhookVerifyToken.length &&
      crypto.timingSafeEqual(Buffer.from(token), Buffer.from(cfg.webhookVerifyToken));

    if (mode === 'subscribe' && tokenMatches && challenge) {
      res.status(200).type('text/plain').send(challenge);
      return;
    }
    res.status(403).send('Forbidden');
  });

  router.use(express.json({ limit: '64kb' }));

  router.get('/status', (_req: Request, res: Response) => {
    const cfg = getWhatsAppServerConfig();
    res.setHeader(
      'Set-Cookie',
      `zinc_session=${INTERNAL_SESSION_SECRET}; Path=/api/whatsapp; HttpOnly; SameSite=Strict`
    );
    res.json({
      configured: cfg.configured,
      webhookConfigured: cfg.webhookConfigured,
      apiVersion: cfg.apiVersion,
      phoneNumberIdMasked: cfg.phoneNumberIdMasked,
      csrfToken: CSRF_TOKEN,
    });
  });

  router.get('/inbox', (req: Request, res: Response) => {
    if (!assertInternalAuth(req, res)) return;
    const cfg = getWhatsAppServerConfig();
    res.json({
      ok: true,
      webhookConfigured: cfg.webhookConfigured,
      messages: inboundMessages,
      statusUpdates,
    });
  });

  router.post('/send', async (req: Request, res: Response) => {
    if (!assertInternalAuth(req, res)) return;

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
        signal: AbortSignal.timeout(15_000),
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
    } catch (err) {
      const isTimeout =
        err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError');
      res.status(isTimeout ? 504 : 502).json({
        ok: false,
        error: isTimeout
          ? 'Tempo limite esgotado ao aguardar resposta da Meta WhatsApp Cloud API.'
          : 'Falha de comunicação com os servidores da Meta WhatsApp Cloud API.',
      });
    }
  });

  return router;
}

export async function createAppServer(httpServer?: http.Server) {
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
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ...(httpServer
          ? disableHmr
            ? { hmr: false, ws: { server: httpServer } }
            : { hmr: { server: httpServer } }
          : {}),
      },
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
  const host =
    process.env.HOST ||
    (process.env.NODE_ENV === 'production' || process.env.PORT ? '0.0.0.0' : '127.0.0.1');
  const httpServer = http.createServer();
  void createAppServer(httpServer)
    .then((app) => {
      httpServer.on('request', app);
      httpServer.listen(port, host, () => {
        console.log(`ZiNC server listening on http://${host}:${port}`);
      });
    })
    .catch((err) => {
      console.error('Falha ao inicializar servidor ZiNC:', err);
      process.exitCode = 1;
    });
}
