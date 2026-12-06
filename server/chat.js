import { Router } from 'express'
import crypto from 'node:crypto'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { query } from '@anthropic-ai/claude-agent-sdk'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const r = Router()

// Two modes, one codebase:
//  - AGENT_URL set (Render): /api/chat forwards the question to the laptop through the ngrok tunnel.
//  - AGENT_URL unset (laptop): /api/chat runs the agent directly, and /api/agent/chat
//    (guarded by AGENT_SECRET) lets the remote copy of this app call it.
const AGENT_URL = process.env.AGENT_URL?.replace(/\/$/, '')
const SECRET = process.env.AGENT_SECRET || ''

// Runs the project's customer-support-agent (.claude/agents) through the local Claude Code install.
async function runAgent(message) {
  let answer = ''
  for await (const m of query({
    prompt: message,
    options: {
      cwd: root,
      agent: 'customer-support-agent',
      settingSources: ['project'],
      tools: ['Read'],
      allowedTools: ['Read'],
      permissionMode: 'dontAsk',
      maxTurns: 6,
    },
  })) {
    if (m.type === 'result') {
      if (m.subtype !== 'success') throw new Error(`Agent failed: ${m.subtype}`)
      answer = m.result
    }
  }
  return answer.trim() || "I don't know."
}

const validMessage = (b) => {
  const m = typeof b?.message === 'string' ? b.message.trim() : ''
  return m && m.length <= 500 ? m : null
}
const secretOk = (given) => {
  const a = Buffer.from(String(given || '')), b = Buffer.from(SECRET)
  return SECRET.length >= 16 && a.length === b.length && crypto.timingSafeEqual(a, b)
}

r.post('/chat', async (req, res, next) => {
  const message = validMessage(req.body)
  if (!message) return res.status(400).json({ error: 'Message must be 1-500 characters' })
  try {
    if (AGENT_URL) {
      let up
      try {
        up = await fetch(`${AGENT_URL}/api/agent/chat`, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            'x-client-id': req.clientId,
            'x-agent-secret': SECRET,
            'ngrok-skip-browser-warning': '1', // skip ngrok's browser interstitial for API calls
          },
          body: JSON.stringify({ message }),
          signal: AbortSignal.timeout(90_000),
        })
      } catch { return res.status(503).json({ error: 'Support is offline right now. Please try again later.' }) }
      if (!up.ok) return res.status(503).json({ error: 'Support is offline right now. Please try again later.' })
      return res.json({ answer: (await up.json()).answer })
    }
    if (process.env.NODE_ENV === 'production' && process.env.ENABLE_CHAT !== 'true')
      return res.status(503).json({ error: 'Chat is disabled on this deployment' })
    res.json({ answer: await runAgent(message) })
  } catch (e) { next(e) }
})

// Called by the Render copy of this app through the tunnel. Only exists on the machine that runs the agent.
r.post('/agent/chat', async (req, res, next) => {
  if (AGENT_URL || !SECRET) return res.status(404).json({ error: 'Not found' })
  if (!secretOk(req.get('x-agent-secret'))) return res.status(401).json({ error: 'Unauthorized' })
  const message = validMessage(req.body)
  if (!message) return res.status(400).json({ error: 'Message must be 1-500 characters' })
  try { res.json({ answer: await runAgent(message) }) } catch (e) { next(e) }
})

export default r
