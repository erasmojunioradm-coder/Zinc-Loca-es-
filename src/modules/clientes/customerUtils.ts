import { onlyDigits } from '../../shared/utils/validators';
import { parseLocalDateToUtcMs } from '../../shared/utils/dates';
import type { Customer } from './types';

/** Detecta duplicidade por CPF/CNPJ ou telefone/WhatsApp (ignora anonimizados). */
export function findDuplicateCustomers(
  customers: Customer[],
  candidate: { documento?: string; telefone?: string },
  ignoreId?: string
): Customer[] {
  const docDigits = onlyDigits(candidate.documento ?? '');
  const phoneDigits = onlyDigits(candidate.telefone ?? '');

  return customers.filter((c) => {
    if (c.anonimizado || (ignoreId && c.id === ignoreId)) return false;
    const cDoc = onlyDigits(c.documento);
    const cPhone = onlyDigits(c.telefone);
    const matchDoc = docDigits.length >= 11 && cDoc === docDigits;
    const matchPhone = phoneDigits.length >= 10 && cPhone === phoneDigits;
    return matchDoc || matchPhone;
  });
}

/** Mescla duas fichas de cliente mantendo histórico, endereços, autorizados e totais. */
export function mergeCustomerRecords(primary: Customer, secondary: Customer): Customer {
  const uniqueTags = Array.from(new Set([...primary.etiquetas, ...secondary.etiquetas]));
  const uniqueLocations = Array.from(
    new Set([...primary.locaisFrequentes, ...secondary.locaisFrequentes])
  );
  const lastDate =
    !primary.ultimaLocacaoData
      ? secondary.ultimaLocacaoData
      : !secondary.ultimaLocacaoData
      ? primary.ultimaLocacaoData
      : primary.ultimaLocacaoData >= secondary.ultimaLocacaoData
      ? primary.ultimaLocacaoData
      : secondary.ultimaLocacaoData;

  return {
    ...primary,
    email: primary.email || secondary.email,
    instagram: primary.instagram || secondary.instagram,
    documento: primary.documento || secondary.documento,
    rg: primary.rg || secondary.rg,
    dataNascimento: primary.dataNascimento || secondary.dataNascimento,
    etiquetas: uniqueTags,
    enderecos: [...primary.enderecos, ...secondary.enderecos],
    documentos: [...primary.documentos, ...secondary.documentos],
    autorizados: [...primary.autorizados, ...secondary.autorizados],
    locaisFrequentes: uniqueLocations,
    observacoes: [primary.observacoes, secondary.observacoes].filter(Boolean).join(' · '),
    clienteDeRisco: primary.clienteDeRisco || secondary.clienteDeRisco,
    riscoMotivo: [primary.riscoMotivo, secondary.riscoMotivo].filter(Boolean).join(' / '),
    pendenciasAbertasCents: primary.pendenciasAbertasCents + secondary.pendenciasAbertasCents,
    totalGastoCents: primary.totalGastoCents + secondary.totalGastoCents,
    locacoesCount: primary.locacoesCount + secondary.locacoesCount,
    ultimaLocacaoData: lastDate,
    historico: [...primary.historico, ...secondary.historico].sort((a, b) =>
      b.data.localeCompare(a.data)
    ),
    atualizadoEm: new Date().toISOString(),
  };
}

/** Filtra clientes que fazem aniversário em determinado mês (1..12). */
export function getBirthdaysOfMonth(customers: Customer[], month1to12: number): Customer[] {
  const mm = String(month1to12).padStart(2, '0');
  return customers.filter(
    (c) => !c.anonimizado && c.dataNascimento && c.dataNascimento.slice(5, 7) === mm
  );
}

/** Filtra clientes sem locar há pelo menos N meses (para campanhas de reativação). */
export function getInactiveCustomers(
  customers: Customer[],
  referenceDateIso: string,
  monthsThreshold = 3
): Customer[] {
  const refMs = parseLocalDateToUtcMs(referenceDateIso);
  const cutoffMs = monthsThreshold * 30 * 86_400_000;
  return customers.filter((c) => {
    if (c.anonimizado || !c.ultimaLocacaoData) return false;
    const lastMs = parseLocalDateToUtcMs(c.ultimaLocacaoData);
    return refMs - lastMs >= cutoffMs;
  });
}

/** Gera payload JSON de exportação de dados pessoais do cliente (LGPD). */
export function buildCustomerLgpdExport(customer: Customer): string {
  return JSON.stringify(
    {
      exportadoEm: new Date().toISOString(),
      baseLegal: 'Art. 18 da LGPD (portabilidade / acesso do titular)',
      titular: {
        codigo: customer.codigo,
        tipo: customer.tipo,
        nome: customer.nome,
        documento: customer.documento,
        telefone: customer.telefone,
        email: customer.email,
        instagram: customer.instagram,
        dataNascimento: customer.dataNascimento,
        enderecos: customer.enderecos,
        consentimento: customer.lgpdConsentimento,
        dataConsentimento: customer.lgpdDataConsentimento,
      },
      resumoHistorico: customer.historico,
    },
    null,
    2
  );
}
