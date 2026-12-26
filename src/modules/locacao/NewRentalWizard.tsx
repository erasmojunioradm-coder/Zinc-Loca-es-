import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ExternalLink,
  Plus,
  ShieldAlert,
  Trash2,
  Zap,
} from 'lucide-react';
import {
  ZincButton,
  ZincCard,
  ZincInput,
  ZincSelect,
  ZincStatusTag,
} from '../../shared/ui';
import { addDaysLocal, todayLocal } from '../../shared/utils/dates';
import { formatBRL, parseBRLToCents } from '../../shared/utils/money';
import { generateId } from '../../shared/utils/codes';
import { useAccessStore } from '../acesso/accessStore';
import { useCatalogStore } from '../catalogo/catalogStore';
import { useKitsGalleryStore } from '../kits_galeria/kitsGalleryStore';
import { useStockStore } from '../estoque/stockStore';
import { useCustomersStore } from '../clientes/customersStore';
import { QuickCustomerModal } from '../clientes/QuickCustomerModal';
import { validateCouponForRental } from '../fidelizacao/loyaltyEngine';
import { useLoyaltyStore } from '../fidelizacao/loyaltyStore';
import { useAdvancedRentalsStore } from './advanced/advancedStore';
import {
  checkItemAvailabilityForRental,
  computeRentalBlockWindow,
  expandRentalDemandByProduct,
  rentalHasTextileItem,
  resolveRentalHygieneHours,
} from './rentalAvailabilityEngine';
import {
  computeQuantityLockInfo,
  computeRentalFinancials,
  computeSuggestedDepositCents,
} from './rentalPricing';
import {
  computeSuggestedReturnDate,
  useMaxDiscountPercent,
  useSensitivePermission,
  validateDiscount,
} from '../acesso/permissions';
import { isCurrentUserAdmin, useRentalsStore, validateRentalDates } from './rentalsStore';
import { PaymentPanelModal } from './PaymentPanelModal';
import type { PaymentEntry, RentalContract, RentalItemLine } from './types';

export interface ParsedAmountField {
  cents: number;
  invalid: boolean;
  error?: string;
}

export function parseNonNegativeAmount(text: string): ParsedAmountField {
  if (!text.trim()) return { cents: 0, invalid: false };
  const parsed = parseBRLToCents(text);
  if (parsed === null) {
    return { cents: 0, invalid: true, error: 'Informe um valor válido.' };
  }
  if (parsed < 0) {
    return { cents: 0, invalid: true, error: 'Não são permitidos valores negativos.' };
  }
  return { cents: parsed, invalid: false };
}

export function resolveInitialRentalStatus(
  statusPagamento: RentalContract['statusPagamento'],
  explicitConfirmWithoutSignal: boolean
): 'aguardando_sinal' | 'confirmada' {
  if (statusPagamento === 'pago' || statusPagamento === 'sinal_pago') {
    return 'confirmada';
  }
  return explicitConfirmWithoutSignal ? 'confirmada' : 'aguardando_sinal';
}

const STEPS = [
  '1. Cliente',
  '2. Evento e datas',
  '3. Itens e kits',
  '4. Valores',
  '5. Pagamento',
  '6. Revisão',
];

