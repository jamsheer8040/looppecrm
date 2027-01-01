// Labels shared by the AMC contract pages, form and dashboard card.
export const CONTRACT_STATUS = {
  DRAFT: { label: 'Draft', cls: 'bg-slate-100 text-slate-700' },
  ACTIVE: { label: 'Active', cls: 'bg-emerald-50 text-emerald-700' },
  EXPIRING: { label: 'Expiring', cls: 'bg-amber-50 text-amber-700' },
  EXPIRED: { label: 'Expired', cls: 'bg-rose-50 text-rose-700' },
  RENEWED: { label: 'Renewed', cls: 'bg-indigo-50 text-indigo-700' },
  CANCELLED: { label: 'Cancelled', cls: 'bg-slate-100 text-slate-400 line-through' }
};
export const contractStatus = v => CONTRACT_STATUS[v] || { label: v, cls: 'bg-slate-100 text-slate-700' };
export const COVERAGE = [
  { value: 'COMPREHENSIVE', label: 'Comprehensive (parts included)' },
  { value: 'NON_COMPREHENSIVE', label: 'Non-comprehensive (parts excluded)' }
];
export const BILLING = [
  { value: 'ONE_TIME', label: 'One-time' }, { value: 'MONTHLY', label: 'Monthly' }, { value: 'QUARTERLY', label: 'Quarterly' },
  { value: 'HALF_YEARLY', label: 'Half-yearly' }, { value: 'YEARLY', label: 'Yearly' }
];
export const billingLabel = v => BILLING.find(b => b.value === v)?.label || v;
export const day = v => v ? new Date(v).toLocaleDateString('en-GB', { timeZone: 'UTC', day: '2-digit', month: 'short', year: 'numeric' }) : '—';
export const dateInput = v => v ? new Date(v).toISOString().slice(0, 10) : '';
export const money = v => Number(v || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtMode = (label, m) => {
  if (!m) return '';
  if (m.unit === 'UNLIMITED') return `${label}: ${m.callsUsed}/Unlim.`;
  const s = m.unit === 'HOURS' ? 'h' : '';
  return `${label}: ${m.used}${s}/${m.allowed}${s}${m.unit === 'SHARED' ? ' shared' : ''}`;
};
// Support limits to show: one row when remote and onsite share the same rule, otherwise one row each.
export const allowanceRows = u => {
  const row = (key, label, m, callsUsed) => {
    const s = m.unit === 'HOURS' ? 'h' : '';
    const limited = m.unit !== 'UNLIMITED';
    return { key, label, limited, percent: m.percent, usedUp: limited && m.remaining <= 0,
      used: limited ? `${m.used}${s}` : String(callsUsed), left: limited ? `${m.remaining}${s}` : 'Unlimited', allowed: limited ? `${m.allowed}${s}` : 'Unlimited',
      text: limited ? `${m.remaining}${s} of ${m.allowed}${s} left` : `${callsUsed} used · unlimited` };
  };
  const own = m => ['CALLS', 'HOURS'].includes(m.unit);
  if (!own(u.remote) && !own(u.onsite)) return [row('ALL', 'Calls', u.remote, u.callsUsed)];
  return [row('REMOTE', 'Remote help', u.remote, u.remote.callsUsed), row('ONSITE', 'Onsite visits', u.onsite, u.onsite.callsUsed)];
};
export const callsText = u => {
  if ((u?.remote || u?.onsite) && !(u.remote?.unit === 'SHARED' && u.onsite?.unit === 'SHARED')) {
    const parts = [fmtMode('R', u.remote), fmtMode('O', u.onsite)].filter(Boolean).join(' · ');
    return parts + (u.callsBillable ? ` · ${u.callsBillable} billable` : '');
  }
  return (u.callsAllowed == null ? `${u.callsUsed} used · unlimited` : `${u.callsUsed} used${u.callsOpen ? ` + ${u.callsOpen} open` : ''} of ${u.callsAllowed}`) + (u.callsBillable ? ` · ${u.callsBillable} billable` : '');
};
