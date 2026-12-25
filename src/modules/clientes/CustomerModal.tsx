import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  GitMerge,
  MapPin,
  Plus,
  Save,
  ShieldAlert,
  Trash2,
  UserCheck,
} from 'lucide-react';
import {
  ZincButton,
  ZincInput,
  ZincModal,
  ZincSelect,
  ZincStatusTag,
  ZincTabs,
} from '../../shared/ui';
import { formatBRL, parseBRLToCents } from '../../shared/utils/money';
import { maskCEP, maskCpfOrCnpj, maskPhoneBR } from '../../shared/utils/masks';
import { isValidCNPJ, isValidCPF, onlyDigits } from '../../shared/utils/validators';
import { generateId } from '../../shared/utils/codes';
import { todayLocal } from '../../shared/utils/dates';
import {
  buildCustomerLgpdExport,
  findDuplicateCustomers,
} from './customerUtils';
import { CUSTOMER_ORIGINS, CUSTOMER_TAGS } from './defaults';
import { useCustomersStore } from './customersStore';
import type {
  AuthorizedPickupPerson,
  Customer,
  CustomerAddress,
  CustomerOrigin,
  CustomerTag,
  CustomerType,
} from './types';

function emptyDraft(): Omit<Customer, 'id' | 'codigo' | 'criadoEm' | 'atualizadoEm' | 'demonstracao'> {
  return {
    tipo: 'PF',
    nome: '',
    documento: '',
    rg: '',
    dataNascimento: null,
    telefone: '',
    email: '',
    instagram: '',
    origem: 'WhatsApp',
    etiquetas: [],
    enderecos: [],
    documentos: [
      { id: `doc-${generateId().slice(0, 6)}`, tipo: 'rg_cpf', label: 'RG / CPF do responsável', status: 'pendente' },
      { id: `doc-${generateId().slice(0, 6)}`, tipo: 'comprovante_residencia', label: 'Comprovante de residência', status: 'pendente' },
    ],
    autorizados: [],
    locaisFrequentes: [],
    preferenciasEstilo: '',
    preferenciasCores: '',
    restricoes: '',
    observacoes: '',
    clienteDeRisco: false,
    riscoMotivo: '',
    limiteCreditoCents: 500000,
    pendenciasAbertasCents: 0,
    totalGastoCents: 0,
    locacoesCount: 0,
    ultimaLocacaoData: null,
    historico: [],
    lgpdConsentimento: true,
    lgpdDataConsentimento: todayLocal(),
    anonimizado: false,
  };
}

