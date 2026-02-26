import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { randomBytes } from 'crypto';
import db from '../db.js';
import { authenticate } from '../middleware/auth.js';
import type { DbGroup, DbUser } from '../types.js';

const router = Router();

function formatGroup(g: DbGroup) {
  return {
    id: g.id,
    name: g.name,
    description: g.description,
    ownerId: g.owner_id,
    inviteCode: g.invite_code,
    createdAt: g.created_at,
  };
}

// POST /api/groups - create group (one per user)
router.post('/', authenticate, (req, res) => {
  const { name, description } = req.body as { name?: string; description?: string };
  if (!name) return res.status(400).json({ error: 'Group name required' });

  const existing = db.prepare('SELECT id FROM groups WHERE owner_id = ?').get(req.user!.id);
  if (existing) return res.status(409).json({ error: 'You already own a group. Delete it first.' });

  const id = uuidv4();
  const inviteCode = randomBytes(8).toString('hex');

  db.prepare('INSERT INTO groups (id, name, description, owner_id, invite_code) VALUES (?, ?, ?, ?, ?)').run(
    id, name, description ?? null, req.user!.id, inviteCode
  );
  // Owner is automatically a member
  db.prepare('INSERT OR IGNORE INTO group_members (group_id, user_id) VALUES (?, ?)').run(id, req.user!.id);

  const group = db.prepare('SELECT * FROM groups WHERE id = ?').get(id) as DbGroup;
  return res.status(201).json({ group: formatGroup(group) });
});

// GET /api/groups/mine - owned group + members
router.get('/mine', authenticate, (req, res) => {
  const group = db.prepare('SELECT * FROM groups WHERE owner_id = ?').get(req.user!.id) as DbGroup | undefined;
  if (!group) return res.json(null);

  const members = db.prepare(`
    SELECT u.id, u.email, u.name FROM users u
    JOIN group_members gm ON gm.user_id = u.id
    WHERE gm.group_id = ?
  `).all(group.id) as { id: string; email: string; name: string | null }[];

  return res.json({ group: formatGroup(group), members });
});

// GET /api/groups/joined - groups user is member of (but doesn't own)
router.get('/joined', authenticate, (req, res) => {
  const groups = db.prepare(`
    SELECT g.* FROM groups g
    JOIN group_members gm ON gm.group_id = g.id
    WHERE gm.user_id = ? AND g.owner_id != ?
  `).all(req.user!.id, req.user!.id) as DbGroup[];

  return res.json({ groups: groups.map(formatGroup) });
});

// GET /api/groups/:groupId - group details (if member)
router.get('/:groupId', authenticate, (req, res) => {
  const membership = db.prepare('SELECT 1 FROM group_members WHERE group_id = ? AND user_id = ?').get(req.params.groupId, req.user!.id);
  if (!membership) return res.status(403).json({ error: 'Not a member' });

  const group = db.prepare('SELECT * FROM groups WHERE id = ?').get(req.params.groupId) as DbGroup | undefined;
  if (!group) return res.status(404).json({ error: 'Group not found' });

  const members = db.prepare(`
    SELECT u.id, u.email, u.name FROM users u
    JOIN group_members gm ON gm.user_id = u.id
    WHERE gm.group_id = ?
  `).all(group.id) as { id: string; email: string; name: string | null }[];

  return res.json({ group: formatGroup(group), members });
});

// POST /api/groups/join - join by invite code
router.post('/join', authenticate, (req, res) => {
  const { inviteCode } = req.body as { inviteCode?: string };
  if (!inviteCode) return res.status(400).json({ error: 'inviteCode required' });

  const group = db.prepare('SELECT * FROM groups WHERE invite_code = ?').get(inviteCode) as DbGroup | undefined;
  if (!group) return res.status(404).json({ error: 'Invalid invite code' });

  db.prepare('INSERT OR IGNORE INTO group_members (group_id, user_id) VALUES (?, ?)').run(group.id, req.user!.id);
  return res.json({ group: formatGroup(group) });
});

// DELETE /api/groups/:groupId/members/:email - remove member (owner only)
router.delete('/:groupId/members/:email', authenticate, (req, res) => {
  const group = db.prepare('SELECT * FROM groups WHERE id = ? AND owner_id = ?').get(req.params.groupId, req.user!.id) as DbGroup | undefined;
  if (!group) return res.status(403).json({ error: 'Not the group owner' });

  const user = db.prepare('SELECT id FROM users WHERE email = ?').get(req.params.email.toLowerCase()) as { id: string } | undefined;
  if (!user) return res.status(404).json({ error: 'User not found' });
  if (user.id === req.user!.id) return res.status(400).json({ error: 'Cannot remove yourself as owner' });

  db.prepare('DELETE FROM group_members WHERE group_id = ? AND user_id = ?').run(group.id, user.id);
  return res.json({ success: true });
});

// DELETE /api/groups/:groupId - delete group (owner only)
router.delete('/:groupId', authenticate, (req, res) => {
  const group = db.prepare('SELECT id FROM groups WHERE id = ? AND owner_id = ?').get(req.params.groupId, req.user!.id);
  if (!group) return res.status(403).json({ error: 'Not the group owner' });

  db.prepare('DELETE FROM groups WHERE id = ?').run(req.params.groupId);
  return res.json({ success: true });
});

export default router;
