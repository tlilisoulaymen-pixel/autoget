import React, { useEffect, useState } from 'react';
import { Bot, ExternalLink, MessageSquareText, Send, Sparkles, X } from 'lucide-react';
import { apiFetch } from '../api/client';
import { PageKey } from '../types';

interface FloatingChatbotProps {
  currentPage: PageKey;
  onNavigate: (page: PageKey) => void;
}

interface ChatTurn {
  role: 'user' | 'assistant';
  text: string;
  links?: Array<{ label: string; page: string }>;
  engineMode?: string;
}

export const FloatingChatbot: React.FC<FloatingChatbotProps> = ({ currentPage, onNavigate }) => {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [llmStatus, setLlmStatus] = useState<any | null>(null);
  const [suggested, setSuggested] = useState<string[]>([
    'How much cash does the company currently have?',
    'Which project is most profitable?',
    'Why was this payment blocked?',
    'What actions require my approval?',
    'What are the current critical risks?',
    'What will happen to cash flow next month?',
  ]);
  const [messages, setMessages] = useState<ChatTurn[]>([
    {
      role: 'assistant',
      text: 'Welcome to the **AUTOGEt Executive Assistant**. I read live ledger balances, active agent traces, factory telemetry, and governance queues. What would you like to inspect?',
      engineMode: 'LIVE_LLM_GROUNDED_READY',
    },
  ]);

  useEffect(() => {
    if (!open) return;
    apiFetch('/api/llm/status')
      .then(setLlmStatus)
      .catch(() => null);
  }, [open]);

  const sendQuestion = async (qText?: string) => {
    const query = (qText ?? input).trim();
    if (!query || sending) return;
    setInput('');
    setMessages((prev) => [...prev, { role: 'user', text: query }]);
    setSending(true);
    try {
      const res = await apiFetch('/api/chat', {
        method: 'POST',
        body: JSON.stringify({ message: query, current_page: currentPage }),
      });
      setMessages((prev) => [
        ...prev,
        {
          role: 'assistant',
          text: res.reply,
          links: res.links || [],
          engineMode: res.engine_mode,
        },
      ]);
      if (res.suggested_questions) {
        setSuggested(res.suggested_questions);
      }
    } catch (err: any) {
      setMessages((prev) => [
        ...prev,
        { role: 'assistant', text: `Unable to query live state: ${err.message}` },
      ]);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed bottom-5 right-5 z-40">
      {!open ? (
        <button
          onClick={() => setOpen(true)}
          className="flex items-center gap-2.5 px-4 py-3 rounded-2xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-slate-950 font-bold text-xs shadow-[0_8px_30px_rgba(6,182,212,0.45)] transition transform hover:scale-[1.02]"
        >
          <MessageSquareText className="w-4 h-4" />
          <span>AI CEO Assistant</span>
        </button>
      ) : (
        <div className="w-[360px] sm:w-[410px] h-[540px] autoget-card rounded-2xl flex flex-col overflow-hidden border border-cyan-400/35 shadow-[0_20px_50px_rgba(0,0,0,0.85)]">
          <div className="flex items-center justify-between px-4 py-3 bg-gradient-to-r from-slate-900 via-[#0d172e] to-slate-900 border-b border-slate-800">
            <div className="flex items-center gap-2">
              <div className="p-1.5 rounded-lg bg-cyan-500/20 border border-cyan-400/30">
                <Bot className="w-4 h-4 text-cyan-300" />
              </div>
              <div>
                <div className="text-xs font-bold text-white flex items-center gap-1.5">
                  AUTOGEt CEO Assistant <Sparkles className="w-3 h-3 text-purple-400" />
                </div>
                <div className="text-[9px] font-mono text-emerald-400">
                  {llmStatus?.live_enabled
                    ? `LIVE ${String(llmStatus.provider).toUpperCase()} • ${llmStatus.model}`
                    : 'Live Ledger & Governance Grounded'}
                </div>
              </div>
            </div>
            <button onClick={() => setOpen(false)} className="p-1 rounded-lg text-slate-400 hover:text-white">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
            {messages.map((m, idx) => (
              <div key={idx} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
                <div
                  className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-xs whitespace-pre-line leading-relaxed ${
                    m.role === 'user'
                      ? 'bg-cyan-500/20 border border-cyan-400/35 text-cyan-100'
                      : 'bg-slate-900/90 border border-slate-800 text-slate-200'
                  }`}
                >
                  {m.text}
                  {m.links && m.links.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-2.5 pt-2 border-t border-slate-800">
                      {m.links.map((lnk, li) => (
                        <button
                          key={li}
                          onClick={() => onNavigate(lnk.page as PageKey)}
                          className="flex items-center gap-1 text-[10px] font-mono px-2 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/30"
                        >
                          <span>{lnk.label}</span>
                          <ExternalLink className="w-2.5 h-2.5" />
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                {m.engineMode && (
                  <span className="text-[9px] font-mono text-slate-500 mt-1 px-1">{m.engineMode}</span>
                )}
              </div>
            ))}
            {sending && <div className="text-xs font-mono text-cyan-400 px-2">Querying company ledger...</div>}
          </div>

          {/* Suggested Prompts */}
          <div className="px-3 py-2 border-t border-slate-800/80 bg-slate-950/70 flex gap-1.5 overflow-x-auto">
            {suggested.slice(0, 4).map((sq, i) => (
              <button
                key={i}
                onClick={() => sendQuestion(sq)}
                className="shrink-0 text-[10px] px-2.5 py-1 rounded-full bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-slate-300 transition"
              >
                {sq}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendQuestion();
            }}
            className="p-2.5 border-t border-slate-800 bg-[#070b16] flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about cash, margins, blocked fraud, risks..."
              className="flex-1 bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500/50"
            />
            <button
              type="submit"
              disabled={sending}
              className="p-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold disabled:opacity-50 transition"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
