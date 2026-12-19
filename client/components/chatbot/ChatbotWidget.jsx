'use client';

/**
 * Floating blood-donation assistant.
 *
 * Requirements covered here: responsive floating UI, open/close toggle,
 * user + assistant message bubbles, a loading indicator while a reply is
 * generated, and honest labelling — every assistant reply carries an
 * "AI assistant" or "Education mode" badge so the rule-based fallback is
 * clearly identified and never mistaken for AI.
 *
 * Talks only to our own API (CHATBOT_API). The AI provider key lives in the
 * server's env and never reaches this bundle.
 */
import { useEffect, useRef, useState } from 'react';
import Alert from '@/components/ui/Alert';
import { api } from '@/lib/api';
import { CHATBOT_API } from '@/lib/constants';

/** Static opening message — no badge (it is neither AI nor a fallback answer). */
const GREETING = {
  role: 'assistant',
  content:
    'Hi! I’m the LifeDrop blood donation assistant. Ask me about donor eligibility, preparing for a donation, the procedure, aftercare, or common questions.',
  mode: null,
};

/** Shown while the conversation is still just the greeting. */
const SUGGESTIONS = [
  'Am I eligible to donate?',
  'How do I prepare?',
  'What happens during donation?',
  'Tips for aftercare',
];

/** Newest messages kept per request (the server trims to its own limit too). */
const HISTORY_LIMIT = 12;

function ChatIcon({ className }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
      <path d="M8 10h.01M12 10h.01M16 10h.01" />
    </svg>
  );
}

function CloseIcon({ className }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className={className} aria-hidden="true">
      <path d="M18 6 6 18M6 6l12 12" />
    </svg>
  );
}

export default function ChatbotWidget() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState([GREETING]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const scrollRef = useRef(null);
  const inputRef = useRef(null);

  // Keep the newest message in view; focus the input when the panel opens.
  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [messages, loading, open]);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);

  // Escape closes the panel.
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  /** Ask the API for the next reply for `history` (shared by send + retry). */
  async function deliver(history) {
    setLoading(true);
    setError(null);
    try {
      const res = await api.post(CHATBOT_API, { messages: history.slice(-HISTORY_LIMIT) });
      setMessages([...history, { role: 'assistant', content: res.data.reply, mode: res.data.mode }]);
    } catch (err) {
      setError(err?.message || 'The assistant is unavailable right now — please try again.');
    } finally {
      setLoading(false);
    }
  }

  /** Send `text` (or the current input) as the next user message. */
  async function send(text) {
    const content = (text ?? input).trim();
    if (!content || loading) return;
    const history = [...messages, { role: 'user', content }];
    setMessages(history);
    setInput('');
    await deliver(history);
  }

  const onlyGreeting = messages.length === 1;

  return (
    <>
      {/* Floating action button */}
      <button
        type="button"
        data-testid="chatbot-toggle"
        aria-label={open ? 'Close blood donation assistant' : 'Open blood donation assistant'}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="fixed bottom-5 right-5 z-[60] flex h-14 w-14 items-center justify-center rounded-full bg-primary text-primary-content shadow-lg transition-transform hover:scale-105 focus:outline-none focus:ring-2 focus:ring-primary-content/60"
      >
        {open ? <CloseIcon className="h-6 w-6" /> : <ChatIcon className="h-6 w-6" />}
      </button>

      {open && (
        <section
          role="dialog"
          aria-label="Blood donation assistant"
          data-testid="chatbot-panel"
          className="fixed bottom-24 right-4 z-[60] flex h-[min(75vh,34rem)] w-[calc(100vw-2rem)] max-w-md flex-col overflow-hidden rounded-2xl border border-base-300 bg-base-100 shadow-2xl sm:right-5 sm:w-96"
        >
          {/* Header */}
          <header className="flex items-center gap-3 bg-primary px-4 py-3 text-primary-content">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary-content/25">
              <ChatIcon className="h-5 w-5" />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="truncate text-sm font-bold" data-testid="chatbot-title">
                Blood Donation Assistant
              </h2>
              <p className="truncate text-[11px] opacity-85">General education — not medical advice</p>
            </div>
            <button
              type="button"
              data-testid="chatbot-close"
              aria-label="Close assistant"
              onClick={() => setOpen(false)}
              className="btn btn-ghost btn-sm btn-circle text-primary-content"
            >
              <CloseIcon className="h-4 w-4" />
            </button>
          </header>

          {/* Conversation */}
          <div ref={scrollRef} data-testid="chatbot-messages" className="flex-1 space-y-3 overflow-y-auto px-3 py-4">
            {messages.map((message, i) => (
              <div key={`${message.role}-${i}`} className={`chat ${message.role === 'user' ? 'chat-end' : 'chat-start'}`}>
                <div
                  data-testid={message.role === 'user' ? 'chatbot-msg-user' : 'chatbot-msg-assistant'}
                  className={`chat-bubble whitespace-pre-line text-sm ${
                    message.role === 'user' ? 'bg-primary text-primary-content' : 'bg-base-200 text-base-content'
                  }`}
                >
                  {message.content}
                </div>
                {message.role === 'assistant' && message.mode && (
                  <div
                    className={`chat-footer mt-1 text-[10px] font-medium ${
                      message.mode === 'ai' ? 'text-primary' : 'text-base-content/60'
                    }`}
                    data-testid={message.mode === 'ai' ? 'chatbot-badge-ai' : 'chatbot-badge-fallback'}
                  >
                    {message.mode === 'ai' ? 'AI assistant' : 'Education mode · built-in guide'}
                  </div>
                )}
              </div>
            ))}

            {loading && (
              <div className="chat chat-start" data-testid="chatbot-loading">
                <div className="chat-bubble bg-base-200" aria-label="Assistant is typing">
                  <span className="loading loading-dots loading-sm" />
                </div>
              </div>
            )}

            {error && (
              <Alert tone="error" onDismiss={() => setError(null)}>
                <span>{error}</span>{' '}
                <button
                  type="button"
                  className="link link-error text-xs font-semibold"
                  disabled={loading}
                  onClick={() => deliver(messages)}
                >
                  Try again
                </button>
              </Alert>
            )}

            {onlyGreeting && !loading && (
              <div className="flex flex-wrap gap-2 pt-1" data-testid="chatbot-suggestions">
                {SUGGESTIONS.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    className="btn btn-outline btn-xs normal-case"
                    onClick={() => send(suggestion)}
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Composer */}
          <form
            className="border-t border-base-300 bg-base-100 px-3 py-3"
            onSubmit={(e) => {
              e.preventDefault();
              send();
            }}
          >
            <div className="flex items-end gap-2">
              <textarea
                ref={inputRef}
                rows={1}
                data-testid="chatbot-input"
                aria-label="Message the assistant"
                placeholder="Ask about blood donation…"
                className="textarea textarea-bordered max-h-24 min-h-[2.5rem] w-full resize-none text-sm"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    send();
                  }
                }}
              />
              <button
                type="submit"
                data-testid="chatbot-send"
                className="btn btn-primary btn-sm"
                disabled={loading || input.trim() === ''}
              >
                Send
              </button>
            </div>
          </form>

          {/* Standing disclaimer (requirement: always point at professionals) */}
          <p
            data-testid="chatbot-disclaimer"
            className="bg-base-200 px-4 py-2 text-center text-[10px] leading-snug text-base-content/70"
          >
            Educational information only — for personal medical advice, consult a qualified healthcare professional.
          </p>
        </section>
      )}
    </>
  );
}
