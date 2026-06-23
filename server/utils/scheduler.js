import cron from 'node-cron'
import db from '../db.js'
import { runBackup } from './backup.js'

/**
 * Load all Pi schedules from DB and register cron jobs.
 * Returns a map of cron expression → job handle for management.
 */
const activeJobs = new Map()

export function startScheduler() {
  const pis = db.prepare("SELECT * FROM pis WHERE enabled = 1 AND schedule_cron != ''").all()

  for (const pi of pis) {
    registerPiSchedule(pi)
  }

  const count = activeJobs.size
  console.log(`[scheduler] Started ${count} scheduled job(s)`)

  return activeJobs
}

export function registerPiSchedule(pi) {
  // Unregister existing job for this Pi
  unregisterPiSchedule(pi.id)

  if (!pi.schedule_cron || !pi.enabled) return

  // Validate cron expression
  if (!cron.validate(pi.schedule_cron)) {
    console.warn(`[scheduler] Invalid cron expression for ${pi.name}: ${pi.schedule_cron}`)
    return
  }

  const job = cron.schedule(pi.schedule_cron, () => {
    console.log(`[scheduler] Triggering backup for ${pi.name} (cron: ${pi.schedule_cron})`)
    runBackup(pi, true).catch(err => {
      console.error(`[scheduler] Backup failed for ${pi.name}:`, err.message)
    })
  }, {
    scheduled: true,
    timezone: 'UTC'
  })

  activeJobs.set(pi.id, job)
  console.log(`[scheduler] Registered schedule for ${pi.name}: ${pi.schedule_cron}`)
}

export function unregisterPiSchedule(piId) {
  const existing = activeJobs.get(piId)
  if (existing) {
    existing.stop()
    activeJobs.delete(piId)
  }
}

export function stopScheduler() {
  for (const [piId, job] of activeJobs) {
    job.stop()
  }
  activeJobs.clear()
  console.log('[scheduler] All jobs stopped')
}

export function getSchedulerStatus() {
  const jobs = []
  for (const [piId, job] of activeJobs) {
    const pi = db.prepare('SELECT name FROM pis WHERE id = ?').get(piId)
    jobs.push({
      pi_id: piId,
      pi_name: pi?.name || 'unknown',
      active: true
    })
  }
  return jobs
}