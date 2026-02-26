import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Users, Plus, Copy, Check, UserMinus, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../contexts/AuthContext';

interface Group {
  id: string;
  name: string;
  description: string | null;
  ownerId: string;
  inviteCode: string;
  createdAt: string;
}

interface Member { id: string; email: string; name: string | null; }

interface Props { open: boolean; onClose: () => void; }

export default function GroupsModal({ open, onClose }: Props) {
  const { authFetch, user } = useAuth();
  const [myGroup, setMyGroup] = useState<{ group: Group; members: Member[] } | null>(null);
  const [joinedGroups, setJoinedGroups] = useState<Group[]>([]);
  const [tab, setTab] = useState<'mine' | 'joined' | 'create' | 'join'>('mine');
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupDesc, setNewGroupDesc] = useState('');
  const [inviteInput, setInviteInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => { if (open) loadGroups(); }, [open]);

  const loadGroups = async () => {
    try {
      const [mine, joined] = await Promise.all([
        authFetch('/api/groups/mine').then(r => r.ok ? r.json() : null),
        authFetch('/api/groups/joined').then(r => r.ok ? r.json() : { groups: [] }),
      ]);
      setMyGroup(mine);
      setJoinedGroups(joined.groups ?? []);
    } catch {}
  };

  const handleCreate = async () => {
    if (!newGroupName.trim()) return;
    setLoading(true);
    try {
      const res = await authFetch('/api/groups', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: newGroupName.trim(), description: newGroupDesc.trim() || undefined }),
      });
      if (res.ok) {
        await loadGroups();
        setTab('mine');
        setNewGroupName('');
        setNewGroupDesc('');
        toast.success('Group created!');
      } else {
        const d = await res.json();
        toast.error(d.error ?? 'Failed to create group');
      }
    } catch { toast.error('Failed'); }
    setLoading(false);
  };

  const handleJoin = async () => {
    if (!inviteInput.trim()) return;
    setLoading(true);
    try {
      const res = await authFetch('/api/groups/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ inviteCode: inviteInput.trim() }),
      });
      if (res.ok) {
        await loadGroups();
        setTab('joined');
        setInviteInput('');
        toast.success('Joined group!');
      } else {
        const d = await res.json();
        toast.error(d.error ?? 'Failed to join');
      }
    } catch { toast.error('Failed'); }
    setLoading(false);
  };

  const handleRemoveMember = async (email: string) => {
    if (!myGroup) return;
    try {
      const res = await authFetch(`/api/groups/${myGroup.group.id}/members/${encodeURIComponent(email)}`, { method: 'DELETE' });
      if (res.ok) { await loadGroups(); toast.success('Member removed'); }
      else { const d = await res.json(); toast.error(d.error ?? 'Failed'); }
    } catch { toast.error('Failed'); }
  };

  const handleDeleteGroup = async () => {
    if (!myGroup || !confirm('Delete this group? This cannot be undone.')) return;
    try {
      const res = await authFetch(`/api/groups/${myGroup.group.id}`, { method: 'DELETE' });
      if (res.ok) { await loadGroups(); setTab('mine'); toast.success('Group deleted'); }
      else { const d = await res.json(); toast.error(d.error ?? 'Failed'); }
    } catch { toast.error('Failed'); }
  };

  const copyCode = (code: string) => {
    navigator.clipboard.writeText(code).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); });
  };

  const tabs = [
    { id: 'mine', label: 'My Group' },
    { id: 'joined', label: `Joined (${joinedGroups.length})` },
    { id: 'create', label: myGroup ? 'My Group' : '+ Create' },
    { id: 'join', label: '+ Join' },
  ].filter(t => !(t.id === 'create' && myGroup));

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
          <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
            className="relative bg-gray-900 border border-gray-800 rounded-2xl w-full max-w-md shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-800">
              <div className="flex items-center gap-2">
                <Users size={16} className="text-indigo-400" />
                <h2 className="font-semibold text-white">Groups</h2>
              </div>
              <button onClick={onClose} className="text-gray-500 hover:text-white transition-colors"><X size={16} /></button>
            </div>

            {/* Tabs */}
            <div className="flex border-b border-gray-800">
              {[{ id: 'mine', label: 'My Group' }, { id: 'joined', label: 'Joined' },
                ...(!myGroup ? [{ id: 'create', label: 'Create' }] : []),
                { id: 'join', label: 'Join' }
              ].map(t => (
                <button key={t.id} onClick={() => setTab(t.id as typeof tab)}
                  className={`px-4 py-3 text-sm font-medium transition-colors border-b-2 ${tab === t.id ? 'border-indigo-500 text-white' : 'border-transparent text-gray-500 hover:text-gray-300'}`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="p-6 max-h-[60vh] overflow-y-auto">
              {tab === 'mine' && (
                myGroup ? (
                  <div className="space-y-4">
                    <div>
                      <h3 className="font-semibold text-white">{myGroup.group.name}</h3>
                      {myGroup.group.description && <p className="text-gray-400 text-sm mt-1">{myGroup.group.description}</p>}
                    </div>
                    <div className="bg-gray-800 rounded-lg p-3 flex items-center gap-2">
                      <span className="text-xs text-gray-400 flex-1">
                        Invite code: <span className="font-mono text-indigo-400">{myGroup.group.inviteCode}</span>
                      </span>
                      <button onClick={() => copyCode(myGroup.group.inviteCode)} className="text-gray-500 hover:text-white transition-colors">
                        {copied ? <Check size={14} className="text-green-400" /> : <Copy size={14} />}
                      </button>
                    </div>
                    <div>
                      <h4 className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">Members ({myGroup.members.length})</h4>
                      <div className="space-y-2">
                        {myGroup.members.map(m => (
                          <div key={m.id} className="flex items-center gap-2 bg-gray-800 rounded-lg px-3 py-2">
                            <div className="w-7 h-7 rounded-full bg-indigo-600/30 flex items-center justify-center text-xs text-indigo-300 font-medium shrink-0">
                              {(m.name ?? m.email)[0].toUpperCase()}
                            </div>
                            <div className="flex-1 min-w-0">
                              {m.name && <div className="text-sm text-white truncate">{m.name}</div>}
                              <div className="text-xs text-gray-400 truncate">{m.email}</div>
                            </div>
                            {m.id !== user?.id && (
                              <button onClick={() => handleRemoveMember(m.email)} className="text-gray-600 hover:text-red-400 transition-colors shrink-0">
                                <UserMinus size={13} />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                    <button onClick={handleDeleteGroup} className="flex items-center gap-2 text-xs text-red-500 hover:text-red-400 transition-colors">
                      <Trash2 size={12} /> Delete group
                    </button>
                  </div>
                ) : (
                  <div className="text-center py-8 text-gray-500">
                    <Users size={32} className="mx-auto mb-2 opacity-50" />
                    <p className="text-sm">You don't own a group yet.</p>
                    <button onClick={() => setTab('create')} className="mt-3 text-indigo-400 hover:text-indigo-300 text-sm">Create one →</button>
                  </div>
                )
              )}

              {tab === 'joined' && (
                joinedGroups.length > 0 ? (
                  <div className="space-y-2">
                    {joinedGroups.map(g => (
                      <div key={g.id} className="bg-gray-800 rounded-lg p-4">
                        <div className="font-medium text-white text-sm">{g.name}</div>
                        {g.description && <div className="text-gray-400 text-xs mt-1">{g.description}</div>}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-8 text-gray-500">
                    <p className="text-sm">Not a member of any groups yet.</p>
                    <button onClick={() => setTab('join')} className="mt-3 text-indigo-400 hover:text-indigo-300 text-sm">Join one →</button>
                  </div>
                )
              )}

              {tab === 'create' && (
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-300 mb-1.5">Group name</label>
                    <input autoFocus type="text" value={newGroupName} onChange={e => setNewGroupName(e.target.value)}
                      className="w-full bg-gray-800 text-white rounded-lg px-3 py-2 border border-gray-700 focus:outline-none focus:border-indigo-500 text-sm"
                      placeholder="My Awesome Group"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-300 mb-1.5">Description <span className="text-gray-500">(optional)</span></label>
                    <textarea value={newGroupDesc} onChange={e => setNewGroupDesc(e.target.value)} rows={2}
                      className="w-full bg-gray-800 text-white rounded-lg px-3 py-2 border border-gray-700 focus:outline-none focus:border-indigo-500 text-sm resize-none"
                    />
                  </div>
                  <button onClick={handleCreate} disabled={loading || !newGroupName.trim()}
                    className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-medium rounded-lg py-2.5 text-sm transition-colors disabled:opacity-50"
                  >
                    {loading ? 'Creating…' : 'Create group'}
                  </button>
                </div>
              )}

              {tab === 'join' && (
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-300 mb-1.5">Invite code</label>
                    <input autoFocus type="text" value={inviteInput} onChange={e => setInviteInput(e.target.value)}
                      className="w-full bg-gray-800 text-white rounded-lg px-3 py-2 border border-gray-700 focus:outline-none focus:border-indigo-500 text-sm font-mono"
                      placeholder="Enter invite code"
                    />
                  </div>
                  <button onClick={handleJoin} disabled={loading || !inviteInput.trim()}
                    className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-medium rounded-lg py-2.5 text-sm transition-colors disabled:opacity-50"
                  >
                    {loading ? 'Joining…' : 'Join group'}
                  </button>
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
