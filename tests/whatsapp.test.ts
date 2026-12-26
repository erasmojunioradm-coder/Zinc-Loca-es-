import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useRentalsStore } from '../src/modules/locacao/rentalsStore';
import {
  defaultWhatsAppProvider,
  evaluateDispatchPolicy,
  getWhatsAppProvider,
  isWithinAllowedHours,
  normalizeBrPhoneForWa,
  officialWhatsAppProvider,
} from '../src/modules/whatsapp/whatsappProvider';
import { useAccessStore } from '../src/modules/acesso/accessStore';
import {
  countDispatchesOnDate,
  interpolateCompanyTemplate,
  useWhatsAppStore,
} from '../src/modules/whatsapp/whatsappStore';

describe('Central de WhatsApp e API Oficial (Prompts 14 e 31)', () => {
  beforeEach(() => {
    useRentalsStore.getState().resetDemoRentals();
    useWhatsAppStore.getState().resetDemoWhatsApp();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('gera links oficiais wa.me corretamente sem bibliotecas não oficiais', () => {
    const url = defaultWhatsAppProvider.buildSendUrl('(11) 99999-0000', 'Olá ZiNC!');
    expect(url.startsWith('https://wa.me/5511999990000?text=')).toBe(true);
    expect(url).toContain('Ol%C3%A1');
    expect(defaultWhatsAppProvider.kind).toBe('wa_me_link');
    expect(getWhatsAppProvider('official_api').kind).toBe('official_api');
  });

  it('normaliza corretamente telefones com DDD 55, com +55 e com outros DDDs', () => {
    expect(normalizeBrPhoneForWa('(55) 99999-8888')).toBe('5555999998888');
    expect(normalizeBrPhoneForWa('(55) 3222-1111')).toBe('555532221111');
    expect(normalizeBrPhoneForWa('+55 (55) 99999-8888')).toBe('5555999998888');
    expect(normalizeBrPhoneForWa('+55 11 99999-0000')).toBe('5511999990000');
    expect(normalizeBrPhoneForWa('+55 11 3333-4444')).toBe('551133334444');
    expect(normalizeBrPhoneForWa('(11) 99999-0000')).toBe('5511999990000');
    expect(normalizeBrPhoneForWa('(21) 3333-4444')).toBe('552133334444');
    expect(normalizeBrPhoneForWa('')).toBe('');
    expect(defaultWhatsAppProvider.buildSendUrl('(55) 99999-8888', 'Oi')).toContain(
      'https://wa.me/5555999998888?text='
    );
  });

  it('exige cliente e itens na conversão do funil, converte em locação real e exporta respostas rápidas', () => {
    const store = useWhatsAppStore.getState();

    const blocked = store.convertFunnelCardToRental('fn-1', 'Ana');
    expect(blocked.ok).toBe(false);

    const res = store.convertFunnelCardToRental('fn-1', 'Ana', {
      clienteId: 'cli-1',
      itens: [{ productId: 'prd-bol-001', tipo: 'produto', quantidade: 2 }],
      dataRetirada: '2027-01-23',
      dataEvento: '2027-01-24',
      dataDevolucaoPrevista: '2027-01-26',
    });
    expect(res.ok).toBe(true);
    expect(res.rentalNumero).toMatch(/^LOC-\d{4}-\d{4}$/);

    const rental = useRentalsStore.getState().rentals.find((r) => r.numero === res.rentalNumero);
    expect(rental?.clienteId).toBe('cli-1');
    expect(rental?.itens.length).toBe(1);

    const card = useWhatsAppStore.getState().funnel.find((c) => c.id === 'fn-1')!;
    expect(card.stage).toBe('fechado');

    const exported = store.exportQuickRepliesText();
    expect(exported).toContain('Envio de orçamento');
    expect(store.buildTeamDailyScript()).toContain('ROTEIRO DO DIA');
  });

  it('respeita janela de silêncio noturna, limite diário e opt-out LGPD antes do disparo', () => {
    const lateNight = new Date('2026-12-20T22:30:00');
    const earlyMorning = new Date('2026-12-20T06:45:00');
    const businessHour = new Date('2026-12-20T14:15:00');

    expect(isWithinAllowedHours('21:00', '08:00', lateNight)).toBe(false);
    expect(isWithinAllowedHours('21:00', '08:00', earlyMorning)).toBe(false);
    expect(isWithinAllowedHours('21:00', '08:00', businessHour)).toBe(true);

    const lgpdBlocked = evaluateDispatchPolicy({
      phone: '(11) 99999-1111',
      doNotDisturb: true,
      quietHoursStart: '21:00',
      quietHoursEnd: '08:00',
      sentTodayCount: 0,
      dailyLimit: 80,
      now: businessHour,
    });
    expect(lgpdBlocked.allowed).toBe(false);
    expect(lgpdBlocked.code).toBe('lgpd_opt_out');

    const limitBlocked = evaluateDispatchPolicy({
      phone: '(11) 99999-1111',
      quietHoursStart: '21:00',
      quietHoursEnd: '08:00',
      sentTodayCount: 80,
      dailyLimit: 80,
      now: businessHour,
    });
    expect(limitBlocked.allowed).toBe(false);
    expect(limitBlocked.code).toBe('daily_limit');
  });

  it('envia pela API Oficial via proxy /api/whatsapp/send e oferece fallback wa.me em falhas', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          configured: true,
          apiVersion: 'v21.0',
          phoneNumberIdMasked: '****7890',
        }),
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          ok: true,
          messageId: 'wamid.HBgNNTUxMTk5OTk5MDAwMBAA',
        }),
      } as Response)
      .mockResolvedValueOnce({
        ok: false,
        status: 503,
        json: async () => ({
          ok: false,
          error: 'API Oficial não configurada no servidor.',
        }),
      } as Response);

    const status = await officialWhatsAppProvider.checkServerStatus();
    expect(status.configured).toBe(true);
    expect(status.phoneNumberIdMasked).toBe('****7890');

    const store = useWhatsAppStore.getState();
    store.setProviderMode('official_api');
    const businessHour = new Date('2026-12-20T14:00:00');

    const okRes = await useWhatsAppStore
      .getState()
      .dispatchQueueItem('wa-q1', { now: businessHour, templateName: 'locadecora_devolucao_lembrete_v1' });
    expect(okRes.ok).toBe(true);
    expect(okRes.status).toBe('enviado_api');
    expect(okRes.externalMessageId).toBe('wamid.HBgNNTUxMTk5OTk5MDAwMBAA');

    const failRes = await useWhatsAppStore
      .getState()
      .dispatchQueueItem('wa-q2', { now: businessHour });
    expect(failRes.ok).toBe(false);
    expect(failRes.status).toBe('falha');
    expect(failRes.fallbackUrl).toContain('https://wa.me/5511966554433');

    const logs = useWhatsAppStore.getState().dispatchLogs;
    expect(logs.length).toBe(2);
    expect(countDispatchesOnDate(logs, businessHour)).toBe(1);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it('bloqueia disparo na fila quando cliente tem LGPD ativo e registra bloqueio no histórico', async () => {
    const store = useWhatsAppStore.getState();
    store.toggleDoNotDisturb('wa-q3');
    const businessHour = new Date('2026-12-20T10:30:00');

    const res = await useWhatsAppStore
      .getState()
      .dispatchQueueItem('wa-q3', { now: businessHour });
    expect(res.ok).toBe(false);
    expect(res.status).toBe('bloqueado_regra');

    const latestLog = useWhatsAppStore.getState().dispatchLogs[0];
    expect(latestLog.status).toBe('bloqueado_regra');
    expect(latestLog.detail).toContain('LGPD');
  });

  it('preenche SOMENTE {{empresa}} nos modelos do WhatsApp sem alterar {{cliente}}, {{data_evento}} nem demais variáveis', () => {
    const template =
      'Obrigado por escolher a {{empresa}}, {{cliente}}! Evento em {{data_evento}} no valor de {{valor}}.';

    const withCompany = interpolateCompanyTemplate(template, 'Encanto Festas');
    expect(withCompany).toBe(
      'Obrigado por escolher a Encanto Festas, {{cliente}}! Evento em {{data_evento}} no valor de {{valor}}.'
    );
    expect(withCompany).toContain('{{cliente}}');
    expect(withCompany).toContain('{{data_evento}}');
    expect(withCompany).toContain('{{valor}}');

    const withBlank = interpolateCompanyTemplate(template, '   ');
    expect(withBlank).toBe(
      'Obrigado por escolher a Sua empresa, {{cliente}}! Evento em {{data_evento}} no valor de {{valor}}.'
    );

    const wt4 = useWhatsAppStore.getState().templates.find((t) => t.id === 'wt-4');
    expect(wt4?.conteudo).toContain('{{empresa}}');
    expect(wt4?.conteudo).not.toContain('ZiNC');

    const prevCompany = useAccessStore.getState().company;
    try {
      useAccessStore.setState((s) => ({
        company: { ...s.company, nomeFantasia: 'Atelier Aurora' },
      }));
      const exported = useWhatsAppStore.getState().exportQuickRepliesText();
      expect(exported).toContain('Atelier Aurora');
      expect(exported).toContain('{{cliente}}');
      expect(exported).toContain('{{data_evento}}');
      expect(useWhatsAppStore.getState().buildTeamDailyScript()).toContain('ROTEIRO DO DIA — Atelier Aurora');

      useAccessStore.setState((s) => ({
        company: { ...s.company, nomeFantasia: '' },
      }));
      const exportedFallback = useWhatsAppStore.getState().exportQuickRepliesText();
      expect(exportedFallback).toContain('Sua empresa');
      expect(exportedFallback).toContain('{{cliente}}');
      expect(useWhatsAppStore.getState().buildTeamDailyScript()).toContain('ROTEIRO DO DIA — Sua empresa');
    } finally {
      useAccessStore.setState({ company: prevCompany });
    }
  });
});
