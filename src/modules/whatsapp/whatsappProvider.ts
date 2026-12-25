import type {
  OfficialSendResponse,
  OfficialServerStatus,
  WhatsAppDispatchPolicyResult,
  WhatsAppInboxMessage,
  WhatsAppProviderMode,
  WhatsAppStatusUpdate,
} from './types';

/**
 * Interface oficial do provedor de WhatsApp do ZiNC.
 * Suporta LinkWaMeProvider (links oficiais wa.me) e OfficialCloudApiProvider (Meta Cloud API via servidor).
 */
export interface ProvedorWhatsApp {
  readonly kind: WhatsAppProviderMode;
  readonly displayName: string;
  buildSendUrl(phone: string, message: string): string;
}

export function normalizeBrPhoneForWa(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10 || digits.length === 11) {
    return `55${digits}`;
  }
  return digits;
}

export function parseHourMinute(hhmm: string): number | null {
  const match = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;
  return hours * 60 + minutes;
}

/**
 * Verifica se o horário atual está fora do período de silêncio configurado.
 * Ex.: quietHoursStart = "21:00", quietHoursEnd = "08:00" bloqueia das 21:00 até 07:59.
 */
export function isWithinAllowedHours(
  quietHoursStart: string,
  quietHoursEnd: string,
  now: Date = new Date()
): boolean {
  const startMin = parseHourMinute(quietHoursStart);
  const endMin = parseHourMinute(quietHoursEnd);
  if (startMin === null || endMin === null || startMin === endMin) {
    return true;
  }

  const currentMin = now.getHours() * 60 + now.getMinutes();

  if (startMin > endMin) {
    // Janela noturna que cruza meia-noite (ex.: 21:00 -> 08:00)
    const inQuiet = currentMin >= startMin || currentMin < endMin;
    return !inQuiet;
  }

  // Janela no mesmo dia (ex.: 12:00 -> 13:00)
  const inQuiet = currentMin >= startMin && currentMin < endMin;
  return !inQuiet;
}

export function evaluateDispatchPolicy(input: {
  phone: string;
  doNotDisturb?: boolean;
  quietHoursStart: string;
  quietHoursEnd: string;
  sentTodayCount: number;
  dailyLimit: number;
  bypassSchedule?: boolean;
  now?: Date;
}): WhatsAppDispatchPolicyResult {
  if (input.doNotDisturb) {
    return {
      allowed: false,
      code: 'lgpd_opt_out',
      reason: 'Cliente marcado como "Não perturbe" (LGPD). Disparo bloqueado.',
    };
  }

  const normalized = normalizeBrPhoneForWa(input.phone);
  if (normalized.length < 12) {
    return {
      allowed: false,
      code: 'invalid_phone',
      reason: 'Telefone inválido ou incompleto para envio no WhatsApp.',
    };
  }

  if (input.sentTodayCount >= input.dailyLimit) {
    return {
      allowed: false,
      code: 'daily_limit',
      reason: `Limite diário de segurança atingido (${input.sentTodayCount}/${input.dailyLimit}).`,
    };
  }

  if (!input.bypassSchedule && !isWithinAllowedHours(input.quietHoursStart, input.quietHoursEnd, input.now)) {
    return {
      allowed: false,
      code: 'quiet_hours',
      reason: `Fora do horário permitido (${input.quietHoursEnd} às ${input.quietHoursStart}).`,
    };
  }

  return { allowed: true };
}

export class LinkWaMeProvider implements ProvedorWhatsApp {
  readonly kind = 'wa_me_link' as const;
  readonly displayName = 'Link oficial wa.me (sem risco de bloqueio)';

  buildSendUrl(phone: string, message: string): string {
    const cleanPhone = normalizeBrPhoneForWa(phone);
    const encoded = encodeURIComponent(message);
    return cleanPhone
      ? `https://wa.me/${cleanPhone}?text=${encoded}`
      : `https://wa.me/?text=${encoded}`;
  }
}

export class OfficialCloudApiProvider implements ProvedorWhatsApp {
  readonly kind = 'official_api' as const;
  readonly displayName = 'API Oficial WhatsApp Cloud (via servidor)';
  private cachedCsrfToken: string | null = null;
  private hasCheckedStatus = false;

  buildSendUrl(phone: string, message: string): string {
    const cleanPhone = normalizeBrPhoneForWa(phone);
    const encoded = encodeURIComponent(message);
    return cleanPhone
      ? `https://wa.me/${cleanPhone}?text=${encoded}`
      : `https://wa.me/?text=${encoded}`;
  }

  async checkServerStatus(): Promise<OfficialServerStatus> {
    this.hasCheckedStatus = true;
    // 1. Prioridade no Electron Desktop: canal IPC nativo (sem HTTP local)
    if (typeof window !== 'undefined' && window.zincDesktop?.getWhatsAppStatus) {
      try {
        const desktopStatus = await window.zincDesktop.getWhatsAppStatus();
        return {
          configured: Boolean(desktopStatus.configured),
          apiVersion: desktopStatus.apiVersion || 'v21.0',
          phoneNumberIdMasked: desktopStatus.phoneNumberIdMasked ?? null,
        };
      } catch {
        return { configured: false, apiVersion: 'v21.0', phoneNumberIdMasked: null };
      }
    }

    // 2. Modo Web: consulta HTTP segura
    if (typeof fetch !== 'function') {
      return { configured: false, apiVersion: 'v21.0', phoneNumberIdMasked: null };
    }
    try {
      const response = await fetch('/api/whatsapp/status', {
        method: 'GET',
        credentials: 'same-origin',
        signal: AbortSignal.timeout(8_000),
      });
      if (!response.ok) {
        return { configured: false, apiVersion: 'v21.0', phoneNumberIdMasked: null };
      }
      const data = (await response.json()) as Partial<OfficialServerStatus> & { csrfToken?: string };
      if (data.csrfToken) {
        this.cachedCsrfToken = data.csrfToken;
      }
      return {
        configured: Boolean(data.configured),
        webhookConfigured: Boolean(data.webhookConfigured),
        apiVersion: data.apiVersion || 'v21.0',
        phoneNumberIdMasked: data.phoneNumberIdMasked ?? null,
      };
    } catch {
      return { configured: false, webhookConfigured: false, apiVersion: 'v21.0', phoneNumberIdMasked: null };
    }
  }

