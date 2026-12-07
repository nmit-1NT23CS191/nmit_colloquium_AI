import React, { useState, useEffect, useRef, useCallback } from 'react';
import Voice from './Voice';

// ── Lightweight markdown renderer ────────────────────────────
function renderInline(line) {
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
          className="text-violet-600 font-semibold hover:underline inline-flex items-center gap-1"
        >
          {match[1].replace(/\*\*/g, '')}
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="inline opacity-70 shrink-0"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>
        </a>
      );
    } else if (match[3] !== undefined) {
      parts.push(<strong key={match.index}>{match[3]}</strong>);
    } else if (match[4] !== undefined) {
      parts.push(<em key={match.index}>{match[4]}</em>);
    } else if (match[5] !== undefined) {
      parts.push(<code key={match.index} className="px-1.5 py-0.5 rounded text-xs bg-violet-500/10 text-violet-700 font-mono">{match[5]}</code>);
    }
    last = regex.lastIndex;
  }
  if (last < line.length) parts.push(line.slice(last));
  return parts;
}

function renderMarkdown(text) {
  if (!text) return null;
  return text.split('\n').map((line, li) => {
    const trimmed = line.trim();
    if (trimmed === '---') {
      return <hr key={li} className="my-2.5 border-slate-200" />;
    }
    const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      return (
        <div key={li} className="font-bold text-slate-900 text-sm pb-1 mb-1.5 border-b border-violet-100">
          {renderInline(headingMatch[2])}
        </div>
      );
    }
    const parts = renderInline(line);
    return (
      <span key={li} className="block leading-relaxed">
        {parts.length > 0 ? parts : '\u00A0'}
      </span>
    );
  });
}

const SUGGESTIONS = [
  'What are the upcoming events?',
  'Show me current events',
  'Which events are happening this week?',
  'Who is speaking this month?',
];

