// Only explicit contact/history links are grouped. Ambiguous older records remain visible.
export function leadHistory(lead = {}) {
  const stages = lead.statusHistory || [];
  const grouped = new Set((lead.followUps || []).map(c => c.historyId).filter(Boolean));
  const contacts = (lead.followUps || []).map(c => {
    const stage = stages.find(s => s.id === c.historyId);
    return { id: `contact:${c.id}`, title: `${c.channel === 'WHATSAPP' ? 'WhatsApp' : c.channel.charAt(0) + c.channel.slice(1).toLowerCase()} completed`,
      notes: c.notes, actor: c.actor, date: c.occurredAt, sortDate: c.createdAt, contact: c,
      detail: [stage && stage.fromStatus !== stage.toStatus ? `${stage.fromStatus} → ${stage.toStatus}` : '',
        c.nextFollowUpDate ? `Next follow-up: ${c.nextFollowUpDate.slice(0, 10)}` : ''].filter(Boolean).join(' · ') };
  });
  const history = stages.filter(s => !grouped.has(s.id)).map(s => ({ id: `stage:${s.id}`,
    title: s.fromStatus === s.toStatus ? 'Follow-up rescheduled' : `${s.fromStatus || (s.source === 'LEGACY' ? 'Existing stage' : 'Created')} → ${s.toStatus}`,
    notes: s.reason, actor: s.actor, date: s.createdAt, sortDate: s.createdAt }));
  const activities = (lead.activities || []).filter(a => {
    if (stages.some(s => a.id === `lh_${s.id}`)) return false;
    // Older writers emitted the same system event twice in one transaction. Require
    // the exact system text, actor and timestamp; keep any uncertain legacy records.
    const matches = stages.filter(s => s.actor?.id === a.user?.id && s.actor?.id &&
      new Date(s.createdAt).getTime() === new Date(a.createdAt).getTime() &&
      ((a.title === 'Status Updated' && a.type === 'NOTE' && a.description === `Lead status changed from ${s.fromStatus} to ${s.toStatus}`) ||
       (a.title === 'Lead Created' && a.type === 'NOTE' && s.source === 'CAPTURE' && !s.fromStatus && a.description === `Lead created via ${lead.source || 'MANUAL'}`)));
    return matches.length !== 1;
  }).map(a => ({ id: `activity:${a.id}`, title: a.title,
    notes: a.description, actor: a.user, date: a.createdAt, sortDate: a.createdAt,
    detail: a.scheduledAt ? `Scheduled: ${a.scheduledAt}` : '' }));
  return [...contacts, ...history, ...activities].sort((a, b) => new Date(b.sortDate || b.date) - new Date(a.sortDate || a.date) || a.id.localeCompare(b.id));
}
