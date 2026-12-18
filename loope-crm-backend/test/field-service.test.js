const { test } = require('node:test');
const assert = require('node:assert/strict');
const zlib = require('node:zlib');
const loadModule = require('./helpers/load-module');
const files = require('../src/utils/ticketFiles');
const { serviceReportPdf } = require('../src/utils/servicePdf');

// A valid 1×1 PNG.
function png() {
  const crc = buf => { let c, crcTable = []; for (let n = 0; n < 256; n++) { c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crcTable[n] = c >>> 0; } let x = 0xffffffff; for (const b of buf) x = crcTable[(x ^ b) & 0xff] ^ (x >>> 8); return (x ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(1, 0); ihdr.writeUInt32BE(1, 4); ihdr[8] = 8; ihdr[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(Buffer.from([0, 255, 255, 255]))), chunk('IEND', Buffer.alloc(0))]);
}

test('Photos must really be JPEG, PNG or WebP', () => {
  assert.equal(files.inspectPhoto({ buffer: png(), originalname: 'before.png' }).mimeType, 'image/png');
  assert.throws(() => files.inspectPhoto({ buffer: Buffer.from('%PDF-1.4'), originalname: 'x.png' }), { message: /JPEG, PNG or WebP/ });
  assert.throws(() => files.inspectPhoto(null), { message: /Choose a photo/ });
});

test('Signatures must be a drawn PNG', () => {
  assert.ok(files.signatureBuffer(`data:image/png;base64,${png().toString('base64')}`).length > 0);
  assert.throws(() => files.signatureBuffer('data:image/jpeg;base64,AAAA'), { message: /drawn on the screen/ });
  assert.throws(() => files.signatureBuffer(`data:image/png;base64,${Buffer.from('hello').toString('base64')}`), { message: /invalid/ });
  assert.throws(() => files.filePath('../../etc/passwd'), { statusCode: 404 });
});

test('Service report renders with parts and a signature', async () => {
  const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path');
  const sig = path.join(os.tmpdir(), `sig-${process.pid}.png`); fs.writeFileSync(sig, png());
  try {
    const buf = await serviceReportPdf({
      ticket: { ticketNumber: 'TKT-2026-0001', type: 'AMC_CALL', title: 'Camera offline', description: 'Camera 4 shows no video', siteAddress: 'Dubai', contactName: 'Riley', customer: { name: 'Acme' }, contract: { contractNumber: 'AMC-2026-0001' } },
      visit: { checkInAt: '2026-11-25T08:00:00Z', checkOutAt: '2026-11-25T09:30:00Z', workDone: 'Replaced PoE injector', outcome: 'RESOLVED', signedByName: 'Riley', engineer: { name: 'Eng', companyName: 'Sub LLC' },
        parts: [{ description: 'PoE injector', quantity: 1, billable: false }], attachments: [] },
      photoPath: () => '/nonexistent', signaturePath: sig });
    assert.equal(buf.subarray(0, 4).toString(), '%PDF');
  } finally { fs.unlinkSync(sig); }
});

// ─── External engineers ──────────────────────────────────────────────────────
function privileges(role, custom = null) {
  const user = { id: 'u1', email: 'e@x', name: 'E', role, customPermissions: custom };
  const db = { user: { findUnique: async () => user }, roleprivilege: { findUnique: async () => null } };
  return loadModule('src/services/privilege.service.js', {
    '@prisma/client': { PrismaClient: class { constructor() { return db; } } },
    '../socket': { disconnectUser: () => {} }
  });
}

test('External engineers only ever get ticket view and edit', async () => {
  const p = privileges('EXTERNAL_ENGINEER', JSON.stringify({ leads: { view: true, create: true, scope: 'ALL' }, tickets: { view: true, assign: true, scope: 'ALL' } }));
  const { effectivePermissions } = await p.getUserPermissions('u1');
  assert.deepEqual(Object.keys(effectivePermissions), ['tickets']);
  assert.equal(effectivePermissions.tickets.assign, false);
  assert.equal(effectivePermissions.tickets.scope, 'OWN');
  const internal = await privileges('ENGINEER').getUserPermissions('u1');
  assert.equal(internal.effectivePermissions.tickets.edit, true);
});

