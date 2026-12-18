export const dubaiToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dubai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
export const leadDate = (value?: string | null) => value ? value.slice(0, 10) : '';
export const dueLabel = (value?: string | null) => {
  const day = leadDate(value);
  if (!day) return 'Not scheduled';
  const today = dubaiToday();
  return `${day < today ? 'Overdue' : day === today ? 'Today' : 'Upcoming'} · ${day}`;
};
export const leadStages = [
  { label: 'New', value: 'NEW' }, { label: 'Contacted', value: 'CONTACTED' },
  { label: 'Qualified', value: 'QUALIFIED' }, { label: 'Follow Up', value: 'FOLLOW_UP' },
  { label: 'Lost', value: 'LOST' }, { label: 'Archived', value: 'ARCHIVED' }
];
