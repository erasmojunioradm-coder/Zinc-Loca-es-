import type { CompanyInfo, RentalRules } from '../acesso/types';
import type { Customer } from '../clientes/types';
import type { RentalContract } from '../locacao/types';
import { resolveCompanyDisplayName } from '../../config/brand.config';
import { formatBRL } from '../../shared/utils/money';
import { DEFAULT_DAMAGE_TABLE } from './defaults';
import type {
  ContractAttachment,
  ContractDocumentTemplate,
  ContractRenderedClause,
  RentalContractDocument,
} from './types';

function formatBrDate(iso: string): string {
  const parts = iso.split('-');
  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : iso;
}

function buildLateRuleText(rules: RentalRules): string {
  const base =
    rules.atrasoTipo === 'valor_unico'
      ? `taxa única de ${formatBRL(rules.atrasoValorCentavos || 5000)} por atraso`
      : rules.atrasoTipo === 'percentual_dia'
      ? `${rules.atrasoPercentDia || 5}% do valor da locação por dia de atraso`
      : `valor fixo de ${formatBRL(rules.atrasoValorCentavos || 5000)} por dia de atraso`;

  return `${base}, com carência de ${rules.atrasoCarenciaHoras}h e teto máximo de ${rules.atrasoTetoPercent}% do contrato. Após ${rules.diasNaoDevolvida} dias de atraso, a peça é considerada não devolvida.`;
}

function buildCancellationText(rules: RentalRules): string {
  return `30 dias ou mais de antecedência: retenção de ${rules.cancelamentoFaixa30DiasPercent}% do sinal; 15 dias: ${rules.cancelamentoFaixa15DiasPercent}%; menos de 7 dias: ${rules.cancelamentoFaixa7DiasPercent}%. Direito a ${rules.remarcacoesGratis} remarcação(ões) grátis conforme disponibilidade.`;
}

function substituteVars(text: string, vars: Record<string, string>): string {
  return text.replace(/\{\{([^}]+)\}\}/g, (_match, rawKey) => {
    const key = String(rawKey).trim();
    return vars[key] ?? `{{${key}}}`;
  });
}

export function buildTemplateVars(
  rental: RentalContract,
  company: CompanyInfo,
  customer: Customer | undefined,
  rules: RentalRules
): Record<string, string> {
  const itensResumo = rental.itens
    .map(
      (i) =>
        `${i.quantidade}x ${i.nome} (${i.codigo}) — locação ${formatBRL(i.valorUnitarioCents)}/un · reposição ${formatBRL(i.valorReposicaoCents)}/un`
    )
    .join('; ');

  return {
    'empresa.nome': resolveCompanyDisplayName(company.nomeFantasia),
    'empresa.documento': company.documento || 'Não informado',
    'empresa.endereco': company.endereco || 'Endereço comercial',
    'empresa.telefone': company.telefone || 'Não informado',
    'cliente.nome': rental.clienteNome,
    'cliente.documento': customer?.documento || 'Não informado',
    'cliente.telefone': rental.clienteTelefone || customer?.telefone || 'Não informado',
    'cliente.autorizados': rental.autorizadosResumo || 'Somente o titular',
    'evento.tipo': rental.eventoTipo,
    'evento.local': `${rental.localEvento}${rental.enderecoEntrega ? ` — ${rental.enderecoEntrega}` : ''}`,
    data_retirada: `${formatBrDate(rental.dataRetirada)} às ${rental.horaRetirada}`,
    data_evento: `${formatBrDate(rental.dataEvento)} às ${rental.horaEvento}`,
    data_devolucao: `${formatBrDate(rental.dataDevolucaoPrevista)} às ${rental.horaDevolucao}`,
    itens: itensResumo || 'Nenhum item listado',
    valor_total: formatBRL(rental.totalCents),
    valor_sinal: `${formatBRL(rental.sinalSugeridoCents)} (${rental.sinalPercent}%)`,
    valor_saldo: formatBRL(rental.saldoCents),
    valor_caucao: formatBRL(rental.caucaoCents),
    regra_atraso: buildLateRuleText(rules),
    politica_cancelamento: buildCancellationText(rules),
  };
}