function ticketService(db = {}) {
  const base = new Proxy(db, { get: (t, k) => t[k] || new Proxy({}, { get: () => async () => null }) });
  return loadModule('src/services/ticket.service.js', {
    '@prisma/client': { PrismaClient: class { constructor() { return base; } } },
    './privilege.service': { getUserPermissions: async () => ({ effectivePermissions: { tickets: { view: true, edit: true } } }) }
  });
}

test('External engineers see tickets of active contracts they are attached to', () => {
  const t = ticketService();
  assert.deepEqual(t.ownScope({ id: 'x', role: 'EXTERNAL_ENGINEER' }), { contract: { status: 'ACTIVE', engineers: { some: { userId: 'x' } } } });
});

test('External engineers can only be assigned on their contracts', async () => {
  let attached = false;
  const t = ticketService({
    user: { findUnique: async () => ({ id: 'x', role: 'EXTERNAL_ENGINEER', isActive: true, branchId: 'b1', allowedBranches: [] }) },
    amccontractengineer: { findUnique: async () => attached ? { id: 'link' } : null }
  });
  assert.equal(await t.canWorkTicket('x', 'b1', null), false);
  assert.equal(await t.canWorkTicket('x', 'b1', 'c1'), false);
  attached = true;
  assert.equal(await t.canWorkTicket('x', 'b1', 'c1'), true);
  assert.equal(await t.canWorkTicket('x', 'b2', 'c1'), false);
});

test('External engineers do not see customer contact details or internal notes', () => {
  const t = ticketService();
  const view = t.forViewer({ id: 't', customer: { id: 'c', name: 'Acme', company: 'Acme', phone: '050', email: 'a@x' }, contactEmail: 'a@x', contactPhone: '055 site', deal: { id: 'd' },
    comments: [{ id: 1, isInternal: true }, { id: 2, isInternal: false }], events: [] }, { role: 'EXTERNAL_ENGINEER' });
  assert.equal(view.customer.phone, undefined);
  assert.equal(view.contactEmail, null);
  assert.equal(view.contactPhone, '055 site');
  assert.equal(view.deal, null);
  assert.deepEqual(view.comments.map(c => c.id), [2]);
  const staff = t.forViewer({ id: 't', customer: { phone: '050' } }, { role: 'MANAGER' });
  assert.equal(staff.customer.phone, '050');
});

test('Warranty runs from installation for the product period', async () => {
  const now = new Date();
  const order = new Date(now.getTime() - 400 * 86400000);
  const installed = new Date(now.getTime() - 300 * 86400000);
  const t = ticketService({
    salesorder: { findUnique: async () => ({ createdAt: order }) },
    ticket: { findFirst: async () => ({ resolvedAt: installed }) },
    product: { findUnique: async () => ({ warrantyMonths: 6 }) }
  });
  const settings = { defaultWarrantyMonths: 12 };
  assert.equal((await t.warrantyFor('SUPPORT', { salesOrderId: 'o' }, 'p', settings)).status, 'OUT_OF_WARRANTY');
  assert.equal((await t.warrantyFor('SUPPORT', { salesOrderId: 'o' }, null, settings)).status, 'IN_WARRANTY');
  assert.equal((await t.warrantyFor('AMC_CALL', {}, null, settings)).status, 'AMC');
  assert.equal((await t.warrantyFor('SUPPORT', {}, null, settings)).status, null);
});

test('External engineers can reach only ticket and job endpoints', () => {
  const { externalAllowed } = require('../src/middleware/auth.middleware');
  const ok = (method, url) => externalAllowed({ method, originalUrl: url });
  for (const u of ['/api/tickets', '/api/tickets/abc', '/api/visits/v1/check-in', '/api/visit-photos/p1', '/api/engineer/jobs', '/api/notifications/unread-count', '/api/auth/me']) assert.equal(ok('GET', u), true, u);
  for (const u of ['/api/customers', '/api/dashboard/summary', '/api/leads', '/api/contracts', '/api/quotes', '/api/users', '/api/orders?x=1', '/api/ticketsx']) assert.equal(ok('GET', u), false, u);
  assert.equal(ok('PUT', '/api/tickets/settings'), false);
  assert.equal(ok('POST', '/api/tickets/canned-replies'), false);
  assert.equal(ok('POST', '/api/settings/currencies'), false);
});
