const multer = require('multer');
const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_AVATAR_BYTES, files: 1, fields: 0 },
  fileFilter: (req, file, callback) => {
    if (!['image/png', 'image/jpeg', 'image/gif', 'image/webp'].includes(file.mimetype)) {
      return callback(Object.assign(new Error('Choose a PNG, JPEG, GIF, or WebP image'), { statusCode: 400 }));
    }
    callback(null, true);
  },
}).single('avatar');

const parseAvatar = (req, res, next) => upload(req, res, err => {
  if (err && !err.statusCode) err.statusCode = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
  next(err);
});

module.exports = { parseAvatar, MAX_AVATAR_BYTES };
