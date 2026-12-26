import crypto from 'node:crypto';
import http from 'node:http';
import express from 'express';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createWhatsAppRouter } from '../server';
import { NAV_ITEMS } from '../src/design/tokens';
import { ZINC_MIGRATABLE_KEYS } from '../src/data/relationalExtractor';
import { APP_TABLES, buildInitialSqliteDdl } from '../src/data/schema';
import { canAccessRoute, DEFAULT_RENTAL_RULES, DEFAULT_ROLES } from '../src/modules/acesso/defaults';
import { useCatalogStore } from '../src/modules/catalogo/catalogStore';
import { useCustomersStore } from '../src/modules/clientes/customersStore';
import { useStockStore } from '../src/modules/estoque/stockStore';
import { useAdvancedRentalsStore } from '../src/modules/locacao/advanced/advancedStore';
import { useRentalsStore } from '../src/modules/locacao/rentalsStore';
import { useQuotesStore } from '../src/modules/orcamentos/quotesStore';
import {
  buildSalonBlueprintSvg,
  buildSalonPrintableHtml,
  computeSalonMetrics,
  detectSalonCollisions,
} from '../src/modules/salao2d/salonEngine';
import { useSalonStore } from '../src/modules/salao2d/salonStore';
import type { SalonLayout } from '../src/modules/salao2d/types';
import {
  answerOfflineQuestion,
  buildAbcCatalogSummary,
  buildAssistantSnapshot,
  buildSeasonalForecast,
  simulateWhatIfScenario,
} from '../src/modules/assistente/assistantEngine';
import { useAssistantStore } from '../src/modules/assistente/assistantStore';
import { useWhatsAppStore } from '../src/modules/whatsapp/whatsappStore';

async function startTestServer() {
  const app = express();
  app.use('/api/whatsapp', createWhatsAppRouter());
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address();
  if (!addr || typeof addr === 'string') {
    throw new Error('Failed to bind ephemeral port');
  }
  return {
    baseUrl: `http://127.0.0.1:${addr.port}`,
    close: () => new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve()))),
  };
}

