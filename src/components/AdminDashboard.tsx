import React from 'react';
import PromptSelector from './PromptSelector';
import SessionLogs from './SessionLogs';

const AdminDashboard: React.FC = () => {
  return (
    <div className="min-h-screen bg-gradient-to-br from-[#1F2937] via-[#374151] to-[#0F172A] text-white overflow-y-auto">
      <header className="fixed top-0 left-0 w-full z-10 bg-[#1F2937]/80 backdrop-blur-lg shadow-lg flex items-center justify-between px-8 py-4">
        <div className="flex items-center gap-4">
          <div className="h-8 w-8 rounded-full bg-cyan-400 shadow-[0_0_24px_4px_#22d3ee]" />
          <h1 className="text-2xl font-bold tracking-wide">Admin Simulator AI</h1>
        </div>
        <nav className="flex gap-6">
          {/* Navigation rapide */}
        </nav>
      </header>
      <main className="pt-24 max-w-5xl mx-auto flex flex-col gap-8">
        <div className="glass-card shadow-glow">
          <PromptSelector />
        </div>
        <div className="glass-card shadow-glow">
          <SessionLogs />
        </div>
      </main>
    </div>
  );
};

export default AdminDashboard;
