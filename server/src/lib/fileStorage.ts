import fs from 'fs';
import fsp from 'fs/promises';
import path from 'path';
import { DATA_DIR } from '../db.js';

/** Validate a file name: no path separators, no .., not empty */
export function validateFileName(name: string): boolean {
  if (!name || name.length > 255) return false;
  if (name.includes('/') || name.includes('\\')) return false;
  if (name === '..' || name === '.') return false;
  if (name.startsWith('..') || name.includes('/../') || name.includes('/..')) return false;
  return true;
}

/** Validate a folder name */
export function validateFolderName(folder: string): boolean {
  if (!folder || folder.length > 100) return false;
  if (folder.includes('/') || folder.includes('\\')) return false;
  if (folder === '..' || folder === '.') return false;
  return true;
}

/** Resolve the directory path for a file */
export function getFileDir(ownerId: string, folder: string | null, fileId: string): string {
  if (folder) {
    return path.join(DATA_DIR, 'users', ownerId, 'files', folder, fileId);
  }
  return path.join(DATA_DIR, 'users', ownerId, 'files', fileId);
}

/** Resolve the full file path */
export function getFilePath(ownerId: string, folder: string | null, fileId: string, fileName: string): string {
  return path.join(getFileDir(ownerId, folder, fileId), fileName);
}

/** Ensure a directory exists */
export async function ensureDir(dirPath: string): Promise<void> {
  await fsp.mkdir(dirPath, { recursive: true });
}

/** Write content to a file (creates directories as needed) */
export async function writeFileContent(
  ownerId: string,
  folder: string | null,
  fileId: string,
  fileName: string,
  content: Buffer | string
): Promise<void> {
  const dir = getFileDir(ownerId, folder, fileId);
  await ensureDir(dir);
  const filePath = path.join(dir, fileName);
  await fsp.writeFile(filePath, content);
}

/** Read file content as a string */
export async function readFileContent(
  ownerId: string,
  folder: string | null,
  fileId: string,
  fileName: string
): Promise<string> {
  const filePath = getFilePath(ownerId, folder, fileId, fileName);
  return fsp.readFile(filePath, 'utf8');
}

/** Create a read stream for a file */
export function createFileReadStream(
  ownerId: string,
  folder: string | null,
  fileId: string,
  fileName: string
): fs.ReadStream {
  const filePath = getFilePath(ownerId, folder, fileId, fileName);
  return fs.createReadStream(filePath);
}

/** Delete a file and its containing directory */
export async function deleteFile(
  ownerId: string,
  folder: string | null,
  fileId: string,
  fileName: string
): Promise<void> {
  const dir = getFileDir(ownerId, folder, fileId);
  await fsp.rm(dir, { recursive: true, force: true });
}

/** Move a file to a new folder (or root) */
export async function moveFile(
  ownerId: string,
  oldFolder: string | null,
  fileId: string,
  fileName: string,
  newFolder: string | null
): Promise<void> {
  const oldDir = getFileDir(ownerId, oldFolder, fileId);
  const newDir = getFileDir(ownerId, newFolder, fileId);
  if (oldDir === newDir) return;
  const content = await fsp.readFile(path.join(oldDir, fileName));
  await ensureDir(newDir);
  await fsp.writeFile(path.join(newDir, fileName), content);
  await fsp.rm(oldDir, { recursive: true, force: true });
}

/** Rename a file on disk */
export async function renameFile(
  ownerId: string,
  folder: string | null,
  fileId: string,
  oldName: string,
  newName: string
): Promise<void> {
  const dir = getFileDir(ownerId, folder, fileId);
  const oldPath = path.join(dir, oldName);
  const newPath = path.join(dir, newName);
  await fsp.rename(oldPath, newPath);
}

/** Check if a file exists on disk */
export function fileExists(
  ownerId: string,
  folder: string | null,
  fileId: string,
  fileName: string
): boolean {
  const filePath = getFilePath(ownerId, folder, fileId, fileName);
  return fs.existsSync(filePath);
}

/** Generate minimal HTML template */
export function htmlTemplate(fileName: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${fileName.replace('.html', '')}</title>
</head>
<body>
  <h1>Hello, World!</h1>
  <p>Welcome to ${fileName}</p>
</body>
</html>
`;
}

/** Generate initial content for a new file based on extension */
export function initialFileContent(fileName: string): string {
  const ext = path.extname(fileName).toLowerCase();
  switch (ext) {
    case '.html':
      return htmlTemplate(fileName);
    case '.css':
      return `/* ${fileName} */\n\nbody {\n  margin: 0;\n  padding: 0;\n  font-family: sans-serif;\n}\n`;
    case '.js':
      return `// ${fileName}\n\nconsole.log('Hello from ${fileName}');\n`;
    case '.ts':
      return `// ${fileName}\n\nconst message: string = 'Hello from ${fileName}';\nconsole.log(message);\n`;
    case '.json':
      return `{\n  "name": "my-project"\n}\n`;
    case '.md':
      return `# ${fileName.replace('.md', '')}\n\nWelcome!\n`;
    default:
      return `// ${fileName}\n`;
  }
}
