import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Sparkles,
  Minus,
  Maximize2,
  Minimize2,
  X,
  Send,
  Mic,
  Square,
  Volume2,
  Trash2,
  ExternalLink,
} from 'lucide-react';
import { getAuthHeaders } from '../utils/authHeaders';
import chatbotAvatar from '../assets/chatbot-avatar.jpg';

const QUICK_PROMPTS = [
  'How many upcoming events are available?',
  'Show the latest uploaded documents.',
  'Find events related to artificial intelligence.',
  'Summarize the latest event activities.',
  'Which events are scheduled this month?',
];

const renderInline = (line) => {
  const parts = [];
  const regex = /\[(.+?)\]\((https?:\/\/[^)]+)\)|\*\*(.+?)\*\*|\*(.+?)\*|`([^`]+)`/g;
  let last = 0;
  let match;
  while ((match = regex.exec(line)) !== null) {
    if (match.index > last) parts.push(line.slice(last, match.index));
    if (match[1] !== undefined && match[2] !== undefined) {
      const safeHref = match[2].includes(' ') ? encodeURI(match[2]) : match[2];
      parts.push(
        <a
          key={match.index}
          href={safeHref}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[#7138E8] dark:text-purple-300 font-semibold hover:underline inline-flex items-center gap-1"
        >
          {match[1].replace(/\*\*/g, '')}
          <ExternalLink className="w-3 h-3 inline opacity-70 shrink-0" />
        </a>
      );
    } else if (match[3] !== undefined) {
      parts.push(
        <strong key={match.index} className="font-semibold text-text-main">
          {match[3]}
        </strong>
      );
    } else if (match[4] !== undefined) {
      parts.push(<em key={match.index}>{match[4]}</em>);
    } else if (match[5] !== undefined) {
      parts.push(
        <code
          key={match.index}
          className="px-1.5 py-0.5 rounded text-[11px] bg-[#7138E8]/10 text-[#6128D8] dark:text-purple-300 font-mono"
        >
          {match[5]}
        </code>
      );
    }
    last = regex.lastIndex;
  }
  if (last < line.length) parts.push(line.slice(last));
  return parts;
};

const renderMarkdown = (text) => {
  if (!text) return null;
  return text.split('\n').map((line, li) => {
    const trimmed = line.trim();
    if (trimmed === '---') {
      return <hr key={li} className="my-2.5 border-main" />;
    }
    const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      return (
        <div
          key={li}
          className="font-bold text-text-main text-[13px] tracking-tight pb-1 mb-1.5 border-b border-main"
        >
          {renderInline(headingMatch[2])}
        </div>
      );
    }
    if (!trimmed) {
      return <div key={li} className="h-1.5" />;
    }
    const isBullet = trimmed.startsWith('• ') || trimmed.startsWith('- ');
    const parts = renderInline(isBullet ? trimmed.slice(2) : line);
    if (isBullet) {
      return (
        <div key={li} className="flex items-start gap-1.5 pl-1 py-0.5 leading-snug text-[13px]">
          <span className="text-[#7138E8] font-bold select-none mt-[1px]">•</span>
          <span className="flex-1 min-w-0 break-words">{parts}</span>
        </div>
      );
    }
    return (
      <span key={li} className="block leading-relaxed text-[13px] break-words">
        {parts.length > 0 ? parts : '\u00A0'}
      </span>
    );
  });
};

function nowLabel() {
  return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function getOrCreateAdminSessionId() {
  try {
    const existing = sessionStorage.getItem('nmit_admin_chat_session_id');
    if (existing) return existing;
    const created = `admin_sess_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    sessionStorage.setItem('nmit_admin_chat_session_id', created);
    return created;
  } catch {
    return `admin_sess_${Date.now()}`;
  }
}

