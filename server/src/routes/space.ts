import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import db from '../db.js';
import { authenticate } from '../middleware/auth.js';
import { computeBadges, computeStats } from '../lib/badges.js';
import type { DbSpaceProfile, DbPublish } from '../types.js';

const router = Router();

function formatProfile(p: DbSpaceProfile) {
  return {
    id: p.id,
    userId: p.user_id,
    spaceName: p.space_name,
    slug: p.slug,
    displayName: p.display_name,
    companyRole: p.company_role,
    bio: p.bio,
    colorPrimary: p.color_primary,
    colorSecondary: p.color_secondary,
    colorAccent: p.color_accent,
    createdAt: p.created_at,
    updatedAt: p.updated_at,
  };
}

function validateSlug(slug: string): boolean {
  return /^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$/.test(slug);
}

// GET /api/space/me
router.get('/me', authenticate, (req, res) => {
  const profile = db.prepare('SELECT * FROM space_profiles WHERE user_id = ?').get(req.user!.id) as DbSpaceProfile | undefined;
  if (!profile) return res.json(null);
  return res.json(formatProfile(profile));
});

// GET /api/space/check-slug/:slug
router.get('/check-slug/:slug', authenticate, (req, res) => {
  const { slug } = req.params;
  if (!validateSlug(slug)) return res.json({ available: false, reason: 'Invalid slug format' });
  const existing = db.prepare('SELECT id, user_id FROM space_profiles WHERE slug = ?').get(slug) as { id: string; user_id: string } | undefined;
  if (!existing) return res.json({ available: true });
  // Available if it's the user's own slug
  return res.json({ available: existing.user_id === req.user!.id });
});

// POST /api/space
router.post('/', authenticate, (req, res) => {
  const { spaceName, slug, displayName, companyRole, bio, colors } = req.body as {
    spaceName?: string; slug?: string; displayName?: string; companyRole?: string; bio?: string;
    colors?: { primary?: string; secondary?: string; accent?: string };
  };

  if (!spaceName || !slug) {
    return res.status(400).json({ error: 'spaceName and slug required' });
  }
  if (!validateSlug(slug)) {
    return res.status(400).json({ error: 'Invalid slug: must be 3-50 lowercase alphanumeric with hyphens' });
  }

  const existing = db.prepare('SELECT id FROM space_profiles WHERE user_id = ?').get(req.user!.id);
  if (existing) return res.status(409).json({ error: 'Space profile already exists. Use PUT to update.' });

  const slugTaken = db.prepare('SELECT id FROM space_profiles WHERE slug = ?').get(slug);
  if (slugTaken) return res.status(409).json({ error: 'Slug already taken' });

  const id = uuidv4();
  db.prepare(`
    INSERT INTO space_profiles (id, user_id, space_name, slug, display_name, company_role, bio, color_primary, color_secondary, color_accent)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id, req.user!.id, spaceName, slug,
    displayName ?? null, companyRole ?? null, bio ?? null,
    colors?.primary ?? '#6366f1', colors?.secondary ?? '#8b5cf6', colors?.accent ?? '#ec4899'
  );

  const profile = db.prepare('SELECT * FROM space_profiles WHERE id = ?').get(id) as DbSpaceProfile;
  return res.status(201).json(formatProfile(profile));
});

// PUT /api/space
router.put('/', authenticate, (req, res) => {
  const { spaceName, slug, displayName, companyRole, bio, colors } = req.body as {
    spaceName?: string; slug?: string; displayName?: string; companyRole?: string; bio?: string;
    colors?: { primary?: string; secondary?: string; accent?: string };
  };

  const profile = db.prepare('SELECT * FROM space_profiles WHERE user_id = ?').get(req.user!.id) as DbSpaceProfile | undefined;
  if (!profile) return res.status(404).json({ error: 'No space profile found' });

  if (slug && slug !== profile.slug) {
    if (!validateSlug(slug)) return res.status(400).json({ error: 'Invalid slug format' });
    const taken = db.prepare('SELECT id FROM space_profiles WHERE slug = ? AND user_id != ?').get(slug, req.user!.id);
    if (taken) return res.status(409).json({ error: 'Slug already taken' });
  }

  db.prepare(`
    UPDATE space_profiles SET
      space_name = ?,
      slug = ?,
      display_name = ?,
      company_role = ?,
      bio = ?,
      color_primary = ?,
      color_secondary = ?,
      color_accent = ?,
      updated_at = datetime('now')
    WHERE user_id = ?
  `).run(
    spaceName ?? profile.space_name,
    slug ?? profile.slug,
    displayName !== undefined ? displayName : profile.display_name,
    companyRole !== undefined ? companyRole : profile.company_role,
    bio !== undefined ? bio : profile.bio,
    colors?.primary ?? profile.color_primary,
    colors?.secondary ?? profile.color_secondary,
    colors?.accent ?? profile.color_accent,
    req.user!.id
  );

  const updated = db.prepare('SELECT * FROM space_profiles WHERE user_id = ?').get(req.user!.id) as DbSpaceProfile;
  return res.json(formatProfile(updated));
});

// GET /api/public/space/:slug (no auth) — also handles /api/space/public/:slug
router.get('/public/:slug', (req, res) => {
  const { slug } = req.params;
  const profile = db.prepare('SELECT * FROM space_profiles WHERE slug = ?').get(slug) as DbSpaceProfile | undefined;
  if (!profile) return res.status(404).json({ error: 'Space not found' });

  const publishes = db.prepare(`
    SELECT p.id, p.folder, p.folder_key, p.password_hash, p.group_id, p.published_at
    FROM publish p WHERE p.owner_id = ?
  `).all(profile.user_id) as DbPublish[];

  const badges = computeBadges(profile.user_id);
  const stats = computeStats(profile.user_id);

  const publishedPages = publishes.map(p => ({
    id: p.id,
    folder: p.folder,
    path: p.folder ? `/sites/${profile.slug}/${p.folder}/` : `/sites/${profile.slug}/`,
    passwordProtected: p.password_hash !== null,
    groupProtected: p.group_id !== null,
    publishedAt: p.published_at,
  }));

  return res.json({
    profile: formatProfile(profile),
    badges,
    publishedPages,
    stats,
  });
});

export default router;
