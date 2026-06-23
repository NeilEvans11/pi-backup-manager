import { useState, useEffect, useRef } from 'react'
import { ArrowLeft, HardDrive, Play, Trash2, RefreshCw, AlertCircle, Clock, Database, Timer, Upload, ChevronLeft, ChevronRight, Search, Filter, Gauge } from 'lucide-react'
import { AnimatedProgress, BackupProgressCard } from './ProgressBar'
import { useToast } from './Toast'

const API = '/api'

function formatBytes(bytes) {
  if (!bytes || bytes === 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB', 'TB']
  const i = Math.floor(Math.log(bytes) / Math.log(1024))
  return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${units[i]}`
}

function formatDate(dateStr) {
  if (!dateStr) return '-'
  const d = new Date(dateStr + 'Z')
  return d.toLocaleString()
}

function formatElapsed(startedAt) {
  if (!startedAt) return '0s'
  const start = new Date(startedAt + 'Z').getTime()
  const elapsed = Math.floor((Date.now() - start) / 1000)
  if (elapsed < 60) return `${elapsed}s`
  const m = Math.floor(elapsed / 60)
  const s = elapsed % 60
  return `${m}m ${s}s`
}

function statusBadge(status) {
  switch (status) {
    case 'completed': return <span className="badge-success">Completed</span>
    case 'running':   return <span className="badge-warning">Running...</span>
    case 'failed':    return <span className="badge-danger">Failed</span>
    default:          return <span className="badge-info">{status}</span>
  }
}

function ProgressBar({ current, total, label }) {
  const pct = total > 0 ? Math.min(100, Math.round((current / total) * 100)) : 0
  return (
    <div className="w-full">
      <div className="flex items-center justify-between text-xs mb-1">
        <span className="text-gray-400">{label || `${formatBytes(current)} / ${formatBytes(total)}`}</span>
        <span className="text-gray-500">{pct}%</span>
      </div>
      <div className="w-full h-2 bg-gray-800 rounded-full overflow-hidden">
        <div
          className="h-full bg-raspberry-600 rounded-full transition-all duration-500"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  )
}

const STATUS_FILTERS = [
  { value: '', label: 'All' },
  { value: 'completed', label: 'Completed' },
  { value: 'running', label: 'Running' },
  { value: 'failed', label: 'Failed' },
]

export default function PiDetail({ piId, onBack, onRefresh }) {
  const toast = useToast()
  const [pi, setPi] = useState(null)
  const [backups, setBackups] = useState([])
  const [pagination, setPagination] = useState(null)
  const [loading, setLoading] = useState(true)
  const [triggering, setTriggering] = useState(false)
  const [deleting, setDeleting] = useState(null)
  const [page, setPage] = useState(1)
  const [statusFilter, setStatusFilter] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [now, setNow] = useState(Date.now())
  const runningBackup = backups.find(b => b.status === 'running')
  const completedBackups = backups.filter(b => b.status === 'completed')
  const lastSize = completedBackups[0]?.size_bytes || 0

  // Update clock every second for elapsed time
  useEffect(() => {
    const interval = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(interval)
  }, [])

  const fetchData = async (pageNum) => {
    try {
      const params = new URLSearchParams()
      params.set('page', pageNum || page)
      params.set('limit', 15)
      if (statusFilter) params.set('status', statusFilter)
      if (searchQuery) params.set('search', searchQuery)

      const [piRes, backupsRes] = await Promise.all([
        fetch(`${API}/pis/${piId}`),
        fetch(`${API}/pis/${piId}/backups?${params}`)
      ])
      if (piRes.ok) setPi(await piRes.json())
      if (backupsRes.ok) {
        const data = await backupsRes.json()
        setBackups(data.data || data)
        if (data.pagination) setPagination(data.pagination)
      }
    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { fetchData(page) }, [piId, page, statusFilter, searchQuery])

  // Live progress info
  const startTime = runningBackup ? new Date(runningBackup.started_at + 'Z').getTime() : null
  const elapsed = startTime ? Math.floor((Date.now() - startTime) / 1000) : 0
  const sizeSoFar = runningBackup?.size_bytes || 0
  const estimatedTotal = lastSize || sizeSoFar || 1

  const triggerBackup = async () => {
    setTriggering(true)
    try {
      await fetch(`${API}/pis/${piId}/backup`, { method: 'POST' })
      setTimeout(() => {
        setTriggering(false)
        fetchData(1)
      }, 2000)
    } catch {
      setTriggering(false)
    }
  }

  const deleteBackup = async (backup) => {
    if (!confirm(`Delete backup "${backup.filename}"?`)) return
    setDeleting(backup.id)
    try {
      await fetch(`${API}/backups/${backup.id}`, { method: 'DELETE' })
      fetchData(page)
    } catch {}
    setDeleting(null)
  }

  const handlePageChange = (newPage) => {
    if (newPage >= 1 && (!pagination || newPage <= pagination.totalPages)) {
      setPage(newPage)
    }
  }

  if (loading && !pi) {
    return (
      <div className="flex items-center justify-center py-20">
        <RefreshCw className="w-8 h-8 text-gray-600 animate-spin" />
      </div>
    )
  }

  if (!pi) {
    return (
      <div className="card text-center py-12">
        <AlertCircle className="w-12 h-12 text-red-500 mx-auto mb-4" />
        <p className="text-red-400">Pi not found</p>
        <button onClick={onBack} className="btn-secondary mt-4">
          <ArrowLeft className="w-4 h-4" /> Back
        </button>
      </div>
    )
  }

  return (
    <div>
      {/* Back button */}
      <button onClick={onBack} className="btn-secondary mb-6">
        <ArrowLeft className="w-4 h-4" /> Back to Dashboard
      </button>

      {/* Pi header */}
      <div className="card mb-6">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <HardDrive className="w-8 h-8 text-raspberry-500" />
            <div>
              <h2 className="text-xl font-bold text-white">{pi.name}</h2>
              <p className="text-sm text-gray-500">{pi.host}:{pi.ssh_port}</p>
            </div>
          </div>
          <button
            onClick={triggerBackup}
            disabled={triggering || !!runningBackup}
            className="btn-primary"
          >
            <Play className="w-4 h-4" />
            {triggering ? 'Starting...' : 'Backup Now'}
          </button>
        </div>

        {/* Live progress card */}
        {runningBackup && (
          <div className="mt-6">
            <BackupProgressCard
              backup={runningBackup}
              sizeSoFar={sizeSoFar}
              lastKnownSize={lastSize}
              elapsed={elapsed}
            />
          </div>
        )}

        {/* Config details */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-6 pt-4 border-t border-gray-800">
          <div>
            <p className="text-xs text-gray-500 uppercase tracking-wider">SSH User</p>
            <p className="text-sm text-gray-200 mt-0.5">{pi.ssh_user}</p>
          </div>
          <div>
            <p className="text-xs text-gray-500 uppercase tracking-wider">Device</p>
            <p className="text-sm text-gray-200 mt-0.5">{pi.device_path}</p>
          </div>
          <div>
            <p className="text-xs text-gray-500 uppercase tracking-wider">Target Directory</p>
            <p className="text-sm text-gray-200 mt-0.5 truncate" title={pi.target_dir}>{pi.target_dir}</p>
          </div>
          <div>
            <p className="text-xs text-gray-500 uppercase tracking-wider">Retention</p>
            <p className="text-sm text-gray-200 mt-0.5">{pi.retention_count} backup{pi.retention_count !== 1 ? 's' : ''}</p>
          </div>
          {pi.schedule_cron && (
            <div>
              <p className="text-xs text-gray-500 uppercase tracking-wider">Schedule</p>
              <p className="text-sm text-gray-200 mt-0.5 font-mono">{pi.schedule_cron}</p>
            </div>
          )}
          <div>
            <p className="text-xs text-gray-500 uppercase tracking-wider">Status</p>
            <p className="text-sm mt-0.5">{pi.enabled ? <span className="text-emerald-400">Enabled</span> : <span className="text-gray-500">Disabled</span>}</p>
          </div>
          <div>
            <p className="text-xs text-gray-500 uppercase tracking-wider">Last Size</p>
            <p className="text-sm text-gray-200 mt-0.5">{lastSize ? formatBytes(lastSize) : '-'}</p>
          </div>
          <div>
            <p className="text-xs text-gray-500 uppercase tracking-wider">Total Backups</p>
            <p className="text-sm text-gray-200 mt-0.5">{pagination?.total || backups.length}</p>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex items-center gap-3 mb-4">
        <div className="flex items-center gap-1.5">
          <Filter className="w-4 h-4 text-gray-500" />
          <select
            value={statusFilter}
            onChange={e => { setStatusFilter(e.target.value); setPage(1) }}
            className="input !w-auto text-xs"
          >
            {STATUS_FILTERS.map(s => (
              <option key={s.value} value={s.value}>{s.label}</option>
            ))}
          </select>
        </div>
        <div className="flex items-center gap-1">
          <input
            className="input !w-auto text-xs"
            placeholder="Search filename..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && setPage(1)}
          />
          <button onClick={() => setPage(1)} className="btn-secondary btn-sm">
            <Search className="w-3.5 h-3.5" />
          </button>
        </div>
        <span className="text-sm text-gray-500 ml-auto">
          {pagination?.total || backups.length} total
        </span>
      </div>

      {/* Backup history */}
      <h3 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
        <Clock className="w-5 h-5 text-gray-500" />
        Backup History
      </h3>

      {backups.length === 0 ? (
        <div className="card text-center py-12">
          <Database className="w-12 h-12 text-gray-700 mx-auto mb-3" />
          <p className="text-gray-500">No backups yet. Run your first backup!</p>
        </div>
      ) : (
        <div className="card !p-0 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-800">
                  <th className="text-left py-3 px-3 text-gray-500 font-medium">Filename</th>
                  <th className="text-left py-3 px-3 text-gray-500 font-medium">Size</th>
                  <th className="text-left py-3 px-3 text-gray-500 font-medium">Status</th>
                  <th className="text-left py-3 px-3 text-gray-500 font-medium">Duration</th>
                  <th className="text-left py-3 px-3 text-gray-500 font-medium">Started</th>
                  <th className="text-left py-3 px-3 text-gray-500 font-medium">Completed</th>
                  <th className="text-right py-3 px-3 text-gray-500 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                {backups.map(backup => {
                  const duration = backup.started_at && backup.completed_at
                    ? Math.floor((new Date(backup.completed_at + 'Z') - new Date(backup.started_at + 'Z')) / 1000)
                    : null
                  const durStr = duration !== null
                    ? (duration < 60 ? `${duration}s` : `${Math.floor(duration/60)}m ${duration%60}s`)
                    : backup.status === 'running' ? formatElapsed(backup.started_at) : '-'

                  return (
                    <tr key={backup.id} className="border-b border-gray-800/50 hover:bg-gray-900/50 transition-colors">
                      <td className="py-3 px-3 text-gray-200 font-mono text-xs max-w-[200px] truncate" title={backup.filename}>
                        {backup.filename}
                      </td>
                      <td className="py-3 px-3 text-gray-300">{formatBytes(backup.size_bytes)}</td>
                      <td className="py-3 px-3">{statusBadge(backup.status)}</td>
                      <td className="py-3 px-3 text-gray-400 text-xs">{durStr}</td>
                      <td className="py-3 px-3 text-gray-400 text-xs">{formatDate(backup.started_at)}</td>
                      <td className="py-3 px-3 text-gray-400 text-xs">{formatDate(backup.completed_at)}</td>
                      <td className="py-3 px-3 text-right">
                        <button
                          onClick={() => deleteBackup(backup)}
                          disabled={backup.status === 'running' || deleting === backup.id}
                          className="btn-danger btn-sm"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          {deleting === backup.id ? '...' : 'Delete'}
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {pagination && pagination.totalPages > 1 && (
            <div className="flex items-center justify-between px-4 py-3 border-t border-gray-800">
              <span className="text-sm text-gray-500">
                Page {pagination.page} of {pagination.totalPages}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => handlePageChange(page - 1)}
                  disabled={!pagination.hasPrev}
                  className="btn-secondary btn-sm disabled:opacity-30"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                {Array.from({ length: Math.min(5, pagination.totalPages) }, (_, i) => {
                  let pageNum
                  const tp = pagination.totalPages
                  if (tp <= 5) pageNum = i + 1
                  else if (page <= 3) pageNum = i + 1
                  else if (page >= tp - 2) pageNum = tp - 4 + i
                  else pageNum = page - 2 + i
                  return (
                    <button
                      key={pageNum}
                      onClick={() => handlePageChange(pageNum)}
                      className={`px-2.5 py-1 rounded text-xs font-medium transition-colors ${
                        page === pageNum
                          ? 'bg-raspberry-600 text-white'
                          : 'bg-gray-800 text-gray-400 hover:text-white'
                      }`}
                    >
                      {pageNum}
                    </button>
                  )
                })}
                <button
                  onClick={() => handlePageChange(page + 1)}
                  disabled={!pagination.hasNext}
                  className="btn-secondary btn-sm disabled:opacity-30"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
