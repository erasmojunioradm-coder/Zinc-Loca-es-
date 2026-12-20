/**
 * Utilitários de datas locais ("AAAA-MM-DD") e fusos do ZiNC.
 * Datas de retirada, evento e devolução NUNCA sofrem conversão de fuso horário.
 */

export type LocalDate = string; // "AAAA-MM-DD"
export type LocalTime = string; // "HH:mm"

const WEEKDAYS_SHORT_PT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const WEEKDAYS_LONG_PT = [
  'Domingo',
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
  'Sábado',
];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function isValidLocalDate(dateStr: string): boolean {
  if (typeof dateStr !== 'string') return false;
  const trimmed = dateStr.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    const [y, m, d] = trimmed.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
  }
  return false;
}

/**
 * Normaliza qualquer formato de data (AAAA-MM-DD, DD/MM/AAAA, ISO com hora)
 * para a representação canônica local "AAAA-MM-DD" sem sofrer alteração de fuso.
 */
export function normalizeToLocalDate(raw: string): LocalDate {
  if (!raw || typeof raw !== 'string') return todayLocal();
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return trimmed;
  }
  if (/^\d{4}-\d{2}-\d{2}/.test(trimmed)) {
    return trimmed.slice(0, 10);
  }
  const brMatch = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (brMatch) {
    const [, d, m, y] = brMatch;
    return `${y}-${pad2(Number(m))}-${pad2(Number(d))}`;
  }
  const parsed = new Date(trimmed);
  if (!Number.isNaN(parsed.getTime())) {
    return `${parsed.getUTCFullYear()}-${pad2(parsed.getUTCMonth() + 1)}-${pad2(parsed.getUTCDate())}`;
  }
  return todayLocal();
}

export function parseLocalDateToUtcMs(dateStr: LocalDate, timeStr: LocalTime = '00:00'): number {
  const norm = normalizeToLocalDate(dateStr);
  const [y, m, d] = norm.split('-').map(Number);
  const [hh, mm] = (timeStr || '00:00').split(':').map((part) => Number(part ?? 0));
  const safeH = Number.isFinite(hh) && hh >= 0 && hh <= 23 ? hh : 0;
  const safeM = Number.isFinite(mm) && mm >= 0 && mm <= 59 ? mm : 0;
  return Date.UTC(y, m - 1, d, safeH, safeM);
}

export function utcMsToLocalDate(ms: number): LocalDate {
  const dt = new Date(ms);
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}-${pad2(dt.getUTCDate())}`;
}

/** Soma dias inteiros a uma data local "AAAA-MM-DD". */
export function addDaysLocal(dateStr: LocalDate, days: number): LocalDate {
  const ms = parseLocalDateToUtcMs(dateStr) + days * 86_400_000;
  return utcMsToLocalDate(ms);
}

/** Soma horas a uma data+hora local, retornando { date, time }. */
export function addHoursLocal(
  dateStr: LocalDate,
  timeStr: LocalTime,
  hours: number
): { date: LocalDate; time: LocalTime } {
  const ms = parseLocalDateToUtcMs(dateStr, timeStr) + Math.round(hours * 3_600_000);
  const dt = new Date(ms);
  return {
    date: utcMsToLocalDate(ms),
    time: `${pad2(dt.getUTCHours())}:${pad2(dt.getUTCMinutes())}`,
  };
}

/** Formata "AAAA-MM-DD" para "dd/mm/aaaa". */
export function formatDateBR(dateStr: LocalDate): string {
  if (!isValidLocalDate(dateStr)) return dateStr;
  const [y, m, d] = dateStr.split('-');
  return `${d}/${m}/${y}`;
}

/** Retorna dia da semana em português para uma data local. */
export function getWeekdayBR(dateStr: LocalDate, short = false): string {
  const dt = new Date(parseLocalDateToUtcMs(dateStr));
  return short ? WEEKDAYS_SHORT_PT[dt.getUTCDay()] : WEEKDAYS_LONG_PT[dt.getUTCDay()];
}

/** Diferença em dias inteiros (end - start). */
export function diffDaysLocal(start: LocalDate, end: LocalDate): number {
  return Math.round((parseLocalDateToUtcMs(end) - parseLocalDateToUtcMs(start)) / 86_400_000);
}

/**
 * Verifica se dois intervalos [startA, endA] e [startB, endB] se sobrepõem.
 * Aceita datas "AAAA-MM-DD" ou data+hora ISO sem fuso "AAAA-MM-DDTHH:mm".
 * Regra inclusiva: se endA > startB e endB > startA, há conflito.
 */
export function periodsOverlap(
  startA: string,
  endA: string,
  startB: string,
  endB: string
): boolean {
  const toMs = (s: string) => {
    const [d, t] = s.split('T');
    return parseLocalDateToUtcMs(d, t ? t.slice(0, 5) : '00:00');
  };
  const a1 = toMs(startA);
  const a2 = toMs(endA);
  const b1 = toMs(startB);
  const b2 = toMs(endB);
  return a1 < b2 && b1 < a2;
}

/** Calcula a data da Páscoa pelo algoritmo de Meeus/Jones/Butcher. */
function getEasterDate(year: number): LocalDate {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

export interface HolidayBR {
  date: LocalDate;
  name: string;
}

/** Feriados nacionais do Brasil (fixos e móveis) para o ano informado. */
export function getBrazilianHolidays(year: number): HolidayBR[] {
  const easter = getEasterDate(year);
  return [
    { date: `${year}-01-01`, name: 'Confraternização Universal' },
    { date: addDaysLocal(easter, -48), name: 'Carnaval (Segunda)' },
    { date: addDaysLocal(easter, -47), name: 'Carnaval (Terça)' },
    { date: addDaysLocal(easter, -2), name: 'Sexta-feira Santa' },
    { date: `${year}-04-21`, name: 'Tiradentes' },
    { date: `${year}-05-01`, name: 'Dia do Trabalhador' },
    { date: addDaysLocal(easter, 60), name: 'Corpus Christi' },
    { date: `${year}-09-07`, name: 'Independência do Brasil' },
    { date: `${year}-10-12`, name: 'Nossa Senhora Aparecida' },
    { date: `${year}-11-02`, name: 'Finados' },
    { date: `${year}-11-15`, name: 'Proclamação da República' },
    { date: `${year}-11-20`, name: 'Consciência Negra' },
    { date: `${year}-12-25`, name: 'Natal' },
  ].sort((a, b) => a.date.localeCompare(b.date));
}

export function isBrazilianHoliday(dateStr: LocalDate): HolidayBR | undefined {
  const year = Number(dateStr.slice(0, 4));
  return getBrazilianHolidays(year).find((h) => h.date === dateStr);
}

/** Data local de hoje ("AAAA-MM-DD") no fuso do dispositivo. */
export function todayLocal(): LocalDate {
  const now = new Date();
  return `${now.getFullYear()}-${pad2(now.getMonth() + 1)}-${pad2(now.getDate())}`;
}
