import React from 'react';
import { motion } from 'framer-motion';

interface MessageProps {
  sender: 'mentor' | 'user';
  text: string;
}

const MessageBubble: React.FC<MessageProps> = ({ sender, text }) => {
  const isMentor = sender === 'mentor';
  const alignment = isMentor ? 'justify-start' : 'justify-end';

  const containerClasses = isMentor
    ? 'bg-[#374151] text-[#F3F4F6] rounded-xl px-4 py-2 flex items-start gap-2 whitespace-pre-wrap leading-relaxed'
    : 'bg-[#164E63] border border-[#22D3EE] text-[#F3F4F6] rounded-xl px-4 py-2 drop-shadow-[0_0_8px_rgba(34,211,238,0.4)] whitespace-pre-wrap leading-relaxed';

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className={`flex ${alignment} mb-2`}
    >
      {isMentor && (
        <div className="w-8 h-8 rounded-full bg-[#1F2937] border border-[#374151] flex-shrink-0" />
      )}
      <div className={containerClasses}>{text}</div>
      {!isMentor && <div className="w-8 h-8" />} {/* placeholder for alignment */}
    </motion.div>
  );
};

export default MessageBubble;