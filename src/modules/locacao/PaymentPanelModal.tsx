import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, Copy, CreditCard } from 'lucide-react';
import {
  ZincButton,
  ZincInput,
  ZincModal,
  ZincSelect,
} from '../../shared/ui';
import { PixQrCodeSvg } from '../../shared/ui/PixQrCodeSvg';
import { DEFAULT_COMPANY_DISPLAY_NAME } from '../../config/brand.config';
import { todayLocal } from '../../shared/utils/dates';
import { formatBRL, parseBRLToCents } from '../../shared/utils/money';
import { buildPixBrCodeResult } from '../../shared/utils/pix';
import { useAccessStore } from '../acesso/accessStore';
import { PixKeysManagerModal } from '../acesso/PixKeysManagerModal';
import { computeCardNetCents } from './rentalPricing';
import type { PaymentEntry, PaymentMethod } from './types';

export const SINGLE_PAYMENT_METHODS: Array<{
  value: Exclude<PaymentMethod, 'dividido'>;
  label: string;
}> = [
  { value: 'pix', label: 'Pix' },
  { value: 'dinheiro', label: 'Dinheiro' },
  { value: 'debito', label: 'Cartão de débito' },
  { value: 'credito', label: 'Cartão de crédito' },
  { value: 'transferencia', label: 'Transferência' },
  { value: 'credito_cliente', label: 'Crédito do cliente' },
];

export interface PaymentValidationInput {
  referenceCode: string;
  today: string;
  objetivo: 'sinal' | 'total' | 'saldo' | 'caucao';
  metodo: PaymentMethod;
  firstMetodo: Exclude<PaymentMethod, 'dividido'>;
  secondMetodo: Exclude<PaymentMethod, 'dividido'>;
  valorText: string;
  secondValorText?: string;
  recebidoCashText?: string;
  parcelas?: number;
  taxaCard?: number;
  maxAmountCents?: number;
}

export type PaymentValidationResult =
  | { ok: false; error: string }
  | { ok: true; entries: Array<Omit<PaymentEntry, 'id'>>; totalCents: number };

export function validateAndBuildPaymentEntries(
  input: PaymentValidationInput
): PaymentValidationResult {
  const parsedFirst = parseBRLToCents(input.valorText);
  if (parsedFirst === null) {
    return { ok: false, error: 'Informe um valor válido para registrar o pagamento.' };
  }
  if (parsedFirst < 0) {
    return { ok: false, error: 'Não são permitidos valores negativos no pagamento.' };
  }
  if (parsedFirst === 0) {
    return { ok: false, error: 'Informe um valor maior que zero para registrar o pagamento.' };
  }

  let extraCents = 0;
  if (input.metodo === 'dividido' && (input.secondValorText ?? '').trim() !== '') {
    const parsedSecond = parseBRLToCents(input.secondValorText ?? '');
    if (parsedSecond === null) {
      return { ok: false, error: 'Informe um valor válido para a 2ª forma de pagamento.' };
    }
    if (parsedSecond < 0) {
      return { ok: false, error: 'Não são permitidos valores negativos na 2ª forma de pagamento.' };
    }
    extraCents = parsedSecond;
  }

  const totalCents = parsedFirst + extraCents;
  if (input.objetivo !== 'caucao' && input.maxAmountCents !== undefined) {
    const safeMax = Math.max(0, input.maxAmountCents);
    if (totalCents > safeMax) {
      return {
        ok: false,
        error: `O valor informado (${formatBRL(totalCents)}) ultrapassa o saldo restante (${formatBRL(safeMax)}).`,
      };
    }
  }

  const effectiveFirstMetodo: Exclude<PaymentMethod, 'dividido'> =
    input.metodo === 'dividido' ? input.firstMetodo : input.metodo;

  const parsedCash = (input.recebidoCashText ?? '').trim()
    ? parseBRLToCents(input.recebidoCashText ?? '')
    : parsedFirst;
  const trocoCents =
    effectiveFirstMetodo === 'dinheiro' && parsedCash !== null && parsedCash >= 0
      ? Math.max(0, parsedCash - parsedFirst)
      : 0;

  const safeParcelas = Math.max(1, input.parcelas ?? 1);
  const safeTaxaCard = Math.max(0, input.taxaCard ?? 0);
  const liquidoCard =
    effectiveFirstMetodo === 'credito'
      ? computeCardNetCents(parsedFirst, safeTaxaCard)
      : parsedFirst;

  const entries: Array<Omit<PaymentEntry, 'id'>> = [
    {
      data: input.today,
      objetivo: input.objetivo,
      metodo: effectiveFirstMetodo,
      valorCents: parsedFirst,
      parcelas: effectiveFirstMetodo === 'credito' ? safeParcelas : undefined,
      taxaPercent: effectiveFirstMetodo === 'credito' ? safeTaxaCard : undefined,
      liquidoCents: effectiveFirstMetodo === 'credito' ? liquidoCard : parsedFirst,
      trocoCents: effectiveFirstMetodo === 'dinheiro' ? trocoCents : undefined,
      referencia: `${input.referenceCode}-${input.objetivo.toUpperCase()}`,
    },
  ];

  if (input.metodo === 'dividido' && extraCents > 0) {
    entries.push({
      data: input.today,
      objetivo: input.objetivo,
      metodo: input.secondMetodo,
      valorCents: extraCents,
      liquidoCents: extraCents,
      referencia: `${input.referenceCode}-DIV`,
    });
  }

  return { ok: true, entries, totalCents };
}

