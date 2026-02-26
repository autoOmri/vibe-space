import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useAuth } from '../contexts/AuthContext';

export default function VerifyAccess() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const { login, isAuthenticated, authFetch } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const redirectTo = searchParams.get('redirect') ?? '/';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      if (!isAuthenticated) {
        await login(email, password);
      }
      // Try group auth
      const res = await authFetch(`${redirectTo.replace(/\/$/, '')}/_group-auth`, { method: 'POST' });
      if (res.ok) {
        const data = await res.json();
        window.location.href = data.redirect ?? redirectTo;
      } else {
        const d = await res.json();
        toast.error(d.error ?? 'Access denied');
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to verify access');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gray-950 flex items-center justify-center p-4">
      <div className="w-full max-w-md">
        <div className="bg-gray-900 border border-gray-800 rounded-2xl p-8">
          <h2 className="text-lg font-semibold text-white mb-2">Group Access Required</h2>
          <p className="text-gray-400 text-sm mb-6">This site is only accessible to group members. Sign in to verify your membership.</p>

          <form onSubmit={handleSubmit} className="space-y-4">
            {!isAuthenticated && (
              <>
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1.5">Email</label>
                  <input type="email" value={email} onChange={e => setEmail(e.target.value)} required
                    className="w-full bg-gray-800 text-white rounded-lg px-4 py-2.5 border border-gray-700 focus:outline-none focus:border-indigo-500 text-sm"
                    placeholder="you@example.com"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1.5">Password</label>
                  <input type="password" value={password} onChange={e => setPassword(e.target.value)} required
                    className="w-full bg-gray-800 text-white rounded-lg px-4 py-2.5 border border-gray-700 focus:outline-none focus:border-indigo-500 text-sm"
                    placeholder="••••••••"
                  />
                </div>
              </>
            )}
            {isAuthenticated && (
              <p className="text-green-400 text-sm">You are signed in. Click below to verify your group membership.</p>
            )}
            <button type="submit" disabled={loading}
              className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-medium rounded-lg py-2.5 text-sm transition-colors disabled:opacity-50"
            >
              {loading ? 'Verifying…' : 'Verify Access'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
