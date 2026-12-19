import React, { useMemo, useState } from 'react';
import { AlertTriangle, Eye, Save } from 'lucide-react';
import { ZincButton, ZincCard, ZincStatusTag } from '../../shared/ui';
import { useAccessStore } from '../acesso/accessStore';
import { useCustomersStore } from '../clientes/customersStore';
import { useRentalsStore } from '../locacao/rentalsStore';
import { buildContractContentFromRental } from './contractGenerator';
import { useContractsStore } from './contractsStore';
import { CONTRACT_LEGAL_WARNING, CONTRACT_VARIABLES_HELP } from './defaults';

export const ContractTemplatesManager: React.FC<{
  onNotify: (msg: string, tone?: 'info' | 'success' | 'warning') => void;
}> = ({ onNotify }) => {
  const templates = useContractsStore((s) => s.templates);
  const updateTemplateIntro = useContractsStore((s) => s.updateTemplateIntro);
  const updateTemplateClause = useContractsStore((s) => s.updateTemplateClause);
  const saveTemplateVersion = useContractsStore((s) => s.saveTemplateVersion);

  const company = useAccessStore((s) => s.company);
  const rentalRules = useAccessStore((s) => s.rentalRules);
  const rentals = useRentalsStore((s) => s.rentals);
  const customers = useCustomersStore((s) => s.customers);

  const [selectedId, setSelectedId] = useState(templates[0]?.id ?? '');
  const [selectedClauseId, setSelectedClauseId] = useState(templates[0]?.clausulas[0]?.id ?? '');
  const [showPreview, setShowPreview] = useState(false);

  const selectedTpl = useMemo(
    () => templates.find((t) => t.id === selectedId) ?? templates[0],
    [templates, selectedId]
  );

  const selectedClause = useMemo(
    () =>
      selectedTpl?.clausulas.find((c) => c.id === selectedClauseId) ??
      selectedTpl?.clausulas[0],
    [selectedTpl, selectedClauseId]
  );

  const previewRendered = useMemo(() => {
    if (!selectedTpl || !rentals[0]) return null;
    const sampleRental = rentals[0];
    const sampleCustomer = customers.find((c) => c.id === sampleRental.clienteId);
    return buildContractContentFromRental(
      sampleRental,
      company,
      sampleCustomer,
      rentalRules,
      selectedTpl
    );
  }, [selectedTpl, rentals, customers, company, rentalRules]);

  if (!selectedTpl) return null;

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3">
      <div className="shrink-0 flex items-center justify-between gap-3 px-3.5 py-2 rounded-xl bg-[#FEF3C7] border border-[#FCD34D] text-[#92400E] text-[0.76rem]">
        <span className="inline-flex items-center gap-2 font-semibold">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          {CONTRACT_LEGAL_WARNING}
        </span>
        <span className="text-[0.7rem] opacity-90 shrink-0">
          4 modelos oficiais · Cláusulas numeradas e variáveis automáticas
        </span>
      </div>

      <div className="flex-1 min-h-0 grid grid-cols-[16rem_17rem_1fr] gap-3">
        {/* Lista dos 4 modelos */}
        <ZincCard className="p-2.5 flex flex-col gap-1.5 min-h-0 overflow-auto">
          <p className="px-2 pt-1 text-[0.68rem] font-bold uppercase text-[#6B6A86]">
            Modelos de contrato
          </p>
          {templates.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => {
                setSelectedId(tpl.id);
                setSelectedClauseId(tpl.clausulas[0]?.id ?? '');
                setShowPreview(false);
              }}
              className={`text-left p-2.5 rounded-xl border transition-all cursor-pointer ${
                tpl.id === selectedTpl.id
                  ? 'bg-[#EFEAFE] border-[#5B2FD8]'
                  : 'bg-white border-[#ECEAF7] hover:bg-[#FAF9FE]'
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <p className="text-[0.78rem] font-bold text-[#1E1B3A] leading-tight">{tpl.nome}</p>
                <span className="text-[0.65rem] font-semibold text-[#5B2FD8] bg-white px-1.5 py-0.5 rounded-md border border-[#DEDBF0]">
                  {tpl.versao}
                </span>
              </div>
              <p className="text-[0.68rem] text-[#6B6A86] mt-1 line-clamp-2">{tpl.descricao}</p>
            </button>
          ))}
        </ZincCard>

        {/* Lista de cláusulas ligáveis/desligáveis */}
        <ZincCard className="p-2.5 flex flex-col gap-1 min-h-0 overflow-auto">
          <p className="px-2 pt-1 text-[0.68rem] font-bold uppercase text-[#6B6A86]">
            Cláusulas ({selectedTpl.clausulas.filter((c) => c.ativa || c.obrigatoria).length} ativas)
          </p>
          {selectedTpl.clausulas.map((cl) => (
            <div
              key={cl.id}
              onClick={() => {
                setSelectedClauseId(cl.id);
                setShowPreview(false);
              }}
              className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg border text-[0.73rem] cursor-pointer ${
                selectedClause?.id === cl.id && !showPreview
                  ? 'bg-[#EFEAFE] border-[#5B2FD8]'
                  : 'bg-white border-[#F3F2FA] hover:bg-[#FAF9FE]'
              }`}
            >
              <span className="truncate font-medium text-[#1E1B3A]">
                {cl.numero}. {cl.titulo}
              </span>
              <input
                type="checkbox"
                checked={cl.ativa || cl.obrigatoria}
                disabled={cl.obrigatoria}
                onClick={(e) => e.stopPropagation()}
                onChange={(e) =>
                  updateTemplateClause(selectedTpl.id, cl.id, { ativa: e.target.checked })
                }
                title={cl.obrigatoria ? 'Cláusula obrigatória' : 'Ligar / desligar cláusula'}
                className="accent-[#5B2FD8] cursor-pointer shrink-0"
              />
            </div>
          ))}
        </ZincCard>

        {/* Editor ou Pré-visualização */}
        <ZincCard className="p-4 flex flex-col gap-3 min-h-0 overflow-hidden">
          <div className="flex items-center justify-between gap-2 shrink-0">
            <div className="min-w-0">
              <h3 className="text-[0.95rem] font-bold text-[#1E1B3A] truncate">
                {selectedTpl.nome} · {selectedTpl.versao}
              </h3>
              <p className="text-[0.7rem] text-[#6B6A86]">
                Atualizado em {selectedTpl.atualizadoEm.split('-').reverse().join('/')}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <ZincButton
                size="sm"
                variant="secondary"
                onClick={() => setShowPreview((v) => !v)}
              >
                <Eye className="w-3.5 h-3.5" />
                {showPreview ? 'Editar cláusula' : 'Pré-visualizar'}
              </ZincButton>
              <ZincButton
                size="sm"
                onClick={() => {
                  const ver = saveTemplateVersion(selectedTpl.id);
                  onNotify(`Modelo "${selectedTpl.nome}" salvo como ${ver}!`, 'success');
                }}
              >
                <Save className="w-3.5 h-3.5" />
                Salvar nova versão
              </ZincButton>
            </div>
          </div>

          {!showPreview && selectedClause && (
            <div className="flex-1 min-h-0 flex flex-col gap-2.5 overflow-hidden">
              <div className="shrink-0">
                <label className="block text-[0.69rem] font-bold text-[#6B6A86] mb-1">
                  Texto de abertura do contrato
                </label>
                <textarea
                  value={selectedTpl.cabecalhoIntro}
                  onChange={(e) => updateTemplateIntro(selectedTpl.id, e.target.value)}
                  rows={2}
                  className="w-full rounded-xl border border-[#DEDBF0] bg-[#FAF9FE] p-2.5 text-[0.76rem] text-[#1E1B3A] focus:bg-white focus:border-[#5B2FD8] focus:outline-none resize-none"
                />
              </div>

              <div className="flex-1 min-h-0 flex flex-col gap-1">
                <div className="flex items-center justify-between">
                  <span className="text-[0.73rem] font-bold text-[#1E1B3A]">
                    Cláusula {selectedClause.numero} — {selectedClause.titulo}
                  </span>
                  {selectedClause.obrigatoria ? (
                    <ZincStatusTag label="Obrigatória" bg="#DBEAFE" color="#1D4ED8" />
                  ) : (
                    <ZincStatusTag label="Opcional (ligável)" bg="#E7F8EE" color="#15803D" />
                  )}
                </div>
                <textarea
                  value={selectedClause.texto}
                  onChange={(e) =>
                    updateTemplateClause(selectedTpl.id, selectedClause.id, { texto: e.target.value })
                  }
                  className="flex-1 min-h-0 w-full rounded-xl border border-[#DEDBF0] p-3 text-[0.8rem] text-[#1E1B3A] leading-relaxed resize-none focus:border-[#5B2FD8] focus:outline-none"
                />
              </div>

              <div className="shrink-0 flex flex-wrap gap-1 pt-1 border-t border-[#F3F2FA]">
                <span className="text-[0.66rem] font-bold text-[#6B6A86] mr-1 self-center">
                  Variáveis:
                </span>
                {CONTRACT_VARIABLES_HELP.slice(0, 10).map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() =>
                      updateTemplateClause(selectedTpl.id, selectedClause.id, {
                        texto: `${selectedClause.texto} ${v}`,
                      })
                    }
                    className="px-1.5 py-0.5 rounded bg-[#F3F2FA] hover:bg-[#EFEAFE] text-[0.64rem] font-mono text-[#5B2FD8] cursor-pointer"
                    title="Clique para inserir esta variável na cláusula"
                  >
                    {v}
                  </button>
                ))}
              </div>
            </div>
          )}

          {showPreview && previewRendered && (
            <div className="flex-1 min-h-0 overflow-auto rounded-xl border border-[#ECEAF7] bg-[#FAF9FE] p-4 space-y-2 text-[0.76rem] text-[#1E1B3A]">
              <p className="font-bold text-[#5B2FD8]">
                Prévia preenchida com exemplo ({rentals[0]?.numero}):
              </p>
              <p className="italic text-[#4B4968]">{previewRendered.introducao}</p>
              {previewRendered.clausulas.slice(0, 6).map((c) => (
                <div key={c.numero} className="pt-1.5 border-t border-[#ECEAF7]">
                  <p className="font-bold">
                    {c.numero}. {c.titulo}
                  </p>
                  <p className="text-[#4B4968]">{c.texto}</p>
                </div>
              ))}
              <p className="text-[0.7rem] text-[#6B6A86] pt-2">
                + {Math.max(0, previewRendered.clausulas.length - 6)} cláusula(s) e 4 anexos automáticos (A–D).
              </p>
            </div>
          )}
        </ZincCard>
      </div>
    </div>
  );
};