export const PaymentPanelModal: React.FC<{
  open: boolean;
  referenceCode: string;
  suggestedAmountCents: number;
  maxAmountCents?: number;
  caucaoSuggestedCents?: number;
  onClose: () => void;
  onConfirm: (entries: Array<Omit<PaymentEntry, 'id'>>) => boolean | void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({
  open,
  referenceCode,
  suggestedAmountCents,
  maxAmountCents,
  caucaoSuggestedCents = 0,
  onClose,
  onConfirm,
  onNotify,
}) => {
  const company = useAccessStore((s) => s.company);

  const initialSuggested =
    maxAmountCents !== undefined
      ? Math.min(Math.max(0, suggestedAmountCents), Math.max(0, maxAmountCents))
      : Math.max(0, suggestedAmountCents);

  const [objetivo, setObjetivo] = useState<'sinal' | 'total' | 'saldo' | 'caucao'>('sinal');
  const [metodo, setMetodo] = useState<PaymentMethod>('pix');
  const [firstMetodo, setFirstMetodo] = useState<Exclude<PaymentMethod, 'dividido'>>('pix');
  const [valorText, setValorText] = useState(
    formatBRL(initialSuggested, { withSymbol: false })
  );
  const [recebidoCashText, setRecebidoCashText] = useState('');
  const [parcelas, setParcelas] = useState(1);
  const [taxaCard, setTaxaCard] = useState(3.49);
  const [secondMetodo, setSecondMetodo] = useState<Exclude<PaymentMethod, 'dividido'>>('dinheiro');
  const [secondValorText, setSecondValorText] = useState('');

  const chaves = company.chavesPix ?? [];
  const principalKey = chaves.find((k) => k.principal) ?? chaves[0];
  const [selectedKeyId, setSelectedKeyId] = useState<string>(principalKey?.id ?? '');
  const [pixManagerOpen, setPixManagerOpen] = useState(false);

  const activeKeyEntry = chaves.find((k) => k.id === (selectedKeyId || principalKey?.id));
  const activeChavePix = activeKeyEntry ? activeKeyEntry.chave : company.chavePix;

  const effectiveFirstMetodo: Exclude<PaymentMethod, 'dividido'> =
    metodo === 'dividido' ? firstMetodo : metodo;
  const parsedFirst = parseBRLToCents(valorText);
  const valorCents = parsedFirst !== null && parsedFirst > 0 ? parsedFirst : 0;
  const recebidoCashCents = parseBRLToCents(recebidoCashText) ?? valorCents;
  const trocoCents =
    effectiveFirstMetodo === 'dinheiro' ? Math.max(0, recebidoCashCents - valorCents) : 0;
  const liquidoCard =
    effectiveFirstMetodo === 'credito' ? computeCardNetCents(valorCents, taxaCard) : valorCents;

  const liveValidation = validateAndBuildPaymentEntries({
    referenceCode,
    today: todayLocal(),
    objetivo,
    metodo,
    firstMetodo,
    secondMetodo,
    valorText,
    secondValorText,
    recebidoCashText,
    parcelas,
    taxaCard,
    maxAmountCents,
  });

  const pixResult = buildPixBrCodeResult({
    chavePix: activeChavePix,
    valorCents,
    ref: referenceCode,
    merchantName:
      company.nomeFantasia?.trim() ||
      company.razaoSocial?.trim() ||
      DEFAULT_COMPANY_DISPLAY_NAME,
    merchantCity: company.cidade,
    merchantAddressFallback: company.endereco,
  });

  const handleConfirm = () => {
    const result = validateAndBuildPaymentEntries({
      referenceCode,
      today: todayLocal(),
      objetivo,
      metodo,
      firstMetodo,
      secondMetodo,
      valorText,
      secondValorText,
      recebidoCashText,
      parcelas,
      taxaCard,
      maxAmountCents,
    });
    if (!result.ok) {
      onNotify(result.error, 'warning');
      return;
    }

    if (onConfirm(result.entries) !== false) {
      onClose();
    }
  };

  return (
    <ZincModal
      open={open}
      onClose={onClose}
      title="Receber pagamento"
      subtitle={`Referência ${referenceCode} · registra recibo e atualiza o saldo do contrato.`}
      maxWidthClass="max-w-[38rem]"
    >
      <div className="flex flex-col gap-3">
        <div className="grid grid-cols-2 gap-3">
          <ZincSelect
            label="O que está sendo pago?"
            value={objetivo}
            onChange={(e) => {
              const next = e.target.value as typeof objetivo;
              setObjetivo(next);
              if (next === 'caucao' && caucaoSuggestedCents > 0) {
                setValorText(formatBRL(caucaoSuggestedCents, { withSymbol: false }));
              } else if (next === 'saldo' && maxAmountCents !== undefined) {
                setValorText(formatBRL(Math.max(0, maxAmountCents), { withSymbol: false }));
              }
            }}
            options={[
              { value: 'sinal', label: 'Sinal para confirmar' },
              { value: 'total', label: 'Valor total' },
              { value: 'saldo', label: 'Saldo restante' },
              { value: 'caucao', label: 'Caução / garantia' },
            ]}
          />
          <ZincSelect
            label="Forma de pagamento"
            value={metodo}
            onChange={(e) => setMetodo(e.target.value as PaymentMethod)}
            options={[
              { value: 'pix', label: 'Pix (QR + copia e cola)' },
              { value: 'dinheiro', label: 'Dinheiro (com troco)' },
              { value: 'debito', label: 'Cartão de débito' },
              { value: 'credito', label: 'Cartão de crédito (parcelas)' },
              { value: 'transferencia', label: 'Transferência' },
              { value: 'credito_cliente', label: 'Crédito do cliente' },
              { value: 'dividido', label: 'Pagamento dividido (2 formas)' },
            ]}
          />
        </div>

        <div className="space-y-1">
          <ZincInput
            label={metodo === 'dividido' ? 'Valor 1ª forma (R$)' : 'Valor (R$)'}
            value={valorText}
            onChange={(e) => setValorText(e.target.value)}
          />
          {objetivo !== 'caucao' && maxAmountCents !== undefined && (
            <p className="text-[0.7rem] text-[#526082] zinc-tabular">
              Saldo restante permitido: <strong>{formatBRL(Math.max(0, maxAmountCents))}</strong>
            </p>
          )}
        </div>

        {!liveValidation.ok && (
          <div
            role="alert"
            className="p-2.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-[0.73rem] text-[#991B1B] flex items-center gap-2"
          >
            <AlertTriangle className="w-4 h-4 shrink-0 text-[#B91C1C]" />
            <span>{liveValidation.error}</span>
          </div>
        )}

        {metodo === 'pix' && (
          <div className="space-y-2">
            {chaves.length > 1 && (
              <div className="flex items-center gap-2">
                <div className="flex-1">
                  <ZincSelect
                    label="Conta / Chave Pix de Recebimento"
                    value={selectedKeyId || principalKey?.id || ''}
                    onChange={(e) => setSelectedKeyId(e.target.value)}
                    options={chaves.map((k) => ({
                      value: k.id,
                      label: `${k.descricao} (${k.chave})${k.principal ? ' ★ Principal' : ''}`,
                    }))}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setPixManagerOpen(true)}
                  className="mt-5 text-[0.72rem] text-[#163BB8] font-semibold hover:underline cursor-pointer"
                >
                  Gerenciar
                </button>
              </div>
            )}

            {pixResult.ok ? (
              <div className="p-3 rounded-xl bg-[#E7F8EE] border border-[#BBF7D0] flex items-center gap-3 text-[0.75rem] text-[#14532D]">
                <div className="p-1.5 rounded-lg bg-white border border-[#86EFAC] flex items-center justify-center shrink-0">
                  <PixQrCodeSvg value={pixResult.payload} size={92} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-bold">Pix Copia e Cola · {formatBRL(valorCents)}</p>
                  <p className="text-[0.68rem] text-[#166534]">
                    Recebedor: {pixResult.merchantName} · {pixResult.merchantCity} ({activeKeyEntry?.descricao || pixResult.keyLabel})
                  </p>
                  <p className="text-[0.68rem] font-mono break-all opacity-85 mt-1">{pixResult.payload}</p>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(pixResult.payload);
                      onNotify('Código Pix copia e cola copiado!', 'success');
                    }}
                    className="mt-1.5 inline-flex items-center gap-1 text-[0.72rem] font-bold text-[#15803D] hover:underline cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                    Copiar código Pix
                  </button>
                </div>
              </div>
            ) : (
              <div className="p-3 rounded-xl bg-[#FEF3C7] border border-[#FDE68A] flex items-start justify-between gap-2.5 text-[0.75rem] text-[#92400E]">
                <div className="flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#B45309]" />
                  <div>
                    <p className="font-bold">Pix indisponível sem chave cadastrada válida</p>
                    <p className="text-[0.72rem] mt-0.5">{pixResult.error}</p>
                  </div>
                </div>
                <ZincButton size="sm" variant="secondary" onClick={() => setPixManagerOpen(true)}>
                  Cadastrar Chave Pix
                </ZincButton>
              </div>
            )}
          </div>
        )}

        {metodo === 'dividido' && (
          <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-[#F5F8FE] border border-[#DCE3F2]">
            <ZincSelect
              label="1ª forma de pagamento"
              value={firstMetodo}
              onChange={(e) => setFirstMetodo(e.target.value as Exclude<PaymentMethod, 'dividido'>)}
              options={SINGLE_PAYMENT_METHODS}
            />
            <div className="flex flex-col justify-end">
              <p className="text-[0.7rem] text-[#526082] pb-2 zinc-tabular">
                1ª parte: <strong>{formatBRL(valorCents)}</strong>
              </p>
            </div>
            <ZincSelect
              label="2ª forma de pagamento"
              value={secondMetodo}
              onChange={(e) => setSecondMetodo(e.target.value as Exclude<PaymentMethod, 'dividido'>)}
              options={SINGLE_PAYMENT_METHODS}
            />
            <ZincInput
              label="Valor 2ª forma (R$)"
              placeholder="Ex.: 200,00"
              value={secondValorText}
              onChange={(e) => setSecondValorText(e.target.value)}
            />
          </div>
        )}

        {effectiveFirstMetodo === 'dinheiro' && (
          <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-[#F5F8FE] border border-[#DCE3F2]">
            <ZincInput
              label="Valor recebido (R$)"
              placeholder={valorText}
              value={recebidoCashText}
              onChange={(e) => setRecebidoCashText(e.target.value)}
            />
            <div className="flex flex-col justify-center">
              <span className="text-[0.72rem] text-[#526082]">Troco a devolver</span>
              <span className="text-[1.1rem] font-extrabold text-[#15803D] zinc-tabular">
                {formatBRL(trocoCents)}
              </span>
            </div>
          </div>
        )}

        {effectiveFirstMetodo === 'credito' && (
          <div className="grid grid-cols-3 gap-2.5 p-3 rounded-xl bg-[#E8EEFC]/60 border border-[#CFDCF8]">
            <ZincInput
              label="Parcelas"
              type="number"
              min={1}
              max={12}
              value={parcelas}
              onChange={(e) => setParcelas(Math.max(1, Math.floor(Number(e.target.value) || 1)))}
            />
            <ZincInput
              label="Taxa (%)"
              type="number"
              step="0.01"
              value={taxaCard}
              onChange={(e) => setTaxaCard(Math.max(0, Number(e.target.value) || 0))}
            />
            <div className="flex flex-col justify-center">
              <span className="text-[0.68rem] text-[#163BB8] font-semibold">Líquido empresa</span>
              <span className="text-[0.95rem] font-extrabold text-[#0E1A3B] zinc-tabular">
                {formatBRL(liquidoCard)}
              </span>
            </div>
          </div>
        )}

        <div className="flex items-center justify-between pt-2 border-t border-[#DCE3F2]">
          <span className="inline-flex items-center gap-1.5 text-[0.72rem] text-[#526082]">
            <CreditCard className="w-3.5 h-3.5 text-[#163BB8]" />
            Lança no recibo e no saldo do contrato
          </span>
          <div className="flex gap-2">
            <ZincButton variant="secondary" size="sm" onClick={onClose}>
              Cancelar
            </ZincButton>
            <ZincButton size="sm" disabled={!liveValidation.ok} onClick={handleConfirm}>
              <CheckCircle2 className="w-3.5 h-3.5" />
              Confirmar recebimento
            </ZincButton>
          </div>
        </div>
      </div>

      <PixKeysManagerModal
        open={pixManagerOpen}
        onClose={() => setPixManagerOpen(false)}
        onNotify={onNotify}
      />
    </ZincModal>
  );
};