export function buildContractContentFromRental(
  rental: RentalContract,
  company: CompanyInfo,
  customer: Customer | undefined,
  rules: RentalRules,
  template: ContractDocumentTemplate
): {
  introducao: string;
  clausulas: ContractRenderedClause[];
  anexos: ContractAttachment[];
} {
  const vars = buildTemplateVars(rental, company, customer, rules);
  const activeClauses = template.clausulas.filter((c) => c.ativa || c.obrigatoria);

  const clausulas: ContractRenderedClause[] = activeClauses.map((clause, index) => ({
    numero: index + 1,
    titulo: clause.titulo,
    texto: substituteVars(clause.texto, vars),
  }));

  const anexos: ContractAttachment[] = [
    {
      codigo: 'A',
      titulo: 'Romaneio de saída e conferência',
      resumo: `${rental.itens.length} linha(s) · Retirada ${formatBrDate(rental.dataRetirada)} às ${rental.horaRetirada}`,
      linhas: rental.itens.map(
        (i) => `${i.codigo} · ${i.nome} — Qtd: ${i.quantidade} · Estado saída: A (conferir na retirada)`
      ),
    },
    {
      codigo: 'B',
      titulo: 'Tabela de danos e valores de reposição',
      resumo: 'Valores de referência para avaria, perda ou uso inadequado.',
      linhas: [
        ...DEFAULT_DAMAGE_TABLE.map(
          (d) => `[${d.categoria}] ${d.tipoDano}: ${d.regraCobranca} (${d.aproveitavel ? 'aproveitável' : 'baixa'})`
        ),
        ...rental.itens.map(
          (i) => `Reposição ${i.codigo} (${i.nome}): ${formatBRL(i.valorReposicaoCents)} por unidade`
        ),
      ],
    },
    {
      codigo: 'C',
      titulo: 'Termo de devolução',
      resumo: `Devolução prevista para ${formatBrDate(rental.dataDevolucaoPrevista)} às ${rental.horaDevolucao}`,
      linhas: [
        'Declaro que os itens listados no Anexo A foram devolvidos e conferidos na data efetiva de retorno.',
        `Situação atual na conferência: ${rental.itens.reduce((s, i) => s + i.returnedOkQty, 0)} OK · ${rental.itens.reduce((s, i) => s + i.returnedBrokenQty, 0)} quebrados · ${rental.itens.reduce((s, i) => s + i.returnedLostQty, 0)} perdidos.`,
        'Assinatura na devolução: _______________________________   Data: ____/____/______',
      ],
    },
    {
      codigo: 'D',
      titulo: 'Política de cancelamento e remarcação',
      resumo: `Tolerância de quebra em louças: ${rules.toleranciaQuebraLoucaPercent}%`,
      linhas: [
        `• Antecedência de 30 dias ou mais: retenção de ${rules.cancelamentoFaixa30DiasPercent}% do sinal.`,
        `• Antecedência entre 15 e 29 dias: retenção de ${rules.cancelamentoFaixa15DiasPercent}% do sinal.`,
        `• Antecedência inferior a 7 dias: retenção de ${rules.cancelamentoFaixa7DiasPercent}% do sinal.`,
        `• Remarcação grátis: até ${rules.remarcacoesGratis} vez(es), sujeito à disponibilidade do estoque.`,
      ],
    },
  ];

  return {
    introducao: substituteVars(template.cabecalhoIntro, vars),
    clausulas,
    anexos,
  };
}

/** Snapshot canônico usado para gerar e validar o selo SHA-256 imutável do contrato. */
export function buildContractCanonicalSnapshot(doc: Pick<
  RentalContractDocument,
  | 'numero'
  | 'versao'
  | 'rentalNumero'
  | 'clienteNome'
  | 'clienteDocumento'
  | 'totalCents'
  | 'sinalCents'
  | 'saldoCents'
  | 'caucaoCents'
  | 'dataRetirada'
  | 'dataEvento'
  | 'dataDevolucaoPrevista'
  | 'itensResumo'
  | 'introducao'
  | 'clausulas'
>): string {
  return JSON.stringify({
    numero: doc.numero,
    versao: doc.versao,
    rentalNumero: doc.rentalNumero,
    clienteNome: doc.clienteNome,
    clienteDocumento: doc.clienteDocumento,
    totalCents: doc.totalCents,
    sinalCents: doc.sinalCents,
    saldoCents: doc.saldoCents,
    caucaoCents: doc.caucaoCents,
    dataRetirada: doc.dataRetirada,
    dataEvento: doc.dataEvento,
    dataDevolucaoPrevista: doc.dataDevolucaoPrevista,
    itensResumo: doc.itensResumo,
    introducao: doc.introducao,
    clausulas: doc.clausulas,
  });
}

/** Garante que os valores do contrato conferem exatamente com os da locação. */
export function contractMatchesRentalValues(
  doc: RentalContractDocument,
  rental: RentalContract
): boolean {
  return (
    doc.totalCents === rental.totalCents &&
    doc.sinalCents === rental.sinalSugeridoCents &&
    doc.saldoCents === rental.saldoCents &&
    doc.caucaoCents === rental.caucaoCents &&
    doc.dataRetirada === rental.dataRetirada &&
    doc.dataDevolucaoPrevista === rental.dataDevolucaoPrevista
  );
}

/** Helper para montar texto de envio via WhatsApp. */
export function buildContractWhatsAppText(doc: RentalContractDocument): string {
  const lines = [
    `Olá, ${doc.clienteNome}! Segue o resumo do seu *Contrato ${doc.numero}* (Locação ${doc.rentalNumero}):`,
    `• Retirada/entrega: ${formatBrDate(doc.dataRetirada)}`,
    `• Evento: ${formatBrDate(doc.dataEvento)}`,
    `• Devolução prevista: ${formatBrDate(doc.dataDevolucaoPrevista)}`,
    `• Valor único total: *${formatBRL(doc.totalCents)}* (Saldo: ${formatBRL(doc.saldoCents)})`,
  ];
  if (doc.codigoVerificacao) {
    lines.push(`• Assinado eletronicamente — Código: *${doc.codigoVerificacao}*`);
  } else {
    lines.push('• Situação: aguardando sua assinatura eletrônica simples.');
  }
  lines.push('Estou anexando o PDF completo com as 16 cláusulas e os anexos A–D.');
  return lines.join('\n');
}
