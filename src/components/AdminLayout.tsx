import React from 'react';

interface AdminLayoutProps {
  children: React.ReactNode;
}

const AdminLayout: React.FC<AdminLayoutProps> = ({ children }) => {
  return (
    <div className="flex flex-col min-h-screen bg-[#1E293B] text-[#E2E8F0]">
      <header className="p-8 border-b border-slate-700 flex items-center gap-2">
        <div className="w-8 h-8 bg-[#38BDF8] rounded-full flex items-center justify-center">i</div>
        <h1 className="text-2xl font-semibold">Simulator AI</h1>
      </header>
      <main className="flex-1 p-8 overflow-hidden" style={{ minHeight: 0 }}>{children}</main>
    </div>
  );
};

export default AdminLayout;