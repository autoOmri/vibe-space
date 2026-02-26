import { Router, Request, Response } from 'express';
import { createHmac, timingSafeEqual, createHash } from 'crypto';
import mime from 'mime-types';
import db from '../db.js';
import { createFileReadStream, getFilePath } from '../lib/fileStorage.js';
import { authenticate } from '../middleware/auth.js';
import jwt from 'jsonwebtoken';
import { JWT_SECRET } from '../middleware/auth.js';
import type { DbPublish, DbFile, DbSpaceProfile } from '../types.js';
import fs from 'fs';

const router = Router();

const SITE_SECRET = process.env.SITE_SECRET ?? 'default-site-secret-change-me';

function siteCookieValue(publishId: string, passwordHash: string): string {
  return createHmac('sha256', SITE_SECRET).update(`${publishId}:${passwordHash}`).digest('hex');
}

function verifySiteCookie(cookie: string | undefined, publishId: string, passwordHash: string): boolean {
  if (!cookie) return false;
  try {
    const expected = siteCookieValue(publishId, passwordHash);
    if (expected.length !== cookie.length) return false;
    return timingSafeEqual(Buffer.from(cookie), Buffer.from(expected));
  } catch { return false; }
}

function groupCookieValue(publishId: string, email: string): string {
  return `${email}|${createHmac('sha256', SITE_SECRET).update(`group:${publishId}:${email}`).digest('hex')}`;
}

function verifyGroupCookie(cookie: string | undefined, publishId: string): string | null {
  if (!cookie) return null;
  const idx = cookie.lastIndexOf('|');
  if (idx < 0) return null;
  const email = cookie.slice(0, idx);
  const hmac = cookie.slice(idx + 1);
  try {
    const expected = createHmac('sha256', SITE_SECRET).update(`group:${publishId}:${email}`).digest('hex');
    if (expected.length !== hmac.length) return null;
    if (timingSafeEqual(Buffer.from(hmac), Buffer.from(expected))) return email;
  } catch {}
  return null;
}

const PASSWORD_FORM = (action: string) => `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Password Required</title>
  <style>
    body{font-family:system-ui,sans-serif;background:#0f0f0f;color:#e5e5e5;display:flex;align-items:center;justify-content:center;min-height:100vh;margin:0}
    .box{background:#1a1a2e;border:1px solid #2d2d4e;border-radius:12px;padding:2rem;width:100%;max-width:360px}
    h2{margin:0 0 1.5rem;font-size:1.25rem}
    input{width:100%;box-sizing:border-box;background:#0f0f1a;border:1px solid #3d3d6e;border-radius:8px;padding:.75rem 1rem;color:#fff;font-size:1rem;margin-bottom:1rem}
    button{width:100%;background:#6366f1;color:#fff;border:none;border-radius:8px;padding:.75rem;font-size:1rem;cursor:pointer;font-weight:500}
    button:hover{background:#4f46e5}
    p{color:#888;font-size:.875rem;margin-top:1rem;text-align:center}
  </style>
</head>
<body>
  <div class="box">
    <h2>Password Required</h2>
    <form method="POST" action="${action}">
      <input type="password" name="password" placeholder="Enter password" autofocus required />
      <button type="submit">Access Site</button>
    </form>
    <p>This site is password protected.</p>
  </div>
</body>
</html>`;

const VIBE_BAR = (userSlug: string) => `<div id="vibe-space-bar" style="position:fixed;top:0;left:0;right:0;z-index:99999;background:rgba(15,15,26,.92);backdrop-filter:blur(8px);border-bottom:1px solid rgba(99,102,241,.3);padding:6px 16px;font-family:system-ui,sans-serif;font-size:12px;color:#9ca3af;display:flex;align-items:center;gap:8px;"><span style="color:#6366f1;font-weight:600">VibeSpace</span><span>·</span><span>Hosted by <a href="/space/${userSlug}" style="color:#a5b4fc;text-decoration:none;font-weight:500">@${userSlug}</a></span></div><div style="height:33px"></div>`;

function injectTopBar(html: string, userSlug: string): string {
  const bar = VIBE_BAR(userSlug);
  if (html.includes('</body>')) {
    return html.replace('</body>', `${bar}</body>`);
  }
  return bar + html;
}

