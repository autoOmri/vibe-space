import { useState, useRef } from 'react';
import {
  FileText, FileCode, Globe, Palette, Folder, FolderOpen,
  Plus, Upload, ChevronRight, ChevronDown, Trash2, Pencil, MoveRight,
  Image, File
} from 'lucide-react';
import toast from 'react-hot-toast';
import { useAuth } from '../contexts/AuthContext';

export interface FileItem {
  id: string;
  fileName: string;
  folder: string | null;
  uploadedAt: string;
}

interface Props {
  files: FileItem[];
  activeFileId: string | null;
  onOpenFile: (file: FileItem, content?: string) => void;
  onFilesChange: () => void;
}

function fileIcon(name: string) {
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  const cls = 'w-3.5 h-3.5 shrink-0';
  if (['html', 'htm'].includes(ext)) return <Globe className={cls} style={{ color: '#f97316' }} />;
  if (['css', 'scss', 'sass'].includes(ext)) return <Palette className={cls} style={{ color: '#3b82f6' }} />;
  if (['js', 'mjs', 'cjs'].includes(ext)) return <FileCode className={cls} style={{ color: '#eab308' }} />;
  if (['ts', 'tsx'].includes(ext)) return <FileCode className={cls} style={{ color: '#60a5fa' }} />;
  if (['jsx'].includes(ext)) return <FileCode className={cls} style={{ color: '#34d399' }} />;
  if (['png', 'jpg', 'jpeg', 'gif', 'svg', 'webp', 'ico'].includes(ext)) return <Image className={cls} style={{ color: '#a78bfa' }} />;
  if (['md', 'mdx'].includes(ext)) return <FileText className={cls} style={{ color: '#94a3b8' }} />;
  if (['json'].includes(ext)) return <FileCode className={cls} style={{ color: '#fb923c' }} />;
  return <File className={cls} style={{ color: '#6b7280' }} />;
}

interface ContextMenu {
  x: number; y: number;
  file: FileItem;
}

