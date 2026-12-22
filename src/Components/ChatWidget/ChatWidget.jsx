import React, { useEffect, useRef, useState } from 'react'
import './ChatWidget.css'

const GREETING = {
  role: 'assistant',
  content:
    "Hi! I'm the Melting Bites assistant 🍰 Ask me about flavors, prices or allergens, or tell me what you'd like to order.",
}

const SUGGESTIONS = ['What are your best sellers?', 'Do you have eggless cakes?', 'I want to order a cake']

const ChatWidget = () => {
  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState([GREETING])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const endRef = useRef(null)
  const inputRef = useRef(null)

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, loading])

  useEffect(() => {
    if (open) inputRef.current?.focus()
  }, [open])

  const send = async (text) => {
    const content = (text ?? input).trim()
    if (!content || loading) return
    const next = [...messages, { role: 'user', content }]
    setMessages(next)
    setInput('')
    setLoading(true)
    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: next.filter((m) => !m.error) }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || !data.reply) throw new Error(data.error || 'Something went wrong.')
      setMessages((m) => [...m, { role: 'assistant', content: data.reply }])
    } catch (err) {
      setMessages((m) => [
        ...m,
        { role: 'assistant', error: true, content: err.message || 'Sorry, I could not reach the assistant. Please try again.' },
      ])
    } finally {
      setLoading(false)
    }
  }

  const onSubmit = (e) => {
    e.preventDefault()
    send()
  }

  return (
    <div className="mb-chat">
      {open && (
        <div className="mb-chat-panel" role="dialog" aria-label="Melting Bites assistant">
          <div className="mb-chat-header">
            <span>Melting Bites</span>
            <button className="mb-chat-close" onClick={() => setOpen(false)} aria-label="Close chat">
              ×
            </button>
          </div>

          <div className="mb-chat-messages" aria-live="polite">
            {messages.map((m, i) => (
              <div key={i} className={`mb-msg mb-msg-${m.role}${m.error ? ' mb-msg-error' : ''}`}>
                {m.content}
              </div>
            ))}
            {messages.length === 1 && !loading && (
              <div className="mb-chat-suggestions">
                {SUGGESTIONS.map((s) => (
                  <button key={s} onClick={() => send(s)}>
                    {s}
                  </button>
                ))}
              </div>
            )}
            {loading && <div className="mb-msg mb-msg-assistant mb-typing">Typing…</div>}
            <div ref={endRef} />
          </div>

          <form className="mb-chat-input" onSubmit={onSubmit}>
            <input
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Type your message…"
              maxLength={2000}
              aria-label="Message"
            />
            <button type="submit" disabled={loading || !input.trim()}>
              Send
            </button>
          </form>
        </div>
      )}

      <button className="mb-chat-launcher" onClick={() => setOpen((o) => !o)} aria-label={open ? 'Close chat' : 'Chat with us'}>
        {open ? '×' : '💬 Chat with us'}
      </button>
    </div>
  )
}

export default ChatWidget
