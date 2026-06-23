import express from 'express'
import cors from 'cors'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'
import { existsSync } from 'node:fs'

import db from './db.js'
import { startScheduler, stopScheduler } from './utils/scheduler.js'
import pisRouter from './routes/pis.js'
import backupsRouter from './routes/backups.js'
import logsRouter from './routes/logs.js'
import statsRouter from './routes/stats.js'

const __dirname = dirname(fileURLToPath(import.meta.url))
const PORT = process.env.PORT || 7655

const app = express()

// ── Middleware ────────────────────────────────────────────────────────────────
app.use(cors())
app.use(express.json())

// ── API Routes ───────────────────────────────────────────────────────────────
app.use('/api/pis', pisRouter)
app.use('/api/backups', backupsRouter)
app.use('/api/logs', logsRouter)
app.use('/api/stats', statsRouter)

// ── Health check ─────────────────────────────────────────────────────────────
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    uptime: process.uptime(),
    pis: db.prepare('SELECT COUNT(*) as count FROM pis').get().count,
    backups: db.prepare('SELECT COUNT(*) as count FROM backups').get().count
  })
})

// ── Serve static frontend in production ──────────────────────────────────────
if (process.env.NODE_ENV === 'production') {
  const distPath = join(__dirname, '..', 'dist')
  if (existsSync(distPath)) {
    app.use(express.static(distPath))
    app.get('*', (req, res) => {
      res.sendFile(join(distPath, 'index.html'))
    })
  }
}

// ── Start ────────────────────────────────────────────────────────────────────
app.listen(PORT, '0.0.0.0', () => {
  console.log(`\n  🥧 Pi Backup Manager running at http://0.0.0.0:${PORT}`)
  console.log(`  Access from other devices: http://<this-machine-ip>:${PORT}`)
  console.log(`  ─────────────────────────────────────────────`)

  // Start scheduled backup jobs
  startScheduler()

  console.log(`\n  Add a Pi at http://localhost:${PORT} to get started\n`)
})

// ── Graceful shutdown ────────────────────────────────────────────────────────
process.on('SIGINT', () => {
  console.log('\n[server] Shutting down...')
  stopScheduler()
  db.close()
  process.exit(0)
})

process.on('SIGTERM', () => {
  console.log('\n[server] Shutting down...')
  stopScheduler()
  db.close()
  process.exit(0)
})