export const NewRentalWizard: React.FC<{
  actorName: string;
  quickCounterMode?: boolean;
  onFinished: (rental: RentalContract) => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ actorName, quickCounterMode = false, onFinished, onNotify }) => {
  const rentalRules = useAccessStore((s) => s.rentalRules);
  const currentUserId = useAccessStore((s) => s.currentUserId);
  const users = useAccessStore((s) => s.users);
  const customers = useCustomersStore((s) => s.customers);
  const catalogItems = useCatalogStore((s) => s.items);
  const kits = useKitsGalleryStore((s) => s.kits);
  const maintenanceOrders = useStockStore((s) => s.maintenanceOrders);
  const thirdPartyItems = useStockStore((s) => s.thirdPartyItems);
  const optionHolds = useAdvancedRentalsStore((s) => s.optionHolds);
  const rentals = useRentalsStore((s) => s.rentals);
  const createRental = useRentalsStore((s) => s.createRental);
  const isAdmin = useMemo(() => {
    void currentUserId;
    void users;
    return isCurrentUserAdmin();
  }, [currentUserId, users]);

  const activeCustomers = useMemo(() => customers.filter((c) => !c.anonimizado), [customers]);
  const activeProducts = useMemo(() => catalogItems.filter((i) => !i.excluidoEm), [catalogItems]);

  const [step, setStep] = useState(0);
  const [quickCliOpen, setQuickCliOpen] = useState(false);
  const [payModalOpen, setPayModalOpen] = useState(false);

  // Step 1: Cliente (exige escolha explícita)
  const [clienteId, setClienteId] = useState('');
  const selectedCustomer = activeCustomers.find((c) => c.id === clienteId) ?? null;

  // Step 2: Datas e evento (default hoje + dias configurados na regra)
  const today = todayLocal();
  const [eventoTipo, setEventoTipo] = useState(quickCounterMode ? 'Balcão rápido' : 'Casamento / Festa');
  const [convidados, setConvidados] = useState(80);
  const canAlterReturnDate = useSensitivePermission('alterarDevolucaoSugerida');
  const canReleaseWithoutSignal = useSensitivePermission('liberarRetiradaSemSinal');
  const canViewCostsAndProfit = useSensitivePermission('verCustosELucro');
  const maxDiscountPercent = useMaxDiscountPercent();

  const [dataRetirada, setDataRetirada] = useState(today);
  const initialEventDate = quickCounterMode ? today : addDaysLocal(today, 1);
  const [dataEvento, setDataEvento] = useState(initialEventDate);
  const [dataDevolucao, setDataDevolucao] = useState(() => {
    const suggested = computeSuggestedReturnDate(today, initialEventDate, rentalRules);
    if (!canAlterReturnDate && suggested) return suggested;
    return quickCounterMode
      ? suggested || addDaysLocal(today, 1)
      : suggested || addDaysLocal(today, 1 + rentalRules.devolucaoDiasPadrao);
  });
  const [janelaEntrega, setJanelaEntrega] = useState('09:00 às 12:00');
  const [localEvento, setLocalEvento] = useState('');
  const [enderecoEntrega, setEnderecoEntrega] = useState('');
  const [equipeResp, setEquipeResp] = useState(quickCounterMode ? 'Retirada no balcão' : 'Equipe padrão');

  // Step 3: Itens
  const [itemSearch, setItemSearch] = useState('');
  const [addQty, setAddQty] = useState(10);
  const [lines, setLines] = useState<RentalItemLine[]>([]);

  // Step 4: Valores (inicia frete vazio / R$ 0,00 em todos os modos)
  const [descontoText, setDescontoText] = useState('');
  const [freteText, setFreteText] = useState('');
  const [montagemText, setMontagemText] = useState('');
  const [urgenciaText, setUrgenciaText] = useState('');
  const [caucaoText, setCaucaoText] = useState('');
  const [caucaoManuallyEdited, setCaucaoManuallyEdited] = useState(false);
  const coupons = useLoyaltyStore((s) => s.coupons);
  const [couponInput, setCouponInput] = useState('');
  const [appliedCouponCode, setAppliedCouponCode] = useState<string | null>(null);
  const [couponFeedback, setCouponFeedback] = useState<{ ok: boolean; message: string } | null>(
    null
  );

  // Step 5: Pagamentos iniciais
  const [pendingPayments, setPendingPayments] = useState<Array<Omit<PaymentEntry, 'id'>>>([]);
  const [confirmWithoutSignal, setConfirmWithoutSignal] = useState(false);
  const [allowConflictOverride, setAllowConflictOverride] = useState(false);
  const [conflictReason, setConflictReason] = useState('');

  const dateError = useMemo(() => {
    if (!dataRetirada || !dataEvento || !dataDevolucao) {
      return 'Informe as datas de retirada, evento e devolução.';
    }
    return validateRentalDates(dataRetirada, dataEvento, dataDevolucao);
  }, [dataRetirada, dataEvento, dataDevolucao]);

  const descontoParsed = useMemo(() => parseNonNegativeAmount(descontoText), [descontoText]);
  const freteParsed = useMemo(() => parseNonNegativeAmount(freteText), [freteText]);
  const montagemParsed = useMemo(() => parseNonNegativeAmount(montagemText), [montagemText]);
  const urgenciaParsed = useMemo(() => parseNonNegativeAmount(urgenciaText), [urgenciaText]);
  const caucaoParsed = useMemo(() => parseNonNegativeAmount(caucaoText), [caucaoText]);



  const hasTextileItems = useMemo(
    () => rentalHasTextileItem(lines, catalogItems, kits),
    [lines, catalogItems, kits]
  );

  const effectiveHygieneHours = useMemo(
    () => resolveRentalHygieneHours(lines, catalogItems, kits, rentalRules),
    [lines, catalogItems, kits, rentalRules]
  );

  const blockWindow = useMemo(
    () =>
      computeRentalBlockWindow(
        dataRetirada,
        dataDevolucao,
        rentalRules.folgaPreparoHoras,
        effectiveHygieneHours
      ),
    [dataRetirada, dataDevolucao, rentalRules.folgaPreparoHoras, effectiveHygieneHours]
  );

  const valorPagoCents = useMemo(
    () => pendingPayments.filter((p) => p.objetivo !== 'caucao').reduce((s, p) => s + p.valorCents, 0),
    [pendingPayments]
  );

  const financials = useMemo(
    () =>
      computeRentalFinancials({
        itens: lines,
        descontoCents: descontoParsed.cents,
        freteCents: freteParsed.cents,
        montagemCents: montagemParsed.cents,
        taxaUrgenciaCents: urgenciaParsed.cents,
        caucaoCents: caucaoParsed.cents,
        sinalPercent: rentalRules.sinalPercentPadrao,
        valorPagoCents,
      }),
    [
      lines,
      descontoParsed.cents,
      freteParsed.cents,
      montagemParsed.cents,
      urgenciaParsed.cents,
      caucaoParsed.cents,
      rentalRules.sinalPercentPadrao,
      valorPagoCents,
    ]
  );

  const suggestedDepositCents = useMemo(
    () => computeSuggestedDepositCents(financials.totalCents, rentalRules),
    [financials.totalCents, rentalRules.caucaoAtiva, rentalRules.caucaoPercent]
  );

  React.useEffect(() => {
    if (caucaoManuallyEdited) return;
    if (!rentalRules.caucaoAtiva || suggestedDepositCents <= 0) {
      setCaucaoText('');
      return;
    }
    setCaucaoText((suggestedDepositCents / 100).toFixed(2).replace('.', ','));
  }, [caucaoManuallyEdited, rentalRules.caucaoAtiva, suggestedDepositCents]);

  React.useEffect(() => {
    if (!appliedCouponCode) return;
    const coupon = coupons.find((c) => c.codigo.trim().toUpperCase() === appliedCouponCode);
    if (!coupon) {
      setAppliedCouponCode(null);
      setDescontoText('');
      setCouponFeedback({ ok: false, message: 'Cupom removido (não encontrado).' });
      return;
    }
    const res = validateCouponForRental({
      coupon,
      rentalSubtotalCents: financials.subtotalCents,
      todayIso: todayLocal(),
    });
    if (!res.valid) {
      setAppliedCouponCode(null);
      setDescontoText('');
      setCouponFeedback({
        ok: false,
        message: `Cupom ${appliedCouponCode} removido: ${res.reason ?? 'inválido.'}`,
      });
      return;
    }
    const limitCheck = validateDiscount(res.discountCents, financials.subtotalCents);
    if (!limitCheck.ok) {
      setAppliedCouponCode(null);
      setDescontoText('');
      setCouponFeedback({
        ok: false,
        message: limitCheck.error ?? 'Cupom excede o limite de desconto do seu perfil.',
      });
      return;
    }
    const formatted = (res.discountCents / 100).toFixed(2).replace('.', ',');
    if (descontoText !== formatted) {
      setDescontoText(formatted);
    }
  }, [appliedCouponCode, coupons, financials.subtotalCents, descontoText]);

  const handleApplyCoupon = () => {
    const normalized = couponInput.trim().toUpperCase().replace(/\s+/g, '');
    if (!normalized) {
      setCouponFeedback({ ok: false, message: 'Digite um código de cupom.' });
      return;
    }
    if (financials.subtotalCents <= 0) {
      setCouponFeedback({ ok: false, message: 'Adicione itens antes de aplicar um cupom.' });
      return;
    }
    const coupon = coupons.find((c) => c.codigo.trim().toUpperCase() === normalized);
    if (!coupon) {
      setAppliedCouponCode(null);
      setCouponFeedback({ ok: false, message: `Cupom "${normalized}" não encontrado.` });
      return;
    }
    const res = validateCouponForRental({
      coupon,
      rentalSubtotalCents: financials.subtotalCents,
      todayIso: todayLocal(),
    });
    if (!res.valid) {
      setAppliedCouponCode(null);
      setCouponFeedback({ ok: false, message: res.reason ?? 'Cupom inválido.' });
      return;
    }
    const limitCheck = validateDiscount(res.discountCents, financials.subtotalCents);
    if (!limitCheck.ok) {
      setAppliedCouponCode(null);
      setCouponFeedback({
        ok: false,
        message: limitCheck.error ?? 'Cupom excede o limite de desconto do seu perfil.',
      });
      return;
    }
    setAppliedCouponCode(coupon.codigo.trim().toUpperCase());
    setDescontoText((res.discountCents / 100).toFixed(2).replace('.', ','));
    setCouponFeedback({
      ok: true,
      message: `Cupom ${coupon.codigo.trim().toUpperCase()} aplicado: -${formatBRL(res.discountCents)}.`,
    });
  };

  const handleClearCoupon = () => {
    setAppliedCouponCode(null);
    setCouponInput('');
    setDescontoText('');
    setCouponFeedback(null);
  };

  const discountCheck = useMemo(
    () => validateDiscount(descontoParsed.cents, financials.subtotalCents),
    [descontoParsed.cents, financials.subtotalCents]
  );

  const hasFinancialError =
    descontoParsed.invalid ||
    freteParsed.invalid ||
    montagemParsed.invalid ||
    urgenciaParsed.invalid ||
    caucaoParsed.invalid ||
    !discountCheck.ok;

  const statusPagamento: RentalContract['statusPagamento'] =
    financials.saldoCents === 0
      ? 'pago'
      : valorPagoCents >= financials.sinalSugeridoCents
      ? 'sinal_pago'
      : valorPagoCents > 0
      ? 'parcial'
      : 'pendente';

  const belowSignal = statusPagamento === 'pendente' || statusPagamento === 'parcial';
  const initialStatus = resolveInitialRentalStatus(statusPagamento, confirmWithoutSignal);

  // Conflict check for every product line and expanded kit component, summing repeated demand
  const { lineChecks, kitConflictComponentNames } = useMemo(() => {
    const map = new Map<string, ReturnType<typeof checkItemAvailabilityForRental>>();
    const compNames = new Map<string, string>();
    const totalRequestedByProduct = expandRentalDemandByProduct(lines, kits);
    const statusRank = { disponivel: 0, parcial: 1, indisponivel: 2 } as const;

    for (const line of lines) {
      if (line.tipo === 'produto') {
        const prod = catalogItems.find((c) => c.id === line.productId);
        if (!prod) continue;
        const consolidatedQty = totalRequestedByProduct.get(prod.id) ?? line.quantidade;
        map.set(
          line.id,
          checkItemAvailabilityForRental(
            prod,
            consolidatedQty,
            dataRetirada,
            dataDevolucao,
            catalogItems,
            rentals,
            maintenanceOrders,
            thirdPartyItems,
            {
              folgaPreparoHoras: rentalRules.folgaPreparoHoras,
              folgaHigienizacaoTextilHoras: rentalRules.folgaHigienizacaoTextilHoras,
              kits,
              optionHolds,
            }
          )
        );
        continue;
      }

      if (line.tipo === 'kit') {
        const kit = kits.find((k) => k.id === line.productId);
        if (!kit) continue;
        let worstReport: ReturnType<typeof checkItemAvailabilityForRental> | null = null;
        let worstCompName = '';
        const checkedCompIds = new Set<string>();
        for (const entry of kit.itens) {
          if (entry.quantidade <= 0 || checkedCompIds.has(entry.productId)) continue;
          checkedCompIds.add(entry.productId);
          const prod = catalogItems.find((c) => c.id === entry.productId);
          if (!prod || prod.tipo === 'servico') continue;
          const consolidatedQty =
            totalRequestedByProduct.get(prod.id) ?? entry.quantidade * line.quantidade;
          const report = checkItemAvailabilityForRental(
            prod,
            consolidatedQty,
            dataRetirada,
            dataDevolucao,
            catalogItems,
            rentals,
            maintenanceOrders,
            thirdPartyItems,
            {
              folgaPreparoHoras: rentalRules.folgaPreparoHoras,
              folgaHigienizacaoTextilHoras: rentalRules.folgaHigienizacaoTextilHoras,
              kits,
              optionHolds,
            }
          );
          if (
            !worstReport ||
            statusRank[report.status] > statusRank[worstReport.status] ||
            (report.status === worstReport.status &&
              report.availableQty - report.requestedQty <
                worstReport.availableQty - worstReport.requestedQty)
          ) {
            worstReport = report;
            worstCompName = prod.nome;
          }
        }
        if (worstReport) {
          map.set(line.id, worstReport);
          if (worstCompName) compNames.set(line.id, worstCompName);
        }
      }
    }
    return { lineChecks: map, kitConflictComponentNames: compNames };
  }, [lines, kits, catalogItems, dataRetirada, dataDevolucao, rentals, maintenanceOrders, thirdPartyItems, rentalRules.folgaPreparoHoras, rentalRules.folgaHigienizacaoTextilHoras, optionHolds]);

  const hasConflict = Array.from(lineChecks.values()).some((c) => c.status !== 'disponivel');
  const blockedByStockConflict = hasConflict && (!isAdmin || !allowConflictOverride);

  const catalogMatches = useMemo(() => {
    const q = itemSearch.trim().toLowerCase();
    return activeProducts
      .filter((p) => !q || `${p.nome} ${p.codigo}`.toLowerCase().includes(q))
      .slice(0, 5);
  }, [activeProducts, itemSearch]);

  const addProductLine = (productId: string, qty: number) => {
    const prod = activeProducts.find((p) => p.id === productId);
    if (!prod || qty <= 0) return;
    setLines((prev) => {
      const existing = prev.find((l) => l.productId === prod.id && l.tipo !== 'kit');
      if (existing) {
        return prev.map((l) => (l.id === existing.id ? { ...l, quantidade: l.quantidade + qty } : l));
      }
      return [
        ...prev,
        {
          id: `li-${generateId().slice(0, 6)}`,
          productId: prod.id,
          codigo: prod.codigo,
          nome: prod.nome,
          tipo: prod.tipo === 'servico' ? 'servico' : 'produto',
          quantidade: qty,
          valorUnitarioCents: prod.valorLocacaoCents,
          valorReposicaoCents: prod.valorReposicaoCents,
          checkedOutQty: 0,
          returnedOkQty: 0,
          returnedBrokenQty: 0,
          returnedLostQty: 0,
        },
      ];
    });
  };

  const handleAddKit = (kitId: string) => {
    const kit = kits.find((k) => k.id === kitId);
    if (!kit) return;
    setLines((prev) => [
      ...prev,
      {
        id: `li-${generateId().slice(0, 6)}`,
        productId: kit.id,
        codigo: kit.codigo,
        nome: `${kit.nome} (Kit)`,
        tipo: 'kit',
        quantidade: 1,
        valorUnitarioCents: kit.precoKitCents,
        valorReposicaoCents: 0,
        checkedOutQty: 0,
        returnedOkQty: 0,
        returnedBrokenQty: 0,
        returnedLostQty: 0,
      },
    ]);
    onNotify(`Kit "${kit.nome}" adicionado como 1 linha!`, 'success');
  };

  const handleSwapSimilar = (lineId: string, similarId: string) => {
    const sim = activeProducts.find((p) => p.id === similarId);
    if (!sim) return;
    let swapped = false;
    setLines((prev) =>
      prev.map((l) => {
        if (l.id !== lineId || l.tipo !== 'produto') return l;
        swapped = true;
        return {
          ...l,
          productId: sim.id,
          codigo: sim.codigo,
          nome: sim.nome,
          valorUnitarioCents: sim.valorLocacaoCents,
          valorReposicaoCents: sim.valorReposicaoCents,
        };
      })
    );
    if (swapped) {
      onNotify(`Substituído por "${sim.nome}"!`, 'success');
    }
  };

  const goToStep = (target: number) => {
    if (target > 0 && !selectedCustomer) {
      setStep(0);
      onNotify('Selecione ou cadastre um cliente antes de continuar.', 'warning');
      return;
    }
    if (target > 1 && dateError) {
      setStep(1);
      onNotify(dateError, 'warning');
      return;
    }
    if (target > 3 && hasFinancialError) {
      setStep(3);
      onNotify('Corrija os valores inválidos ou negativos antes de continuar.', 'warning');
      return;
    }
    setStep(Math.max(0, Math.min(STEPS.length - 1, target)));
  };

  const handleFinalize = () => {
    if (!selectedCustomer) {
      setStep(0);
      onNotify('Selecione ou cadastre um cliente.', 'warning');
      return;
    }
    if (dateError) {
      setStep(1);
      onNotify(dateError, 'warning');
      return;
    }
    if (lines.length === 0) {
      setStep(2);
      onNotify('Adicione pelo menos 1 produto, kit ou serviço.', 'warning');
      return;
    }
    if (hasFinancialError) {
      setStep(3);
      onNotify('Corrija os valores inválidos ou negativos antes de criar a locação.', 'warning');
      return;
    }
    if (valorPagoCents > financials.totalCents) {
      setStep(4);
      onNotify('O total pago não pode ultrapassar o valor total da locação.', 'warning');
      return;
    }
    if (blockedByStockConflict) {
      onNotify(
        isAdmin
          ? 'Há conflito de estoque no período. Marque a autorização de administrador ou ajuste os itens na etapa 3.'
          : 'Conflito de estoque detectado. Volte na etapa 3 para ajustar ou trocar por itens similares (apenas administrador pode autorizar exceção).',
        'warning'
      );
      return;
    }

    try {
      const created = createRental(
        {
          clienteId: selectedCustomer.id,
          clienteNome: selectedCustomer.nome,
          clienteTelefone: selectedCustomer.telefone,
          clienteDeRisco: selectedCustomer.clienteDeRisco,
          autorizadosResumo: selectedCustomer.autorizados.map((a) => a.nome).join(', '),
          eventoTipo,
          convidados,
          dataRetirada,
          horaRetirada: '09:00',
          dataEvento,
          horaEvento: '18:00',
          dataDevolucaoPrevista: dataDevolucao,
          horaDevolucao: '14:00',
          janelaEntrega,
          localEvento: localEvento || selectedCustomer.locaisFrequentes[0] || 'A definir',
          enderecoEntrega:
            enderecoEntrega ||
            (selectedCustomer.enderecos[0]
              ? `${selectedCustomer.enderecos[0].logradouro}, ${selectedCustomer.enderecos[0].numero}`
              : ''),
          equipeResponsavel: equipeResp,
          itens: lines,
          subtotalCents: financials.subtotalCents,
          descontoCents: descontoParsed.cents,
          cupomCodigo: appliedCouponCode ?? undefined,
          freteCents: freteParsed.cents,
          montagemCents: montagemParsed.cents,
          taxaUrgenciaCents: urgenciaParsed.cents,
          caucaoCents: caucaoParsed.cents,
          cobrancaDanosCents: 0,
          totalCents: financials.totalCents,
          sinalPercent: rentalRules.sinalPercentPadrao,
          sinalSugeridoCents: financials.sinalSugeridoCents,
          valorPagoCents,
          saldoCents: financials.saldoCents,
          vencimentoSaldo: dataRetirada,
          status: initialStatus,
          statusPagamento,
          contratoAssinado: false,
          pagamentos: pendingPayments.map((p) => ({ ...p, id: `pg-${generateId().slice(0, 8)}` })),
        },
        actorName,
        {
          allowStockConflict: hasConflict && isAdmin && allowConflictOverride,
          conflictReason,
          optionHolds,
        }
      );
      onNotify(`Locação ${created.numero} criada com sucesso!`, 'success');
      onFinished(created);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Não foi possível criar a locação.', 'warning');
    }
  };

  return (
    <div className="flex-1 min-h-0 grid grid-cols-[1.65fr_0.95fr] gap-3 overflow-hidden">
      {/* Esquerda: etapas do assistente */}
      <ZincCard className="p-4 flex flex-col gap-3 min-h-0 overflow-hidden">
        <div className="flex items-center gap-1.5 shrink-0 overflow-x-auto pb-1">
          {STEPS.map((label, idx) => (
            <button
              key={label}
              type="button"
              onClick={() => goToStep(idx)}
              className={`px-2.5 py-1.5 rounded-lg text-[0.72rem] font-bold whitespace-nowrap cursor-pointer transition-colors ${
                step === idx
                  ? 'bg-[#163BB8] text-white'
                  : idx < step
                  ? 'bg-[#E7F8EE] text-[#15803D]'
                  : 'bg-[#F1F5FC] text-[#526082]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto pr-1">
          {step === 0 && (
            <div className="flex flex-col gap-3">
              <div className="flex items-end gap-2">
                <div className="flex-1">
                  <ZincSelect
                    label="Selecionar cliente"
                    value={clienteId}
                    onChange={(e) => setClienteId(e.target.value)}
                    options={[
                      { value: '', label: 'Selecione um cliente...' },
                      ...activeCustomers.map((c) => ({
                        value: c.id,
                        label: `${c.codigo} · ${c.nome} (${c.telefone})`,
                      })),
                    ]}
                  />
                </div>
                <ZincButton size="sm" variant="gold" onClick={() => setQuickCliOpen(true)}>
                  <Zap className="w-3.5 h-3.5" />
                  Rápido
                </ZincButton>
              </div>
              {selectedCustomer && (
                <div className="p-3.5 rounded-xl bg-[#F5F8FE] border border-[#DCE3F2] text-[0.78rem] space-y-1">
                  <p className="font-bold text-[#0E1A3B] flex items-center gap-2">
                    {selectedCustomer.nome}
                    {selectedCustomer.clienteDeRisco && (
                      <span className="inline-flex items-center gap-1 text-[0.68rem] px-2 py-0.5 rounded bg-[#FEE2E2] text-[#B91C1C]">
                        <ShieldAlert className="w-3 h-3" /> Atenção interna
                      </span>
                    )}
                  </p>
                  <p className="text-[#2E3D66]">
                    WhatsApp: {selectedCustomer.telefone} · Doc: {selectedCustomer.documento || 'Não informado'}
                  </p>
                  <p className="text-[#526082] text-[0.72rem]">
                    Autorizados a retirar:{' '}
                    <strong>
                      {selectedCustomer.autorizados.map((a) => a.nome).join(', ') || 'Somente titular'}
                    </strong>
                  </p>
                </div>
              )}
            </div>
          )}

          {step === 1 && (
            <div className="grid grid-cols-3 gap-3">
              <ZincInput label="Tipo de evento" value={eventoTipo} onChange={(e) => setEventoTipo(e.target.value)} />
              <ZincInput label="Convidados" type="number" value={convidados} onChange={(e) => setConvidados(Number(e.target.value))} />
              <ZincInput label="Equipe / motorista" value={equipeResp} onChange={(e) => setEquipeResp(e.target.value)} />

              <ZincInput
                label="Retirada / entrega"
                type="date"
                value={dataRetirada}
                onChange={(e) => {
                  const nextPickup = e.target.value;
                  setDataRetirada(nextPickup);
                  if (!canAlterReturnDate && nextPickup) {
                    const suggested = computeSuggestedReturnDate(
                      nextPickup,
                      dataEvento,
                      rentalRules
                    );
                    if (suggested) setDataDevolucao(suggested);
                  }
                }}
              />
              <ZincInput
                label="Data do evento"
                type="date"
                min={dataRetirada || undefined}
                value={dataEvento}
                onChange={(e) => {
                  const nextEvent = e.target.value;
                  setDataEvento(nextEvent);
                  if (nextEvent) {
                    const suggested = computeSuggestedReturnDate(
                      dataRetirada,
                      nextEvent,
                      rentalRules
                    );
                    if (suggested) setDataDevolucao(suggested);
                  }
                }}
              />
              <ZincInput
                label="Devolução prevista (sugerida)"
                type="date"
                disabled={!canAlterReturnDate}
                min={(dataEvento && dataEvento >= dataRetirada ? dataEvento : dataRetirada) || undefined}
                value={dataDevolucao}
                onChange={(e) => setDataDevolucao(e.target.value)}
              />
              {!canAlterReturnDate && (
                <p className="col-span-3 text-[0.68rem] text-[#526082] italic">
                  Data de devolução calculada automaticamente pelas regras da empresa. Apenas Gerente ou Admin podem alterar.
                </p>
              )}

              {dateError ? (
                <div
                  role="alert"
                  className="col-span-3 p-2.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[0.75rem] text-[#991B1B] flex items-center gap-2"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0 text-[#B91C1C]" />
                  <span>{dateError}</span>
                </div>
              ) : (
                <div className="col-span-3 space-y-1.5">
                  <div className="p-2.5 rounded-xl bg-[#E8EEFC]/60 border border-[#CFDCF8] text-[0.75rem] text-[#3F1F9E]">
                    O estoque ficará bloqueado por <strong>{blockWindow.blockedDays} dia(s)</strong> (de{' '}
                    {blockWindow.blockStart.split('-').reverse().join('/')} até{' '}
                    {blockWindow.blockEnd.split('-').reverse().join('/')}, incluindo folgas de preparo e{' '}
                    {hasTextileItems
                      ? `higienização têxtil de ${effectiveHygieneHours}h`
                      : `higienização de ${effectiveHygieneHours}h`}
                    ).
                  </div>
                  {(() => {
                    const lockInfo = computeQuantityLockInfo(
                      dataEvento,
                      rentalRules.fechamentoQuantidadesDias
                    );
                    if (!lockInfo) return null;
                    const deadlineBr = lockInfo.deadlineIso.split('-').reverse().join('/');
                    const toneClass =
                      lockInfo.state === 'vencida'
                        ? 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
                        : lockInfo.state === 'urgente'
                          ? 'bg-[#FEF3C7] border-[#FDE68A] text-[#92400E]'
                          : 'bg-[#F5F8FE] border-[#DCE3F2] text-[#2E3D66]';
                    const statusText =
                      lockInfo.state === 'vencida'
                        ? 'Prazo já ultrapassado (aviso apenas).'
                        : lockInfo.state === 'urgente'
                          ? `Atenção: falta(m) ${lockInfo.daysRemaining} dia(s).`
                          : `Faltam ${lockInfo.daysRemaining} dia(s).`;
                    return (
                      <div className={`px-2.5 py-1.5 rounded-xl border text-[0.72rem] ${toneClass}`}>
                        Fechamento de quantidades sugerido até <strong>{deadlineBr}</strong> ({rentalRules.fechamentoQuantidadesDias}d antes do evento) · {statusText}
                      </div>
                    );
                  })()}
                </div>
              )}

              <ZincInput label="Janela entrega" value={janelaEntrega} onChange={(e) => setJanelaEntrega(e.target.value)} />
              <div className="col-span-2">
                <ZincInput label="Local do evento" placeholder="Ex.: Chácara Bela Vista" value={localEvento} onChange={(e) => setLocalEvento(e.target.value)} />
              </div>
              <div className="col-span-3 flex items-end gap-2">
                <div className="flex-1">
                  <ZincInput label="Endereço de entrega" placeholder="Rua, número, bairro..." value={enderecoEntrega} onChange={(e) => setEnderecoEntrega(e.target.value)} />
                </div>
                {enderecoEntrega && (
                  <a
                    href={`https://maps.google.com/?q=${encodeURIComponent(enderecoEntrega)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-[#CED8EC] bg-white text-[0.74rem] font-semibold text-[#1D4ED8]"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Abrir mapa
                  </a>
                )}
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="flex flex-col gap-3">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={itemSearch}
                  onChange={(e) => setItemSearch(e.target.value)}
                  placeholder="Buscar produto ou serviço..."
                  className="flex-1 rounded-lg border border-[#CED8EC] bg-[#F5F8FE] px-3 py-1.5 text-[0.78rem]"
                />
                <input
                  type="number"
                  min={1}
                  value={addQty}
                  onChange={(e) => setAddQty(Math.max(1, Math.floor(Number(e.target.value) || 1)))}
                  className="w-16 rounded-lg border border-[#CED8EC] bg-white px-2 py-1.5 text-[0.78rem] text-center"
                />
                <select
                  defaultValue=""
                  onChange={(e) => {
                    if (!e.target.value) return;
                    handleAddKit(e.target.value);
                    e.target.value = '';
                  }}
                  className="rounded-lg border border-[#F5D67B] bg-[#FEF9EC] px-2.5 py-1.5 text-[0.74rem] font-semibold text-[#7A5410]"
                >
                  <option value="">+ Adicionar Kit...</option>
                  {kits.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.nome} ({formatBRL(k.precoKitCents)})
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {catalogMatches.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => addProductLine(p.id, p.tipo === 'servico' ? 1 : addQty)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-[#CED8EC] bg-white hover:border-[#163BB8] text-[0.72rem] font-semibold text-[#0E1A3B] cursor-pointer"
                  >
                    <Plus className="w-3 h-3 text-[#163BB8]" />
                    {p.nome} · {formatBRL(p.valorLocacaoCents)}
                  </button>
                ))}
              </div>

              <div className="rounded-xl border border-[#DCE3F2] divide-y divide-[#F1F5FC]">
                {lines.length === 0 ? (
                  <p className="p-6 text-center text-[0.76rem] text-[#7C88A8]">
                    Clique nos itens acima para montar a locação.
                  </p>
                ) : (
                  lines.map((line) => {
                    const check = lineChecks.get(line.id);
                    return (
                      <div key={line.id} className="p-2.5 flex flex-col gap-1.5">
                        <div className="flex items-center justify-between gap-2 text-[0.78rem]">
                          <div className="min-w-0 flex-1">
                            <p className="font-bold text-[#0E1A3B] truncate">
                              {line.codigo} · {line.nome}
                            </p>
                            <p className="text-[0.68rem] text-[#526082] zinc-tabular">
                              Valor único: {formatBRL(line.valorUnitarioCents)} × {line.quantidade} ={' '}
                              <strong>{formatBRL(line.valorUnitarioCents * line.quantidade)}</strong>
                            </p>
                          </div>
                          {check && (
                            <ZincStatusTag
                              label={
                                check.status === 'disponivel'
                                  ? `${check.availableQty} livres`
                                  : check.status === 'parcial'
                                  ? `Só ${check.availableQty} livre(s)`
                                  : 'Indisponível'
                              }
                              bg={
                                check.status === 'disponivel'
                                  ? '#E7F8EE'
                                  : check.status === 'parcial'
                                  ? '#FEF3C7'
                                  : '#FEE2E2'
                              }
                              color={
                                check.status === 'disponivel'
                                  ? '#15803D'
                                  : check.status === 'parcial'
                                  ? '#B45309'
                                  : '#B91C1C'
                              }
                            />
                          )}
                          <input
                            type="number"
                            min={1}
                            value={line.quantidade}
                            onChange={(e) =>
                              setLines((prev) =>
                                prev.map((l) =>
                                  l.id === line.id
                                    ? {
                                        ...l,
                                        quantidade: Math.max(1, Math.floor(Number(e.target.value) || 1)),
                                      }
                                    : l
                                )
                              )
                            }
                            className="w-16 text-center rounded border border-[#CED8EC] px-1.5 py-0.5 text-[0.76rem]"
                          />
                          <button
                            type="button"
                            onClick={() => setLines((prev) => prev.filter((l) => l.id !== line.id))}
                            className="text-[#7C88A8] hover:text-[#DC2626] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        {check && check.status !== 'disponivel' && (
                          <div className="p-2 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[0.7rem] text-[#991B1B] flex flex-wrap items-center justify-between gap-2">
                            <span>
                              <AlertTriangle className="w-3 h-3 inline mr-1" />
                              {line.tipo === 'kit' && kitConflictComponentNames.get(line.id)
                                ? `Peça em falta no kit (${kitConflictComponentNames.get(line.id)}): `
                                : 'Conflito com: '}
                              {check.conflicts.map((c) => `${c.contratoNumero} (${c.quantidade}un)`).join(', ') || 'manutenção/estoque'}
                            </span>
                            {line.tipo === 'produto' && check.suggestedSimilars[0] && (
                              <button
                                type="button"
                                onClick={() => handleSwapSimilar(line.id, check.suggestedSimilars[0].id)}
                                className="px-2 py-0.5 rounded bg-[#163BB8] text-white font-semibold cursor-pointer"
                              >
                                Trocar por {check.suggestedSimilars[0].nome}
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="grid grid-cols-3 gap-3">
              <div>
                <ZincInput
                  label="Desconto (R$)"
                  placeholder="0,00"
                  value={descontoText}
                  onChange={(e) => {
                    if (appliedCouponCode) {
                      setAppliedCouponCode(null);
                      setCouponFeedback(null);
                    }
                    setDescontoText(e.target.value);
                  }}
                />
                <p className="text-[0.66rem] text-[#526082] mt-0.5">
                  Máx. permitido: {maxDiscountPercent}% ({formatBRL(Math.round((financials.subtotalCents * maxDiscountPercent) / 100))})
                </p>
                {descontoParsed.error && <p className="text-[0.68rem] text-[#B91C1C] mt-1">{descontoParsed.error}</p>}
                {!discountCheck.ok && <p className="text-[0.68rem] text-[#B91C1C] font-semibold mt-1">{discountCheck.error}</p>}
              </div>
              <div>
                <ZincInput label="Frete / entrega (R$)" placeholder="0,00" value={freteText} onChange={(e) => setFreteText(e.target.value)} />
                {freteParsed.error && <p className="text-[0.68rem] text-[#B91C1C] mt-1">{freteParsed.error}</p>}
              </div>
              <div>
                <ZincInput label="Montagem / desmontagem (R$)" placeholder="0,00" value={montagemText} onChange={(e) => setMontagemText(e.target.value)} />
                {montagemParsed.error && <p className="text-[0.68rem] text-[#B91C1C] mt-1">{montagemParsed.error}</p>}
              </div>
              <div>
                <ZincInput label="Taxa urgência / horário (R$)" placeholder="0,00" value={urgenciaText} onChange={(e) => setUrgenciaText(e.target.value)} />
                {urgenciaParsed.error && <p className="text-[0.68rem] text-[#B91C1C] mt-1">{urgenciaParsed.error}</p>}
              </div>
              <div>
                <ZincInput
                  label="Caução / garantia (R$)"
                  placeholder="0,00"
                  value={caucaoText}
                  onChange={(e) => {
                    setCaucaoManuallyEdited(true);
                    setCaucaoText(e.target.value);
                  }}
                />
                {rentalRules.caucaoAtiva ? (
                  <p className="text-[0.66rem] text-[#526082] mt-0.5 flex items-center justify-between gap-2">
                    <span>
                      Sugestão ({rentalRules.caucaoPercent}%): {formatBRL(suggestedDepositCents)}
                    </span>
                    {caucaoManuallyEdited && suggestedDepositCents > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setCaucaoManuallyEdited(false);
                          setCaucaoText((suggestedDepositCents / 100).toFixed(2).replace('.', ','));
                        }}
                        className="text-[#163BB8] font-semibold hover:underline cursor-pointer"
                      >
                        Aplicar
                      </button>
                    )}
                  </p>
                ) : (
                  <p className="text-[0.66rem] text-[#7C88A8] mt-0.5">
                    Caução automática desativada nas regras (opcional).
                  </p>
                )}
                {caucaoParsed.error && <p className="text-[0.68rem] text-[#B91C1C] mt-1">{caucaoParsed.error}</p>}
              </div>
              {canViewCostsAndProfit ? (
                <div className="p-3 rounded-xl bg-[#E7F8EE] border border-[#BBF7D0]">
                  <p className="text-[0.68rem] font-semibold text-[#15803D]">Lucro estimado (Admin)</p>
                  <p className="text-[1rem] font-extrabold text-[#15803D] zinc-tabular">
                    {formatBRL(financials.estimatedProfitCents)}
                  </p>
                </div>
              ) : (
                <div className="p-3 rounded-xl bg-[#F5F8FE] border border-[#DCE3F2]">
                  <p className="text-[0.68rem] font-semibold text-[#526082]">Lucro estimado</p>
                  <p className="text-[0.85rem] font-bold text-[#7C88A8]">Acesso restrito</p>
                </div>
              )}

              <div className="col-span-3 p-3 rounded-xl bg-[#F5F8FE] border border-[#DCE3F2] flex flex-col gap-2">
                <div className="flex flex-wrap items-end gap-2">
                  <div className="flex-1 min-w-[200px]">
                    <ZincInput
                      label="Cupom promocional (opcional)"
                      placeholder="Ex.: RETORNO50"
                      value={couponInput}
                      onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleApplyCoupon();
                        }
                      }}
                    />
                  </div>
                  <ZincButton
                    size="sm"
                    variant="secondary"
                    onClick={handleApplyCoupon}
                  >
                    Aplicar cupom
                  </ZincButton>
                  {appliedCouponCode && (
                    <ZincButton
                      size="sm"
                      variant="ghost"
                      onClick={handleClearCoupon}
                    >
                      Remover
                    </ZincButton>
                  )}
                </div>
                {couponFeedback && (
                  <p
                    className={`text-[0.72rem] font-semibold ${
                      couponFeedback.ok ? 'text-[#15803D]' : 'text-[#B91C1C]'
                    }`}
                  >
                    {couponFeedback.message}
                  </p>
                )}
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="flex flex-col gap-3">
              <div className="p-3.5 rounded-xl bg-[#F5F8FE] border border-[#DCE3F2] flex items-center justify-between">
                <div>
                  <p className="text-[0.76rem] font-bold text-[#0E1A3B]">
                    Sinal sugerido ({rentalRules.sinalPercentPadrao}%): {formatBRL(financials.sinalSugeridoCents)}
                  </p>
                  <p className="text-[0.72rem] text-[#526082]">
                    Você pode receber agora (Pix, Dinheiro, Cartão ou Dividido) ou registrar &quot;pagar depois&quot;.
                  </p>
                </div>
                <ZincButton size="sm" onClick={() => setPayModalOpen(true)}>
                  Receber pagamento
                </ZincButton>
              </div>

              <div className="rounded-xl border border-[#DCE3F2] divide-y divide-[#F1F5FC]">
                {pendingPayments.length === 0 ? (
                  <p className="p-5 text-center text-[0.76rem] text-[#7C88A8]">
                    Nenhum pagamento lançado agora — contrato ficará como <strong>{initialStatus === 'confirmada' ? 'Confirmada (autorizada sem sinal)' : 'Aguardando sinal'}</strong>.
                  </p>
                ) : (
                  pendingPayments.map((p, idx) => (
                    <div key={idx} className="px-3.5 py-2 flex items-center justify-between text-[0.78rem]">
                      <span className="font-semibold uppercase text-[#0E1A3B]">
                        {p.objetivo} · {p.metodo}
                      </span>
                      <span className="font-bold text-[#15803D] zinc-tabular">
                        {formatBRL(p.valorCents)}
                      </span>
                    </div>
                  ))
                )}
              </div>

              {belowSignal && (
                <div className="p-3 rounded-xl bg-[#FEF3C7] border border-[#FCD34D] text-[0.74rem] text-[#92400E]">
                  <label className={`flex items-start gap-2 ${canReleaseWithoutSignal ? 'cursor-pointer' : 'opacity-60 cursor-not-allowed'}`}>
                    <input
                      type="checkbox"
                      disabled={!canReleaseWithoutSignal}
                      checked={confirmWithoutSignal}
                      onChange={(e) => setConfirmWithoutSignal(e.target.checked)}
                      className="mt-0.5 accent-[#163BB8]"
                    />
                    <span>
                      {statusPagamento === 'parcial'
                        ? `O valor lançado (${formatBRL(valorPagoCents)}) está abaixo do sinal sugerido (${formatBRL(financials.sinalSugeridoCents)}). Autorizo confirmar esta locação mesmo assim.`
                        : 'Autorizo confirmar esta locação mesmo sem receber o sinal agora.'}
                    </span>
                  </label>
                  {!canReleaseWithoutSignal && (
                    <p className="text-[0.68rem] text-[#B91C1C] font-semibold mt-1">
                      Ação bloqueada: seu perfil não possui autorização para confirmar locações sem sinal (exige Gerente ou Admin).
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          {step === 5 && (
            <div className="space-y-3 text-[0.8rem]">
              <div className="p-3.5 rounded-xl bg-[#E7F8EE] border border-[#BBF7D0] text-[#14532D] flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 shrink-0" />
                Tudo pronto! Ao criar, o contrato ficará com status{' '}
                <strong>{initialStatus === 'confirmada' ? 'Confirmada' : 'Aguardando sinal'}</strong>{' '}
                e disponível para assinatura eletrônica na aba <strong>Em andamento</strong>.
              </div>
              {belowSignal && (
                <div className="p-3 rounded-xl bg-[#FEF3C7] border border-[#FCD34D] text-[0.74rem] text-[#92400E]">
                  <label className={`flex items-start gap-2 ${canReleaseWithoutSignal ? 'cursor-pointer' : 'opacity-60 cursor-not-allowed'}`}>
                    <input
                      type="checkbox"
                      disabled={!canReleaseWithoutSignal}
                      checked={confirmWithoutSignal}
                      onChange={(e) => setConfirmWithoutSignal(e.target.checked)}
                      className="mt-0.5 accent-[#163BB8]"
                    />
                    <span>
                      Autorizo confirmar esta locação mesmo sem atingir o sinal sugerido ({formatBRL(financials.sinalSugeridoCents)}).
                    </span>
                  </label>
                  {!canReleaseWithoutSignal && (
                    <p className="text-[0.68rem] text-[#B91C1C] font-semibold mt-1">
                      Ação bloqueada: apenas Gerente e Admin podem autorizar confirmação sem sinal.
                    </p>
                  )}
                </div>
              )}
              {hasConflict && (
                <div className="p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-[0.75rem] space-y-2">
                  <p className="font-bold flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 shrink-0 text-[#B91C1C]" />
                    Conflito de estoque no período selecionado
                  </p>
                  {isAdmin ? (
                    <>
                      <p>
                        Você pode voltar na etapa 3 para trocar por itens similares ou autorizar uma exceção como Administrador (fica registrada na auditoria e no histórico).
                      </p>
                      <label className="flex items-start gap-2 cursor-pointer font-semibold text-[#7F1D1D]">
                        <input
                          type="checkbox"
                          checked={allowConflictOverride}
                          onChange={(e) => setAllowConflictOverride(e.target.checked)}
                          className="mt-0.5 accent-[#B91C1C]"
                        />
                        <span>Autorizar exceção de conflito de estoque (Administrador)</span>
                      </label>
                      {allowConflictOverride && (
                        <input
                          type="text"
                          value={conflictReason}
                          onChange={(e) => setConflictReason(e.target.value)}
                          placeholder="Motivo da exceção (ex.: sublocação combinada com parceiro)"
                          className="w-full rounded-lg border border-[#FCA5A5] bg-white px-2.5 py-1.5 text-[0.74rem] text-[#0E1A3B]"
                        />
                      )}
                    </>
                  ) : (
                    <p>
                      Não é possível concluir a locação com falta de estoque. Volte na etapa 3 para reduzir quantidades ou substituir por similares. Apenas o Administrador pode autorizar exceção.
                    </p>
                  )}
                </div>
              )}
              <p className="text-[#2E3D66]">
                Cliente: <strong>{selectedCustomer?.nome}</strong> · Período:{' '}
                <strong>{dataRetirada.split('-').reverse().join('/')}</strong> até{' '}
                <strong>{dataDevolucao.split('-').reverse().join('/')}</strong> · {lines.length} item(ns).
              </p>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between pt-3 border-t border-[#DCE3F2] shrink-0">
          <ZincButton
            size="sm"
            variant="secondary"
            disabled={step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Anterior
          </ZincButton>
          {step < STEPS.length - 1 ? (
            <ZincButton size="sm" onClick={() => goToStep(step + 1)}>
              Próxima etapa
              <ArrowRight className="w-3.5 h-3.5" />
            </ZincButton>
          ) : (
            <ZincButton
              size="sm"
              variant="gold"
              disabled={blockedByStockConflict}
              onClick={handleFinalize}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Criar locação
            </ZincButton>
          )}
        </div>
      </ZincCard>

      {/* Direita: Resumo fixo em tempo real */}
      <ZincCard className="p-4 flex flex-col gap-3 bg-white text-[#0E1A3B] border-[#DCE3F2]">
        <div className="border-b border-[#DCE3F2] pb-2.5">
          <p className="text-[0.68rem] uppercase tracking-wider text-[#163BB8] font-bold">
            Resumo da locação (valor único)
          </p>
          <p className="text-[0.95rem] font-bold text-[#0E1A3B] truncate mt-0.5">
            {selectedCustomer?.nome ?? 'Nenhum cliente'}
          </p>
          <p className="text-[0.72rem] text-[#475569] zinc-tabular">
            {dataRetirada.split('-').reverse().join('/')} → {dataDevolucao.split('-').reverse().join('/')} ({blockWindow.blockedDays}d bloqueio)
          </p>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto space-y-1.5 text-[0.76rem]">
          {lines.map((l) => (
            <div key={l.id} className="flex items-center justify-between text-[#0E1A3B]">
              <span className="truncate pr-2 font-medium">
                {l.quantidade}× {l.nome}
              </span>
              <span className="zinc-tabular font-semibold shrink-0">{formatBRL(l.valorUnitarioCents * l.quantidade)}</span>
            </div>
          ))}
          {lines.length === 0 && <p className="text-[#64748B] italic">Sem itens adicionados ainda.</p>}
        </div>

        <div className="border-t border-[#DCE3F2] pt-3 space-y-1.5 text-[0.78rem]">
          <div className="flex justify-between text-[#475569]">
            <span>Subtotal</span>
            <span className="zinc-tabular font-semibold text-[#0E1A3B]">{formatBRL(financials.subtotalCents)}</span>
          </div>
          {freteParsed.cents > 0 && (
            <div className="flex justify-between text-[#475569]">
              <span>Frete</span>
              <span className="zinc-tabular font-semibold text-[#0E1A3B]">{formatBRL(freteParsed.cents)}</span>
            </div>
          )}
          {descontoParsed.cents > 0 && (
            <div className="flex justify-between font-bold text-[#15803D]">
              <span>Desconto</span>
              <span className="zinc-tabular">- {formatBRL(descontoParsed.cents)}</span>
            </div>
          )}
          <div className="flex justify-between text-[1.15rem] font-extrabold text-[#B45309] pt-2 border-t border-[#DCE3F2]">
            <span>TOTAL</span>
            <span className="zinc-tabular">{formatBRL(financials.totalCents)}</span>
          </div>
          <div className="flex justify-between text-[0.76rem] text-[#334155]">
            <span className="font-medium">Pago agora</span>
            <span className="zinc-tabular font-bold text-[#15803D]">{formatBRL(valorPagoCents)}</span>
          </div>
          <div className="flex justify-between text-[0.78rem] font-bold text-[#0E1A3B]">
            <span>Saldo a receber</span>
            <span className="zinc-tabular text-[#163BB8]">{formatBRL(financials.saldoCents)}</span>
          </div>
        </div>
      </ZincCard>

      <QuickCustomerModal
        open={quickCliOpen}
        onClose={() => setQuickCliOpen(false)}
        onCreated={(c) => setClienteId(c.id)}
        onNotify={onNotify}
      />

      <PaymentPanelModal
        key={`pay-${payModalOpen}-${financials.saldoCents}`}
        open={payModalOpen}
        referenceCode="NOVA-LOC"
        suggestedAmountCents={Math.min(financials.sinalSugeridoCents, financials.saldoCents)}
        maxAmountCents={financials.saldoCents}
        caucaoSuggestedCents={caucaoParsed.cents}
        onClose={() => setPayModalOpen(false)}
        onConfirm={(entries) => {
          setPendingPayments((prev) => [...prev, ...entries]);
          onNotify('Pagamento incluído na locação!', 'success');
        }}
        onNotify={onNotify}
      />
    </div>
  );
};
