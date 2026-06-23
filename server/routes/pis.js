import { Router } from 'express'
import db from '../db.js'
import { runBackup } from '../utils/backup.js'
import { registerPiSchedule, unregisterPiSchedule } from '../utils/scheduler.js'

const router = Router()

// GET /api/pis — list all Pis
router.get('/', (req, res) => {
  const pis = db.prepare('SELECT * FROM pis ORDER BY name ASC').all()
  res.json(pis)
})

// GET /api/pis/:id — get single Pi
router.get('/:id', (req, res) => {
  const pi = db.prepare('SELECT * FROM pis WHERE id = ?').get(req.params.id)
  if (!pi) return res.status(404).json({ error: 'Pi not found' })
  res.json(pi)
})

// POST /api/pis — create a new Pi
router.post('/', (req, res) => {
  const { name, host, ssh_port, ssh_user, ssh_key_path, ssh_password, device_path, target_dir, retention_count, schedule_cron } = req.body

  if (!name || !host || !target_dir) {
    return res.status(400).json({ error: 'name, host, and target_dir are required' })
  }

  try {
    const stmt = db.prepare(`
      INSERT INTO pis (name, host, ssh_port, ssh_user, ssh_key_path, ssh_password, device_path, target_dir, retention_count, schedule_cron)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    const result = stmt.run(
      name, host, ssh_port || 22, ssh_user || 'ubuntu',
      ssh_key_path || '', ssh_password || '', device_path || '/dev/mmcblk0',
      target_dir, retention_count || 1, schedule_cron || ''
    )

    const pi = db.prepare('SELECT * FROM pis WHERE id = ?').get(result.lastInsertRowid)

    // Register schedule if cron is set
    if (pi.schedule_cron) {
      registerPiSchedule(pi)
    }

    res.status(201).json(pi)
  } catch (err) {
    if (err.message.includes('UNIQUE constraint')) {
      return res.status(409).json({ error: `A Pi named "${name}" already exists` })
    }
    res.status(500).json({ error: err.message })
  }
})

// PUT /api/pis/:id — update a Pi
router.put('/:id', (req, res) => {
  const pi = db.prepare('SELECT * FROM pis WHERE id = ?').get(req.params.id)
  if (!pi) return res.status(404).json({ error: 'Pi not found' })

  const { name, host, ssh_port, ssh_user, ssh_key_path, ssh_password, device_path, target_dir, retention_count, schedule_cron, enabled } = req.body

  try {
    const stmt = db.prepare(`
      UPDATE pis SET
        name = ?, host = ?, ssh_port = ?, ssh_user = ?, ssh_key_path = ?,
        ssh_password = ?, device_path = ?, target_dir = ?, retention_count = ?,
        schedule_cron = ?, enabled = ?, updated_at = datetime('now')
      WHERE id = ?
    `)
    stmt.run(
      name ?? pi.name, host ?? pi.host, ssh_port ?? pi.ssh_port,
      ssh_user ?? pi.ssh_user, ssh_key_path ?? pi.ssh_key_path,
      ssh_password ?? pi.ssh_password, device_path ?? pi.device_path,
      target_dir ?? pi.target_dir, retention_count ?? pi.retention_count,
      schedule_cron ?? pi.schedule_cron,
      enabled !== undefined ? (enabled ? 1 : 0) : pi.enabled,
      pi.id
    )

    const updated = db.prepare('SELECT * FROM pis WHERE id = ?').get(pi.id)

    // Re-register schedule
    unregisterPiSchedule(pi.id)
    if (updated.enabled && updated.schedule_cron) {
      registerPiSchedule(updated)
    }

    res.json(updated)
  } catch (err) {
    if (err.message.includes('UNIQUE constraint')) {
      return res.status(409).json({ error: `A Pi named "${name}" already exists` })
    }
    res.status(500).json({ error: err.message })
  }
})

// DELETE /api/pis/:id — delete a Pi (cascades to backups, sets pi_id=null on logs)
router.delete('/:id', (req, res) => {
  const pi = db.prepare('SELECT * FROM pis WHERE id = ?').get(req.params.id)
  if (!pi) return res.status(404).json({ error: 'Pi not found' })

  unregisterPiSchedule(pi.id)
  db.prepare('DELETE FROM pis WHERE id = ?').run(pi.id)

  res.json({ message: `Pi "${pi.name}" deleted` })
})

// GET /api/pis/:id/backups — list backups for a specific Pi (newest first)
// Query params: page, limit, status, search
router.get('/:id/backups', (req, res) => {
  const pi = db.prepare('SELECT * FROM pis WHERE id = ?').get(req.params.id)
  if (!pi) return res.status(404).json({ error: 'Pi not found' })

  const page = Math.max(1, parseInt(req.query.page) || 1)
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 20))
  const offset = (page - 1) * limit
  const { status, search } = req.query

  let whereClauses = ['pi_id = ?']
  let params = [req.params.id]

  if (status) {
    whereClauses.push('status = ?')
    params.push(status)
  }
  if (search) {
    whereClauses.push('filename LIKE ?')
    params.push(`%${search}%`)
  }

  const whereSQL = `WHERE ${whereClauses.join(' AND ')}`

  const countResult = db.prepare(`SELECT COUNT(*) as total FROM backups ${whereSQL}`).get(...params)
  const total = countResult.total
  const totalPages = Math.ceil(total / limit)

  const backups = db.prepare(`
    SELECT * FROM backups ${whereSQL}
    ORDER BY started_at DESC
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

// POST /api/pis/:id/backup — trigger a manual backup
router.post('/:id/backup', async (req, res) => {
  const pi = db.prepare('SELECT * FROM pis WHERE id = ?').get(req.params.id)
  if (!pi) return res.status(404).json({ error: 'Pi not found' })

  // Run async — return immediately with status
  res.json({ message: 'Backup started', pi_id: pi.id })

  runBackup(pi, false).catch(err => {
    console.error(`[api] Backup error for ${pi.name}:`, err.message)
  })
})

export default router