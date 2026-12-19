import { describe, expect, it } from 'vitest';
import {
  addDaysLocal,
  addHoursLocal,
  computeEan13CheckDigit,
  diffDaysLocal,
  eventBus,
  formatBRL,
  formatDateBR,
  formatFriendlyNumber,
  generateAssetQrPayload,
  generateInternalCode,
  generateInternalEan13,
  getBrazilianHolidays,
  getWeekdayBR,
  isBrazilianHoliday,
  isValidCEP,
  isValidCNPJ,
  isValidCPF,
  isValidPhoneBR,
  maskCEP,
  maskCNPJ,
  maskCPF,
  maskPhoneBR,
  multiplyCents,
  parseBRLToCents,
  percentageOfCents,
  periodsOverlap,
  splitInstallmentsCents,
  sumCents,
} from '../src/shared/utils';

describe('Utilitários de dinheiro (centavos)', () => {
  it('soma e multiplica em centavos sem erro de ponto flutuante', () => {
    expect(sumCents(100, 250, 350)).toBe(700);
    expect(multiplyCents(1250, 3)).toBe(3750);
    expect(multiplyCents(1999, 100)).toBe(199900);
  });

  it('aplica percentual com arredondamento comercial half-up', () => {
    expect(percentageOfCents(10000, 12.5)).toBe(1250);
    expect(percentageOfCents(1000, 5)).toBe(50);
    expect(percentageOfCents(101, 50)).toBe(51); // 50.5 -> 51
  });

  it('formata e interpreta valores em Real (R$)', () => {
    expect(formatBRL(123456)).toBe('R$ 1.234,56');
    expect(formatBRL(0)).toBe('R$ 0,00');
    expect(parseBRLToCents('1.234,56')).toBe(123456);
    expect(parseBRLToCents('R$ 89,9')).toBe(8990);
    expect(parseBRLToCents('100')).toBe(10000);
    expect(parseBRLToCents('texto inválido')).toBeNull();
  });

  it('divide parcelas colocando o resto na 1ª parcela', () => {
    expect(splitInstallmentsCents(1000, 3)).toEqual([334, 333, 333]);
    expect(sumCents(...splitInstallmentsCents(10000, 7))).toBe(10000);
  });
});

describe('Utilitários de datas locais e feriados do Brasil', () => {
  it('soma dias e horas sem conversão de fuso', () => {
    expect(addDaysLocal('2026-12-30', 3)).toBe('2027-01-02');
    expect(addHoursLocal('2026-12-19', '22:00', 5)).toEqual({
      date: '2026-12-20',
      time: '03:00',
    });
    expect(formatDateBR('2026-12-19')).toBe('19/12/2026');
    expect(getWeekdayBR('2026-12-25', true)).toBe('Sex');
    expect(diffDaysLocal('2026-12-18', '2026-12-21')).toBe(3);
  });

  it('detecta sobreposição de períodos corretamente', () => {
    expect(periodsOverlap('2026-12-18', '2026-12-21', '2026-12-20', '2026-12-23')).toBe(true);
    expect(periodsOverlap('2026-12-18', '2026-12-21', '2026-12-21', '2026-12-23')).toBe(false);
    expect(
      periodsOverlap('2026-12-18T10:00', '2026-12-18T14:00', '2026-12-18T13:00', '2026-12-18T16:00')
    ).toBe(true);
    expect(
      periodsOverlap('2026-12-18T10:00', '2026-12-18T14:00', '2026-12-18T14:00', '2026-12-18T18:00')
    ).toBe(false);
  });

  it('calcula feriados nacionais fixos e móveis do Brasil', () => {
    const holidays2026 = getBrazilianHolidays(2026);
    expect(holidays2026.length).toBeGreaterThanOrEqual(12);
    expect(isBrazilianHoliday('2026-12-25')?.name).toBe('Natal');
    expect(isBrazilianHoliday('2026-04-03')?.name).toBe('Sexta-feira Santa');
    expect(isBrazilianHoliday('2026-06-04')?.name).toBe('Corpus Christi');
  });
});

describe('Numeração, validadores, máscaras, códigos e eventos', () => {
  it('formata numeração amigável anual', () => {
    expect(formatFriendlyNumber('LOC', 2026, 1)).toBe('LOC-2026-0001');
    expect(formatFriendlyNumber('ctr', 2026, 42)).toBe('CTR-2026-0042');
  });

  it('valida CPF, CNPJ, telefone e CEP', () => {
    expect(isValidCPF('52998224725')).toBe(true);
    expect(isValidCPF('11111111111')).toBe(false);
    expect(isValidCNPJ('11222333000181')).toBe(true);
    expect(isValidCNPJ('11222333000182')).toBe(false);
    expect(isValidPhoneBR('11984213310')).toBe(true);
    expect(isValidPhoneBR('1133334444')).toBe(true);
    expect(isValidPhoneBR('12345')).toBe(false);
    expect(isValidCEP('01310-100')).toBe(true);
    expect(isValidCEP('01310')).toBe(false);
  });

  it('aplica máscaras brasileiras', () => {
    expect(maskCPF('52998224725')).toBe('529.982.247-25');
    expect(maskCNPJ('11222333000181')).toBe('11.222.333/0001-81');
    expect(maskPhoneBR('11984213310')).toBe('(11) 98421-3310');
    expect(maskCEP('01310100')).toBe('01310-100');
  });

  it('gera códigos internos, EAN-13 válido e QR payload', () => {
    expect(generateInternalCode('Cadeira', 7)).toBe('CADE-0007');
    const ean = generateInternalEan13(1);
    expect(ean).toHaveLength(13);
    expect(ean.endsWith(computeEan13CheckDigit(ean.slice(0, 12)))).toBe(true);
    expect(generateAssetQrPayload('unidade', 'cad-001')).toBe('ZINC:UNIDADE:CAD-001');
  });

  it('dispara e remove ouvintes no barramento de eventos', () => {
    let calls = 0;
    const unsub = eventBus.on('data:changed', () => {
      calls += 1;
    });
    eventBus.emit('data:changed', { table: 'locacoes', action: 'create' });
    unsub();
    eventBus.emit('data:changed', { table: 'locacoes', action: 'update' });
    expect(calls).toBe(1);
  });
});
