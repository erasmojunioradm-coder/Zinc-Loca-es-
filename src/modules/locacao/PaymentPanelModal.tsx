import React, { useState } from 'react';
import { CheckCircle2, Copy, CreditCard, QrCode } from 'lucide-react';
import {
  ZincButton,
  ZincInput,
  ZincModal,
  ZincSelect,
} from '../../shared/ui';
import { todayLocal } from '../../shared/utils/dates';
import { formatBRL, parseBRLToCents } from '../../shared/utils/money';
import { useAccessStore } from '../acesso/accessStore';
import { buildPixCopyPastePayload, computeCardNetCents } from './rentalPricing';
import type { PaymentEntry, PaymentMethod } from './types';

export const PaymentPanelModal: React.FC<{
  open: boolean;
  referenceCode: string;
  suggestedAmountCents: number;
  caucaoSuggestedCents?: number;
  onClose: () => void;
  onConfirm: (entries: Array<Omit<PaymentEntry, 'id'>>) => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({
  open,
  referenceCode,
  suggestedAmountCents,
  caucaoSuggestedCents = 0,
  onClose,
  onConfirm,
  onNotify,
}) => {
  const company = useAccessStore((s) => s.company);

  const [objetivo, setObjetivo] = useState<'sinal' | 'total' | 'saldo' | 'caucao'>('sinal');
  const [metodo, setMetodo] = useState<PaymentMethod>('pix');
  const [valorText, setValorText] = useState(
    formatBRL(Math.max(0, suggestedAmountCents), { withSymbol: false })
  );
  const [recebidoCashText, setRecebidoCashText] = useState('');
  const [parcelas, setParcelas] = useState(1);
  const [taxaCard, setTaxaCard] = useState(3.49);
  const [secondMetodo, setSecondMetodo] = useState<PaymentMethod>('dinheiro');
  const [secondValorText, setSecondValorText] = useState('');

  const valorCents = parseBRLToCents(valorText) ?? 0;
  const recebidoCashCents = parseBRLToCents(recebidoCashText) ?? valorCents;
  const trocoCents = metodo === 'dinheiro' ? Math.max(0, recebidoCashCents - valorCents) : 0;
  const liquidoCard = metodo === 'credito' ? computeCardNetCents(valorCents, taxaCard) : valorCents;
  const pixPayload = buildPixCopyPastePayload(company.chavePix, valorCents, referenceCode);

  const handleConfirm = () => {
    const today = todayLocal();
    if (valorCents <= 0) {
      onNotify('Informe um valor válido para registrar o pagamento.', 'warning');
      return;
    }

    const entries: Array<Omit<PaymentEntry, 'id'>> = [
      {
        data: today,
        objetivo,
        metodo: metodo === 'dividido' ? 'pix' : metodo,
        valorCents,
        parcelas: metodo === 'credito' ? parcelas : undefined,
        taxaPercent: metodo === 'credito' ? taxaCard : undefined,
        liquidoCents: metodo === 'credito' ? liquidoCard : valorCents,
        trocoCents: metodo === 'dinheiro' ? trocoCents : undefined,
        referencia: `${referenceCode}-${objetivo.toUpperCase()}`,
      },
    ];

    if (metodo === 'dividido') {
      const extra = parseBRLToCents(secondValorText) ?? 0;
      if (extra > 0) {
        entries.push({
          data: today,
          objetivo,
          metodo: secondMetodo,
          valorCents: extra,
          liquidoCents: extra,
          referencia: `${referenceCode}-DIV`,
        });
      }
    }

    onConfirm(entries);
    onClose();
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

        <ZincInput
          label="Valor (R$)"
          value={valorText}
          onChange={(e) => setValorText(e.target.value)}
        />

        {metodo === 'pix' && (
          <div className="p-3 rounded-xl bg-[#E7F8EE] border border-[#BBF7D0] flex items-center gap-3 text-[0.75rem] text-[#14532D]">
            <div className="w-14 h-14 rounded-lg bg-white border border-[#86EFAC] flex items-center justify-center shrink-0">
              <QrCode className="w-9 h-9 text-[#15803D]" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-bold">Pix Copia e Cola · {formatBRL(valorCents)}</p>
              <p className="text-[0.68rem] font-mono truncate opacity-80">{pixPayload}</p>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard?.writeText(pixPayload);
                  onNotify('Código Pix copia e cola copiado!', 'success');
                }}
                className="mt-1 inline-flex items-center gap-1 text-[0.72rem] font-bold text-[#15803D] hover:underline cursor-pointer"
              >
                <Copy className="w-3 h-3" />
                Copiar código Pix
              </button>
            </div>
          </div>
        )}

        {metodo === 'dinheiro' && (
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

        {metodo === 'credito' && (
          <div className="grid grid-cols-3 gap-2.5 p-3 rounded-xl bg-[#E8EEFC]/60 border border-[#CFDCF8]">
            <ZincInput
              label="Parcelas"
              type="number"
              min={1}
              max={12}
              value={parcelas}
              onChange={(e) => setParcelas(Math.max(1, Number(e.target.value)))}
            />
            <ZincInput
              label="Taxa (%)"
              type="number"
              step="0.01"
              value={taxaCard}
              onChange={(e) => setTaxaCard(Math.max(0, Number(e.target.value)))}
            />
            <div className="flex flex-col justify-center">
              <span className="text-[0.68rem] text-[#163BB8] font-semibold">Líquido empresa</span>
              <span className="text-[0.95rem] font-extrabold text-[#0E1A3B] zinc-tabular">
                {formatBRL(liquidoCard)}
              </span>
            </div>
          </div>
        )}

        {metodo === 'dividido' && (
          <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-[#F5F8FE] border border-[#DCE3F2]">
            <ZincSelect
              label="2ª forma de pagamento"
              value={secondMetodo}
              onChange={(e) => setSecondMetodo(e.target.value as PaymentMethod)}
              options={[
                { value: 'dinheiro', label: 'Dinheiro' },
                { value: 'credito', label: 'Cartão de crédito' },
                { value: 'debito', label: 'Cartão de débito' },
              ]}
            />
            <ZincInput
              label="Valor 2ª forma (R$)"
              placeholder="Ex.: 200,00"
              value={secondValorText}
              onChange={(e) => setSecondValorText(e.target.value)}
            />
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
            <ZincButton size="sm" onClick={handleConfirm}>
              <CheckCircle2 className="w-3.5 h-3.5" />
              Confirmar recebimento
            </ZincButton>
          </div>
        </div>
      </div>
    </ZincModal>
  );
};
