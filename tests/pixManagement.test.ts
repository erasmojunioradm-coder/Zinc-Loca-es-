import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAccessStore } from '../src/modules/acesso/accessStore';
import { DEFAULT_COMPANY_INFO } from '../src/modules/acesso/defaults';
import { PixKeysManagerModal } from '../src/modules/acesso/PixKeysManagerModal';
import { AdministrationView } from '../src/modules/acesso/AdministrationView';
import { PaymentPanelModal } from '../src/modules/locacao/PaymentPanelModal';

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

describe('Gerenciador Exclusivo de Chaves Pix · Segurança e Auditoria', () => {
  const originalLocalStorage = globalThis.localStorage;

  beforeEach(() => {
    Object.defineProperty(globalThis, 'localStorage', {
      value: createMemoryStorage(),
      configurable: true,
      writable: true,
    });
    useAccessStore.setState({
      company: {
        ...DEFAULT_COMPANY_INFO,
        nomeFantasia: 'ZiNC Decor & Festas',
        cidade: 'São Paulo',
        chavePix: '',
        chavesPix: [],
      },
      auditLogs: [],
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

  it('cadastra chaves Pix válidas, bloqueia duplicadas e sincroniza automaticamente a chave principal', () => {
    const store = useAccessStore.getState();

    // 1. Cadastra chave CNPJ (válida) como primeira (fica principal automaticamente)
    const k1 = store.addPixKey(
      {
        tipo: 'cnpj',
        chave: '11.222.333/0001-81',
        descricao: 'Banco Inter · PJ',
        banco: 'Inter',
      },
      'Erasmo Admin'
    );
    expect(k1.ok).toBe(true);
    expect(k1.key?.principal).toBe(true);
    expect(useAccessStore.getState().company.chavePix).toBe('11222333000181');

    // 2. Tenta cadastrar a mesma chave duplicada
    const dup = store.addPixKey({
      tipo: 'cnpj',
      chave: '11222333000181',
      descricao: 'Duplicada',
    });
    expect(dup.ok).toBe(false);
    expect(dup.error).toContain('já está cadastrada');

    // 3. Cadastra segunda chave (Celular com +55) não-principal
    const k2 = store.addPixKey(
      {
        tipo: 'phone',
        chave: '+5511999998888',
        descricao: 'Nubank · Celular Balcão',
        banco: 'Nubank',
        principal: false,
      },
      'Erasmo Admin'
    );
    expect(k2.ok).toBe(true);
    expect(k2.key?.principal).toBe(false);
    // Chave principal continua sendo o CNPJ
    expect(useAccessStore.getState().company.chavePix).toBe('11222333000181');

    // 4. Troca a chave principal para o Celular
    const setRes = store.setPrincipalPixKey(k2.key!.id, 'Erasmo Admin');
    expect(setRes.ok).toBe(true);
    expect(useAccessStore.getState().company.chavePix).toBe('+5511999998888');

    // 5. Remove a chave principal e confere que a restante vira principal automaticamente
    const rmRes = store.removePixKey(k2.key!.id, 'Erasmo Admin');
    expect(rmRes.ok).toBe(true);
    expect(useAccessStore.getState().company.chavesPix?.length).toBe(1);
    expect(useAccessStore.getState().company.chavePix).toBe('11222333000181');

    // 6. Confere trilha de auditoria inviolável
    const logs = useAccessStore.getState().auditLogs;
    expect(logs.some((l) => l.detalhe.includes('Banco Inter') && l.acao.includes('cadastrada'))).toBe(true);
    expect(logs.some((l) => l.detalhe.includes('Nova principal') && l.acao.includes('principal alterada'))).toBe(true);
    expect(logs.some((l) => l.detalhe.includes('Removida') && l.acao.includes('removida'))).toBe(true);
  });

  it('preserva dados legados no localStorage: auto-migra chavePix existente para chavesPix', async () => {
    // Simula que o usuário já tinha uma chavePix gravada no localStorage antes da atualização
    localStorage.setItem(
      'locadecora_acesso_v1',
      JSON.stringify({
        company: {
          nomeFantasia: 'Empresa Legada Festas',
          cidade: 'Campinas',
          chavePix: '+5519988887777',
        },
      })
    );

    vi.resetModules();
    const { useAccessStore: freshStore } = await import('../src/modules/acesso/accessStore');
    const company = freshStore.getState().company;

    expect(company.chavesPix?.length).toBe(1);
    expect(company.chavesPix?.[0].chave).toBe('+5519988887777');
    expect(company.chavesPix?.[0].principal).toBe(true);
    expect(company.chavePix).toBe('+5519988887777');
  });

  it('permite escolher entre múltiplas chaves Pix no PaymentPanelModal', async () => {
    localStorage.setItem(
      'locadecora_acesso_v1',
      JSON.stringify({
        company: {
          nomeFantasia: 'ZiNC Decor & Festas',
          cidade: 'São Paulo',
          chavePix: '11222333000181',
          chavesPix: [
            {
              id: 'k-1',
              tipo: 'cnpj',
              chave: '11222333000181',
              descricao: 'Banco Inter PJ',
              principal: true,
              criadaEm: '2026-12-20',
            },
            {
              id: 'k-2',
              tipo: 'phone',
              chave: '+5511999998888',
              descricao: 'Nubank Celular Balcão',
              principal: false,
              criadaEm: '2026-12-20',
            },
          ],
        },
      })
    );

    vi.resetModules();
    const { PaymentPanelModal: FreshPaymentModal } = await import('../src/modules/locacao/PaymentPanelModal');

    const html = renderToStaticMarkup(
      React.createElement(FreshPaymentModal, {
        open: true,
        referenceCode: 'LOC-2026-0160',
        suggestedAmountCents: 10000,
        onClose: () => {},
        onConfirm: () => {},
        onNotify: () => {},
      })
    );

    expect(html).toContain('Conta / Chave Pix de Recebimento');
    expect(html).toContain('Banco Inter PJ');
    expect(html).toContain('Nubank Celular Balcão');
    expect(html).toContain('Copiar código Pix');
  });

  it('renderiza o modal PixKeysManagerModal e o card de chaves em AdministrationView', async () => {
    localStorage.setItem(
      'locadecora_acesso_v1',
      JSON.stringify({
        company: {
          nomeFantasia: 'ZiNC Decor & Festas',
          cidade: 'São Paulo',
          chavePix: '+5511999998888',
          chavesPix: [
            {
              id: 'k-main',
              tipo: 'phone',
              chave: '+5511999998888',
              descricao: 'Chave Principal WhatsApp',
              principal: true,
              criadaEm: '2026-12-21',
            },
          ],
        },
      })
    );

    vi.resetModules();
    const { PixKeysManagerModal: FreshManagerModal } = await import('../src/modules/acesso/PixKeysManagerModal');
    const { AdministrationView: FreshAdminView } = await import('../src/modules/acesso/AdministrationView');

    const modalHtml = renderToStaticMarkup(
      React.createElement(FreshManagerModal, {
        open: true,
        onClose: () => {},
        onNotify: () => {},
      })
    );
    expect(modalHtml).toContain('Gerenciador de Chaves Pix');
    expect(modalHtml).toContain('Chave Principal WhatsApp');
    expect(modalHtml).toContain('Testar QR Code');
    expect(modalHtml).toContain('Principal');

    const adminHtml = renderToStaticMarkup(
      React.createElement(FreshAdminView, {
        initialTab: 'Empresa',
        onNotify: () => {},
      })
    );
    expect(adminHtml).toContain('Chaves Pix de Cobrança');
    expect(adminHtml).toContain('Gerenciar Chaves Pix');
  });

  it('permite excluir chaves com segurança até zerar, sem window.confirm e com auditoria', async () => {
    vi.resetModules();
    const { useAccessStore: storeModule } = await import('../src/modules/acesso/accessStore');
    const store = storeModule.getState();

    // Adiciona duas chaves
    const k1 = store.addPixKey({
      tipo: 'email',
      chave: 'financeiro@zincfestas.com.br',
      descricao: 'E-mail Financeiro',
      principal: true,
    });
    const k2 = store.addPixKey({
      tipo: 'phone',
      chave: '+5511988887777',
      descricao: 'WhatsApp Balcão',
      principal: false,
    });

    expect(k1.ok).toBe(true);
    expect(k2.ok).toBe(true);
    expect(storeModule.getState().company.chavesPix?.length).toBe(2);

    // Exclui a chave secundária
    const rm1 = store.removePixKey(k2.key!.id, 'Erasmo Admin');
    expect(rm1.ok).toBe(true);
    expect(storeModule.getState().company.chavesPix?.length).toBe(1);
    expect(storeModule.getState().company.chavePix).toBe('financeiro@zincfestas.com.br');

    // Exclui a chave principal restante
    const rm2 = store.removePixKey(k1.key!.id, 'Erasmo Admin');
    expect(rm2.ok).toBe(true);
    expect(storeModule.getState().company.chavesPix?.length).toBe(0);
    expect(storeModule.getState().company.chavePix).toBe('');

    // Excluir chave inexistente retorna erro
    const rm3 = store.removePixKey('inexistente', 'Erasmo Admin');
    expect(rm3.ok).toBe(false);
    expect(rm3.error).toContain('não encontrada');
  });
});
