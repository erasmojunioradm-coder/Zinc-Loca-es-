import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Banknote,
  Minus,
  PauseCircle,
  PlayCircle,
  Plus,
  Printer,
  RotateCcw,
  Search,
  ShoppingCart,
  Trash2,
  Wallet,
} from 'lucide-react';
import {
  ZincButton,
  ZincCard,
  ZincInput,
  ZincModal,
  ZincSelect,
  ZincStatusTag,
} from '../../shared/ui';
import {
  DEFAULT_COMPANY_DISPLAY_NAME,
  resolveCompanyDisplayName,
} from '../../config/brand.config';
import { formatBRL, parseBRLToCents } from '../../shared/utils/money';
import { useAccessStore } from '../acesso/accessStore';
import {
  logPermissionDenial,
  useMaxDiscountPercent,
  useSensitivePermission,
  validateDiscount,
} from '../acesso/permissions';
import { useCatalogStore } from '../catalogo/catalogStore';
import { useStockStore } from '../estoque/stockStore';
import { useAdvancedRentalsStore } from '../locacao/advanced/advancedStore';
import { useRentalsStore } from '../locacao/rentalsStore';
import { buildPixBrCodeResult } from '../../shared/utils/pix';
import { printCurrentViewWithTitle } from '../../shared/utils/printDocument';
import { getPdvAvailableStock, usePdvStore } from './pdvStore';
import type { PdvCartItem, PdvPaymentMethod, PdvSale } from './types';

