import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  BRAND_CONFIG,
  getProductCopyright,
  resolveCompanyDisplayName,
} from '../src/config/brand.config';
import { BrandLogo } from '../src/components/brand/BrandLogo';
import { DEFAULT_COMPANY_INFO, DEFAULT_RENTAL_RULES } from '../src/modules/acesso/defaults';
import { LoginOverlay } from '../src/modules/acesso/LoginOverlay';
import { buildClientEventPortalHtml } from '../src/modules/checklists/checklistEngine';
import { buildTemplateVars } from '../src/modules/contratos/contractGenerator';
import {
  buildAccountantPackageData,
  buildAccountantSummaryHtml,
  buildAccountantZipFiles,
} from '../src/modules/financeiro/accountantPackageEngine';
import { DEFAULT_CHART_OF_ACCOUNTS } from '../src/modules/financeiro/accountantStore';
import { DEFAULT_RENTALS } from '../src/modules/locacao/defaults';
import { buildWaitlistWhatsAppMessage } from '../src/modules/locacao/advanced/advancedCalculations';
import { DEFAULT_DAILY_STEPS } from '../src/modules/operacao/defaults';
import { buildEndOfDaySummaryText } from '../src/modules/operacao/operationHelpers';
import {
  DEFAULT_CALC_RATIOS,
  buildCalculatorWhatsAppText,
  resolveEventCalculation,
} from '../src/modules/calculadora/calculatorEngine';
import { DEFAULT_CATALOG_ITEMS, DEFAULT_CATEGORIES } from '../src/modules/catalogo/defaults';
import { DEFAULT_CUSTOMERS } from '../src/modules/clientes/defaults';
import { buildPurchaseOrderHtml, buildSupplierWhatsAppMessage } from '../src/modules/compras/purchaseEngine';
import {
  buildLoyaltyReportHtml,
  buildNpsWhatsAppMessage,
  buildReactivationWhatsAppMessage,
} from '../src/modules/fidelizacao/loyaltyEngine';
import {
  buildAgingReport,
  buildCollectionWhatsAppMessage,
  buildExecutiveFinanceHtml,
  computeMonthlyGoalProgress,
} from '../src/modules/financeiro/financeAdvancedEngine';
import { buildDriverWhatsAppMessage } from '../src/modules/logistica/logisticsEngine';
import {
  buildVitrineSnapshot,
  generateStaticVitrineFiles,
} from '../src/modules/vitrine/vitrineEngine';
import {
  DEFAULT_VITRINE_CONFIG,
  resolveVitrineConfigWithCompany,
} from '../src/modules/vitrine/vitrineStore';

