import React, { useEffect, useState } from 'react';
import { getSupabaseClient } from '../lib/supabaseClient';
import AdminPromptForm from './AdminPromptForm';

const PromptSelector: React.FC = () => {
    const [showForm, setShowForm] = useState(false);
  const [prompts, setPrompts] = useState<any[]>([]);
  const [selectedPrompt, setSelectedPrompt] = useState<string>('');
  const [details, setDetails] = useState<any>(null);

  useEffect(() => {
    const fetchPrompts = async () => {
      const supabase = getSupabaseClient();
      const { data, error } = await supabase.from('promptid').select('*').order('titre');
      if (!error && Array.isArray(data)) {
        setPrompts(data);
        if (data.length > 0) {
          setSelectedPrompt(data[0].prompt_id);
          setDetails(data[0]);
        }
      }
    };
    fetchPrompts();
    // Rafraîchir la liste après création
    const handleRefresh = () => fetchPrompts();
    (window as any).refreshPrompts = handleRefresh;
  }, []);

  const handleSelect = (id: string) => {
    setSelectedPrompt(id);
    const found = prompts.find(p => p.prompt_id === id);
    setDetails(found || null);
  };

  return (
    <div className="mb-6 p-4 bg-slate-700 rounded-lg border border-slate-500 max-w-2xl mx-auto">
      <h3 className="text-lg font-semibold text-slate-200 mb-3">Choisir un simulateur (Prompt OpenAI)</h3>
      <div className="mb-3">
        <select
          value={selectedPrompt}
          onChange={e => handleSelect(e.target.value)}
          className="w-full px-2 py-1 rounded bg-slate-800 text-slate-200 border border-slate-500"
        >
          {prompts.map(p => (
            <option key={p.prompt_id} value={p.prompt_id}>
              {p.titre} ({p.categorie})
            </option>
          ))}
        </select>
      </div>
      <button
        className="mb-3 px-3 py-1 bg-blue-600 hover:bg-blue-500 text-white rounded font-medium"
        onClick={() => setShowForm(v => !v)}
      >
        {showForm ? 'Fermer le formulaire' : 'Créer un nouveau simulateur'}
      </button>
      {showForm && (
        <div className="mt-4 max-h-[500px] overflow-y-auto">
          <AdminPromptForm
            onSuccess={() => {
              setShowForm(false);
              (window as any).refreshPrompts();
            }}
            editPrompt={details && selectedPrompt ? details : null}
          />
        </div>
      )}
      {details && (
        <div className="mt-2 text-slate-300">
          <div className="mb-2">
            <span className="font-medium">Nom :</span> {details.titre}
          </div>
          <div className="mb-2">
            <span className="font-medium">Objectif :</span> {details.description}
          </div>
          <div className="mb-2">
            <span className="font-medium">Catégorie :</span> {details.categorie}
          </div>
          <div className="mb-2">
            <span className="font-medium">Version :</span> {details.version}
          </div>
          <div className="mb-2">
            <span className="font-medium">Statut :</span> {details.actif ? 'Actif' : 'Inactif'}
          </div>
        </div>
      )}
    </div>
  );
};

export default PromptSelector;
