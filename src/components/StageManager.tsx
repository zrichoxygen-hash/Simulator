import React, { useState } from 'react';

const StageManager: React.FC = () => {
  const [stages, setStages] = useState<string[]>(['Introduction', 'Simulation', 'Conclusion']);
  const [newStage, setNewStage] = useState('');

  const handleAdd = () => {
    if (newStage.trim()) {
      setStages([...stages, newStage.trim()]);
      setNewStage('');
    }
  };

  const handleRemove = (idx: number) => {
    setStages(stages.filter((_, i) => i !== idx));
  };

  // Drag & drop (simple)
  const handleDrag = (idx: number, dir: 'up' | 'down') => {
    const newStages = [...stages];
    if (dir === 'up' && idx > 0) {
      [newStages[idx - 1], newStages[idx]] = [newStages[idx], newStages[idx - 1]];
    }
    if (dir === 'down' && idx < newStages.length - 1) {
      [newStages[idx], newStages[idx + 1]] = [newStages[idx + 1], newStages[idx]];
    }
    setStages(newStages);
  };

  return (
    <div className="glass-card shadow-glow p-6">
      <h3 className="text-xl font-semibold mb-4 text-cyan-300">Gestion des stades</h3>
      <ul className="mb-4">
        {stages.map((stage, idx) => (
          <li key={stage} className="flex items-center gap-2 mb-2 bg-slate-800 rounded px-3 py-1 shadow-glow">
            <span className="flex-1 text-white font-medium">{stage}</span>
            <button className="text-cyan-400 hover:text-cyan-200" onClick={() => handleDrag(idx, 'up')}>▲</button>
            <button className="text-cyan-400 hover:text-cyan-200" onClick={() => handleDrag(idx, 'down')}>▼</button>
            <button className="text-pink-400 hover:text-pink-200" onClick={() => handleRemove(idx)}>✕</button>
          </li>
        ))}
      </ul>
      <div className="flex gap-2">
        <input
          value={newStage}
          onChange={e => setNewStage(e.target.value)}
          placeholder="Ajouter un stade..."
          className="px-2 py-1 rounded bg-slate-700 text-white border border-cyan-500 focus:border-pink-400 focus:ring-2 focus:ring-pink-400"
        />
        <button
          className="px-3 py-1 bg-cyan-500 hover:bg-pink-500 text-white rounded font-medium shadow-glow"
          onClick={handleAdd}
        >Ajouter</button>
      </div>
    </div>
  );
};

export default StageManager;