  async fetchInbox(): Promise<{
    ok: boolean;
    webhookConfigured: boolean;
    messages: Array<Omit<WhatsAppInboxMessage, 'read'>>;
    statusUpdates: WhatsAppStatusUpdate[];
  }> {
    if (typeof fetch !== 'function') {
      return { ok: false, webhookConfigured: false, messages: [], statusUpdates: [] };
    }
    try {
      if (!this.hasCheckedStatus && !this.cachedCsrfToken) {
        await this.checkServerStatus();
      }
      const headers: Record<string, string> = {};
      if (this.cachedCsrfToken) {
        headers['X-Zinc-CSRF-Token'] = this.cachedCsrfToken;
      }
      const res = await fetch('/api/whatsapp/inbox', {
        method: 'GET',
        headers,
        credentials: 'same-origin',
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) {
        return { ok: false, webhookConfigured: false, messages: [], statusUpdates: [] };
      }
      const data = (await res.json()) as {
        ok?: boolean;
        webhookConfigured?: boolean;
        messages?: Array<Omit<WhatsAppInboxMessage, 'read'>>;
        statusUpdates?: WhatsAppStatusUpdate[];
      };
      return {
        ok: Boolean(data.ok),
        webhookConfigured: Boolean(data.webhookConfigured),
        messages: Array.isArray(data.messages) ? data.messages : [],
        statusUpdates: Array.isArray(data.statusUpdates) ? data.statusUpdates : [],
      };
    } catch {
      return { ok: false, webhookConfigured: false, messages: [], statusUpdates: [] };
    }
  }

  async sendMessage(payload: {
    phone: string;
    message: string;
    templateName?: string;
    languageCode?: string;
    templateParams?: string[];
  }): Promise<OfficialSendResponse> {
    const fallbackUrl = this.buildSendUrl(payload.phone, payload.message);

    // 1. Prioridade no Electron Desktop: canal IPC nativo isolado (Zero HTTP, Zero portas de rede)
    if (typeof window !== 'undefined' && window.zincDesktop?.sendWhatsAppMessage) {
      try {
        const ipcRes = await window.zincDesktop.sendWhatsAppMessage(payload);
        if (!ipcRes.ok) {
          return {
            ok: false,
            mode: 'official_api',
            fallbackUrl,
            error: ipcRes.error || 'Falha ao enviar mensagem via canal IPC do Electron.',
          };
        }
        return {
          ok: true,
          mode: 'official_api',
          messageId: ipcRes.messageId,
        };
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        return {
          ok: false,
          mode: 'official_api',
          fallbackUrl,
          error: `Erro no canal IPC do Electron: ${msg}`,
        };
      }
    }

    // 2. Modo Web: HTTP protegido por Cookie HttpOnly + Token Anti-CSRF
    if (typeof fetch !== 'function') {
      return {
        ok: false,
        mode: 'official_api',
        fallbackUrl,
        error: 'Cliente HTTP indisponível neste ambiente. Use o link wa.me.',
      };
    }

    try {
      if (!this.hasCheckedStatus && !this.cachedCsrfToken) {
        await this.checkServerStatus();
      }

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (this.cachedCsrfToken) {
        headers['X-Zinc-CSRF-Token'] = this.cachedCsrfToken;
      }

      const response = await fetch('/api/whatsapp/send', {
        method: 'POST',
        headers,
        credentials: 'same-origin',
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(18_000),
      });
      const data = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        messageId?: string;
        error?: string;
      };
      if (!response.ok || !data.ok) {
        return {
          ok: false,
          mode: 'official_api',
          fallbackUrl,
          error: data.error || `Falha no envio oficial (HTTP ${response.status}).`,
        };
      }
      return {
        ok: true,
        mode: 'official_api',
        messageId: data.messageId,
      };
    } catch (err) {
      const isTimeout =
        (err instanceof DOMException || err instanceof Error) && err.name === 'TimeoutError';
      return {
        ok: false,
        mode: 'official_api',
        fallbackUrl,
        error: isTimeout
          ? 'Tempo esgotado ao aguardar o servidor da API oficial. Utilize o envio por link wa.me.'
          : 'Servidor de API oficial inacessível. Utilize o envio por link wa.me.',
      };
    }
  }
}



export const defaultWhatsAppProvider: ProvedorWhatsApp = new LinkWaMeProvider();
export const officialWhatsAppProvider = new OfficialCloudApiProvider();

export function getWhatsAppProvider(mode: WhatsAppProviderMode): ProvedorWhatsApp {
  return mode === 'official_api' ? officialWhatsAppProvider : defaultWhatsAppProvider;
}
