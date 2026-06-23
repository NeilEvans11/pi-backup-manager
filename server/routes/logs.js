import { Router } from 'express'
import db from '../db.js'

const router = Router()

// GET /api/logs — get logs with optional filtering
// Query params: range (1d|7d|30d|1y), pi_id, level
router.get('/', (req, res) => {
  const { range, pi_id, level } = req.query

  let whereClauses = []
  let params = []

  // Time range filter
  if (range) {
    const rangeMap = {
      '1d': '-1 day',
      '7d': '-7 days',
      '30d': '-30 days',
      '1y': '-1 year'
    }
    const offset = rangeMap[range]
    if (offset) {
      whereClauses.push(`created_at >= datetime('now', ?)`)
      params.push(offset)
    }
  }

  // Pi filter
  if (pi_id) {
    whereClauses.push('pi_id = ?')
    params.push(pi_id)
  }

  // Level filter
  if (level) {
    whereClauses.push('level = ?')
    params.push(level)
  }

  const whereSQL = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : ''

  const logs = db.prepare(`
    SELECT l.*, p.name AS pi_name
    FROM logs l
    LEFT JOIN pis p ON p.id = l.pi_id
    ${whereSQL}
    ORDER BY l.created_at DESC
    LIMIT 1000
  `).all(...params)

  res.json(logs)
})

// DELETE /api/logs/cleanup — purge logs older than given range
router.delete('/cleanup', (req, res) => {
  const { range } = req.query

  if (!range || !['1d', '7d', '30d', '1y'].includes(range)) {
    return res.status(400).json({ error: 'range must be 1d, 7d, 30d, or 1y' })
  }

  const rangeMap = {
    '1d': '-1 day',
    '7d': '-7 days',
    '30d': '-30 days',
    '1y': '-1 year'
  }

  const result = db.prepare(`
    DELETE FROM logs WHERE created_at < datetime('now', ?)
  `).run(rangeMap[range])

  res.json({ message: `Purged ${result.changes} log entries older than ${range}` })
})

export default router