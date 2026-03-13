import ChatInterface from '../components/ChatInterface';
import Sidebar from '../components/Sidebar';

export default function Home() {
  return (
    <div className="flex flex-col h-screen bg-background text-text">
      <header className="flex items-center p-4 gap-4">
        <div className="w-10 h-10 rounded-full bg-panel border border-panel-border" />
        <h1 className="text-lg font-semibold">InnovSim AI - Student</h1>
      </header>

      <div className="flex flex-1">
        <Sidebar />
        <ChatInterface />
      </div>
    </div>
  );
}
