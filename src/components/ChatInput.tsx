import React, { useState } from 'react';
import { Send } from 'lucide-react';

type ChatInputProps = {
  onSubmit?: (text: string) => Promise<void> | void;
  onValidateSubmit?: (text: string) => Promise<void> | void;
  disabled?: boolean;
  completed?: boolean;
  stageName?: string;
  starLevel?: 1 | 2 | 3;
};

const ChatInput: React.FC<ChatInputProps> = ({
  onSubmit,
  onValidateSubmit,
  disabled = false,
  completed = false,
  stageName = '',
  starLevel = 1
}) => {
  const [text, setText] = useState('');

  const isIntroduction = stageName.trim().toLowerCase().includes('introduction');
  const effectiveDifficulty: 1 | 2 | 3 = isIntroduction ? 1 : starLevel;
  const trimmedText = text.trim();
  const canSend = !disabled && !completed && trimmedText.length > 0;

  const runSubmit = async (submitType: 'send' | 'validate') => {
    if (submitType === 'send' && !canSend) {
      return;
    }

    if (submitType === 'validate' && (disabled || completed)) {
      return;
    }

    const payload = submitType === 'validate'
      ? (trimmedText || 'Validation finale sans commentaire.')
      : trimmedText;

    if (submitType === 'validate' && onValidateSubmit) {
      await onValidateSubmit(payload);
    } else if (onSubmit) {
      await onSubmit(payload);
    }

    setText('');
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    await runSubmit('send');
  };

  const handleSendClick = async () => {
    await runSubmit('send');
  };

  const handleValidateClick = async () => {
    await runSubmit('validate');
  };

  return (
    <form onSubmit={handleSubmit} className="w-full mt-4 flex items-center gap-2">
      <div className="px-2 h-10 min-w-[90px] bg-[#111827] border border-[#374151] rounded-lg text-[#F3F4F6] text-xs flex items-center justify-center">
        {isIntroduction ? 'Intro' : `${effectiveDifficulty}★ / 3★`}
      </div>
      <input
        type="text"
        value={text}
        onChange={e => setText(e.target.value)}
        placeholder={
          completed
            ? 'Conversation completed.'
            : isIntroduction
              ? 'Presente ton projet (probleme, cible, solution, valeur)...'
              : `Reponds pour l'etape en cours (${effectiveDifficulty}★)...`
        }
        disabled={disabled || completed}
        className="flex-1 px-4 py-2 bg-[#111827] border border-[#374151] rounded-lg text-[#F3F4F6] placeholder-[#9CA3AF] focus:outline-none focus:border-[#22D3EE] focus:drop-shadow-[0_0_12px_rgba(34,211,238,0.5)]"
      />
      <button
        type="button"
        onClick={() => void handleSendClick()}
        disabled={!canSend}
        className="w-12 h-12 flex items-center justify-center bg-[#1F2937] border border-[#374151] rounded-lg hover:bg-[#111827] disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-[#1F2937]"
      >
        <Send size={20} className="text-[#9CA3AF]" />
      </button>
      <button
        type="button"
        onClick={() => void handleValidateClick()}
        className="px-3 h-12 bg-emerald-700/30 border border-emerald-500 rounded-lg text-emerald-200 text-sm hover:bg-emerald-700/50"
      >
        Valider et envoyer
      </button>
    </form>
  );
};

export default ChatInput;