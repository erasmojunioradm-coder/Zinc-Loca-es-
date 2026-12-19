import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  FileUp,
  Lock,
  Mail,
  PenTool,
  Printer,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import { ZincButton, ZincInput, ZincStatusTag } from '../../shared/ui';
import { formatBRL } from '../../shared/utils/money';
import { useAccessStore } from '../acesso/accessStore';
import { useCustomersStore } from '../clientes/customersStore';
import type { RentalContract } from '../locacao/types';
import { buildContractWhatsAppText } from './contractGenerator';
import { isContractLocked, useContractsStore } from './contractsStore';
import { CONTRACT_LEGAL_WARNING, CONTRACT_STATUS_META } from './defaults';
import { SignaturePadCanvas } from './SignaturePadCanvas';
import type { ContractTemplateKind, SignatureMethod } from './types';

const TEMPLATE_OPTIONS: Array<{ value: ContractTemplateKind; label: string }> = [
  { value: 'entrega_montagem', label: 'Entrega e montagem' },
  { value: 'retirada_cliente', label: 'Retirada pelo cliente' },
  { value: 'kit_tema', label: 'Kit / tema' },
  { value: 'rapida_balcao', label: 'Locação rápida de balcão' },
];

export const ContractPrintPreviewModal: React.FC<{
  open: boolean;
  rental: RentalContract | null;
  actorName: string;
  onClose: () => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ open, rental, actorName, onClose, onNotify }) => {
  const company = useAccessStore((s) => s.company);
  const rentalRules = useAccessStore((s) => s.rentalRules);
  const customers = useCustomersStore((s) => s.customers);

  const contracts = useContractsStore((s) => s.contracts);
  const generateFromRental = useContractsStore((s) => s.generateFromRental);
  const signOnScreen = useContractsStore((s) => s.signOnScreen);
  const attachSignedExternalFile = useContractsStore((s) => s.attachSignedExternalFile);
  const updateContractDirect = useContractsStore((s) => s.updateContractDirect);
  const simulateExternalTamper = useContractsStore((s) => s.simulateExternalTamper);
  const restoreOriginalSeal = useContractsStore((s) => s.restoreOriginalSeal);
  const checkIntegrity = useContractsStore((s) => s.checkIntegrity);

  const [selectedKind, setSelectedKind] = useState<ContractTemplateKind>('entrega_montagem');
  const [rightTab, setRightTab] = useState<'resumo' | 'assinar' | 'trava'>('assinar');
  const [sigMethod, setSigMethod] = useState<SignatureMethod>('tela');

  const [clientSigUrl, setClientSigUrl] = useState('');
  const [companySigUrl, setCompanySigUrl] = useState('');
  const [witness1, setWitness1] = useState('');
  const [witness2, setWitness2] = useState('');

  const [editAttemptTotal, setEditAttemptTotal] = useState('');
  const [lockMessage, setLockMessage] = useState<string | null>(null);

  const customer = useMemo(
    () => (rental ? customers.find((c) => c.id === rental.clienteId) : undefined),
    [customers, rental]
  );

  const doc = useMemo(() => {
    if (!rental) return null;
    return contracts.find((c) => c.rentalId === rental.id && c.status !== 'cancelado') ?? null;
  }, [contracts, rental]);

  if (!open || !rental) return null;

  const ensureGenerated = () =>
    generateFromRental(rental, selectedKind, company, customer, rentalRules, actorName);

  const locked = doc ? isContractLocked(doc) : false;
  const integrity = doc && doc.hashSha256 ? checkIntegrity(doc.id) : null;

  // Pagina as cláusulas em 3 blocos (Página 1: 1–6 · Página 2: 7–16 · Página 3: Anexos A–D e Assinaturas)
  const totalPages = 3;

  const handleSignOnScreen = () => {
    const active = doc ?? ensureGenerated();
    if (!clientSigUrl || !companySigUrl) {
      onNotify('Desenhe as duas assinaturas (cliente e empresa) para concluir.', 'warning');
      return;
    }
    const res = signOnScreen(
      active.id,
      {
        clienteNome: rental.clienteNome,
        clienteDataUrl: clientSigUrl,
        empresaNome: company.nomeFantasia || 'ZiNC Decor & Festas',
        empresaDataUrl: companySigUrl,
        testemunha1: witness1.trim() || undefined,
        testemunha2: witness2.trim() || undefined,
      },
      actorName
    );
    if (res.ok) {
      onNotify(
        `Contrato ${active.numero} assinado e travado! Código: ${res.codigoVerificacao}`,
        'success'
      );
      setRightTab('trava');
    }
  };

  const handleFileAttach = (e: React.ChangeEvent<HTMLInputElement>, method: Exclude<SignatureMethod, 'tela'>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const active = doc ?? ensureGenerated();
    const res = attachSignedExternalFile(active.id, method, file.name, file.size, actorName);
    if (res.ok) {
      onNotify(
        `Arquivo "${file.name}" anexado e selado com SHA-256!`,
        'success'
      );
      setRightTab('trava');
    }
  };

  const handleAttemptEdit = () => {
    const active = doc ?? ensureGenerated();
    const nextCents = Math.max(100, Math.round(Number(editAttemptTotal.replace(',', '.')) * 100) || active.totalCents + 1000);
    const result = updateContractDirect(active.id, { totalCents: nextCents }, actorName);
    if (!result.ok) {
      setLockMessage(result.error ?? 'Edição bloqueada.');
      onNotify('Bloqueado: contrato assinado só muda por Aditivo!', 'warning');
    } else {
      setLockMessage('Rascunho ainda não assinado: edição permitida.');
      onNotify('Valor do rascunho atualizado.', 'info');
    }
  };

  const handleCopyWhatsApp = async () => {
    const active = doc ?? ensureGenerated();
    const text = buildContractWhatsAppText(active);
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      }
      onNotify(`Resumo do contrato ${active.numero} copiado para WhatsApp!`, 'success');
    } catch {
      onNotify('Resumo gerado! Permita a área de transferência para copiar.', 'warning');
    }
  };

  const handleMailto = () => {
    const active = doc ?? ensureGenerated();
    const subject = encodeURIComponent(`Contrato ${active.numero} — ${company.nomeFantasia}`);
    const body = encodeURIComponent(buildContractWhatsAppText(active));
    const to = encodeURIComponent(active.clienteEmail || '');
    window.location.href = `mailto:${to}?subject=${subject}&body=${body}`;
    onNotify('Abrindo seu programa de e-mail com o contrato preenchido.', 'info');
  };

  const handlePrint = () => {
    if (!doc) ensureGenerated();
    window.print();
  };

  const stMeta = doc ? CONTRACT_STATUS_META[doc.status] : CONTRACT_STATUS_META.rascunho;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B0820]/60 backdrop-blur-[2px] p-4 zinc-print-overlay"
      role="dialog"
      aria-modal="true"
    >
      <div className="w-full max-w-[78rem] h-[92vh] bg-[#F3F2FA] rounded-2xl border border-[#ECEAF7] shadow-2xl overflow-hidden flex flex-col zinc-print-shell">
        {/* Topo */}
        <div className="flex items-center justify-between px-5 py-3 bg-white border-b border-[#ECEAF7] shrink-0 zinc-no-print">
          <div className="flex items-center gap-3 min-w-0">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-[1rem] font-bold text-[#1E1B3A] truncate">
                  {doc ? `Contrato ${doc.numero} (v${doc.versao})` : `Gerar contrato · ${rental.numero}`}
                </h2>
                <ZincStatusTag label={stMeta.label} bg={stMeta.bg} color={stMeta.color} />
                {locked && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#1E1B3A] text-white text-[0.68rem] font-semibold">
                    <Lock className="w-3 h-3" />
                    Travado
                  </span>
                )}
              </div>
              <p className="text-[0.72rem] text-[#6B6A86] truncate">
                {rental.clienteNome} · Valor único: {formatBRL(rental.totalCents)} · {CONTRACT_LEGAL_WARNING}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <ZincButton size="sm" variant="secondary" onClick={() => void handleCopyWhatsApp()}>
              <Copy className="w-3.5 h-3.5" />
              WhatsApp
            </ZincButton>
            <ZincButton size="sm" variant="secondary" onClick={handleMailto}>
              <Mail className="w-3.5 h-3.5" />
              E-mail
            </ZincButton>
            <ZincButton size="sm" variant="gold" onClick={handlePrint}>
              <Printer className="w-3.5 h-3.5" />
              Imprimir / PDF A4
            </ZincButton>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar"
              className="p-1.5 rounded-lg text-[#6B6A86] hover:bg-[#F3F2FA] cursor-pointer"
            >
              <X className="w-4.5 h-4.5" />
            </button>
          </div>
        </div>

        {/* Alerta de adulteração se o hash SHA-256 divergir */}
        {integrity && !integrity.valid && (
          <div className="shrink-0 flex items-center justify-between px-5 py-2 bg-[#FEE2E2] border-b border-[#FCA5A5] text-[#991B1B] text-[0.78rem] font-semibold zinc-no-print">
            <span className="inline-flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              ALERTA DE INTEGRIDADE: este contrato foi alterado fora do sistema (hash SHA-256 diferente do lacre original)!
            </span>
            <button
              type="button"
              onClick={() => doc && restoreOriginalSeal(doc.id)}
              className="px-2.5 py-1 rounded-lg bg-white border border-[#FCA5A5] text-[0.7rem] hover:bg-[#FEF2F2] cursor-pointer"
            >
              Restaurar original
            </button>
          </div>
        )}

        {/* Corpo: Prévia A4 à esquerda + Painel de assinatura/trava à direita */}
        <div className="flex-1 min-h-0 grid grid-cols-[1fr_24rem] gap-3 p-3 overflow-hidden zinc-print-grid">
          {/* Documento A4 com páginas e rubricas */}
          <div className="min-h-0 overflow-auto space-y-4 pr-1 zinc-print-document">
            {!doc ? (
              <div className="bg-white rounded-2xl border border-[#ECEAF7] p-8 flex flex-col items-center justify-center text-center gap-4 h-full">
                <PenTool className="w-10 h-10 text-[#5B2FD8]" />
                <div>
                  <h3 className="text-[1.05rem] font-bold text-[#1E1B3A]">
                    Escolha o modelo para gerar o contrato completo
                  </h3>
                  <p className="text-[0.8rem] text-[#6B6A86] max-w-md mt-1">
                    O sistema preenche automaticamente as 16 cláusulas numeradas e os 4 anexos (Romaneio, Tabela de danos, Termo de devolução e Política de cancelamento).
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-2 w-full max-w-md">
                  {TEMPLATE_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setSelectedKind(opt.value)}
                      className={`px-3 py-2.5 rounded-xl border text-[0.8rem] font-semibold cursor-pointer ${
                        selectedKind === opt.value
                          ? 'bg-[#EFEAFE] border-[#5B2FD8] text-[#5B2FD8]'
                          : 'bg-white border-[#DEDBF0] text-[#1E1B3A] hover:bg-[#FAF9FE]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
                <ZincButton variant="gold" onClick={ensureGenerated}>
                  Gerar contrato completo agora
                </ZincButton>
              </div>
            ) : (
              <>
                {/* Página 1 */}
                <article className="bg-white rounded-xl border border-[#E5E2F2] shadow-sm p-7 space-y-3 text-[0.76rem] text-[#1E1B3A] leading-relaxed zinc-print-page">
                  <header className="flex items-start justify-between border-b-2 border-[#5B2FD8] pb-3">
                    <div>
                      <p className="font-serif text-[1.4rem] font-bold text-[#1E1B3A] leading-none">
                        ZiNC <span className="text-[#B88628] text-[0.85rem]">Decor &amp; Festas</span>
                      </p>
                      <p className="text-[0.68rem] text-[#6B6A86] mt-1">
                        {company.razaoSocial} · {company.documento}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-bold text-[0.85rem] text-[#5B2FD8]">{doc.numero}</p>
                      <p className="text-[0.68rem] text-[#6B6A86]">
                        Locação {doc.rentalNumero} · Versão {doc.versao} · Modelo: {doc.templateNome}
                      </p>
                    </div>
                  </header>

                  <p className="text-[0.74rem] text-[#4B4968] italic">{doc.introducao}</p>

                  <div className="space-y-2">
                    {doc.clausulas.slice(0, 6).map((c) => (
                      <section key={c.numero}>
                        <h4 className="font-bold text-[#1E1B3A]">
                          CLÁUSULA {c.numero} — {c.titulo.toUpperCase()}
                        </h4>
                        <p className="text-[#3A3856]">{c.texto}</p>
                      </section>
                    ))}
                  </div>

                  <footer className="pt-3 mt-4 border-t border-[#ECEAF7] flex items-center justify-between text-[0.66rem] text-[#6B6A86]">
                    <span>Rubrica Locador: ________ · Rubrica Locatário: ________</span>
                    <span>
                      Página 1 de {totalPages} {doc.codigoVerificacao ? `· Verif.: ${doc.codigoVerificacao}` : ''}
                    </span>
                  </footer>
                </article>

                {/* Página 2 */}
                <article className="bg-white rounded-xl border border-[#E5E2F2] shadow-sm p-7 space-y-3 text-[0.76rem] text-[#1E1B3A] leading-relaxed zinc-print-page">
                  <header className="flex items-center justify-between border-b border-[#ECEAF7] pb-2 text-[0.7rem] text-[#6B6A86]">
                    <span className="font-bold text-[#1E1B3A]">Contrato {doc.numero} — Cláusulas 7 a {doc.clausulas.length}</span>
                    <span>{doc.clienteNome}</span>
                  </header>

                  <div className="space-y-2">
                    {doc.clausulas.slice(6).map((c) => (
                      <section key={c.numero}>
                        <h4 className="font-bold text-[#1E1B3A]">
                          CLÁUSULA {c.numero} — {c.titulo.toUpperCase()}
                        </h4>
                        <p className="text-[#3A3856]">{c.texto}</p>
                      </section>
                    ))}
                  </div>

                  <footer className="pt-3 mt-4 border-t border-[#ECEAF7] flex items-center justify-between text-[0.66rem] text-[#6B6A86]">
                    <span>Rubrica Locador: ________ · Rubrica Locatário: ________</span>
                    <span>
                      Página 2 de {totalPages} {doc.codigoVerificacao ? `· Verif.: ${doc.codigoVerificacao}` : ''}
                    </span>
                  </footer>
                </article>

                {/* Página 3: Anexos A–D + Assinaturas */}
                <article className="bg-white rounded-xl border border-[#E5E2F2] shadow-sm p-7 space-y-4 text-[0.74rem] text-[#1E1B3A] zinc-print-page">
                  <header className="flex items-center justify-between border-b border-[#ECEAF7] pb-2 text-[0.7rem] text-[#6B6A86]">
                    <span className="font-bold text-[#1E1B3A]">Anexos A–D e Assinaturas · {doc.numero}</span>
                    <span>{CONTRACT_LEGAL_WARNING}</span>
                  </header>

                  <div className="grid grid-cols-2 gap-3">
                    {doc.anexos.map((anexo) => (
                      <div key={anexo.codigo} className="rounded-lg border border-[#ECEAF7] bg-[#FAF9FE] p-3">
                        <p className="font-bold text-[#5B2FD8]">
                          ANEXO {anexo.codigo} — {anexo.titulo}
                        </p>
                        <p className="text-[0.67rem] text-[#6B6A86] mb-1.5">{anexo.resumo}</p>
                        <ul className="space-y-0.5 text-[0.67rem] text-[#3A3856]">
                          {anexo.linhas.slice(0, 6).map((l, idx) => (
                            <li key={idx}>• {l}</li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>

                  {/* Bloco de assinaturas */}
                  <div className="pt-3 border-t border-[#DEDBF0] grid grid-cols-2 gap-6 text-center">
                    <div>
                      {doc.assinaturaEmpresaDataUrl ? (
                        <img
                          src={doc.assinaturaEmpresaDataUrl}
                          alt="Assinatura Locadora"
                          className="h-14 mx-auto object-contain"
                        />
                      ) : (
                        <div className="h-14" />
                      )}
                      <div className="border-t border-[#1E1B3A] pt-1 font-bold text-[0.72rem]">
                        {doc.assinaturaEmpresaNome || company.nomeFantasia}
                      </div>
                      <p className="text-[0.64rem] text-[#6B6A86]">LOCADORA</p>
                    </div>

                    <div>
                      {doc.assinaturaClienteDataUrl ? (
                        <img
                          src={doc.assinaturaClienteDataUrl}
                          alt="Assinatura Locatário"
                          className="h-14 mx-auto object-contain"
                        />
                      ) : (
                        <div className="h-14" />
                      )}
                      <div className="border-t border-[#1E1B3A] pt-1 font-bold text-[0.72rem]">
                        {doc.assinaturaClienteNome || doc.clienteNome}
                      </div>
                      <p className="text-[0.64rem] text-[#6B6A86]">LOCATÁRIO(A)</p>
                    </div>
                  </div>

                  {(doc.testemunha1 || doc.testemunha2) && (
                    <div className="grid grid-cols-2 gap-6 text-[0.66rem] text-[#6B6A86] pt-1">
                      <p>Testemunha 1: {doc.testemunha1 || '________________'}</p>
                      <p>Testemunha 2: {doc.testemunha2 || '________________'}</p>
                    </div>
                  )}

                  {doc.hashSha256 && (
                    <div className="rounded-lg bg-[#F3F2FA] p-2.5 text-[0.64rem] text-[#4B4968] font-mono break-all">
                      Assinatura eletrônica simples · Verificação: <strong>{doc.codigoVerificacao}</strong> · SHA-256: {doc.hashSha256}
                    </div>
                  )}

                  <footer className="pt-2 border-t border-[#ECEAF7] flex items-center justify-between text-[0.66rem] text-[#6B6A86]">
                    <span>Rubrica Locador: ________ · Rubrica Locatário: ________</span>
                    <span>Página 3 de {totalPages}</span>
                  </footer>
                </article>
              </>
            )}
          </div>

          {/* Painel lateral de assinatura & trava */}
          <aside className="bg-white rounded-2xl border border-[#ECEAF7] p-4 flex flex-col gap-3 min-h-0 overflow-auto zinc-no-print">
            <div className="grid grid-cols-3 gap-1 bg-[#F3F2FA] p-1 rounded-xl shrink-0">
              {[
                { id: 'assinar', label: 'Assinatura' },
                { id: 'trava', label: 'Trava/Hash' },
                { id: 'resumo', label: 'Histórico' },
              ].map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setRightTab(t.id as typeof rightTab)}
                  className={`py-1.5 rounded-lg text-[0.72rem] font-bold cursor-pointer ${
                    rightTab === t.id ? 'bg-white text-[#5B2FD8] shadow-xs' : 'text-[#6B6A86]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {rightTab === 'assinar' && (
              <div className="flex flex-col gap-3">
                <div className="rounded-xl bg-[#EFEAFE] p-2.5 text-[0.7rem] text-[#4C1D95]">
                  <strong>Assinatura eletrônica simples:</strong> registra data/hora, usuário, código de verificação e hash SHA-256 imutável.
                </div>

                {locked ? (
                  <div className="rounded-xl bg-[#E7F8EE] border border-[#BBF7D0] p-3 text-[0.76rem] text-[#15803D] space-y-1">
                    <p className="font-bold flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4" />
                      Contrato assinado e selado!
                    </p>
                    <p className="text-[0.7rem]">Código: <strong>{doc?.codigoVerificacao}</strong></p>
                    <p className="text-[0.68rem]">
                      Método: {doc?.metodoAssinatura === 'tela' ? 'Assinado na tela' : doc?.arquivoExternoNome || 'Arquivo anexado'}
                    </p>
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-3 gap-1">
                      {[
                        { id: 'tela', label: 'Na tela' },
                        { id: 'papel_anexado', label: 'Papel' },
                        { id: 'externa_govbr', label: 'gov.br' },
                      ].map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setSigMethod(m.id as SignatureMethod)}
                          className={`py-1.5 rounded-lg border text-[0.7rem] font-semibold cursor-pointer ${
                            sigMethod === m.id
                              ? 'border-[#5B2FD8] bg-[#EFEAFE] text-[#5B2FD8]'
                              : 'border-[#DEDBF0] text-[#6B6A86]'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>

                    {sigMethod === 'tela' && (
                      <>
                        <SignaturePadCanvas
                          label={`Cliente (${rental.clienteNome})`}
                          onChange={setClientSigUrl}
                        />
                        <SignaturePadCanvas
                          label={`Empresa (${company.nomeFantasia})`}
                          onChange={setCompanySigUrl}
                        />
                        <div className="grid grid-cols-2 gap-2">
                          <ZincInput
                            label="Testemunha 1 (opc.)"
                            value={witness1}
                            onChange={(e) => setWitness1(e.target.value)}
                            placeholder="Nome"
                          />
                          <ZincInput
                            label="Testemunha 2 (opc.)"
                            value={witness2}
                            onChange={(e) => setWitness2(e.target.value)}
                            placeholder="Nome"
                          />
                        </div>
                        <ZincButton variant="gold" onClick={handleSignOnScreen}>
                          <PenTool className="w-3.5 h-3.5" />
                          Assinar e travar contrato
                        </ZincButton>
                      </>
                    )}

                    {(sigMethod === 'papel_anexado' || sigMethod === 'externa_govbr') && (
                      <div className="rounded-xl border border-dashed border-[#C7C2E4] bg-[#FAF9FE] p-4 text-center space-y-2.5">
                        <FileUp className="w-7 h-7 mx-auto text-[#5B2FD8]" />
                        <p className="text-[0.76rem] font-semibold text-[#1E1B3A]">
                          {sigMethod === 'externa_govbr'
                            ? 'Anexar PDF assinado (ex.: gov.br)'
                            : 'Anexar foto ou PDF assinado em papel'}
                        </p>
                        <p className="text-[0.68rem] text-[#6B6A86]">
                          Dica: primeiro clique em &quot;Imprimir / PDF A4&quot;, colha a assinatura e anexe o arquivo aqui.
                        </p>
                        <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#5B2FD8] text-white text-[0.75rem] font-semibold cursor-pointer hover:bg-[#4C22BA]">
                          <FileUp className="w-3.5 h-3.5" />
                          Selecionar arquivo assinado
                          <input
                            type="file"
                            accept=".pdf,image/*"
                            onChange={(e) => handleFileAttach(e, sigMethod)}
                            className="hidden"
                          />
                        </label>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {rightTab === 'trava' && (
              <div className="flex flex-col gap-3 text-[0.75rem]">
                <div
                  className={`rounded-xl border p-3 ${
                    integrity?.valid
                      ? 'bg-[#E7F8EE] border-[#BBF7D0] text-[#15803D]'
                      : integrity && !integrity.valid
                      ? 'bg-[#FEE2E2] border-[#FCA5A5] text-[#991B1B]'
                      : 'bg-[#FAF9FE] border-[#ECEAF7] text-[#6B6A86]'
                  }`}
                >
                  <p className="font-bold flex items-center gap-1.5">
                    {integrity?.valid ? (
                      <>
                        <ShieldCheck className="w-4 h-4" />
                        Arquivo íntegro (SHA-256 válido)
                      </>
                    ) : integrity && !integrity.valid ? (
                      <>
                        <AlertTriangle className="w-4 h-4" />
                        Adulteração externa detectada!
                      </>
                    ) : (
                      <>
                        <Lock className="w-4 h-4" />
                        Aguardando assinatura para selar
                      </>
                    )}
                  </p>
                  {doc?.hashSha256 && (
                    <p className="font-mono text-[0.63rem] break-all mt-1 opacity-85">
                      {doc.hashSha256}
                    </p>
                  )}
                </div>

                <div className="rounded-xl border border-[#ECEAF7] p-3 space-y-2">
                  <p className="font-bold text-[#1E1B3A]">Testar trava de edição pós-assinatura</p>
                  <ZincInput
                    label="Tentar mudar valor total (R$)"
                    value={editAttemptTotal}
                    onChange={(e) => setEditAttemptTotal(e.target.value)}
                    placeholder="Ex.: 999,00"
                  />
                  <ZincButton size="sm" variant="secondary" onClick={handleAttemptEdit}>
                    <Lock className="w-3.5 h-3.5" />
                    Tentar alterar diretamente
                  </ZincButton>
                  {lockMessage && (
                    <p className="text-[0.7rem] text-[#B45309] font-medium bg-[#FEF3C7] p-2 rounded-lg">
                      {lockMessage}
                    </p>
                  )}
                </div>

                {doc?.hashSha256 && (
                  <ZincButton
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      simulateExternalTamper(doc.id);
                      onNotify('Simulada alteração externa do arquivo — veja o alerta vermelho!', 'warning');
                    }}
                  >
                    <ShieldAlert className="w-3.5 h-3.5 text-[#B91C1C]" />
                    Simular alteração externa do PDF
                  </ZincButton>
                )}
              </div>
            )}

            {rightTab === 'resumo' && (
              <div className="flex flex-col gap-2">
                {doc?.historico.map((h) => (
                  <div key={h.id} className="rounded-lg border border-[#ECEAF7] p-2.5 text-[0.71rem]">
                    <p className="font-bold text-[#1E1B3A]">{h.acao}</p>
                    <p className="text-[#6B6A86]">{h.detalhe}</p>
                    <p className="text-[0.64rem] text-[#8E8AAE] mt-0.5">
                      {h.dataHora} · {h.usuario}
                    </p>
                  </div>
                ))}
                {!doc && (
                  <p className="text-[0.76rem] text-[#8E8AAE] text-center py-6">
                    Gere o contrato para acompanhar o histórico.
                  </p>
                )}
              </div>
            )}
          </aside>
        </div>
      </div>
    </div>
  );
};
