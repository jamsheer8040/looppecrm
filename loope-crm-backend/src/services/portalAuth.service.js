// Customer portal sign-in — phase 4 of docs/TICKET-MANAGEMENT-PLAN.md.
// Portal sessions are separate from staff sessions: a different signing key and claim ("cid"),
// so a portal token is never accepted by the staff API and a staff token never by the portal.
const crypto = require('node:crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const config = require('../config');
const { getUserPermissions } = require('./privilege.service');

const fail = (message, statusCode = 400) => { throw { statusCode, message }; };
const INVITE_DAYS = 7;
const SESSION = '12h';
const MAX_FAILS = 5, LOCK_MINUTES = 15;
const secret = () => crypto.createHmac('sha256', String(config.jwtSecret || '')).update('loope-customer-portal-session').digest('hex');
const hash = token => crypto.createHash('sha256').update(token).digest('hex');
const publicContact = c => c && { id: c.id, customerId: c.customerId, name: c.name, email: c.email, phone: c.phone, isActive: c.isActive, invitePending: !c.passwordHash,
  inviteExpiresAt: c.inviteExpiresAt, lastLoginAt: c.lastLoginAt, createdAt: c.createdAt };

function sessionFor(contact) {
  return { token: jwt.sign({ cid: contact.id, v: contact.tokenVersion, typ: 'portal' }, secret(), { expiresIn: SESSION }), contact: publicContact(contact) };
}

// ─── Middleware ──────────────────────────────────────────────────────────────
async function authenticatePortal(req, res, next) {
  try {
    const header = req.headers.authorization || '';
    if (!header.startsWith('Bearer ')) fail('Please sign in', 401);
    let claims;
    try { claims = jwt.verify(header.slice(7), secret()); } catch { fail('Your session has ended. Please sign in again.', 401); }
    if (claims?.typ !== 'portal' || typeof claims.cid !== 'string') fail('Please sign in', 401);
    const contact = await prisma.portalcontact.findUnique({ where: { id: claims.cid }, include: { customer: { select: { id: true, name: true, company: true, branchId: true } } } });
    if (!contact?.isActive || !contact.passwordHash || contact.tokenVersion !== claims.v) fail('Your session has ended. Please sign in again.', 401);
    req.portal = { contact, customerId: contact.customerId };
    next();
  } catch (err) { next(err); }
}

// ─── Sign-in ─────────────────────────────────────────────────────────────────
// Simple per-address limit on top of the per-account lockout.
const attempts = new Map();
function throttle(ip) {
  const now = Date.now(); const key = String(ip || 'unknown');
  const list = (attempts.get(key) || []).filter(t => now - t < 15 * 60000);
  if (list.length >= 30) fail('Too many sign-in attempts. Try again in a few minutes.', 429);
  list.push(now); attempts.set(key, list);
  if (attempts.size > 5000) for (const [k, v] of attempts) if (!v.some(t => now - t < 15 * 60000)) attempts.delete(k);
}

// Unknown emails still take a bcrypt comparison, so response time does not reveal which emails exist.
let dummy;
const dummyHash = async () => (dummy ||= await bcrypt.hash(crypto.randomBytes(16).toString('hex'), 12));

async function login(input, ip) {
  throttle(ip);
  const email = String(input?.email || '').trim().toLowerCase();
  const password = String(input?.password || '');
  if (!email || !password) fail('Enter your email and password');
  const contact = await prisma.portalcontact.findUnique({ where: { email } });
  const generic = () => fail('Email or password is incorrect', 401);
  if (!contact || !contact.isActive || !contact.passwordHash) { await bcrypt.compare(password, await dummyHash()); generic(); }
  if (contact.lockedUntil && contact.lockedUntil > new Date()) fail('Too many failed attempts. Try again in a few minutes.', 429);
  if (!await bcrypt.compare(password, contact.passwordHash)) {
    const fails = contact.failedLogins + 1;
    await prisma.portalcontact.update({ where: { id: contact.id }, data: fails >= MAX_FAILS ? { failedLogins: 0, lockedUntil: new Date(Date.now() + LOCK_MINUTES * 60000) } : { failedLogins: fails } });
    generic();
  }
  const saved = await prisma.portalcontact.update({ where: { id: contact.id }, data: { failedLogins: 0, lockedUntil: null, lastLoginAt: new Date() } });
  return sessionFor(saved);
}

function strongPassword(password) {
  if (typeof password !== 'string' || password.length < 10 || Buffer.byteLength(password, 'utf8') > 72) fail('Choose a password of at least 10 characters');
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) fail('Use letters and at least one number');
}

