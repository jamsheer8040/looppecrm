const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { MAX_AVATAR_BYTES } = require('../middleware/avatar.middleware');
const uploadsDirectory = require('../config').uploadsDirectory;

function imageExtension(buffer) {
  if (buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return 'png';
  if (buffer.length >= 3 && buffer[0] === 255 && buffer[1] === 216 && buffer[2] === 255) return 'jpg';
  if (['GIF87a', 'GIF89a'].includes(buffer.subarray(0, 6).toString('ascii'))) return 'gif';
  if (buffer.length >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') return 'webp';
  return null;
}

async function persistAvatar(file, updateProfile, directory = uploadsDirectory) {
  if (!file || !Buffer.isBuffer(file.buffer)) throw { message: 'No file uploaded', statusCode: 400 };
  if (file.buffer.length > MAX_AVATAR_BYTES) throw { message: 'Avatar must be 2 MB or smaller', statusCode: 413 };
  const extension = imageExtension(file.buffer);
  if (!extension) throw { message: 'File is not a supported image', statusCode: 400 };
  const filename = `${randomUUID()}.${extension}`;
  await fs.mkdir(directory, { recursive: true });
  const destination = path.join(directory, filename);
  await fs.writeFile(destination, file.buffer, { flag: 'wx' });
  try {
    return await updateProfile(`/uploads/${filename}`);
  } catch (err) {
    await fs.unlink(destination).catch(cleanupError => console.error('Avatar cleanup failed:', cleanupError.message));
    throw err;
  }
}

module.exports = { persistAvatar };
