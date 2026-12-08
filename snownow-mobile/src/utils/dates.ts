// Dates de les reserves. El backend les vol com a "AAAA-MM-DD" i la data de fi és
// exclusiva: el retorn que es mostra a l'usuari és l'últim dia d'ús.

// Data local d'avui + N dies, com a "AAAA-MM-DD"
export function dayFromToday(offset: number) {
  const date = new Date();
  date.setDate(date.getDate() + offset);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function addDays(day: string, days: number) {
  const [y, m, d] = day.slice(0, 10).split('-').map(Number);
  const date = new Date(y, m - 1, d + days);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function formatRentalReturnDay(endDate: string) {
  return formatDay(addDays(endDate, -1));
}

// "dj., 26 de nov." a partir de "2026-11-26" o d'una data ISO del backend
export function formatDay(value: string) {
  const [y, m, d] = value.slice(0, 10).split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('ca-ES', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}
