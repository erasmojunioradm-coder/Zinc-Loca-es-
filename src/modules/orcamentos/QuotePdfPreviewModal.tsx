import React from 'react';
import { Copy, Mail, Printer, X } from 'lucide-react';
import { resolveCompanyDisplayName } from '../../config/brand.config';
import { ZincButton } from '../../shared/ui';
import { formatBRL } from '../../shared/utils/money';
import { buildPixBrCodeResult } from '../../shared/utils/pix';
import { printCurrentViewWithTitle } from '../../shared/utils/printDocument';
import { useAccessStore } from '../acesso/accessStore';
import type { QuoteRecord } from './types';

function brDate(iso: string): string {
  const p = iso.split('-');
  return p.length === 3 ? `${p[2]}/${p[1]}/${p[0]}` : iso;
}

export const QuotePdfPreviewModal: React.FC<{
  quote: QuoteRecord | null;
  onClose: () => void;
  onToggleUnit: (id: string) => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ quote, onClose, onToggleUnit, onNotify }) => {
  const company = useAccessStore((s) => s.company);
  const rules = useAccessStore((s) => s.rentalRules);
  const printHeader = useAccessStore((s) => s.printHeader);
  const printFooter = useAccessStore((s) => s.printFooter);

  if (!quote) return null;

  const companyDisplayName = resolveCompanyDisplayName(company.nomeFantasia);
  const sinalCents = Math.round((quote.totalCents * quote.sinalPercent) / 100);
  const pixResult = buildPixBrCodeResult({
    chavePix: company.chavePix,
    valorCents: sinalCents,
    ref: quote.numero,
    merchantName: company.nomeFantasia?.trim() || company.razaoSocial?.trim() || companyDisplayName,
    merchantCity: company.cidade,
    merchantAddressFallback: company.endereco,
  });

  const shareText = [
    `Olá, ${quote.clienteNome}! Segue a sua proposta *${quote.numero}* da *${companyDisplayName}*:`,
    `• Evento: ${quote.eventoTipo} (${brDate(quote.dataEvento)})`,
    `• Retirada: ${brDate(quote.dataRetirada)} · Devolução: ${brDate(quote.dataDevolucaoPrevista)}`,
    `• Valor único da locação (sem diária): *${formatBRL(quote.totalCents)}*`,
    `• Sinal (${quote.sinalPercent}%): ${formatBRL(sinalCents)} · Válido até ${brDate(quote.validadeAte)}`,
    'Para aprovar, responda este WhatsApp!',
  ].join('\n');

  const copyWhatsApp = async () => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareText);
      }
      onNotify(`Proposta ${quote.numero} copiada para WhatsApp!`, 'success');
    } catch {
      onNotify('Texto pronto! Permita a área de transferência.', 'warning');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#071342]/60 p-4 zinc-print-overlay">
      <div className="w-full max-w-[56rem] h-[90vh] bg-[#F1F5FC] rounded-2xl border border-[#DCE3F2] shadow-2xl overflow-hidden flex flex-col zinc-print-shell">
        <div className="flex items-center justify-between px-5 py-3 bg-white border-b border-[#DCE3F2] shrink-0 zinc-no-print">
          <div>
            <h2 className="text-[0.98rem] font-bold text-[#0E1A3B]">
              Proposta {quote.numero} · v{quote.versao}
            </h2>
            <p className="text-[0.72rem] text-[#526082]">{quote.clienteNome} · {quote.eventoTipo}</p>
          </div>
          <div className="flex items-center gap-2">
            <label className="inline-flex items-center gap-1.5 text-[0.72rem] text-[#2E3D66] cursor-pointer">
              <input
                type="checkbox"
                checked={quote.mostrarValorUnitario}
                onChange={() => onToggleUnit(quote.id)}
                className="accent-[#163BB8]"
              />
              Mostrar valor por item
            </label>
            <ZincButton size="sm" variant="secondary" onClick={() => void copyWhatsApp()}>
              <Copy className="w-3.5 h-3.5" />
              WhatsApp
            </ZincButton>
            <ZincButton
              size="sm"
              variant="secondary"
              onClick={() => {
                window.location.href = `mailto:?subject=${encodeURIComponent(`Orçamento ${quote.numero}`)}&body=${encodeURIComponent(shareText)}`;
              }}
            >
              <Mail className="w-3.5 h-3.5" />
              E-mail
            </ZincButton>
            <ZincButton
              size="sm"
              variant="gold"
              onClick={() =>
                printCurrentViewWithTitle(
                  `Orcamento_${quote.numero}_${quote.clienteNome}`,
                  'a4-portrait'
                )
              }
            >
              <Printer className="w-3.5 h-3.5" />
              Imprimir / PDF
            </ZincButton>
            <button type="button" onClick={onClose} className="p-1.5 rounded-lg text-[#526082] hover:bg-[#F1F5FC] cursor-pointer">
              <X className="w-4.5 h-4.5" />
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-auto p-5 zinc-print-document">
          <article className="bg-white rounded-xl border border-[#DCE3F2] shadow-sm p-8 space-y-5 text-[0.8rem] text-[#0E1A3B] zinc-print-page">
            <div className="rounded-xl p-5 text-white flex items-center justify-between" style={{ background: 'linear-gradient(120deg, #071342 0%, #2B1760 100%)' }}>
              <div>
                <p className="font-serif text-[1.6rem] font-bold leading-none">
                  {companyDisplayName}
                </p>
                <p className="text-[0.76rem] text-white/80 mt-1">
                  Proposta {quote.numero} · {quote.eventoTipo} · {quote.convidados} convidados
                </p>
                {printHeader.trim() && (
                  <p className="text-[0.68rem] text-[#F3DC9F] mt-0.5 whitespace-pre-line">
                    {printHeader}
                  </p>
                )}
              </div>
              <div className="text-right text-[0.75rem]">
                <p className="text-[#F3DC9F] font-bold">Válida até {brDate(quote.validadeAte)}</p>
                <p className="text-white/80">Local: {quote.localEvento}</p>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3 text-center">
              <div className="rounded-xl bg-[#F5F8FE] border border-[#DCE3F2] p-3">
                <p className="text-[0.66rem] uppercase font-bold text-[#526082]">Retirada / Entrega</p>
                <p className="font-bold text-[0.9rem]">{brDate(quote.dataRetirada)}</p>
              </div>
              <div className="rounded-xl bg-[#E8EEFC] border border-[#CED8EC] p-3">
                <p className="text-[0.66rem] uppercase font-bold text-[#163BB8]">Data do Evento</p>
                <p className="font-bold text-[0.9rem] text-[#163BB8]">{brDate(quote.dataEvento)}</p>
              </div>
              <div className="rounded-xl bg-[#F5F8FE] border border-[#DCE3F2] p-3">
                <p className="text-[0.66rem] uppercase font-bold text-[#526082]">Devolução prevista</p>
                <p className="font-bold text-[0.9rem]">{brDate(quote.dataDevolucaoPrevista)}</p>
              </div>
            </div>

            <table className="w-full text-left border-collapse border border-[#DCE3F2] rounded-lg overflow-hidden">
              <thead>
                <tr className="bg-[#F5F8FE] text-[0.7rem] font-bold uppercase text-[#526082] border-b border-[#DCE3F2]">
                  <th className="py-2 px-3">Item</th>
                  <th className="py-2 px-3 text-center">Qtd.</th>
                  {quote.mostrarValorUnitario && <th className="py-2 px-3 text-right">Unit.</th>}
                  {quote.mostrarValorUnitario && <th className="py-2 px-3 text-right">Subtotal</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F1F5FC]">
                {quote.itens.map((i) => (
                  <tr key={i.id}>
                    <td className="py-2 px-3 font-semibold">{i.nome} <span className="text-[0.68rem] text-[#7C88A8]">({i.codigo})</span></td>
                    <td className="py-2 px-3 text-center zinc-tabular">{i.quantidade}</td>
                    {quote.mostrarValorUnitario && <td className="py-2 px-3 text-right zinc-tabular">{formatBRL(i.valorUnitarioCents)}</td>}
                    {quote.mostrarValorUnitario && <td className="py-2 px-3 text-right zinc-tabular font-semibold">{formatBRL(i.valorUnitarioCents * i.quantidade)}</td>}
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="grid grid-cols-3 gap-3 zinc-print-keep">
              {quote.opcoesProposta.map((op) => (
                <div
                  key={op.nome}
                  className={`rounded-xl border p-3 ${
                    op.nome === 'Completo' ? 'border-[#163BB8] bg-[#E8EEFC]/50' : 'border-[#DCE3F2] bg-[#F5F8FE]'
                  }`}
                >
                  <p className="font-bold text-[#0E1A3B]">{op.nome}</p>
                  <p className="text-[0.68rem] text-[#526082] mt-0.5">{op.descricao}</p>
                  <p className="text-[1.05rem] font-extrabold text-[#163BB8] mt-2 zinc-tabular">
                    {formatBRL(op.valorTotalCents)}
                  </p>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-4 pt-3 border-t border-[#DCE3F2] zinc-print-keep">
              <div className="text-[0.72rem] text-[#2E3D66] space-y-1">
                <p className="font-bold text-[#0E1A3B]">Condições e cancelamento</p>
                <p>• Valor único pela locação (NÃO é diária).</p>
                <p>• Sinal de {quote.sinalPercent}% ({formatBRL(sinalCents)}) para reservar as datas.</p>
                <p>• Cancelamento: {rules.cancelamentoFaixa30DiasPercent}% (30d+) · {rules.cancelamentoFaixa15DiasPercent}% (15d) · {rules.cancelamentoFaixa7DiasPercent}% (&lt;7d).</p>
                <p className="font-bold text-[#163BB8] pt-1">Para aprovar, responda este WhatsApp!</p>
              </div>
              <div className="rounded-xl bg-[#F5F8FE] border border-[#DCE3F2] p-3 text-[0.68rem]">
                <p className="font-bold text-[#0E1A3B] mb-1">Pix copia e cola do sinal ({formatBRL(sinalCents)})</p>
                {pixResult.ok ? (
                  <>
                    <p className="text-[0.64rem] text-[#526082] mb-1">
                      Recebedor: {pixResult.merchantName} · {pixResult.merchantCity}
                    </p>
                    <p className="font-mono break-all text-[#2E3D66]">{pixResult.payload}</p>
                  </>
                ) : (
                  <p className="text-[#92400E]">{pixResult.error}</p>
                )}
              </div>
            </div>

            {printFooter.trim() && (
              <footer className="pt-2 border-t border-[#DCE3F2] text-center text-[0.68rem] text-[#526082] whitespace-pre-line">
                {printFooter}
              </footer>
            )}
          </article>
        </div>
      </div>
    </div>
  );
};
