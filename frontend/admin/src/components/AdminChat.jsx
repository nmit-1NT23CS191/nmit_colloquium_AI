import React, { useState, useRef, useEffect } from 'react';
import { getAuthHeaders } from '../utils/authHeaders';

const QUICK_PROMPTS = [
  'Which department has the most events?',
  'Summary of all events',
  'List uploaded files',
  'Who are all the speakers?',
];
const renderInline = (line) => {
  const parts = [];
  const regex = /\[(.+?)\]\((https?:\/\/[^\)]+)\)|\*\*(.+?)\*\*|\*(.+?)\*|`([^`]+)`/g;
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
          className="text-indigo-600 dark:text-indigo-400 font-semibold hover:underline inline-flex items-center gap-1"
        >
          {match[1].replace(/\*\*/g, '')}
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="inline opacity-70 shrink-0"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>
        </a>
      );
    } else if (match[3] !== undefined) {
      parts.push(<strong key={match.index} className="font-semibold text-slate-900 dark:text-white">{match[3]}</strong>);
    } else if (match[4] !== undefined) {
      parts.push(<em key={match.index}>{match[4]}</em>);
    } else if (match[5] !== undefined) {
      parts.push(<code key={match.index} className="px-1.5 py-0.5 rounded text-[11px] bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 font-mono">{match[5]}</code>);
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
      return <hr key={li} className="my-2.5 border-slate-200 dark:border-slate-700/70" />;
    }
    const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      return (
        <div key={li} className="font-bold text-slate-900 dark:text-white text-[13px] tracking-tight pb-1 mb-1.5 border-b border-slate-200/80 dark:border-slate-700/60">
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
          <span className="text-indigo-500 font-bold select-none mt-[1px]">•</span>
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

export default function AdminChat({ auth }) {
  const isSuperAdmin = auth?.role === 'super-admin';
  const roleLabel = isSuperAdmin ? 'Super-Admin' : 'Admin';
  const contextPrefix = isSuperAdmin ? '[SUPER-ADMIN CONTEXT]' : '[ADMIN CONTEXT]';

  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState([
    {
      role: 'ai',
      content: `Hello ${roleLabel}! 👋 I can help you with uploaded events, department analytics, speakers, files, and any notice details. Ask me something like "Which department has the most events?"`
    }
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const endRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const handleSend = async (customText = null) => {
    const queryText = (customText !== null ? customText : input).trim();
    if (!queryText || loading) return;

    const userMsg = { role: 'user', content: queryText };
    const historyPayload = messages.slice(-5).map(m => ({ role: m.role, text: m.content }));
    setMessages(prev => [...prev, userMsg]);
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
      let answerText = "";

      let hasAddedPlaceholder = false;

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        const chunk = decoder.decode(value, { stream: true });
        answerText += chunk;

        if (!hasAddedPlaceholder) {
          hasAddedPlaceholder = true;
          setMessages(prev => [...prev, { role: 'ai', content: answerText }]);
          setLoading(false);
        } else {
          setMessages(prev => {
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
    } catch (e) {
      console.error(e);
      setMessages(prev => [...prev, { role: 'ai', content: "Sorry, I couldn't process that query right now." }]);
      setLoading(false);
    }
  };

  return (
    <div className="fixed bottom-6 right-6 z-[100] flex flex-col items-end">
      {isOpen && (
        <div className="mb-4 w-80 sm:w-96 h-[500px] bg-white dark:bg-[#11141B] rounded-2xl shadow-2xl border border-slate-100 dark:border-slate-800 flex flex-col overflow-hidden animate-in fade-in slide-in-from-bottom-5 duration-300">
          {/* Header */}
          <div className="p-4 bg-indigo-600 text-white flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 bg-white/20 rounded-lg flex items-center justify-center">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
              </div>
              <div>
                <p className="text-sm font-bold leading-none">Admin Assistant</p>
                <p className="text-[10px] text-indigo-100 mt-0.5">Powered by AI</p>
              </div>
            </div>
            <button onClick={() => setIsOpen(false)} className="hover:bg-white/10 p-1.5 rounded-lg transition-colors">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-4 space-y-4 custom-scrollbar">
            {messages.map((m, i) => (
              <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[85%] p-3 rounded-2xl text-sm ${
                  m.role === 'user' 
                  ? 'bg-indigo-600 text-white rounded-br-none' 
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 rounded-bl-none'
                }`}>
                  {m.role === 'ai' ? renderMarkdown(m.content) : m.content}
                </div>
              </div>
            ))}
            {loading && (
              <div className="flex justify-start">
                <div className="bg-slate-100 dark:bg-slate-800 p-3 rounded-2xl rounded-bl-none flex gap-1">
                  <div className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce" />
                  <div className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce [animation-delay:0.2s]" />
                  <div className="w-1.5 h-1.5 bg-slate-400 rounded-full animate-bounce [animation-delay:0.4s]" />
                </div>
              </div>
            )}
            {messages.length === 1 && !loading && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {QUICK_PROMPTS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => handleSend(q)}
                    className="text-[11px] font-medium px-2.5 py-1 rounded-full bg-indigo-50 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-500/20 border border-indigo-200/60 dark:border-indigo-500/20 transition-colors text-left"
                  >
                    {q}
                  </button>
                ))}
              </div>
            )}
            <div ref={endRef} />
          </div>

          {/* Input */}
          <div className="p-3 border-t border-slate-100 dark:border-slate-800">
            <form onSubmit={(e) => { e.preventDefault(); handleSend(); }} className="flex gap-2">
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask administrative query..."
                className="flex-1 bg-slate-50 dark:bg-slate-900 border-none rounded-xl px-4 py-2 text-sm focus:ring-2 focus:ring-indigo-500/20 text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
              />
              <button className="p-2 bg-indigo-600 text-white rounded-xl hover:bg-indigo-700 transition-colors">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><line x1="22" y1="2" x2="11" y2="13"/><polyline points="22 2 15 22 11 13 2 9 22 2"/></svg>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Bubble */}
      <button 
        onClick={() => setIsOpen(!isOpen)}
        className="w-14 h-14 bg-indigo-600 text-white rounded-full shadow-2xl flex items-center justify-center hover:scale-110 active:scale-95 transition-all duration-200 group"
      >
        <svg className={`transition-transform duration-300 ${isOpen ? 'rotate-90' : ''}`} width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
          {isOpen ? (
            <path d="M18 6 6 18M6 6l12 12"/>
          ) : (
            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
          )}
        </svg>
        {!isOpen && (
          <span className="absolute -top-1 -right-1 w-4 h-4 bg-red-500 border-2 border-white rounded-full" />
        )}
      </button>
    </div>
  );
}
