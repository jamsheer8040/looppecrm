const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { once } = require('node:events');
const express = require('express');
const helmet = require('helmet');
const loadModule = require('./helpers/load-module');
const userFixture = require('./helpers/user-fixture');
const { persistAvatar } = require('../src/utils/avatarStorage');
const { MAX_AVATAR_BYTES } = require('../src/middleware/avatar.middleware');
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', 'base64');

async function fixture(t, options = {}) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'loope-avatar-test-'));
  const directory = path.join(root, 'uploads');
  const instance = userFixture(options);
  const controller = loadModule('src/controllers/user.controller.js', {
    '../services/user.service': instance.users,
    '../utils/avatarStorage': { persistAvatar: (file, update) => persistAvatar(file, update, directory) },
  });
  const app = express();
  app.use(helmet({ crossOriginResourcePolicy: false }));
  app.use('/uploads', express.static(directory));
  const { authorize } = loadModule('src/middleware/auth.middleware.js', {
    '../services/session.service': {},
    '../config': {},
  });
  app.use('/users', loadModule('src/routes/user.routes.js', {
    '../controllers/user.controller': controller,
    '../middleware/auth.middleware': { authenticate: (req, res, next) => { req.user = structuredClone(instance.actor); next(); }, authorize },
  }));
  app.use((err, req, res, next) => res.status(err.statusCode || 500).json({ message: err.message }));
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    await new Promise((resolve, reject) => { server.close(err => err ? reject(err) : resolve()); server.closeAllConnections(); });
    // Delete only the fixture directory created by this test under the OS temp root.
    assert.equal(path.dirname(path.resolve(root)), path.resolve(os.tmpdir()));
    assert.ok(path.basename(root).startsWith('loope-avatar-test-'));
    await fs.rm(root, { recursive: true, force: true });
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  return {
    ...instance, directory,
    files: async () => { try { return await fs.readdir(directory); } catch (err) { if (err.code === 'ENOENT') return []; throw err; } },
    upload: (body, headers = {}) => fetch(`${base}/users/target/avatar`, { method: 'PUT', body, headers }),
    asset: url => fetch(`${base}${url}`),
  };
}

function multipart(buffer = png, type = 'image/png', name = 'avatar.png', field = 'avatar') {
  const form = new FormData();
  form.append(field, new Blob([buffer], { type }), name);
  return form;
}

test('Avatar upload persists an image with a generated canonical filename and serves it', async t => {
  const instance = await fixture(t);
  const response = await instance.upload(multipart(png, 'image/png', '../../payload.html'));
  assert.equal(response.status, 200, await response.clone().text());
  const url = (await response.json()).data.avatar;
  assert.match(url, /^\/uploads\/[a-f0-9-]{36}\.png$/);
  assert.equal(instance.records.get('target').avatar, url);
  const asset = await instance.asset(url);
  assert.equal(asset.status, 200);
  assert.equal(asset.headers.get('x-content-type-options'), 'nosniff');
  assert.match(asset.headers.get('content-type'), /^image\/png/);
  assert.deepEqual(Buffer.from(await asset.arrayBuffer()), png);
});

for (const [name, body, status] of [
  ['SVG', () => multipart(Buffer.from('<svg/>'), 'image/svg+xml', 'avatar.svg'), 400],
  ['HTML disguised as PNG', () => multipart(Buffer.from('<html><script>alert(1)</script></html>')), 400],
  ['oversized image', () => multipart(Buffer.concat([png, Buffer.alloc(MAX_AVATAR_BYTES)])), 413],
  ['unexpected field', () => multipart(png, 'image/png', 'avatar.png', 'other'), 400],
  ['missing file', () => new FormData(), 400],
  ['multiple files', () => { const form = multipart(); form.append('avatar', new Blob([png], { type: 'image/png' }), 'second.png'); return form; }, 400],
]) {
  test(`Avatar upload rejects ${name} without files or profile writes`, async t => {
    const instance = await fixture(t);
    const response = await instance.upload(body());
    assert.equal(response.status, status, await response.text());
    assert.deepEqual(await instance.files(), []);
    assert.equal(instance.writes.length, 0);
  });
}

test('Unauthorized malformed multipart is denied before parsing or persistence', async t => {
  const instance = await fixture(t, { target: { id: 'target', role: 'AGENT', branchId: 'foreign', allowedBranches: [] } });
  const response = await instance.upload('not a multipart body', { 'Content-Type': 'multipart/form-data; boundary=broken' });
  assert.equal(response.status, 403);
  assert.deepEqual(await instance.files(), []);
  assert.equal(instance.writes.length, 0);
});

test('Failed profile update removes the new avatar file', async t => {
  const instance = await fixture(t);
  instance.controls.failUpdate = true;
  const response = await instance.upload(multipart());
  assert.equal(response.status, 500);
  assert.deepEqual(await instance.files(), []);
  assert.equal(instance.records.get('target').avatar, undefined);
});

for (const [extension, type, bytes] of [
  ['gif', 'image/gif', Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7', 'base64')],
  ['jpg', 'image/jpeg', Buffer.from([255, 216, 255, 224])],
  ['webp', 'image/webp', Buffer.from('RIFF0000WEBP')],
]) {
  test(`Avatar storage uses the ${extension} signature rather than the client filename`, async t => {
    const instance = await fixture(t);
    const response = await instance.upload(multipart(bytes, type, 'wrong.html'));
    assert.equal(response.status, 200);
    assert.ok((await response.json()).data.avatar.endsWith(`.${extension}`));
  });
}
