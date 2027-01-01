import { dubaiToday } from './leadDates';

const addDays = (day: string, n: number) => new Date(new Date(`${day}T00:00:00Z`).getTime() + n * 86400000).toISOString().slice(0, 10);
export const inDays = (n: number) => addDays(dubaiToday(), n);
/** The coming Monday; on a Monday, the one after. */
export const nextMonday = () => { const today = dubaiToday(); const weekday = new Date(`${today}T00:00:00Z`).getUTCDay(); return addDays(today, ((8 - weekday) % 7) || 7); };
export const shortDay = (day?: string | null) => day ? new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${day}T00:00:00Z`)) : '';
export const flagDue = (day: string, today = dubaiToday()) => {
  const diff = Math.round((new Date(`${day}T00:00:00Z`).getTime() - new Date(`${today}T00:00:00Z`).getTime()) / 86400000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff < 0) return `${-diff} ${diff === -1 ? 'day' : 'days'} late`;
  return shortDay(day);
};
