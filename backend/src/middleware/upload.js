import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { config } from '../config.js';
import { inspectMediaFile } from '../utils/imageMeta.js';

const ALLOWED_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.svg', '.pdf']);

const storage = multer.memoryStorage();

export const uploadMiddleware = multer({
  storage,
  limits: {
    fileSize: 15 * 1024 * 1024, // 15 MB max
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (!ALLOWED_EXTENSIONS.has(ext)) {
      return cb(new Error(`Unsupported file type "${ext}". Allowed: JPG, PNG, WEBP, GIF, SVG, PDF.`));
    }
    cb(null, true);
  },
});

function validateMagicBytes(buffer, ext) {
  if (!buffer || buffer.length < 4) return false;
  if (ext === '.jpg' || ext === '.jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (ext === '.png') {
    return buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
  }
  if (ext === '.gif') {
    return buffer.subarray(0, 3).toString('ascii') === 'GIF';
  }
  if (ext === '.webp') {
    return buffer.length >= 12 &&
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP';
  }
  if (ext === '.pdf') {
    return buffer.subarray(0, 4).toString('ascii') === '%PDF';
  }
  if (ext === '.svg') {
    const text = buffer.toString('utf8', 0, Math.min(buffer.length, 4096)).toLowerCase();
    if (!text.includes('<svg')) return false;
    // Block script tags / event handlers inside SVG uploads
    if (text.includes('<script') || /\son\w+\s*=/.test(text) || text.includes('javascript:')) {
      return false;
    }
    return true;
  }
  return false;
}

export function saveValidatedUpload(file, { targetFilename = null } = {}) {
  const ext = path.extname(file.originalname || '').toLowerCase();
  if (!validateMagicBytes(file.buffer, ext)) {
    throw new Error('File content signature failed security validation or contains disallowed markup.');
  }

  const baseName = path.basename(file.originalname || 'file', ext)
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'upload';

  const finalName = targetFilename || `${baseName}-${crypto.randomUUID().slice(0, 8)}${ext}`;
  const destPath = path.join(config.uploadsDir, finalName);
  fs.mkdirSync(config.uploadsDir, { recursive: true });
  fs.writeFileSync(destPath, file.buffer);

  const meta = inspectMediaFile(destPath);
  const relUrl = `uploads/${finalName}`;

  return {
    filePath: relUrl,
    diskPath: destPath,
    originalName: file.originalname,
    mimeType: file.mimetype || 'application/octet-stream',
    ...meta,
  };
}
