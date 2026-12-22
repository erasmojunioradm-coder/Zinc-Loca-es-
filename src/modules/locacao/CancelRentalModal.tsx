import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Ban, Lock, ShieldAlert } from 'lucide-react';
import { ZincButton, ZincModal } from '../../shared/ui';
import { formatBRL } from '../../shared/utils/money';
import { useAccessStore } from '../acesso/accessStore';
import {
  computeRentalCancellationSummary,
  type RentalCancellationSummary,
} from './rentalsStore';
import type { RentalContract } from './types';

function formatDateBr(iso: string): string {
  return iso.split('-').reverse().join('/');
}

export const CancelRentalModal: React.FC<{
  rental: RentalContract | null;
  onClose: () => void;
  onConfirm: (motivo: string, summary: RentalCancellationSummary) => void;
}> = ({ rental, onClose, onConfirm }) => {
  const rentalRules = useAccessStore((s) => s.rentalRules);
  const currentUserId = useAccessStore((s) => s.currentUserId);
  const users = useAccessStore((s) => s.users);
  const roles = useAccessStore((s) => s.roles);

  const [motivo, setMotivo] = useState('');
  const [confirmado, setConfirmado] = useState(false);

  useEffect(() => {
    setMotivo('');
    setConfirmado(false);
  }, [rental?.id]);

  const canCancelSigned = useMemo(() => {
    const user = users.find((u) => u.id === currentUserId);
    if (!user) return false;
    const role = roles.find((r) => r.id === user.papelId);
    return Boolean(role?.sensitive.cancelarContratoAssinado);
  }, [users, roles, currentUserId]);

  const summary = useMemo(() => {
    if (!rental) return null;
    return computeRentalCancellationSummary(rental, rentalRules);
  }, [rental, rentalRules]);

  if (!rental || !summary) return null;

  const blockedBySignedPermission = rental.contratoAssinado && !canCancelSigned;
  const motivoValido = motivo.trim().length > 0;
  const canSubmit = !blockedBySignedPermission && motivoValido && confirmado;

  return (
    <ZincModal
      open={Boolean(rental)}
      onClose={onClose}
      title={`Cancelar locação · ${rental.numero}`}
      subtitle={`${rental.clienteNome} · Evento em ${formatDateBr(rental.dataEvento)}`}
      maxWidthClass="max-w-[38rem]"
    >
      <div className="flex flex-col gap-3">
        {blockedBySignedPermission && (
          <div
            role="alert"
            className="p-3 rounded-xl bg-[#FEE2E2] border border-[#FCA5A5] text-[0.76rem] text-[#991B1B] flex items-start gap-2"
          >
            <Lock className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <strong>Permissão necessária:</strong> este contrato já está assinado. Solicite a um responsável com a permissão{' '}
              <strong>Cancelar contrato assinado</strong> para concluir este cancelamento.
            </div>
          </div>
        )}

        {rental.contratoAssinado && canCancelSigned && (
          <div className="p-3 rounded-xl bg-[#FEF3C7] border border-[#FCD34D] text-[0.75rem] text-[#92400E] flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <strong>Contrato assinado:</strong> o documento será marcado como cancelado (mantendo o histórico e o arquivo original) e a ação ficará registrada na auditoria.
            </div>
          </div>
        )}

        <div className="rounded-xl border border-[#DCE3F2] bg-[#F5F8FE] p-3.5 text-[0.78rem]">
          <div className="flex items-center justify-between mb-2">
            <span className="font-bold text-[#0E1A3B]">Resumo de retenção e reembolso</span>
            <span className="text-[0.72rem] font-semibold text-[#526082]">
              {summary.daysBeforeEvent < 0
                ? 'Data do evento já passou'
                : `${summary.daysBeforeEvent} dia(s) até o evento`}
            </span>
          </div>
          <p className="text-[0.72rem] text-[#526082] mb-2.5">
            Regra aplicada: <strong>{summary.faixaLabel}</strong> ({summary.retencaoPercent}% de retenção apenas sobre o sinal).
          </p>

          <div className="divide-y divide-[#DCE3F2] text-[0.76rem] zinc-tabular">
            <div className="py-1.5 flex items-center justify-between text-[#2E3D66]">
              <span>Valor pago na locação (sem caução)</span>
              <span className="font-semibold">{formatBRL(summary.pagoLocacaoCents)}</span>
            </div>
            <div className="py-1.5 flex items-center justify-between text-[#2E3D66]">
              <span>Base de retenção (sinal limitado a {formatBRL(rental.sinalSugeridoCents)})</span>
              <span className="font-semibold">{formatBRL(summary.sinalBaseCents)}</span>
            </div>
            {summary.excedenteLocacaoCents > 0 && (
              <div className="py-1.5 flex items-center justify-between text-[#15803D]">
                <span>Excedente acima do sinal (devolvido 100%)</span>
                <span className="font-semibold">{formatBRL(summary.excedenteLocacaoCents)}</span>
              </div>
            )}
            {summary.caucaoPagaCents > 0 && (
              <div className="py-1.5 flex items-center justify-between text-[#15803D]">
                <span>Caução recebida (devolvida 100%)</span>
                <span className="font-semibold">{formatBRL(summary.caucaoPagaCents)}</span>
              </div>
            )}
            <div className="py-1.5 flex items-center justify-between text-[#B91C1C]">
              <span>Retenção da empresa ({summary.retencaoPercent}% do sinal)</span>
              <span className="font-bold">{formatBRL(summary.retencaoCents)}</span>
            </div>
            <div className="pt-2 flex items-center justify-between text-[0.84rem] text-[#0E1A3B]">
              <span className="font-bold">Total a reembolsar ao cliente</span>
              <span className="font-extrabold text-[#163BB8]">
                {formatBRL(summary.reembolsoTotalCents)}
              </span>
            </div>
          </div>
        </div>

        <div className="p-3 rounded-xl bg-[#EEF2FF] border border-[#C7D2FE] text-[0.74rem] text-[#1E3A8A] flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#163BB8]" />
          <div>
            Ao confirmar: o estoque reservado (incluindo peças de kits) será liberado imediatamente, eventuais contratos vinculados serão marcados como cancelados e os pagamentos anteriores permanecerão no histórico.
            {summary.reembolsoTotalCents > 0 && (
              <span>
                {' '}
                Uma conta a pagar de <strong>{formatBRL(summary.reembolsoTotalCents)}</strong> será criada automaticamente no Financeiro para controle do reembolso.
              </span>
            )}
          </div>
        </div>

        <label className="flex flex-col gap-1">
          <span className="text-[0.74rem] font-bold text-[#2E3D66]">
            Motivo do cancelamento <span className="text-[#B91C1C]">*</span>
          </span>
          <textarea
            rows={3}
            value={motivo}
            disabled={blockedBySignedPermission}
            onChange={(e) => setMotivo(e.target.value)}
            placeholder="Descreva o motivo informado pelo cliente ou pela equipe..."
            className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-[0.78rem] text-[#0E1A3B] outline-none focus:border-[#163BB8] disabled:bg-[#F1F5FC] disabled:text-[#7C88A8]"
          />
        </label>

        <label className="flex items-start gap-2 text-[0.75rem] text-[#2E3D66] cursor-pointer">
          <input
            type="checkbox"
            checked={confirmado}
            disabled={blockedBySignedPermission}
            onChange={(e) => setConfirmado(e.target.checked)}
            className="mt-0.5 accent-[#B91C1C]"
          />
          <span>
            Confirmo que desejo cancelar a locação <strong>{rental.numero}</strong> e liberar as datas e peças reservadas.
          </span>
        </label>

        <div className="flex items-center justify-end gap-2 pt-1">
          <ZincButton variant="secondary" onClick={onClose}>
            Voltar
          </ZincButton>
          <ZincButton
            variant="danger"
            disabled={!canSubmit}
            onClick={() => onConfirm(motivo.trim(), summary)}
          >
            <Ban className="w-3.5 h-3.5" />
            Confirmar cancelamento
          </ZincButton>
        </div>
      </div>
    </ZincModal>
  );
};
