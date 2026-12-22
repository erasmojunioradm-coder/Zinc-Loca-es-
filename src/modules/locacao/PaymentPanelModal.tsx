import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, Copy, CreditCard } from 'lucide-react';
import {
  ZincButton,
  ZincInput,
  ZincModal,
  ZincSelect,
} from '../../shared/ui';
import { PixQrCodeSvg } from '../../shared/ui/PixQrCodeSvg';
import { todayLocal } from '../../shared/utils/dates';
import { formatBRL, parseBRLToCents } from '../../shared/utils/money';
import { buildPixBrCodeResult } from '../../shared/utils/pix';
import { useAccessStore } from '../acesso/accessStore';
import { PixKeysManagerModal } from '../acesso/PixKeysManagerModal';
import { computeCardNetCents } from './rentalPricing';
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

  const chaves = company.chavesPix ?? [];
  const principalKey = chaves.find((k) => k.principal) ?? chaves[0];
  const [selectedKeyId, setSelectedKeyId] = useState<string>(principalKey?.id ?? '');
  const [pixManagerOpen, setPixManagerOpen] = useState(false);

  const activeKeyEntry = chaves.find((k) => k.id === (selectedKeyId || principalKey?.id));
  const activeChavePix = activeKeyEntry ? activeKeyEntry.chave : company.chavePix;

  const valorCents = parseBRLToCents(valorText) ?? 0;
  const recebidoCashCents = parseBRLToCents(recebidoCashText) ?? valorCents;
  const trocoCents = metodo === 'dinheiro' ? Math.max(0, recebidoCashCents - valorCents) : 0;
  const liquidoCard = metodo === 'credito' ? computeCardNetCents(valorCents, taxaCard) : valorCents;
  const pixResult = buildPixBrCodeResult({
    chavePix: activeChavePix,
    valorCents,
    ref: referenceCode,
    merchantName: company.nomeFantasia || company.razaoSocial,
    merchantCity: company.cidade,
    merchantAddressFallback: company.endereco,
  });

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

      <PixKeysManagerModal
        open={pixManagerOpen}
        onClose={() => setPixManagerOpen(false)}
        onNotify={onNotify}
      />
    </ZincModal>
  );
};
