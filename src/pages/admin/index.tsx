import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/router';

import AdminLayout from '../../components/AdminLayout';
import MentorConfig from '../../components/MentorConfig';
import PerformanceAnalytics from '../../components/PerformanceAnalytics';
import SessionLogs from '../../components/SessionLogs';
import { getSupabaseClient } from '../../lib/supabaseClient';

function getRole(user: { app_metadata?: Record<string, unknown>; user_metadata?: Record<string, unknown> } | null): string {
  if (!user) {
    return '';
  }

  const appRole = typeof user.app_metadata?.role === 'string' ? user.app_metadata.role : '';
  const userRole = typeof user.user_metadata?.role === 'string' ? user.user_metadata.role : '';
  return (appRole || userRole || '').toLowerCase();
}

export default function AdminHome() {
  const router = useRouter();
  const [authState, setAuthState] = useState<'checking' | 'allowed' | 'forbidden'>('checking');

  useEffect(() => {
    const supabase = getSupabaseClient();
    if (!supabase) {
      setAuthState('forbidden');
      return;
    }

    const check = async () => {
      const { data } = await supabase.auth.getSession();
      const user = data.session?.user ?? null;

      if (!user) {
        setAuthState('forbidden');
        return;
      }

      if (getRole(user) !== 'admin') {
        setAuthState('forbidden');
        return;
      }

      setAuthState('allowed');
    };

    void check();
  }, [router]);

  if (authState === 'checking') {
    return (
      <AdminLayout>
        <div className="h-full flex items-center justify-center text-slate-300">Verification des droits admin...</div>
      </AdminLayout>
    );
  }

  if (authState === 'forbidden') {
    return (
      <AdminLayout>
        <div className="h-full flex flex-col items-center justify-center gap-4 text-center">
          <p className="text-slate-100 font-medium">Acces refuse: espace admin separe, role admin requis.</p>
          <p className="text-slate-300 text-sm max-w-md">
            La page d authentification etudiante (`/auth`) ne sert pas d acces admin. Utilise l acces admin dedie configure pour ton projet.
          </p>
          <button
            onClick={() => router.push('/')}
            className="px-4 py-2 rounded-lg border border-slate-500 text-slate-200 hover:bg-slate-700"
          >
            Retour etudiant
          </button>
        </div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout>
      <div className="flex gap-6 h-[calc(100vh-120px)] overflow-hidden">
        {/* Left Column */}
        <div className="flex-1 flex flex-col gap-6 overflow-y-auto pr-1">
          <MentorConfig />
          <PerformanceAnalytics />
        </div>
        {/* Right Column */}
        <div className="flex-1 overflow-hidden">
          <SessionLogs />
        </div>
      </div>
    </AdminLayout>
  );
}
