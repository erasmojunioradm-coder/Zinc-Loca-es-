import { beforeEach, describe, expect, it } from 'vitest';
import { useRentalsStore } from '../src/modules/locacao/rentalsStore';
import { defaultWhatsAppProvider } from '../src/modules/whatsapp/whatsappProvider';
import { useWhatsAppStore } from '../src/modules/whatsapp/whatsappStore';

describe('Central de WhatsApp (Prompt 14)', () => {
  beforeEach(() => {
    useRentalsStore.getState().resetDemoRentals();
    useWhatsAppStore.getState().resetDemoWhatsApp();
  });

  it('gera links oficiais wa.me corretamente sem bibliotecas não oficiais', () => {
    const url = defaultWhatsAppProvider.buildSendUrl('(11) 99999-0000', 'Olá ZiNC!');
    expect(url.startsWith('https://wa.me/5511999990000?text=')).toBe(true);
    expect(url).toContain('Ol%C3%A1');
    expect(defaultWhatsAppProvider.kind).toBe('wa_me_link');
  });

  it('converte cartão do funil em locação real e exporta respostas rápidas', () => {
    const store = useWhatsAppStore.getState();
    const res = store.convertFunnelCardToRental('fn-1', 'Ana');
    expect(res.ok).toBe(true);
    expect(res.rentalNumero).toMatch(/^LOC-2026-\d{4}$/);

    const card = useWhatsAppStore.getState().funnel.find((c) => c.id === 'fn-1')!;
    expect(card.stage).toBe('fechado');

    const exported = store.exportQuickRepliesText();
    expect(exported).toContain('Envio de orçamento');
    expect(store.buildTeamDailyScript()).toContain('ROTEIRO DO DIA');
  });
});
