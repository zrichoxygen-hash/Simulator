import React, { useState } from 'react';
import { getSupabaseClient } from '../lib/supabaseClient';

const AdminPromptForm: React.FC<{ onSuccess?: () => void; editPrompt?: any }> = ({ onSuccess, editPrompt }) => {
  const [form, setForm] = useState({
    prompt_id: '',
    titre: '',
    objectif: '',
    categorie: 'simulation',
    version: '',
    actif: true,
    stages: ['Introduction', 'Simulation', 'Conclusion'],
    criteria: [
      { nom: 'Clarté', coefficient: 1 },
      { nom: 'Pertinence', coefficient: 2 },
      { nom: 'Synthèse', coefficient: 1 }
    ]
  });
  // Safe JSON parse utility
  function safeParse(val: any, fallback: any) {
    if (!val || typeof val !== 'string') return fallback;
    try {
      const parsed = JSON.parse(val);
      if (Array.isArray(parsed)) return parsed;
      return fallback;
    } catch {
      return fallback;
    }
  }

  React.useEffect(() => {
    if (editPrompt) {
      setForm({
        prompt_id: editPrompt.prompt_id || '',
        titre: editPrompt.titre || '',
        objectif: editPrompt.description || '',
        categorie: editPrompt.categorie || 'simulation',
        version: editPrompt.version || '',
        actif: editPrompt.actif ?? true,
        stages: safeParse(editPrompt.stages, ['Introduction', 'Simulation', 'Conclusion']),
        criteria: safeParse(editPrompt.criteria, [
          { nom: 'Clarté', coefficient: 1 },
          { nom: 'Pertinence', coefficient: 2 },
          { nom: 'Synthèse', coefficient: 1 }
        ])
      });
    }
  }, [editPrompt]);
  // Stage management
  const [newStage, setNewStage] = useState('');
  const handleAddStage = () => {
    if (newStage.trim()) {
      setForm(prev => ({ ...prev, stages: [...prev.stages, newStage.trim()] }));
      setNewStage('');
    }
  };
  const handleRemoveStage = (idx: number) => {
    setForm(prev => ({ ...prev, stages: prev.stages.filter((_, i) => i !== idx) }));
  };
  const handleDragStage = (idx: number, dir: 'up' | 'down') => {
    const newStages = [...form.stages];
    if (dir === 'up' && idx > 0) {
      [newStages[idx - 1], newStages[idx]] = [newStages[idx], newStages[idx - 1]];
    }
    if (dir === 'down' && idx < newStages.length - 1) {
      [newStages[idx], newStages[idx + 1]] = [newStages[idx + 1], newStages[idx]];
    }
    setForm(prev => ({ ...prev, stages: newStages }));
  };
  // Criteria management
  const [newCritere, setNewCritere] = useState('');
  const [newCoef, setNewCoef] = useState(1);
  const handleAddCritere = () => {
    if (newCritere.trim()) {
      setForm(prev => ({ ...prev, criteria: [...prev.criteria, { nom: newCritere.trim(), coefficient: newCoef }] }));
      setNewCritere('');
      setNewCoef(1);
    }
  };
  const handleRemoveCritere = (idx: number) => {
    setForm(prev => ({ ...prev, criteria: prev.criteria.filter((_, i) => i !== idx) }));
  };
  const handleCoefChange = (idx: number, coef: number) => {
    setForm(prev => ({ ...prev, criteria: prev.criteria.map((c, i) => i === idx ? { ...c, coefficient: coef } : c) }));
  };
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState('');

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value, type } = e.target;
    let checked = false;
    if (type === 'checkbox') {
      checked = (e.target as HTMLInputElement).checked;
    }
    setForm(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setSuccess(false);
    const supabase = getSupabaseClient();
    let data, error;
    if (editPrompt && form.prompt_id === editPrompt.prompt_id) {
      ({ data, error } = await supabase.from('promptid').update({
        titre: form.titre,
        description: form.objectif,
        categorie: form.categorie,
        version: form.version,
        actif: form.actif,
        stages: JSON.stringify(form.stages),
        criteria: JSON.stringify(form.criteria)
      }).eq('prompt_id', form.prompt_id));
    } else {
      ({ data, error } = await supabase.from('promptid').insert([
        {
          prompt_id: form.prompt_id,
          titre: form.titre,
          description: form.objectif,
          categorie: form.categorie,
          version: form.version,
          actif: form.actif,
          stages: JSON.stringify(form.stages),
          criteria: JSON.stringify(form.criteria),
          created_at: new Date().toISOString()
        }
      ], { defaultToNull: true }));
    }
    setLoading(false);
    if (error) {
      setError(error.message);
    } else {
      setSuccess(true);
      setForm({ prompt_id: '', titre: '', objectif: '', categorie: 'simulation', version: '', actif: true, stages: [], criteria: [] });
      if (onSuccess) onSuccess();
    }
  };

  return (
    <form onSubmit={handleSubmit} className="max-w-md mx-auto p-4 bg-slate-800 rounded-lg border border-slate-600">
      <h3 className="text-lg font-semibold mb-4 text-slate-200">Ajouter un nouveau simulateur (Prompt ID)</h3>
      <div className="mb-3">
        <label className="block text-sm text-slate-300 mb-1">Prompt ID</label>
        <input name="prompt_id" value={form.prompt_id} onChange={handleChange} required className="w-full px-2 py-1 rounded bg-slate-700 text-slate-200 border border-slate-500" />
      </div>
      <div className="mb-3">
        <label className="block text-sm text-slate-300 mb-1">Nom du simulateur</label>
        <input name="titre" value={form.titre} onChange={handleChange} required className="w-full px-2 py-1 rounded bg-slate-700 text-slate-200 border border-slate-500" />
      </div>
      <div className="mb-3">
        <label className="block text-sm text-slate-300 mb-1">Objectif</label>
        <textarea name="objectif" value={form.objectif} onChange={handleChange} required className="w-full px-2 py-1 rounded bg-slate-700 text-slate-200 border border-slate-500" />
      </div>
      <div className="mb-3">
        <label className="block text-sm text-slate-300 mb-1">Catégorie</label>
        <select name="categorie" value={form.categorie} onChange={handleChange} className="w-full px-2 py-1 rounded bg-slate-700 text-slate-200 border border-slate-500">
          <option value="simulation">Simulation</option>
          <option value="evaluation">Évaluation</option>
          <option value="coaching">Coaching</option>
        </select>
      </div>
      <div className="mb-3">
        <label className="block text-sm text-slate-300 mb-1">Niveau de perfectionnement (version)</label>
        <input name="version" value={form.version} onChange={handleChange} placeholder="ex: v1, v2, beta, stable..." className="w-full px-2 py-1 rounded bg-slate-700 text-slate-200 border border-slate-500" />
      </div>
      <div className="mb-3 flex items-center">
        <input type="checkbox" name="actif" checked={form.actif} onChange={handleChange} className="mr-2" />
        <label className="text-sm text-slate-300">Actif</label>
      </div>
      <div className="mb-6">
        <h4 className="text-md font-semibold mb-2 text-cyan-300">Gestion des stades</h4>
        <ul className="mb-2">
          {form.stages.map((stage, idx) => (
            <li key={stage} className="flex items-center gap-2 mb-1 bg-slate-700 rounded px-2 py-1">
              <span className="flex-1 text-white">{stage}</span>
              <button type="button" className="text-cyan-400 hover:text-cyan-200" onClick={() => handleDragStage(idx, 'up')}>▲</button>
              <button type="button" className="text-cyan-400 hover:text-cyan-200" onClick={() => handleDragStage(idx, 'down')}>▼</button>
              <button type="button" className="text-pink-400 hover:text-pink-200" onClick={() => handleRemoveStage(idx)}>✕</button>
            </li>
          ))}
        </ul>
        <div className="flex gap-2 mb-2">
          <input value={newStage} onChange={e => setNewStage(e.target.value)} placeholder="Ajouter un stade..." className="flex-1 px-2 py-1 rounded bg-slate-800 text-slate-200 border border-slate-500" />
          <button type="button" className="px-3 py-1 bg-cyan-600 hover:bg-cyan-500 text-white rounded" onClick={handleAddStage}>Ajouter</button>
        </div>
      </div>
      <div className="mb-6">
        <h4 className="text-md font-semibold mb-2 text-violet-300">Critères d'évaluation</h4>
        <table className="w-full mb-2 text-white">
          <thead>
            <tr className="bg-slate-700">
              <th className="py-1 px-2 text-left">Nom</th>
              <th className="py-1 px-2 text-left">Coefficient</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {form.criteria.map((critere, idx) => (
              <tr key={critere.nom}>
                <td className="py-1 px-2">{critere.nom}</td>
                <td className="py-1 px-2">
                  <input type="number" min={1} value={critere.coefficient} onChange={e => handleCoefChange(idx, Number(e.target.value))} className="w-16 px-2 py-1 rounded bg-slate-800 text-slate-200 border border-slate-500" />
                </td>
                <td>
                  <button type="button" className="text-pink-400 hover:text-pink-200" onClick={() => handleRemoveCritere(idx)}>✕</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="flex gap-2 mb-2">
          <input value={newCritere} onChange={e => setNewCritere(e.target.value)} placeholder="Nom du critère..." className="flex-1 px-2 py-1 rounded bg-slate-800 text-slate-200 border border-slate-500" />
          <input type="number" min={1} value={newCoef} onChange={e => setNewCoef(Number(e.target.value))} className="w-16 px-2 py-1 rounded bg-slate-800 text-slate-200 border border-slate-500" />
          <button type="button" className="px-3 py-1 bg-violet-600 hover:bg-violet-500 text-white rounded" onClick={handleAddCritere}>Ajouter</button>
        </div>
      </div>
      <button type="submit" disabled={loading} className="w-full py-2 bg-blue-600 hover:bg-blue-500 text-white rounded font-medium mt-2">
        {loading ? (editPrompt ? 'Modification en cours...' : 'Ajout en cours...') : (editPrompt && form.prompt_id === editPrompt.prompt_id ? 'Modifier' : 'Ajouter')}
      </button>
      {success && <div className="mt-3 text-green-400">Simulateur ajouté avec succès !</div>}
      {error && <div className="mt-3 text-red-400">Erreur : {error}</div>}
    </form>
  );
};

export default AdminPromptForm;
