import { useState, useRef, useEffect } from 'react'
import { api } from '../lib/api'

export default function ChatWidget() {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [text, setText] = useState('')
  const [msgs, setMsgs] = useState([{ role: 'bot', text: 'Hi! Ask me about shipping, returns, discounts, store hours and more.' }])
  const end = useRef(null)
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }) }, [msgs, busy, open])

  async function send(e) {
    e.preventDefault()
    const message = text.trim()
    if (!message || busy) return
    setText('')
    setMsgs((m) => [...m, { role: 'me', text: message }])
    setBusy(true)
    try {
      const { answer } = await api('/chat', { method: 'POST', body: { message } })
      setMsgs((m) => [...m, { role: 'bot', text: answer }])
    } catch (err) {
      setMsgs((m) => [...m, { role: 'bot', text: 'Sorry, something went wrong. Please try again.', err: true }])
    } finally { setBusy(false) }
  }

  if (!open) return <button className="chat-fab" onClick={() => setOpen(true)} aria-label="Open chat">💬</button>
  return (
    <section className="chat" aria-label="Customer support chat">
      <header><b>Customer Support</b><button onClick={() => setOpen(false)} aria-label="Close chat">✕</button></header>
      <div className="chat-body">
        {msgs.map((m, i) => <p key={i} className={`msg ${m.role}${m.err ? ' err' : ''}`}>{m.text}</p>)}
        {busy && <p className="msg bot">Typing…</p>}
        <div ref={end} />
      </div>
      <form onSubmit={send}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Type your question…" maxLength={500} />
        <button className="btn sm" disabled={busy || !text.trim()}>Send</button>
      </form>
    </section>
  )
}