describe('Central de marca (src/config/brand.config.ts)', () => {
  it('define todos os campos obrigatórios e é TypeScript puro sem importar React, CSS, imagens ou hooks', () => {
    expect(BRAND_CONFIG.productName).toBe('LocaDecora Er. Jr');
    expect(BRAND_CONFIG.shortName).toBe('LocaDecora');
    expect(BRAND_CONFIG.tagline).toBe('Gestão completa para locação de decoração e festas');
    expect(BRAND_CONFIG.copyright).toBe(`© ${new Date().getFullYear()} LocaDecora Er. Jr`);
    expect(getProductCopyright(2028)).toBe('© 2028 LocaDecora Er. Jr');
    expect(BRAND_CONFIG.documentFooter).toBe('Gerado pelo LocaDecora Er. Jr');
    expect(typeof BRAND_CONFIG.supportContact).toBe('string');
    expect(typeof BRAND_CONFIG.projectUrl).toBe('string');

    const src = fs.readFileSync(
      path.resolve(process.cwd(), 'src/config/brand.config.ts'),
      'utf8'
    );
    expect(src).not.toMatch(/from\s+['"]react['"]/i);
    expect(src).not.toMatch(/\.css['"]/i);
    expect(src).not.toMatch(/\.(png|jpg|jpeg|svg|webp)['"]/i);
    expect(src).not.toMatch(/\buse(State|Effect|Memo|Callback|Ref)\b/);
  });

  it('exibe LocaDecora Er. Jr e a tagline na tela de login usando brand.config.ts', () => {
    const html = renderToStaticMarkup(
      React.createElement(LoginOverlay, {
        onNotify: () => {},
      })
    );
    expect(html).toContain('LocaDecora Er. Jr');
    expect(html).toContain('Gestão completa para locação de decoração e festas');
    expect(html).toContain('LD');
  });

  it('renderiza a logo provisória LD nos temas claro e escuro e aceita customImageUrl', () => {
    const lightHtml = renderToStaticMarkup(React.createElement(BrandLogo, { theme: 'light' }));
    const darkHtml = renderToStaticMarkup(React.createElement(BrandLogo, { theme: 'dark', compact: true }));
    const customHtml = renderToStaticMarkup(
      React.createElement(BrandLogo, {
        theme: 'light',
        customImageUrl: 'data:image/png;base64,iVBORw0KGgo=',
      })
    );

    expect(lightHtml).toContain('LD');
    expect(lightHtml).toContain('LocaDecora');
    expect(darkHtml).toContain('LD');
    expect(darkHtml).toContain('LocaDecora');
    expect(customHtml).toContain('data:image/png;base64,iVBORw0KGgo=');
  });

  it('configura o título da janela do Electron a partir de BRAND_CONFIG.productName', () => {
    const mainSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'electron/main.ts'),
      'utf8'
    );
    expect(mainSrc).toContain("from '../src/config/brand.config'");
    expect(mainSrc).toContain('${BRAND_CONFIG.productName}');
    expect(mainSrc).not.toContain('title: `ZiNC Decor e Festas');
  });

  it('usa o nome cadastrado da empresa ou fallback "Sua empresa" nos materiais voltados ao cliente', () => {
    expect(resolveCompanyDisplayName('  Festa Bela  ')).toBe('Festa Bela');
    expect(resolveCompanyDisplayName('   ')).toBe('Sua empresa');
    expect(resolveCompanyDisplayName(undefined)).toBe('Sua empresa');

    expect(buildEndOfDaySummaryText(DEFAULT_DAILY_STEPS, '18:00', '19/12/2026', '')).toContain(
      'Sua empresa — Resumo do Dia'
    );
    expect(buildEndOfDaySummaryText(DEFAULT_DAILY_STEPS, '18:00', '19/12/2026', 'Festa Bela')).toContain(
      'Festa Bela — Resumo do Dia'
    );

    expect(buildWaitlistWhatsAppMessage('Marina', 'Mesa', 2, '2026-12-20', '')).toContain(
      'na Sua empresa!'
    );
    expect(buildWaitlistWhatsAppMessage('Marina', 'Mesa', 2, '2026-12-20', 'Festa Bela')).toContain(
      'na Festa Bela!'
    );

    const varsEmpty = buildTemplateVars(
      DEFAULT_RENTALS[0],
      { ...DEFAULT_COMPANY_INFO, nomeFantasia: '' },
      undefined,
      DEFAULT_RENTAL_RULES
    );
    expect(varsEmpty['empresa.nome']).toBe('Sua empresa');

    const portalHtmlEmpty = buildClientEventPortalHtml({
      rental: DEFAULT_RENTALS[0],
      company: { ...DEFAULT_COMPANY_INFO, nomeFantasia: '' },
      rules: DEFAULT_RENTAL_RULES,
      clientItems: [],
      options: {
        incluirValores: true,
        incluirReposicao: false,
        incluirPix: false,
        incluirRegras: false,
        incluirChecklistCliente: false,
      },
    });
    expect(portalHtmlEmpty).toContain('Sua empresa');
    expect(portalHtmlEmpty).not.toContain('LocaDecora');

    const pkg = buildAccountantPackageData({
      monthPrefix: '2026-12',
      receivables: [],
      payables: [],
      deposits: [],
      customers: [],
      chartOfAccounts: DEFAULT_CHART_OF_ACCOUNTS,
      commissionsCents: 0,
    });
    expect(buildAccountantSummaryHtml(pkg, '')).toContain('Pacote do Contador — Sua empresa');
    expect(buildAccountantSummaryHtml(pkg, 'Festa Bela')).toContain('Pacote do Contador — Festa Bela');
    const zipFiles = buildAccountantZipFiles(pkg, 'Festa Bela');
    const expensesCsv = zipFiles.find((f) => f.name.includes('03-despesas'))?.content as string;
    expect(expensesCsv).toContain('Categoria');
    expect(expensesCsv).not.toContain('Categoria ZiNC');

    const vitrineRegistered = resolveVitrineConfigWithCompany(DEFAULT_VITRINE_CONFIG, {
      ...DEFAULT_COMPANY_INFO,
      nomeFantasia: 'Festa Bela',
    });
    expect(vitrineRegistered.siteTitle).toBe('Festa Bela');
    expect(vitrineRegistered.logoText).toBe('Festa Bela');

    const vitrineEmpty = resolveVitrineConfigWithCompany(DEFAULT_VITRINE_CONFIG, {
      ...DEFAULT_COMPANY_INFO,
      nomeFantasia: '',
    });
    expect(vitrineEmpty.siteTitle).toBe('Sua empresa');

    const vitrineCustom = resolveVitrineConfigWithCompany(
      { ...DEFAULT_VITRINE_CONFIG, siteTitle: 'Minha Vitrine', logoText: 'MV' },
      { ...DEFAULT_COMPANY_INFO, nomeFantasia: 'Festa Bela' }
    );
    expect(vitrineCustom.siteTitle).toBe('Minha Vitrine');
    expect(vitrineCustom.logoText).toBe('MV');

    for (const rel of [
      'src/modules/catalogo/imageUtils.ts',
      'src/modules/orcamentos/QuotePdfPreviewModal.tsx',
      'src/modules/contratos/ContractPrintPreviewModal.tsx',
      'src/modules/financeiro/FinanceReceivablesPayablesTabs.tsx',
      'src/modules/checklists/ChecklistsView.tsx',
      'src/modules/logistica/LogisticsView.tsx',
    ]) {
      const content = fs.readFileSync(path.resolve(process.cwd(), rel), 'utf8');
      expect(content).not.toContain('ZiNC Decor');
      expect(content).not.toContain('Portal_do_Cliente_ZiNC');
      expect(content).not.toContain('Romaneio_de_Carga_ZiNC');
    }
  });

  it('aplica fallback "Sua empresa" em fidelização, cobrança, logística, compras, calculadora e gera favicon dinâmico na vitrine', () => {
    const emptyCompany = { ...DEFAULT_COMPANY_INFO, nomeFantasia: '   ' };
    const customCompany = { ...DEFAULT_COMPANY_INFO, nomeFantasia: 'Festa Bela' };

    // Fidelização / NPS
    expect(buildNpsWhatsAppMessage({ rental: DEFAULT_RENTALS[0], company: emptyCompany })).toContain(
      'com a Sua empresa!'
    );
    expect(buildNpsWhatsAppMessage({ rental: DEFAULT_RENTALS[0], company: customCompany })).toContain(
      'com a Festa Bela!'
    );
    expect(
      buildReactivationWhatsAppMessage({
        customer: DEFAULT_CUSTOMERS[0],
        balanceCents: 0,
        company: emptyCompany,
      })
    ).toContain('na Sua empresa.');
    expect(
      buildLoyaltyReportHtml({
        company: emptyCompany,
        nps: {
          totalSent: 0,
          totalAnswered: 0,
          promoters: 0,
          passives: 0,
          detractors: 0,
          npsScore: 0,
          averageRating: 0,
        },
        balances: [],
        todayIso: '2026-12-20',
      })
    ).toContain('Sua empresa · Pós-Evento');

    // Financeiro avançado (cobrança e relatório executivo)
    const sampleRec = {
      id: 'r1',
      codigo: 'LOC-01',
      origem: 'locacao_saldo' as const,
      clienteNome: 'Marina',
      clienteTelefone: '(11) 99999-0000',
      descricao: 'Saldo',
      parcelaAtual: 1,
      totalParcelas: 1,
      vencimento: '2026-12-20',
      valorOriginalCents: 50000,
      valorPagoCents: 0,
      jurosPercentMes: 2,
      multaPercent: 2,
      manual: false,
      diasAtraso: 0,
      jurosCents: 0,
      multaCents: 0,
      saldoAbertoCents: 50000,
      valorAtualizadoCents: 50000,
      status: 'vence_hoje' as const,
      contaId: 'acc-1',
    };
    expect(
      buildCollectionWhatsAppMessage({ receivable: sampleRec, company: emptyCompany })
    ).toContain('— Sua empresa');
    expect(
      buildCollectionWhatsAppMessage({
        receivable: { ...sampleRec, diasAtraso: 10, status: 'atrasado' },
        company: emptyCompany,
      })
    ).toContain('em aberto em Sua empresa o título');
    const goal = computeMonthlyGoalProgress({
      monthPrefix: '2026-12',
      metaCents: 100000,
      receivables: [sampleRec],
      todayIso: '2026-12-20',
    });
    expect(
      buildExecutiveFinanceHtml({
        company: emptyCompany,
        monthPrefix: '2026-12',
        goal,
        aging: buildAgingReport([sampleRec]),
        horizons: [],
      })
    ).toContain('Sua empresa · Relatório Financeiro Avançado');

    // Logística (roteiro motorista)
    expect(
      buildDriverWhatsAppMessage({
        company: emptyCompany,
        date: '2026-12-20',
        motorista: 'Marcos',
        stops: [],
        observacoes: '',
      })
    ).toContain('Roteiro de Entregas e Coletas — Sua empresa');

    // Compras
    const order = {
      id: 'po-1',
      numero: 'CMP-2026-0001',
      supplierId: 's1',
      supplierNome: 'Fornecedor Alpha',
      supplierTelefone: '',
      dataEmissao: '2026-12-20',
      previsaoEntrega: '2026-12-24',
      status: 'rascunho' as const,
      freteCents: 0,
      descontoCents: 0,
      totalCents: 10000,
      observacoes: '',
      itens: [],
    };
    expect(buildSupplierWhatsAppMessage({ order, company: emptyCompany })).toContain(
      'Pedido de Compra CMP-2026-0001 — Sua empresa'
    );
    expect(buildPurchaseOrderHtml({ order, company: emptyCompany })).toContain(
      'Sua empresa · Ordem de Compra'
    );

    // Calculadora
    const calcResult = resolveEventCalculation({
      input: {
        eventoTipo: 'casamento',
        formatoMesas: 'banquete_redondo',
        lugaresPorMesa: 8,
        convidados: 50,
        criancas: 0,
        incluirTextil: false,
        incluirLoucas: true,
        incluirBuffet: false,
        incluirBar: false,
        incluirDecoracao: false,
        margemSegurancaPercent: 0,
        dataRetirada: '2026-12-19',
        dataEvento: '2026-12-20',
        dataDevolucao: '2026-12-21',
        incluirFrete: false,
        freteCents: 0,
        descontoPercent: 0,
      },
      ratios: DEFAULT_CALC_RATIOS,
      catalog: DEFAULT_CATALOG_ITEMS,
      kits: [],
      optionHolds: [],
      rentals: [],
      maintenanceOrders: [],
      thirdPartyItems: [],
      todayIso: '2026-12-20',
    });
    expect(buildCalculatorWhatsAppText(calcResult, '')).toContain('Estimativa de Evento — Sua empresa');
    expect(buildCalculatorWhatsAppText(calcResult, 'Festa Bela')).toContain(
      'Estimativa de Evento — Festa Bela'
    );

    // Vitrine: favicon.svg usa inicial da empresa e nunca 'Z' fixo
    const emptySnapshot = buildVitrineSnapshot({
      config: resolveVitrineConfigWithCompany(DEFAULT_VITRINE_CONFIG, emptyCompany),
      categories: DEFAULT_CATEGORIES,
      products: DEFAULT_CATALOG_ITEMS.slice(0, 1),
      kits: [],
      albums: [],
      photos: [],
      rentals: [],
      maintenanceOrders: [],
      thirdPartyItems: [],
      rentalRules: DEFAULT_RENTAL_RULES,
      productOverrides: {},
      kitOverrides: {},
      hiddenCategoryIds: [],
      todayIso: '2026-12-20',
      nowTimeLabel: '12:00',
    });
    const emptyFavicon = generateStaticVitrineFiles(emptySnapshot).find((f) => f.path === 'favicon.svg');
    expect(emptyFavicon?.content).toContain('>S</text>');

    const customSnapshot = buildVitrineSnapshot({
      config: resolveVitrineConfigWithCompany(DEFAULT_VITRINE_CONFIG, customCompany),
      categories: DEFAULT_CATEGORIES,
      products: DEFAULT_CATALOG_ITEMS.slice(0, 1),
      kits: [],
      albums: [],
      photos: [],
      rentals: [],
      maintenanceOrders: [],
      thirdPartyItems: [],
      rentalRules: DEFAULT_RENTAL_RULES,
      productOverrides: {},
      kitOverrides: {},
      hiddenCategoryIds: [],
      todayIso: '2026-12-20',
      nowTimeLabel: '12:00',
    });
    const customFavicon = generateStaticVitrineFiles(customSnapshot).find(
      (f) => f.path === 'favicon.svg'
    );
    expect(customFavicon?.content).toContain('>F</text>');
  });
});
