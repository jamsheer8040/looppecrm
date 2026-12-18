// Private storage for ticket photos and signatures (never served publicly; read through the API with access checks).
const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const config = require('../config');

const fail = (message, statusCode = 400) => { throw { statusCode, message }; };
const directory = () => path.resolve(process.env.TICKET_FILES_DIRECTORY || path.join(path.dirname(config.leadAttachmentsDirectory), 'ticket-files'));
const MAX = 10 * 1024 * 1024;

const SIGNATURES = {
  '.jpg': ['image/jpeg', b => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff],
  '.png': ['image/png', b => b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))],
  '.webp': ['image/webp', b => b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP']
};

// Accepts JPEG, PNG or WebP photos up to 10 MB; the content must match the declared type.
function inspectPhoto(file) {
  if (!file || !Buffer.isBuffer(file.buffer) || !file.buffer.length) fail('Choose a photo');
  if (file.buffer.length > MAX) fail('Photos can be up to 10 MB');
  const ext = Object.keys(SIGNATURES).find(e => SIGNATURES[e][1](file.buffer));
  if (!ext) fail('Photos must be JPEG, PNG or WebP');
  const name = path.basename(String(file.originalname || `photo${ext}`).replace(/\\/g, '/')).replace(/[\x00-\x1f\x7f"<>]/g, '_').slice(0, 190) || `photo${ext}`;
  return { ext, mimeType: SIGNATURES[ext][0], size: file.buffer.length, fileName: name };
}

// A signature drawn on screen arrives as a PNG data URL.
function signatureBuffer(dataUrl) {
  const m = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ''));
  if (!m) fail('The signature must be drawn on the screen');
  const buf = Buffer.from(m[1], 'base64');
  if (!buf.length || buf.length > 512 * 1024 || !SIGNATURES['.png'][1](buf)) fail('The signature image is invalid');
  return buf;
}

async function store(buffer, ext) {
  await fs.mkdir(directory(), { recursive: true });
  const name = `${randomUUID()}${ext}`;
  await fs.writeFile(path.join(directory(), name), buffer, { flag: 'wx' });
  return name;
}

const filePath = name => {
  if (!/^[a-f0-9-]{36}\.(jpg|png|webp)$/.test(name || '')) fail('File not found', 404);
  return path.join(directory(), name);
};
async function remove(name) { if (name) await fs.unlink(filePath(name)).catch(err => { if (err.code !== 'ENOENT') throw err; }); }

module.exports = { inspectPhoto, signatureBuffer, store, filePath, remove, directory };
