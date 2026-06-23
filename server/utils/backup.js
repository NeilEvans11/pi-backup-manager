import { NodeSSH } from 'node-ssh'
import { existsSync, mkdirSync, createWriteStream, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import { homedir } from 'node:os'
import { spawn } from 'node:child_process'
import db from '../db.js'

function addLog(level, message, piId = null) {
  const stmt = db.prepare('INSERT INTO logs (level, message, pi_id) VALUES (?, ?, ?)')
  stmt.run(level, message, piId)
}

function formatBytes(bytes) {
  if (!bytes || bytes === 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  const i = Math.floor(Math.log(bytes) / Math.log(1024))
  return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${units[i]}`
}

/**
 * Run a single backup for a given Pi.
 * @param {object} pi - Pi config row from DB
 * @param {boolean} [isScheduled=false] - Whether this was triggered by cron
 * @returns {Promise<object>} backup record
 */
export async function runBackup(pi, isScheduled = false) {
  const piLabel = `${pi.name} (${pi.host})`
  console.log(`[backup] Starting backup for ${piLabel}`)

  addLog('info', `Backup started${isScheduled ? ' (scheduled)' : ' (manual)'}`, pi.id)

  // Ensure target directory exists
  const piDir = join(pi.target_dir, pi.name)
  if (!existsSync(piDir)) {
    mkdirSync(piDir, { recursive: true })
  }

  // Generate filename: YYYY-MM-DD_HHmmss.img.gz
  const now = new Date()
  const pad = n => String(n).padStart(2, '0')
  const timestamp = `${now.getFullYear()}-${pad(now.getMonth()+1)}-${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`
  const filename = `${timestamp}.img.gz`
  const filepath = join(piDir, filename)

  // Create backup record
  const insertStmt = db.prepare(`
    INSERT INTO backups (pi_id, filename, filepath, status, started_at)
    VALUES (?, ?, ?, 'running', datetime('now'))
  `)
  const result = insertStmt.run(pi.id, filename, filepath)
  const backupId = result.lastInsertRowid

  try {
    const ssh = new NodeSSH()

    // Build SSH connect options
    const sshConfig = {
      host: pi.host,
      port: pi.ssh_port,
      username: pi.ssh_user,
      keepaliveInterval: 10000,
      keepaliveCountMax: 10,
      readyTimeout: 30000,
      tryKeyboard: true
    }

    // If a specific key path is provided, use it
    if (pi.ssh_key_path && pi.ssh_key_path.trim()) {
      sshConfig.privateKeyPath = pi.ssh_key_path.trim()
    } else {
      // Autodetect common SSH key paths
      const home = homedir()
      const keyCandidates = [
        join(home, '.ssh', 'id_ed25519'),
        join(home, '.ssh', 'id_rsa'),
        join(home, '.ssh', 'id_ecdsa'),
        join(home, '.ssh', 'id_xmss'),
        join(home, '.ssh', 'identity')
      ]

      for (const keyPath of keyCandidates) {
        if (existsSync(keyPath)) {
          sshConfig.privateKeyPath = keyPath
          console.log(`[backup] Auto-detected SSH key: ${keyPath}`)
          break
        }
      }
    }

    // If password is configured, use it as fallback
    if (pi.ssh_password) {
      sshConfig.password = pi.ssh_password
    }

    await ssh.connect(sshConfig)

    addLog('info', `Connected to ${piLabel}`, pi.id)

    // Build the dd command: read the SD card block device, compress with gzip
    // bs=4M for performance, status=progress for visibility (captured to stderr)
    const ddCmd = `sudo dd if=${pi.device_path} bs=4M status=none 2>/dev/null | gzip -c`
    console.log(`[backup] Running: ${ddCmd}`)

    // Use SSH exec with stream
    const writeStream = createWriteStream(filepath)
    let totalBytes = 0

    await new Promise((resolve, reject) => {
      ssh.execCommand(ddCmd, {
        onStdout: chunk => {
          writeStream.write(chunk)
          totalBytes += chunk.length
        },
        onStderr: chunk => {
          // dd status=progress output goes to stderr, filter only warnings/errors
          const text = chunk.toString()
          if (!text.includes('MB/s') && !text.includes('bytes')) {
            process.stderr.write(`[backup ${piLabel}] ${text}`)
          }
        }
      }).then(() => {
        writeStream.end()
        resolve()
      }).catch(err => {
        writeStream.end()
        reject(err)
      })
    })

    writeStream.close()
    ssh.dispose()

    // Get actual file size
    let sizeBytes = 0
    try {
      const { statSync } = await import('node:fs')
      sizeBytes = statSync(filepath).size
    } catch {}

    // Update backup record as completed
    const updateStmt = db.prepare(`
      UPDATE backups
      SET status = 'completed', size_bytes = ?, completed_at = datetime('now')
      WHERE id = ?
    `)
    updateStmt.run(sizeBytes, backupId)

    addLog('info', `Backup completed: ${filename} (${formatBytes(sizeBytes)})`, pi.id)
    console.log(`[backup] Completed for ${piLabel}: ${filename} (${formatBytes(sizeBytes)})`)

    // Enforce retention: delete oldest backups exceeding retention_count
    enforceRetention(pi.id, pi.retention_count, piDir)

    return { id: backupId, filename, filepath, size_bytes: sizeBytes, status: 'completed' }

  } catch (err) {
    console.error(`[backup] Failed for ${piLabel}:`, err.message)

    // Update backup record as failed
    const updateStmt = db.prepare(`
      UPDATE backups
      SET status = 'failed', error_message = ?, completed_at = datetime('now')
      WHERE id = ?
    `)
    updateStmt.run(err.message, backupId)

    addLog('error', `Backup failed for ${piLabel}: ${err.message}`, pi.id)

    // Clean up partial file
    try { unlinkSync(filepath) } catch {}

    return { id: backupId, filename, filepath, status: 'failed', error_message: err.message }
  }
}

/**
 * Delete oldest backups exceeding the retention count.
 */
function enforceRetention(piId, maxCount, piDir) {
  // Get completed backups for this Pi, ordered newest first
  const backups = db.prepare(`
    SELECT id, filepath FROM backups
    WHERE pi_id = ? AND status = 'completed'
    ORDER BY started_at DESC
  `).all(piId)

  if (backups.length <= maxCount) return

  const toDelete = backups.slice(maxCount)
  const deleteStmt = db.prepare('DELETE FROM backups WHERE id = ?')

  for (const bkp of toDelete) {
    try { unlinkSync(bkp.filepath) } catch {}
    deleteStmt.run(bkp.id)
    console.log(`[retention] Deleted old backup id=${bkp.id}`)
  }
}

/**
 * Check which Pis have scheduled backups due, and run them.
 */
export function runScheduledBackups() {
  const pis = db.prepare("SELECT * FROM pis WHERE enabled = 1 AND schedule_cron != ''").all()

  for (const pi of pis) {
    // We don't re-parse cron here since node-cron handles scheduling.
    // This function is called by the cron job itself.
    // Instead, we run backup for any enabled Pi when the cron triggers.
    runBackup(pi, true).catch(err => {
      console.error(`[scheduler] Unhandled error for ${pi.name}:`, err.message)
    })
  }
}