// Call only inside a transaction. Compare revisions in the UPDATE itself,
// before inserting any history, so simultaneous requests cannot both pass.
async function persistLead(tx, lead, data, include) {
  const { statusHistory, activities, ...scalar } = data;
  const result = await tx.lead.updateMany({ where: { id: lead.id, revision: lead.revision }, data: scalar });
  if (result.count !== 1) throw Object.assign(new Error('This lead changed. Refresh it before saving.'), { code: 'P2025', statusCode: 409 });
  if (statusHistory?.create) await tx.leadstatushistory.create({ data: { ...statusHistory.create, leadId: lead.id } });
  if (activities?.create) await tx.activity.create({ data: { ...activities.create, leadId: lead.id } });
  return tx.lead.findUnique({ where: { id: lead.id }, ...(include ? { include } : {}) });
}
module.exports = { persistLead };