async function serveAsset(res: Response, ownerId: string, folder: string | null, assetName: string): Promise<void> {
  const file = db.prepare('SELECT * FROM files WHERE owner_id = ? AND folder IS ? AND file_name = ?').get(ownerId, folder, assetName) as DbFile | undefined;
  if (!file) {
    res.status(404).send('File not found');
    return;
  }

  const contentType = (mime.lookup(file.file_name) || 'application/octet-stream') as string;
  res.setHeader('Content-Type', contentType);

  const stream = createFileReadStream(ownerId, file.folder, file.id, file.file_name);
  stream.on('error', () => res.status(404).send('File not found on disk'));
  stream.pipe(res);
}

async function serveHtmlWithBar(res: Response, ownerId: string, folder: string | null, userSlug: string): Promise<void> {
  // Try index.html first, then first .html file
  let file = db.prepare("SELECT * FROM files WHERE owner_id = ? AND folder IS ? AND file_name = 'index.html'").get(ownerId, folder) as DbFile | undefined;
  if (!file) {
    file = db.prepare("SELECT * FROM files WHERE owner_id = ? AND folder IS ? AND file_name LIKE '%.html' ORDER BY uploaded_at LIMIT 1").get(ownerId, folder) as DbFile | undefined;
  }

  if (!file) {
    // Show file listing
    const files = db.prepare('SELECT file_name FROM files WHERE owner_id = ? AND folder IS ?').all(ownerId, folder) as { file_name: string }[];
    const links = files.map(f => `<li><a href="${f.file_name}">${f.file_name}</a></li>`).join('');
    const listing = `<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Index of /${userSlug}${folder ? '/' + folder : ''}</title></head><body><h2>Files</h2><ul>${links}</ul></body></html>`;
    res.setHeader('Content-Type', 'text/html');
    res.send(injectTopBar(listing, userSlug));
    return;
  }

  const filePath = getFilePath(ownerId, folder, file.id, file.file_name);
  if (!fs.existsSync(filePath)) {
    res.status(404).send('File not found on disk');
    return;
  }

  const content = fs.readFileSync(filePath, 'utf8');
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.send(injectTopBar(content, userSlug));
}

// POST /sites/:userSlug/_auth  (root password auth)
router.post('/:userSlug/_auth', (req, res) => {
  handlePasswordAuth(req, res, req.params.userSlug, null);
});

// POST /sites/:userSlug/:folder/_auth
router.post('/:userSlug/:folder/_auth', (req, res) => {
  handlePasswordAuth(req, res, req.params.userSlug, req.params.folder);
});

function handlePasswordAuth(req: Request, res: Response, userSlug: string, folder: string | null) {
  const folderKey = folder ?? '';
  const publish = db.prepare('SELECT * FROM publish WHERE user_slug = ? AND folder_key = ?').get(userSlug, folderKey) as DbPublish | undefined;

  if (!publish || !publish.password_hash) {
    return res.status(400).send('Not password protected');
  }

  const { password } = req.body as { password?: string };
  if (!password) return res.status(400).send('Password required');

  const hash = createHash('sha256').update(`${publish.id}:${password}`).digest('hex');
  if (hash !== publish.password_hash) {
    const returnTo = folder ? `/sites/${userSlug}/${folder}/` : `/sites/${userSlug}/`;
    return res.status(401).send(PASSWORD_FORM(`${returnTo}_auth`));
  }

  const cookieVal = siteCookieValue(publish.id, publish.password_hash);
  res.setHeader('Set-Cookie', `vs_site_${publish.id}=${cookieVal}; HttpOnly; Path=/; SameSite=Lax; Max-Age=86400`);
  const returnTo = folder ? `/sites/${userSlug}/${folder}/` : `/sites/${userSlug}/`;
  return res.redirect(returnTo);
}

// POST /sites/:userSlug/_group-auth
router.post('/:userSlug/_group-auth', (req, res) => {
  handleGroupAuth(req, res, req.params.userSlug, null);
});

// POST /sites/:userSlug/:folder/_group-auth
router.post('/:userSlug/:folder/_group-auth', (req, res) => {
  handleGroupAuth(req, res, req.params.userSlug, req.params.folder);
});

function handleGroupAuth(req: Request, res: Response, userSlug: string, folder: string | null) {
  const folderKey = folder ?? '';
  const publish = db.prepare('SELECT * FROM publish WHERE user_slug = ? AND folder_key = ?').get(userSlug, folderKey) as DbPublish | undefined;

  if (!publish || !publish.group_id) {
    return res.status(400).json({ error: 'Not group protected' });
  }

  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Authentication required' });
  }

  try {
    const payload = jwt.verify(authHeader.slice(7), JWT_SECRET) as { userId: string; email: string };
    const membership = db.prepare('SELECT 1 FROM group_members WHERE group_id = ? AND user_id = ?').get(publish.group_id, payload.userId);
    if (!membership) {
      return res.status(403).json({ error: 'Not a member of this group' });
    }

    const cookieVal = groupCookieValue(publish.id, payload.email);
    res.setHeader('Set-Cookie', `vs_group_${publish.id}=${cookieVal}; HttpOnly; Path=/; SameSite=Lax; Max-Age=86400`);

    const returnTo = folder ? `/sites/${userSlug}/${folder}/` : `/sites/${userSlug}/`;
    return res.json({ success: true, redirect: returnTo });
  } catch {
    return res.status(401).json({ error: 'Invalid token' });
  }
}

