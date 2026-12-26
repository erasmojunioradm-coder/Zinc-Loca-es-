import { describe, it, expect, beforeEach } from 'vitest';
import {
  parseLocalDateToUtcMs,
  normalizeToLocalDate,
  isValidLocalDate,
} from '../src/shared/utils/dates';
import {
  multiplyCents,
  percentageOfCents,
  splitInstallmentsCents,
  formatBRL,
  parseBRLToCents,
} from '../src/shared/utils/money';
import { computeEan13CheckDigit } from '../src/shared/utils/codes';
import { buildCsvContent, sanitizeSpreadsheetCell } from '../src/modules/relatorios/exportHelpers';
import { hasDemoData, purgeAllDemoData } from '../src/modules/acesso/demoCleanup';
import { useCustomersStore } from '../src/modules/clientes/customersStore';
import { useCatalogStore } from '../src/modules/catalogo/catalogStore';
import { useRentalsStore } from '../src/modules/locacao/rentalsStore';
import { useAccessStore, ACCESS_STORAGE_KEY } from '../src/modules/acesso/accessStore';
import { decodeAndVerifyBackupEnvelope } from '../src/modules/backup/backupCryptoAndZip';
import { useContractsStore } from '../src/modules/contratos/contractsStore';

describe('Auditoria de Segurança, Resiliência e Limpeza de Produção (Prompt 23)', () => {
  beforeEach(() => {
    // Reset para estado padrão
    useCustomersStore.getState().resetDemoCustomers();
    useCatalogStore.getState().resetDemoCatalog();
    useRentalsStore.getState().resetDemoRentals();
  });

  describe('1. Resiliência de Datas e Prevenção de Falhas de Renderização (ERR-2026-0001)', () => {
    it('normaliza datas no formato brasileiro DD/MM/AAAA para AAAA-MM-DD sem quebrar', () => {
      expect(normalizeToLocalDate('20/12/2026')).toBe('2026-12-20');
      expect(normalizeToLocalDate('01/01/2027')).toBe('2027-01-01');
      expect(normalizeToLocalDate('2026-12-20T15:30:00Z')).toBe('2026-12-20');
    });

    it('parseLocalDateToUtcMs converte com segurança e nunca lança exceção em entradas inválidas', () => {
      expect(() => parseLocalDateToUtcMs('20/12/2026')).not.toThrow();
      expect(() => parseLocalDateToUtcMs('data_invalida')).not.toThrow();
      expect(() => parseLocalDateToUtcMs(null as unknown as string)).not.toThrow();
      expect(() => parseLocalDateToUtcMs(undefined as unknown as string)).not.toThrow();

      const ms = parseLocalDateToUtcMs('2026-12-20', '10:00');
      expect(ms).toBeGreaterThan(0);
    });

    it('isValidLocalDate valida rigorosamente o formato canônico AAAA-MM-DD', () => {
      expect(isValidLocalDate('2026-12-20')).toBe(true);
      expect(isValidLocalDate('2026-02-29')).toBe(false); // 2026 não é bissexto
      expect(isValidLocalDate('20/12/2026')).toBe(false); // formato BR deve passar por normalizeToLocalDate
      expect(isValidLocalDate('')).toBe(false);
    });
  });

  describe('2. Integridade Matemática e Imunidade a NaN em Centavos (money.ts)', () => {
    it('operações financeiras retornam zero ou valores válidos mesmo com NaN ou infinito', () => {
      expect(multiplyCents(NaN, 5)).toBe(0);
      expect(multiplyCents(1000, NaN)).toBe(0);
      expect(percentageOfCents(NaN, 10)).toBe(0);
      expect(percentageOfCents(1000, NaN)).toBe(0);
      expect(formatBRL(NaN)).toBe('R$ 0,00');
      expect(formatBRL(null as unknown as number)).toBe('R$ 0,00');
    });

    it('splitInstallmentsCents não quebra com parcelas inválidas ou totais anômalos', () => {
      const parts = splitInstallmentsCents(10000, 3);
      expect(parts).toEqual([3334, 3333, 3333]);
      expect(parts.reduce((a, b) => a + b, 0)).toBe(10000);

      expect(splitInstallmentsCents(10000, 0)).toEqual([10000]);
      expect(splitInstallmentsCents(NaN, 2)).toEqual([0, 0]);
    });

    it('parseBRLToCents converte com precisão e rejeita entradas maliciosas', () => {
      expect(parseBRLToCents('R$ 1.250,50')).toBe(125050);
      expect(parseBRLToCents('100')).toBe(10000);
      expect(parseBRLToCents('-50,25')).toBe(-5025);
      expect(parseBRLToCents('texto_invalido')).toBeNull();
    });
  });

  describe('3. Proteção contra Injeção de Fórmulas em Planilhas e CSV (OWASP CSV Injection)', () => {
    it('escapa caracteres perigosos de fórmulas (=, +, -, @, TAB, CR) com apóstrofo', () => {
      expect(sanitizeSpreadsheetCell('=SUM(A1:A10)')).toBe("'=SUM(A1:A10)");
      expect(sanitizeSpreadsheetCell('+cmd|calc')).toBe("'+cmd|calc");
      expect(sanitizeSpreadsheetCell('-10%')).toBe("'-10%");
      expect(sanitizeSpreadsheetCell('@malicious')).toBe("'@malicious");
      expect(sanitizeSpreadsheetCell('Normal text')).toBe('Normal text');
    });

    it('buildCsvContent gera CSV seguro contra formula injection', () => {
      const headers = ['Nome', 'Valor'];
      const rows = [
        ['=cmd|calc', '100'],
        ['Maria Silva', '+5511999998888'],
      ];
      const csv = buildCsvContent(headers, rows);
      expect(csv).toContain("'=cmd|calc;100");
      expect(csv).toContain("'+5511999998888");
    });
  });

  describe('4. Robustez de Códigos e Dígitos Verificadores EAN-13 (codes.ts)', () => {
    it('computeEan13CheckDigit aceita qualquer tamanho de string sem lançar erro', () => {
      expect(() => computeEan13CheckDigit('')).not.toThrow();
      expect(() => computeEan13CheckDigit('123')).not.toThrow();
      expect(() => computeEan13CheckDigit('789123456789')).not.toThrow();
      expect(computeEan13CheckDigit('789123456789')).toBe('5');
    });
  });

  describe('5. Limpeza de Dados de Demonstração (Começar do Zero)', () => {
    it('detecta dados de demonstração no sistema', () => {
      expect(hasDemoData()).toBe(true);
    });

    it('remove dados fictícios mantendo cadastros reais e usuário administrador', async () => {
      if (useAccessStore.getState().users.length === 0) {
        useAccessStore.getState().setupFirstAdmin({
          nome: 'Admin Real Teste',
          email: 'admin.real@teste.com.br',
          password: 'SenhaForte@99',
          pinPdv: '7777',
        });
      }
      // Cadastra 1 cliente e 1 produto real
      useCustomersStore.getState().saveCustomer({
        tipo: 'PF',
        nome: 'Cliente Real Produção',
        documento: '12345678909',
        rg: '',
        dataNascimento: null,
        telefone: '11999990000',
        email: 'real@cliente.com',
        instagram: '',
        origem: 'WhatsApp',
        observacoes: 'Cliente real',
        etiquetas: [],
        enderecos: [],
        documentos: [],
        autorizados: [],
        locaisFrequentes: [],
        preferenciasEstilo: '',
        preferenciasCores: '',
        restricoes: '',
        clienteDeRisco: false,
        riscoMotivo: '',
        limiteCreditoCents: 0,
        pendenciasAbertasCents: 0,
        totalGastoCents: 0,
        locacoesCount: 0,
        ultimaLocacaoData: null,
        historico: [],
        lgpdConsentimento: true,
        lgpdDataConsentimento: '2026-12-20',
        anonimizado: false,
      });

      useCatalogStore.getState().saveItem({
        nome: 'Item Real Produção',
        codigo: '',
        categoriaId: 'cat-geral',
        subcategoriaId: null,
        descricao: 'Item real da empresa',
        tipo: 'locacao',
        unidade: 'UN',
        status: 'ativo',
        temas: [],
        cores: [],
        medidas: '',
        pesoKg: null,
        tags: [],
        fotos: [],
        valorLocacaoCents: 15000,
        precoVendaCents: 0,
        valorReposicaoCents: 50000,
        custoCompraCents: 0,
        dataCompra: null,
        descontosPorQtd: [],
        sobConsulta: false,
        estoqueTotal: 5,
        estoqueMinimo: 1,
        localDeposito: 'Geral',
        folgaHigienizacaoHoras: 0,
        naturezaItem: 'duravel',
        toleranciaQuebraPercent: 0,
        variacoes: [],
        controlePorPeca: false,
        unidades: [],
        modoCobrancaServico: 'fixo',
        duracaoHorasPadrao: null,
        valorPorKmCents: 0,
        similaresIds: [],
        movimentacoes: [],
        demonstracao: false,
      });

      const res = await purgeAllDemoData();

      expect(res.clientesRemovidos).toBeGreaterThan(0);
      expect(res.produtosRemovidos).toBeGreaterThan(0);

      // Clientes reais são preservados
      const remainingCustomers = useCustomersStore.getState().customers;
      expect(remainingCustomers.length).toBe(1);
      expect(remainingCustomers[0].nome).toBe('Cliente Real Produção');
      expect(remainingCustomers[0].demonstracao).toBe(false);

      // Produtos reais são preservados
      const remainingItems = useCatalogStore.getState().items;
      expect(remainingItems.length).toBe(1);
      expect(remainingItems[0].nome).toBe('Item Real Produção');
      expect(remainingItems[0].demonstracao).toBe(false);

      // Locações fictícias foram zeradas
      expect(useRentalsStore.getState().rentals.length).toBe(0);

      // Administrador é mantido e não é mais demo
      const users = useAccessStore.getState().users;
      expect(users.length).toBeGreaterThanOrEqual(1);
      expect(users[0].demonstracao).toBe(false);

      // Agora o sistema não possui mais dados demo
      expect(hasDemoData()).toBe(false);
    });

    it('persiste limpeza nas chaves oficiais preservando templates de contrato e acesso', async () => {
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
        const templatesCountBefore = useContractsStore.getState().templates.length;
        await purgeAllDemoData();

        const catalogoRaw = JSON.parse(storeMap.get('locadecora_catalogo_v1') || '{}');
        expect(Array.isArray(catalogoRaw.categories)).toBe(true);
        expect(Array.isArray(catalogoRaw.items)).toBe(true);

        const contratosRaw = JSON.parse(storeMap.get('locadecora_contratos_v1') || '{}');
        expect(Array.isArray(contratosRaw.templates)).toBe(true);
        expect(contratosRaw.templates.length).toBe(templatesCountBefore);
        expect(Array.isArray(contratosRaw.contracts)).toBe(true);

        const acessoRaw = JSON.parse(storeMap.get(ACCESS_STORAGE_KEY) || '{}');
        expect(Array.isArray(acessoRaw.users)).toBe(true);
        expect(acessoRaw.users.length).toBeGreaterThanOrEqual(1);
        expect(acessoRaw.company).toBeTruthy();

        useAccessStore.getState().setCompany({ nomeFantasia: 'ZiNC Teste Persist' });
        const acessoUpdated = JSON.parse(storeMap.get(ACCESS_STORAGE_KEY) || '{}');
        expect(acessoUpdated.company.nomeFantasia).toBe('ZiNC Teste Persist');
      } finally {
        Object.defineProperty(globalThis, 'localStorage', {
          configurable: true,
          value: prevStorage,
        });
      }
    });
  });

  describe('6. Segurança de Envelope de Backup', () => {
    it('rejeita plainData em formato de array em vez de objeto de módulos', async () => {
      const badEnvelope = JSON.stringify({
        format: 'locadecora-backup-v1',
        appVersion: '1.21.0',
        schemaVersion: 1,
        createdAtIso: '2026-12-20T00:00:00Z',
        encrypted: false,
        checksum: 'invalid',
        plainData: ['nao-e-objeto'],
      });
      const res = await decodeAndVerifyBackupEnvelope({
        envelopeJson: badEnvelope,
        currentSchemaVersion: 1,
      });
      expect(res.ok).toBe(false);
    });
  });
});
