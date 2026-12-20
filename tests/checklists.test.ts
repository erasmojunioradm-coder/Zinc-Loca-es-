import { describe, expect, it } from 'vitest';
import { DEFAULT_COMPANY_INFO, DEFAULT_RENTAL_RULES } from '../src/modules/acesso/defaults';
import { DEFAULT_RENTALS } from '../src/modules/locacao/defaults';
import {
  DEFAULT_CHECKLIST_TEMPLATES,
  buildChecklistWhatsAppMessage,
  buildClientEventPortalHtml,
  computeChecklistProgress,
  escapeHtml,
} from '../src/modules/checklists/checklistEngine';
import {
  CHECKLISTS_STORAGE_KEY,
  useChecklistsStore,
} from '../src/modules/checklists/checklistStore';

describe('Módulo Checklists & Portal do Cliente (Prompt 25)', () => {
  it('calcula progresso geral, por fase e pendências obrigatórias corretamente', () => {
    const custom = [
      { id: 'c1', fase: 'entrega' as const, texto: 'Levar tapete extra', obrigatorio: true },
    ];
    const statsAll = computeChecklistProgress({
      templateItems: DEFAULT_CHECKLIST_TEMPLATES,
      customItems: custom,
      checkedIds: ['tpl-ent-1', 'c1'],
    });
    expect(statsAll.done).toBe(2);
    expect(statsAll.total).toBe(DEFAULT_CHECKLIST_TEMPLATES.length + 1);
    expect(statsAll.percent).toBeGreaterThan(0);

    const statsEntrega = computeChecklistProgress({
      templateItems: DEFAULT_CHECKLIST_TEMPLATES,
      customItems: custom,
      checkedIds: ['tpl-ent-1', 'c1'],
      phase: 'entrega',
    });
    expect(statsEntrega.done).toBe(2);
    expect(statsEntrega.mandatoryPending).toBe(3); // tpl-ent-2, tpl-ent-3, tpl-ent-5
  });

  it('escapa HTML malicioso (XSS) ao gerar Portal do Cliente autossuficiente', () => {
    const rental = {
      ...DEFAULT_RENTALS[0],
      clienteNome: 'Ana <script>alert("xss")</script>',
      localEvento: 'Salão "Ouro" & Prata',
    };
    const html = buildClientEventPortalHtml({
      rental,
      company: DEFAULT_COMPANY_INFO,
      rules: DEFAULT_RENTAL_RULES,
      clientItems: DEFAULT_CHECKLIST_TEMPLATES.filter((t) => t.fase === 'cliente'),
      options: {
        incluirValores: true,
        incluirReposicao: true,
        incluirPix: true,
        incluirRegras: true,
        incluirChecklistCliente: true,
        mensagemExtra: 'Cuidado com <b>velas</b> <img src=x onerror=alert(1)>',
      },
    });

    expect(html).toContain('<!DOCTYPE html>');
    expect(html).not.toContain('<script>alert("xss")</script>');
    expect(html).not.toContain('<img src=x onerror=alert(1)>');
    expect(html).toContain(escapeHtml('Ana <script>alert("xss")</script>'));
    expect(html).toContain('Salão &quot;Ouro&quot; &amp; Prata');
    expect(html).toContain('Termo simples de conferência');
  });

  it('respeita privacidade quando incluirValores e incluirPix estão desativados', () => {
    const rental = {
      ...DEFAULT_RENTALS[0],
      saldoCents: 150000,
    };
    const html = buildClientEventPortalHtml({
      rental,
      company: { ...DEFAULT_COMPANY_INFO, chavePix: 'pix-secreto@loja.com' },
      rules: DEFAULT_RENTAL_RULES,
      clientItems: [],
      options: {
        incluirValores: false,
        incluirReposicao: false,
        incluirPix: false,
        incluirRegras: false,
        incluirChecklistCliente: false,
      },
    });

    expect(html).not.toContain('Resumo financeiro');
    expect(html).not.toContain('pix-secreto@loja.com');
  });

  it('formata mensagem WhatsApp clara com itens e lembretes', () => {
    const rental = DEFAULT_RENTALS[0];
    const msg = buildChecklistWhatsAppMessage({
      rental,
      company: DEFAULT_COMPANY_INFO,
      clientItems: [{ id: 'x', fase: 'cliente', texto: 'Evitar chuva nos estofados', obrigatorio: true }],
      includeValues: true,
      includePix: true,
    });
    expect(msg).toContain(rental.numero);
    expect(msg).toContain('Evitar chuva nos estofados');
    expect(msg).toContain('Valor único da locação');
  });

  it('persiste progresso, itens exclusivos, notas e modelos padrão no localStorage', () => {
    const storeMap = new Map<string, string>();
    const prevStorage = globalThis.localStorage;
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem: (k: string) => storeMap.get(k) ?? null,
        setItem: (k: string, v: string) => {
          storeMap.set(k, v);
        },
        removeItem: (k: string) => {
          storeMap.delete(k);
        },
        clear: () => {
          storeMap.clear();
        },
        key: (i: number) => Array.from(storeMap.keys())[i] ?? null,
        get length() {
          return storeMap.size;
        },
      },
    });

    try {
      const store = useChecklistsStore.getState();
      store.toggleItem('loc-test', 'tpl-ent-1');
      store.addCustomItem('loc-test', 'entrega', 'Confirmar vaga do caminhão', true);
      store.setRentalNotes('loc-test', 'Entregar pelo portão lateral');

      const persisted = JSON.parse(storeMap.get(CHECKLISTS_STORAGE_KEY) || '{}');
      expect(persisted.progressByRentalId['loc-test'].checkedIds).toContain('tpl-ent-1');
      expect(persisted.progressByRentalId['loc-test'].customItems[0].texto).toBe(
        'Confirmar vaga do caminhão'
      );
      expect(persisted.progressByRentalId['loc-test'].observacoes).toBe(
        'Entregar pelo portão lateral'
      );

      store.resetRentalChecklist('loc-test');
      const afterReset = JSON.parse(storeMap.get(CHECKLISTS_STORAGE_KEY) || '{}');
      expect(afterReset.progressByRentalId['loc-test']).toBeUndefined();
    } finally {
      Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        value: prevStorage,
      });
    }
  });
});