export const CustomerModal: React.FC<{
  open: boolean;
  editingCustomer: Customer | null;
  onClose: () => void;
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ open, editingCustomer, onClose, onNotify }) => {
  const customers = useCustomersStore((s) => s.customers);
  const saveCustomer = useCustomersStore((s) => s.saveCustomer);
  const mergeInto = useCustomersStore((s) => s.mergeInto);
  const anonymizeLgpd = useCustomersStore((s) => s.anonymizeLgpd);

  const [tab, setTab] = useState('Dados');
  const [draft, setDraft] = useState(emptyDraft);
  const [creditText, setCreditText] = useState('5.000,00');

  // New address state
  const [cepInput, setCepInput] = useState('');
  const [addrLabel, setAddrLabel] = useState('');
  const [addrStreet, setAddrStreet] = useState('');
  const [addrNum, setAddrNum] = useState('');
  const [addrBairro, setAddrBairro] = useState('');
  const [addrCity, setAddrCity] = useState('');
  const [addrUf, setAddrUf] = useState('SP');
  const [addrRef, setAddrRef] = useState('');
  const [cepLoading, setCepLoading] = useState(false);

  // New authorized pickup person
  const [autNome, setAutNome] = useState('');
  const [autDoc, setAutDoc] = useState('');
  const [autTel, setAutTel] = useState('');

  useEffect(() => {
    if (!open) return;
    setTab('Dados');
    if (editingCustomer) {
      setDraft({ ...editingCustomer });
      setCreditText(formatBRL(editingCustomer.limiteCreditoCents, { withSymbol: false }));
    } else {
      setDraft(emptyDraft());
      setCreditText('5.000,00');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editingCustomer?.id]);

  const docDigits = onlyDigits(draft.documento);
  const docValid =
    docDigits.length === 0
      ? null
      : draft.tipo === 'PF'
      ? docDigits.length === 11 && isValidCPF(draft.documento)
      : docDigits.length === 14 && isValidCNPJ(draft.documento);

  const duplicates = useMemo(
    () => findDuplicateCustomers(customers, { documento: draft.documento, telefone: draft.telefone }, editingCustomer?.id),
    [customers, draft.documento, draft.telefone, editingCustomer?.id]
  );

  const handleLookupCep = async () => {
    const clean = onlyDigits(cepInput);
    if (clean.length !== 8) {
      onNotify('Digite um CEP com 8 números.', 'warning');
      return;
    }
    setCepLoading(true);
    try {
      const resp = await fetch(`https://viacep.com.br/ws/${clean}/json/`, {
        signal: AbortSignal.timeout(8000),
      });
      if (!resp.ok) {
        onNotify(
          `Não foi possível consultar o CEP (HTTP ${resp.status}). Preencha manualmente.`,
          'warning'
        );
        return;
      }
      const data = (await resp.json()) as {
        erro?: boolean | string;
        logradouro?: string;
        bairro?: string;
        localidade?: string;
        uf?: string;
      };
      if (data.erro === true || data.erro === 'true') {
        onNotify('CEP não encontrado. Preencha manualmente.', 'warning');
      } else {
        setAddrStreet(data.logradouro ?? '');
        setAddrBairro(data.bairro ?? '');
        setAddrCity(data.localidade ?? '');
        setAddrUf(data.uf ?? 'SP');
        onNotify('Endereço preenchido automaticamente pelo CEP!', 'success');
      }
    } catch (err) {
      const isTimeout =
        (err instanceof DOMException || err instanceof Error) && err.name === 'TimeoutError';
      onNotify(
        isTimeout
          ? 'A consulta de CEP demorou demais para responder. Preencha manualmente.'
          : 'Sem conexão para buscar CEP — preencha manualmente.',
        isTimeout ? 'warning' : 'info'
      );
    } finally {
      setCepLoading(false);
    }
  };

  const handleAddAddress = () => {
    if (!addrStreet.trim()) {
      onNotify('Informe o logradouro do endereço.', 'warning');
      return;
    }
    const queryMaps = encodeURIComponent(`${addrStreet} ${addrNum} ${addrCity} ${addrUf}`);
    const addr: CustomerAddress = {
      id: `end-${generateId().slice(0, 6)}`,
      tipo: 'evento',
      apelido: addrLabel.trim() || 'Endereço de entrega',
      cep: cepInput,
      logradouro: addrStreet.trim(),
      numero: addrNum.trim(),
      complemento: '',
      bairro: addrBairro.trim(),
      cidade: addrCity.trim(),
      uf: addrUf.trim(),
      pontoReferencia: addrRef.trim(),
      linkMapa: `https://maps.google.com/?q=${queryMaps}`,
    };
    setDraft((prev) => ({
      ...prev,
      enderecos: [...prev.enderecos, addr],
      locaisFrequentes: Array.from(new Set([...prev.locaisFrequentes, addr.apelido])),
    }));
    setCepInput('');
    setAddrLabel('');
    setAddrStreet('');
    setAddrNum('');
    setAddrBairro('');
    setAddrCity('');
    setAddrRef('');
  };

  const handleAddAuthorized = () => {
    if (!autNome.trim()) {
      onNotify('Informe o nome da pessoa autorizada.', 'warning');
      return;
    }
    const person: AuthorizedPickupPerson = {
      id: `aut-${generateId().slice(0, 6)}`,
      nome: autNome.trim(),
      documento: autDoc.trim(),
      telefone: autTel.trim(),
    };
    setDraft((prev) => ({ ...prev, autorizados: [...prev.autorizados, person] }));
    setAutNome('');
    setAutDoc('');
    setAutTel('');
    onNotify(`"${person.nome}" adicionado(a) como autorizado(a) a retirar.`, 'success');
  };

  const toggleTag = (tag: CustomerTag) => {
    setDraft((prev) => ({
      ...prev,
      etiquetas: prev.etiquetas.includes(tag)
        ? prev.etiquetas.filter((t) => t !== tag)
        : [...prev.etiquetas, tag],
    }));
  };

  const handleSave = () => {
    if (!draft.nome.trim()) {
      setTab('Dados');
      onNotify('Informe o nome do cliente.', 'warning');
      return;
    }
    const saved = saveCustomer({
      ...draft,
      id: editingCustomer?.id,
      codigo: editingCustomer?.codigo,
      limiteCreditoCents: parseBRLToCents(creditText) ?? draft.limiteCreditoCents,
    });
    onNotify(
      editingCustomer ? `Ficha de "${saved.nome}" atualizada!` : `Cliente "${saved.nome}" cadastrado!`,
      'success'
    );
    onClose();
  };

  const handleExportLgpd = () => {
    if (!editingCustomer) return;
    const json = buildCustomerLgpdExport(editingCustomer);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lgpd_${editingCustomer.codigo.toLowerCase()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    onNotify('Dados do cliente exportados conforme LGPD.', 'success');
  };

  return (
    <ZincModal
      open={open}
      onClose={onClose}
      title={editingCustomer ? `${editingCustomer.nome} · ${editingCustomer.codigo}` : 'Novo cliente'}
      subtitle={
        editingCustomer?.pendenciasAbertasCents
          ? `Atenção: pendência em aberto de ${formatBRL(editingCustomer.pendenciasAbertasCents)}`
          : 'Ficha completa em abas com validação CPF/CNPJ, autorizados, checklist e LGPD.'
      }
      maxWidthClass="max-w-[58rem]"
    >
      <div className="flex flex-col gap-3 max-h-[70vh] min-h-0">
        {duplicates.length > 0 && (
          <div className="p-2.5 rounded-xl bg-[#FEF3C7] border border-[#FCD34D] flex items-center justify-between gap-3 text-[0.75rem] text-[#92400E] shrink-0">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>
                Duplicidade detectada com <strong>{duplicates[0].nome}</strong> ({duplicates[0].codigo}) pelo CPF/CNPJ ou telefone.
              </span>
            </div>
            {editingCustomer && (
              <ZincButton
                size="sm"
                variant="secondary"
                onClick={() => {
                  mergeInto(duplicates[0].id, editingCustomer.id);
                  onNotify(`Fichas mescladas em "${duplicates[0].nome}"!`, 'success');
                  onClose();
                }}
              >
                <GitMerge className="w-3.5 h-3.5" />
                Mesclar
              </ZincButton>
            )}
          </div>
        )}

        <ZincTabs
          tabs={['Dados', 'Endereços', 'Documentos', 'Autorizados', 'Preferências', 'Financeiro', 'Histórico', 'LGPD']}
          activeTab={tab}
          onChange={setTab}
        />

        <div className="flex-1 min-h-[17rem] max-h-[22rem] overflow-y-auto pr-1">
          {tab === 'Dados' && (
            <div className="grid grid-cols-3 gap-3">
              <ZincSelect
                label="Tipo de pessoa"
                value={draft.tipo}
                onChange={(e) => setDraft({ ...draft, tipo: e.target.value as CustomerType })}
                options={[
                  { value: 'PF', label: 'Pessoa Física (CPF)' },
                  { value: 'PJ', label: 'Pessoa Jurídica (CNPJ)' },
                ]}
              />
              <div className="col-span-2">
                <ZincInput
                  label="Nome completo / Razão social *"
                  value={draft.nome}
                  onChange={(e) => setDraft({ ...draft, nome: e.target.value })}
                />
              </div>
              <div>
                <ZincInput
                  label={draft.tipo === 'PF' ? 'CPF' : 'CNPJ'}
                  placeholder={draft.tipo === 'PF' ? '000.000.000-00' : '00.000.000/0000-00'}
                  value={draft.documento}
                  onChange={(e) => setDraft({ ...draft, documento: maskCpfOrCnpj(e.target.value) })}
                />
                {docValid === false && (
                  <p className="text-[0.68rem] text-[#DC2626] mt-0.5 font-semibold">
                    {draft.tipo === 'PF' ? 'CPF inválido' : 'CNPJ inválido'}
                  </p>
                )}
                {docValid === true && (
                  <p className="text-[0.68rem] text-[#15803D] mt-0.5 font-semibold inline-flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3" /> Documento válido
                  </p>
                )}
              </div>
              <ZincInput
                label="RG (opcional)"
                value={draft.rg}
                onChange={(e) => setDraft({ ...draft, rg: e.target.value })}
              />
              <ZincInput
                label="Data de nascimento"
                type="date"
                value={draft.dataNascimento ?? ''}
                onChange={(e) => setDraft({ ...draft, dataNascimento: e.target.value || null })}
              />
              <ZincInput
                label="Telefone / WhatsApp *"
                value={draft.telefone}
                onChange={(e) => setDraft({ ...draft, telefone: maskPhoneBR(e.target.value) })}
              />
              <ZincInput
                label="E-mail"
                value={draft.email}
                onChange={(e) => setDraft({ ...draft, email: e.target.value })}
              />
              <ZincInput
                label="Instagram"
                placeholder="@cliente"
                value={draft.instagram}
                onChange={(e) => setDraft({ ...draft, instagram: e.target.value })}
              />
              <ZincSelect
                label="Origem do cliente"
                value={draft.origem}
                onChange={(e) => setDraft({ ...draft, origem: e.target.value as CustomerOrigin })}
                options={CUSTOMER_ORIGINS.map((o) => ({ value: o, label: o }))}
              />
              <div className="col-span-2 flex flex-col gap-1">
                <span className="text-[0.74rem] font-semibold text-[#2E3D66]">Etiquetas</span>
                <div className="flex flex-wrap gap-1.5">
                  {CUSTOMER_TAGS.map((tag) => {
                    const active = draft.etiquetas.includes(tag);
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => toggleTag(tag)}
                        className={`px-2.5 py-1 rounded-lg text-[0.72rem] font-semibold border cursor-pointer ${
                          active
                            ? 'bg-[#163BB8] text-white border-[#163BB8]'
                            : 'bg-white text-[#2E3D66] border-[#CED8EC]'
                        }`}
                      >
                        {tag}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {tab === 'Endereços' && (
            <div className="flex flex-col gap-3">
              <div className="grid grid-cols-4 gap-2 bg-[#F5F8FE] p-3 rounded-xl border border-[#DCE3F2] items-end">
                <div className="flex gap-1.5 items-end">
                  <ZincInput
                    label="CEP"
                    placeholder="00000-000"
                    value={cepInput}
                    onChange={(e) => setCepInput(maskCEP(e.target.value))}
                  />
                  <ZincButton size="sm" variant="secondary" onClick={() => void handleLookupCep()} disabled={cepLoading}>
                    {cepLoading ? '...' : 'CEP'}
                  </ZincButton>
                </div>
                <ZincInput label="Apelido / Local" placeholder="Ex.: Salão Aurora" value={addrLabel} onChange={(e) => setAddrLabel(e.target.value)} />
                <div className="col-span-2">
                  <ZincInput label="Rua / Avenida" value={addrStreet} onChange={(e) => setAddrStreet(e.target.value)} />
                </div>
                <ZincInput label="Número" value={addrNum} onChange={(e) => setAddrNum(e.target.value)} />
                <ZincInput label="Bairro" value={addrBairro} onChange={(e) => setAddrBairro(e.target.value)} />
                <ZincInput label="Cidade" value={addrCity} onChange={(e) => setAddrCity(e.target.value)} />
                <div className="flex gap-2 items-end">
                  <ZincInput label="Ref." value={addrRef} onChange={(e) => setAddrRef(e.target.value)} />
                  <ZincButton size="sm" onClick={handleAddAddress}>
                    <Plus className="w-3.5 h-3.5" />
                  </ZincButton>
                </div>
              </div>
              <div className="space-y-2">
                {draft.enderecos.map((e) => (
                  <div key={e.id} className="p-3 rounded-xl border border-[#DCE3F2] flex items-center justify-between text-[0.76rem]">
                    <div className="min-w-0">
                      <p className="font-bold text-[#0E1A3B] flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-[#163BB8]" />
                        {e.apelido}
                      </p>
                      <p className="text-[#2E3D66]">
                        {e.logradouro}, {e.numero} · {e.bairro} · {e.cidade}/{e.uf}
                      </p>
                      {e.pontoReferencia && <p className="text-[0.68rem] text-[#7C88A8]">Ref.: {e.pontoReferencia}</p>}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="inline-flex items-center gap-1 text-[0.7rem] text-[#1D4ED8] font-semibold">
                        <ExternalLink className="w-3 h-3" /> Mapa pronto
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setDraft((prev) => ({ ...prev, enderecos: prev.enderecos.filter((x) => x.id !== e.id) }))
                        }
                        className="text-[#7C88A8] hover:text-[#DC2626] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'Documentos' && (
            <div className="space-y-2">
              {draft.documentos.map((doc) => (
                <div key={doc.id} className="p-3 rounded-xl border border-[#DCE3F2] flex items-center justify-between gap-3 text-[0.78rem]">
                  <div>
                    <p className="font-bold text-[#0E1A3B]">{doc.label}</p>
                    <p className="text-[0.68rem] text-[#526082]">
                      {doc.nomeArquivo ?? 'Nenhum arquivo anexado'} {doc.validade ? `· validade ${doc.validade}` : ''}
                    </p>
                  </div>
                  <select
                    value={doc.status}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        documentos: prev.documentos.map((d) =>
                          d.id === doc.id ? { ...d, status: e.target.value as typeof doc.status } : d
                        ),
                      }))
                    }
                    className="rounded-lg border border-[#CED8EC] bg-white px-2.5 py-1 text-[0.74rem]"
                  >
                    <option value="pendente">Pendente</option>
                    <option value="validado">Validado</option>
                    <option value="vencido">Vencido</option>
                  </select>
                </div>
              ))}
            </div>
          )}

          {tab === 'Autorizados' && (
            <div className="flex flex-col gap-3">
              <div className="grid grid-cols-[1.4fr_1fr_1fr_auto] gap-2 items-end bg-[#F5F8FE] p-3 rounded-xl border border-[#DCE3F2]">
                <ZincInput label="Nome completo" value={autNome} onChange={(e) => setAutNome(e.target.value)} />
                <ZincInput label="Documento (CPF/RG)" value={autDoc} onChange={(e) => setAutDoc(e.target.value)} />
                <ZincInput label="Telefone" value={autTel} onChange={(e) => setAutTel(maskPhoneBR(e.target.value))} />
                <ZincButton size="sm" onClick={handleAddAuthorized}>
                  <UserCheck className="w-3.5 h-3.5" />
                  Adicionar
                </ZincButton>
              </div>
              <div className="space-y-2">
                {draft.autorizados.map((a) => (
                  <div key={a.id} className="p-3 rounded-xl border border-[#DCE3F2] flex items-center justify-between text-[0.78rem]">
                    <div>
                      <p className="font-bold text-[#0E1A3B]">{a.nome}</p>
                      <p className="text-[0.7rem] text-[#526082]">
                        Doc: {a.documento || '—'} · Tel: {a.telefone || '—'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((prev) => ({ ...prev, autorizados: prev.autorizados.filter((x) => x.id !== a.id) }))
                      }
                      className="text-[#7C88A8] hover:text-[#DC2626] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'Preferências' && (
            <div className="grid grid-cols-2 gap-3">
              <ZincInput
                label="Estilos preferidos"
                placeholder="Ex.: Clássico, Luxo, Boho"
                value={draft.preferenciasEstilo}
                onChange={(e) => setDraft({ ...draft, preferenciasEstilo: e.target.value })}
              />
              <ZincInput
                label="Paleta de cores"
                placeholder="Ex.: Branco, Dourado"
                value={draft.preferenciasCores}
                onChange={(e) => setDraft({ ...draft, preferenciasCores: e.target.value })}
              />
              <div className="col-span-2">
                <ZincInput
                  label="Restrições / observações de entrega"
                  value={draft.restricoes}
                  onChange={(e) => setDraft({ ...draft, restricoes: e.target.value })}
                />
              </div>
              <div className="col-span-2 p-3 rounded-xl border border-[#FECACA] bg-[#FEF2F2] flex flex-col gap-2">
                <label className="inline-flex items-center gap-2 text-[0.8rem] font-bold text-[#B91C1C] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.clienteDeRisco}
                    onChange={(e) => setDraft({ ...draft, clienteDeRisco: e.target.checked })}
                    className="accent-[#DC2626]"
                  />
                  <ShieldAlert className="w-4 h-4" />
                  Marcar como cliente de atenção / risco interno
                </label>
                {draft.clienteDeRisco && (
                  <ZincInput
                    label="Motivo interno (visível apenas para quem tem permissão)"
                    placeholder="Ex.: atraso recorrente ou dano não pago"
                    value={draft.riscoMotivo}
                    onChange={(e) => setDraft({ ...draft, riscoMotivo: e.target.value })}
                  />
                )}
              </div>
            </div>
          )}

          {tab === 'Financeiro' && (
            <div className="grid grid-cols-3 gap-3">
              <ZincInput
                label="Limite de crédito (R$)"
                value={creditText}
                onChange={(e) => setCreditText(e.target.value)}
              />
              <div className="p-3 rounded-xl bg-[#F5F8FE] border border-[#DCE3F2]">
                <p className="text-[0.7rem] text-[#526082]">Total já locado</p>
                <p className="text-[1.1rem] font-extrabold text-[#0E1A3B] zinc-tabular">
                  {formatBRL(draft.totalGastoCents)}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-[#FEF2F2] border border-[#FECACA]">
                <p className="text-[0.7rem] text-[#B91C1C]">Pendências em aberto</p>
                <p className="text-[1.1rem] font-extrabold text-[#B91C1C] zinc-tabular">
                  {formatBRL(draft.pendenciasAbertasCents)}
                </p>
              </div>
            </div>
          )}

          {tab === 'Histórico' && (
            <div className="rounded-xl border border-[#DCE3F2] divide-y divide-[#F1F5FC]">
              {draft.historico.length === 0 ? (
                <p className="p-6 text-center text-[0.76rem] text-[#7C88A8]">
                  Nenhuma locação ou orçamento registrado ainda para este cliente.
                </p>
              ) : (
                draft.historico.map((h) => (
                  <div key={h.id} className="px-3.5 py-2.5 flex items-center justify-between text-[0.78rem]">
                    <div>
                      <p className="font-bold text-[#0E1A3B]">
                        {h.codigo} · {h.descricao}
                      </p>
                      <p className="text-[0.68rem] text-[#526082]">{h.data}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-bold zinc-tabular text-[#0E1A3B]">{formatBRL(h.valorCents)}</p>
                      <ZincStatusTag label={h.status} />
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {tab === 'LGPD' && (
            <div className="flex flex-col gap-3">
              <div className="p-4 rounded-xl bg-[#F5F8FE] border border-[#DCE3F2] space-y-2 text-[0.78rem]">
                <label className="inline-flex items-center gap-2 font-bold text-[#0E1A3B] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.lgpdConsentimento}
                    onChange={(e) => setDraft({ ...draft, lgpdConsentimento: e.target.checked })}
                    className="accent-[#15803D]"
                  />
                  Titular autorizou tratamento dos dados para locações e atendimento (LGPD)
                </label>
                <p className="text-[0.72rem] text-[#526082]">
                  Data do consentimento: <strong>{draft.lgpdDataConsentimento ?? 'Não registrada'}</strong>
                </p>
              </div>

              {editingCustomer && (
                <div className="flex items-center gap-2">
                  <ZincButton size="sm" variant="secondary" onClick={handleExportLgpd}>
                    <Download className="w-3.5 h-3.5" />
                    Exportar dados do cliente (JSON)
                  </ZincButton>
                  <ZincButton
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      anonymizeLgpd(editingCustomer.id);
                      onNotify('Dados pessoais anonimizados conforme pedido LGPD.', 'info');
                      onClose();
                    }}
                  >
                    Anonimizar a pedido
                  </ZincButton>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 pt-3 border-t border-[#DCE3F2] shrink-0">
          <ZincButton variant="secondary" size="sm" onClick={onClose}>
            Cancelar
          </ZincButton>
          <ZincButton size="sm" onClick={handleSave}>
            <Save className="w-3.5 h-3.5" />
            Salvar ficha
          </ZincButton>
        </div>
      </div>
    </ZincModal>
  );
};