// The invite link is also the password-reset link.
async function acceptInvite(input, ip) {
  throttle(ip);
  const token = String(input?.token || '');
  if (!/^[a-f0-9]{64}$/.test(token)) fail('This link is not valid. Ask us for a new one.');
  const contact = await prisma.portalcontact.findUnique({ where: { inviteTokenHash: hash(token) } });
  if (!contact || !contact.isActive || !contact.inviteExpiresAt || contact.inviteExpiresAt < new Date()) fail('This link has expired. Ask us for a new one.');
  strongPassword(input?.password);
  const saved = await prisma.portalcontact.update({ where: { id: contact.id }, data: {
    passwordHash: await bcrypt.hash(input.password, 12), inviteTokenHash: null, inviteExpiresAt: null, tokenVersion: { increment: 1 }, failedLogins: 0, lockedUntil: null, lastLoginAt: new Date() } });
  return sessionFor(saved);
}

async function inviteInfo(token) {
  if (!/^[a-f0-9]{64}$/.test(String(token || ''))) fail('This link is not valid.');
  const c = await prisma.portalcontact.findUnique({ where: { inviteTokenHash: hash(token) }, include: { customer: { select: { name: true } } } });
  if (!c || !c.isActive || !c.inviteExpiresAt || c.inviteExpiresAt < new Date()) fail('This link has expired. Ask us for a new one.');
  return { name: c.name, email: c.email, customer: c.customer.name, setup: !c.passwordHash };
}

// ─── Staff: manage a customer's portal contacts ──────────────────────────────
async function staffAccess(customerId, user) {
  if (user.role === 'EXTERNAL_ENGINEER') fail('Not allowed', 403);
  if (user.role !== 'SUPER') {
    const perms = (await getUserPermissions(user.id)).effectivePermissions.customers || {};
    if (!perms.edit) fail('Customer edit permission required', 403);
  }
  return require('./customer.service').getCustomerById(customerId, user);
}

const newInvite = () => { const token = crypto.randomBytes(32).toString('hex'); return { token, data: { inviteTokenHash: hash(token), inviteExpiresAt: new Date(Date.now() + INVITE_DAYS * 86400000) } }; };
const inviteUrl = token => `${String(config.clientUrl || '').replace(/\/+$/, '')}/portal/accept?token=${token}`;

async function listContacts(customerId, user) {
  await staffAccess(customerId, user);
  return (await prisma.portalcontact.findMany({ where: { customerId }, orderBy: { createdAt: 'asc' } })).map(publicContact);
}

async function inviteContact(customerId, input, user) {
  await staffAccess(customerId, user);
  const name = String(input?.name || '').trim();
  const email = String(input?.email || '').trim().toLowerCase();
  if (!name || name.length > 150) fail('Enter the contact name');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 190) fail('Enter a valid email address');
  const phone = input?.phone ? String(input.phone).trim().slice(0, 50) : null;
  const { token, data } = newInvite();
  try {
    const contact = await prisma.portalcontact.create({ data: { customerId, name, email, phone, createdById: user.id, ...data } });
    return { contact: publicContact(contact), inviteUrl: inviteUrl(token), expiresInDays: INVITE_DAYS };
  } catch (err) { if (err.code === 'P2002') fail('This email already has portal access', 409); throw err; }
}

async function contactFor(contactId, user) {
  const c = await prisma.portalcontact.findUnique({ where: { id: String(contactId || '') } });
  if (!c) fail('Contact not found', 404);
  await staffAccess(c.customerId, user);
  return c;
}

// A new link: for an invite that was lost, or to let the contact reset a forgotten password.
async function newLink(contactId, user) {
  const c = await contactFor(contactId, user);
  if (!c.isActive) fail('Turn the contact back on first', 409);
  const { token, data } = newInvite();
  const saved = await prisma.portalcontact.update({ where: { id: c.id }, data });
  return { contact: publicContact(saved), inviteUrl: inviteUrl(token), expiresInDays: INVITE_DAYS };
}

async function setActive(contactId, isActive, user) {
  const c = await contactFor(contactId, user);
  const saved = await prisma.portalcontact.update({ where: { id: c.id }, data: { isActive: !!isActive, tokenVersion: { increment: 1 }, ...(isActive ? {} : { inviteTokenHash: null, inviteExpiresAt: null }) } });
  return publicContact(saved);
}

module.exports = { authenticatePortal, login, acceptInvite, inviteInfo, listContacts, inviteContact, newLink, setActive, sessionFor, secret, hash, publicContact };
