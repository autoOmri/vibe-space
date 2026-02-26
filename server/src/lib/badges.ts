import db from '../db.js';

interface BadgeStats {
  fileCount: number;
  publishCount: number;
  folderCount: number;
  hasHtml: boolean;
  hasCss: boolean;
  hasJs: boolean;
  hasPasswordProtected: boolean;
}

function getStats(userId: string): BadgeStats {
  const files = db.prepare('SELECT file_name, folder FROM files WHERE owner_id = ?').all(userId) as { file_name: string; folder: string | null }[];
  const publishes = db.prepare('SELECT password_hash FROM publish WHERE owner_id = ?').all(userId) as { password_hash: string | null }[];

  const folders = new Set(files.map(f => f.folder).filter(Boolean));
  const extensions = files.map(f => f.file_name.split('.').pop()?.toLowerCase() ?? '');

  return {
    fileCount: files.length,
    publishCount: publishes.length,
    folderCount: folders.size,
    hasHtml: extensions.includes('html'),
    hasCss: extensions.includes('css'),
    hasJs: extensions.includes('js') || extensions.includes('ts'),
    hasPasswordProtected: publishes.some(p => p.password_hash !== null),
  };
}

export function computeBadges(userId: string): string[] {
  const stats = getStats(userId);
  const badges: string[] = [];

  if (stats.fileCount >= 1) badges.push('First File');
  if (stats.fileCount >= 10) badges.push('File Hoarder');
  if (stats.publishCount >= 1) badges.push('Publisher');
  if (stats.publishCount >= 5) badges.push('Prolific Publisher');
  if (stats.folderCount >= 1) badges.push('Folder Organizer');
  if (stats.hasHtml && stats.hasCss && stats.hasJs) badges.push('Web Developer');
  if (stats.hasPasswordProtected) badges.push('Locked Down');
  if (stats.fileCount >= 50) badges.push('Power User');

  return badges;
}

export function computeStats(userId: string) {
  const fileCount = (db.prepare('SELECT COUNT(*) as c FROM files WHERE owner_id = ?').get(userId) as { c: number }).c;
  const publishCount = (db.prepare('SELECT COUNT(*) as c FROM publish WHERE owner_id = ?').get(userId) as { c: number }).c;
  const folderCount = (db.prepare('SELECT COUNT(DISTINCT folder) as c FROM files WHERE owner_id = ? AND folder IS NOT NULL').get(userId) as { c: number }).c;
  return { fileCount, publishCount, folderCount };
}
