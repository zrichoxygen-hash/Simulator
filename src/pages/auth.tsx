import { FormEvent, useState } from 'react';
import { useRouter } from 'next/router';
import { getSupabaseClient, getSupabaseClientConfigIssue } from '../lib/supabaseClient';

type Mode = 'login' | 'signup';

type SignupFields = {
  firstName: string;
  lastName: string;
  schoolName: string;
  className: string;
  phoneCountryCode: string;
  phoneNumber: string;
  track: string;
  level: string;
  preferredLanguage: string;
};

const EMPTY_SIGNUP: SignupFields = {
  firstName: '',
  lastName: '',
  schoolName: '',
  className: '',
  phoneCountryCode: '+212',
  phoneNumber: '',
  track: '',
  level: '',
  preferredLanguage: 'fr'
};

export default function AuthPage() {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [signup, setSignup] = useState<SignupFields>(EMPTY_SIGNUP);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const supabase = getSupabaseClient();
  const supabaseConfigIssue = getSupabaseClientConfigIssue();

  const envMissing = !supabase;

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (loading) {
      return;
    }

    setError(null);
    setNotice(null);

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      setError('Email et mot de passe sont obligatoires.');
      return;
    }

    if (!supabase) {
      setError('Configuration Supabase manquante.');
      return;
    }

    if (mode === 'signup') {
      if (!signup.firstName.trim() || !signup.lastName.trim() || !signup.schoolName.trim() || !signup.className.trim()) {
        setError('Nom, prenom, ecole et classe sont obligatoires.');
        return;
      }
    }

    setLoading(true);

    try {
      if (mode === 'signup') {
        const signUpResponse = await fetch('/api/auth/student-signup', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            email: cleanEmail,
            password,
            metadata: {
              role: 'student',
              first_name: signup.firstName.trim(),
              last_name: signup.lastName.trim(),
              school_name: signup.schoolName.trim(),
              class_name: signup.className.trim(),
              phone_country_code: signup.phoneCountryCode.trim(),
              phone_number: signup.phoneNumber.trim(),
              phone_e164: `${signup.phoneCountryCode.trim()}${signup.phoneNumber.replace(/[^0-9]/g, '')}`,
              track: signup.track.trim(),
              level: signup.level.trim(),
              preferred_language: signup.preferredLanguage
            }
          })
        });

        if (!signUpResponse.ok) {
          const signUpData = (await signUpResponse.json().catch(() => ({}))) as { error?: string };
          setError(signUpData.error || 'Creation du compte impossible pour le moment.');
          setLoading(false);
          return;
        }

        const { error: autoSignInError } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password
        });

        if (autoSignInError) {
          setNotice('Compte cree avec succes. Connecte-toi maintenant.');
          setMode('login');
          setPassword('');
          setLoading(false);
          return;
        }

        router.push('/');
        return;
      }

      const { data, error: signInError } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password
      });

      if (signInError) {
        setError(signInError.message);
        setLoading(false);
        return;
      }

      router.push('/');
    } catch {
      setError('Erreur inattendue lors de l authentification.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0B1220] text-slate-100 flex items-center justify-center p-6">
      <div className="w-full max-w-2xl border border-slate-700 bg-[#111827] rounded-2xl shadow-2xl p-6">
        <h1 className="text-2xl font-semibold mb-1">Authentification</h1>
        <p className="text-sm text-slate-300 mb-6">Creer un compte etudiant ou se connecter.</p>

        <div className="flex gap-2 mb-6">
          <button
            type="button"
            onClick={() => setMode('login')}
            className={`px-4 py-2 rounded-lg border text-sm ${mode === 'login' ? 'bg-cyan-700/30 border-cyan-500' : 'border-slate-600 hover:bg-slate-700/50'}`}
          >
            Connexion
          </button>
          <button
            type="button"
            onClick={() => setMode('signup')}
            className={`px-4 py-2 rounded-lg border text-sm ${mode === 'signup' ? 'bg-cyan-700/30 border-cyan-500' : 'border-slate-600 hover:bg-slate-700/50'}`}
          >
            Inscription etudiant
          </button>
        </div>

        {supabaseConfigIssue === 'missing_env' && (
          <p className="text-xs text-amber-300 mb-4">Env manquants: NEXT_PUBLIC_SUPABASE_URL et/ou NEXT_PUBLIC_SUPABASE_ANON_KEY.</p>
        )}
        {supabaseConfigIssue === 'secret_key_in_browser' && (
          <p className="text-xs text-red-300 mb-4">
            Cle invalide dans NEXT_PUBLIC_SUPABASE_ANON_KEY: une cle secrete (`sb_secret_*`) ne peut pas etre utilisee dans le navigateur. Utilise la cle Publishable/Anon de Supabase.
          </p>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <input
              value={email}
              onChange={e => setEmail(e.target.value)}
              type="email"
              placeholder="Email"
              className="w-full bg-[#0F172A] border border-slate-600 rounded-lg px-3 py-2 text-sm"
              autoComplete="email"
            />
            <input
              value={password}
              onChange={e => setPassword(e.target.value)}
              type="password"
              placeholder="Mot de passe"
              className="w-full bg-[#0F172A] border border-slate-600 rounded-lg px-3 py-2 text-sm"
              autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
            />
          </div>

          {mode === 'signup' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <input value={signup.firstName} onChange={e => setSignup(prev => ({ ...prev, firstName: e.target.value }))} placeholder="Prenom *" className="bg-[#0F172A] border border-slate-600 rounded-lg px-3 py-2 text-sm" />
              <input value={signup.lastName} onChange={e => setSignup(prev => ({ ...prev, lastName: e.target.value }))} placeholder="Nom *" className="bg-[#0F172A] border border-slate-600 rounded-lg px-3 py-2 text-sm" />
              <input value={signup.schoolName} onChange={e => setSignup(prev => ({ ...prev, schoolName: e.target.value }))} placeholder="Ecole *" className="bg-[#0F172A] border border-slate-600 rounded-lg px-3 py-2 text-sm" />
              <input value={signup.className} onChange={e => setSignup(prev => ({ ...prev, className: e.target.value }))} placeholder="Classe *" className="bg-[#0F172A] border border-slate-600 rounded-lg px-3 py-2 text-sm" />
              <input value={signup.phoneCountryCode} onChange={e => setSignup(prev => ({ ...prev, phoneCountryCode: e.target.value }))} placeholder="Indicatif (ex: +212)" className="bg-[#0F172A] border border-slate-600 rounded-lg px-3 py-2 text-sm" />
              <input value={signup.phoneNumber} onChange={e => setSignup(prev => ({ ...prev, phoneNumber: e.target.value }))} placeholder="Numero de telephone" className="bg-[#0F172A] border border-slate-600 rounded-lg px-3 py-2 text-sm" />
              <input value={signup.track} onChange={e => setSignup(prev => ({ ...prev, track: e.target.value }))} placeholder="Filiere / Specialite" className="bg-[#0F172A] border border-slate-600 rounded-lg px-3 py-2 text-sm" />
              <input value={signup.level} onChange={e => setSignup(prev => ({ ...prev, level: e.target.value }))} placeholder="Niveau (ex: Bac+2, M1...)" className="bg-[#0F172A] border border-slate-600 rounded-lg px-3 py-2 text-sm" />
              <select value={signup.preferredLanguage} onChange={e => setSignup(prev => ({ ...prev, preferredLanguage: e.target.value }))} className="bg-[#0F172A] border border-slate-600 rounded-lg px-3 py-2 text-sm md:col-span-2">
                <option value="fr">Langue preferee: Francais</option>
                <option value="en">Langue preferee: English</option>
              </select>
            </div>
          )}

          {error && <p className="text-sm text-red-300">{error}</p>}
          {notice && <p className="text-sm text-emerald-300">{notice}</p>}

          <button
            type="submit"
            disabled={loading || envMissing}
            className="px-4 py-2 rounded-lg border border-cyan-500 bg-cyan-700/30 hover:bg-cyan-700/50 disabled:opacity-50 text-sm"
          >
            {loading ? 'Traitement...' : mode === 'signup' ? 'Creer mon compte etudiant' : 'Se connecter'}
          </button>
        </form>
      </div>
    </div>
  );
}
