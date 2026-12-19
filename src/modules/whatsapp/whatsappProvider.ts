/**
 * Interface oficial do provedor de WhatsApp do ZiNC.
 * Hoje: LinkWaMeProvider (links oficiais wa.me — sem risco de bloqueio).
 * Futuro (Prompt 31): trocar implementação para API oficial sem refazer nenhuma tela.
 */
export interface ProvedorWhatsApp {
  readonly kind: 'wa_me_link' | 'official_api';
  readonly displayName: string;
  buildSendUrl(phone: string, message: string): string;
}

export function normalizeBrPhoneForWa(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (!digits) return '';
  return digits.startsWith('55') ? digits : `55${digits}`;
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

export const defaultWhatsAppProvider: ProvedorWhatsApp = new LinkWaMeProvider();
