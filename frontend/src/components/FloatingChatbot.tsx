import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bot,
  Compass,
  ExternalLink,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Send,
  Sparkles,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { apiFetch } from '../api/client';
import { PageKey } from '../types';
import { Card } from '@/components/ui/card';
import { GuidePersonaState, VoiceGuideAvatar } from './VoiceGuideAvatar';
import { cn } from '@/lib/utils';

interface FloatingChatbotProps {
  currentPage: PageKey;
  onNavigate: (page: PageKey) => void;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

interface ChatTurn {
  role: 'user' | 'assistant';
  text: string;
  links?: Array<{ label: string; page: string }>;
  navigatedTo?: string;
  engineMode?: string;
}

const QUICK_PAGES: Array<{ label: string; page: PageKey }> = [
  { label: 'Overview', page: 'overview' },
  { label: 'Agent Map', page: 'agent-map' },
  { label: 'Calendar', page: 'calendar' },
  { label: 'Orders', page: 'order-intake' },
  { label: 'Payments', page: 'payments' },
  { label: 'Governance', page: 'governance' },
];

function stripMarkdownForSpeech(text: string): string {
  return text
    .replace(/\*\*|__|`|#+/g, '')
    .replace(/\s*[-•]\s+/g, '. ')
    .replace(/\s+/g, ' ')
    .trim();
}

function splitSpeechChunks(text: string): string[] {
  const sentences = text.match(/[^.!?]+[.!?]*\s*/g) || [text];
  const chunks: string[] = [];
  let buf = '';
  for (const s of sentences) {
    const clean = s.trim();
    if (!clean) continue;
    if ((buf + ' ' + clean).trim().length > 200 && buf) {
      chunks.push(buf.trim());
      buf = clean;
    } else {
      buf = (buf + ' ' + clean).trim();
    }
  }
  if (buf.trim()) chunks.push(buf.trim());
  return chunks.length > 0 ? chunks : [text];
}

export const FloatingChatbot: React.FC<FloatingChatbotProps> = ({
  currentPage,
  onNavigate,
  open: controlledOpen,
  onOpenChange,
}) => {
  const [internalOpen, setInternalOpen] = useState(false);
  const open = controlledOpen !== undefined ? controlledOpen : internalOpen;
  const setOpen = useCallback(
    (next: boolean) => {
      if (onOpenChange) onOpenChange(next);
      else setInternalOpen(next);
    },
    [onOpenChange],
  );
  const [expanded, setExpanded] = useState(true);
  const [input, setInput] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [sending, setSending] = useState(false);
  const [listening, setListening] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [speechPulse, setSpeechPulse] = useState(0);
  const [personaState, setPersonaState] = useState<GuidePersonaState>('idle');
  const [micError, setMicError] = useState<string | null>(null);
  const [llmStatus, setLlmStatus] = useState<any | null>(null);

  const [suggested, setSuggested] = useState<string[]>([
    'How much cash does the company currently have?',
    'Go to calendar',
    'Open agent map',
    'What are the 8 agents doing right now?',
    'What actions require my approval?',
  ]);
  const [messages, setMessages] = useState<ChatTurn[]>([
    {
      role: 'assistant',
      text: 'Hello! I am your **AUTOGET 3D Voice Guide**. Tap the microphone to speak—I can answer live ledger questions aloud and navigate any page for you.',
      engineMode: 'VOICE GUIDE PERSONA • READY',
    },
  ]);

  const recognitionRef = useRef<any>(null);
  const pulseIntervalRef = useRef<number | null>(null);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const speechSeqRef = useRef<number>(0);
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const sendQuestionRef = useRef<(qText?: string) => Promise<void>>(async () => {});

  const micSupported =
    typeof window !== 'undefined' &&
    Boolean((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);
  const ttsSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;

  useEffect(() => {
    if (!ttsSupported) return;
    window.speechSynthesis.getVoices();
    const onVoices = () => window.speechSynthesis.getVoices();
    window.speechSynthesis.addEventListener?.('voiceschanged', onVoices);
    return () => window.speechSynthesis.removeEventListener?.('voiceschanged', onVoices);
  }, [ttsSupported]);

  useEffect(() => {
    if (!open) return;
    apiFetch('/api/llm/status')
      .then(setLlmStatus)
      .catch(() => null);
  }, [open]);

  useEffect(() => {
    chatScrollRef.current?.scrollTo({ top: chatScrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, interimTranscript, sending]);

  // Keep personaState aligned cleanly
  useEffect(() => {
    if (listening) {
      setPersonaState('listening');
    } else if (sending) {
      setPersonaState('thinking');
    } else if (speaking) {
      setPersonaState('speaking');
    } else {
      setPersonaState((prev) => (prev === 'navigating' ? prev : 'idle'));
    }
  }, [listening, sending, speaking]);

  const stopSpeaking = useCallback(() => {
    speechSeqRef.current += 1;
    if (pulseIntervalRef.current) {
      window.clearInterval(pulseIntervalRef.current);
      pulseIntervalRef.current = null;
    }
    utteranceRef.current = null;
    if (ttsSupported) {
      window.speechSynthesis.cancel();
    }
    setSpeaking(false);
    setSpeechPulse(0);
  }, [ttsSupported]);

  const speakText = useCallback(
    (rawText: string) => {
      if (!voiceEnabled || !ttsSupported || !rawText) return;
      stopSpeaking();
      const spoken = stripMarkdownForSpeech(rawText);
      if (!spoken) return;

      const seq = ++speechSeqRef.current;
      const chunks = splitSpeechChunks(spoken);
      const voices = window.speechSynthesis.getVoices();
      const preferred =
        voices.find((v) => /en/i.test(v.lang) && /(natural|google|aria|guy|jenny|zira|david|samantha)/i.test(v.name)) ||
        voices.find((v) => /en/i.test(v.lang));

      const speakChunk = (idx: number) => {
        if (seq !== speechSeqRef.current || idx >= chunks.length) {
          if (pulseIntervalRef.current) {
            window.clearInterval(pulseIntervalRef.current);
            pulseIntervalRef.current = null;
          }
          utteranceRef.current = null;
          setSpeaking(false);
          setSpeechPulse(0);
          return;
        }

        const utter = new SpeechSynthesisUtterance(chunks[idx]);
        utter.rate = 1.03;
        utter.pitch = 1.02;
        if (preferred) utter.voice = preferred;
        // Retain reference to prevent Chromium GC from killing speech events mid-utterance
        utteranceRef.current = utter;

        utter.onstart = () => {
          if (seq !== speechSeqRef.current) return;
          setSpeaking(true);
          setSpeechPulse(0.75);
          if (!pulseIntervalRef.current) {
            pulseIntervalRef.current = window.setInterval(() => {
              setSpeechPulse((p) => (p > 0.55 ? 0.35 : 0.9));
            }, 150);
          }
        };
        utter.onboundary = () => {
          if (seq !== speechSeqRef.current) return;
          setSpeechPulse(1.0);
          window.setTimeout(() => setSpeechPulse(0.45), 90);
        };
        utter.onend = () => {
          if (seq !== speechSeqRef.current) return;
          speakChunk(idx + 1);
        };
        utter.onerror = () => {
          if (seq !== speechSeqRef.current) return;
          speakChunk(idx + 1);
        };

        try {
          window.speechSynthesis.resume();
          window.speechSynthesis.speak(utter);
        } catch {
          setSpeaking(false);
          setSpeechPulse(0);
        }
      };

      speakChunk(0);
    },
    [stopSpeaking, ttsSupported, voiceEnabled],
  );

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        /* ignore */
      }
      stopSpeaking();
    };
  }, [stopSpeaking]);

  const triggerNavigation = useCallback(
    (page: PageKey) => {
      setPersonaState('navigating');
      onNavigate(page);
      window.setTimeout(() => {
        setPersonaState((prev) => (prev === 'navigating' ? (speaking ? 'speaking' : 'idle') : prev));
      }, 1400);
    },
    [onNavigate, speaking],
  );

  const sendQuestion = useCallback(
    async (qText?: string) => {
      const query = (qText ?? input).trim();
      if (!query || sending) return;
      setInput('');
      setInterimTranscript('');
      setMicError(null);
      setMessages((prev) => [...prev, { role: 'user', text: query }]);
      setSending(true);
      try {
        const res = await apiFetch('/api/chat', {
          method: 'POST',
          body: JSON.stringify({ message: query, current_page: currentPage, use_live_llm: true }),
        });

        if (res.navigate_to) {
          triggerNavigation(res.navigate_to as PageKey);
        }

        setMessages((prev) => [
          ...prev,
          {
            role: 'assistant',
            text: res.reply,
            links: res.links || [],
            navigatedTo: res.navigate_to || undefined,
            engineMode: res.engine_mode,
          },
        ]);
        if (res.suggested_questions) {
          setSuggested(res.suggested_questions);
        }

        speakText(res.speech_text || res.reply);
      } catch (err: any) {
        const msg = `Unable to query live state: ${err.message}`;
        setMessages((prev) => [...prev, { role: 'assistant', text: msg }]);
        speakText(msg);
      } finally {
        setSending(false);
      }
    },
    [currentPage, input, sending, speakText, triggerNavigation],
  );

  sendQuestionRef.current = sendQuestion;

  const stopListening = useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {
      /* ignore */
    }
    setListening(false);
    setInterimTranscript('');
  }, []);

  const startListening = useCallback(() => {
    setMicError(null);
    if (!micSupported) {
      setMicError('Browser microphone speech recognition is unavailable here. Use Chrome/Edge or type below.');
      return;
    }
    if (listening) {
      stopListening();
      return;
    }
    // Interrupt current speech cleanly when user starts talking
    stopSpeaking();

    const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    const rec = new SpeechRec();
    rec.lang = 'en-US';
    rec.continuous = false;
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    let finalSpoken = '';

    rec.onstart = () => {
      setListening(true);
      setInterimTranscript('');
    };

    rec.onresult = (event: any) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const chunk = event.results[i][0]?.transcript || '';
        if (event.results[i].isFinal) {
          finalSpoken += chunk + ' ';
        } else {
          interim += chunk;
        }
      }
      setInterimTranscript(interim || finalSpoken);
    };

    rec.onerror = (event: any) => {
      if (event.error !== 'no-speech' && event.error !== 'aborted') {
        setMicError(`Microphone error: ${event.error}`);
      }
      setListening(false);
    };

    rec.onend = () => {
      setListening(false);
      setInterimTranscript('');
      const cleaned = finalSpoken.trim();
      if (cleaned) {
        void sendQuestionRef.current(cleaned);
      }
    };

    recognitionRef.current = rec;
    try {
      rec.start();
    } catch (err: any) {
      setMicError(err?.message || 'Could not access microphone.');
      setListening(false);
    }
  }, [listening, micSupported, stopListening, stopSpeaking]);

  const handleQuickMicOpen = () => {
    setOpen(true);
    window.setTimeout(() => startListening(), 120);
  };

  return (
    <div className="fixed bottom-5 right-5 z-40">
      {!open ? (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleQuickMicOpen}
            aria-label="Talk to 3D Guide via microphone"
            title="Talk to 3D Guide via microphone"
            className="flex h-12 w-12 items-center justify-center rounded-full border border-cyan-400/50 bg-[#10141B] text-cyan-300 shadow-[0_10px_30px_-8px_rgba(34,211,238,0.45)] transition-all hover:border-cyan-300 hover:bg-cyan-500/20"
          >
            <Mic className="size-5" strokeWidth={1.9} />
          </button>
          <button
            type="button"
            onClick={() => setOpen(true)}
            aria-label="Open 3D Voice Guide Assistant"
            title="Open 3D Voice Guide Assistant"
            className="group flex h-12 items-center gap-2 rounded-full bg-cyan-500 pl-3.5 pr-4 text-[13px] font-semibold text-[#141414] shadow-[0_10px_30px_-8px_rgba(34,211,238,0.65)] transition-all hover:bg-cyan-400"
          >
            <Bot className="size-5" strokeWidth={1.85} />
            <span className="whitespace-nowrap">3D Voice Guide</span>
          </button>
        </div>
      ) : (
        <Card
          className={cn(
            'relative flex flex-col overflow-hidden rounded-2xl border border-cyan-400/35 bg-black/[0.96] py-0 gap-0 shadow-[0_24px_65px_rgba(0,0,0,0.9)] transition-all duration-300',
            expanded
              ? 'h-[580px] w-[min(94vw,800px)]'
              : 'h-[580px] w-[min(92vw,430px)]',
          )}
        >
          {/* Header Bar */}
          <div className="relative z-20 flex items-center justify-between border-b border-slate-800/90 bg-[#0B0D12]/95 px-4 py-2.5">
            <div className="flex items-center gap-2.5">
              <div className="flex size-8 items-center justify-center rounded-xl border border-cyan-400/35 bg-cyan-500/15">
                <Bot className="size-4 text-cyan-300" />
              </div>
              <div>
                <div className="flex items-center gap-1.5 text-sm font-semibold text-white">
                  <span>Interactive 3D Guide</span>
                  <Sparkles className="size-3.5 text-cyan-400" />
                </div>
                <div className="font-mono text-[10px] text-emerald-400">
                  {llmStatus?.live_enabled
                    ? `LIVE ${String(llmStatus.provider).toUpperCase()} • ${llmStatus.model}`
                    : 'LEDGER + NAVIGATION READY'}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => sendQuestion('Explain this page')}
                disabled={sending}
                title="Have the 3D Guide speak about this page"
                className="hidden h-8 items-center gap-1 rounded-lg border border-cyan-500/35 bg-cyan-500/10 px-2.5 text-[11px] font-semibold text-cyan-200 transition-colors hover:bg-cyan-500/20 sm:inline-flex"
              >
                <Sparkles className="size-3" />
                <span>Guide me</span>
              </button>
              {speaking && (
                <button
                  type="button"
                  onClick={stopSpeaking}
                  title="Stop speaking"
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-2 text-[11px] font-semibold text-cyan-200 hover:bg-cyan-500/25"
                >
                  <Square className="size-3 fill-current" />
                  <span className="hidden sm:inline">Stop</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  if (voiceEnabled) stopSpeaking();
                  setVoiceEnabled((v) => !v);
                }}
                title={voiceEnabled ? 'Mute voice reply (TTS)' : 'Enable voice reply (TTS)'}
                className={cn(
                  'flex size-8 items-center justify-center rounded-lg border transition-colors',
                  voiceEnabled
                    ? 'border-cyan-500/40 bg-cyan-500/10 text-cyan-300'
                    : 'border-slate-800 bg-slate-900 text-slate-500 hover:text-slate-300',
                )}
              >
                {voiceEnabled ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}
              </button>
              <button
                type="button"
                onClick={() => setExpanded((e) => !e)}
                title={expanded ? 'Compact mode' : 'Expand 3D stage'}
                className="hidden size-8 items-center justify-center rounded-lg border border-slate-800 bg-slate-900 text-slate-400 hover:text-white md:flex"
              >
                {expanded ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
              </button>
              <button
                type="button"
                onClick={() => {
                  stopListening();
                  stopSpeaking();
                  setOpen(false);
                }}
                title="Close Voice Guide"
                className="flex size-8 items-center justify-center rounded-lg border border-slate-800 bg-slate-900 text-slate-400 hover:text-white"
              >
                <X className="size-4" />
              </button>
            </div>
          </div>

          {/* Main Split Body: Left Conversation + Navigation, Right Interactive 3D Robot */}
          <div className={cn('relative flex min-h-0 flex-1', expanded ? 'flex-col md:flex-row' : 'flex-col')}>
            {/* 3D Spline Stage (Right on desktop expanded, Top compact preview otherwise) */}
            <div
              className={cn(
                'relative shrink-0 border-slate-800/90',
                expanded
                  ? 'h-56 border-b md:order-2 md:h-auto md:w-[350px] md:border-b-0 md:border-l'
                  : 'h-56 border-b',
              )}
            >
              <VoiceGuideAvatar state={personaState} speechPulse={speechPulse} className="h-full w-full" />
              <div className="pointer-events-none absolute bottom-2.5 left-3 right-3 z-20 flex items-center justify-between rounded-xl border border-slate-800/90 bg-slate-950/75 px-3 py-1.5 backdrop-blur-xs">
                <span className="truncate text-[11px] font-medium text-slate-200">
                  Page: <span className="font-mono text-cyan-300">{currentPage}</span>
                </span>
                <span className="font-mono text-[10px] text-slate-400">
                  {voiceEnabled ? 'Voice ON' : 'Voice Muted'}
                </span>
              </div>
            </div>

            {/* Left Dialogue, Page Tour & Mic Controls */}
            <div className="flex min-h-0 flex-1 flex-col bg-[#0B0D12] md:order-1">
              {/* Quick Navigation Strip */}
              <div className="flex items-center gap-1.5 overflow-x-auto border-b border-slate-800/80 bg-slate-950/70 px-3 py-2">
                <Compass className="size-3.5 shrink-0 text-cyan-400" />
                {QUICK_PAGES.map((p) => (
                  <button
                    key={p.page}
                    type="button"
                    onClick={() => {
                      triggerNavigation(p.page);
                      speakText(`Navigating to ${p.label}.`);
                    }}
                    className={cn(
                      'shrink-0 rounded-md border px-2 py-0.5 text-[10px] font-semibold transition-colors',
                      currentPage === p.page
                        ? 'border-cyan-500/60 bg-cyan-500/15 text-cyan-200'
                        : 'border-slate-800 bg-slate-900 text-slate-400 hover:border-slate-700 hover:text-slate-200',
                    )}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              {/* Chat Messages */}
              <div ref={chatScrollRef} className="flex-1 space-y-3 overflow-y-auto p-3.5">
                {messages.map((m, idx) => (
                  <div key={idx} className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
                    <div
                      className={cn(
                        'max-w-[92%] rounded-2xl px-3.5 py-2.5 text-xs whitespace-pre-line leading-relaxed',
                        m.role === 'user'
                          ? 'border border-cyan-400/35 bg-cyan-500/20 text-cyan-100'
                          : 'border border-slate-800 bg-slate-900/90 text-slate-200',
                      )}
                    >
                      {m.navigatedTo && (
                        <div className="mb-1.5 inline-flex items-center gap-1 rounded-md border border-purple-400/40 bg-purple-500/15 px-2 py-0.5 font-mono text-[10px] text-purple-200">
                          <Compass className="size-3" /> Navigated → {m.navigatedTo}
                        </div>
                      )}
                      <div>{m.text}</div>
                      {m.role === 'assistant' && ttsSupported && (
                        <button
                          type="button"
                          onClick={() => {
                            if (!voiceEnabled) setVoiceEnabled(true);
                            speakText(m.text);
                          }}
                          title="Read reply aloud"
                          className="mt-1.5 inline-flex items-center gap-1 text-[10px] font-mono text-cyan-400/90 hover:text-cyan-300"
                        >
                          <Volume2 className="size-3" /> Speak aloud
                        </button>
                      )}
                      {m.links && m.links.length > 0 && (
                        <div className="mt-2.5 flex flex-wrap gap-1.5 border-t border-slate-800 pt-2">
                          {m.links.map((lnk, li) => (
                            <button
                              key={li}
                              type="button"
                              onClick={() => triggerNavigation(lnk.page as PageKey)}
                              className="inline-flex h-7 items-center gap-1 rounded-lg border border-cyan-500/30 bg-cyan-500/15 px-2 font-mono text-[10px] font-semibold text-cyan-300 transition-colors hover:bg-cyan-500/25"
                            >
                              <span>{lnk.label}</span>
                              <ExternalLink className="size-2.5" />
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    {m.engineMode && (
                      <span className="mt-1 px-1 font-mono text-[10px] text-slate-500">{m.engineMode}</span>
                    )}
                  </div>
                ))}

                {listening && (
                  <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
                    <span className="font-mono text-[10px] uppercase tracking-wider text-rose-300">Listening: </span>
                    {interimTranscript || 'Speak a question or say "Open calendar"...'}
                  </div>
                )}

                {sending && <div className="px-2 font-mono text-xs text-cyan-400">Consulting live company state...</div>}
                {micError && (
                  <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-[11px] text-amber-200">
                    {micError}
                  </div>
                )}
              </div>

              {/* Suggested Voice / Text Prompts */}
              <div className="flex gap-1.5 overflow-x-auto border-t border-slate-800/80 bg-slate-950/70 px-3 py-2">
                {suggested.slice(0, 4).map((sq, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => sendQuestion(sq)}
                    className="inline-flex h-7 shrink-0 items-center whitespace-nowrap rounded-full border border-slate-700/80 bg-slate-900 px-2.5 text-[10px] font-semibold text-slate-300 transition-colors hover:bg-slate-800"
                  >
                    {sq}
                  </button>
                ))}
              </div>

              {/* Microphone + Text Input Bar */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  sendQuestion();
                }}
                className="flex items-center gap-2 border-t border-slate-800 bg-[#0D0F13] p-2.5"
              >
                <button
                  type="button"
                  onClick={startListening}
                  title={listening ? 'Stop microphone' : 'Speak with microphone'}
                  className={cn(
                    'flex size-9 shrink-0 items-center justify-center rounded-xl border transition-all',
                    listening
                      ? 'border-rose-400 bg-rose-500 text-white shadow-[0_0_20px_rgba(244,63,94,0.6)] animate-pulse'
                      : 'border-cyan-500/40 bg-cyan-500/15 text-cyan-300 hover:bg-cyan-500/25',
                  )}
                >
                  {listening ? <MicOff className="size-4" /> : <Mic className="size-4" />}
                </button>
                <input
                  type="text"
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder={listening ? 'Listening...' : 'Speak or ask: "Open calendar", "How much cash?"'}
                  className="min-w-0 flex-1 rounded-xl border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-cyan-500/50 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={sending}
                  className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-cyan-500 font-bold text-slate-950 transition hover:bg-cyan-400 disabled:opacity-50"
                >
                  <Send className="size-4" />
                </button>
              </form>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
};
