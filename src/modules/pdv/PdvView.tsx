import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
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
import { formatBRL } from '../../shared/utils/money';
import { useAccessStore } from '../acesso/accessStore';
import { useCatalogStore } from '../catalogo/catalogStore';
import { useRentalsStore } from '../locacao/rentalsStore';
import { buildPixBrCodeWithCrc, usePdvStore } from './pdvStore';
import type { PdvCartItem, PdvPaymentMethod, PdvSale } from './types';

export const PdvView: React.FC<{
  actorName: string;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ actorName, onNotify }) => {
  const company = useAccessStore((s) => s.company);
  const catalog = useCatalogStore((s) => s.items).filter((i) => !i.excluidoEm);
  const rentalsOpen = useRentalsStore((s) => s.rentals).filter((r) => r.saldoCents > 0);

  const {
    register,
    sales,
    suspended,
    openRegister,
    addCashMovement,
    computeExpectedRegisterCash,
    closeRegister,
    completeSale,
    refundSale,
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

  // Modais
  const [cashModal, setCashModal] = useState<'abrir' | 'fechar' | 'mov' | null>(null);
  const [cashAmountReais, setCashAmountReais] = useState('200');
  const [movKind, setMovKind] = useState<'sangria' | 'suprimento'>('sangria');
  const [movReason, setMovReason] = useState('');

  const [payOpen, setPayOpen] = useState(false);
  const [payMethod1, setPayMethod1] = useState<PdvPaymentMethod>('pix');
  const [payMethod2, setPayMethod2] = useState<PdvPaymentMethod>('credito');
  const [splitEnabled, setSplitEnabled] = useState(false);
  const [payPart1Reais, setPayPart1Reais] = useState('0');

  const [receiptSale, setReceiptSale] = useState<PdvSale | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [rentalBalanceOpen, setRentalBalanceOpen] = useState(false);
  const [selectedRentalId, setSelectedRentalId] = useState(rentalsOpen[0]?.id ?? '');

  const filteredProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return catalog
      .filter((p) => !q || p.nome.toLowerCase().includes(q) || p.codigo.toLowerCase().includes(q))
      .slice(0, 12);
  }, [catalog, query]);

  const subtotalCents = cart.reduce((s, i) => s + i.valorUnitarioCents * i.quantidade - i.descontoCents, 0);
  const descontoCents = Math.round((Number(descontoReais.replace(',', '.')) || 0) * 100);
  const totalCents = Math.max(0, subtotalCents - Math.max(0, descontoCents));

  const addToCart = (productId: string) => {
    const p = catalog.find((x) => x.id === productId);
    if (!p) return;
    const price = p.precoVendaCents > 0 ? p.precoVendaCents : p.valorLocacaoCents;
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.productId === p.id);
      if (idx >= 0) {
        return prev.map((item, i) => (i === idx ? { ...item, quantidade: item.quantidade + 1 } : item));
      }
      return [...prev, { productId: p.id, codigo: p.codigo, nome: p.nome, quantidade: 1, valorUnitarioCents: price, descontoCents: 0 }];
    });
  };

  // Atalhos de teclado do balcão
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'F2') {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === 'F4' && cart.length > 0) {
        e.preventDefault();
        setPayPart1Reais((totalCents / 100).toFixed(2));
        setPayOpen(true);
      } else if (e.key === 'F8') {
        e.preventDefault();
        setCart([]);
      } else if (e.key === 'F9' && cart.length > 0) {
        e.preventDefault();
        suspendSale(`Venda ${clienteNome}`, cart, clienteNome, descontoCents);
        setCart([]);
        onNotify('Venda suspensa com sucesso!', 'info');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [cart, clienteNome, descontoCents, onNotify, suspendSale, totalCents]);

  const pixBrCode = buildPixBrCodeWithCrc(company.chavePix, totalCents, 'ZINCPDV');

  const handleFinalizeSale = () => {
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
    <div className="w-full h-full flex flex-col gap-2.5 p-[1.15rem] min-h-0 overflow-hidden bg-[#F3F2FA]">
      {/* Topo do PDV */}
      <div className="flex items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-2xl bg-[#E7F8EE] border border-[#BBF7D0] flex items-center justify-center shrink-0">
            <ShoppingCart className="w-5 h-5 text-[#15803D]" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-[1.2rem] font-bold text-[#1E1B3A]">PDV · Vendas</h1>
              <ZincStatusTag
                label={register?.status === 'aberto' ? 'Caixa aberto' : 'Caixa fechado'}
                bg={register?.status === 'aberto' ? '#E7F8EE' : '#FEE2E2'}
                color={register?.status === 'aberto' ? '#15803D' : '#B91C1C'}
              />
            </div>
            <p className="text-[0.72rem] text-[#6B6A86]">
              Frente de caixa rápida · NFC-e não integra esta versão (use campo opcional de nota externa).
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <ZincButton size="sm" variant="secondary" onClick={() => setRentalBalanceOpen(true)}>
            <Banknote className="w-3.5 h-3.5" />
            Receber locação
          </ZincButton>
          <ZincButton size="sm" variant="secondary" onClick={() => setHistoryOpen(true)}>
            <RotateCcw className="w-3.5 h-3.5" />
            Histórico ({sales.length})
          </ZincButton>
          {register?.status === 'aberto' ? (
            <>
              <ZincButton size="sm" variant="secondary" onClick={() => setCashModal('mov')}>
                Sangria / Suprimento
              </ZincButton>
              <ZincButton size="sm" variant="secondary" onClick={() => {
                setCashAmountReais((computeExpectedRegisterCash() / 100).toFixed(2));
                setCashModal('fechar');
              }}>
                Fechar caixa
              </ZincButton>
            </>
          ) : (
            <ZincButton size="sm" variant="gold" onClick={() => { setCashAmountReais('200'); setCashModal('abrir'); }}>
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
              <Search className="w-4 h-4 text-[#8E8AAE] absolute left-3 top-1/2 -translate-y-1/2" />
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
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-[#DEDBF0] bg-[#FAF9FE] text-[0.82rem] focus:bg-white focus:border-[#5B2FD8] focus:outline-none"
              />
            </div>
            {suspended.length > 0 && (
              <ZincButton
                size="sm"
                variant="secondary"
                onClick={() => {
                  const s = removeSuspended(suspended[0].id);
                  if (s) {
                    setCart(s.itens);
                    setClienteNome(s.clienteNome);
                    setDescontoReais((s.descontoGeralCents / 100).toFixed(2));
                    onNotify('Venda retomada!', 'info');
                  }
                }}
              >
                <PlayCircle className="w-3.5 h-3.5" />
                Retomar ({suspended.length})
              </ZincButton>
            )}
          </div>

          <div className="flex-1 min-h-0 grid grid-cols-3 gap-2 overflow-auto content-start">
            {filteredProducts.map((p) => {
              const price = p.precoVendaCents > 0 ? p.precoVendaCents : p.valorLocacaoCents;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => addToCart(p.id)}
                  className="text-left p-2.5 rounded-xl border border-[#ECEAF7] bg-white hover:border-[#5B2FD8] hover:bg-[#FAF8FF] transition-all cursor-pointer flex flex-col justify-between gap-1"
                >
                  <div>
                    <p className="text-[0.65rem] text-[#8E8AAE] font-mono">{p.codigo} · Est.: {p.estoqueTotal}</p>
                    <p className="text-[0.79rem] font-bold text-[#1E1B3A] leading-tight line-clamp-2">{p.nome}</p>
                  </div>
                  <p className="text-[0.9rem] font-extrabold text-[#5B2FD8] zinc-tabular">{formatBRL(price)}</p>
                </button>
              );
            })}
          </div>
        </ZincCard>

        {/* Direita: Carrinho */}
        <ZincCard className="p-3.5 flex flex-col gap-2.5 min-h-0 overflow-hidden">
          <div className="flex items-center justify-between shrink-0">
            <h3 className="text-[0.9rem] font-bold text-[#1E1B3A]">Carrinho ({cart.reduce((s, i) => s + i.quantidade, 0)})</h3>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  if (!cart.length) return;
                  suspendSale(`Venda ${clienteNome}`, cart, clienteNome, descontoCents);
                  setCart([]);
                  onNotify('Venda suspensa!', 'info');
                }}
                className="p-1.5 rounded-lg text-[#6B6A86] hover:bg-[#F3F2FA] cursor-pointer"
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

          <div className="flex-1 min-h-0 overflow-auto divide-y divide-[#F3F2FA] border border-[#ECEAF7] rounded-xl">
            {cart.map((item) => (
              <div key={item.productId} className="p-2 flex items-center justify-between gap-2 text-[0.76rem]">
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-[#1E1B3A] truncate">{item.nome}</p>
                  <p className="text-[0.68rem] text-[#6B6A86] zinc-tabular">{formatBRL(item.valorUnitarioCents)}/un</p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      setCart((prev) =>
                        prev
                          .map((i) => (i.productId === item.productId ? { ...i, quantidade: i.quantidade - 1 } : i))
                          .filter((i) => i.quantidade > 0)
                      )
                    }
                    className="w-6 h-6 rounded border border-[#DEDBF0] flex items-center justify-center cursor-pointer"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <span className="w-6 text-center font-bold zinc-tabular">{item.quantidade}</span>
                  <button
                    type="button"
                    onClick={() => addToCart(item.productId)}
                    className="w-6 h-6 rounded border border-[#DEDBF0] flex items-center justify-center cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>
              </div>
            ))}
            {cart.length === 0 && (
              <div className="py-10 text-center text-[0.76rem] text-[#8E8AAE]">Clique em um produto à esquerda para iniciar.</div>
            )}
          </div>

          <div className="shrink-0 space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <ZincInput label="Cliente" value={clienteNome} onChange={(e) => setClienteNome(e.target.value)} />
              <ZincInput label="Desconto (R$)" value={descontoReais} onChange={(e) => setDescontoReais(e.target.value)} />
            </div>
            <div className="rounded-xl p-3 bg-[#1E1B3A] text-white flex items-center justify-between">
              <span className="text-[0.76rem] opacity-80">TOTAL A PAGAR</span>
              <span className="text-[1.45rem] font-extrabold text-[#F3D27A] zinc-tabular">{formatBRL(totalCents)}</span>
            </div>
            <ZincButton
              variant="gold"
              className="w-full"
              disabled={!cart.length}
              onClick={() => {
                setPayPart1Reais((totalCents / 100).toFixed(2));
                setPayOpen(true);
              }}
            >
              Finalizar venda (F4)
            </ZincButton>
          </div>
        </ZincCard>
      </div>

      {/* Barra de atalhos */}
      <div className="shrink-0 flex items-center justify-center gap-4 text-[0.69rem] text-[#6B6A86] bg-white rounded-xl border border-[#ECEAF7] py-1.5">
        <span><strong>F2</strong> Buscar</span>
        <span><strong>F4</strong> Finalizar</span>
        <span><strong>F8</strong> Limpar</span>
        <span><strong>F9</strong> Suspender</span>
        <span><strong>Enter</strong> Adicionar 1º item</span>
      </div>

      {/* Modal Abrir/Fechar/Movimentar Caixa */}
      <ZincModal
        open={Boolean(cashModal)}
        title={cashModal === 'abrir' ? 'Abrir caixa' : cashModal === 'fechar' ? 'Fechar caixa' : 'Sangria / Suprimento'}
        onClose={() => setCashModal(null)}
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
            <p className="text-[0.8rem] text-[#4B4968] bg-[#FAF9FE] p-2.5 rounded-lg border border-[#ECEAF7]">
              Dinheiro esperado em caixa: <strong>{formatBRL(computeExpectedRegisterCash())}</strong>
            </p>
          )}
          <ZincInput
            label={cashModal === 'fechar' ? 'Valor contado em dinheiro (R$)' : 'Valor (R$)'}
            value={cashAmountReais}
            onChange={(e) => setCashAmountReais(e.target.value)}
          />
          <div className="flex justify-end gap-2">
            <ZincButton variant="secondary" onClick={() => setCashModal(null)}>Cancelar</ZincButton>
            <ZincButton
              variant="gold"
              onClick={() => {
                const cents = Math.round((Number(cashAmountReais.replace(',', '.')) || 0) * 100);
                if (cashModal === 'abrir') {
                  openRegister(cents, actorName);
                  onNotify(`Caixa aberto com ${formatBRL(cents)}!`, 'success');
                } else if (cashModal === 'mov') {
                  addCashMovement(movKind, cents, movReason, actorName);
                  onNotify(`${movKind === 'sangria' ? 'Sangria' : 'Suprimento'} registrada!`, 'info');
                } else {
                  const res = closeRegister(cents);
                  if (res) onNotify(`Caixa fechado! Diferença: ${formatBRL(res.diffCents)}.`, res.diffCents === 0 ? 'success' : 'warning');
                }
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
            <input type="checkbox" checked={splitEnabled} onChange={(e) => setSplitEnabled(e.target.checked)} className="accent-[#5B2FD8]" />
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
            <div className="rounded-xl bg-[#FAF9FE] border border-[#ECEAF7] p-2.5 text-[0.65rem]">
              <p className="font-bold text-[#1E1B3A] mb-1">Pix BR Code com CRC-16 válido:</p>
              <p className="font-mono break-all text-[#4B4968]">{pixBrCode}</p>
            </div>
          )}

          <div className="flex justify-end gap-2">
            <ZincButton variant="secondary" onClick={() => setPayOpen(false)}>Cancelar</ZincButton>
            <ZincButton variant="gold" onClick={handleFinalizeSale}>Confirmar recebimento</ZincButton>
          </div>
        </div>
      </ZincModal>

      {/* Modal Cupom Não Fiscal 80mm */}
      <ZincModal open={Boolean(receiptSale)} title="Cupom NÃO FISCAL (80mm)" onClose={() => setReceiptSale(null)}>
        {receiptSale && (
          <div className="space-y-3">
            <div className="font-mono text-[0.72rem] bg-[#FAF9FE] border border-dashed border-[#C7C2E4] rounded-xl p-4 space-y-1">
              <p className="text-center font-bold">{company.nomeFantasia}</p>
              <p className="text-center text-[0.66rem]">{receiptSale.numero} · {receiptSale.dataHora}</p>
              <p className="border-t border-dashed border-[#C7C2E4] pt-1">Cliente: {receiptSale.clienteNome}</p>
              {receiptSale.itens.map((i) => (
                <div key={i.productId} className="flex justify-between">
                  <span>{i.quantidade}x {i.nome.slice(0, 22)}</span>
                  <span>{formatBRL(i.valorUnitarioCents * i.quantidade)}</span>
                </div>
              ))}
              <div className="border-t border-dashed border-[#C7C2E4] pt-1 flex justify-between font-bold">
                <span>TOTAL</span>
                <span>{formatBRL(receiptSale.totalCents)}</span>
              </div>
              <p className="text-center text-[0.64rem] pt-1">SEM VALOR FISCAL — DOCUMENTO DE CONFERÊNCIA</p>
            </div>
            <div className="flex justify-end gap-2 zinc-no-print">
              <ZincButton variant="secondary" onClick={() => window.print()}>
                <Printer className="w-3.5 h-3.5" />
                Imprimir
              </ZincButton>
              <ZincButton variant="gold" onClick={() => setReceiptSale(null)}>Concluir</ZincButton>
            </div>
          </div>
        )}
      </ZincModal>

      {/* Modal Histórico e Estorno */}
      <ZincModal open={historyOpen} title="Histórico de vendas e estornos" onClose={() => setHistoryOpen(false)}>
        <div className="divide-y divide-[#F3F2FA] max-h-[22rem] overflow-auto">
          {sales.map((s) => (
            <div key={s.id} className="py-2.5 flex items-center justify-between text-[0.76rem]">
              <div>
                <p className="font-bold text-[#1E1B3A]">{s.numero} · {s.clienteNome}</p>
                <p className="text-[0.68rem] text-[#6B6A86]">{s.dataHora} · {formatBRL(s.totalCents)} · {s.status}</p>
              </div>
              {s.status === 'concluida' && (
                <ZincButton
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    refundSale(s.id, 'Estorno no balcão', actorName);
                    onNotify(`Venda ${s.numero} estornada e estoque devolvido!`, 'warning');
                  }}
                >
                  Estornar
                </ZincButton>
              )}
            </div>
          ))}
          {sales.length === 0 && <p className="py-6 text-center text-[#8E8AAE] text-[0.78rem]">Nenhuma venda registrada neste turno.</p>}
        </div>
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
              <ZincButton
                variant="gold"
                onClick={() => {
                  const res = receiveRentalBalance(selectedRentalId, 'pix', actorName);
                  if (res.ok) {
                    onNotify('Saldo da locação quitado no PDV!', 'success');
                    setRentalBalanceOpen(false);
                  } else {
                    onNotify(res.error || 'Erro ao quitar', 'warning');
                  }
                }}
              >
                Quitar saldo via Pix
              </ZincButton>
            </>
          ) : (
            <p className="text-[0.8rem] text-[#6B6A86]">Nenhuma locação com saldo pendente no momento.</p>
          )}
        </div>
      </ZincModal>
    </div>
  );
};
