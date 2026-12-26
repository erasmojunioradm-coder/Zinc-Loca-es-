import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAccessStore } from '../src/modules/acesso/accessStore';
import { DEFAULT_COMPANY_INFO } from '../src/modules/acesso/defaults';
import { PaymentPanelModal } from '../src/modules/locacao/PaymentPanelModal';
import { buildPixCopyPastePayload } from '../src/modules/locacao/rentalPricing';
import { QuotePdfPreviewModal } from '../src/modules/orcamentos/QuotePdfPreviewModal';
import { useQuotesStore } from '../src/modules/orcamentos/quotesStore';
import { buildPixBrCodeWithCrc, crc16Ccitt } from '../src/modules/pdv/pdvStore';

function parseEmvTlvs(payload: string): Array<{ id: string; len: number; value: string }> {
  const tags: Array<{ id: string; len: number; value: string }> = [];
  let i = 0;
  while (i + 4 <= payload.length) {
    const id = payload.slice(i, i + 2);
    const lenStr = payload.slice(i + 2, i + 4);
    const len = Number(lenStr);
    if (!/^\d{2}$/.test(lenStr) || !Number.isFinite(len) || i + 4 + len > payload.length) {
      throw new Error(`TLV inválido na posição ${i} (tag ${id}, len ${lenStr})`);
    }
    const value = payload.slice(i + 4, i + 4 + len);
    tags.push({ id, len, value });
    i += 4 + len;
  }
  if (i !== payload.length) {
    throw new Error(`Sobraram ${payload.length - i} bytes não parseados no BR Code`);
  }
  return tags;
}

function createMemoryStorage(initial?: Record<string, string>): Storage {
  const map = new Map<string, string>(Object.entries(initial ?? {}));
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key: string) => map.get(key) ?? null,
    key: (index: number) => Array.from(map.keys())[index] ?? null,
    removeItem: (key: string) => {
      map.delete(key);
    },
    setItem: (key: string, value: string) => {
      map.set(key, String(value));
    },
  };
}

