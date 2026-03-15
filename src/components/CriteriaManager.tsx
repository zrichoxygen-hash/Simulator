import React, { useState } from 'react';

interface Critere {
  nom: string;
  coefficient: number;
}

const CriteriaManager: React.FC = () => {
  const [criteres, setCriteres] = useState<Critere[]>([
    { nom: 'Clarté', coefficient: 1 },
    { nom: 'Pertinence', coefficient: 2 },
    { nom: 'Synthèse', coefficient: 1 }
  ]);
  const [newNom, setNewNom] = useState('');
  const [newCoef, setNewCoef] = useState(1);

  const handleAdd = () => {
    if (newNom.trim()) {
      setCriteres([...criteres, { nom: newNom.trim(), coefficient: newCoef }]);
      setNewNom('');
      setNewCoef(1);
    }
  };

  const handleRemove = (idx: number) => {
    setCriteres(criteres.filter((_, i) => i !== idx));
  };

  const handleCoefChange = (idx: number, coef: number) => {
    setCriteres(criteres.map((c, i) => i === idx ? { ...c, coefficient: coef } : c));
  };

  return (
    <div className="glass-card shadow-glow p-6">
      <h3 className="text-xl font-semibold mb-4 text-violet-300">Critères d'évaluation</h3>
      <table className="w-full mb-4 text-white">
        <thead>
          <tr className="bg-slate-800">
            <th className="py-2 px-3 text-left">Nom</th>
            <th className="py-2 px-3 text-left">Coefficient</th>
            <th className="py-2 px-3"></th>
          </tr>
        </thead>
        <tbody>
          {criteres.map((critere, idx) => (
            <tr key={critere.nom} className="bg-slate-700 border-b border-slate-600">
              <td className="py-2 px-3 font-medium">{critere.nom}</td>
              <td className="py-2 px-3">
                <input
                  type="number"
                  min={1}
                  value={critere.coefficient}
                  onChange={e => handleCoefChange(idx, Number(e.target.value))}
                  className="w-16 px-2 py-1 rounded bg-slate-800 text-violet-300 border border-violet-500 focus:border-pink-400 focus:ring-2 focus:ring-pink-400"
                />
              </td>
              <td className="py-2 px-3">
                <button className="text-pink-400 hover:text-pink-200" onClick={() => handleRemove(idx)}>✕</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="flex gap-2">
        <input
          value={newNom}
          onChange={e => setNewNom(e.target.value)}
          placeholder="Nom du critère..."
          className="px-2 py-1 rounded bg-slate-700 text-white border border-violet-500 focus:border-pink-400 focus:ring-2 focus:ring-pink-400"
        />
        <input
          type="number"
          min={1}
          value={newCoef}
          onChange={e => setNewCoef(Number(e.target.value))}
          className="w-16 px-2 py-1 rounded bg-slate-700 text-violet-300 border border-violet-500 focus:border-pink-400 focus:ring-2 focus:ring-pink-400"
        />
        <button
          className="px-3 py-1 bg-violet-500 hover:bg-pink-500 text-white rounded font-medium shadow-glow"
          onClick={handleAdd}
        >Ajouter</button>
      </div>
    </div>
  );
};

export default CriteriaManager;
