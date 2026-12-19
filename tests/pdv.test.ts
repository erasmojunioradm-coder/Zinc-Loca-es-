import { beforeEach, describe, expect, it } from 'vitest';
import { useCatalogStore } from '../src/modules/catalogo/catalogStore';
import { useRentalsStore } from '../src/modules/locacao/rentalsStore';
import { buildPixBrCodeWithCrc, usePdvStore } from '../src/modules/pdv/pdvStore';

describe('PDV · Vendas (Prompt 13)', () => {
  beforeEach(() => {
    useCatalogStore.getState().resetDemoCatalog();
    useRentalsStore.getState().resetDemoRentals();
    usePdvStore.getState().resetDemoPdv();
  });

  it('bloqueia venda com caixa fechado, gera Pix BR Code com CRC, vende dividido, estorna e fecha caixa', () => {
    const store = usePdvStore.getState();

    // Venda sem abrir caixa DEVE bloquear
    const blocked = store.completeSale({
      operador: 'Erasmo',
      vendedor: 'Erasmo',
      clienteNome: 'Balcão',
      itens: [{ productId: 'prd-cad-001', codigo: 'CAD-001', nome: 'Cadeira', quantidade: 1, valorUnitarioCents: 1400, descontoCents: 0 }],
      descontoGeralCents: 0,
      pagamentos: [{ metodo: 'dinheiro', valorCents: 1400 }],
    });
    expect(blocked.ok).toBe(false);

    // Gera BR Code Pix com CRC-16 de 4 chars hex
    const brCode = buildPixBrCodeWithCrc('zinc@decor.com', 5000, 'PDV1');
    expect(brCode).toContain('6304');
    expect(brCode).toMatch(/[0-9A-F]{4}$/);

    // Abre caixa com R$ 200,00
    store.openRegister(20000, 'Erasmo');
    const beforeStock = useCatalogStore.getState().items.find((p) => p.id === 'prd-cad-001')!.estoqueTotal;

    // Venda dividida: R$ 20 dinheiro + R$ 22 crédito = R$ 42
    const sold = store.completeSale({
      operador: 'Erasmo',
      vendedor: 'Erasmo',
      clienteNome: 'Maria',
      itens: [{ productId: 'prd-cad-001', codigo: 'CAD-001', nome: 'Cadeira', quantidade: 3, valorUnitarioCents: 1400, descontoCents: 0 }],
      descontoGeralCents: 0,
      pagamentos: [
        { metodo: 'dinheiro', valorCents: 2000 },
        { metodo: 'credito', valorCents: 2200 },
      ],
    });
    expect(sold.ok).toBe(true);
    expect(useCatalogStore.getState().items.find((p) => p.id === 'prd-cad-001')!.estoqueTotal).toBe(beforeStock - 3);
    expect(usePdvStore.getState().computeExpectedRegisterCash()).toBe(22000);

    // Estorna venda e devolve estoque
    const refunded = store.refundSale(sold.sale!.id, 'Troca', 'Erasmo');
    expect(refunded.ok).toBe(true);
    expect(useCatalogStore.getState().items.find((p) => p.id === 'prd-cad-001')!.estoqueTotal).toBe(beforeStock);

    // Fecha caixa
    const closed = store.closeRegister(20000);
    expect(closed).not.toBeNull();
    expect(closed!.diffCents).toBe(0);
  });
});