describe('Tarefa 9 · Pix válido com CRC-16, validação de chave e sem chave de exemplo', () => {
  const originalLocalStorage = globalThis.localStorage;

  beforeEach(() => {
    Object.defineProperty(globalThis, 'localStorage', {
      value: createMemoryStorage(),
      configurable: true,
      writable: true,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    Object.defineProperty(globalThis, 'localStorage', {
      value: originalLocalStorage,
      configurable: true,
      writable: true,
    });
  });

  it('remove chave Pix de exemplo das configurações padrão e não gera Pix sem chave cadastrada', () => {
    expect(DEFAULT_COMPANY_INFO.chavePix).toBe('');
    expect(buildPixCopyPastePayload('', 1, 'LOC-2026-0160')).toBe('');
    expect(buildPixBrCodeWithCrc('', 1, 'PDV1')).toBe('');
    expect(buildPixCopyPastePayload('telefone-sem-55-11999998888', 100, 'LOC-1')).toBe('');
  });

  it('gera Pix de R$ 0,01 válido em locação, orçamento e PDV usando CRC-16 real e limites de nome (25) e cidade (15)', () => {
    const payload = buildPixCopyPastePayload('financeiro@zincdecor.com.br', 1, 'LOC-2026-0160', {
      merchantName: 'Decoração de Festas & Eventos Extraordinários LTDA',
      merchantCity: 'São José dos Campos',
    });

    expect(payload).not.toBe('');
    expect(payload.endsWith('ABCD')).toBe(false);

    const tlvs = parseEmvTlvs(payload);
    const byId = Object.fromEntries(tlvs.map((t) => [t.id, t.value]));

    expect(byId['00']).toBe('01');
    expect(byId['53']).toBe('986');
    expect(byId['54']).toBe('0.01');
    expect(byId['58']).toBe('BR');

    // Nome máx 25 chars sem acento, Cidade máx 15 chars sem acento
    expect(byId['59'].length).toBeLessThanOrEqual(25);
    expect(byId['59']).toBe('DECORACAO DE FESTAS & EVE');
    expect(byId['60'].length).toBeLessThanOrEqual(15);
    expect(byId['60']).toBe('SAO JOSE DOS CA');

    // Subtags do Merchant Account Information (26)
    const sub26 = parseEmvTlvs(byId['26']);
    expect(sub26.find((s) => s.id === '00')?.value).toBe('br.gov.bcb.pix');
    expect(sub26.find((s) => s.id === '01')?.value).toBe('financeiro@zincdecor.com.br');

    // CRC-16 real conferindo os últimos 4 hex
    const bodyWithoutCrc = payload.slice(0, -4);
    const crc = payload.slice(-4);
    expect(crc).toBe(crc16Ccitt(bodyWithoutCrc));
  });

  it('valida tipos de chave Pix (telefone exige +55, CPF/CNPJ válidos, e-mail e EVP)', () => {
    const phoneOk = buildPixCopyPastePayload('+55 (11) 99999-8888', 1, 'LOC-1');
    expect(phoneOk).not.toBe('');
    const sub26Phone = parseEmvTlvs(Object.fromEntries(parseEmvTlvs(phoneOk).map((t) => [t.id, t.value]))['26']);
    expect(sub26Phone.find((s) => s.id === '01')?.value).toBe('+5511999998888');

    // Telefone formatado sem +55 é recusado
    expect(buildPixCopyPastePayload('(11) 99999-8888', 1, 'LOC-1')).toBe('');
    // Texto qualquer é recusado
    expect(buildPixCopyPastePayload('chave-qualquer-invalida', 1, 'LOC-1')).toBe('');
    // CPF inválido é recusado; CPF válido (52998224725) é aceito
    expect(buildPixCopyPastePayload('111.111.111-11', 1, 'LOC-1')).toBe('');
    expect(buildPixCopyPastePayload('529.982.247-25', 1, 'LOC-1')).not.toBe('');
    // CNPJ válido (11222333000181) é aceito
    expect(buildPixCopyPastePayload('11.222.333/0001-81', 1, 'LOC-1')).not.toBe('');
    // Chave aleatória UUID é aceita
    expect(buildPixCopyPastePayload('123e4567-e89b-12d3-a456-426614174000', 1, 'LOC-1')).not.toBe('');
  });

  it('PaymentPanelModal e QuotePdfPreviewModal não geram Pix sem chave cadastrada e exibem aviso', async () => {
    const quote = useQuotesStore.getState().quotes[0];

    const payEmptyHtml = renderToStaticMarkup(
      React.createElement(PaymentPanelModal, {
        open: true,
        referenceCode: 'LOC-2026-0148',
        suggestedAmountCents: 1,
        onClose: () => {},
        onConfirm: () => {},
        onNotify: () => {},
      })
    );
    expect(payEmptyHtml).toContain('Cadastre uma chave Pix');
    expect(payEmptyHtml).not.toContain('Copiar código Pix');
    expect(payEmptyHtml).not.toContain('6304ABCD');

    const quoteEmptyHtml = renderToStaticMarkup(
      React.createElement(QuotePdfPreviewModal, {
        quote,
        onClose: () => {},
        onToggleUnit: () => {},
        onNotify: () => {},
      })
    );
    expect(quoteEmptyHtml).toContain('Cadastre uma chave Pix');
    expect(quoteEmptyHtml).not.toContain('6304ABCD');

    useAccessStore.getState().setCompany({
      nomeFantasia: 'Buffet Aurora Festas',
      cidade: 'Curitiba',
      chavePix: '+5511999998888',
    });
    useAccessStore.getState().persistNow();

    const saved = JSON.parse(localStorage.getItem('locadecora_acesso_v1') || '{}') as {
      company?: { chavePix?: string; cidade?: string; nomeFantasia?: string };
    };
    expect(saved.company?.chavePix).toBe('+5511999998888');
    expect(saved.company?.cidade).toBe('Curitiba');

    // Recarrega os módulos para o Zustand iniciar com os dados persistidos no localStorage
    vi.resetModules();
    const { PaymentPanelModal: FreshPaymentPanel } = await import('../src/modules/locacao/PaymentPanelModal');
    const { QuotePdfPreviewModal: FreshQuoteModal } = await import('../src/modules/orcamentos/QuotePdfPreviewModal');
    const { useQuotesStore: freshQuotesStore } = await import('../src/modules/orcamentos/quotesStore');
    const freshQuote = freshQuotesStore.getState().quotes[0];

    const payValidHtml = renderToStaticMarkup(
      React.createElement(FreshPaymentPanel, {
        open: true,
        referenceCode: 'LOC-2026-0148',
        suggestedAmountCents: 1,
        onClose: () => {},
        onConfirm: () => {},
        onNotify: () => {},
      })
    );
    expect(payValidHtml).toContain('Copiar código Pix');
    expect(payValidHtml).toContain('BUFFET AURORA FESTAS');
    expect(payValidHtml).toContain('CURITIBA');
    expect(payValidHtml).toContain('aria-label="QR Code Pix"');
    expect(payValidHtml).toContain('<path d="M0,0');
    expect(payValidHtml).not.toContain('lucide-qr-code');
    expect(payValidHtml).not.toContain('6304ABCD');

    const quoteValidHtml = renderToStaticMarkup(
      React.createElement(FreshQuoteModal, {
        quote: freshQuote,
        onClose: () => {},
        onToggleUnit: () => {},
        onNotify: () => {},
      })
    );
    expect(quoteValidHtml).toContain('BUFFET AURORA FESTAS');
    expect(quoteValidHtml).toContain('CURITIBA');
    expect(quoteValidHtml).toContain('+5511999998888');
    expect(quoteValidHtml).not.toContain('6304ABCD');
  });
});