export default function AdminChat({ auth }) {
  const isSuperAdmin = auth?.role === 'super-admin';
  const roleLabel = isSuperAdmin ? 'Super-Admin' : 'Admin';
  const contextPrefix = isSuperAdmin ? '[SUPER-ADMIN CONTEXT]' : '[ADMIN CONTEXT]';
  const storageKey = `nmit_admin_chat_msgs_${auth?.user || 'admin'}`;

  const initialGreeting = {
    role: 'ai',
    content: `Hello ${roleLabel}! 👋 I can help you with uploaded events, department analytics, speakers, documents, and notice details. Ask me something like "How many upcoming events are available?"`,
    timestamp: nowLabel(),
  };

  // displayMode: 'closed' | 'compact' | 'fullscreen'
  const [displayMode, setDisplayMode] = useState('closed');
  const [sessionId] = useState(() => getOrCreateAdminSessionId());
  const [messages, setMessages] = useState(() => {
    try {
      const saved = sessionStorage.getItem(storageKey);
      const parsed = saved ? JSON.parse(saved) : null;
      return Array.isArray(parsed) && parsed.length > 0 ? parsed : [initialGreeting];
    } catch {
      return [initialGreeting];
    }
  });
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);

  // Voice Input & Speech Output
  const [voiceSupported] = useState(
    () =>
      typeof window !== 'undefined' &&
      Boolean(window.webkitSpeechRecognition || window.SpeechRecognition)
  );
  const [listening, setListening] = useState(false);
  const [voiceTranscript, setVoiceTranscript] = useState('');
  const [speakingIdx, setSpeakingIdx] = useState(null);

  const endRef = useRef(null);
  const inputRef = useRef(null);
  const recRef = useRef(null);
  const handleSendRef = useRef(null);

  useEffect(() => {
    try {
      sessionStorage.setItem(storageKey, JSON.stringify(messages.slice(-30)));
    } catch {
      // Ignore storage quota errors
    }
  }, [messages, storageKey]);

  useEffect(() => {
    if (displayMode !== 'closed') {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
      const timer = setTimeout(() => inputRef.current?.focus(), 140);
      return () => clearTimeout(timer);
    }
  }, [messages, loading, displayMode]);

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && displayMode === 'fullscreen') {
        setDisplayMode('compact');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [displayMode]);

  const speakText = useCallback(
    (text, idx) => {
      if (!window.speechSynthesis) return;
      if (speakingIdx === idx) {
        window.speechSynthesis.cancel();
        setSpeakingIdx(null);
        return;
      }
      window.speechSynthesis.cancel();
      const clean = String(text || '')
        .replace(/[#*`_~>[\]()]/g, '')
        .replace(/👋|🎤|📅|⏰/g, '')
        .trim();
      if (!clean) return;
      const utterance = new SpeechSynthesisUtterance(clean);
      utterance.lang = 'en-US';
      utterance.rate = 0.96;
      utterance.onstart = () => setSpeakingIdx(idx);
      utterance.onend = () => setSpeakingIdx(null);
      utterance.onerror = () => setSpeakingIdx(null);
      window.speechSynthesis.speak(utterance);
    },
    [speakingIdx]
  );

  const handleSend = useCallback(
    async (customText = null, viaVoice = false) => {
      const queryText = (customText !== null ? customText : input).trim();
      if (!queryText || loading) return;

      const userMsg = { role: 'user', content: queryText, timestamp: nowLabel() };
      const historyPayload = messages
        .slice(-6)
        .map((m) => ({ role: m.role, text: m.content }));
      setMessages((prev) => [...prev, userMsg]);
      if (customText === null) setInput('');
      setLoading(true);

      try {
        const response = await fetch('http://localhost:8000/ask/', {
          method: 'POST',
          headers: getAuthHeaders(auth, {
            'Content-Type': 'application/json',
          }),
          body: JSON.stringify({
            question: `${contextPrefix} ${queryText}`,
            history: historyPayload,
          }),
        });

        if (!response.ok) {
          throw new Error('Network response was not ok');
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let answerText = '';
        let hasAddedPlaceholder = false;

        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          const chunk = decoder.decode(value, { stream: true });
          answerText += chunk;

          if (!hasAddedPlaceholder) {
            hasAddedPlaceholder = true;
            setMessages((prev) => [
              ...prev,
              { role: 'ai', content: answerText, timestamp: nowLabel() },
            ]);
            setLoading(false);
          } else {
            setMessages((prev) => {
              const list = [...prev];
              if (list.length > 0) {
                list[list.length - 1] = {
                  ...list[list.length - 1],
                  content: answerText,
                };
              }
              return list;
            });
          }
        }

        if (!hasAddedPlaceholder) {
          setMessages((prev) => [
            ...prev,
            {
              role: 'ai',
              content: answerText || 'No response received.',
              timestamp: nowLabel(),
            },
          ]);
          setLoading(false);
        }

        if (viaVoice && answerText) {
          speakText(answerText, messages.length + 1);
        }
      } catch (e) {
        console.error(e);
        setMessages((prev) => [
          ...prev,
          {
            role: 'ai',
            content: "Sorry, I couldn't process that query right now.",
            timestamp: nowLabel(),
          },
        ]);
        setLoading(false);
      } finally {
        inputRef.current?.focus();
      }
    },
    [auth, contextPrefix, input, loading, messages, speakText]
  );

  useEffect(() => {
    handleSendRef.current = handleSend;
  }, [handleSend]);

  useEffect(() => {
    const SR =
      typeof window !== 'undefined' &&
      (window.webkitSpeechRecognition || window.SpeechRecognition);
    if (!SR) return;

    const r = new SR();
    r.continuous = false;
    r.interimResults = true;
    r.lang = 'en-US';

    r.onresult = (e) => {
      const text = Array.from(e.results)
        .map((res) => res[0].transcript)
        .join('');
      setVoiceTranscript(text);
      if (e.results[0].isFinal) {
        setListening(false);
        setVoiceTranscript('');
        handleSendRef.current?.(text, true);
      }
    };
    r.onerror = () => {
      setListening(false);
      setVoiceTranscript('');
    };
    r.onend = () => {
      setListening(false);
    };

    recRef.current = r;
    return () => {
      try {
        r.stop();
      } catch {
        // noop
      }
    };
  }, []);

  const toggleVoice = () => {
    const rec = recRef.current;
    if (!rec) return;
    if (listening) {
      rec.stop();
      setListening(false);
      setVoiceTranscript('');
    } else {
      setVoiceTranscript('');
      rec.start();
      setListening(true);
    }
  };

  const isOpen = displayMode !== 'closed';
  const isFullscreen = displayMode === 'fullscreen';

  return (
    <>
      {/* Floating Ask AI Assistant Launcher (hidden only in full-screen mode) */}
      {!isFullscreen && (
        <div className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-50">
          <button
            type="button"
            onClick={() =>
              setDisplayMode((prev) => (prev === 'closed' ? 'compact' : 'closed'))
            }
            aria-label={isOpen ? 'Close NMIT AI Assistant' : 'Ask AI Assistant'}
            className="group relative inline-flex items-center gap-2.5 pl-4 pr-3.5 py-3 rounded-full text-white font-semibold text-sm
              bg-gradient-to-r from-[#521DC4] via-[#7138E8] to-[#8B5CF6]
              shadow-[0_14px_32px_-8px_rgba(113,56,232,0.6)]
              hover:shadow-[0_18px_38px_-6px_rgba(113,56,232,0.75)]
              hover:scale-[1.03] active:scale-[0.97] transition-all duration-200"
          >
            <Sparkles className="w-4 h-4 text-purple-100 shrink-0 group-hover:rotate-12 transition-transform" />
            <span className="hidden sm:inline whitespace-nowrap">Ask AI Assistant</span>
            <span className="sm:hidden whitespace-nowrap text-xs">Ask AI</span>
            <span className="w-8 h-8 rounded-full overflow-hidden bg-white/20 ring-2 ring-white/35 flex items-center justify-center shrink-0">
              {isOpen ? (
                <X className="w-4 h-4" />
              ) : (
                <img
                  src={chatbotAvatar}
                  alt="NMIT AI Assistant"
                  className="w-full h-full object-cover"
                />
              )}
            </span>
          </button>
        </div>
      )}

      {/* Compact & Full-Screen Chatbot Window (single mounted instance preserves conversation) */}
      {isOpen && (
        <section
          aria-label="NMIT AI Assistant"
          data-session-id={sessionId}
          className={
            isFullscreen
              ? 'fixed inset-0 w-screen h-screen z-[120] flex flex-col bg-main overflow-hidden animate-fade-in'
              : 'fixed bottom-20 right-4 sm:right-6 z-[95] w-[395px] h-[550px] max-w-[calc(100vw-24px)] max-h-[calc(100vh-108px)] flex flex-col bg-card rounded-[18px] shadow-2xl shadow-[#321078]/25 border border-main overflow-hidden animate-slide-up transition-all duration-200'
          }
        >
          {/* Header */}
          <header className="px-4 sm:px-5 py-3.5 bg-gradient-to-r from-[#321078] via-[#5B24C9] to-[#7138E8] text-white flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl overflow-hidden bg-[#DCE4FF] border border-white/25 flex items-center justify-center shrink-0">
                <img
                  src={chatbotAvatar}
                  alt="NMIT AI Assistant"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold leading-none truncate">NMIT AI Assistant</p>
                <p className="text-[11px] text-purple-100/90 mt-1 truncate">
                  Your intelligent admin assistant
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => setMessages([initialGreeting])}
                title="Clear conversation"
                aria-label="Clear conversation"
                className="p-1.5 rounded-lg text-purple-100 hover:text-white hover:bg-white/15 transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => setDisplayMode('closed')}
                title="Minimize"
                aria-label="Minimize chatbot"
                className="p-1.5 rounded-lg text-purple-100 hover:text-white hover:bg-white/15 transition-colors"
              >
                <Minus className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() =>
                  setDisplayMode(isFullscreen ? 'compact' : 'fullscreen')
                }
                title={isFullscreen ? 'Exit full screen' : 'Expand to full screen'}
                aria-label={
                  isFullscreen ? 'Return to compact mode' : 'Expand to full screen'
                }
                className="p-1.5 rounded-lg text-purple-100 hover:text-white hover:bg-white/15 transition-colors"
              >
                {isFullscreen ? (
                  <Minimize2 className="w-4 h-4" />
                ) : (
                  <Maximize2 className="w-4 h-4" />
                )}
              </button>

              <button
                type="button"
                onClick={() => setDisplayMode('closed')}
                title="Close"
                aria-label="Close chatbot"
                className="p-1.5 rounded-lg text-purple-100 hover:text-white hover:bg-white/15 transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </header>

          {/* Chat Message Area */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 bg-main/60 custom-scrollbar">
            <div className={`${isFullscreen ? 'max-w-4xl' : 'w-full'} mx-auto space-y-4`}>
              {messages.length <= 1 && !loading && (
                <div className="flex flex-wrap gap-1.5 pb-1">
                  {QUICK_PROMPTS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => handleSend(q)}
                      className="text-[11px] font-medium px-3 py-1.5 rounded-full bg-card text-[#321078] dark:text-purple-200 border border-main hover:border-[#7138E8] hover:bg-purple-50 dark:hover:bg-purple-950/40 transition-all text-left shadow-sm"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              )}

              {messages.map((m, i) => (
                <div
                  key={i}
                  className={`flex gap-2.5 animate-slide-up ${
                    m.role === 'user' ? 'flex-row-reverse' : ''
                  }`}
                >
                  {m.role === 'ai' ? (
                    <div className="w-7 h-7 rounded-full shrink-0 overflow-hidden bg-[#DCE4FF] border border-purple-200 dark:border-purple-800 mt-0.5">
                      <img src={chatbotAvatar} alt="AI" className="w-full h-full object-cover" />
                    </div>
                  ) : (
                    <div className="w-7 h-7 rounded-full shrink-0 flex items-center justify-center text-[10px] font-bold mt-0.5 bg-[#321078] text-white">
                      AD
                    </div>
                  )}

                  <div
                    className={`flex flex-col gap-1 ${
                      isFullscreen ? 'max-w-[78%]' : 'max-w-[82%]'
                    } ${m.role === 'user' ? 'items-end' : 'items-start'}`}
                  >
                    <div
                      className={`px-3.5 py-2.5 rounded-2xl text-sm shadow-sm ${
                        m.role === 'user'
                          ? 'bg-gradient-to-br from-[#7138E8] to-[#4E1BB8] text-white rounded-tr-sm'
                          : 'bg-card text-text-main border border-main rounded-tl-sm'
                      }`}
                    >
                      {m.role === 'ai' ? renderMarkdown(m.content) : m.content}
                    </div>

                    <div
                      className={`flex items-center gap-2 px-1 ${
                        m.role === 'user' ? 'flex-row-reverse' : ''
                      }`}
                    >
                      {m.timestamp && (
                        <span className="text-[10px] text-muted">{m.timestamp}</span>
                      )}
                      {m.role === 'ai' && (
                        <button
                          type="button"
                          onClick={() => speakText(m.content, i)}
                          title={speakingIdx === i ? 'Stop reading' : 'Read aloud'}
                          aria-label={speakingIdx === i ? 'Stop reading' : 'Read aloud'}
                          className={`p-0.5 rounded transition-colors ${
                            speakingIdx === i
                              ? 'text-[#7138E8]'
                              : 'text-muted hover:text-[#7138E8]'
                          }`}
                        >
                          <Volume2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}

              {/* Typing / Loading Indicator */}
              {loading && (
                <div className="flex gap-2.5 animate-fade-in">
                  <div className="w-7 h-7 rounded-full overflow-hidden bg-[#DCE4FF] border border-purple-200 dark:border-purple-800 shrink-0">
                    <img src={chatbotAvatar} alt="AI" className="w-full h-full object-cover" />
                  </div>
                  <div className="bg-card border border-main px-4 py-3 rounded-2xl rounded-tl-sm flex items-center gap-1.5 shadow-sm">
                    <span className="w-1.5 h-1.5 bg-[#7138E8] rounded-full dot-bounce" />
                    <span
                      className="w-1.5 h-1.5 bg-[#7138E8] rounded-full dot-bounce"
                      style={{ animationDelay: '0.2s' }}
                    />
                    <span
                      className="w-1.5 h-1.5 bg-[#7138E8] rounded-full dot-bounce"
                      style={{ animationDelay: '0.4s' }}
                    />
                  </div>
                </div>
              )}

              <div ref={endRef} />
            </div>
          </div>

          {/* Input Bar */}
          <div className="p-3 bg-card border-t border-main shrink-0">
            <div className={`${isFullscreen ? 'max-w-4xl' : 'w-full'} mx-auto relative`}>
              {listening && (
                <div className="mb-2 px-3 py-2 rounded-xl bg-[#321078] text-white text-xs flex items-center justify-between animate-fade-in">
                  <span className="truncate">
                    {voiceTranscript || 'Listening... speak your admin query'}
                  </span>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-purple-200 ml-2 shrink-0">
                    Live Mic
                  </span>
                </div>
              )}

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSend();
                }}
                className="flex items-center gap-2 bg-main border border-main rounded-2xl px-3 py-1.5 focus-within:border-[#7138E8] focus-within:ring-2 focus-within:ring-[#7138E8]/15 transition-all"
              >
                <input
                  ref={inputRef}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  placeholder="Ask an administrative query..."
                  aria-label="Ask NMIT AI Assistant"
                  className="flex-1 bg-transparent py-1.5 px-1 text-sm text-text-main placeholder:text-muted outline-none"
                />

                {voiceSupported && (
                  <button
                    type="button"
                    onClick={toggleVoice}
                    title={listening ? 'Stop voice input' : 'Voice input'}
                    aria-label={listening ? 'Stop voice input' : 'Voice input'}
                    className={`w-9 h-9 rounded-xl flex items-center justify-center transition-all shrink-0 ${
                      listening
                        ? 'bg-red-500 text-white shadow-md shadow-red-500/30'
                        : 'text-muted hover:text-[#7138E8] hover:bg-card'
                    }`}
                  >
                    {listening ? (
                      <Square className="w-3.5 h-3.5 fill-current" />
                    ) : (
                      <Mic className="w-4 h-4" />
                    )}
                  </button>
                )}

                <button
                  type="submit"
                  disabled={!input.trim() || loading}
                  aria-label="Send message"
                  className="w-9 h-9 rounded-xl bg-gradient-to-r from-[#7138E8] to-[#4E1BB8] hover:from-[#632AD8] hover:to-[#321078] disabled:opacity-40 text-white flex items-center justify-center transition-all active:scale-95 shrink-0 shadow-sm"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>
            </div>
          </div>
        </section>
      )}
    </>
  );
}
