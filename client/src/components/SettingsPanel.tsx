import { motion, AnimatePresence } from 'framer-motion';
import { X, Settings } from 'lucide-react';

export interface IDESettings {
  theme: 'dark' | 'light';
  fontSize: number;
  autoSave: boolean;
}

interface Props {
  open: boolean;
  onClose: () => void;
  settings: IDESettings;
  onChange: (s: IDESettings) => void;
}

export default function SettingsPanel({ open, onClose, settings, onChange }: Props) {
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
          <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}
            className="relative bg-gray-900 border border-gray-800 rounded-2xl w-full max-w-sm shadow-2xl"
          >
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-800">
              <div className="flex items-center gap-2">
                <Settings size={16} className="text-indigo-400" />
                <h2 className="font-semibold text-white">Settings</h2>
              </div>
              <button onClick={onClose} className="text-gray-500 hover:text-white transition-colors"><X size={16} /></button>
            </div>
            <div className="p-6 space-y-6">
              {/* Theme */}
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-3">Editor theme</label>
                <div className="flex gap-2">
                  {(['dark', 'light'] as const).map(t => (
                    <button key={t} onClick={() => onChange({ ...settings, theme: t })}
                      className={`flex-1 py-2 px-3 rounded-lg text-sm font-medium border transition-colors ${settings.theme === t ? 'bg-indigo-600 border-indigo-500 text-white' : 'bg-gray-800 border-gray-700 text-gray-400 hover:text-white'}`}
                    >
                      {t.charAt(0).toUpperCase() + t.slice(1)}
                    </button>
                  ))}
                </div>
              </div>

              {/* Font size */}
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-3">Font size: <span className="text-indigo-400">{settings.fontSize}px</span></label>
                <input type="range" min={10} max={24} step={1} value={settings.fontSize}
                  onChange={e => onChange({ ...settings, fontSize: Number(e.target.value) })}
                  className="w-full accent-indigo-600"
                />
                <div className="flex justify-between text-xs text-gray-600 mt-1">
                  <span>10px</span><span>24px</span>
                </div>
              </div>

              {/* Auto-save */}
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm font-medium text-gray-300">Auto-save</div>
                  <div className="text-xs text-gray-500 mt-0.5">Save automatically after typing</div>
                </div>
                <button onClick={() => onChange({ ...settings, autoSave: !settings.autoSave })}
                  className={`relative w-10 h-5 rounded-full transition-colors ${settings.autoSave ? 'bg-indigo-600' : 'bg-gray-700'}`}
                >
                  <div className={`absolute top-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform ${settings.autoSave ? 'left-5' : 'left-0.5'}`} />
                </button>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
