// Labels and colours shared by the ticket pages, settings and dashboard card.
export const TICKET_TYPES = [
  { value: 'INSTALLATION', label: 'New Installation', hint: 'Install what was sold on a sales order' },
  { value: 'SUPPORT', label: 'Support / Complaint', hint: 'Issue reported by an existing customer' },
  { value: 'SITE_VISIT', label: 'Site Visit (Pre-sales)', hint: 'Survey or requirements visit for a lead or deal' },
  { value: 'POC', label: 'POC', hint: 'Engineer work for an existing POC' },
  { value: 'AMC_CALL', label: 'AMC Call', hint: 'Breakdown or support call on an active AMC contract' },
  { value: 'PPM', label: 'Preventive Maintenance', hint: "Created from a contract's visit schedule" }
];
export const typeLabel = v => TICKET_TYPES.find(t => t.value === v)?.label || v;

export const TICKET_STATUSES = [
  { value: 'NEW', label: 'New', cls: 'bg-slate-100 text-slate-700', color: '#94a3b8' },
  { value: 'ASSIGNED', label: 'Assigned', cls: 'bg-indigo-50 text-indigo-700', color: '#6366f1' },
  { value: 'SCHEDULED', label: 'Scheduled', cls: 'bg-sky-50 text-sky-700', color: '#0ea5e9' },
  { value: 'IN_PROGRESS', label: 'In Progress', cls: 'bg-amber-50 text-amber-700', color: '#f59e0b' },
  { value: 'ON_HOLD', label: 'On Hold', cls: 'bg-orange-50 text-orange-700', color: '#fb923c' },
  { value: 'REOPENED', label: 'Reopened', cls: 'bg-rose-50 text-rose-700', color: '#f43f5e' },
  { value: 'RESOLVED', label: 'Resolved', cls: 'bg-emerald-50 text-emerald-700', color: '#10b981' },
  { value: 'CLOSED', label: 'Closed', cls: 'bg-slate-200 text-slate-700', color: '#64748b' },
  { value: 'CANCELLED', label: 'Cancelled', cls: 'bg-slate-100 text-slate-400 line-through', color: '#cbd5e1' }
];
export const statusMeta = v => TICKET_STATUSES.find(s => s.value === v) || { label: v, cls: 'bg-slate-100 text-slate-700' };
export const OPEN_STATUSES = ['NEW', 'ASSIGNED', 'SCHEDULED', 'IN_PROGRESS', 'ON_HOLD', 'REOPENED'];

export const PRIORITIES = [
  { value: 'LOW', label: 'Low', cls: 'text-slate-500' },
  { value: 'MEDIUM', label: 'Medium', cls: 'text-sky-600' },
  { value: 'HIGH', label: 'High', cls: 'text-amber-600' },
  { value: 'CRITICAL', label: 'Critical', cls: 'text-rose-600' }
];
export const priorityMeta = v => PRIORITIES.find(p => p.value === v) || { label: v, cls: '' };

export const SLA_META = {
  ON_TRACK: { label: 'On track', cls: 'bg-emerald-50 text-emerald-700' },
  AT_RISK: { label: 'At risk', cls: 'bg-amber-50 text-amber-700' },
  BREACHED: { label: 'Breached', cls: 'bg-rose-50 text-rose-700' },
  PAUSED: { label: 'Paused', cls: 'bg-slate-100 text-slate-600' },
  MET: { label: 'SLA met', cls: 'bg-emerald-50 text-emerald-700' }
};

export const SOURCES = [
  { value: 'PHONE', label: 'Phone' }, { value: 'EMAIL', label: 'Email' }, { value: 'WHATSAPP', label: 'WhatsApp' },
  { value: 'WALK_IN', label: 'Walk-in' }, { value: 'INTERNAL', label: 'Internal' }
];
export const SOURCE_LABEL = { PORTAL: 'Customer portal', AUTO: 'Automatic' };

export const dateTime = v => v ? new Date(v).toLocaleString('en-GB', { timeZone: 'Asia/Dubai', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—';

// Time left (or overdue) until a due date, e.g. "2h 15m left" / "1d 3h overdue".
export function dueText(due, now = Date.now()) {
  if (!due) return '';
  let ms = new Date(due).getTime() - now; const late = ms < 0; ms = Math.abs(ms);
  const d = Math.floor(ms / 86400000), h = Math.floor(ms % 86400000 / 3600000), m = Math.floor(ms % 3600000 / 60000);
  const text = d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : `${m}m`;
  return late ? `${text} overdue` : `${text} left`;
}

export const requestKey = () => (globalThis.crypto?.randomUUID ? crypto.randomUUID() : `${Date.now()}_${Math.random().toString(36).slice(2)}_${Math.random().toString(36).slice(2)}`);
