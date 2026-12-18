const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function computeDashboardPeriod(period: string, offset = 0) {
  const shifted = new Date(Date.now() + 4 * 3600000);
  const curY = shifted.getUTCFullYear();
  const curM = shifted.getUTCMonth() + 1;
  const curQ = Math.ceil(curM / 3);

  if (period === 'MONTHLY') {
    const total = curY * 12 + (curM - 1) + offset;
    const y = Math.floor(total / 12);
    const m = ((total % 12) + 12) % 12 + 1;
    return { anchor: `${y}-${String(m).padStart(2, '0')}`, label: `${MONTHS[m - 1]} ${y}`, quarter: `${y}-Q${Math.ceil(m / 3)}` };
  }
  if (period === 'QUARTERLY') {
    const total = curY * 4 + (curQ - 1) + offset;
    const y = Math.floor(total / 4);
    const q = ((total % 4) + 4) % 4 + 1;
    return { anchor: `${y}-Q${q}`, label: `Q${q} ${y}`, quarter: `${y}-Q${q}` };
  }
  if (period === 'YEARLY') {
    const y = curY + offset;
    return { anchor: String(y), label: String(y), quarter: undefined };
  }
  return { anchor: undefined, label: 'All Time', quarter: undefined };
}
