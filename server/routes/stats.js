import { Router } from 'express'
import db from '../db.js'

const router = Router()

// GET /api/stats — overall statistics
router.get('/', (req, res) => {
  const totalPis = db.prepare('SELECT COUNT(*) as count FROM pis').get().count
  const enabledPis = db.prepare('SELECT COUNT(*) as count FROM pis WHERE enabled = 1').get().count
  const totalBackups = db.prepare('SELECT COUNT(*) as count FROM backups').get().count
  const runningBackups = db.prepare("SELECT COUNT(*) as count FROM backups WHERE status = 'running'").get().count
  const completedBackups = db.prepare("SELECT COUNT(*) as count FROM backups WHERE status = 'completed'").get().count
  const failedBackups = db.prepare("SELECT COUNT(*) as count FROM backups WHERE status = 'failed'").get().count

  // Total storage used by completed backups
  const storageResult = db.prepare("SELECT COALESCE(SUM(size_bytes), 0) as total_bytes FROM backups WHERE status = 'completed'").get()
  const totalStorageBytes = storageResult.total_bytes

  // Storage per Pi
  const storageByPi = db.prepare(`
    SELECT p.id, p.name, 
           COUNT(b.id) as backup_count,
           COALESCE(SUM(b.size_bytes), 0) as total_bytes,
           COALESCE(MAX(b.size_bytes), 0) as largest_bytes
    FROM pis p
    LEFT JOIN backups b ON b.pi_id = p.id AND b.status = 'completed'
    GROUP BY p.id
    ORDER BY total_bytes DESC
  `).all()

  // Success rate
  const successRate = totalBackups > 0
    ? Math.round((completedBackups / totalBackups) * 100)
    : 0

  // Backups over time (last 30 days)
  const backupsOverTime = db.prepare(`
    SELECT DATE(started_at) as date, 
           COUNT(*) as total,
           SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed,
           SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) as failed
    FROM backups
    WHERE started_at >= datetime('now', '-30 days')
    GROUP BY DATE(started_at)
    ORDER BY date ASC
  `).all()

  // Recent activity (last 10 backups)
  const recentActivity = db.prepare(`
    SELECT b.*, p.name as pi_name
    FROM backups b
    JOIN pis p ON p.id = b.pi_id
    ORDER BY b.started_at DESC
    LIMIT 10
  `).all()

  res.json({
    pis: { total: totalPis, enabled: enabledPis },
    backups: {
      total: totalBackups,
      running: runningBackups,
      completed: completedBackups,
      failed: failedBackups,
      successRate
    },
    storage: {
      totalBytes: totalStorageBytes,
      byPi: storageByPi
    },
    trends: {
      last30Days: backupsOverTime
    },
    recentActivity
  })
})

export default router