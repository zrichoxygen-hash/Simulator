import ChatInterface from '../components/ChatInterface';
import Sidebar from '../components/Sidebar';
import Link from 'next/link';

export default function Home() {
  return (
    <div className="flex flex-col h-screen bg-background text-text">
      <header className="flex items-center justify-between p-4 gap-4">
        <div className="flex items-center gap-4">
        <div className="w-10 h-10 rounded-full bg-panel border border-panel-border" />
        <h1 className="text-lg font-semibold">Simulator AI - Student</h1>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/auth" className="px-3 py-1.5 rounded-md border border-slate-500 text-sm hover:bg-slate-700/60">
            Connexion
          </Link>
          <Link href="/admin" className="px-3 py-1.5 rounded-md border border-cyan-500 text-sm hover:bg-cyan-700/30">
            Admin
          </Link>
        </div>
      </header>

      <div className="flex-1 overflow-hidden px-4 pb-4">
        <div className="h-full flex flex-col lg:flex-row gap-4">
        <Sidebar />
        <ChatInterface />
        </div>
      </div>
    </div>
  );
}
