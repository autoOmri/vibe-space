import { Router } from 'express';
import multer from 'multer';
import { v4 as uuidv4 } from 'uuid';
import mime from 'mime-types';
import db from '../db.js';
import { authenticate } from '../middleware/auth.js';
import {
  writeFileContent, createFileReadStream, deleteFile, moveFile, renameFile,
  validateFileName, validateFolderName, initialFileContent, getFilePath
} from '../lib/fileStorage.js';
import type { DbFile } from '../types.js';

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 50 * 1024 * 1024 } });

function formatFile(f: DbFile) {
  return { id: f.id, fileName: f.file_name, folder: f.folder, uploadedAt: f.uploaded_at };
}

// GET /api/files
router.get('/', authenticate, (req, res) => {
  const { folder } = req.query;
  let files: DbFile[];
  if (folder === undefined) {
    files = db.prepare('SELECT * FROM files WHERE owner_id = ? ORDER BY folder, file_name').all(req.user!.id) as DbFile[];
  } else if (folder === '') {
    files = db.prepare('SELECT * FROM files WHERE owner_id = ? AND folder IS NULL ORDER BY file_name').all(req.user!.id) as DbFile[];
  } else {
    files = db.prepare('SELECT * FROM files WHERE owner_id = ? AND folder = ? ORDER BY file_name').all(req.user!.id, folder) as DbFile[];
  }
  return res.json({ files: files.map(formatFile) });
});

// POST /api/files/upload
router.post('/upload', authenticate, upload.single('file'), async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file provided' });

  const folder = req.body.folder || null;
  const fileName = req.file.originalname;

  if (!validateFileName(fileName)) return res.status(400).json({ error: 'Invalid file name' });
  if (folder && !validateFolderName(folder)) return res.status(400).json({ error: 'Invalid folder name' });

  const fileId = uuidv4();

  try {
    await writeFileContent(req.user!.id, folder, fileId, fileName, req.file.buffer);
    db.prepare('INSERT INTO files (id, owner_id, file_name, folder) VALUES (?, ?, ?, ?)').run(
      fileId, req.user!.id, fileName, folder
    );
    const file = db.prepare('SELECT * FROM files WHERE id = ?').get(fileId) as DbFile;
    return res.status(201).json({ file: formatFile(file) });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to save file' });
  }
});

// POST /api/files/create
router.post('/create', authenticate, async (req, res) => {
  const { fileName, folder } = req.body as { fileName?: string; folder?: string };

  if (!fileName) return res.status(400).json({ error: 'fileName required' });
  if (!validateFileName(fileName)) return res.status(400).json({ error: 'Invalid file name' });
  if (folder && !validateFolderName(folder)) return res.status(400).json({ error: 'Invalid folder name' });

  const fileId = uuidv4();
  const initialContent = initialFileContent(fileName);

  try {
    await writeFileContent(req.user!.id, folder ?? null, fileId, fileName, initialContent);
    db.prepare('INSERT INTO files (id, owner_id, file_name, folder) VALUES (?, ?, ?, ?)').run(
      fileId, req.user!.id, fileName, folder ?? null
    );
    const file = db.prepare('SELECT * FROM files WHERE id = ?').get(fileId) as DbFile;
    return res.status(201).json({ file: formatFile(file), initialContent });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to create file' });
  }
});

// GET /api/files/content/:fileId
router.get('/content/:fileId', authenticate, (req, res) => {
  const file = db.prepare('SELECT * FROM files WHERE id = ? AND owner_id = ?').get(req.params.fileId, req.user!.id) as DbFile | undefined;
  if (!file) return res.status(404).json({ error: 'File not found' });

  const contentType = mime.lookup(file.file_name) || 'application/octet-stream';
  res.setHeader('Content-Type', contentType);

  const stream = createFileReadStream(req.user!.id, file.folder, file.id, file.file_name);
  stream.on('error', () => res.status(404).json({ error: 'File not found on disk' }));
  stream.pipe(res);
});

// PUT /api/files/:fileId - save content
router.put('/:fileId', authenticate, async (req, res) => {
  const file = db.prepare('SELECT * FROM files WHERE id = ? AND owner_id = ?').get(req.params.fileId, req.user!.id) as DbFile | undefined;
  if (!file) return res.status(404).json({ error: 'File not found' });

  let content = '';
  req.on('data', chunk => { content += chunk; });
  req.on('end', async () => {
    try {
      await writeFileContent(req.user!.id, file.folder, file.id, file.file_name, content);
      return res.json({ success: true });
    } catch {
      return res.status(500).json({ error: 'Failed to save file' });
    }
  });
});

// PATCH /api/files/:fileId/rename
router.patch('/:fileId/rename', authenticate, async (req, res) => {
  const { fileName } = req.body as { fileName?: string };
  if (!fileName) return res.status(400).json({ error: 'fileName required' });
  if (!validateFileName(fileName)) return res.status(400).json({ error: 'Invalid file name' });

  const file = db.prepare('SELECT * FROM files WHERE id = ? AND owner_id = ?').get(req.params.fileId, req.user!.id) as DbFile | undefined;
  if (!file) return res.status(404).json({ error: 'File not found' });

  try {
    await renameFile(req.user!.id, file.folder, file.id, file.file_name, fileName);
    db.prepare('UPDATE files SET file_name = ? WHERE id = ?').run(fileName, file.id);
    const updated = db.prepare('SELECT * FROM files WHERE id = ?').get(file.id) as DbFile;
    return res.json({ file: formatFile(updated) });
  } catch {
    return res.status(500).json({ error: 'Failed to rename file' });
  }
});

// PATCH /api/files/:fileId/move
router.patch('/:fileId/move', authenticate, async (req, res) => {
  const { folder } = req.body as { folder?: string | null };
  const newFolder = folder || null;

  if (newFolder && !validateFolderName(newFolder)) return res.status(400).json({ error: 'Invalid folder name' });

  const file = db.prepare('SELECT * FROM files WHERE id = ? AND owner_id = ?').get(req.params.fileId, req.user!.id) as DbFile | undefined;
  if (!file) return res.status(404).json({ error: 'File not found' });

  try {
    await moveFile(req.user!.id, file.folder, file.id, file.file_name, newFolder);
    db.prepare('UPDATE files SET folder = ? WHERE id = ?').run(newFolder, file.id);
    const updated = db.prepare('SELECT * FROM files WHERE id = ?').get(file.id) as DbFile;
    return res.json({ file: formatFile(updated) });
  } catch {
    return res.status(500).json({ error: 'Failed to move file' });
  }
});

// DELETE /api/files/:fileId
router.delete('/:fileId', authenticate, async (req, res) => {
  const file = db.prepare('SELECT * FROM files WHERE id = ? AND owner_id = ?').get(req.params.fileId, req.user!.id) as DbFile | undefined;
  if (!file) return res.status(404).json({ error: 'File not found' });

  try {
    await deleteFile(req.user!.id, file.folder, file.id, file.file_name);
    db.prepare('DELETE FROM files WHERE id = ?').run(file.id);
    return res.json({ success: true });
  } catch {
    return res.status(500).json({ error: 'Failed to delete file' });
  }
});

export default router;
