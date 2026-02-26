import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Globe, Lock, Users, Copy, Check, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../contexts/AuthContext';

interface Group {
  id: string;
  name: string;
}

interface Publish {
  publishId: string;
  userSlug: string;
  folder: string | null;
  path: string;
  passwordProtected: boolean;
  groupProtected: boolean;
  groupId: string | null;
  publishedAt: string;
}

interface Props {
  open: boolean;
  onClose: () => void;
  currentFolder: string | null;
}

export default function PublishDialog({ open, onClose, currentFolder }: Props) {
  const { authFetch, spaceProfile } = useAuth();
  const [publishes, setPublishes] = useState<Publish[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [folder, setFolder] = useState<string>('');
  const [usePassword, setUsePassword] = useState(false);
  const [password, setPassword] = useState('');
  const [selectedGroup, setSelectedGroup] = useState('');
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [loadingPublishes, setLoadingPublishes] = useState(false);

  useEffect(() => {
    if (!open) return;
    setFolder(currentFolder ?? '');
    loadPublishes();
    loadGroups();
  }, [open, currentFolder]);

  const loadPublishes = async () => {
    setLoadingPublishes(true);
    try {
      const res = await authFetch('/api/publish');
      if (res.ok) { const d = await res.json(); setPublishes(d.publishes ?? []); }
    } catch {}
    setLoadingPublishes(false);
  };

  const loadGroups = async () => {
    try {
      const [mine, joined] = await Promise.all([
        authFetch('/api/groups/mine').then(r => r.ok ? r.json() : null),
        authFetch('/api/groups/joined').then(r => r.ok ? r.json() : { groups: [] }),
      ]);
      const all: Group[] = [];
      if (mine?.group) all.push({ id: mine.group.id, name: mine.group.name });
      all.push(...(joined.groups ?? []).map((g: Group) => ({ id: g.id, name: g.name })));
      setGroups(all);
    } catch {}
  };

  const currentPublish = publishes.find(p => (p.folder ?? '') === folder);

  const handlePublish = async () => {
    setLoading(true);
    try {
      const body: Record<string, unknown> = { folder: folder || undefined };
      if (usePassword && password) body.password = password;
      if (selectedGroup) body.groupId = selectedGroup;

      const res = await authFetch('/api/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (res.ok) {
        await loadPublishes();
        toast.success('Published!');
        setPassword('');
        setUsePassword(false);
        setSelectedGroup('');
      } else {
        const d = await res.json();
        toast.error(d.error ?? 'Failed to publish');
      }
    } catch { toast.error('Failed to publish'); }
    setLoading(false);
  };

  const handleUnpublish = async (f: string | null) => {
    if (!confirm('Unpublish this site?')) return;
    try {
      const res = await authFetch('/api/publish', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ folder: f }),
      });
      if (res.ok) { await loadPublishes(); toast.success('Unpublished'); }
      else { const d = await res.json(); toast.error(d.error ?? 'Failed'); }
    } catch { toast.error('Failed to unpublish'); }
  };

  const copyUrl = (path: string) => {
    const url = `${window.location.origin}${path}`;
    navigator.clipboard.writeText(url).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  if (!spaceProfile) return null;

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
          <motion.div initial={{ opacity: 0, scale: 0.95, y: 10 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: 10 }}
            className="relative bg-gray-900 border border-gray-800 rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-800">
              <div className="flex items-center gap-2">
                <Globe size={16} className="text-indigo-400" />
                <h2 className="font-semibold text-white">Publish</h2>
              </div>
              <button onClick={onClose} className="text-gray-500 hover:text-white transition-colors"><X size={16} /></button>
            </div>

            <div className="p-6 space-y-5 max-h-[70vh] overflow-y-auto">
              {/* Folder selector */}
              <div>
                <label className="block text-xs font-medium text-gray-400 mb-1.5">Publish folder</label>
                <select value={folder} onChange={e => setFolder(e.target.value)}
                  className="w-full bg-gray-800 text-white rounded-lg px-3 py-2 border border-gray-700 focus:outline-none focus:border-indigo-500 text-sm"
                >
                  <option value="">Root (all root files)</option>
                  {Array.from(new Set(publishes.filter(p => p.folder).map(p => p.folder!))).map(f => (
                    <option key={f} value={f}>{f}/</option>
                  ))}
                </select>
                <p className="text-xs text-gray-600 mt-1.5">
                  URL: <span className="text-indigo-400 font-mono">{window.location.origin}/sites/{spaceProfile.slug}{folder ? `/${folder}` : ''}/</span>
                </p>
              </div>

              {/* Password */}
              <div className="space-y-2">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={usePassword} onChange={e => setUsePassword(e.target.checked)} className="rounded" />
                  <span className="flex items-center gap-1.5 text-sm text-gray-300"><Lock size={13} /> Password protection</span>
                </label>
                {usePassword && (
                  <input type="password" value={password} onChange={e => setPassword(e.target.value)}
                    className="w-full bg-gray-800 text-white rounded-lg px-3 py-2 border border-gray-700 focus:outline-none focus:border-indigo-500 text-sm"
                    placeholder="Enter password"
                  />
                )}
              </div>

              {/* Group restriction */}
              {groups.length > 0 && (
                <div className="space-y-2">
                  <label className="block text-xs font-medium text-gray-400">
                    <span className="flex items-center gap-1.5"><Users size={13} /> Group-only access</span>
                  </label>
                  <select value={selectedGroup} onChange={e => setSelectedGroup(e.target.value)}
                    className="w-full bg-gray-800 text-white rounded-lg px-3 py-2 border border-gray-700 focus:outline-none focus:border-indigo-500 text-sm"
                  >
                    <option value="">No group restriction</option>
                    {groups.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
                  </select>
                </div>
              )}

              <button onClick={handlePublish} disabled={loading}
                className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-medium rounded-lg py-2.5 text-sm transition-colors disabled:opacity-50"
              >
                {loading ? 'Publishing…' : currentPublish ? 'Update publish' : 'Publish'}
              </button>

              {/* Published sites list */}
              {publishes.length > 0 && (
                <div className="pt-4 border-t border-gray-800">
                  <h3 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3">Published sites</h3>
                  <div className="space-y-2">
                    {publishes.map(p => (
                      <div key={p.publishId} className="flex items-center gap-3 bg-gray-800 rounded-lg px-3 py-2.5">
                        <Globe size={13} className="text-green-400 shrink-0" />
                        <span className="text-xs text-gray-300 font-mono flex-1 truncate">{p.path}</span>
                        <div className="flex gap-1 shrink-0">
                          {p.passwordProtected && <Lock size={11} className="text-amber-400" />}
                          {p.groupProtected && <Users size={11} className="text-blue-400" />}
                          <button onClick={() => copyUrl(p.path)} className="text-gray-500 hover:text-white transition-colors p-0.5">
                            {copied ? <Check size={12} className="text-green-400" /> : <Copy size={12} />}
                          </button>
                          <button onClick={() => handleUnpublish(p.folder)} className="text-gray-500 hover:text-red-400 transition-colors p-0.5">
                            <Trash2 size={12} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
