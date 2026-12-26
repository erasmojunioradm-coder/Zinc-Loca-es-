import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CalendarClock,
  Copy,
  FilePlus2,
  Plus,
  Printer,
  ShieldAlert,
  Truck,
} from 'lucide-react';
import {
  ZincButton,
  ZincCard,
  ZincInput,
  ZincSelect,
  ZincStatusTag,
} from '../../../shared/ui';
import { formatBRL, parseBRLToCents } from '../../../shared/utils/money';
import { useAccessStore } from '../../acesso/accessStore';
import { useSensitivePermission } from '../../acesso/permissions';
import { useCatalogStore } from '../../catalogo/catalogStore';
import { useContractsStore } from '../../contratos/contractsStore';
import { isOptionHoldActiveAndValid } from '../rentalAvailabilityEngine';
import { useRentalsStore } from '../rentalsStore';
import {
  buildWaitlistWhatsAppMessage,
  computeExtensionFeeCents,
  computeTieredCancellation,
  suggestDeliveryCrew,
} from './advancedCalculations';
import { useAdvancedRentalsStore } from './advancedStore';
import type { AddendumKind } from './types';

const KIND_LABELS: Record<AddendumKind, string> = {
  acrescentar_item: 'Acrescentar item',
  retirar_item: 'Retirar item',
  prorrogar_devolucao: 'Prorrogar devolução',
  mudar_local: 'Mudar local',
  ajustar_valor: 'Ajustar valor',
};

