const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID, createHash } = require('node:crypto');
const config = require('../config');
const { fail } = require('./leadLifecycle');
const directory = () => path.resolve(config.leadAttachmentsDirectory);
function inspectAttachment(file) {
  if (!file) return null;
  const b = file.buffer;
  if (!Buffer.isBuffer(b) || !b.length || b.length > 10 * 1024 * 1024) fail('Choose one attachment up to 10 MB');
  const extension = path.extname(file.originalname || '').toLowerCase();
  const formats = {
    '.pdf': ['application/pdf', b.subarray(0, 5).toString() === '%PDF-'],
    '.jpg': ['image/jpeg', b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff],
    '.jpeg': ['image/jpeg', b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff],
    '.png': ['image/png', b.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]))],
    '.webp': ['image/webp', b.subarray(0, 4).toString() === 'RIFF' && b.subarray(8, 12).toString() === 'WEBP']
  };
  const match = formats[extension];
  if (!match || match[0] !== file.mimetype || !match[1]) fail('Attachment type, extension and file signature must match: PDF, JPEG, PNG or WebP');
  const name = path.basename(file.originalname.replace(/\\/g, '/')).replace(/[\x00-\x1f\x7f"<>]/g, '_').slice(0, 190);
  return { attachmentName: name, attachmentMime: match[0], attachmentSize: b.length,
    digest: createHash('sha256').update(b).digest('hex'), extension };
}
async function saveAttachment(file, info) {
  if (!info) return null;
  await fs.mkdir(directory(), { recursive: true });
  const name = `${randomUUID()}${info.extension}`;
  await fs.writeFile(path.join(directory(), name), file.buffer, { flag: 'wx' });
  return name;
}
const privatePath = name => {
  if (!/^[a-f0-9-]{36}\.(pdf|jpe?g|png|webp)$/.test(name || '')) fail('Attachment not found', 404);
  return path.join(directory(), name);
};
async function removeAttachment(name) { if (name) await fs.unlink(privatePath(name)).catch(err => { if (err.code !== 'ENOENT') throw err; }); }
module.exports = { inspectAttachment, saveAttachment, removeAttachment, privatePath };
