import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { motion, AnimatePresence } from 'framer-motion';
import { useAuth } from '../contexts/AuthContext';

const COLOR_PRESETS = [
  { name: 'Indigo', primary: '#6366f1', secondary: '#8b5cf6', accent: '#ec4899' },
  { name: 'Emerald', primary: '#10b981', secondary: '#06b6d4', accent: '#f59e0b' },
  { name: 'Rose', primary: '#f43f5e', secondary: '#e879f9', accent: '#fb923c' },
  { name: 'Sky', primary: '#0ea5e9', secondary: '#6366f1', accent: '#10b981' },
  { name: 'Amber', primary: '#f59e0b', secondary: '#ef4444', accent: '#8b5cf6' },
];

function slugify(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 50);
}

export default function Onboarding() {
  const { spaceProfile, authFetch, setSpaceProfile } = useAuth();
  const navigate = useNavigate();

  const [step, setStep] = useState(0);
  const [spaceName, setSpaceName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugAvailable, setSlugAvailable] = useState<boolean | null>(null);
  const [checkingSlug, setCheckingSlug] = useState(false);
  const [selectedPreset, setSelectedPreset] = useState(0);
  const [companyRole, setCompanyRole] = useState('');
  const [bio, setBio] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => { if (spaceProfile) navigate('/'); }, [spaceProfile, navigate]);

  useEffect(() => {
    if (!slug || slug.length < 3) { setSlugAvailable(null); return; }
    setCheckingSlug(true);
    const t = setTimeout(async () => {
      try {
        const res = await authFetch(`/api/space/check-slug/${slug}`);
        const data = await res.json();
        setSlugAvailable(data.available);
      } catch { setSlugAvailable(null); }
      setCheckingSlug(false);
    }, 400);
    return () => clearTimeout(t);
  }, [slug, authFetch]);

  const handleSpaceNameChange = (val: string) => {
    setSpaceName(val);
    setSlug(slugify(val));
  };

  const steps = ['Your Space', 'Pick a Slug', 'Color Theme', 'About You', 'Preview'];

  const canNext = () => {
    if (step === 0) return spaceName.trim().length >= 2;
    if (step === 1) return slugAvailable === true;
    if (step === 2) return true;
    if (step === 3) return true;
    return true;
  };

  const handleSubmit = async () => {
    setSubmitting(true);
    try {
      const colors = COLOR_PRESETS[selectedPreset];
      const res = await authFetch('/api/space', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          spaceName, slug, displayName: displayName || null, companyRole: companyRole || null,
          bio: bio || null,
          colors: { primary: colors.primary, secondary: colors.secondary, accent: colors.accent },
        }),
      });
      if (!res.ok) {
        const d = await res.json();
        toast.error(d.error ?? 'Failed to create space');
        return;
      }
      const data = await res.json();
      setSpaceProfile(data);
      toast.success('Your space is ready!');
      navigate('/');
    } catch {
      toast.error('Failed to create space');
    } finally {
      setSubmitting(false);
    }
  };

  const preset = COLOR_PRESETS[selectedPreset];

  return (
    <div className="min-h-screen bg-gray-950 flex items-center justify-center p-4">
      <div className="w-full max-w-lg">
        {/* Progress */}
        <div className="flex items-center gap-2 mb-8 justify-center">
          {steps.map((s, i) => (
            <div key={s} className="flex items-center gap-2">
              <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-semibold transition-colors ${i <= step ? 'bg-indigo-600 text-white' : 'bg-gray-800 text-gray-500'}`}>
                {i < step ? '✓' : i + 1}
              </div>
              {i < steps.length - 1 && <div className={`w-6 h-px ${i < step ? 'bg-indigo-600' : 'bg-gray-700'}`} />}
            </div>
          ))}
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={step}
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            transition={{ duration: 0.2 }}
            className="bg-gray-900 border border-gray-800 rounded-2xl p-8"
          >
            {step === 0 && (
              <>
                <h2 className="text-xl font-bold text-white mb-1">Name your space</h2>
                <p className="text-gray-400 text-sm mb-6">This is the title of your personal space page.</p>
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-300 mb-1.5">Space name</label>
                    <input
                      autoFocus type="text" value={spaceName} onChange={e => handleSpaceNameChange(e.target.value)}
                      className="w-full bg-gray-800 text-white rounded-lg px-4 py-2.5 border border-gray-700 focus:outline-none focus:border-indigo-500 text-sm"
                      placeholder="e.g. Alice's Lab, Dev Corner"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-300 mb-1.5">Display name <span className="text-gray-500">(optional)</span></label>
                    <input
                      type="text" value={displayName} onChange={e => setDisplayName(e.target.value)}
                      className="w-full bg-gray-800 text-white rounded-lg px-4 py-2.5 border border-gray-700 focus:outline-none focus:border-indigo-500 text-sm"
                      placeholder="Your public display name"
                    />
                  </div>
                </div>
              </>
            )}

            {step === 1 && (
              <>
                <h2 className="text-xl font-bold text-white mb-1">Choose your slug</h2>
                <p className="text-gray-400 text-sm mb-6">This will be your unique URL: <span className="text-indigo-400 font-mono">/space/{slug || 'your-slug'}</span></p>
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1.5">Slug</label>
                  <div className="relative">
                    <input
                      autoFocus type="text" value={slug}
                      onChange={e => setSlug(slugify(e.target.value))}
                      className={`w-full bg-gray-800 text-white rounded-lg px-4 py-2.5 border text-sm focus:outline-none pr-10 ${
                        slugAvailable === true ? 'border-green-500' : slugAvailable === false ? 'border-red-500' : 'border-gray-700 focus:border-indigo-500'
                      }`}
                      placeholder="your-slug"
                    />
                    <div className="absolute right-3 top-1/2 -translate-y-1/2 text-sm">
                      {checkingSlug ? <span className="text-gray-400">…</span>
                        : slugAvailable === true ? <span className="text-green-400">✓</span>
                        : slugAvailable === false ? <span className="text-red-400">✗</span>
                        : null}
                    </div>
                  </div>
                  {slugAvailable === false && <p className="text-red-400 text-xs mt-1">This slug is already taken</p>}
                  {slugAvailable === true && <p className="text-green-400 text-xs mt-1">Looks good!</p>}
                  <p className="text-gray-500 text-xs mt-2">3–50 characters, lowercase letters, numbers and hyphens only.</p>
                </div>
              </>
            )}

            {step === 2 && (
              <>
                <h2 className="text-xl font-bold text-white mb-1">Choose your colors</h2>
                <p className="text-gray-400 text-sm mb-6">These colors will define your space's personality.</p>
                <div className="grid grid-cols-1 gap-3">
                  {COLOR_PRESETS.map((p, i) => (
                    <button
                      key={p.name}
                      onClick={() => setSelectedPreset(i)}
                      className={`flex items-center gap-4 p-4 rounded-xl border transition-colors text-left ${selectedPreset === i ? 'border-indigo-500 bg-indigo-950' : 'border-gray-700 bg-gray-800 hover:border-gray-600'}`}
                    >
                      <div className="flex gap-2">
                        <div className="w-5 h-5 rounded-full" style={{ background: p.primary }} />
                        <div className="w-5 h-5 rounded-full" style={{ background: p.secondary }} />
                        <div className="w-5 h-5 rounded-full" style={{ background: p.accent }} />
                      </div>
                      <span className="text-white font-medium text-sm">{p.name}</span>
                      {selectedPreset === i && <span className="ml-auto text-indigo-400 text-sm">✓</span>}
                    </button>
                  ))}
                </div>
              </>
            )}

            {step === 3 && (
              <>
                <h2 className="text-xl font-bold text-white mb-1">Tell us about you</h2>
                <p className="text-gray-400 text-sm mb-6">This shows on your public space page.</p>
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-300 mb-1.5">Role <span className="text-gray-500">(optional)</span></label>
                    <input
                      autoFocus type="text" value={companyRole} onChange={e => setCompanyRole(e.target.value)}
                      className="w-full bg-gray-800 text-white rounded-lg px-4 py-2.5 border border-gray-700 focus:outline-none focus:border-indigo-500 text-sm"
                      placeholder="e.g. Frontend Developer, Designer"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-300 mb-1.5">Bio <span className="text-gray-500">(optional)</span></label>
                    <textarea
                      value={bio} onChange={e => setBio(e.target.value)} rows={3}
                      className="w-full bg-gray-800 text-white rounded-lg px-4 py-2.5 border border-gray-700 focus:outline-none focus:border-indigo-500 text-sm resize-none"
                      placeholder="A short bio about yourself…"
                    />
                  </div>
                </div>
              </>
            )}

            {step === 4 && (
              <>
                <h2 className="text-xl font-bold text-white mb-1">Your space preview</h2>
                <p className="text-gray-400 text-sm mb-6">Here's how your space will look.</p>
                <div className="rounded-xl overflow-hidden border border-gray-700">
                  <div className="h-16 flex items-center px-6" style={{ background: `linear-gradient(135deg, ${preset.primary}, ${preset.secondary})` }}>
                    <span className="text-white font-bold text-lg">{spaceName || 'My Space'}</span>
                  </div>
                  <div className="bg-gray-800 p-5 space-y-2">
                    {displayName && <p className="text-white font-medium">{displayName}</p>}
                    {companyRole && <p className="text-sm" style={{ color: preset.accent }}>{companyRole}</p>}
                    {bio && <p className="text-gray-300 text-sm">{bio}</p>}
                    <p className="text-indigo-400 text-xs font-mono">/space/{slug}</p>
                  </div>
                </div>
              </>
            )}

            <div className="flex gap-3 mt-8">
              {step > 0 && (
                <button onClick={() => setStep(s => s - 1)} className="flex-1 bg-gray-800 hover:bg-gray-700 text-white rounded-lg py-2.5 text-sm font-medium transition-colors">
                  Back
                </button>
              )}
              {step < steps.length - 1 ? (
                <button
                  onClick={() => setStep(s => s + 1)} disabled={!canNext()}
                  className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg py-2.5 text-sm font-medium transition-colors disabled:opacity-50"
                >
                  Next
                </button>
              ) : (
                <button
                  onClick={handleSubmit} disabled={submitting}
                  className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg py-2.5 text-sm font-medium transition-colors disabled:opacity-50"
                >
                  {submitting ? 'Creating space…' : 'Launch my space!'}
                </button>
              )}
            </div>
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