export default function FileTree({ files, activeFileId, onOpenFile, onFilesChange }: Props) {
  const { authFetch } = useAuth();
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(new Set());
  const [contextMenu, setContextMenu] = useState<ContextMenu | null>(null);
  const [creating, setCreating] = useState<{ folder: string | null } | null>(null);
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newName, setNewName] = useState('');
  const [newFolderName, setNewFolderName] = useState('');
  const [renaming, setRenaming] = useState<{ file: FileItem; name: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const folders = Array.from(new Set(files.map(f => f.folder).filter(Boolean))) as string[];
  const rootFiles = files.filter(f => !f.folder);

  const toggleFolder = (name: string) => {
    setExpandedFolders(prev => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name); else next.add(name);
      return next;
    });
  };

  const handleContextMenu = (e: React.MouseEvent, file: FileItem) => {
    e.preventDefault();
    setContextMenu({ x: e.clientX, y: e.clientY, file });
  };

  const handleOpenFile = async (file: FileItem) => {
    setContextMenu(null);
    try {
      const res = await authFetch(`/api/files/content/${file.id}`);
      if (!res.ok) { onOpenFile(file, ''); return; }
      const text = await res.text();
      onOpenFile(file, text);
    } catch {
      onOpenFile(file, '');
    }
  };

  const handleCreate = async (isFolder: boolean) => {
    const name = isFolder ? newFolderName.trim() : newName.trim();
    if (!name) return;

    if (isFolder) {
      // Creating a folder just creates a placeholder file inside it
      try {
        const res = await authFetch('/api/files/create', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ fileName: 'index.html', folder: name }),
        });
        if (res.ok) {
          const data = await res.json();
          setExpandedFolders(prev => new Set([...prev, name]));
          onFilesChange();
          await handleOpenFile(data.file);
        } else {
          const d = await res.json();
          toast.error(d.error ?? 'Failed to create folder');
        }
      } catch { toast.error('Failed to create folder'); }
      setCreatingFolder(false);
      setNewFolderName('');
    } else {
      try {
        const res = await authFetch('/api/files/create', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ fileName: name, folder: creating?.folder ?? null }),
        });
        if (res.ok) {
          const data = await res.json();
          onFilesChange();
          await handleOpenFile(data.file);
        } else {
          const d = await res.json();
          toast.error(d.error ?? 'Failed to create file');
        }
      } catch { toast.error('Failed to create file'); }
      setCreating(null);
      setNewName('');
    }
  };

  const handleDelete = async (file: FileItem) => {
    setContextMenu(null);
    if (!confirm(`Delete "${file.fileName}"?`)) return;
    try {
      const res = await authFetch(`/api/files/${file.id}`, { method: 'DELETE' });
      if (res.ok) { onFilesChange(); toast.success('File deleted'); }
      else { const d = await res.json(); toast.error(d.error ?? 'Failed to delete'); }
    } catch { toast.error('Failed to delete'); }
  };

  const handleRename = async () => {
    if (!renaming || !renaming.name.trim()) return;
    try {
      const res = await authFetch(`/api/files/${renaming.file.id}/rename`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fileName: renaming.name.trim() }),
      });
      if (res.ok) { onFilesChange(); toast.success('Renamed'); }
      else { const d = await res.json(); toast.error(d.error ?? 'Failed to rename'); }
    } catch { toast.error('Failed to rename'); }
    setRenaming(null);
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const formData = new FormData();
    formData.append('file', file);
    try {
      const res = await authFetch('/api/files/upload', { method: 'POST', body: formData });
      if (res.ok) { onFilesChange(); toast.success(`Uploaded ${file.name}`); }
      else { const d = await res.json(); toast.error(d.error ?? 'Upload failed'); }
    } catch { toast.error('Upload failed'); }
    e.target.value = '';
  };

  const renderFile = (file: FileItem) => (
    <div
      key={file.id}
      onClick={() => handleOpenFile(file)}
      onContextMenu={e => handleContextMenu(e, file)}
      className={`flex items-center gap-1.5 px-3 py-1.5 rounded cursor-pointer text-sm group transition-colors ${
        activeFileId === file.id ? 'bg-indigo-600/20 text-indigo-200' : 'text-gray-300 hover:bg-gray-700/50 hover:text-white'
      }`}
    >
      {fileIcon(file.fileName)}
      {renaming?.file.id === file.id ? (
        <input
          autoFocus
          value={renaming.name}
          onChange={e => setRenaming({ ...renaming, name: e.target.value })}
          onBlur={handleRename}
          onKeyDown={e => { if (e.key === 'Enter') handleRename(); if (e.key === 'Escape') setRenaming(null); }}
          onClick={e => e.stopPropagation()}
          className="bg-gray-800 text-white text-xs px-1 py-0.5 rounded border border-indigo-500 outline-none flex-1 min-w-0"
        />
      ) : (
        <span className="truncate flex-1">{file.fileName}</span>
      )}
    </div>
  );

  return (
    <div className="flex flex-col h-full" onClick={() => setContextMenu(null)}>
      {/* Toolbar */}
      <div className="flex items-center gap-1 px-2 py-2 border-b border-gray-800">
        <span className="text-xs font-semibold text-gray-400 uppercase tracking-wider flex-1 px-1">Files</span>
        <button onClick={() => { setCreating({ folder: null }); setNewName(''); }} title="New file" className="p-1 rounded hover:bg-gray-700 text-gray-400 hover:text-white transition-colors">
          <Plus size={14} />
        </button>
        <button onClick={() => { setCreatingFolder(true); setNewFolderName(''); }} title="New folder" className="p-1 rounded hover:bg-gray-700 text-gray-400 hover:text-white transition-colors">
          <Folder size={14} />
        </button>
        <button onClick={() => fileInputRef.current?.click()} title="Upload file" className="p-1 rounded hover:bg-gray-700 text-gray-400 hover:text-white transition-colors">
          <Upload size={14} />
        </button>
        <input ref={fileInputRef} type="file" className="hidden" onChange={handleUpload} />
      </div>

      <div className="flex-1 overflow-y-auto py-1">
        {/* New folder input */}
        {creatingFolder && (
          <div className="flex items-center gap-1.5 px-3 py-1.5">
            <Folder size={14} className="text-yellow-400 shrink-0" />
            <input
              autoFocus value={newFolderName} onChange={e => setNewFolderName(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') handleCreate(true); if (e.key === 'Escape') setCreatingFolder(false); }}
              onBlur={() => { if (newFolderName) handleCreate(true); else setCreatingFolder(false); }}
              className="bg-gray-800 text-white text-xs px-1.5 py-0.5 rounded border border-indigo-500 outline-none flex-1"
              placeholder="folder-name"
            />
          </div>
        )}

        {/* Root new file input */}
        {creating?.folder === null && (
          <div className="flex items-center gap-1.5 px-3 py-1.5">
            <File size={14} className="text-gray-400 shrink-0" />
            <input
              autoFocus value={newName} onChange={e => setNewName(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') handleCreate(false); if (e.key === 'Escape') setCreating(null); }}
              onBlur={() => { if (newName) handleCreate(false); else setCreating(null); }}
              className="bg-gray-800 text-white text-xs px-1.5 py-0.5 rounded border border-indigo-500 outline-none flex-1"
              placeholder="filename.html"
            />
          </div>
        )}

        {/* Root files */}
        {rootFiles.map(renderFile)}

        {/* Folders */}
        {folders.map(folder => {
          const folderFiles = files.filter(f => f.folder === folder);
          const expanded = expandedFolders.has(folder);
          return (
            <div key={folder}>
              <div
                onClick={() => toggleFolder(folder)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded cursor-pointer text-sm text-gray-300 hover:bg-gray-700/50 hover:text-white transition-colors"
              >
                {expanded ? <ChevronDown size={12} className="shrink-0 text-gray-500" /> : <ChevronRight size={12} className="shrink-0 text-gray-500" />}
                {expanded ? <FolderOpen size={14} className="shrink-0 text-yellow-400" /> : <Folder size={14} className="shrink-0 text-yellow-400" />}
                <span className="truncate">{folder}</span>
              </div>
              {expanded && (
                <div className="ml-4 border-l border-gray-800 pl-2">
                  {/* New file in folder */}
                  {creating?.folder === folder && (
                    <div className="flex items-center gap-1.5 px-2 py-1">
                      <File size={12} className="text-gray-400 shrink-0" />
                      <input
                        autoFocus value={newName} onChange={e => setNewName(e.target.value)}
                        onKeyDown={e => { if (e.key === 'Enter') handleCreate(false); if (e.key === 'Escape') setCreating(null); }}
                        onBlur={() => { if (newName) handleCreate(false); else setCreating(null); }}
                        className="bg-gray-800 text-white text-xs px-1.5 py-0.5 rounded border border-indigo-500 outline-none flex-1"
                        placeholder="filename.html"
                      />
                    </div>
                  )}
                  {folderFiles.map(renderFile)}
                  <button
                    onClick={e => { e.stopPropagation(); setCreating({ folder }); setNewName(''); }}
                    className="flex items-center gap-1.5 px-2 py-1 text-xs text-gray-600 hover:text-gray-400 transition-colors w-full"
                  >
                    <Plus size={10} /> New file
                  </button>
                </div>
              )}
            </div>
          );
        })}

        {files.length === 0 && (
          <div className="px-4 py-8 text-center text-gray-600 text-xs">
            <FileText size={24} className="mx-auto mb-2 opacity-50" />
            No files yet.<br />Click + to create one.
          </div>
        )}
      </div>

      {/* Context menu */}
      {contextMenu && (
        <div
          className="fixed z-50 bg-gray-800 border border-gray-700 rounded-lg shadow-xl py-1 text-sm min-w-[160px]"
          style={{ top: contextMenu.y, left: contextMenu.x }}
          onClick={e => e.stopPropagation()}
        >
          <button
            onClick={() => { setRenaming({ file: contextMenu.file, name: contextMenu.file.fileName }); setContextMenu(null); }}
            className="flex items-center gap-2 w-full px-3 py-2 text-gray-300 hover:bg-gray-700 hover:text-white transition-colors"
          >
            <Pencil size={13} /> Rename
          </button>
          <button
            onClick={() => handleDelete(contextMenu.file)}
            className="flex items-center gap-2 w-full px-3 py-2 text-red-400 hover:bg-gray-700 hover:text-red-300 transition-colors"
          >
            <Trash2 size={13} /> Delete
          </button>
        </div>
      )}
    </div>
  );
}
