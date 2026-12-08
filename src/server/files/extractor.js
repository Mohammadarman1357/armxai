import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';

const UPLOAD_ROOT = path.resolve(process.cwd(), '.data', 'uploads');

export const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'text/plain',
  'text/markdown',
  'text/csv',
  'application/json',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'image/png',
  'image/jpeg',
  'image/webp',
]);

export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export function resolveSafeUserFilePath(userId, storageKey) {
  const safeUser = userId.replace(/[^a-zA-Z0-9_-]/g, '');
  const safeKey = path.basename(storageKey);
  const userDir = path.resolve(UPLOAD_ROOT, safeUser);
  fs.mkdirSync(userDir, { recursive: true });
  const resolved = path.resolve(userDir, safeKey);
  if (!resolved.startsWith(userDir + path.sep)) {
    throw new Error('Invalid file storage path.');
  }
  return resolved;
}

export async function saveAndExtractFile(params) {
  const ext = path.extname(params.originalName).toLowerCase();
  let effectiveMime = params.mimeType;

  if (ext === '.md') effectiveMime = 'text/markdown';
  else if (ext === '.txt') effectiveMime = 'text/plain';
  else if (ext === '.csv') effectiveMime = 'text/csv';
  else if (ext === '.json') effectiveMime = 'application/json';
  else if (ext === '.docx') {
    effectiveMime = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  }

  const allowedSet =
    Array.isArray(params.allowedMimeTypes) && params.allowedMimeTypes.length > 0
      ? new Set(params.allowedMimeTypes)
      : ALLOWED_MIME_TYPES;

  if (!allowedSet.has(effectiveMime)) {
    throw new Error(
      'Unsupported file type under current platform rules. Supported formats include PDF, TXT, MD, DOCX, CSV, JSON, PNG, JPG, WEBP.',
    );
  }

  const storageKey = `${crypto.randomUUID()}${ext || '.bin'}`;
  const destPath = resolveSafeUserFilePath(params.userId, storageKey);
  fs.writeFileSync(destPath, params.buffer);

  let extractedText = '';
  if (
    effectiveMime === 'text/plain' ||
    effectiveMime === 'text/markdown' ||
    effectiveMime === 'text/csv' ||
    effectiveMime === 'application/json'
  ) {
    extractedText = params.buffer.toString('utf8').slice(0, 120000);
  } else if (
    effectiveMime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    try {
      const zip = await JSZip.loadAsync(params.buffer);
      const docXml = await zip.file('word/document.xml')?.async('string');
      if (docXml) {
        extractedText = docXml
          .replace(/<w:p[^>]*>/g, '\n')
          .replace(/<[^>]+>/g, '')
          .replace(/&amp;/g, '&')
          .replace(/&lt;/g, '<')
          .replace(/&gt;/g, '>')
          .replace(/&quot;/g, '"')
          .replace(/\n{3,}/g, '\n\n')
          .trim()
          .slice(0, 120000);
      }
    } catch {
      extractedText = '[DOCX parsed with limited formatting]';
    }
  } else if (effectiveMime === 'application/pdf') {
    extractedText = '[PDF document stored for multimodal analysis]';
  } else if (effectiveMime.startsWith('image/')) {
    extractedText = '[Image file stored for vision analysis]';
  }

  return { storageKey, extractedText, mimeType: effectiveMime };
}

export function readStoredFileBase64(userId, storageKey) {
  try {
    const filePath = resolveSafeUserFilePath(userId, storageKey);
    if (!fs.existsSync(filePath)) return null;
    return fs.readFileSync(filePath).toString('base64');
  } catch {
    return null;
  }
}

export function deleteStoredFile(userId, storageKey) {
  try {
    const filePath = resolveSafeUserFilePath(userId, storageKey);
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch {
    // Ignore cleanup errors
  }
}
