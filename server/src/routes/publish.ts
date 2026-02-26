import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { createHash } from 'crypto';
import db from '../db.js';
import { authenticate } from '../middleware/auth.js';
import type { DbPublish, DbSpaceProfile } from '../types.js';

const router = Router();

function formatPublish(p: DbPublish, slug: string) {
  return {
    publishId: p.id,
    userSlug: slug,
    folder: p.folder,
    path: p.folder ? `/sites/${slug}/${p.folder}/` : `/sites/${slug}/`,
    passwordProtected: p.password_hash !== null,
    groupProtected: p.group_id !== null,
    groupId: p.group_id,
    publishedAt: p.published_at,
  };
}

// GET /api/publish - list user's publishes
router.get('/', authenticate, (req, res) => {
  const profile = db.prepare('SELECT slug FROM space_profiles WHERE user_id = ?').get(req.user!.id) as { slug: string } | undefined;
  if (!profile) return res.json({ publishes: [] });

  const publishes = db.prepare('SELECT * FROM publish WHERE owner_id = ?').all(req.user!.id) as DbPublish[];
  return res.json({ publishes: publishes.map(p => formatPublish(p, profile.slug)) });
});

// POST /api/publish - create or update publish
router.post('/', authenticate, async (req, res) => {
  const { folder, password, groupId } = req.body as { folder?: string; password?: string; groupId?: string };

  const profile = db.prepare('SELECT slug FROM space_profiles WHERE user_id = ?').get(req.user!.id) as { slug: string } | undefined;
  if (!profile) return res.status(400).json({ error: 'You must create a space profile before publishing' });

  const folderKey = folder ?? '';

  // Validate group ownership if specified
  if (groupId) {
    const group = db.prepare('SELECT id FROM groups WHERE id = ?').get(groupId);
    if (!group) return res.status(400).json({ error: 'Group not found' });
  }

  const existing = db.prepare('SELECT * FROM publish WHERE owner_id = ? AND folder_key = ?').get(req.user!.id, folderKey) as DbPublish | undefined;

  let passwordHash: string | null = null;
  if (password) {
    // Use existing id if updating, or generate new one for new publish
    const existingId = existing?.id ?? uuidv4();
    passwordHash = createHash('sha256').update(`${existingId}:${password}`).digest('hex');
    if (!existing) {
      const id = existingId;
      db.prepare(`
        INSERT INTO publish (id, owner_id, user_slug, folder, folder_key, password_hash, group_id)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(id, req.user!.id, profile.slug, folder ?? null, folderKey, passwordHash, groupId ?? null);
      const publish = db.prepare('SELECT * FROM publish WHERE id = ?').get(id) as DbPublish;
      return res.status(201).json(formatPublish(publish, profile.slug));
    }
    db.prepare(`
      UPDATE publish SET password_hash = ?, group_id = ?, published_at = datetime('now') WHERE id = ?
    `).run(passwordHash, groupId ?? null, existing.id);
    const publish = db.prepare('SELECT * FROM publish WHERE id = ?').get(existing.id) as DbPublish;
    return res.json(formatPublish(publish, profile.slug));
  }

  if (existing) {
    db.prepare(`
      UPDATE publish SET password_hash = ?, group_id = ?, published_at = datetime('now') WHERE id = ?
    `).run(password ? passwordHash : null, groupId ?? null, existing.id);
    const publish = db.prepare('SELECT * FROM publish WHERE id = ?').get(existing.id) as DbPublish;
    return res.json(formatPublish(publish, profile.slug));
  }

  const id = uuidv4();
  db.prepare(`
    INSERT INTO publish (id, owner_id, user_slug, folder, folder_key, password_hash, group_id)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(id, req.user!.id, profile.slug, folder ?? null, folderKey, null, groupId ?? null);

  const publish = db.prepare('SELECT * FROM publish WHERE id = ?').get(id) as DbPublish;
  return res.status(201).json(formatPublish(publish, profile.slug));
});

// DELETE /api/publish - remove publish
router.delete('/', authenticate, (req, res) => {
  const { folder } = req.body as { folder?: string };
  const folderKey = folder ?? '';

  const existing = db.prepare('SELECT id FROM publish WHERE owner_id = ? AND folder_key = ?').get(req.user!.id, folderKey);
  if (!existing) return res.status(404).json({ error: 'Publish record not found' });

  db.prepare('DELETE FROM publish WHERE owner_id = ? AND folder_key = ?').run(req.user!.id, folderKey);
  return res.json({ success: true });
});

export default router;
