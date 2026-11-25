const multer = require('multer');
const path = require('path');
const fs = require('fs');

const uploadsDir = path.join(__dirname, '../uploads');

// Ensure uploads directory exists
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const ALLOWED_EXTENSIONS = new Set(['.pdf', '.docx']);
const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
]);

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadsDir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
    cb(null, `project-${uniqueSuffix}${ext}`);
  }
});

const fileFilter = (req, file, cb) => {
  const ext = path.extname(file.originalname).toLowerCase();
  const mime = (file.mimetype || '').toLowerCase();

  if (!ALLOWED_EXTENSIONS.has(ext)) {
    const err = new Error('Only .pdf and .docx documents are allowed');
    err.status = 400;
    return cb(err, false);
  }

  // Some clients send application/octet-stream for .docx; allow if extension is valid
  if (ALLOWED_MIME_TYPES.has(mime) || mime === 'application/octet-stream') {
    return cb(null, true);
  }

  const err = new Error('Invalid file MIME type. Only .pdf and .docx documents are allowed');
  err.status = 400;
  return cb(err, false);
};

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 15 * 1024 * 1024 // 15 MB
  }
});

/**
 * Wraps multer single-file upload so JSON requests still pass through cleanly
 * and multer errors return structured 400 responses.
 */
const uploadProjectDocument = (req, res, next) => {
  const contentType = req.headers['content-type'] || '';
  if (!contentType.includes('multipart/form-data')) {
    return next();
  }

  upload.single('document')(req, res, (err) => {
    if (err) {
      if (err instanceof multer.MulterError) {
        const message =
          err.code === 'LIMIT_FILE_SIZE'
            ? 'Document size must not exceed 15 MB'
            : err.message;
        return res.status(400).json({ success: false, message });
      }
      return res.status(err.status || 400).json({
        success: false,
        message: err.message || 'File upload failed'
      });
    }
    next();
  });
};

module.exports = {
  uploadProjectDocument,
  uploadsDir
};