// Main site handler
router.get('/:userSlug', (req, res) => handleSiteRequest(req, res));
router.get('/:userSlug/', (req, res) => handleSiteRequest(req, res));
router.get('/:userSlug/*', (req, res) => handleSiteRequest(req, res));

async function handleSiteRequest(req: Request, res: Response): Promise<void> {
  const userSlug = req.params.userSlug;
  const restPath = (req.params as Record<string, string>)[0] ?? '';

  const profile = db.prepare('SELECT user_id FROM space_profiles WHERE slug = ?').get(userSlug) as { user_id: string } | undefined;
  if (!profile) {
    res.status(404).send('<h1>404 – Site not found</h1>');
    return;
  }

  const ownerId = profile.user_id;
  const parts = restPath.split('/').filter(Boolean);

  // Determine folder and asset
  let publishFolder: string | null = null;
  let assetName: string | null = null;

  if (parts.length === 0) {
    // /sites/:userSlug/  → root
    publishFolder = null;
    assetName = null; // will serve index
  } else if (parts.length === 1) {
    // Could be /:folder/ or /:asset
    const folderPublish = db.prepare('SELECT id FROM publish WHERE user_slug = ? AND folder_key = ?').get(userSlug, parts[0]);
    if (folderPublish) {
      publishFolder = parts[0];
      assetName = null;
    } else {
      publishFolder = null;
      assetName = parts[0];
    }
  } else {
    // /:folder/:asset  or  /:asset1/:asset2 (treat first as folder if published)
    const folderPublish = db.prepare('SELECT id FROM publish WHERE user_slug = ? AND folder_key = ?').get(userSlug, parts[0]);
    if (folderPublish) {
      publishFolder = parts[0];
      assetName = parts.slice(1).join('/');
    } else {
      publishFolder = null;
      assetName = parts.join('/');
    }
  }

  const folderKey = publishFolder ?? '';
  const publish = db.prepare('SELECT * FROM publish WHERE user_slug = ? AND folder_key = ?').get(userSlug, folderKey) as DbPublish | undefined;

  if (!publish) {
    res.status(404).send('<h1>404 – Page not published</h1>');
    return;
  }

  // Password check
  if (publish.password_hash) {
    const cookie = (req.cookies as Record<string, string>)?.[`vs_site_${publish.id}`];
    if (!verifySiteCookie(cookie, publish.id, publish.password_hash)) {
      const authAction = publishFolder ? `/sites/${userSlug}/${publishFolder}/_auth` : `/sites/${userSlug}/_auth`;
      res.setHeader('Content-Type', 'text/html');
      res.send(PASSWORD_FORM(authAction));
      return;
    }
  }

  // Group check
  if (publish.group_id) {
    const cookie = (req.cookies as Record<string, string>)?.[`vs_group_${publish.id}`];
    const email = verifyGroupCookie(cookie, publish.id);
    if (!email) {
      const returnTo = encodeURIComponent(req.path);
      res.redirect(`/verify-access?redirect=${returnTo}`);
      return;
    }
    // Verify still a member
    const user = db.prepare('SELECT id FROM users WHERE email = ?').get(email) as { id: string } | undefined;
    if (!user) {
      res.redirect(`/verify-access?redirect=${encodeURIComponent(req.path)}`);
      return;
    }
    const membership = db.prepare('SELECT 1 FROM group_members WHERE group_id = ? AND user_id = ?').get(publish.group_id, user.id);
    if (!membership) {
      res.redirect(`/verify-access?redirect=${encodeURIComponent(req.path)}`);
      return;
    }
  }

  // Serve the content
  if (!assetName) {
    await serveHtmlWithBar(res, ownerId, publishFolder, userSlug);
  } else {
    // Serving a specific asset
    const simpleAsset = assetName.split('/').pop() ?? assetName;
    await serveAsset(res, ownerId, publishFolder, simpleAsset);
  }
}

export default router;
