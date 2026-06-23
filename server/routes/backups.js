import { Router } from 'express'
import { unlinkSync } from 'node:fs'
import db from '../db.js'

const router = Router()

// GET /api/backups — list ALL backups across all Pis (newest first)
// Query params: page, limit, pi_id, status, search
router.get('/', (req, res) => {
  const page = Math.max(1, parseInt(req.query.page) || 1)
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 20))
  const offset = (page - 1) * limit
  const { pi_id, status, search } = req.query

  let whereClauses = []
  let params = []

  if (pi_id) {
    whereClauses.push('b.pi_id = ?')
    params.push(pi_id)
  }
  if (status) {
    whereClauses.push('b.status = ?')
    params.push(status)
  }
  if (search) {
    whereClauses.push('b.filename LIKE ?')
    params.push(`%${search}%`)
  }

  const whereSQL = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : ''

  // Get total count
  const countResult = db.prepare(`
    SELECT COUNT(*) as total FROM backups b
    JOIN pis p ON p.id = b.pi_id
    ${whereSQL}
  `).get(...params)

  const total = countResult.total
  const totalPages = Math.ceil(total / limit)

  // Get paginated results
  const backups = db.prepare(`
    SELECT b.*, p.name AS pi_name FROM backups b
    JOIN pis p ON p.id = b.pi_id
    ${whereSQL}
    ORDER BY b.started_at DESC
    LIMIT ? OFFSET ?
  `).all(...params, limit, offset)

  res.json({
    data: backups,
    pagination: {
      page,
      limit,
      total,
      totalPages,
      hasNext: page < totalPages,
      hasPrev: page > 1
    }
  })
})

// GET /api/backups/:id — get single backup
router.get('/:id', (req, res) => {
  const backup = db.prepare(`
    SELECT b.*, p.name AS pi_name FROM backups b
    JOIN pis p ON p.id = b.pi_id
    WHERE b.id = ?
  `).get(req.params.id)

  if (!backup) return res.status(404).json({ error: 'Backup not found' })
  res.json(backup)
})

// DELETE /api/backups/:id — delete a backup (file + record)
router.delete('/:id', (req, res) => {
  const backup = db.prepare('SELECT * FROM backups WHERE id = ?').get(req.params.id)
  if (!backup) return res.status(404).json({ error: 'Backup not found' })

  // Delete the file
  try { unlinkSync(backup.filepath) } catch {}

  // Delete the record
  db.prepare('DELETE FROM backups WHERE id = ?').run(backup.id)

  res.json({ message: 'Backup deleted', id: backup.id })
})

export default router