import React, { useState } from 'react';
import { getSupabaseClient } from '../../lib/supabaseClient';
import { useRouter } from 'next/router';

const AdminLogin: React.FC = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    const supabase = getSupabaseClient();
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    setLoading(false);
    if (error) {
      setError('Identifiants invalides');
      return;
    }
    // Vérification du rôle admin
    const { user } = data;
    if (user && user.role === 'admin') {
      router.push('/admin');
    } else {
      setError('Accès refusé : rôle admin requis');
    }
  };

  return (
    <form onSubmit={handleSubmit} className="max-w-md mx-auto p-4 bg-slate-800 rounded-lg border border-slate-600 mt-12">
      <h3 className="text-lg font-semibold mb-4 text-slate-200">Connexion Admin</h3>
      <div className="mb-3">
        <label className="block text-sm text-slate-300 mb-1">Email</label>
        <input type="email" value={email} onChange={e => setEmail(e.target.value)} required className="w-full px-2 py-1 rounded bg-slate-700 text-slate-200 border border-slate-500" />
      </div>
      <div className="mb-3">
        <label className="block text-sm text-slate-300 mb-1">Mot de passe</label>
        <input type="password" value={password} onChange={e => setPassword(e.target.value)} required className="w-full px-2 py-1 rounded bg-slate-700 text-slate-200 border border-slate-500" />
      </div>
      <button type="submit" disabled={loading} className="w-full py-2 bg-blue-600 hover:bg-blue-500 text-white rounded font-medium mt-2">
        {loading ? 'Connexion...' : 'Se connecter'}
      </button>
      {error && <div className="mt-3 text-red-400">{error}</div>}
    </form>
  );
};

export default AdminLogin;
