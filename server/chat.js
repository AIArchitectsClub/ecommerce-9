import { Router } from 'express'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { query } from '@anthropic-ai/claude-agent-sdk'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const r = Router()

// Runs the project's customer-support-agent (.claude/agents) through the local Claude Code install.
// Local-only: this spawns an agent on the host machine, so it is off in production.
r.post('/chat', async (req, res, next) => {
  if (process.env.NODE_ENV === 'production' && process.env.ENABLE_CHAT !== 'true')
    return res.status(503).json({ error: 'Chat is disabled on this deployment' })
  const message = typeof req.body?.message === 'string' ? req.body.message.trim() : ''
  if (!message || message.length > 500) return res.status(400).json({ error: 'Message must be 1-500 characters' })
  try {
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
    res.json({ answer: answer.trim() || "I don't know." })
  } catch (e) { next(e) }
})

export default r
