/**
 * Validadores de documentos e contatos brasileiros.
 */

export function onlyDigits(value: string): string {
  return value.replace(/\D/g, '');
}

export function isValidCPF(raw: string): boolean {
  const cpf = onlyDigits(raw);
  if (cpf.length !== 11 || /^(\d)\1{10}$/.test(cpf)) return false;

  let sum = 0;
  for (let i = 0; i < 9; i++) sum += Number(cpf[i]) * (10 - i);
  let digit1 = (sum * 10) % 11;
  if (digit1 === 10) digit1 = 0;
  if (digit1 !== Number(cpf[9])) return false;

  sum = 0;
  for (let i = 0; i < 10; i++) sum += Number(cpf[i]) * (11 - i);
  let digit2 = (sum * 10) % 11;
  if (digit2 === 10) digit2 = 0;
  return digit2 === Number(cpf[10]);
}

export function isValidCNPJ(raw: string): boolean {
  const cnpj = onlyDigits(raw);
  if (cnpj.length !== 14 || /^(\d)\1{13}$/.test(cnpj)) return false;

  const calc = (slice: string, weights: number[]) => {
    const sum = slice.split('').reduce((acc, ch, i) => acc + Number(ch) * weights[i], 0);
    const mod = sum % 11;
    return mod < 2 ? 0 : 11 - mod;
  };

  const w1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const w2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];

  return (
    calc(cnpj.slice(0, 12), w1) === Number(cnpj[12]) &&
    calc(cnpj.slice(0, 13), w2) === Number(cnpj[13])
  );
}

export function isValidPhoneBR(raw: string): boolean {
  const digits = onlyDigits(raw);
  if (digits.length === 10) return /^[1-9]{2}[2-9]\d{7}$/.test(digits);
  if (digits.length === 11) return /^[1-9]{2}9\d{8}$/.test(digits);
  return false;
}

export function isValidCEP(raw: string): boolean {
  return onlyDigits(raw).length === 8;
}
