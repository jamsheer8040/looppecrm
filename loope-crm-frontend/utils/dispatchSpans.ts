export function priorityBadge(priority?: string) {
  switch (priority) {
    case 'CRITICAL': return { label: 'Critical', cls: 'bg-rose-100 text-rose-800 border-rose-300' };
    case 'HIGH': return { label: 'High', cls: 'bg-amber-100 text-amber-800 border-amber-300' };
    case 'MEDIUM': return { label: 'Medium', cls: 'bg-sky-100 text-sky-800 border-sky-300' };
    case 'LOW': return { label: 'Low', cls: 'bg-slate-100 text-slate-700 border-slate-300' };
    default: return null;
  }
}

export interface DispatchSpan {
  id: string;
  ticket: any;
  startCol: number;
  endCol: number;
  span: number;
  visits: any[];
  status: string;
  earliestAt: string;
}

/**
 * Group an engineer's visits in a 7-day week into connected multi-day spans
 * (consecutive days for the same ticket) and pack them into non-overlapping lanes.
 */
export function buildEngineerLanes(
  visits: any[],
  days: { key: string }[],
  dubaiKey: (ms: number) => string
): DispatchSpan[][] {
  const colByKey = new Map(days.map((d, i) => [d.key, i]));
  const byTicket = new Map<string, Map<number, any[]>>();

  for (const v of visits) {
    const col = colByKey.get(dubaiKey(new Date(v.scheduledAt).getTime()));
    if (col === undefined || !v.ticket?.id) continue;
    let ticketCols = byTicket.get(v.ticket.id);
    if (!ticketCols) {
      ticketCols = new Map();
      byTicket.set(v.ticket.id, ticketCols);
    }
    const list = ticketCols.get(col) || [];
    list.push(v);
    ticketCols.set(col, list);
  }

  const spans: DispatchSpan[] = [];
  for (const [, ticketCols] of byTicket) {
    const cols = [...ticketCols.keys()].sort((a, b) => a - b);
    let start = cols[0];
    let prev = cols[0];
    let runVisits = [...(ticketCols.get(start) || [])];

    const pushRun = () => {
      const sorted = runVisits.sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime());
      const statuses = new Set(sorted.map(v => v.status));
      const status = statuses.has('CHECKED_IN')
        ? 'CHECKED_IN'
        : sorted.every(v => v.status === 'COMPLETED')
          ? 'COMPLETED'
          : 'SCHEDULED';
      spans.push({
        id: `${sorted[0].ticket.id}-${start}-${prev}`,
        ticket: sorted[0].ticket,
        startCol: start,
        endCol: prev,
        span: prev - start + 1,
        visits: sorted,
        status,
        earliestAt: sorted[0].scheduledAt
      });
    };

    for (let i = 1; i < cols.length; i++) {
      if (cols[i] === prev + 1) {
        prev = cols[i];
        runVisits.push(...(ticketCols.get(cols[i]) || []));
      } else {
        pushRun();
        start = cols[i];
        prev = cols[i];
        runVisits = [...(ticketCols.get(cols[i]) || [])];
      }
    }
    pushRun();
  }

  spans.sort((a, b) => a.startCol - b.startCol || b.span - a.span);

  const lanes: DispatchSpan[][] = [];
  for (const s of spans) {
    let placed = false;
    for (const lane of lanes) {
      if (!lane.some(existing => !(s.endCol < existing.startCol || s.startCol > existing.endCol))) {
        lane.push(s);
        placed = true;
        break;
      }
    }
    if (!placed) lanes.push([s]);
  }
  return lanes;
}
