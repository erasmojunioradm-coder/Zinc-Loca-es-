import React, { useMemo, useState } from 'react';
import { AlertTriangle, Zap } from 'lucide-react';
import { ZincButton, ZincInput, ZincModal } from '../../shared/ui';
import { maskPhoneBR } from '../../shared/utils/masks';
import { findDuplicateCustomers } from './customerUtils';
import { useCustomersStore } from './customersStore';
import type { Customer } from './types';

/**
 * Cadastro mínimo de 5 segundos (nome + WhatsApp).
 * Reutilizável em Clientes, Orçamentos, Locação e PDV.
 */
export const QuickCustomerModal: React.FC<{
  open: boolean;
  onClose: () => void;
  onCreated?: (customer: Customer) => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ open, onClose, onCreated, onNotify }) => {
  const customers = useCustomersStore((s) => s.customers);
  const quickCreateCustomer = useCustomersStore((s) => s.quickCreateCustomer);

  const [nome, setNome] = useState('');
  const [telefone, setTelefone] = useState('');

  const duplicates = useMemo(
    () => (telefone.replace(/\D/g, '').length >= 10 ? findDuplicateCustomers(customers, { telefone }) : []),
    [customers, telefone]
  );

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nome.trim() || telefone.replace(/\D/g, '').length < 10) {
      onNotify('Informe nome e um WhatsApp válido.', 'warning');
      return;
    }
    const created = quickCreateCustomer(nome, telefone);
    onNotify(`Cliente rápido "${created.nome}" (${created.codigo}) cadastrado!`, 'success');
    onCreated?.(created);
    setNome('');
    setTelefone('');
    onClose();
  };

  return (
    <ZincModal
      open={open}
      onClose={onClose}
      title="Cliente rápido"
      subtitle="Cadastro mínimo em 5 segundos — complete CPF, endereço e documentos depois."
      maxWidthClass="max-w-[28rem]"
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-3">
        <ZincInput
          label="Nome completo *"
          placeholder="Ex.: Ana Beatriz Lima"
          autoFocus
          value={nome}
          onChange={(e) => setNome(e.target.value)}
        />
        <ZincInput
          label="WhatsApp / Telefone *"
          placeholder="(11) 99999-9999"
          value={telefone}
          onChange={(e) => setTelefone(maskPhoneBR(e.target.value))}
        />

        {duplicates.length > 0 && (
          <div className="p-2.5 rounded-xl bg-[#FEF3C7] border border-[#FCD34D] text-[0.74rem] text-[#92400E] flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <strong>Possível duplicidade!</strong> Já existe{' '}
              <strong>{duplicates[0].nome}</strong> ({duplicates[0].codigo}) com este telefone.
            </div>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <ZincButton variant="secondary" size="sm" onClick={onClose}>
            Cancelar
          </ZincButton>
          <ZincButton type="submit" size="sm">
            <Zap className="w-3.5 h-3.5" />
            Cadastrar agora
          </ZincButton>
        </div>
      </form>
    </ZincModal>
  );
};