export const PdvView: React.FC<{
  actorName: string;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ actorName, onNotify }) => {
  const company = useAccessStore((s) => s.company);
  const printFormat = useAccessStore((s) => s.printFormat);
  const printHeader = useAccessStore((s) => s.printHeader);
  const printFooter = useAccessStore((s) => s.printFooter);
  const currentUserId = useAccessStore((s) => s.currentUserId);
  const usersCount = useAccessStore((s) => s.users.length);
  const verifyUserPin = useAccessStore((s) => s.verifyUserPin);
  const requiresPin = usersCount > 0;
  const catalog = useCatalogStore((s) => s.items).filter((i) => !i.excluidoEm);
  const rentals = useRentalsStore((s) => s.rentals);
  const rentalsOpen = rentals.filter((r) => r.saldoCents > 0);
  const maintenanceOrders = useStockStore((s) => s.maintenanceOrders);
  const optionHolds = useAdvancedRentalsStore((s) => s.optionHolds);

  const {
    register,
    sales,
    suspended,
    openRegister,
    addCashMovement,
    getExpectedRegisterCashBreakdown,
    closeRegister,
    completeSale,
    refundSale,
    exchangeSaleItem,
    suspendSale,
    removeSuspended,
    receiveRentalBalance,
  } = usePdvStore();

  const searchRef = useRef<HTMLInputElement | null>(null);
  const [query, setQuery] = useState('');
  const [cart, setCart] = useState<PdvCartItem[]>([]);
  const [clienteNome, setClienteNome] = useState('Consumidor balcão');
  const [descontoReais, setDescontoReais] = useState('0');
  const [notaExterna, setNotaExterna] = useState('');

  const canCloseRegister = useSensitivePermission('fecharCaixa');
  const maxDiscountPercent = useMaxDiscountPercent();

  // Modais
  const [cashModal, setCashModal] = useState<'abrir' | 'fechar' | 'mov' | null>(null);
  const [cashAmountReais, setCashAmountReais] = useState('');
  const [cashPin, setCashPin] = useState('');
  const [movKind, setMovKind] = useState<'sangria' | 'suprimento'>('sangria');
  const [movReason, setMovReason] = useState('');

  const [refundSaleTarget, setRefundSaleTarget] = useState<PdvSale | null>(null);
  const [refundPin, setRefundPin] = useState('');

  const [exchangeTarget, setExchangeTarget] = useState<PdvSale | null>(null);
  const [exchangeOldProductId, setExchangeOldProductId] = useState('');
  const [exchangeNewProductId, setExchangeNewProductId] = useState('');
  const [exchangeQty, setExchangeQty] = useState(1);
  const [exchangeMethod, setExchangeMethod] = useState<PdvPaymentMethod>('pix');
  const [exchangeReason, setExchangeReason] = useState('');
  const [exchangePin, setExchangePin] = useState('');

  const [payOpen, setPayOpen] = useState(false);
  const [payMethod1, setPayMethod1] = useState<PdvPaymentMethod>('pix');
  const [payMethod2, setPayMethod2] = useState<PdvPaymentMethod>('credito');
  const [splitEnabled, setSplitEnabled] = useState(false);
  const [payPart1Reais, setPayPart1Reais] = useState('0');

  const [receiptSale, setReceiptSale] = useState<PdvSale | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [rentalBalanceOpen, setRentalBalanceOpen] = useState(false);
  const [selectedRentalId, setSelectedRentalId] = useState(rentalsOpen[0]?.id ?? '');
  const [rentalPayMethod, setRentalPayMethod] = useState<'pix' | 'dinheiro' | 'debito' | 'credito'>('pix');

  const cashBreakdown = getExpectedRegisterCashBreakdown();

  const availableByProductId = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of catalog) {
      map.set(item.id, getPdvAvailableStock(item));
    }
    return map;
  }, [catalog, rentals, maintenanceOrders, optionHolds]);

  const filteredProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return catalog
      .filter((p) => !q || p.nome.toLowerCase().includes(q) || p.codigo.toLowerCase().includes(q))
      .slice(0, 12);
  }, [catalog, query]);

  const subtotalCents = cart.reduce((s, i) => s + i.valorUnitarioCents * i.quantidade - i.descontoCents, 0);
  const grossSubtotalCents = cart.reduce((s, i) => s + i.valorUnitarioCents * i.quantidade, 0);
  const descontoCents = Math.round((Number(descontoReais.replace(',', '.')) || 0) * 100);
  const totalCents = Math.max(0, subtotalCents - Math.max(0, descontoCents));
  const cartDiscountCheck = validateDiscount(descontoCents, grossSubtotalCents);

  const validateCartStock = (itemsToCheck: PdvCartItem[]): string | null => {
    for (const item of itemsToCheck) {
      const prod = catalog.find((x) => x.id === item.productId);
      if (!prod) return `Produto "${item.nome}" não está mais disponível.`;
      if (prod.tipo === 'servico') continue;
      const avail = getPdvAvailableStock(prod);
      if (item.quantidade > avail) {
        return `Estoque insuficiente para ${prod.nome}: disponível ${avail} un, no carrinho ${item.quantidade} un.`;
      }
    }
    return null;
  };

  const addToCart = (productId: string) => {
    const p = catalog.find((x) => x.id === productId);
    if (!p) return;
    const avail = availableByProductId.get(p.id) ?? getPdvAvailableStock(p);
    const currentQty = cart.find((i) => i.productId === p.id)?.quantidade ?? 0;

    if (p.tipo !== 'servico') {
      if (avail <= 0) {
        onNotify(`${p.nome} está sem estoque disponível para venda.`, 'warning');
        return;
      }
      if (currentQty + 1 > avail) {
        onNotify(
          `Quantidade máxima disponível atingida (${avail} un) para ${p.nome}.`,
          'warning'
        );
        return;
      }
    }

    const price = p.precoVendaCents > 0 ? p.precoVendaCents : p.valorLocacaoCents;
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.productId === p.id);
      if (idx >= 0) {
        return prev.map((item, i) =>
          i === idx ? { ...item, quantidade: item.quantidade + 1 } : item
        );
      }
      return [
        ...prev,
        {
          productId: p.id,
          codigo: p.codigo,
          nome: p.nome,
          quantidade: 1,
          valorUnitarioCents: price,
          descontoCents: 0,
        },
      ];
    });
  };

  const setCartItemQuantity = (productId: string, rawQty: number) => {
    if (!Number.isFinite(rawQty)) return;
    const rounded = Math.round(rawQty);
    if (rounded <= 0) {
      setCart((prev) => prev.filter((i) => i.productId !== productId));
      return;
    }
    const p = catalog.find((x) => x.id === productId);
    if (!p) return;
    const avail = availableByProductId.get(p.id) ?? getPdvAvailableStock(p);
    if (p.tipo !== 'servico' && rounded > avail) {
      onNotify(
        `Estoque insuficiente para ${p.nome}: máximo disponível é ${avail} un.`,
        'warning'
      );
      setCart((prev) =>
        prev
          .map((i) => (i.productId === productId ? { ...i, quantidade: Math.max(0, avail) } : i))
          .filter((i) => i.quantidade > 0)
      );
      return;
    }
    setCart((prev) =>
      prev.map((i) => (i.productId === productId ? { ...i, quantidade: rounded } : i))
    );
  };

  const openPaymentModal = () => {
    if (!cartDiscountCheck.ok) {
      onNotify(
        cartDiscountCheck.error || 'Desconto informado excede o limite permitido.',
        'warning'
      );
      return;
    }
    const stockErr = validateCartStock(cart);
    if (stockErr) {
      onNotify(stockErr, 'warning');
      return;
    }
    setPayPart1Reais((totalCents / 100).toFixed(2));
    setPayOpen(true);
  };

  const handleResumeFirstSuspended = () => {
    if (!suspended.length) return;
    const s = removeSuspended(suspended[0].id);
    if (!s) return;
    const adjustedItems: PdvCartItem[] = [];
    let hadAdjustment = false;
    for (const item of s.itens) {
      const prod = catalog.find((p) => p.id === item.productId);
      if (!prod) {
        hadAdjustment = true;
        continue;
      }
      const avail = availableByProductId.get(prod.id) ?? getPdvAvailableStock(prod);
      if (prod.tipo !== 'servico' && item.quantidade > avail) {
        hadAdjustment = true;
        if (avail > 0) adjustedItems.push({ ...item, quantidade: avail });
      } else {
        adjustedItems.push(item);
      }
    }
    setCart(adjustedItems);
    setClienteNome(s.clienteNome);
    setDescontoReais((s.descontoGeralCents / 100).toFixed(2));
    onNotify(
      hadAdjustment
        ? 'Venda retomada com quantidades ajustadas ao estoque atual.'
        : 'Venda retomada!',
      hadAdjustment ? 'warning' : 'info'
    );
  };

  const openRentalBalanceModal = () => {
    if (!rentalsOpen.some((r) => r.id === selectedRentalId)) {
      setSelectedRentalId(rentalsOpen[0]?.id ?? '');
    }
    setRentalPayMethod('pix');
    setRentalBalanceOpen(true);
  };

  // Atalhos de teclado do balcão
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'F2') {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === 'F3') {
        e.preventDefault();
        if (cart.length > 0) {
          suspendSale(`Venda ${clienteNome}`, cart, clienteNome, descontoCents);
          setCart([]);
          onNotify('Venda suspensa com sucesso!', 'info');
        } else if (suspended.length > 0) {
          handleResumeFirstSuspended();
        }
      } else if (e.key === 'F4' && cart.length > 0) {
        e.preventDefault();
        openPaymentModal();
      } else if (e.key === 'F6') {
        e.preventDefault();
        openRentalBalanceModal();
      } else if (e.key === 'F8') {
        e.preventDefault();
        setCart([]);
      } else if (e.key === 'F9' && cart.length > 0) {
        e.preventDefault();
        suspendSale(`Venda ${clienteNome}`, cart, clienteNome, descontoCents);
        setCart([]);
        onNotify('Venda suspensa com sucesso!', 'info');
      } else if (e.key === 'Escape') {
        if (exchangeTarget) {
          setExchangePin('');
          setExchangeTarget(null);
        } else if (refundSaleTarget) {
          setRefundPin('');
          setRefundSaleTarget(null);
        } else if (cashModal) {
          setCashPin('');
          setCashModal(null);
        } else if (payOpen) {
          setPayOpen(false);
        } else if (receiptSale) {
          setReceiptSale(null);
        } else if (rentalBalanceOpen) {
          setRentalBalanceOpen(false);
        } else if (historyOpen) {
          setHistoryOpen(false);
        } else if (query) {
          setQuery('');
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    cart,
    clienteNome,
    descontoCents,
    onNotify,
    suspendSale,
    suspended,
    totalCents,
    catalog,
    exchangeTarget,
    refundSaleTarget,
    cashModal,
    payOpen,
    receiptSale,
    rentalBalanceOpen,
    historyOpen,
    query,
  ]);

  const pixResult = buildPixBrCodeResult({
    chavePix: company.chavePix,
    valorCents: totalCents,
    ref: 'ZINCPDV',
    merchantName:
      company.nomeFantasia?.trim() ||
      company.razaoSocial?.trim() ||
      DEFAULT_COMPANY_DISPLAY_NAME,
    merchantCity: company.cidade,
    merchantAddressFallback: company.endereco,
  });

  const handleFinalizeSale = () => {
    const stockErr = validateCartStock(cart);
    if (stockErr) {
      onNotify(stockErr, 'warning');
      setPayOpen(false);
      return;
    }

    const part1 = splitEnabled
      ? Math.min(totalCents, Math.round((Number(payPart1Reais.replace(',', '.')) || 0) * 100))
      : totalCents;
    const part2 = Math.max(0, totalCents - part1);
    const pagamentos = splitEnabled && part2 > 0
      ? [{ metodo: payMethod1, valorCents: part1 }, { metodo: payMethod2, valorCents: part2 }]
      : [{ metodo: payMethod1, valorCents: totalCents }];

    const res = completeSale({
      operador: actorName,
      vendedor: actorName,
      vendedorId: currentUserId ?? undefined,
      clienteNome,
      itens: cart,
      descontoGeralCents: descontoCents,
      pagamentos,
      notaExterna,
    });
    if (!res.ok || !res.sale) {
      onNotify(res.error || 'Não foi possível finalizar.', 'warning');
      return;
    }
    setPayOpen(false);
    setCart([]);
    setNotaExterna('');
    setDescontoReais('0');
    setReceiptSale(res.sale);
    onNotify(`Venda ${res.sale.numero} finalizada! Estoque atualizado.`, 'success');
  };

  return (
    <div className="w-full h-full flex flex-col gap-2.5 p-[1.15rem] min-h-0 overflow-hidden bg-[#F1F5FC]">
      {/* Topo do PDV */}
      <div className="flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-[#E7F8EE] border border-[#BBF7D0] flex items-center justify-center shrink-0">
            <ShoppingCart className="w-5 h-5 text-[#15803D]" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-[1.2rem] font-bold text-[#0E1A3B]">PDV · Vendas</h1>
              <ZincStatusTag
                label={register?.status === 'aberto' ? 'Caixa aberto' : 'Caixa fechado'}
                bg={register?.status === 'aberto' ? '#E7F8EE' : '#FEE2E2'}
                color={register?.status === 'aberto' ? '#15803D' : '#B91C1C'}
              />
            </div>
            <p className="text-[0.72rem] text-[#526082]">
              Frente de caixa rápida · NFC-e não integra esta versão (use campo opcional de nota externa).
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <ZincButton
            size="sm"
            variant="secondary"
            onClick={openRentalBalanceModal}
          >
            <Banknote className="w-3.5 h-3.5" />
            Receber locação (F6)
          </ZincButton>
          <ZincButton size="sm" variant="secondary" onClick={() => setHistoryOpen(true)}>
            <RotateCcw className="w-3.5 h-3.5" />
            Histórico ({sales.length})
          </ZincButton>
          {register?.status === 'aberto' ? (
            <>
              <ZincButton
                size="sm"
                variant="secondary"
                onClick={() => {
                  setCashAmountReais('');
                  setCashPin('');
                  setMovReason('');
                  setCashModal('mov');
                }}
              >
                Sangria / Suprimento
              </ZincButton>
              <ZincButton
                size="sm"
                variant="secondary"
                disabled={!canCloseRegister}
                title={
                  canCloseRegister
                    ? 'Fechar o caixa do turno atual'
                    : 'Seu perfil não possui permissão para fechar o caixa.'
                }
                onClick={() => {
                  if (!canCloseRegister) {
                    logPermissionDenial('Fechar caixa', `Tentativa no PDV por ${actorName}`);
                    onNotify('Seu perfil não possui permissão para fechar o caixa.', 'warning');
                    return;
                  }
                  setCashPin('');
                  setCashAmountReais('');
                  setCashModal('fechar');
                }}
              >
                Fechar caixa
              </ZincButton>
            </>
          ) : (
            <ZincButton
              size="sm"
              variant="gold"
              onClick={() => {
                setCashAmountReais('');
                setCashPin('');
                setCashModal('abrir');
              }}
            >
              <Wallet className="w-3.5 h-3.5" />
              Abrir caixa
            </ZincButton>
          )}
        </div>
      </div>

      {/* Área principal sem rolagem */}
      <div className="flex-1 min-h-0 grid grid-cols-[1fr_23rem] gap-3 overflow-hidden">
        {/* Esquerda: Busca + Grade */}
        <ZincCard className="p-3.5 flex flex-col gap-2.5 min-h-0 overflow-hidden">
          <div className="flex items-center gap-2 shrink-0">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#7C88A8] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                ref={searchRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && filteredProducts[0]) {
                    addToCart(filteredProducts[0].id);
                    setQuery('');
                  }
                }}
                placeholder="Bipe o código ou busque produto (F2 + Enter adiciona)..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#CED8EC] bg-[#F5F8FE] text-[0.82rem] focus:bg-white focus:border-[#163BB8] focus:outline-none"
              />
            </div>
            {suspended.length > 0 && (
              <ZincButton
                size="sm"
                variant="secondary"
                onClick={handleResumeFirstSuspended}
              >
                <PlayCircle className="w-3.5 h-3.5" />
                Retomar ({suspended.length})
              </ZincButton>
            )}
          </div>

          <div className="flex-1 min-h-0 grid grid-cols-3 gap-2 overflow-auto content-start">
            {filteredProducts.map((p) => {
              const price = p.precoVendaCents > 0 ? p.precoVendaCents : p.valorLocacaoCents;
              const avail = availableByProductId.get(p.id) ?? getPdvAvailableStock(p);
              const outOfStock = p.tipo !== 'servico' && avail <= 0;
              return (
                <button
                  key={p.id}
                  type="button"
                  disabled={outOfStock}
                  onClick={() => addToCart(p.id)}
                  className={`text-left p-2.5 rounded-xl border transition-all flex flex-col justify-between gap-1 ${
                    outOfStock
                      ? 'border-[#E5E9F2] bg-[#F8FAFC] opacity-60 cursor-not-allowed'
                      : 'border-[#DCE3F2] bg-white hover:border-[#163BB8] hover:bg-[#F5F8FE] cursor-pointer'
                  }`}
                >
                  <div>
                    <p className="text-[0.65rem] text-[#7C88A8] font-mono">
                      {p.codigo} · {p.tipo === 'servico' ? 'Serviço' : outOfStock ? 'Sem estoque' : `Disp.: ${avail}`}
                    </p>
                    <p className="text-[0.79rem] font-bold text-[#0E1A3B] leading-tight line-clamp-2">{p.nome}</p>
                  </div>
                  <p className="text-[0.9rem] font-extrabold text-[#163BB8] zinc-tabular">{formatBRL(price)}</p>
                </button>
              );
            })}
          </div>
        </ZincCard>

        {/* Direita: Carrinho */}
        <ZincCard className="p-3.5 flex flex-col gap-2.5 min-h-0 overflow-hidden">
          <div className="flex items-center justify-between shrink-0">
            <h3 className="text-[0.9rem] font-bold text-[#0E1A3B]">Carrinho ({cart.reduce((s, i) => s + i.quantidade, 0)})</h3>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  if (!cart.length) return;
                  suspendSale(`Venda ${clienteNome}`, cart, clienteNome, descontoCents);
                  setCart([]);
                  onNotify('Venda suspensa!', 'info');
                }}
                className="p-1.5 rounded-lg text-[#526082] hover:bg-[#F1F5FC] cursor-pointer"
                title="Suspender (F9)"
              >
                <PauseCircle className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setCart([])}
                className="p-1.5 rounded-lg text-[#B91C1C] hover:bg-[#FEE2E2] cursor-pointer"
                title="Limpar carrinho (F8)"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-auto divide-y divide-[#F1F5FC] border border-[#DCE3F2] rounded-xl">
            {cart.map((item) => {
              const prod = catalog.find((p) => p.id === item.productId);
              const isService = prod?.tipo === 'servico';
              const avail = prod
                ? (availableByProductId.get(prod.id) ?? getPdvAvailableStock(prod))
                : 0;
              const atLimit = !isService && item.quantidade >= avail;
              return (
                <div key={item.productId} className="p-2 flex items-center justify-between gap-2 text-[0.76rem]">
                  <div className="min-w-0 flex-1">
                    <p className="font-bold text-[#0E1A3B] truncate">{item.nome}</p>
                    <p className="text-[0.68rem] text-[#526082] zinc-tabular">
                      {formatBRL(item.valorUnitarioCents)}/un{isService ? '' : ` · Disp.: ${avail}`}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setCartItemQuantity(item.productId, item.quantidade - 1)}
                      className="w-6 h-6 rounded border border-[#CED8EC] flex items-center justify-center cursor-pointer"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <input
                      type="number"
                      min={1}
                      max={isService ? undefined : Math.max(1, avail)}
                      value={item.quantidade}
                      onChange={(e) => setCartItemQuantity(item.productId, Number(e.target.value))}
                      className="w-10 text-center font-bold zinc-tabular rounded border border-[#CED8EC] py-0.5 text-[0.74rem]"
                    />
                    <button
                      type="button"
                      disabled={atLimit}
                      onClick={() => addToCart(item.productId)}
                      className="w-6 h-6 rounded border border-[#CED8EC] flex items-center justify-center cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              );
            })}
            {cart.length === 0 && (
              <div className="py-10 text-center text-[0.76rem] text-[#7C88A8]">Clique em um produto à esquerda para iniciar.</div>
            )}
          </div>

          <div className="shrink-0 space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <ZincInput label="Cliente" value={clienteNome} onChange={(e) => setClienteNome(e.target.value)} />
              <ZincInput
                label={`Desconto (R$) · máx. ${maxDiscountPercent}%`}
                value={descontoReais}
                onChange={(e) => setDescontoReais(e.target.value)}
              />
            </div>
            {!cartDiscountCheck.ok && (
              <p className="text-[0.68rem] font-semibold text-[#B91C1C]">
                {cartDiscountCheck.error}
              </p>
            )}
            <div className="rounded-xl p-3 bg-[#0E1A3B] text-white flex items-center justify-between">
              <span className="text-[0.76rem] opacity-80">TOTAL A PAGAR</span>
              <span className="text-[1.45rem] font-extrabold text-[#F3DC9F] zinc-tabular">{formatBRL(totalCents)}</span>
            </div>
            <ZincButton
              variant="gold"
              className="w-full"
              disabled={!cart.length}
              onClick={openPaymentModal}
            >
              Finalizar venda (F4)
            </ZincButton>
          </div>
        </ZincCard>
      </div>

      {/* Barra de atalhos */}
      <div className="shrink-0 flex flex-wrap items-center justify-center gap-4 text-[0.69rem] text-[#526082] bg-white rounded-xl border border-[#DCE3F2] py-1.5 px-3">
        <span><strong>F2</strong> Buscar</span>
        <span><strong>F3</strong> Suspender/Retomar</span>
        <span><strong>F4</strong> Finalizar</span>
        <span><strong>F6</strong> Receber locação</span>
        <span><strong>F8</strong> Limpar</span>
        <span><strong>Esc</strong> Fechar/Limpar</span>
        <span><strong>Enter</strong> Adicionar 1º item</span>
      </div>

      {/* Modal Abrir/Fechar/Movimentar Caixa */}
      <ZincModal
        open={Boolean(cashModal)}
        title={cashModal === 'abrir' ? 'Abrir caixa' : cashModal === 'fechar' ? 'Fechar caixa' : 'Sangria / Suprimento'}
        onClose={() => {
          setCashPin('');
          setCashModal(null);
        }}
      >
        <div className="space-y-3">
          {cashModal === 'mov' && (
            <>
              <ZincSelect
                label="Tipo"
                value={movKind}
                onChange={(e) => setMovKind(e.target.value as 'sangria' | 'suprimento')}
                options={[
                  { value: 'sangria', label: 'Sangria (retirada)' },
                  { value: 'suprimento', label: 'Suprimento (entrada)' },
                ]}
              />
              <ZincInput label="Motivo" value={movReason} onChange={(e) => setMovReason(e.target.value)} />
            </>
          )}
          {cashModal === 'fechar' && (
            <div className="space-y-2">
              <div className="text-[0.76rem] text-[#2E3D66] bg-[#F5F8FE] p-3 rounded-xl border border-[#DCE3F2] space-y-1">
                <div className="flex items-center justify-between">
                  <span>Abertura do caixa</span>
                  <strong>{formatBRL(cashBreakdown.valorInicialCents)}</strong>
                </div>
                <div className="flex items-center justify-between">
                  <span>Vendas em dinheiro (turno atual)</span>
                  <strong className="text-[#15803D]">+ {formatBRL(cashBreakdown.vendasDinheiroCents)}</strong>
                </div>
                {cashBreakdown.recebimentosLocacaoCents > 0 && (
                  <div className="flex items-center justify-between">
                    <span>Recebimentos de locação (dinheiro)</span>
                    <strong className="text-[#15803D]">+ {formatBRL(cashBreakdown.recebimentosLocacaoCents)}</strong>
                  </div>
                )}
                {cashBreakdown.suprimentosManuaisCents > 0 && (
                  <div className="flex items-center justify-between">
                    <span>Suprimentos</span>
                    <strong className="text-[#15803D]">+ {formatBRL(cashBreakdown.suprimentosManuaisCents)}</strong>
                  </div>
                )}
                {cashBreakdown.sangriasManuaisCents > 0 && (
                  <div className="flex items-center justify-between">
                    <span>Sangrias</span>
                    <strong className="text-[#B91C1C]">- {formatBRL(cashBreakdown.sangriasManuaisCents)}</strong>
                  </div>
                )}
                {cashBreakdown.estornosTurnoAnteriorCents > 0 && (
                  <div className="flex items-center justify-between">
                    <span>Estornos de turnos anteriores</span>
                    <strong className="text-[#B91C1C]">- {formatBRL(cashBreakdown.estornosTurnoAnteriorCents)}</strong>
                  </div>
                )}
                <div className="flex items-center justify-between pt-1.5 mt-1 border-t border-[#CED8EC] text-[0.82rem] text-[#0E1A3B]">
                  <strong>Dinheiro esperado em caixa</strong>
                  <strong>{formatBRL(cashBreakdown.esperadoCents)}</strong>
                </div>
              </div>

              {cashBreakdown.vendasLegadoSemVinculoCount > 0 && (
                <p className="text-[0.68rem] text-[#92400E] bg-[#FEF3C7] border border-[#FDE68A] rounded-lg px-2.5 py-1.5">
                  {cashBreakdown.vendasLegadoSemVinculoCount} venda(s) antiga(s) sem vínculo de turno não entram neste fechamento para evitar somar caixas anteriores.
                </p>
              )}
            </div>
          )}
          <ZincInput
            label={cashModal === 'fechar' ? 'Valor contado em dinheiro (R$)' : 'Valor (R$)'}
            placeholder={
              cashModal === 'fechar'
                ? 'Digite o valor contado na gaveta (ex.: 0,00)'
                : cashModal === 'abrir'
                ? 'Ex.: 0,00 ou 200,00'
                : 'Ex.: 50,00'
            }
            value={cashAmountReais}
            onChange={(e) => setCashAmountReais(e.target.value)}
          />
          {requiresPin && (
            <ZincInput
              label="PIN do operador (4 dígitos)"
              type="password"
              inputMode="numeric"
              maxLength={4}
              placeholder="Digite seu PIN"
              value={cashPin}
              onChange={(e) => setCashPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
            />
          )}
          <div className="flex justify-end gap-2">
            <ZincButton
              variant="secondary"
              onClick={() => {
                setCashPin('');
                setCashModal(null);
              }}
            >
              Cancelar
            </ZincButton>
            <ZincButton
              variant="gold"
              onClick={() => {
                if (requiresPin) {
                  if (!currentUserId || !verifyUserPin(currentUserId, cashPin)) {
                    logPermissionDenial(
                      `Operação de caixa (${cashModal ?? 'caixa'})`,
                      `PIN inválido ou ausente por ${actorName}`
                    );
                    onNotify('PIN do operador inválido. Informe seu PIN de 4 dígitos.', 'warning');
                    return;
                  }
                }
                const parsed = parseBRLToCents(cashAmountReais);
                if (cashModal === 'abrir') {
                  const cents = cashAmountReais.trim() === '' ? 0 : parsed;
                  if (cents === null || cents < 0) {
                    onNotify('Informe um valor inicial válido (0,00 ou maior).', 'warning');
                    return;
                  }
                  openRegister(cents, actorName);
                  onNotify(`Caixa aberto com ${formatBRL(cents)}!`, 'success');
                } else if (cashModal === 'mov') {
                  if (parsed === null || parsed <= 0) {
                    onNotify('Informe um valor maior que zero para a movimentação.', 'warning');
                    return;
                  }
                  try {
                    addCashMovement(movKind, parsed, movReason, actorName);
                    onNotify(`${movKind === 'sangria' ? 'Sangria' : 'Suprimento'} registrada!`, 'info');
                  } catch (err) {
                    onNotify(
                      err instanceof Error
                        ? err.message
                        : 'Não foi possível registrar a movimentação de caixa.',
                      'warning'
                    );
                    return;
                  }
                } else {
                  if (!canCloseRegister) {
                    logPermissionDenial('Fechar caixa', `Tentativa no modal por ${actorName}`);
                    onNotify('Seu perfil não possui permissão para fechar o caixa.', 'warning');
                    return;
                  }
                  if (cashAmountReais.trim() === '' || parsed === null || parsed < 0) {
                    onNotify('Informe o valor contado em dinheiro antes de fechar o caixa.', 'warning');
                    return;
                  }
                  const res = closeRegister(parsed);
                  if (res) {
                    onNotify(
                      `Caixa fechado! Esperado: ${formatBRL(res.expectedCents)} · Diferença: ${formatBRL(res.diffCents)}.`,
                      res.diffCents === 0 ? 'success' : 'warning'
                    );
                  } else {
                    onNotify('Não foi possível fechar o caixa. Verifique sua permissão.', 'warning');
                    return;
                  }
                }
                setCashAmountReais('');
                setCashPin('');
                setCashModal(null);
              }}
            >
              Confirmar
            </ZincButton>
          </div>
        </div>
      </ZincModal>

      {/* Modal Pagamento PDV */}
      <ZincModal open={payOpen} title={`Finalizar pagamento · ${formatBRL(totalCents)}`} onClose={() => setPayOpen(false)}>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <ZincSelect
              label="Forma principal"
              value={payMethod1}
              onChange={(e) => setPayMethod1(e.target.value as PdvPaymentMethod)}
              options={[
                { value: 'pix', label: 'Pix (BR Code)' },
                { value: 'dinheiro', label: 'Dinheiro' },
                { value: 'debito', label: 'Cartão Débito' },
                { value: 'credito', label: 'Cartão Crédito' },
                { value: 'transferencia', label: 'Transferência' },
                { value: 'vale_cliente', label: 'Crédito / Vale' },
                { value: 'crediario', label: 'Crediário / Fiado' },
              ]}
            />
            <ZincInput label="Nº nota externa (opcional)" value={notaExterna} onChange={(e) => setNotaExterna(e.target.value)} placeholder="Opcional" />
          </div>

          <label className="inline-flex items-center gap-2 text-[0.76rem] font-semibold cursor-pointer">
            <input type="checkbox" checked={splitEnabled} onChange={(e) => setSplitEnabled(e.target.checked)} className="accent-[#163BB8]" />
            Pagamento dividido (2 formas)
          </label>

          {splitEnabled && (
            <div className="grid grid-cols-2 gap-2">
              <ZincInput label="Valor na 1ª forma (R$)" value={payPart1Reais} onChange={(e) => setPayPart1Reais(e.target.value)} />
              <ZincSelect
                label="2ª forma"
                value={payMethod2}
                onChange={(e) => setPayMethod2(e.target.value as PdvPaymentMethod)}
                options={[
                  { value: 'credito', label: 'Cartão Crédito' },
                  { value: 'debito', label: 'Cartão Débito' },
                  { value: 'dinheiro', label: 'Dinheiro' },
                  { value: 'pix', label: 'Pix' },
                ]}
              />
            </div>
          )}

          {payMethod1 === 'pix' && (
            pixResult.ok ? (
              <div className="rounded-xl bg-[#F5F8FE] border border-[#DCE3F2] p-2.5 text-[0.65rem]">
                <p className="font-bold text-[#0E1A3B] mb-0.5">
                  Pix BR Code ({pixResult.merchantName} · {pixResult.merchantCity}):
                </p>
                <p className="font-mono break-all text-[#2E3D66]">{pixResult.payload}</p>
              </div>
            ) : (
              <div className="rounded-xl bg-[#FEF3C7] border border-[#FDE68A] p-2.5 text-[0.68rem] text-[#92400E]">
                <p className="font-bold">Chave Pix não cadastrada ou inválida</p>
                <p>{pixResult.error}</p>
              </div>
            )
          )}

          <div className="flex justify-end gap-2">
            <ZincButton variant="secondary" onClick={() => setPayOpen(false)}>Cancelar</ZincButton>
            <ZincButton variant="gold" onClick={handleFinalizeSale}>Confirmar recebimento</ZincButton>
          </div>
        </div>
      </ZincModal>

      {/* Modal Cupom Não Fiscal (80mm ou A4 conforme Configurações) */}
      <ZincModal
        open={Boolean(receiptSale)}
        title={`Cupom NÃO FISCAL (${printFormat === 'a4' ? 'A4' : '80mm'})`}
        onClose={() => setReceiptSale(null)}
        maxWidthClass={printFormat === 'a4' ? 'max-w-[34rem]' : 'max-w-[26rem]'}
        hideHeaderOnPrint
      >
        {receiptSale && (
          <div className="space-y-3">
            <div
              className={`font-mono text-[0.74rem] bg-[#F5F8FE] border border-dashed border-[#C7C2E4] rounded-xl p-4 space-y-1.5 text-[#0E1A3B] ${
                printFormat === '80mm' ? 'zinc-print-thermal' : 'zinc-print-keep'
              }`}
            >
              <div className="text-center space-y-0.5">
                <p className="font-bold text-[0.88rem]">{resolveCompanyDisplayName(company.nomeFantasia)}</p>
                {company.documento && (
                  <p className="text-[0.66rem] text-[#526082]">CNPJ/CPF: {company.documento}</p>
                )}
                {(company.endereco || company.telefone) && (
                  <p className="text-[0.64rem] text-[#526082]">
                    {[company.endereco, company.telefone].filter(Boolean).join(' · ')}
                  </p>
                )}
                {printHeader.trim() && (
                  <p className="text-[0.66rem] font-semibold pt-0.5 whitespace-pre-line">
                    {printHeader}
                  </p>
                )}
              </div>

              <div className="border-t border-dashed border-[#94A3B8] pt-1.5 text-[0.68rem] space-y-0.5">
                <p className="text-center font-bold">
                  {receiptSale.numero} · {receiptSale.dataHora}
                </p>
                <p>Cliente: <strong>{receiptSale.clienteNome}</strong></p>
                <p>Operador: {receiptSale.operador}</p>
              </div>

              <div className="border-t border-dashed border-[#94A3B8] pt-1.5 space-y-1">
                {receiptSale.itens.map((i) => (
                  <div key={`${i.productId}-${i.codigo}`} className="flex items-start justify-between gap-2">
                    <span className="min-w-0 flex-1 break-words">
                      {i.quantidade}x {i.nome}
                    </span>
                    <span className="shrink-0 zinc-tabular font-semibold">
                      {formatBRL(i.valorUnitarioCents * i.quantidade)}
                    </span>
                  </div>
                ))}
              </div>

              <div className="border-t border-dashed border-[#94A3B8] pt-1.5 space-y-0.5 text-[0.72rem]">
                {receiptSale.descontoGeralCents > 0 && (
                  <>
                    <div className="flex justify-between">
                      <span>Subtotal</span>
                      <span className="zinc-tabular">{formatBRL(receiptSale.subtotalCents)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Desconto</span>
                      <span className="zinc-tabular">-{formatBRL(receiptSale.descontoGeralCents)}</span>
                    </div>
                  </>
                )}
                <div className="flex justify-between font-bold text-[0.84rem] pt-0.5">
                  <span>TOTAL</span>
                  <span className="zinc-tabular">{formatBRL(receiptSale.totalCents)}</span>
                </div>
              </div>

              {receiptSale.pagamentos.length > 0 && (
                <div className="border-t border-dashed border-[#94A3B8] pt-1.5 space-y-0.5 text-[0.68rem]">
                  {receiptSale.pagamentos.map((pg, idx) => (
                    <div key={`${pg.metodo}-${idx}`} className="flex justify-between">
                      <span className="uppercase">
                        {pg.metodo.replace('_', ' ')}
                        {pg.parcelas && pg.parcelas > 1 ? ` (${pg.parcelas}x)` : ''}
                      </span>
                      <span className="zinc-tabular">
                        {formatBRL(pg.valorCents)}
                        {pg.trocoCents && pg.trocoCents > 0 ? ` · Troco ${formatBRL(pg.trocoCents)}` : ''}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <div className="border-t border-dashed border-[#94A3B8] pt-1.5 text-center space-y-0.5">
                <p className="text-[0.64rem] font-semibold">
                  SEM VALOR FISCAL — DOCUMENTO DE CONFERÊNCIA
                </p>
                {printFooter.trim() && (
                  <p className="text-[0.64rem] text-[#526082] whitespace-pre-line">
                    {printFooter}
                  </p>
                )}
              </div>
            </div>
            <div className="flex justify-end gap-2 zinc-no-print">
              <ZincButton
                variant="secondary"
                onClick={() =>
                  printCurrentViewWithTitle(
                    `Cupom_${receiptSale.numero}_${receiptSale.clienteNome}`,
                    printFormat === 'a4' ? 'a4-portrait' : 'thermal-80mm'
                  )
                }
              >
                <Printer className="w-3.5 h-3.5" />
                Imprimir ({printFormat === 'a4' ? 'A4' : '80mm'})
              </ZincButton>
              <ZincButton variant="gold" onClick={() => setReceiptSale(null)}>Concluir</ZincButton>
            </div>
          </div>
        )}
      </ZincModal>

      {/* Modal Histórico e Estorno */}
      <ZincModal open={historyOpen} title="Histórico de vendas, trocas e estornos" onClose={() => setHistoryOpen(false)}>
        <div className="divide-y divide-[#F1F5FC] max-h-[22rem] overflow-auto">
          {sales.map((s) => (
            <div key={s.id} className="py-2.5 flex items-center justify-between gap-2 text-[0.76rem]">
              <div className="min-w-0 flex-1">
                <p className="font-bold text-[#0E1A3B]">
                  {s.numero} · {s.clienteNome}
                </p>
                <p className="text-[0.68rem] text-[#526082]">
                  {s.dataHora} · {formatBRL(s.totalCents)} · {s.status}
                  {s.trocas && s.trocas.length > 0 ? ` · ${s.trocas.length} troca(s)` : ''}
                </p>
              </div>
              {s.status === 'concluida' && (
                <div className="flex items-center gap-1.5 shrink-0">
                  <ZincButton
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      const firstLine = s.itens[0];
                      const firstReplacement = catalog.find(
                        (p) => p.id !== firstLine?.productId && (p.tipo === 'servico' || (availableByProductId.get(p.id) ?? 0) > 0)
                      );
                      setExchangeOldProductId(firstLine?.productId ?? '');
                      setExchangeNewProductId(firstReplacement?.id ?? '');
                      setExchangeQty(1);
                      setExchangeMethod('pix');
                      setExchangeReason('');
                      setExchangePin('');
                      setExchangeTarget(s);
                    }}
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5" />
                    Trocar item
                  </ZincButton>
                  <ZincButton
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      setRefundPin('');
                      setRefundSaleTarget(s);
                    }}
                  >
                    Estornar
                  </ZincButton>
                </div>
              )}
            </div>
          ))}
          {sales.length === 0 && <p className="py-6 text-center text-[#7C88A8] text-[0.78rem]">Nenhuma venda registrada neste turno.</p>}
        </div>
      </ZincModal>

      {/* Modal Troca Dedicada de Item */}
      <ZincModal
        open={Boolean(exchangeTarget)}
        title={exchangeTarget ? `Trocar item · ${exchangeTarget.numero}` : 'Trocar item'}
        subtitle={exchangeTarget ? `${exchangeTarget.clienteNome} · Ajuste automático de estoque e diferença em centavos` : ''}
        onClose={() => {
          setExchangePin('');
          setExchangeTarget(null);
        }}
      >
        {exchangeTarget && (() => {
          const oldLine = exchangeTarget.itens.find((i) => i.productId === exchangeOldProductId) ?? exchangeTarget.itens[0];
          const newCandidates = catalog.filter((p) => {
            if (!oldLine || p.id === oldLine.productId) return false;
            return p.tipo === 'servico' || (availableByProductId.get(p.id) ?? 0) > 0;
          });
          const newProd = newCandidates.find((p) => p.id === exchangeNewProductId) ?? newCandidates[0];
          const maxQty = oldLine?.quantidade ?? 1;
          const clampedQty = Math.max(1, Math.min(maxQty, Math.floor(exchangeQty || 1)));
          const newUnitPriceCents = newProd
            ? newProd.precoVendaCents > 0
              ? newProd.precoVendaCents
              : newProd.valorLocacaoCents
            : 0;
          const diffCents = oldLine && newProd ? (newUnitPriceCents - oldLine.valorUnitarioCents) * clampedQty : 0;

          return (
            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-[1fr_7rem] gap-2">
                <ZincSelect
                  label="Item devolvido pelo cliente"
                  value={oldLine?.productId ?? ''}
                  onChange={(e) => {
                    setExchangeOldProductId(e.target.value);
                    setExchangeQty(1);
                  }}
                  options={exchangeTarget.itens.map((i) => ({
                    value: i.productId,
                    label: `${i.nome} (${i.quantidade} un · ${formatBRL(i.valorUnitarioCents)})`,
                  }))}
                />
                <ZincInput
                  label={`Qtd (máx ${maxQty})`}
                  type="number"
                  min={1}
                  max={maxQty}
                  value={String(clampedQty)}
                  onChange={(e) => setExchangeQty(Math.max(1, Math.min(maxQty, Number(e.target.value) || 1)))}
                />
              </div>

              <ZincSelect
                label="Novo item entregue na troca"
                value={newProd?.id ?? ''}
                onChange={(e) => setExchangeNewProductId(e.target.value)}
                options={
                  newCandidates.length > 0
                    ? newCandidates.map((p) => {
                        const price = p.precoVendaCents > 0 ? p.precoVendaCents : p.valorLocacaoCents;
                        const avail = availableByProductId.get(p.id) ?? 0;
                        return {
                          value: p.id,
                          label: `${p.codigo} · ${p.nome} (${formatBRL(price)}${p.tipo === 'servico' ? '' : ` · Disp.: ${avail}`})`,
                        };
                      })
                    : [{ value: '', label: 'Nenhum produto disponível com estoque' }]
                }
              />

              <div className="rounded-xl bg-[#F5F8FE] border border-[#DCE3F2] p-3 flex items-center justify-between text-[0.78rem]">
                <span className="text-[#526082] font-semibold">
                  {diffCents > 0
                    ? 'Diferença a cobrar do cliente'
                    : diffCents < 0
                    ? 'Diferença a devolver ao cliente'
                    : 'Mesmo valor (sem diferença financeira)'}
                </span>
                <strong
                  className={`text-[0.95rem] zinc-tabular ${
                    diffCents > 0 ? 'text-[#163BB8]' : diffCents < 0 ? 'text-[#B91C1C]' : 'text-[#15803D]'
                  }`}
                >
                  {diffCents === 0 ? 'R$ 0,00' : `${diffCents > 0 ? '+' : '-'} ${formatBRL(Math.abs(diffCents))}`}
                </strong>
              </div>

              {diffCents !== 0 && (
                <ZincSelect
                  label={diffCents > 0 ? 'Forma de recebimento da diferença' : 'Forma de devolução da diferença'}
                  value={exchangeMethod}
                  onChange={(e) => setExchangeMethod(e.target.value as PdvPaymentMethod)}
                  options={[
                    { value: 'pix', label: 'Pix' },
                    { value: 'dinheiro', label: 'Dinheiro (movimenta caixa aberto)' },
                    { value: 'debito', label: 'Cartão Débito' },
                    { value: 'credito', label: 'Cartão Crédito' },
                    { value: 'vale_cliente', label: 'Crédito / Vale do cliente' },
                  ]}
                />
              )}

              <ZincInput
                label="Motivo da troca"
                placeholder="Ex.: cliente preferiu outra cor ou tamanho"
                value={exchangeReason}
                onChange={(e) => setExchangeReason(e.target.value)}
              />

              {requiresPin && (
                <ZincInput
                  label="PIN do operador (4 dígitos)"
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  placeholder="Digite seu PIN"
                  value={exchangePin}
                  onChange={(e) => setExchangePin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                />
              )}

              <div className="flex justify-end gap-2">
                <ZincButton
                  variant="secondary"
                  onClick={() => {
                    setExchangePin('');
                    setExchangeTarget(null);
                  }}
                >
                  Cancelar
                </ZincButton>
                <ZincButton
                  variant="gold"
                  disabled={!oldLine || !newProd}
                  onClick={() => {
                    if (!oldLine || !newProd) return;
                    if (requiresPin) {
                      if (!currentUserId || !verifyUserPin(currentUserId, exchangePin)) {
                        logPermissionDenial(
                          'Troca de item no PDV',
                          `Venda ${exchangeTarget.numero} · PIN inválido por ${actorName}`
                        );
                        onNotify('PIN inválido. Confirme com seu PIN de 4 dígitos.', 'warning');
                        return;
                      }
                    }
                    const res = exchangeSaleItem({
                      saleId: exchangeTarget.id,
                      oldProductId: oldLine.productId,
                      newProductId: newProd.id,
                      quantidade: clampedQty,
                      metodoDiferenca: exchangeMethod,
                      motivo: exchangeReason,
                      operador: actorName,
                    });
                    if (!res.ok) {
                      onNotify(res.error || 'Não foi possível concluir a troca.', 'warning');
                      return;
                    }
                    onNotify(
                      `Troca concluída na ${exchangeTarget.numero}! Estoque atualizado automaticamente.`,
                      'success'
                    );
                    setExchangePin('');
                    setExchangeTarget(null);
                  }}
                >
                  Confirmar troca
                </ZincButton>
              </div>
            </div>
          );
        })()}
      </ZincModal>

      {/* Modal Confirmação de Estorno com PIN */}
      <ZincModal
        open={Boolean(refundSaleTarget)}
        title={refundSaleTarget ? `Confirmar estorno · ${refundSaleTarget.numero}` : 'Confirmar estorno'}
        subtitle={refundSaleTarget ? `${refundSaleTarget.clienteNome} · ${formatBRL(refundSaleTarget.totalCents)}` : ''}
        onClose={() => {
          setRefundPin('');
          setRefundSaleTarget(null);
        }}
      >
        {refundSaleTarget && (
          <div className="space-y-3">
            <p className="text-[0.78rem] text-[#526082]">
              Ao confirmar, a venda será estornada e os produtos retornarão ao estoque.
            </p>
            {requiresPin && (
              <ZincInput
                label="PIN do operador (4 dígitos)"
                type="password"
                inputMode="numeric"
                maxLength={4}
                placeholder="Digite seu PIN"
                value={refundPin}
                onChange={(e) => setRefundPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
              />
            )}
            <div className="flex justify-end gap-2">
              <ZincButton
                variant="secondary"
                onClick={() => {
                  setRefundPin('');
                  setRefundSaleTarget(null);
                }}
              >
                Cancelar
              </ZincButton>
              <ZincButton
                variant="gold"
                onClick={() => {
                  if (requiresPin) {
                    if (!currentUserId || !verifyUserPin(currentUserId, refundPin)) {
                      logPermissionDenial(
                        'Estorno de venda PDV',
                        `Venda ${refundSaleTarget.numero} · PIN inválido por ${actorName}`
                      );
                      onNotify('PIN inválido. Confirme com seu PIN de 4 dígitos.', 'warning');
                      return;
                    }
                  }
                  const refundRes = refundSale(refundSaleTarget.id, 'Estorno no balcão', actorName);
                  if (!refundRes.ok) {
                    onNotify(
                      refundRes.error || 'Não foi possível estornar a venda.',
                      'warning'
                    );
                    return;
                  }
                  onNotify(`Venda ${refundSaleTarget.numero} estornada e estoque devolvido!`, 'warning');
                  setRefundPin('');
                  setRefundSaleTarget(null);
                }}
              >
                Confirmar estorno
              </ZincButton>
            </div>
          </div>
        )}
      </ZincModal>

      {/* Modal Receber Saldo de Locação no PDV */}
      <ZincModal open={rentalBalanceOpen} title="Receber saldo de locação no PDV" onClose={() => setRentalBalanceOpen(false)}>
        <div className="space-y-3">
          {rentalsOpen.length > 0 ? (
            <>
              <ZincSelect
                label="Locação com saldo em aberto"
                value={selectedRentalId}
                onChange={(e) => setSelectedRentalId(e.target.value)}
                options={rentalsOpen.map((r) => ({ value: r.id, label: `${r.numero} · ${r.clienteNome} (Saldo ${formatBRL(r.saldoCents)})` }))}
              />
              <ZincSelect
                label="Forma de pagamento"
                value={rentalPayMethod}
                onChange={(e) =>
                  setRentalPayMethod(e.target.value as 'pix' | 'dinheiro' | 'debito' | 'credito')
                }
                options={[
                  { value: 'pix', label: 'Pix' },
                  { value: 'dinheiro', label: 'Dinheiro (soma no caixa aberto)' },
                  { value: 'debito', label: 'Cartão Débito' },
                  { value: 'credito', label: 'Cartão Crédito' },
                ]}
              />
              <ZincButton
                variant="gold"
                onClick={() => {
                  const targetId = selectedRentalId || rentalsOpen[0]?.id || '';
                  const res = receiveRentalBalance(targetId, rentalPayMethod, actorName);
                  if (res.ok) {
                    onNotify(
                      rentalPayMethod === 'dinheiro'
                        ? 'Saldo da locação quitado em dinheiro e somado ao caixa aberto!'
                        : 'Saldo da locação quitado no PDV!',
                      'success'
                    );
                    setRentalBalanceOpen(false);
                  } else {
                    onNotify(res.error || 'Erro ao quitar', 'warning');
                  }
                }}
              >
                {rentalPayMethod === 'dinheiro'
                  ? 'Quitar saldo em dinheiro'
                  : rentalPayMethod === 'pix'
                  ? 'Quitar saldo via Pix'
                  : 'Quitar saldo no cartão'}
              </ZincButton>
            </>
          ) : (
            <p className="text-[0.8rem] text-[#526082]">Nenhuma locação com saldo pendente no momento.</p>
          )}
        </div>
      </ZincModal>
    </div>
  );
};
