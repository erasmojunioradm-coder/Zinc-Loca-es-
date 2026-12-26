import React, { useEffect, useMemo, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  ClipboardCheck,
  Image as ImageIcon,
  PackageCheck,
  Printer,
  Trash2,
} from 'lucide-react';
import { resolveCompanyDisplayName } from '../../config/brand.config';
import { ZincButton, ZincInput, ZincModal } from '../../shared/ui';
import { formatBRL } from '../../shared/utils/money';
import { printCurrentViewWithTitle } from '../../shared/utils/printDocument';
import { useAccessStore } from '../acesso/accessStore';
import { useCatalogStore } from '../catalogo/catalogStore';
import { useKitsGalleryStore } from '../kits_galeria/kitsGalleryStore';
import { useSensitivePermission } from '../acesso/permissions';
import {
  evaluateCheckoutEligibility,
  getReturnConferenceLines,
  getReturnLineLimit,
  validateReturnConference,
} from './rentalsStore';
import type { RentalContract, ReturnDamagePhoto } from './types';

function readImageAsCompactDataUrl(file: File, callback: (dataUrl: string) => void): void {
  const reader = new FileReader();
  reader.onload = () => {
    const rawUrl = typeof reader.result === 'string' ? reader.result : '';
    if (!rawUrl.startsWith('data:image/')) return;
    if (typeof Image === 'undefined' || typeof document === 'undefined') {
      callback(rawUrl);
      return;
    }
    const img = new Image();
    img.onload = () => {
      try {
        const maxSide = 720;
        const scale = Math.min(1, maxSide / Math.max(img.width || maxSide, img.height || maxSide));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          callback(rawUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        callback(canvas.toDataURL('image/jpeg', 0.82));
      } catch {
        callback(rawUrl);
      }
    };
    img.onerror = () => callback(rawUrl);
    img.src = rawUrl;
  };
  reader.readAsDataURL(file);
}

export const RentalOperationsModal: React.FC<{
  mode: 'saida' | 'devolucao' | null;
  rental: RentalContract | null;
  onClose: () => void;
  onCheckout: (recebedorNome: string, excecao: boolean) => boolean | void;
  onReturn: (
    conference: Array<{ lineId: string; okQty: number; brokenQty: number; lostQty: number }>,
    justificativa: string,
    options?: { waiveDamages?: boolean; damagePhotos?: ReturnDamagePhoto[] }
  ) => void;
}> = ({ mode, rental, onClose, onCheckout, onReturn }) => {
  const company = useAccessStore((s) => s.company);
  const printHeader = useAccessStore((s) => s.printHeader);
  const printFooter = useAccessStore((s) => s.printFooter);
  const kits = useKitsGalleryStore((s) => s.kits);
  const catalog = useCatalogStore((s) => s.items);
  const [recebedor, setRecebedor] = useState('');
  const [excecao, setExcecao] = useState(false);
  const [waiveDamages, setWaiveDamages] = useState(false);
  const [justificativa, setJustificativa] = useState('Item danificado/quebrado conferido na devolução');
  const [rows, setRows] = useState<
    Array<{ lineId: string; okQty: number; brokenQty: number; lostQty: number }>
  >([]);
  const [damagePhotos, setDamagePhotos] = useState<Record<string, string>>({});

  const canReleaseWithoutSignal = useSensitivePermission('liberarRetiradaSemSinal');
  const canWaiveDamages = useSensitivePermission('perdoarAtrasoOuDano');

  const returnLines = useMemo(
    () => (mode === 'devolucao' && rental ? getReturnConferenceLines(rental, kits, catalog) : []),
    [mode, rental, kits, catalog]
  );

  useEffect(() => {
    if (!rental) return;
    setRecebedor(rental.autorizadosResumo || rental.clienteNome);
    setExcecao(false);
    setDamagePhotos({});
    setRows(
      (mode === 'devolucao' ? returnLines : rental.itens).map((i) => ({
        lineId: i.id,
        okQty: getReturnLineLimit(i),
        brokenQty: 0,
        lostQty: 0,
      }))
    );
  }, [rental, mode, returnLines]);

  const checkoutEligibility = useMemo(
    () => (mode === 'saida' && rental ? evaluateCheckoutEligibility(rental) : null),
    [mode, rental]
  );

  const needsException = Boolean(mode === 'saida' && checkoutEligibility?.requiresException);

  useEffect(() => {
    if (!canReleaseWithoutSignal || !needsException) {
      setExcecao(false);
    }
  }, [canReleaseWithoutSignal, needsException]);

  if (!mode || !rental) return null;

  const returnValidation =
    mode === 'devolucao'
      ? validateReturnConference(rental, rows, { kits, catalog })
      : { ok: true, itemErrors: {} as Record<string, string> };

  const estimatedDamageCents = returnLines.reduce((sum, line) => {
    const r = rows.find((x) => x.lineId === line.id);
    if (!r || line.tipo !== 'produto') return sum;
    const broken = Number.isFinite(r.brokenQty) && r.brokenQty > 0 ? Math.floor(r.brokenQty) : 0;
    const lost = Number.isFinite(r.lostQty) && r.lostQty > 0 ? Math.floor(r.lostQty) : 0;
    return sum + (broken + lost) * line.valorReposicaoCents;
  }, 0);

  const effectiveException = needsException && canReleaseWithoutSignal && excecao;

  return (
    <ZincModal
      open={Boolean(mode && rental)}
      onClose={onClose}
      title={
        mode === 'saida'
          ? `Conferência de saída · ${rental.numero}`
          : `Conferência de devolução · ${rental.numero}`
      }
      subtitle={
        mode === 'saida'
          ? 'Confira item a item antes de liberar as peças para o cliente ou entrega.'
          : 'Registre itens OK, quebrados (vão p/ manutenção) ou perdidos (cobram reposição).'
      }
      maxWidthClass="max-w-[50rem]"
      hideHeaderOnPrint={mode === 'saida'}
    >
      {mode === 'saida' ? (
        <div className="flex flex-col gap-3">
          {/* Cabeçalho exclusivo do Romaneio impresso */}
          <div className="zinc-print-only border-b-2 border-[#163BB8] pb-3 mb-1">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="font-serif text-[1.2rem] font-bold text-[#0E1A3B]">
                  {resolveCompanyDisplayName(company.nomeFantasia)}
                </p>
                {printHeader.trim() && (
                  <p className="text-[0.7rem] text-[#163BB8] font-semibold whitespace-pre-line">
                    {printHeader}
                  </p>
                )}
                <p className="text-[0.72rem] text-[#526082] mt-0.5">
                  ROMANEIO DE SAÍDA E CONFERÊNCIA DE PEÇAS
                </p>
              </div>
              <div className="text-right text-[0.74rem]">
                <p className="font-bold text-[#163BB8] font-mono">{rental.numero}</p>
                <p className="text-[#0E1A3B] font-semibold">{rental.clienteNome}</p>
                <p className="text-[#526082] zinc-tabular">
                  Evento: {rental.dataEvento} · Devolução: {rental.dataDevolucaoPrevista}
                </p>
              </div>
            </div>
            <p className="text-[0.74rem] text-[#0E1A3B] mt-2">
              <strong>Quem retira / recebe:</strong> {recebedor || rental.clienteNome}
              {rental.localEvento ? ` · Local: ${rental.localEvento}` : ''}
            </p>
          </div>

          {checkoutEligibility && (
            <div className="grid grid-cols-2 gap-2 text-[0.74rem] zinc-no-print">
              <div
                className={`px-3 py-2 rounded-xl border ${
                  checkoutEligibility.contractSigned
                    ? 'bg-[#E7F8EE] border-[#BBF7D0] text-[#15803D]'
                    : 'bg-[#FEE2E2] border-[#FCA5A5] text-[#991B1B]'
                }`}
              >
                <span className="block text-[0.68rem] uppercase font-bold opacity-80">Contrato</span>
                <strong>
                  {checkoutEligibility.contractSigned ? 'Assinado ✓' : 'Pendente de assinatura'}
                </strong>
              </div>
              <div
                className={`px-3 py-2 rounded-xl border ${
                  checkoutEligibility.signalMet
                    ? 'bg-[#E7F8EE] border-[#BBF7D0] text-[#15803D]'
                    : 'bg-[#FEE2E2] border-[#FCA5A5] text-[#991B1B]'
                }`}
              >
                <span className="block text-[0.68rem] uppercase font-bold opacity-80">Sinal mínimo</span>
                <strong className="zinc-tabular">
                  {checkoutEligibility.signalMet
                    ? `Atingido (${formatBRL(checkoutEligibility.paidCents)}) ✓`
                    : `Pago ${formatBRL(checkoutEligibility.paidCents)} de ${formatBRL(checkoutEligibility.signalRequiredCents)}`}
                </strong>
              </div>
            </div>
          )}

          {needsException && checkoutEligibility && (
            <div
              role="alert"
              className={`p-3 rounded-xl border text-[0.76rem] zinc-no-print ${
                canReleaseWithoutSignal
                  ? 'bg-[#FEF3C7] border-[#FCD34D] text-[#92400E]'
                  : 'bg-[#FEE2E2] border-[#FCA5A5] text-[#991B1B]'
              }`}
            >
              <strong>Atenção — travas de saída pendentes:</strong>{' '}
              {checkoutEligibility.reasons.join(' e ')}.
              {canReleaseWithoutSignal ? (
                <>
                  {' '}Para liberar mesmo assim, marque a autorização excepcional (registrada na auditoria).
                  <label className="mt-1.5 flex items-center gap-2 font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={effectiveException}
                      onChange={(e) => setExcecao(e.target.checked)}
                      className="accent-[#D97706]"
                    />
                    Autorizo liberação excepcional registrada em auditoria
                  </label>
                </>
              ) : (
                <p className="mt-1 font-semibold text-[#B91C1C]">
                  Seu perfil de acesso não possui permissão para liberar saídas sem sinal completo e contrato assinado.
                </p>
              )}
            </div>
          )}

          <div className="zinc-no-print">
            <ZincInput
              label="Quem está retirando / recebendo?"
              value={recebedor}
              onChange={(e) => setRecebedor(e.target.value)}
            />
          </div>

          <div className="rounded-xl border border-[#DCE3F2] divide-y divide-[#F1F5FC] max-h-48 overflow-y-auto zinc-print-expand">
            {rental.itens.map((item) => (
              <div key={item.id} className="px-3.5 py-2 flex items-center justify-between text-[0.78rem] zinc-print-keep">
                <span className="font-semibold text-[#0E1A3B]">
                  {item.quantidade}× {item.nome}
                </span>
                <span className="inline-flex items-center gap-1 text-[#15803D] font-semibold">
                  <PackageCheck className="w-3.5 h-3.5" /> Conferido OK
                </span>
              </div>
            ))}
          </div>

          {/* Bloco de assinaturas exclusivo do Romaneio impresso */}
          <div className="zinc-print-only-grid grid-cols-2 gap-8 pt-8 text-center text-[0.72rem] text-[#526082] zinc-print-keep">
            <div>
              <div className="border-t border-[#0E1A3B] pt-1 font-semibold text-[#0E1A3B]">
                Conferido / Expedido por
              </div>
              <span>Data: ____/____/______ · Hora: ____:____</span>
            </div>
            <div>
              <div className="border-t border-[#0E1A3B] pt-1 font-semibold text-[#0E1A3B]">
                {recebedor || rental.clienteNome}
              </div>
              <span>Assinatura de recebimento · Doc.: __________</span>
            </div>
          </div>
          {printFooter.trim() && (
            <p className="zinc-print-only pt-2 border-t border-[#DCE3F2] text-center text-[0.68rem] text-[#526082] whitespace-pre-line">
              {printFooter}
            </p>
          )}

          <div className="flex items-center justify-between pt-2 border-t border-[#DCE3F2] zinc-no-print">
            <ZincButton
              size="sm"
              variant="secondary"
              onClick={() =>
                printCurrentViewWithTitle(
                  `Romaneio_${rental.numero}_${rental.clienteNome}`,
                  'a4-portrait'
                )
              }
            >
              <Printer className="w-3.5 h-3.5" />
              Imprimir romaneio
            </ZincButton>
            <div className="flex gap-2">
              <ZincButton variant="secondary" size="sm" onClick={onClose}>
                Cancelar
              </ZincButton>
              <ZincButton
                size="sm"
                disabled={needsException && (!canReleaseWithoutSignal || !effectiveException)}
                onClick={() => {
                  if (onCheckout(recebedor || rental.clienteNome, effectiveException) !== false) {
                    onClose();
                  }
                }}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Liberar saída (Na rua)
              </ZincButton>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="rounded-xl border border-[#DCE3F2] overflow-hidden">
            <table className="w-full text-left border-collapse text-[0.76rem]">
              <thead>
                <tr className="bg-[#F5F8FE] border-b border-[#DCE3F2] text-[0.68rem] uppercase text-[#526082]">
                  <th className="py-2 px-3">Item</th>
                  <th className="py-2 px-2 text-center">OK</th>
                  <th className="py-2 px-2 text-center">Quebrado</th>
                  <th className="py-2 px-2 text-center">Perdido</th>
                  <th className="py-2 px-3 text-right">Reposição</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5FC]">
                {returnLines.map((line) => {
                  const maxQty = getReturnLineLimit(line);
                  const rowError = returnValidation.itemErrors[line.id];
                  const r = rows.find((x) => x.lineId === line.id) ?? {
                    lineId: line.id,
                    okQty: maxQty,
                    brokenQty: 0,
                    lostQty: 0,
                  };
                  const updateRow = (patch: Partial<typeof r>) => {
                    setRows((prev) =>
                      prev.map((x) => (x.lineId === line.id ? { ...x, ...patch } : x))
                    );
                  };
                  const parseInput = (raw: string) => (raw === '' ? 0 : Number(raw));
                  return (
                    <tr key={line.id} className={rowError ? 'bg-[#FEF2F2]/60' : undefined}>
                      <td className="py-2 px-3 font-semibold text-[#0E1A3B]">
                        <div>
                          {line.nome}{' '}
                          <span className="text-[#7C88A8]">(retirado: {maxQty})</span>
                        </div>
                        {rowError && (
                          <p className="text-[0.68rem] font-semibold text-[#B91C1C] mt-0.5">
                            {rowError}
                          </p>
                        )}
                      </td>
                      <td className="py-2 px-2 text-center">
                        <input
                          type="number"
                          min={0}
                          max={maxQty}
                          step={1}
                          value={r.okQty}
                          onChange={(e) => updateRow({ okQty: parseInput(e.target.value) })}
                          className={`w-16 text-center rounded border px-1 py-0.5 ${
                            rowError ? 'border-[#DC2626]' : 'border-[#CED8EC]'
                          }`}
                        />
                      </td>
                      <td className="py-2 px-2 text-center">
                        <input
                          type="number"
                          min={0}
                          max={maxQty}
                          step={1}
                          value={r.brokenQty}
                          onChange={(e) => {
                            const b = parseInput(e.target.value);
                            const validBroken = Number.isInteger(b) && b >= 0 && b <= maxQty;
                            updateRow({
                              brokenQty: b,
                              okQty: validBroken ? Math.max(0, maxQty - b - Math.max(0, r.lostQty)) : 0,
                            });
                          }}
                          className={`w-16 text-center rounded border px-1 py-0.5 ${
                            rowError
                              ? 'border-[#DC2626] bg-[#FEF2F2]'
                              : 'border-[#FCD34D] bg-[#FEF9EC]'
                          }`}
                        />
                      </td>
                      <td className="py-2 px-2 text-center">
                        <input
                          type="number"
                          min={0}
                          max={maxQty}
                          step={1}
                          value={r.lostQty}
                          onChange={(e) => {
                            const l = parseInput(e.target.value);
                            const validLost = Number.isInteger(l) && l >= 0 && l <= maxQty;
                            updateRow({
                              lostQty: l,
                              okQty: validLost ? Math.max(0, maxQty - Math.max(0, r.brokenQty) - l) : 0,
                            });
                          }}
                          className={`w-16 text-center rounded border px-1 py-0.5 ${
                            rowError
                              ? 'border-[#DC2626] bg-[#FEF2F2]'
                              : 'border-[#FCA5A5] bg-[#FEF2F2]'
                          }`}
                        />
                      </td>
                      <td className="py-2 px-3 text-right zinc-tabular text-[#526082]">
                        {formatBRL(line.valorReposicaoCents)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {!returnValidation.ok && returnValidation.error && (
            <div className="p-2.5 rounded-xl bg-[#FEE2E2] border border-[#FCA5A5] text-[0.74rem] font-semibold text-[#991B1B]">
              {returnValidation.error}
            </div>
          )}

          {returnValidation.ok && estimatedDamageCents > 0 && (
            <div className="p-3 rounded-xl bg-[#FEE2E2] border border-[#FCA5A5] flex flex-col gap-2 text-[0.76rem] text-[#991B1B]">
              <strong>
                Cobrança de reposição apurada: {formatBRL(estimatedDamageCents)} (quebrados vão automaticamente para Manutenção).
              </strong>
              <label className={`flex items-center gap-2 text-[0.74rem] font-semibold ${
                !canWaiveDamages ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
              }`}>
                <input
                  type="checkbox"
                  checked={waiveDamages}
                  disabled={!canWaiveDamages}
                  onChange={(e) => setWaiveDamages(e.target.checked)}
                  className="accent-[#B0185A]"
                />
                Perdoar cobrança de reposição / avarias do cliente
                {!canWaiveDamages && (
                  <span className="text-[0.68rem] text-[#B91C1C] font-normal">
                    (Sem permissão de perdoar atrasos ou danos)
                  </span>
                )}
              </label>
              <ZincInput
                label="Justificativa"
                value={justificativa}
                onChange={(e) => setJustificativa(e.target.value)}
              />
            </div>
          )}

          {returnLines.some((line) => {
            const row = rows.find((x) => x.lineId === line.id);
            return line.tipo === 'produto' && row && (row.brokenQty > 0 || row.lostQty > 0);
          }) && (
            <div className="p-3 rounded-xl bg-[#F5F8FE] border border-[#DCE3F2] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-[0.76rem] font-bold text-[#0E1A3B]">
                    Comparativo Visual · Catálogo × Avaria na Devolução
                  </p>
                  <p className="text-[0.68rem] text-[#526082]">
                    Anexe a foto do dano para registro permanente junto à foto original do catálogo.
                  </p>
                </div>
              </div>

              <div className="space-y-2.5 max-h-[16rem] overflow-y-auto pr-1">
                {returnLines.map((line) => {
                  const row = rows.find((x) => x.lineId === line.id);
                  if (!row || line.tipo !== 'produto' || (row.brokenQty <= 0 && row.lostQty <= 0)) {
                    return null;
                  }
                  const catalogItem = catalog.find((p) => p.id === line.productId);
                  const catalogPhotoUrl = catalogItem?.fotos?.[0]?.dataUrl;
                  const damageUrl = damagePhotos[line.id];
                  const inputId = `damage-photo-${line.id.replace(/[^a-zA-Z0-9_-]/g, '_')}`;

                  return (
                    <div
                      key={line.id}
                      className="rounded-xl bg-white border border-[#DCE3F2] p-2.5 space-y-2"
                    >
                      <div className="flex items-center justify-between text-[0.74rem]">
                        <strong className="text-[#0E1A3B]">{line.nome}</strong>
                        <span className="text-[#B91C1C] font-semibold zinc-tabular">
                          {row.brokenQty > 0 ? `${row.brokenQty} quebrada(s)` : ''}
                          {row.brokenQty > 0 && row.lostQty > 0 ? ' · ' : ''}
                          {row.lostQty > 0 ? `${row.lostQty} perdida(s)` : ''}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <div className="rounded-lg border border-[#DCE3F2] bg-[#F8FAFC] p-2 flex flex-col gap-1.5">
                          <span className="text-[0.66rem] font-bold uppercase text-[#526082]">
                            Referência do Catálogo
                          </span>
                          {catalogPhotoUrl ? (
                            <img
                              src={catalogPhotoUrl}
                              alt={line.nome}
                              className="w-full h-28 object-cover rounded-md border border-[#E2E8F0]"
                            />
                          ) : (
                            <div className="w-full h-28 rounded-md border border-dashed border-[#CBD5E1] flex flex-col items-center justify-center text-[#7C88A8] text-[0.68rem] text-center px-2">
                              <ImageIcon className="w-5 h-5 mb-1 opacity-70" />
                              <span>Sem foto cadastrada ({line.codigo})</span>
                            </div>
                          )}
                        </div>

                        <div className="rounded-lg border border-[#DCE3F2] bg-[#F8FAFC] p-2 flex flex-col gap-1.5">
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[0.66rem] font-bold uppercase text-[#526082]">
                              Evidência na Devolução
                            </span>
                            {damageUrl && (
                              <button
                                type="button"
                                onClick={() =>
                                  setDamagePhotos((prev) => {
                                    const next = { ...prev };
                                    delete next[line.id];
                                    return next;
                                  })
                                }
                                className="inline-flex items-center gap-0.5 text-[0.65rem] text-[#B91C1C] hover:underline cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                                Remover
                              </button>
                            )}
                          </div>
                          {damageUrl ? (
                            <img
                              src={damageUrl}
                              alt={`Avaria em ${line.nome}`}
                              className="w-full h-28 object-cover rounded-md border border-[#FCA5A5]"
                            />
                          ) : (
                            <label
                              htmlFor={inputId}
                              className="w-full h-28 rounded-md border border-dashed border-[#93C5FD] bg-white hover:bg-[#EFF6FF] flex flex-col items-center justify-center text-[#163BB8] text-[0.7rem] font-semibold text-center px-2 cursor-pointer transition-colors"
                            >
                              <Camera className="w-5 h-5 mb-1" />
                              <span>Anexar foto da avaria</span>
                              <input
                                id={inputId}
                                type="file"
                                accept="image/*"
                                capture="environment"
                                className="hidden"
                                onChange={(e) => {
                                  const file = e.target.files?.[0];
                                  if (!file) return;
                                  readImageAsCompactDataUrl(file, (dataUrl) => {
                                    setDamagePhotos((prev) => ({
                                      ...prev,
                                      [line.id]: dataUrl,
                                    }));
                                  });
                                  e.target.value = '';
                                }}
                              />
                            </label>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2 border-t border-[#DCE3F2]">
            <ZincButton variant="secondary" size="sm" onClick={onClose}>
              Cancelar
            </ZincButton>
            <ZincButton
              size="sm"
              disabled={!returnValidation.ok}
              onClick={() => {
                if (!returnValidation.ok) return;
                const recordedAtIso = new Date().toISOString();
                const attachedPhotos: ReturnDamagePhoto[] = returnLines
                  .map((line) => {
                    const url = damagePhotos[line.id];
                    if (!url) return null;
                    return {
                      lineId: line.id,
                      produtoId: line.productId,
                      produtoNome: line.nome,
                      photoDataUrl: url,
                      recordedAtIso,
                    };
                  })
                  .filter((x): x is ReturnDamagePhoto => Boolean(x));

                onReturn(rows, justificativa, {
                  waiveDamages,
                  damagePhotos: attachedPhotos,
                });
                onClose();
              }}
            >
              <ClipboardCheck className="w-3.5 h-3.5" />
              Concluir devolução
            </ZincButton>
          </div>
        </div>
      )}
    </ZincModal>
  );
};