describe('Prompts 25, 27 e 31 (Etapa B) + Integridade do Núcleo', () => {
  const origEnv = { ...process.env };

  beforeEach(() => {
    useCatalogStore.getState().resetDemoCatalog();
    useCustomersStore.getState().resetDemoCustomers();
    useRentalsStore.getState().resetDemoRentals();
    useAdvancedRentalsStore.getState().resetDemoAdvanced();
    useStockStore.getState().resetDemoStock();
    useQuotesStore.getState().resetDemoQuotes();
    useSalonStore.getState().resetDemoSalons();
    useAssistantStore.getState().resetDismissedActions();
    useWhatsAppStore.getState().resetDemoWhatsApp();
  });

  afterEach(() => {
    process.env = { ...origEnv };
    vi.restoreAllMocks();
  });

  it('preserva intacto o núcleo relacional SQLite (49 tabelas / 51 DDL) ao registrar novas rotas e chaves', () => {
    expect(APP_TABLES.length).toBe(49);
    expect(buildInitialSqliteDdl().length).toBe(51);
    expect(ZINC_MIGRATABLE_KEYS).toContain('locadecora_salao_2d_v1');
    expect(ZINC_MIGRATABLE_KEYS).toContain('locadecora_assistente_v1');

    const routeIds = new Set(NAV_ITEMS.map((i) => i.id));
    expect(routeIds.has('salao2d')).toBe(true);
    expect(routeIds.has('assistente')).toBe(true);

    expect(canAccessRoute(DEFAULT_ROLES, 'admin', 'salao2d')).toBe(true);
    expect(canAccessRoute(DEFAULT_ROLES, 'gerente', 'salao2d')).toBe(true);
    expect(canAccessRoute(DEFAULT_ROLES, 'atendimento', 'salao2d')).toBe(true);
    expect(canAccessRoute(DEFAULT_ROLES, 'motorista', 'salao2d')).toBe(false);
    expect(canAccessRoute(DEFAULT_ROLES, 'gerente', 'assistente')).toBe(true);
    expect(canAccessRoute(DEFAULT_ROLES, 'financeiro', 'assistente')).toBe(true);
  });

  it('Prompt 25 — Editor de Salão 2D: detecta colisões, valida estoque real e escapa HTML/SVG', () => {
    const store = useSalonStore.getState();
    const created = store.createLayout({
      nome: 'Festa <script>alert(1)</script>',
      localNome: 'Salão <b>Nobre</b>',
      eventoTipo: 'Casamento',
      widthM: 8,
      lengthM: 6,
      targetGuests: 24,
      dataEvento: '2027-02-14',
    });
    expect(created.demonstracao).toBe(false);

    const el1 = store.addElement(created.id, 'mesa_redonda', 1, 1)!;
    const el2 = store.addElement(created.id, 'mesa_redonda', 1.2, 1.1)!; // sobreposição intencional
    store.addElement(created.id, 'palco', 6.5, 4.5); // fora dos limites 8x6

    const updated = useSalonStore.getState().layouts.find((l) => l.id === created.id)!;
    const issues = detectSalonCollisions(updated);
    expect(issues.some((i) => i.kind === 'overlap' && i.elementAId === el1.id && i.elementBId === el2.id)).toBe(true);
    expect(issues.some((i) => i.kind === 'out_of_bounds')).toBe(true);

    // Vincula uma mesa com quantidade acima do estoque real para disparar alerta
    const catalog = useCatalogStore.getState().items;
    const sampleItem = catalog.find((p) => p.tipo !== 'servico' && p.estoqueTotal > 0)!;
    store.updateElement(created.id, el1.id, {
      productId: sampleItem.id,
      linkedQty: sampleItem.estoqueTotal + 50,
    });

    const latestLayout: SalonLayout = useSalonStore.getState().layouts.find((l) => l.id === created.id)!;
    const metrics = computeSalonMetrics(latestLayout, {
      catalogItems: catalog,
      rentals: useRentalsStore.getState().rentals,
      maintenanceOrders: useStockStore.getState().maintenanceOrders,
      thirdPartyItems: useStockStore.getState().thirdPartyItems,
      optionHolds: useAdvancedRentalsStore.getState().optionHolds,
      rentalRules: DEFAULT_RENTAL_RULES,
    });

    expect(metrics.hasStockAlert).toBe(true);
    expect(metrics.stockChecks[0]?.ok).toBe(false);

    const svg = buildSalonBlueprintSvg(latestLayout);
    const html = buildSalonPrintableHtml(latestLayout, metrics, 'ZiNC <Corp>');
    expect(svg).toContain('<svg');
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
  });

  it('Prompt 27 — Assistente Offline: gera previsão sazonal (centavos inteiros), curva ABC, E se e Q&A', () => {
    const rentals = useRentalsStore.getState().rentals;
    const quotes = useQuotesStore.getState().quotes;
    const products = useCatalogStore.getState().items;
    const customers = useCustomersStore.getState().customers;

    const forecast = buildSeasonalForecast({ rentals, quotes }, 10, '2026-12-15');
    expect(forecast.length).toBe(10);
    for (const w of forecast) {
      expect(Number.isInteger(w.confirmedRevenueCents)).toBe(true);
      expect(Number.isInteger(w.totalProjectedCents)).toBe(true);
      expect(w.totalProjectedCents).toBeGreaterThanOrEqual(w.confirmedRevenueCents);
    }

    const abc = buildAbcCatalogSummary(products, rentals);
    expect(abc.length).toBeGreaterThan(0);
    expect(['A', 'B', 'C']).toContain(abc[0].abcClass);

    const snapshot = buildAssistantSnapshot({ rentals, quotes, products, customers }, 12, '2026-12-15');
    expect(snapshot.actions.length).toBeGreaterThan(0);

    const whatIf = simulateWhatIfScenario(snapshot, {
      extraTicketPercent: 10,
      convertQuotesPercent: 50,
      extraInventoryInvestCents: 200_000,
      projectedMonthlyGainFromStockCents: 80_000,
    });
    expect(Number.isInteger(whatIf.projectedNext4WeeksCents)).toBe(true);
    expect(whatIf.deltaCents).toBeGreaterThan(0);
    expect(whatIf.paybackMonths).not.toBeNull();

    const ansQuotes = answerOfflineQuestion('Quais orçamentos vão expirar?', {
      rentals,
      quotes,
      products,
      customers,
    });
    expect(ansQuotes.suggestedRoute).toBe('orcamentos');

    const ansAbc = answerOfflineQuestion('Quais peças trazem mais receita?', {
      rentals,
      quotes,
      products,
      customers,
    });
    expect(ansAbc.suggestedRoute).toBe('produtos');

    const ansLate = answerOfflineQuestion('Existem devoluções em atraso?', {
      rentals,
      quotes,
      products,
      customers,
    });
    expect(ansLate.suggestedRoute).toBe('locacao');
  });

  it('Prompt 31 (Etapa B) — Webhook Meta GET/POST com HMAC SHA-256 fail-closed, Inbox autenticado e conversão de lead', async () => {
    process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN = 'zinc_verify_secret_token';
    process.env.WHATSAPP_APP_SECRET = 'zinc_meta_app_secret_123';

    const srv = await startTestServer();
    try {
      // 1. Challenge GET inválido -> 403
      const badChallenge = await fetch(
        `${srv.baseUrl}/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=wrong&hub.challenge=12345`
      );
      expect(badChallenge.status).toBe(403);

      // 2. Challenge GET válido -> 200 + echo
      const okChallenge = await fetch(
        `${srv.baseUrl}/api/whatsapp/webhook?hub.mode=subscribe&hub.verify_token=zinc_verify_secret_token&hub.challenge=challenge_ok_99`
      );
      expect(okChallenge.status).toBe(200);
      expect(await okChallenge.text()).toBe('challenge_ok_99');

      // 3. POST Webhook sem assinatura -> 403 (fail-closed)
      const webhookBody = JSON.stringify({
        object: 'whatsapp_business_account',
        entry: [
          {
            changes: [
              {
                value: {
                  contacts: [{ wa_id: '5511988887777', profile: { name: 'Juliana Eventos' } }],
                  messages: [
                    {
                      id: 'wamid.inbound.001',
                      from: '5511988887777',
                      timestamp: '1766000000',
                      type: 'text',
                      text: { body: 'Olá! Gostaria de orçamento para 100 cadeiras.' },
                    },
                  ],
                  statuses: [
                    {
                      id: 'wamid.outbound.001',
                      recipient_id: '5511988887777',
                      status: 'read',
                      timestamp: '1766000005',
                    },
                  ],
                },
              },
            ],
          },
        ],
      });

      const unsignedPost = await fetch(`${srv.baseUrl}/api/whatsapp/webhook`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: webhookBody,
      });
      expect(unsignedPost.status).toBe(403);

      // 4. POST Webhook com HMAC SHA-256 válido -> 200
      const validSig =
        'sha256=' +
        crypto
          .createHmac('sha256', process.env.WHATSAPP_APP_SECRET)
          .update(Buffer.from(webhookBody, 'utf8'))
          .digest('hex');

      const signedPost = await fetch(`${srv.baseUrl}/api/whatsapp/webhook`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Hub-Signature-256': validSig,
        },
        body: webhookBody,
      });
      expect(signedPost.status).toBe(200);

      // 5. GET /inbox sem sessão -> 401
      const unauthInbox = await fetch(`${srv.baseUrl}/api/whatsapp/inbox`);
      expect(unauthInbox.status).toBe(401);

      // 6. Obtém sessão via /status e consulta /inbox autenticado
      const statusRes = await fetch(`${srv.baseUrl}/api/whatsapp/status`);
      const statusData = (await statusRes.json()) as {
        webhookConfigured: boolean;
        csrfToken: string;
      };
      expect(statusData.webhookConfigured).toBe(true);

      // Origem cruzada deve falhar com 403 anti-CSRF
      const badOriginInbox = await fetch(`${srv.baseUrl}/api/whatsapp/inbox`, {
        headers: {
          Origin: 'https://evil.example.com',
          'X-Zinc-Csrf-Token': statusData.csrfToken,
        },
      });
      expect(badOriginInbox.status).toBe(403);

      const authInbox = await fetch(`${srv.baseUrl}/api/whatsapp/inbox`, {
        headers: {
          'X-Zinc-Csrf-Token': statusData.csrfToken,
        },
      });
      expect(authInbox.status).toBe(200);
      const inboxPayload = (await authInbox.json()) as {
        ok: boolean;
        messages: Array<{
          id: string;
          externalMessageId: string;
          fromPhone: string;
          contactName: string;
          text: string;
          type: 'text' | 'image' | 'document' | 'audio' | 'interactive' | 'other';
          timestampIso: string;
        }>;
        statusUpdates: Array<{
          externalMessageId: string;
          recipientId: string;
          status: 'sent' | 'delivered' | 'read' | 'failed';
          timestampIso: string;
        }>;
      };
      expect(inboxPayload.messages.length).toBe(1);
      expect(inboxPayload.messages[0].contactName).toBe('Juliana Eventos');
      expect(inboxPayload.statusUpdates[0].status).toBe('read');

      // 7. Ingestão na Store + conversão em Lead no Funil em 1 clique
      const waStore = useWhatsAppStore.getState();
      const added = waStore.ingestInboxMessages(inboxPayload.messages, inboxPayload.statusUpdates);
      expect(added).toBe(1);

      const inboxItem = useWhatsAppStore.getState().inboxMessages[0];
      expect(inboxItem.read).toBe(false);

      const lead = useWhatsAppStore
        .getState()
        .convertInboxToFunnelLead(inboxItem.id, 'Ana Paula');
      expect(lead).not.toBeNull();
      expect(lead?.contatoNome).toBe('Juliana Eventos');
      expect(useWhatsAppStore.getState().inboxMessages[0].read).toBe(true);
      expect(useWhatsAppStore.getState().inboxMessages[0].linkedLeadId).toBe(lead?.id);
    } finally {
      await srv.close();
    }
  });
});
