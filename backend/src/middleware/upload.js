const multer = require('multer');
const path = require('path');
const fs = require('fs');

const MIME_EXT_MAP = {
  'image/jpeg': '.jpg',
  'image/pjpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'application/pdf': '.pdf',
};

function resolveFileExt(file) {
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (ext) return ext;
  return MIME_EXT_MAP[(file.mimetype || '').toLowerCase()] || '';
}

function makeStorage(subFolder) {
  const dest = path.join(__dirname, '..', '..', 'uploads', subFolder);
  fs.mkdirSync(dest, { recursive: true });
  return multer.diskStorage({
    destination: (req, file, cb) => cb(null, dest),
    filename: (req, file, cb) => {
      const ext = resolveFileExt(file);
      const base = path
        .basename(file.originalname || 'file', path.extname(file.originalname || ''))
        .replace(/[^a-zA-Z0-9_-]/g, '_')
        .slice(0, 40) || 'file';
      const uniq = Math.random().toString(36).slice(2, 7);
      cb(null, `${Date.now()}_${uniq}_${base}${ext}`);
    },
  });
}

const ALLOWED_DOC_EXTS = new Set([
  '.pdf', '.doc', '.docx', '.zip', '.png', '.jpg', '.jpeg', '.webp', '.txt', '.ppt', '.pptx', '.xlsx',
]);

const taskUpload = multer({
  storage: makeStorage('tasks'),
  limits: { fileSize: 15 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_DOC_EXTS.has(ext)) {
      return cb(new Error('Unsupported file format for task attachment'));
    }
    cb(null, true);
  },
});

const submissionUpload = multer({
  storage: makeStorage('submissions'),
  limits: { fileSize: 20 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!ALLOWED_DOC_EXTS.has(ext)) {
      return cb(new Error('Unsupported file format for submission'));
    }
    cb(null, true);
  },
});

const companyUpload = multer({
  storage: makeStorage('company'),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!['.png', '.jpg', '.jpeg', '.webp'].includes(ext)) {
      return cb(new Error('Only PNG, JPG, JPEG, or WEBP images are allowed'));
    }
    cb(null, true);
  },
});

const STUDENT_DOC_EXTS = new Set(['.png', '.jpg', '.jpeg', '.jfif', '.webp', '.pdf']);

const studentDocsUpload = multer({
  storage: makeStorage('student_docs'),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ext = resolveFileExt(file);
    if (!STUDENT_DOC_EXTS.has(ext)) {
      const err = new Error('Documents must be PNG, JPG, JPEG, JFIF, WEBP, or PDF');
      err.status = 400;
      return cb(err);
    }
    cb(null, true);
  },
});

const avatarUpload = multer({
  storage: makeStorage('avatars'),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (!['.png', '.jpg', '.jpeg', '.webp'].includes(ext)) {
      return cb(new Error('Profile photo must be PNG, JPG, JPEG, or WEBP'));
    }
    cb(null, true);
  },
});

const backupUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024 },
});

module.exports = {
  taskUpload,
  submissionUpload,
  companyUpload,
  studentDocsUpload,
  avatarUpload,
  backupUpload,
};