function getOrCreateSessionId() {
  try {
    const existing = sessionStorage.getItem('nmit_chat_session_id');
    if (existing) return existing;
    const created = `sess_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    sessionStorage.setItem('nmit_chat_session_id', created);
    return created;
  } catch {
    return `sess_${Date.now()}`;
  }
}

export default function Chat({ user, standalone = false, voiceEnabled = true }) {
  // Display mode: 'closed' (launcher only) | 'compact' (380x550) | 'fullscreen' (100vw x 100vh)
  // Keeping a single mounted instance ensures switching modes NEVER resets conversation or session.
  const [displayMode, setDisplayMode] = useState(standalone ? 'fullscreen' : 'closed');
  const [sessionId] = useState(() => getOrCreateSessionId());

  const [input, setInput] = useState('');
  const [messages, setMessages] = useState([
    {
      role: 'assistant',
      text: "Hello! How can I help you today? Ask me about upcoming events, speakers, venues, schedules, or departments at NMIT.",
      timestamp: now(),
    },
  ]);
  const [loading, setLoading] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const bottomRef = useRef(null);
  const inputRef = useRef(null);
  const voicesRef = useRef([]);

  // Pre-load voices (Chrome is async)
  useEffect(() => {
    const load = () => { voicesRef.current = window.speechSynthesis?.getVoices() || []; };
    load();
    window.speechSynthesis?.addEventListener('voiceschanged', load);
    return () => window.speechSynthesis?.removeEventListener('voiceschanged', load);
  }, []);

  function now() {
    return new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  }

  useEffect(() => {
    if (displayMode !== 'closed') {
      bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, loading, displayMode]);

  useEffect(() => {
    if (displayMode !== 'closed') {
      const timer = setTimeout(() => inputRef.current?.focus(), 120);
      return () => clearTimeout(timer);
    }
  }, [displayMode]);

  // ── Text-to-Speech ──────────────────────────────────────────
  const speak = useCallback((text) => {
    if (!window.speechSynthesis) return;
    window.speechSynthesis.cancel();

    const clean = text.replace(/[#*`_~>[\]()]/g, '').replace(/👋|🎤|📅|⏰/g, '').trim();
    if (!clean) return;

    const utterance = new SpeechSynthesisUtterance(clean);
    utterance.lang = 'en-US';
    utterance.rate = 0.95;
    utterance.pitch = 1.0;

    const voices = voicesRef.current.length
      ? voicesRef.current
      : window.speechSynthesis.getVoices();
    const preferred = voices.find(v =>
      (v.name.includes('Google') || v.name.includes('Microsoft') || v.name.includes('Samantha'))
      && v.lang.startsWith('en')
    ) || voices.find(v => v.lang.startsWith('en')) || voices[0];
    if (preferred) utterance.voice = preferred;

    utterance.onstart = () => setSpeaking(true);
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);

    window.speechSynthesis.speak(utterance);
  }, []);

  const stopSpeaking = () => {
    window.speechSynthesis?.cancel();
    setSpeaking(false);
  };

  // ── Ask AI (Existing /ask/ streaming endpoint preserved) ────
  const ask = async (text, viaVoice = false) => {
    const q = text.trim();
    if (!q || loading) return;
    const userMsg = { role: 'user', text: q, timestamp: now() };
    const updated = [...messages, userMsg];
    setMessages(updated);
    setInput('');
    setLoading(true);
    try {
      const headers = { 'Content-Type': 'application/json' };
      if (user?.token) {
        headers['Authorization'] = `Bearer ${user.token}`;
      }
      const response = await fetch('http://localhost:8000/ask/', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          question: q,
          history: messages.slice(-6).map(m => ({ role: m.role, content: m.text })),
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
          setMessages([...updated, { role: 'assistant', text: answerText, timestamp: now() }]);
          setLoading(false);
        } else {
          setMessages(prev => {
            const list = [...prev];
            if (list.length > 0) {
              list[list.length - 1] = {
                ...list[list.length - 1],
                text: answerText,
              };
            }
            return list;
          });
        }
      }

      if (!hasAddedPlaceholder) {
        setMessages([...updated, { role: 'assistant', text: answerText || 'No response received.', timestamp: now() }]);
        setLoading(false);
      }

      if (viaVoice) speak(answerText);
    } catch (err) {
      console.error(err);
      const errMsg = 'Sorry, something went wrong. Please try again.';
      setMessages([...updated, { role: 'assistant', text: errMsg, timestamp: now() }]);
      if (viaVoice) speak(errMsg);
      setLoading(false);
    } finally {
      inputRef.current?.focus();
    }
  };

  const isOpen = displayMode !== 'closed';
  const isFullscreen = displayMode === 'fullscreen';

  return (
    <>
      {/* ── A. Floating Chatbot Launcher (bottom-right, 24px margin) ── */}
      {!standalone && !isFullscreen && (
        <div className="fixed bottom-6 right-6 z-40">
          {!isOpen && (
            <span className="absolute inset-0 rounded-full bg-violet-500 pulse-ring pointer-events-none" />
          )}
          <button
            type="button"
            onClick={() => setDisplayMode((prev) => (prev === 'closed' ? 'compact' : 'closed'))}
            aria-label={isOpen ? 'Close NMIT AI Assistant' : 'Open NMIT AI Assistant'}
            title="NMIT AI Assistant"
            className="relative w-14 h-14 rounded-full bg-gradient-to-br from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 text-white shadow-xl shadow-violet-600/35 flex items-center justify-center hover:scale-105 active:scale-95 transition-all duration-200"
          >
            {isOpen ? (
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            ) : (
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                <circle cx="9" cy="10" r="1" fill="currentColor" />
                <circle cx="12" cy="10" r="1" fill="currentColor" />
                <circle cx="15" cy="10" r="1" fill="currentColor" />
              </svg>
            )}
          </button>
        </div>
      )}

      {/* ── B & C. Compact (380x550) & Full-Screen (100vw x 100vh) Window ── */}
      {isOpen && (
        <section
          aria-label="NMIT Assistant Chatbot"
          data-session-id={sessionId}
          className={
            isFullscreen
              ? 'fixed inset-0 w-screen h-screen z-[100] flex flex-col bg-[#f7f5ff] overflow-hidden animate-fade-in'
              : 'fixed bottom-24 right-4 sm:right-6 z-50 w-[380px] h-[550px] max-w-[calc(100vw-32px)] max-h-[calc(100vh-116px)] flex flex-col bg-[#f7f5ff] rounded-2xl shadow-2xl shadow-violet-950/20 border border-violet-200 overflow-hidden animate-slide-up'
          }
        >
          {/* ─ Purple Header ─ */}
          <header className="h-14 sm:h-16 bg-gradient-to-r from-violet-700 via-violet-600 to-indigo-600 text-white px-4 sm:px-5 flex items-center justify-between gap-2 shrink-0 shadow-sm">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 bg-white/15 backdrop-blur-xs rounded-xl flex items-center justify-center shrink-0 border border-white/20">
                <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                  <rect x="3" y="8" width="18" height="12" rx="4" />
                  <path d="M12 8V4" />
                  <circle cx="12" cy="3" r="1" fill="white" />
                  <circle cx="9" cy="13.5" r="1" fill="white" />
                  <circle cx="15" cy="13.5" r="1" fill="white" />
                  <path d="M9 17h6" />
                </svg>
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold leading-none truncate">NMIT Assistant</p>
                <div className="flex items-center gap-1.5 mt-1">
                  <span className="w-2 h-2 bg-emerald-400 rounded-full animate-pulse" />
                  <p className="text-[11px] text-violet-100 leading-none truncate">Online</p>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() =>
                  setMessages([
                    { role: 'assistant', text: 'Chat cleared! How can I help you today?', timestamp: now() },
                  ])
                }
                title="Clear conversation"
                className="px-2 py-1 text-[11px] font-semibold text-violet-100 hover:text-white hover:bg-white/15 rounded-lg transition-colors"
              >
                Clear
              </button>

              {!isFullscreen ? (
                <>
                  {/* Maximize to Full-Screen */}
                  <button
                    type="button"
                    onClick={() => setDisplayMode('fullscreen')}
                    aria-label="Maximize chatbot to full screen"
                    title="Full screen"
                    className="p-1.5 rounded-lg text-violet-100 hover:text-white hover:bg-white/15 transition-colors"
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="15 3 21 3 21 9" />
                      <polyline points="9 21 3 21 3 15" />
                      <line x1="21" y1="3" x2="14" y2="10" />
                      <line x1="3" y1="21" x2="10" y2="14" />
                    </svg>
                  </button>
                  {/* Minimize */}
                  <button
                    type="button"
                    onClick={() => setDisplayMode('closed')}
                    aria-label="Minimize chatbot"
                    title="Minimize"
                    className="p-1.5 rounded-lg text-violet-100 hover:text-white hover:bg-white/15 transition-colors"
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
                      <line x1="5" y1="12" x2="19" y2="12" />
                    </svg>
                  </button>
                </>
              ) : (
                !standalone && (
                  /* Restore to Compact Window */
                  <button
                    type="button"
                    onClick={() => setDisplayMode('compact')}
                    aria-label="Restore compact chatbot window"
                    title="Restore compact view"
                    className="p-1.5 rounded-lg text-violet-100 hover:text-white hover:bg-white/15 transition-colors"
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="4 14 10 14 10 20" />
                      <polyline points="20 10 14 10 14 4" />
                      <line x1="14" y1="10" x2="21" y2="3" />
                      <line x1="3" y1="21" x2="10" y2="14" />
                    </svg>
                  </button>
                )
              )}

              {!standalone && (
                <button
                  type="button"
                  onClick={() => setDisplayMode('closed')}
                  aria-label="Close chatbot"
                  title="Close"
                  className="p-1.5 rounded-lg text-violet-100 hover:text-white hover:bg-white/15 transition-colors"
                >
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
                    <path d="M18 6 6 18M6 6l12 12" />
                  </svg>
                </button>
              )}
            </div>
          </header>

          {/* ─ Messages Stream ─ */}
          <main className="flex-1 overflow-y-auto custom-scrollbar px-3.5 sm:px-5 py-4 space-y-4">
            <div className={`${isFullscreen ? 'max-w-4xl' : 'w-full'} mx-auto space-y-4`}>
              {/* Suggestions (only at start) */}
              {messages.length === 1 && (
                <div className="flex flex-wrap gap-1.5 pb-1">
                  {SUGGESTIONS.map((s, i) => (
                    <button
                      key={i}
                      type="button"
                      onClick={() => ask(s)}
                      className="px-3 py-1.5 bg-white border border-violet-200 rounded-full text-xs font-medium text-slate-700 hover:border-violet-400 hover:text-violet-700 hover:bg-violet-50 transition-all text-left shadow-xs"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              )}

              {messages.map((m, i) => (
                <div key={i} className={`flex gap-2.5 animate-slide-up ${m.role === 'user' ? 'flex-row-reverse' : ''}`}>
                  {/* Avatar */}
                  <div className={`w-7 h-7 sm:w-8 sm:h-8 rounded-full shrink-0 flex items-center justify-center text-[11px] font-bold mt-0.5 ${
                    m.role === 'assistant' ? 'bg-violet-100 text-violet-700 border border-violet-200' : 'bg-slate-800 text-white'
                  }`}>
                    {m.role === 'assistant' ? 'AI' : (user?.full_name?.[0]?.toUpperCase() || 'U')}
                  </div>

                  {/* Bubble + timestamp + TTS button */}
                  <div className={`flex flex-col gap-1 ${isFullscreen ? 'max-w-[78%]' : 'max-w-[82%]'} ${m.role === 'user' ? 'items-end' : 'items-start'}`}>
                    <div className={m.role === 'user' ? 'chat-bubble-user' : 'chat-bubble-ai'}>
                      {m.role === 'assistant' ? renderMarkdown(m.text) : m.text}
                    </div>
                    <div className={`flex items-center gap-2 px-1 ${m.role === 'user' ? 'flex-row-reverse' : ''}`}>
                      <span className="text-[10px] text-slate-400">{m.timestamp}</span>
                      {m.role === 'assistant' && (
                        <button
                          type="button"
                          onClick={() => speaking ? stopSpeaking() : speak(m.text)}
                          title={speaking ? 'Stop speaking' : 'Read aloud'}
                          className="w-5 h-5 flex items-center justify-center text-slate-400 hover:text-violet-600 transition-colors"
                        >
                          {speaking ? (
                            <span className="flex items-end gap-px h-3">
                              <span className="w-0.5 bg-violet-500 rounded-full dot-bounce" style={{ height: '40%' }} />
                              <span className="w-0.5 bg-violet-500 rounded-full dot-bounce-1" style={{ height: '80%' }} />
                              <span className="w-0.5 bg-violet-500 rounded-full dot-bounce-2" style={{ height: '60%' }} />
                              <span className="w-0.5 bg-violet-500 rounded-full dot-bounce" style={{ height: '90%' }} />
                            </span>
                          ) : (
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                              <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                              <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                              <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
                            </svg>
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}

              {/* Typing indicator */}
              {loading && (
                <div className="flex gap-2.5 animate-fade-in">
                  <div className="w-7 h-7 sm:w-8 sm:h-8 bg-violet-100 text-violet-700 border border-violet-200 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0">
                    AI
                  </div>
                  <div className="chat-bubble-ai flex items-center gap-1 py-3.5">
                    <span className="w-1.5 h-1.5 bg-violet-400 rounded-full dot-bounce" />
                    <span className="w-1.5 h-1.5 bg-violet-400 rounded-full dot-bounce-1" />
                    <span className="w-1.5 h-1.5 bg-violet-400 rounded-full dot-bounce-2" />
                  </div>
                </div>
              )}

              <div ref={bottomRef} />
            </div>
          </main>

          {/* ─ Input Bar ─ */}
          <footer className="bg-white border-t border-violet-100 px-3 sm:px-4 py-2.5 shrink-0">
            <div className={`${isFullscreen ? 'max-w-4xl' : 'w-full'} mx-auto`}>
              <div className="flex items-end gap-2 bg-violet-50/50 border border-violet-200/80 rounded-2xl px-3 py-1.5 focus-within:border-violet-400 focus-within:bg-white focus-within:ring-2 focus-within:ring-violet-500/15 transition-all">
                <textarea
                  ref={inputRef}
                  rows={1}
                  className="flex-1 bg-transparent text-sm text-slate-800 placeholder:text-slate-400 outline-none resize-none py-1.5 max-h-24 leading-relaxed"
                  placeholder="Type your message..."
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      ask(input);
                    }
                  }}
                />
                <div className="flex items-center gap-1 pb-0.5 shrink-0">
                  {voiceEnabled && <Voice onResult={(text) => ask(text, true)} />}
                  <button
                    type="button"
                    onClick={() => ask(input)}
                    disabled={!input.trim() || loading}
                    aria-label="Send message"
                    className="w-9 h-9 bg-violet-600 hover:bg-violet-700 disabled:bg-slate-200 disabled:text-slate-400 text-white rounded-xl flex items-center justify-center transition-all active:scale-95 shadow-sm shadow-violet-600/20"
                  >
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                      <line x1="22" y1="2" x2="11" y2="13" />
                      <polygon points="22 2 15 22 11 13 2 9 22 2" />
                    </svg>
                  </button>
                </div>
              </div>
            </div>
          </footer>
        </section>
      )}
    </>
  );
}
