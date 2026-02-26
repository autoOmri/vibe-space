import { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Globe, Users, Settings, Save, ChevronLeft, ChevronRight, X, ExternalLink } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import FileTree, { FileItem } from '../components/FileTree';
import EditorPanel from '../components/EditorPanel';
import PublishDialog from '../components/PublishDialog';
import GroupsModal from '../components/GroupsModal';
import SettingsPanel, { IDESettings } from '../components/SettingsPanel';
import UserMenu from '../components/UserMenu';

const SETTINGS_KEY = 'vibe_space_settings';

function loadSettings(): IDESettings {
  try {
    const s = localStorage.getItem(SETTINGS_KEY);
    if (s) return { theme: 'dark', fontSize: 14, autoSave: true, ...JSON.parse(s) };
  } catch {}
  return { theme: 'dark', fontSize: 14, autoSave: true };
}

export default function IDE() {
  const { authFetch, spaceProfile } = useAuth();
  const navigate = useNavigate();

  // Redirect to onboarding if no space profile
  useEffect(() => {
    if (spaceProfile === null) navigate('/onboarding');
  }, [spaceProfile, navigate]);

  const [files, setFiles] = useState<FileItem[]>([]);
  const [openTabs, setOpenTabs] = useState<string[]>([]);
  const [activeTabId, setActiveTabId] = useState<string | null>(null);
  const [fileContents, setFileContents] = useState<Record<string, string>>({});
  const [savedContents, setSavedContents] = useState<Record<string, string>>({});
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [showPublish, setShowPublish] = useState(false);
  const [showGroups, setShowGroups] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [settings, setSettings] = useState<IDESettings>(loadSettings);
  const [saving, setSaving] = useState(false);

  const autoSaveTimer = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  const loadFiles = useCallback(async () => {
    try {
      const res = await authFetch('/api/files');
      if (res.ok) {
        const data = await res.json();
        setFiles(data.files ?? []);
      }
    } catch {}
  }, [authFetch]);

  useEffect(() => { loadFiles(); }, [loadFiles]);

  const saveSettings = (s: IDESettings) => {
    setSettings(s);
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  };

  const activeFile = files.find(f => f.id === activeTabId) ?? null;
  const activeContent = activeTabId ? (fileContents[activeTabId] ?? '') : '';
  const isDirty = (id: string) => fileContents[id] !== savedContents[id];

  const openFile = (file: FileItem, content?: string) => {
    if (!openTabs.includes(file.id)) {
      setOpenTabs(prev => [...prev, file.id]);
    }
    setActiveTabId(file.id);
    if (content !== undefined) {
      setFileContents(prev => ({ ...prev, [file.id]: content }));
      setSavedContents(prev => ({ ...prev, [file.id]: content }));
    }
  };

  const closeTab = (e: React.MouseEvent, fileId: string) => {
    e.stopPropagation();
    const idx = openTabs.indexOf(fileId);
    const newTabs = openTabs.filter(id => id !== fileId);
    setOpenTabs(newTabs);
    if (activeTabId === fileId) {
      setActiveTabId(newTabs[Math.min(idx, newTabs.length - 1)] ?? null);
    }
    // Clean up timers
    if (autoSaveTimer.current[fileId]) {
      clearTimeout(autoSaveTimer.current[fileId]);
      delete autoSaveTimer.current[fileId];
    }
  };

  const saveFile = useCallback(async (fileId: string, content: string) => {
    setSaving(true);
    try {
      const res = await authFetch(`/api/files/${fileId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'text/plain' },
        body: content,
      });
      if (res.ok) {
        setSavedContents(prev => ({ ...prev, [fileId]: content }));
      } else {
        toast.error('Failed to save');
      }
    } catch {
      toast.error('Failed to save');
    }
    setSaving(false);
  }, [authFetch]);

  const handleContentChange = useCallback((content: string) => {
    if (!activeTabId) return;
    setFileContents(prev => ({ ...prev, [activeTabId]: content }));

    if (settings.autoSave) {
      if (autoSaveTimer.current[activeTabId]) clearTimeout(autoSaveTimer.current[activeTabId]);
      autoSaveTimer.current[activeTabId] = setTimeout(() => {
        saveFile(activeTabId, content);
      }, 1500);
    }
  }, [activeTabId, settings.autoSave, saveFile]);

  const handleManualSave = async () => {
    if (!activeTabId) return;
    if (autoSaveTimer.current[activeTabId]) {
      clearTimeout(autoSaveTimer.current[activeTabId]);
      delete autoSaveTimer.current[activeTabId];
    }
    await saveFile(activeTabId, fileContents[activeTabId] ?? '');
    toast.success('Saved!');
  };

  // Keyboard shortcut: Ctrl+S / Cmd+S
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 's') {
        e.preventDefault();
        handleManualSave();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [activeTabId, fileContents]);

  const currentFolder = activeFile?.folder ?? null;

  if (spaceProfile === null) return null;

  return (
    <div className="flex flex-col h-screen bg-gray-950 overflow-hidden">
      {/* Top bar */}
      <header className="flex items-center h-11 px-3 bg-gray-900 border-b border-gray-800 shrink-0 gap-2">
        <div className="flex items-center gap-2 mr-2">
          <div className="w-6 h-6 rounded bg-indigo-600 flex items-center justify-center text-white text-xs font-bold">V</div>
          <span className="text-sm font-semibold text-white hidden sm:block">VibeSpace</span>
        </div>

        {/* Tabs */}
        <div className="flex-1 flex items-center gap-1 overflow-x-auto scrollbar-none min-w-0">
          {openTabs.map(tabId => {
            const file = files.find(f => f.id === tabId);
            if (!file) return null;
            const dirty = isDirty(tabId);
            return (
              <button
                key={tabId}
                onClick={() => setActiveTabId(tabId)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium shrink-0 transition-colors group ${
                  activeTabId === tabId ? 'bg-gray-800 text-white' : 'text-gray-400 hover:text-gray-200 hover:bg-gray-800/50'
                }`}
              >
                {dirty && <span className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0" />}
                <span className="truncate max-w-[120px]">{file.fileName}</span>
                <span
                  onClick={e => closeTab(e, tabId)}
                  className="ml-0.5 opacity-0 group-hover:opacity-100 transition-opacity text-gray-500 hover:text-white"
                >
                  <X size={10} />
                </span>
              </button>
            );
          })}
        </div>

        {/* Right actions */}
        <div className="flex items-center gap-1.5 shrink-0">
          {activeTabId && !settings.autoSave && (
            <button onClick={handleManualSave} disabled={saving} title="Save (Ctrl+S)"
              className="flex items-center gap-1 px-2 py-1 text-xs text-gray-400 hover:text-white bg-gray-800 hover:bg-gray-700 rounded transition-colors"
            >
              <Save size={12} /> {saving ? 'Saving…' : 'Save'}
            </button>
          )}
          {saving && settings.autoSave && <span className="text-xs text-gray-500">Saving…</span>}
          <button onClick={() => setShowPublish(true)} title="Publish"
            className="flex items-center gap-1 px-2.5 py-1.5 text-xs bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg transition-colors font-medium"
          >
            <Globe size={12} /> Publish
          </button>
          <button onClick={() => setShowGroups(true)} title="Groups"
            className="p-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-gray-800 transition-colors"
          >
            <Users size={14} />
          </button>
          <button onClick={() => setShowSettings(true)} title="Settings"
            className="p-1.5 rounded-lg text-gray-400 hover:text-white hover:bg-gray-800 transition-colors"
          >
            <Settings size={14} />
          </button>
          <UserMenu />
        </div>
      </header>

      <div className="flex flex-1 min-h-0">
        {/* Sidebar */}
        <aside className={`${sidebarOpen ? 'w-56' : 'w-0'} transition-all duration-200 shrink-0 bg-gray-900 border-r border-gray-800 flex flex-col overflow-hidden`}>
          {sidebarOpen && (
            <>
              <div className="flex-1 overflow-hidden flex flex-col min-h-0">
                <FileTree
                  files={files}
                  activeFileId={activeTabId}
                  onOpenFile={openFile}
                  onFilesChange={loadFiles}
                />
              </div>
              {/* Space links */}
              <div className="border-t border-gray-800 p-2 space-y-0.5">
                {spaceProfile && (
                  <a
                    href={`/space/${spaceProfile.slug}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-gray-400 hover:text-white hover:bg-gray-800 transition-colors"
                  >
                    <ExternalLink size={12} /> My Space
                  </a>
                )}
              </div>
            </>
          )}
        </aside>

        {/* Sidebar toggle */}
        <button
          onClick={() => setSidebarOpen(o => !o)}
          className="w-3 bg-gray-900 hover:bg-gray-800 border-r border-gray-800 flex items-center justify-center text-gray-600 hover:text-gray-400 transition-colors shrink-0"
          title={sidebarOpen ? 'Collapse sidebar' : 'Expand sidebar'}
        >
          {sidebarOpen ? <ChevronLeft size={10} /> : <ChevronRight size={10} />}
        </button>

        {/* Editor */}
        <main className="flex-1 flex flex-col min-w-0">
          {activeFile ? (
            <EditorPanel
              file={activeFile}
              content={activeContent}
              isDirty={isDirty(activeTabId!)}
              onContentChange={handleContentChange}
              fontSize={settings.fontSize}
              theme={settings.theme}
            />
          ) : (
            <div className="flex-1 flex items-center justify-center text-center p-8">
              <div>
                <div className="text-4xl mb-4">✨</div>
                <h2 className="text-xl font-semibold text-white mb-2">Welcome to VibeSpace</h2>
                <p className="text-gray-400 text-sm mb-6 max-w-xs">
                  Create or open a file from the sidebar to start editing.
                </p>
                {spaceProfile && (
                  <p className="text-indigo-400 text-sm">
                    Your space: <a href={`/space/${spaceProfile.slug}`} target="_blank" rel="noopener noreferrer" className="underline hover:text-indigo-300">/space/{spaceProfile.slug}</a>
                  </p>
                )}
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Dialogs */}
      <PublishDialog open={showPublish} onClose={() => setShowPublish(false)} currentFolder={currentFolder} />
      <GroupsModal open={showGroups} onClose={() => setShowGroups(false)} />
      <SettingsPanel open={showSettings} onClose={() => setShowSettings(false)} settings={settings} onChange={saveSettings} />
    </div>
  );
}
