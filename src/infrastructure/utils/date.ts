import { fromZonedTime } from 'date-fns-tz';

export interface DayBounds {
  start: Date;
  end: Date;
}

// Calcula el inicio y fin de un día en una zona horaria dada.
export function getDayBounds(date: Date, timeZone: string): DayBounds {
  const formatter = new Intl.DateTimeFormat('sv', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });

  const parts = formatter.formatToParts(date);
  const year = parts.find((part) => part.type === 'year')?.value;
  const month = parts.find((part) => part.type === 'month')?.value;
  const day = parts.find((part) => part.type === 'day')?.value;

  if (!year || !month || !day) {
    throw new Error(`Unable to resolve date for time zone ${timeZone}`);
  }

  const localDate = `${year}-${month}-${day}`;
  const start = fromZonedTime(`${localDate}T00:00:00`, timeZone);
  const end = fromZonedTime(`${localDate}T23:59:59.999`, timeZone);

  return { start, end };
}

// Calcula el día hábil inmediatamente anterior a la fecha dada.
// No considera feriados. Lunes -> viernes, el resto -> día anterior.
export function getPreviousBusinessDay(date: Date): Date {
  const result = new Date(date);
  const dayOfWeek = result.getDay();

  if (dayOfWeek === 1) {
    result.setDate(result.getDate() - 3);
  } else {
    result.setDate(result.getDate() - 1);
  }

  return result;
}