export const AdvancedRentalsPanel: React.FC<{
  actorName: string;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ actorName, onNotify }) => {
  const rentals = useRentalsStore((s) => s.rentals);
  const contracts = useContractsStore((s) => s.contracts);
  const catalogItems = useCatalogStore((s) => s.items).filter((i) => !i.excluidoEm && i.tipo !== 'servico');
  const rentalRules = useAccessStore((s) => s.rentalRules);
  const companyName = useAccessStore((s) => s.company.nomeFantasia);

  const {
    addendums,
    optionHolds,
    waitlist,
    venues,
    damageRules,
    createAddendum,
    signAddendum,
    checkExtensionAvailability,
    findInconsistentAddendums,
    releaseOptionHold,
    markWaitlistNotified,
    addVenue,
  } = useAdvancedRentalsStore();

  const canApproveAddendum = useSensitivePermission('aprovarAditivo');

  const [section, setSection] = useState<'aditivos' | 'espera' | 'locais' | 'danos'>('aditivos');

  const activeRentals = useMemo(
    () => rentals.filter((r) => r.status !== 'cancelada'),
    [rentals]
  );

  // Form de novo aditivo
  const [rentalId, setRentalId] = useState(activeRentals[0]?.id ?? '');
  const [tipo, setTipo] = useState<AddendumKind>('acrescentar_item');
  const [descricao, setDescricao] = useState('');
  const [itemProductId, setItemProductId] = useState(catalogItems[0]?.id ?? '');
  const [itemQtd, setItemQtd] = useState(5);
  const [novaData, setNovaData] = useState('2026-12-23');
  const [novoLocal, setNovoLocal] = useState('');
  const [manualDiffReais, setManualDiffReais] = useState('0');

  // Simulador de cancelamento escalonado
  const [cancelDaysBefore, setCancelDaysBefore] = useState(20);
  const selectedRental = useMemo(
    () => activeRentals.find((r) => r.id === rentalId) ?? activeRentals[0],
    [activeRentals, rentalId]
  );

  // Novo local de evento rápido
  const [venueName, setVenueName] = useState('');
  const [venueAddr, setVenueAddr] = useState('');
  const [venueHours, setVenueHours] = useState('08:00 às 17:00');
  const [venueRestrictions, setVenueRestrictions] = useState('');

  useEffect(() => {
    if (!selectedRental?.dataDevolucaoPrevista) return;
    const d = new Date(`${selectedRental.dataDevolucaoPrevista}T12:00:00`);
    if (Number.isNaN(d.getTime())) return;
    d.setDate(d.getDate() + 1);
    const nextIso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    setNovaData((prev) => (prev <= selectedRental.dataDevolucaoPrevista ? nextIso : prev));
  }, [selectedRental?.id, selectedRental?.dataDevolucaoPrevista]);

  const extensionPreview = useMemo(() => {
    if (!selectedRental || tipo !== 'prorrogar_devolucao') return null;
    return computeExtensionFeeCents(
      selectedRental.totalCents,
      selectedRental.dataDevolucaoPrevista,
      novaData,
      rentalRules
    );
  }, [selectedRental, tipo, novaData, rentalRules]);

  const extensionAvailability = useMemo(() => {
    if (!selectedRental || tipo !== 'prorrogar_devolucao' || !novaData) return null;
    return checkExtensionAvailability(selectedRental.id, novaData, rentalRules);
  }, [selectedRental, tipo, novaData, rentalRules, checkExtensionAvailability]);

  const inconsistentAddendums = useMemo(
    () => findInconsistentAddendums(),
    [addendums, rentals, contracts, findInconsistentAddendums]
  );

  const cancelPreview = useMemo(() => {
    const base = selectedRental?.sinalSugeridoCents ?? 50000;
    return computeTieredCancellation(base, cancelDaysBefore, rentalRules);
  }, [selectedRental, cancelDaysBefore, rentalRules]);

  const handleCreateAddendum = () => {
    if (!selectedRental) return;
    const prod = catalogItems.find((i) => i.id === itemProductId);
    const created = createAddendum(
      {
        rentalId: selectedRental.id,
        tipo,
        descricao:
          descricao.trim() ||
          (tipo === 'acrescentar_item' && prod
            ? `Acréscimo de ${itemQtd}x ${prod.nome}`
            : tipo === 'prorrogar_devolucao'
            ? `Prorrogação de devolução para ${novaData.split('-').reverse().join('/')}`
            : tipo === 'mudar_local'
            ? `Alteração de local para ${novoLocal || 'novo endereço'}`
            : 'Ajuste registrado via aditivo'),
        itemProductId: tipo === 'acrescentar_item' ? prod?.id : undefined,
        itemNome: tipo === 'acrescentar_item' ? prod?.nome : undefined,
        itemQtd: tipo === 'acrescentar_item' ? itemQtd : undefined,
        itemUnitCents: tipo === 'acrescentar_item' ? prod?.valorLocacaoCents : undefined,
        novaDataDevolucao: tipo === 'prorrogar_devolucao' ? novaData : undefined,
        novoLocalEvento: tipo === 'mudar_local' ? novoLocal : undefined,
        manualDiffCents:
          tipo === 'ajustar_valor' || tipo === 'retirar_item'
            ? parseBRLToCents(manualDiffReais) ?? 0
            : undefined,
      },
      rentalRules,
      actorName
    );
    if (created) {
      setDescricao('');
      onNotify(
        `Termo aditivo ${created.numero} (v${created.versaoContrato}) salvo como pendente de assinatura!`,
        'success'
      );
    } else {
      const errMsg =
        useAdvancedRentalsStore.getState().lastAddendumError ||
        'Não foi possível emitir o termo aditivo.';
      onNotify(errMsg, 'warning');
    }
  };

  const handleCopyWaitlist = async (cliente: string, prod: string, qtd: number, data: string, id: string) => {
    const msg = buildWaitlistWhatsAppMessage(cliente, prod, qtd, data, companyName);
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(msg);
      }
      markWaitlistNotified(id);
      onNotify(`Aviso de vaga copiado para WhatsApp (${cliente})!`, 'success');
    } catch {
      onNotify('Mensagem gerada! Permita a área de transferência.', 'warning');
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3">
      {/* Sub-navegação interna */}
      <div className="flex items-center gap-2 shrink-0 zinc-no-print">
        {[
          { id: 'aditivos', label: 'Termos Aditivos', icon: FilePlus2 },
          { id: 'espera', label: 'Opções & Lista de Espera', icon: CalendarClock },
          { id: 'locais', label: 'Locais de Evento', icon: Building2 },
          { id: 'danos', label: 'Cancelamento & Tabela de Danos', icon: ShieldAlert },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSection(item.id as typeof section)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-[0.75rem] font-bold border cursor-pointer ${
                section === item.id
                  ? 'bg-[#163BB8] text-white border-[#163BB8]'
                  : 'bg-white text-[#2E3D66] border-[#CED8EC] hover:bg-[#F5F8FE]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* 1. TERMOS ADITIVOS */}
      {section === 'aditivos' && (
        <div className="flex-1 min-h-0 grid grid-cols-[23rem_1fr] gap-3 zinc-print-expand">
          <ZincCard className="p-4 flex flex-col gap-2.5 min-h-0 overflow-auto zinc-no-print">
            <h3 className="text-[0.9rem] font-bold text-[#0E1A3B]">Novo Termo Aditivo</h3>
            <p className="text-[0.7rem] text-[#526082]">
              Única forma de alterar contrato assinado: gera versão 2, 3... e atualiza saldo e datas.
            </p>
            <ZincSelect
              label="Contrato / Locação"
              value={selectedRental?.id ?? ''}
              onChange={(e) => setRentalId(e.target.value)}
              options={activeRentals.map((r) => ({ value: r.id, label: `${r.numero} · ${r.clienteNome}` }))}
            />
            <ZincSelect
              label="Tipo de aditivo"
              value={tipo}
              onChange={(e) => setTipo(e.target.value as AddendumKind)}
              options={Object.entries(KIND_LABELS).map(([value, label]) => ({ value, label }))}
            />

            {tipo === 'acrescentar_item' && (
              <div className="grid grid-cols-3 gap-2">
                <div className="col-span-2">
                  <ZincSelect
                    label="Item"
                    value={itemProductId}
                    onChange={(e) => setItemProductId(e.target.value)}
                    options={catalogItems.map((i) => ({
                      value: i.id,
                      label: `${i.nome} (${formatBRL(i.valorLocacaoCents)})`,
                    }))}
                  />
                </div>
                <ZincInput
                  label="Qtd."
                  type="number"
                  min={1}
                  value={itemQtd}
                  onChange={(e) => setItemQtd(Math.max(1, Number(e.target.value) || 1))}
                />
              </div>
            )}

            {tipo === 'prorrogar_devolucao' && (
              <div className="space-y-1">
                <ZincInput
                  label="Nova data de devolução"
                  type="date"
                  value={novaData}
                  onChange={(e) => setNovaData(e.target.value)}
                />
                {extensionPreview && (
                  <p className="text-[0.7rem] font-semibold text-[#163BB8]">
                    +{extensionPreview.extraDays} dia(s) · Taxa calculada:{' '}
                    {formatBRL(extensionPreview.feeCents)} ({rentalRules.prorrogacaoTaxaDiaPercent}%/dia)
                  </p>
                )}
                {extensionAvailability && !extensionAvailability.ok && (
                  <p className="text-[0.7rem] font-semibold text-[#B91C1C]">
                    Sem disponibilidade no período:{' '}
                    {extensionAvailability.conflicts
                      .map((c) => `${c.produtoNome} (disp. ${c.availableQty}/${c.requestedQty})`)
                      .join(', ')}
                  </p>
                )}
              </div>
            )}

            {tipo === 'mudar_local' && (
              <ZincInput
                label="Novo local do evento"
                value={novoLocal}
                onChange={(e) => setNovoLocal(e.target.value)}
                placeholder="Ex.: Salão Cristal"
              />
            )}

            {(tipo === 'ajustar_valor' || tipo === 'retirar_item') && (
              <ZincInput
                label="Diferença financeira (R$, negativo para desconto)"
                value={manualDiffReais}
                onChange={(e) => setManualDiffReais(e.target.value)}
              />
            )}

            <ZincInput
              label="Motivo / descrição"
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              placeholder="Ex.: Pedido extra do cliente"
            />
            {!canApproveAddendum && (
              <div className="p-2.5 rounded-xl bg-[#FEE2E2] border border-[#FCA5A5] text-[0.72rem] text-[#991B1B] font-semibold">
                Seu perfil não possui autorização para emitir ou aprovar termos aditivos.
              </div>
            )}
            <ZincButton variant="gold" disabled={!canApproveAddendum} onClick={handleCreateAddendum}>
              <FilePlus2 className="w-3.5 h-3.5" />
              Emitir Termo Aditivo
            </ZincButton>
          </ZincCard>

          <ZincCard className="p-4 flex flex-col gap-2 min-h-0 overflow-hidden zinc-print-col-full zinc-print-expand">
            <div className="flex items-center justify-between shrink-0">
              <h3 className="text-[0.9rem] font-bold text-[#0E1A3B]">
                Aditivos registrados ({addendums.length})
              </h3>
              <ZincButton size="sm" variant="secondary" className="zinc-no-print" onClick={() => window.print()}>
                <Printer className="w-3.5 h-3.5" />
                Imprimir
              </ZincButton>
            </div>
            {inconsistentAddendums.length > 0 && (
              <div className="rounded-lg border border-[#FCD34D] bg-[#FEF3C7] px-3 py-2 text-[0.72rem] text-[#92400E] shrink-0">
                <p className="font-bold">
                  Atenção: {inconsistentAddendums.length} aditivo(s) antigo(s) parecem inconsistentes com a locação/contrato (não foram recalculados automaticamente):
                </p>
                <ul className="mt-1 list-disc pl-4 space-y-0.5">
                  {inconsistentAddendums.map((issue) => (
                    <li key={issue.addendumId}>
                      <strong>{issue.addendumNumero}</strong> ({issue.rentalNumero}): {issue.motivo}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div className="flex-1 min-h-0 overflow-auto divide-y divide-[#F1F5FC] border border-[#DCE3F2] rounded-xl zinc-print-expand">
              {addendums.map((adt) => (
                <div key={adt.id} className="p-3 flex items-center justify-between gap-3 text-[0.77rem]">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="font-bold text-[#0E1A3B]">
                        {adt.numero} · {adt.rentalNumero} (v{adt.versaoContrato})
                      </p>
                      <ZincStatusTag label={KIND_LABELS[adt.tipo]} bg="#DBEAFE" color="#1D4ED8" />
                    </div>
                    <p className="text-[#2E3D66] truncate">{adt.descricao}</p>
                    <p className="text-[0.67rem] text-[#7C88A8]">
                      {adt.clienteNome} · {adt.criadoEm} · por {adt.criadoPor}
                    </p>
                  </div>
                  <div className="text-right shrink-0 zinc-tabular flex flex-col items-end gap-1">
                    <p
                      className={`font-bold ${
                        adt.diferencaCents >= 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'
                      }`}
                    >
                      {adt.diferencaCents >= 0 ? '+' : ''}
                      {formatBRL(adt.diferencaCents)}
                    </p>
                    {adt.assinado ? (
                      <span className="text-[0.66rem] text-[#15803D] font-semibold">
                        Assinado{adt.assinadoPor ? ` · ${adt.assinadoPor}` : ''}
                      </span>
                    ) : (
                      <div className="flex items-center gap-1.5">
                        <span className="text-[0.66rem] text-[#B45309] font-semibold">
                          Pendente de assinatura
                        </span>
                        <ZincButton
                          size="sm"
                          variant="outline"
                          className="zinc-no-print"
                          disabled={!canApproveAddendum}
                          title={!canApproveAddendum ? 'Perfil sem permissão para aprovar aditivo' : undefined}
                          onClick={() => {
                            if (!canApproveAddendum) return;
                            if (signAddendum(adt.id, actorName)) {
                              onNotify(`Aditivo ${adt.numero} marcado como assinado!`, 'success');
                            }
                          }}
                        >
                          Assinar
                        </ZincButton>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </ZincCard>
        </div>
      )}

      {/* 2. OPÇÕES COM PRAZO & LISTA DE ESPERA */}
      {section === 'espera' && (
        <div className="flex-1 min-h-0 grid grid-cols-2 gap-3">
          <ZincCard className="p-4 flex flex-col gap-2.5 min-h-0 overflow-auto">
            <h3 className="text-[0.9rem] font-bold text-[#0E1A3B]">
              Opções com prazo ({rentalRules.validadeOpcaoHoras}h)
            </h3>
            <p className="text-[0.72rem] text-[#526082]">
              Segura peças temporariamente até o cliente confirmar o sinal.
            </p>
            {optionHolds.map((h) => {
              const validNow = isOptionHoldActiveAndValid(h);
              return (
                <div key={h.id} className="rounded-xl border border-[#DCE3F2] p-3 flex items-center justify-between gap-2 text-[0.77rem]">
                  <div>
                    <p className="font-bold text-[#0E1A3B]">{h.clienteNome}</p>
                    <p className="text-[#2E3D66]">
                      {h.quantidade}x {h.produtoNome} · {h.dataRetirada.split('-').reverse().join('/')}
                    </p>
                  </div>
                  {h.status === 'ativa' && validNow ? (
                    <ZincButton
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        releaseOptionHold(h.id);
                        onNotify(`Opção de ${h.clienteNome} liberada para o estoque!`, 'info');
                      }}
                    >
                      Liberar agora
                    </ZincButton>
                  ) : h.status === 'ativa' ? (
                    <ZincStatusTag label="Expirada" bg="#FEF3C7" color="#B45309" />
                  ) : h.status === 'convertida' ? (
                    <ZincStatusTag label="Convertida" bg="#E7F8EE" color="#15803D" />
                  ) : (
                    <ZincStatusTag label="Liberada" bg="#F3F4F6" color="#4B5563" />
                  )}
                </div>
              );
            })}
          </ZincCard>

          <ZincCard className="p-4 flex flex-col gap-2.5 min-h-0 overflow-auto">
            <h3 className="text-[0.9rem] font-bold text-[#0E1A3B]">
              Lista de espera ({waitlist.length})
            </h3>
            <p className="text-[0.72rem] text-[#526082]">
              Quando uma data abre vaga, envie o aviso pronto por WhatsApp em 1 clique.
            </p>
            {waitlist.map((w) => (
              <div key={w.id} className="rounded-xl border border-[#DCE3F2] p-3 flex items-center justify-between gap-2 text-[0.77rem]">
                <div>
                  <p className="font-bold text-[#0E1A3B]">{w.clienteNome}</p>
                  <p className="text-[#2E3D66]">
                    {w.quantidade}x {w.produtoNome} · {w.dataDesejada.split('-').reverse().join('/')}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <ZincStatusTag
                    label={w.status === 'avisado' ? 'Avisado' : 'Aguardando'}
                    bg={w.status === 'avisado' ? '#E7F8EE' : '#FEF3C7'}
                    color={w.status === 'avisado' ? '#15803D' : '#B45309'}
                  />
                  <ZincButton
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      void handleCopyWaitlist(w.clienteNome, w.produtoNome, w.quantidade, w.dataDesejada, w.id)
                    }
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Avisar
                  </ZincButton>
                </div>
              </div>
            ))}
          </ZincCard>
        </div>
      )}

      {/* 3. LOCAIS DE EVENTO */}
      {section === 'locais' && (
        <div className="flex-1 min-h-0 grid grid-cols-[20rem_1fr] gap-3">
          <ZincCard className="p-4 flex flex-col gap-2.5">
            <h3 className="text-[0.9rem] font-bold text-[#0E1A3B]">Cadastrar local</h3>
            <ZincInput label="Nome do salão/buffet" value={venueName} onChange={(e) => setVenueName(e.target.value)} placeholder="Ex.: Espaço Jardim" />
            <ZincInput label="Endereço" value={venueAddr} onChange={(e) => setVenueAddr(e.target.value)} placeholder="Rua, número e bairro" />
            <ZincInput label="Horário de montagem" value={venueHours} onChange={(e) => setVenueHours(e.target.value)} />
            <ZincInput label="Restrições do local" value={venueRestrictions} onChange={(e) => setVenueRestrictions(e.target.value)} placeholder="Ex.: Proibido pregos" />
            <ZincButton
              size="sm"
              onClick={() => {
                if (!venueName.trim()) {
                  onNotify('Informe o nome do local.', 'warning');
                  return;
                }
                addVenue({
                  nome: venueName.trim(),
                  tipo: 'salao',
                  endereco: venueAddr.trim() || 'A confirmar',
                  contato: 'Portaria',
                  horarioMontagem: venueHours,
                  acessoCaminhao: true,
                  temElevador: false,
                  energia220v: true,
                  restricoes: venueRestrictions.trim() || 'Sem restrições cadastradas.',
                });
                setVenueName('');
                setVenueAddr('');
                setVenueRestrictions('');
                onNotify('Local de evento cadastrado!', 'success');
              }}
            >
              <Plus className="w-3.5 h-3.5" />
              Salvar local
            </ZincButton>
          </ZincCard>

          <div className="grid grid-cols-2 gap-3 min-h-0 overflow-auto">
            {venues.map((v) => {
              const crew = suggestDeliveryCrew(80, 120);
              return (
                <ZincCard key={v.id} className="p-4 flex flex-col gap-2 text-[0.76rem]">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-bold text-[0.9rem] text-[#0E1A3B]">{v.nome}</p>
                      <p className="text-[#526082]">{v.endereco}</p>
                    </div>
                    <ZincStatusTag label={`${v.eventosRealizados} eventos`} bg="#E8EEFC" color="#163BB8" />
                  </div>
                  <div className="flex flex-wrap gap-1.5 text-[0.68rem]">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#F1F5FC] font-semibold">
                      <Truck className="w-3 h-3" />
                      {v.acessoCaminhao ? 'Aceita caminhão' : 'Só VUC / van'}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-[#F1F5FC] font-semibold">
                      {v.temElevador ? 'Com elevador' : 'Térreo / escada'}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-[#F1F5FC] font-semibold">
                      Montagem: {v.horarioMontagem}
                    </span>
                  </div>
                  <p className="text-[0.72rem] text-[#B45309] bg-[#FEF3C7] rounded-lg p-2 flex items-start gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                    {v.restricoes}
                  </p>
                  <p className="text-[0.68rem] text-[#526082]">
                    Sugestão operacional: {crew.montadores} montador(es), chegar {crew.antecedenciaHoras}h antes.
                  </p>
                </ZincCard>
              );
            })}
          </div>
        </div>
      )}

      {/* 4. CANCELAMENTO ESCALONADO & TABELA DE DANOS */}
      {section === 'danos' && (
        <div className="flex-1 min-h-0 grid grid-cols-[20rem_1fr] gap-3">
          <ZincCard className="p-4 flex flex-col gap-3">
            <h3 className="text-[0.9rem] font-bold text-[#0E1A3B]">
              Simulador de cancelamento escalonado
            </h3>
            <ZincInput
              label="Dias de antecedência até o evento"
              type="number"
              min={0}
              value={cancelDaysBefore}
              onChange={(e) => setCancelDaysBefore(Math.max(0, Number(e.target.value) || 0))}
            />
            <div className="rounded-xl bg-[#F5F8FE] border border-[#DCE3F2] p-3 text-[0.76rem] space-y-1">
              <p className="font-bold text-[#0E1A3B]">{cancelPreview.faixaLabel}</p>
              <p className="text-[#B45309]">
                Retenção do sinal: <strong>{cancelPreview.retencaoPercent}%</strong> ({formatBRL(cancelPreview.retencaoCents)})
              </p>
              <p className="text-[#15803D]">
                Reembolso/crédito: <strong>{formatBRL(cancelPreview.reembolsoCents)}</strong>
              </p>
              <p className="text-[0.68rem] text-[#526082] pt-1">
                Remarcações grátis permitidas: {rentalRules.remarcacoesGratis} · Tolerância de quebra em louças: {rentalRules.toleranciaQuebraLoucaPercent}%
              </p>
            </div>
          </ZincCard>

          <ZincCard className="p-4 flex flex-col gap-2 min-h-0 overflow-hidden">
            <h3 className="text-[0.9rem] font-bold text-[#0E1A3B]">
              Tabela de danos e cobrança automática ({damageRules.length})
            </h3>
            <div className="flex-1 min-h-0 overflow-auto divide-y divide-[#F1F5FC] border border-[#DCE3F2] rounded-xl">
              {damageRules.map((dr) => (
                <div key={dr.id} className="px-3.5 py-2.5 flex items-center justify-between text-[0.76rem]">
                  <div>
                    <p className="font-bold text-[#0E1A3B]">
                      {dr.categoria} — {dr.tipoDano}
                    </p>
                    <p className="text-[0.69rem] text-[#526082]">
                      Foto obrigatória acima de {formatBRL(dr.exigeFotoAcimaCents)} ·{' '}
                      {dr.aproveitavel ? 'Peça aproveitável' : 'Baixa definitiva'}
                    </p>
                  </div>
                  <ZincStatusTag
                    label={
                      dr.modo === 'fixo'
                        ? `Fixo ${formatBRL(dr.valorFixoCents)}`
                        : dr.modo === 'percentual_reposicao'
                        ? `${dr.percentual}% reposição`
                        : '100% reposição'
                    }
                    bg="#FEF3C7"
                    color="#B45309"
                  />
                </div>
              ))}
            </div>
          </ZincCard>
        </div>
      )}
    </div>
  );
};
