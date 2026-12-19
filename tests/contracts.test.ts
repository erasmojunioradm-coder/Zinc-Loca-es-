import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_COMPANY_INFO, DEFAULT_RENTAL_RULES } from '../src/modules/acesso/defaults';
import { contractMatchesRentalValues } from '../src/modules/contratos/contractGenerator';
import { sha256HexSync } from '../src/modules/contratos/contractHash';
import { isContractLocked, useContractsStore } from '../src/modules/contratos/contractsStore';
import { useCustomersStore } from '../src/modules/clientes/customersStore';
import { useRentalsStore } from '../src/modules/locacao/rentalsStore';

describe('Contrato completo e assinatura (Prompt 10)', () => {
  beforeEach(() => {
    useRentalsStore.getState().resetDemoRentals();
    useContractsStore.getState().resetDemoContracts();
  });

  it('gera SHA-256 real de 64 caracteres hexadecimais (vetor padrão FIPS)', () => {
    // SHA-256("") conhecido internacionalmente
    expect(sha256HexSync('')).toBe(
      'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855'
    );
  });

  it('gera contrato completo com 16 cláusulas, 4 anexos e valores idênticos aos da locação', () => {
    const rental = useRentalsStore.getState().rentals.find((r) => r.id === 'loc-148')!;
    const customer = useCustomersStore.getState().customers.find((c) => c.id === rental.clienteId);

    const doc = useContractsStore
      .getState()
      .generateFromRental(
        rental,
        'entrega_montagem',
        DEFAULT_COMPANY_INFO,
        customer,
        DEFAULT_RENTAL_RULES,
        'Erasmo'
      );

    expect(doc.numero).toMatch(/^CTR-2026-\d{4}$/);
    expect(doc.clausulas).toHaveLength(16);
    expect(doc.anexos).toHaveLength(4);
    expect(contractMatchesRentalValues(doc, rental)).toBe(true);
    expect(doc.clausulas[2].texto).toContain('NÃO é cobrança por diária');
  });

  it('assina na tela, trava edição direta após assinatura e sincroniza a locação', () => {
    const rental = useRentalsStore.getState().rentals.find((r) => r.id === 'loc-148')!;
    const store = useContractsStore.getState();

    const doc = store.generateFromRental(
      rental,
      'kit_tema',
      DEFAULT_COMPANY_INFO,
      undefined,
      DEFAULT_RENTAL_RULES,
      'Erasmo'
    );

    // Antes de assinar, edição direta no rascunho é permitida
    expect(store.updateContractDirect(doc.id, { totalCents: doc.totalCents }, 'Erasmo').ok).toBe(true);

    const signed = store.signOnScreen(
      doc.id,
      {
        clienteNome: rental.clienteNome,
        clienteDataUrl: 'data:image/png;base64,CLIENT',
        empresaNome: 'ZiNC Decor & Festas',
        empresaDataUrl: 'data:image/png;base64,ZINC',
        testemunha1: 'Maria Silva',
      },
      'Erasmo'
    );

    expect(signed.ok).toBe(true);
    expect(signed.hashSha256).toHaveLength(64);
    expect(signed.codigoVerificacao).toMatch(/^ZNC-[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{4}$/);

    const updatedDoc = useContractsStore.getState().contracts.find((c) => c.id === doc.id)!;
    expect(isContractLocked(updatedDoc)).toBe(true);

    // Tentativa de alterar valor diretamente após assinatura DEVE bloquear
    const blocked = useContractsStore
      .getState()
      .updateContractDirect(doc.id, { totalCents: 100 }, 'Erasmo');
    expect(blocked.ok).toBe(false);
    expect(blocked.error).toContain('Aditivo');

    // Locação vinculada passa a constar como assinada
    const syncedRental = useRentalsStore.getState().rentals.find((r) => r.id === 'loc-148')!;
    expect(syncedRental.contratoAssinado).toBe(true);
  });

  it('detecta adulteração externa do PDF/snapshot pelo hash SHA-256', () => {
    const rental = useRentalsStore.getState().rentals.find((r) => r.id === 'loc-142')!;
    const store = useContractsStore.getState();

    const doc = store.generateFromRental(
      rental,
      'retirada_cliente',
      DEFAULT_COMPANY_INFO,
      undefined,
      DEFAULT_RENTAL_RULES,
      'Erasmo'
    );
    store.attachSignedExternalFile(doc.id, 'externa_govbr', 'contrato-assinado.pdf', 245760, 'Erasmo');

    expect(useContractsStore.getState().checkIntegrity(doc.id).valid).toBe(true);

    // Simula alteração fora do sistema
    useContractsStore.getState().simulateExternalTamper(doc.id);
    const afterTamper = useContractsStore.getState().checkIntegrity(doc.id);
    expect(afterTamper.valid).toBe(false);
    expect(afterTamper.currentHash).not.toBe(afterTamper.expectedHash);

    // Ao restaurar o selo original, volta a ficar válido
    useContractsStore.getState().restoreOriginalSeal(doc.id);
    expect(useContractsStore.getState().checkIntegrity(doc.id).valid).toBe(true);
  });

  it('edita os 4 modelos de contrato, desativa cláusula opcional e incrementa a versão', () => {
    const store = useContractsStore.getState();
    expect(store.templates).toHaveLength(4);

    const tpl = store.templates[0];
    // Cláusula 9 (Higienização) é opcional; cláusula 1 é obrigatória
    store.updateTemplateClause(tpl.id, 'cl-9', { ativa: false });
    store.updateTemplateClause(tpl.id, 'cl-1', { ativa: false });

    const nextVer = store.saveTemplateVersion(tpl.id);
    expect(nextVer).toBe('v1.1');

    const updatedTpl = useContractsStore.getState().templates.find((t) => t.id === tpl.id)!;
    expect(updatedTpl.clausulas.find((c) => c.id === 'cl-9')?.ativa).toBe(false);
    expect(updatedTpl.clausulas.find((c) => c.id === 'cl-1')?.ativa).toBe(true);
    expect(updatedTpl.versao).toBe('v1.1');
  });
});
