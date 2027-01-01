// Who a record belongs to: it starts with the signed-in user, can be left unassigned (null), and can be handed over later.
const { canOwn } = require('./accountOwner');

const canAssign = user => ['SUPER', 'ADMIN', 'MANAGER'].includes(user?.role);
const fail = (message, statusCode = 400) => { throw { statusCode, message }; };

// Checks a person for a record in this branch. null means unassigned.
async function checkPerson(db, id, branchId) {
  if (id === null) return;
  if (typeof id !== 'string' || !id) fail('Choose a person or Unassigned');
  const person = await db.user.findUnique({ where: { id }, include: { allowedBranches: true } });
  if (!canOwn(person, branchId)) fail('Choose an active employee assigned to this branch');
}

// A new record: nothing sent means the usual person (the signed-in user unless stated); null means unassigned.
async function newAssignee(db, value, user, branchId, usual = user?.id) {
  if (value === undefined || value === '' || value === usual) return usual ?? null;
  if (value === user?.id) return value;
  if (!canAssign(user)) fail('Only managers and admins can assign this to someone else or leave it unassigned', 403);
  await checkPerson(db, value, branchId);
  return value;
}

// An existing record is handed to someone else, or left unassigned.
async function changeAssignee(db, value, current, user, branchId) {
  if (value === (current ?? null)) return;
  if (!canAssign(user)) fail('Only managers and admins can change who this is assigned to', 403);
  await checkPerson(db, value, branchId);
}

// Already saved, so a notification problem must not fail it.
async function notifyAssigned(userId, actor, title, message, referenceId, referenceType) {
  if (!userId || userId === actor?.id) return;
  try {
    await require('../services/notification.service').createNotification(userId, { title, message, type: `${referenceType}_ASSIGNED`, referenceId, referenceType });
  } catch (err) { console.error('[Assign] Could not notify the new person:', err.message); }
}

module.exports = { canAssign, checkPerson, newAssignee, changeAssignee, notifyAssigned };
