import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Globe, FileText, Lock, Users, Folder } from 'lucide-react';

interface PublishedPage {
  id: string;
  folder: string | null;
  path: string;
  passwordProtected: boolean;
  groupProtected: boolean;
  publishedAt: string;
}

interface SpaceData {
  profile: {
    spaceName: string;
    slug: string;
    displayName: string | null;
    companyRole: string | null;
    bio: string | null;
    colorPrimary: string;
    colorSecondary: string;
    colorAccent: string;
  };
  badges: string[];
  publishedPages: PublishedPage[];
  stats: { fileCount: number; publishCount: number; folderCount: number };
}

const BADGE_ICONS: Record<string, string> = {
  'First File': '📄',
  'File Hoarder': '🗄️',
  'Publisher': '🌐',
  'Prolific Publisher': '🚀',
  'Folder Organizer': '📁',
  'Web Developer': '💻',
  'Locked Down': '🔒',
  'Power User': '⚡',
};

export default function PublicSpace() {
  const { slug } = useParams<{ slug: string }>();
  const [data, setData] = useState<SpaceData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch(`/api/public/space/${slug}`);
        if (!res.ok) { setError('Space not found'); return; }
        setData(await res.json());
      } catch { setError('Failed to load space'); }
      finally { setLoading(false); }
    })();
  }, [slug]);

  if (loading) return (
    <div className="min-h-screen bg-gray-950 flex items-center justify-center">
      <div className="w-8 h-8 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
    </div>
  );

  if (error || !data) return (
    <div className="min-h-screen bg-gray-950 flex items-center justify-center">
      <div className="text-center">
        <div className="text-5xl mb-4">😕</div>
        <h1 className="text-2xl font-bold text-white mb-2">Space not found</h1>
        <p className="text-gray-400">{error}</p>
        <Link to="/login" className="mt-4 inline-block text-indigo-400 hover:text-indigo-300 text-sm">Go to VibeSpace →</Link>
      </div>
    </div>
  );

  const { profile, badges, publishedPages, stats } = data;

  return (
    <div className="min-h-screen bg-gray-950">
      {/* Header banner */}
      <div className="h-48" style={{ background: `linear-gradient(135deg, ${profile.colorPrimary}, ${profile.colorSecondary})` }} />

      <div className="max-w-3xl mx-auto px-4 -mt-16 pb-16">
        {/* Profile card */}
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="bg-gray-900 border border-gray-800 rounded-2xl p-8 mb-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <div className="w-16 h-16 rounded-2xl mb-4 flex items-center justify-center text-2xl font-bold text-white" style={{ background: profile.colorPrimary }}>
                {(profile.displayName ?? profile.spaceName)[0].toUpperCase()}
              </div>
              <h1 className="text-2xl font-bold text-white">{profile.spaceName}</h1>
              {profile.displayName && <p className="text-gray-300 mt-0.5">{profile.displayName}</p>}
              {profile.companyRole && <p className="text-sm font-medium mt-1" style={{ color: profile.colorAccent }}>{profile.companyRole}</p>}
              {profile.bio && <p className="text-gray-400 text-sm mt-3 leading-relaxed">{profile.bio}</p>}
            </div>
            <div className="text-right shrink-0">
              <code className="text-indigo-400 text-xs bg-indigo-950 px-2 py-1 rounded">@{profile.slug}</code>
            </div>
          </div>

          {/* Stats */}
          <div className="flex gap-6 mt-6 pt-6 border-t border-gray-800">
            <div className="text-center">
              <div className="text-xl font-bold text-white">{stats.fileCount}</div>
              <div className="text-xs text-gray-500">Files</div>
            </div>
            <div className="text-center">
              <div className="text-xl font-bold text-white">{stats.publishCount}</div>
              <div className="text-xs text-gray-500">Published</div>
            </div>
            <div className="text-center">
              <div className="text-xl font-bold text-white">{stats.folderCount}</div>
              <div className="text-xs text-gray-500">Folders</div>
            </div>
          </div>
        </motion.div>

        {/* Badges */}
        {badges.length > 0 && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }} className="bg-gray-900 border border-gray-800 rounded-2xl p-6 mb-6">
            <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wider mb-4">Badges</h2>
            <div className="flex flex-wrap gap-2">
              {badges.map(badge => (
                <span key={badge} className="inline-flex items-center gap-1.5 bg-gray-800 text-gray-300 text-xs px-3 py-1.5 rounded-full border border-gray-700">
                  <span>{BADGE_ICONS[badge] ?? '🏅'}</span> {badge}
                </span>
              ))}
            </div>
          </motion.div>
        )}

        {/* Published sites */}
        {publishedPages.length > 0 && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="bg-gray-900 border border-gray-800 rounded-2xl p-6">
            <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-wider mb-4">Published Sites</h2>
            <div className="space-y-3">
              {publishedPages.map(page => (
                <a
                  key={page.id}
                  href={page.path}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-3 p-4 rounded-xl bg-gray-800 hover:bg-gray-750 border border-gray-700 hover:border-gray-600 transition-colors group"
                >
                  <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ background: profile.colorPrimary + '33' }}>
                    {page.folder ? <Folder size={16} style={{ color: profile.colorPrimary }} /> : <Globe size={16} style={{ color: profile.colorPrimary }} />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-white text-sm font-medium truncate">{page.folder ?? 'Root'}</div>
                    <div className="text-gray-500 text-xs font-mono truncate">{page.path}</div>
                  </div>
                  <div className="flex gap-1.5 shrink-0">
                    {page.passwordProtected && <span title="Password protected"><Lock size={13} className="text-amber-400" /></span>}
                    {page.groupProtected && <span title="Group only"><Users size={13} className="text-blue-400" /></span>}
                    <span className="text-gray-500 group-hover:text-gray-300 transition-colors text-xs">→</span>
                  </div>
                </a>
              ))}
            </div>
          </motion.div>
        )}

        {publishedPages.length === 0 && (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }} className="bg-gray-900 border border-gray-800 rounded-2xl p-8 text-center">
            <Globe size={32} className="text-gray-600 mx-auto mb-3" />
            <p className="text-gray-400 text-sm">No published sites yet.</p>
          </motion.div>
        )}
      </div>
    </div>
  );
}
