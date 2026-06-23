import { useState, useEffect, useRef } from 'react'
import { HardDrive, Clock, Database, AlertCircle, RefreshCw, Play, Wifi, WifiOff, Activity } from 'lucide-react'
import { MiniProgress, BackupProgressCard } from './ProgressBar'
import { useToast } from './Toast'

const API = '/api'

function formatBytes(bytes) {
  if (!bytes || bytes === 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  const i = Math.floor(Math.log(bytes) / Math.log(1024))
  return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${units[i]}`
}

function formatDate(dateStr) {
  if (!dateStr) return 'Never'
  const d = new Date(dateStr + 'Z')
  return d.toLocaleString()
}

function statusBadge(status) {
  switch (status) {
    case 'completed': return <span className="badge-success">Completed</span>
    case 'running':   return <span className="badge-warning">Running...</span>
    case 'failed':    return <span className="badge-danger">Failed</span>
    default:          return <span className="badge-info">{status}</span>
  }
}

export default function Dashboard({ pis, loading, error, onNavigate, onRefresh }) {
  const [backupStats, setBackupStats] = useState({})
  const [triggering, setTriggering] = useState({})
  const [now, setNow] = useState(Date.now())
  const pollRef = useRef(null)
  const toast = useToast()

  // Update clock every second
  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(interval)
  }, [])

  useEffect(() => {
    const fetchStats = async () => {
      const stats = {}
      for (const pi of pis) {
        try {
          const res = await fetch(`${API}/pis/${pi.id}/backups?limit=3`)
          if (res.ok) {
            const data = await res.json()
            const bkups = data.data || data
            stats[pi.id] = {
              lastBackup: bkups.find(b => b.status === 'completed'),
              runningBackup: bkups.find(b => b.status === 'running'),
              totalBackups: data.pagination?.total || bkups.length,
              recentBackups: bkups.slice(0, 3),
            }
          }
        } catch {}
      }

      // Detect newly completed/failed backups for toast notifications
      setBackupStats(prev => {
        for (const piId of Object.keys(stats)) {
          const prevRunning = prev[piId]?.runningBackup
          const curr = stats[piId]
          // If there was a running backup and now it's gone (completed or failed)
          if (prevRunning && !curr.runningBackup) {
            const completed = curr.lastBackup
            if (completed && completed.started_at >= prevRunning.started_at) {
              toast.success(`${completed.pi_name || pis.find(p => p.id === parseInt(piId))?.name} backup complete! ${formatBytes(completed.size_bytes)}`)
            } else {
              // Check if it failed by looking at recent backups
              const failed = bkups?.find(b => b.status === 'failed' && b.started_at >= prevRunning.started_at)
              if (failed) {
                toast.error(`Backup failed for ${pis.find(p => p.id === parseInt(piId))?.name}: ${failed.error_message || 'Unknown error'}`)
              }
            }
          }
        }
        return stats
      })
    }

    if (pis.length > 0) fetchStats()

    const hasRunning = Object.values(backupStats).some(s => s?.runningBackup)
    if (hasRunning) {
      pollRef.current = setInterval(fetchStats, 5000)
    }
    return () => { if (pollRef.current) clearInterval(pollRef.current) }
  }, [pis, now])

  const triggerBackup = async (pi) => {
    setTriggering(prev => ({ ...prev, [pi.id]: true }))
    toast.info(`Starting backup for ${pi.name}...`, { duration: 3000 })
    try {
      const res = await fetch(`${API}/pis/${pi.id}/backup`, { method: 'POST' })
      if (!res.ok) throw new Error('Failed to start backup')
      toast.progress(`Backup in progress: ${pi.name}`, { duration: 0 })
      setTimeout(() => {
        setTriggering(prev => ({ ...prev, [pi.id]: false }))
        onRefresh()
      }, 2000)
    } catch (err) {
      toast.error(`Failed to start backup for ${pi.name}`)
      setTriggering(prev => ({ ...prev, [pi.id]: false }))
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <RefreshCw className="w-8 h-8 text-gray-600 animate-spin" />
      </div>
    )
  }

  if (error) {
    return (
      <div className="card text-center py-12">
        <AlertCircle className="w-12 h-12 text-red-500 mx-auto mb-4" />
        <p className="text-red-400 font-medium">Failed to connect</p>
        <p className="text-gray-500 text-sm mt-1">{error}</p>
        <button onClick={onRefresh} className="btn-primary mt-4">
          <RefreshCw className="w-4 h-4" /> Retry
        </button>
      </div>
    )
  }

  if (pis.length === 0) {
    return (
      <div className="card text-center py-16">
        <HardDrive className="w-16 h-16 text-gray-700 mx-auto mb-4" />
        <h2 className="text-xl font-bold text-white mb-2">No Pis Configured</h2>
        <p className="text-gray-400 mb-6 max-w-md mx-auto">
          Add your Raspberry Pi devices to start scheduling SD card backups.
        </p>
        <button onClick={() => onNavigate('settings')} className="btn-primary">
          <Database className="w-4 h-4" /> Add Your First Pi
        </button>
      </div>
    )
  }

  const runningCount = Object.values(backupStats).filter(s => s?.runningBackup).length

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-lg font-semibold text-white flex items-center gap-2">
          <HardDrive className="w-5 h-5 text-gray-500" />
          Devices
          {runningCount > 0 && (
            <span className="text-sm font-normal text-amber-400 bg-amber-900/30 px-2.5 py-0.5 rounded-full flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
              {runningCount} running
            </span>
          )}
        </h2>
        <div className="flex items-center gap-2">
          <span className="text-sm text-gray-500">{pis.length} Pi{pis.length !== 1 ? 's' : ''}</span>
          <button onClick={onRefresh} className="btn-secondary btn-sm">
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {pis.map(pi => {
          const stats = backupStats[pi.id] || {}
          const lastBackup = stats.lastBackup
          const runningBackup = stats.runningBackup
          const isRunning = !!runningBackup
          const completedBackups = stats.recentBackups?.filter(b => b.status === 'completed') || []
          const lastSize = completedBackups[0]?.size_bytes || 0

          return (
            <div key={pi.id} className={`card relative transition-all duration-300 ${
              !pi.enabled ? 'opacity-60' : ''
            } ${isRunning ? 'ring-2 ring-amber-500/50 shadow-lg shadow-amber-500/10' : ''}`}>
              {/* Running backup pulse border overlay */}
              {isRunning && (
                <div className="absolute inset-0 rounded-xl border-2 border-transparent">
                  <div className="absolute inset-0 rounded-xl border-2 border-amber-500/30 animate-pulse" />
                </div>
              )}

              {/* Header */}
              <div className="flex items-start justify-between mb-3 relative">
                <div className="flex items-center gap-2">
                  <div className={`w-5 h-5 rounded-full flex items-center justify-center ${
                    isRunning ? 'bg-amber-500/20' : 'bg-transparent'
                  }`}>
                    {isRunning ? (
                      <span className="relative flex h-3 w-3">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
                        <span className="relative inline-flex rounded-full h-3 w-3 bg-amber-500" />
                      </span>
                    ) : (
                      <HardDrive className="w-5 h-5 text-raspberry-500" />
                    )}
                  </div>
                  <div>
                    <h3 className="font-semibold text-white">{pi.name}</h3>
                    <p className="text-xs text-gray-500">{pi.host}</p>
                  </div>
                </div>
                {pi.enabled
                  ? <Wifi className={`w-4 h-4 ${isRunning ? 'text-amber-400' : 'text-emerald-500'}`} />
                  : <WifiOff className="w-4 h-4 text-gray-600" />
                }
              </div>

              {/* Quick info */}
              <div className="space-y-1.5 text-sm mb-3">
                <div className="flex justify-between">
                  <span className="text-gray-500">Target</span>
                  <span className="text-gray-300 truncate ml-2 max-w-[180px]">{pi.target_dir}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Retention</span>
                  <span className="text-gray-300">{pi.retention_count} backup{pi.retention_count !== 1 ? 's' : ''}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Last backup</span>
                  <span className="text-gray-300">{lastBackup ? formatDate(lastBackup.started_at) : 'Never'}</span>
                </div>
                {lastBackup && (
                  <div className="flex justify-between">
                    <span className="text-gray-500">Size</span>
                    <span className="text-gray-300">{formatBytes(lastBackup.size_bytes)}</span>
                  </div>
                )}
              </div>

              {/* Running progress mini bar */}
              {isRunning && (
                <div className="mb-3 p-2 bg-amber-900/20 rounded-lg border border-amber-800/30">
                  <MiniProgress current={runningBackup.size_bytes || 0} total={lastSize || runningBackup.size_bytes || 1} />
                  <div className="flex items-center justify-between mt-1.5 text-[10px] text-amber-400/60">
                    <span>Elapsed: {Math.floor((Date.now() - new Date(runningBackup.started_at + 'Z').getTime()) / 1000)}s</span>
                    <span>{formatBytes(runningBackup.size_bytes || 0)}</span>
                  </div>
                </div>
              )}

              {/* Status and actions */}
              <div className="flex items-center justify-between pt-3 border-t border-gray-800">
                <div>
                  {isRunning ? (
                    <span className="badge-warning">
                      <RefreshCw className="w-3 h-3 mr-1 animate-spin" /> Backing up...
                    </span>
                  ) : lastBackup ? (
                    statusBadge(lastBackup.status)
                  ) : (
                    <span className="badge-info">No backup yet</span>
                  )}
                </div>
                <div className="flex gap-1.5">
                  <button
                    onClick={() => triggerBackup(pi)}
                    disabled={isRunning || triggering[pi.id]}
                    className={`btn-sm transition-all duration-200 ${
                      isRunning
                        ? 'btn-secondary cursor-not-allowed'
                        : 'btn-primary hover:scale-105 active:scale-95'
                    }`}
                  >
                    <Play className={`w-3.5 h-3.5 ${triggering[pi.id] ? 'animate-pulse' : ''}`} />
                    {triggering[pi.id] ? '...' : 'Backup'}
                  </button>
                  <button
                    onClick={() => onNavigate('pi-detail', pi.id)}
                    className="btn-secondary btn-sm"
                  >
                    Details
                  </button>
                </div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}