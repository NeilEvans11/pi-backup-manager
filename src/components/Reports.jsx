import { useState, useEffect } from 'react'
import { BarChart2, HardDrive, Clock, Activity, Filter, ChevronLeft, ChevronRight, Download, Search } from 'lucide-react'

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

function statusBadge(status) {
  switch (status) {
    case 'completed': return <span className="badge-success">Completed</span>
    case 'running':   return <span className="badge-warning">Running...</span>
    case 'failed':    return <span className="badge-danger">Failed</span>
    default:          return <span className="badge-info">{status}</span>
  }
}

const TABS = [
  { id: 'overview', label: 'Overview', icon: BarChart2 },
  { id: 'history', label: 'Backup History', icon: Clock },
  { id: 'storage', label: 'Storage', icon: HardDrive },
  { id: 'activity', label: 'Activity Log', icon: Activity },
]

const STATUS_FILTERS = [
  { value: '', label: 'All Status' },
  { value: 'completed', label: 'Completed' },
  { value: 'running', label: 'Running' },
  { value: 'failed', label: 'Failed' },
]

function Pagination({ pagination, onPageChange }) {
  if (!pagination || pagination.totalPages <= 1) return null
  const { page, totalPages, total, hasNext, hasPrev } = pagination

  return (
    <div className="flex items-center justify-between mt-4 pt-4 border-t border-gray-800">
      <span className="text-sm text-gray-500">{total} total items</span>
      <div className="flex items-center gap-1.5">
        <button
          onClick={() => onPageChange(page - 1)}
          disabled={!hasPrev}
          className="btn-secondary btn-sm disabled:opacity-30"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>
        {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
          let pageNum
          if (totalPages <= 5) {
            pageNum = i + 1
          } else if (page <= 3) {
            pageNum = i + 1
          } else if (page >= totalPages - 2) {
            pageNum = totalPages - 4 + i
          } else {
            pageNum = page - 2 + i
          }
          return (
            <button
              key={pageNum}
              onClick={() => onPageChange(pageNum)}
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
          onClick={() => onPageChange(page + 1)}
          disabled={!hasNext}
          className="btn-secondary btn-sm disabled:opacity-30"
        >
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  )
}

export default function Reports({ pis }) {
  const [activeTab, setActiveTab] = useState('overview')
  const [stats, setStats] = useState(null)
  const [loading, setLoading] = useState(true)
  const [backups, setBackups] = useState([])
  const [pagination, setPagination] = useState(null)
  const [backupPage, setBackupPage] = useState(1)
  const [filterPi, setFilterPi] = useState('')
  const [filterStatus, setFilterStatus] = useState('')
  const [searchQuery, setSearchQuery] = useState('')

  // Fetch stats on mount
  useEffect(() => {
    const fetchStats = async () => {
      try {
        const res = await fetch(`${API}/stats`)
        if (res.ok) setStats(await res.json())
      } catch (err) {
        console.error(err)
      } finally {
        setLoading(false)
      }
    }
    fetchStats()
  }, [])

  // Fetch paginated backups
  const fetchBackups = async (page) => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      params.set('page', page)
      params.set('limit', 15)
      if (filterPi) params.set('pi_id', filterPi)
      if (filterStatus) params.set('status', filterStatus)
      if (searchQuery) params.set('search', searchQuery)

      const res = await fetch(`${API}/backups?${params}`)
      if (res.ok) {
        const data = await res.json()
        setBackups(data.data)
        setPagination(data.pagination)
      }
    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (activeTab === 'history') fetchBackups(backupPage)
  }, [activeTab, backupPage, filterPi, filterStatus, searchQuery])

  const handlePageChange = (page) => {
    setBackupPage(page)
  }

  const applyFilters = () => {
    setBackupPage(1)
    fetchBackups(1)
  }

  const exportBackups = () => {
    if (!backups.length) return
    const csv = [
      ['ID', 'Pi', 'Filename', 'Size (bytes)', 'Status', 'Started', 'Completed', 'Error'].join(','),
      ...backups.map(b => [
        b.id, b.pi_name, b.filename, b.size_bytes, b.status,
        b.started_at, b.completed_at || '', b.error_message || ''
      ].join(','))
    ].join('\n')

    const blob = new Blob([csv], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `backups-export-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-lg font-semibold text-white flex items-center gap-2">
          <BarChart2 className="w-5 h-5 text-gray-500" />
          Reports
        </h2>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 mb-6 bg-gray-900 rounded-xl p-1 border border-gray-800">
        {TABS.map(tab => {
          const Icon = tab.icon
          return (
            <button
              key={tab.id}
              onClick={() => { setActiveTab(tab.id); setBackupPage(1) }}
              className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium transition-all ${
                activeTab === tab.id
                  ? 'bg-raspberry-600 text-white shadow-md'
                  : 'text-gray-400 hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.label}
            </button>
          )
        })}
      </div>

      {/* ── OVERVIEW TAB ── */}
      {activeTab === 'overview' && (
        <div>
          {loading ? (
            <div className="flex items-center justify-center py-20">
              <div className="w-8 h-8 border-2 border-raspberry-500 border-t-transparent rounded-full animate-spin" />
            </div>
          ) : stats ? (
            <div className="space-y-6">
              {/* Summary cards */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="card">
                  <p className="text-xs text-gray-500 uppercase tracking-wider mb-1">Total Pis</p>
                  <p className="text-2xl font-bold text-white">{stats.pis.total}</p>
                  <p className="text-xs text-gray-500 mt-1">{stats.pis.enabled} enabled</p>
                </div>
                <div className="card">
                  <p className="text-xs text-gray-500 uppercase tracking-wider mb-1">Total Backups</p>
                  <p className="text-2xl font-bold text-white">{stats.backups.total}</p>
                  <p className="text-xs text-gray-500 mt-1">{stats.backups.running} running</p>
                </div>
                <div className="card">
                  <p className="text-xs text-gray-500 uppercase tracking-wider mb-1">Success Rate</p>
                  <p className={`text-2xl font-bold ${
                    stats.backups.successRate >= 90 ? 'text-emerald-400' :
                    stats.backups.successRate >= 70 ? 'text-amber-400' : 'text-red-400'
                  }`}>
                    {stats.backups.successRate}%
                  </p>
                  <p className="text-xs text-gray-500 mt-1">{stats.backups.completed} of {stats.backups.total}</p>
                </div>
                <div className="card">
                  <p className="text-xs text-gray-500 uppercase tracking-wider mb-1">Total Storage</p>
                  <p className="text-2xl font-bold text-white">{formatBytes(stats.storage.totalBytes)}</p>
                  <p className="text-xs text-gray-500 mt-1">{stats.backups.failed} failed</p>
                </div>
              </div>

              {/* Recent activity */}
              <div className="card">
                <h3 className="text-sm font-semibold text-white mb-3 flex items-center gap-2">
                  <Activity className="w-4 h-4 text-gray-500" />
                  Recent Activity
                </h3>
                {stats.recentActivity.length === 0 ? (
                  <p className="text-gray-500 text-sm py-4 text-center">No backup activity yet</p>
                ) : (
                  <div className="divide-y divide-gray-800">
                    {stats.recentActivity.map(backup => (
                      <div key={backup.id} className="flex items-center justify-between py-2.5">
                        <div className="flex items-center gap-2 min-w-0">
                          {statusBadge(backup.status)}
                          <span className="text-sm text-gray-300 truncate">{backup.pi_name}</span>
                          <span className="text-xs text-gray-600 font-mono truncate hidden md:inline">{backup.filename}</span>
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          <span className="text-xs text-gray-500">{formatBytes(backup.size_bytes)}</span>
                          <span className="text-xs text-gray-600">{formatDate(backup.started_at)}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Backups over time chart (simple bar) */}
              {stats.trends.last30Days.length > 0 && (
                <div className="card">
                  <h3 className="text-sm font-semibold text-white mb-3 flex items-center gap-2">
                    <BarChart2 className="w-4 h-4 text-gray-500" />
                    Backups (Last 30 Days)
                  </h3>
                  <div className="flex items-end gap-1.5 h-32">
                    {stats.trends.last30Days.map(day => {
                      const max = Math.max(...stats.trends.last30Days.map(d => d.total), 1)
                      const height = (day.total / max) * 100
                      return (
                        <div key={day.date} className="flex-1 flex flex-col items-center gap-1 group relative">
                          <div className="w-full flex flex-col-reverse" style={{ height: '100%' }}>
                            <div
                              className="w-full bg-emerald-600/80 rounded-t transition-all hover:bg-emerald-500"
                              style={{ height: `${(day.completed / max) * 100}%` }}
                              title={`${day.date}: ${day.completed} completed`}
                            />
                            {day.failed > 0 && (
                              <div
                                className="w-full bg-red-600/80 rounded-t transition-all hover:bg-red-500"
                                style={{ height: `${(day.failed / max) * 100}%` }}
                                title={`${day.date}: ${day.failed} failed`}
                              />
                            )}
                          </div>
                          <span className="text-[10px] text-gray-600 hidden md:inline mt-1">
                            {day.date.slice(5)}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                  <div className="flex items-center gap-4 mt-3 text-xs text-gray-500">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded bg-emerald-600" /> Completed
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded bg-red-600" /> Failed
                    </span>
                  </div>
                </div>
              )}

              {/* Storage per Pi */}
              {stats.storage.byPi.length > 0 && (
                <div className="card">
                  <h3 className="text-sm font-semibold text-white mb-3 flex items-center gap-2">
                    <HardDrive className="w-4 h-4 text-gray-500" />
                    Storage by Pi
                  </h3>
                  <div className="space-y-3">
                    {stats.storage.byPi.map(pi => {
                      const pct = stats.storage.totalBytes > 0
                        ? (pi.total_bytes / stats.storage.totalBytes) * 100
                        : 0
                      return (
                        <div key={pi.id}>
                          <div className="flex items-center justify-between text-sm mb-1">
                            <span className="text-gray-300">{pi.name}</span>
                            <span className="text-gray-500">{formatBytes(pi.total_bytes)} ({pi.backup_count} backups)</span>
                          </div>
                          <div className="w-full h-2 bg-gray-800 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-raspberry-600 rounded-full transition-all"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      )
                    })}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="card text-center py-12">
              <BarChart2 className="w-12 h-12 text-gray-700 mx-auto mb-3" />
              <p className="text-gray-500">Failed to load statistics</p>
            </div>
          )}
        </div>
      )}

      {/* ── BACKUP HISTORY TAB ── */}
      {activeTab === 'history' && (
        <div>
          {/* Filters */}
          <div className="card mb-4">
            <div className="flex items-center gap-2 mb-3">
              <Filter className="w-4 h-4 text-gray-500" />
              <span className="text-sm text-gray-400 font-medium">Filters</span>
            </div>
            <div className="flex flex-wrap gap-3">
              <select
                value={filterPi}
                onChange={e => setFilterPi(e.target.value)}
                className="input !w-auto text-xs"
              >
                <option value="">All Pis</option>
                {pis.map(pi => (
                  <option key={pi.id} value={pi.id}>{pi.name}</option>
                ))}
              </select>
              <select
                value={filterStatus}
                onChange={e => setFilterStatus(e.target.value)}
                className="input !w-auto text-xs"
              >
                {STATUS_FILTERS.map(s => (
                  <option key={s.value} value={s.value}>{s.label}</option>
                ))}
              </select>
              <div className="flex items-center gap-1">
                <input
                  className="input !w-auto text-xs"
                  placeholder="Search filename..."
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && applyFilters()}
                />
                <button onClick={applyFilters} className="btn-primary btn-sm">
                  <Search className="w-3.5 h-3.5" />
                </button>
              </div>
              <button onClick={exportBackups} className="btn-secondary btn-sm ml-auto">
                <Download className="w-3.5 h-3.5" /> Export CSV
              </button>
            </div>
          </div>

          {/* Results */}
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <div className="w-8 h-8 border-2 border-raspberry-500 border-t-transparent rounded-full animate-spin" />
            </div>
          ) : backups.length === 0 ? (
            <div className="card text-center py-12">
              <Clock className="w-12 h-12 text-gray-700 mx-auto mb-3" />
              <p className="text-gray-500">No backups match your filters</p>
            </div>
          ) : (
            <div className="card !p-0 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-gray-800">
                      <th className="text-left py-3 px-4 text-gray-500 font-medium">Pi</th>
                      <th className="text-left py-3 px-4 text-gray-500 font-medium">Filename</th>
                      <th className="text-left py-3 px-4 text-gray-500 font-medium">Size</th>
                      <th className="text-left py-3 px-4 text-gray-500 font-medium">Status</th>
                      <th className="text-left py-3 px-4 text-gray-500 font-medium">Started</th>
                      <th className="text-left py-3 px-4 text-gray-500 font-medium">Completed</th>
                      <th className="text-left py-3 px-4 text-gray-500 font-medium">Error</th>
                    </tr>
                  </thead>
                  <tbody>
                    {backups.map(backup => (
                      <tr key={backup.id} className="border-b border-gray-800/50 hover:bg-gray-900/50 transition-colors">
                        <td className="py-3 px-4 text-gray-200">{backup.pi_name}</td>
                        <td className="py-3 px-4 text-gray-400 font-mono text-xs max-w-[200px] truncate" title={backup.filename}>
                          {backup.filename}
                        </td>
                        <td className="py-3 px-4 text-gray-300">{formatBytes(backup.size_bytes)}</td>
                        <td className="py-3 px-4">{statusBadge(backup.status)}</td>
                        <td className="py-3 px-4 text-gray-400 text-xs">{formatDate(backup.started_at)}</td>
                        <td className="py-3 px-4 text-gray-400 text-xs">{formatDate(backup.completed_at)}</td>
                        <td className="py-3 px-4 text-red-400 text-xs max-w-[200px] truncate" title={backup.error_message}>
                          {backup.error_message || '-'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="px-4">
                <Pagination pagination={pagination} onPageChange={handlePageChange} />
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── STORAGE TAB ── */}
      {activeTab === 'storage' && (
        <div>
          {loading ? (
            <div className="flex items-center justify-center py-20">
              <div className="w-8 h-8 border-2 border-raspberry-500 border-t-transparent rounded-full animate-spin" />
            </div>
          ) : stats ? (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="card">
                  <p className="text-xs text-gray-500 uppercase tracking-wider mb-1">Total Storage Used</p>
                  <p className="text-2xl font-bold text-white">{formatBytes(stats.storage.totalBytes)}</p>
                </div>
                <div className="card">
                  <p className="text-xs text-gray-500 uppercase tracking-wider mb-1">Total Backups</p>
                  <p className="text-2xl font-bold text-white">{stats.backups.completed}</p>
                </div>
                <div className="card">
                  <p className="text-xs text-gray-500 uppercase tracking-wider mb-1">Avg. Backup Size</p>
                  <p className="text-2xl font-bold text-white">
                    {stats.backups.completed > 0
                      ? formatBytes(Math.round(stats.storage.totalBytes / stats.backups.completed))
                      : '0 B'}
                  </p>
                </div>
              </div>

              {stats.storage.byPi.length > 0 && (
                <div className="card">
                  <h3 className="text-sm font-semibold text-white mb-4">Storage Breakdown by Pi</h3>
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-gray-800">
                        <th className="text-left py-3 px-3 text-gray-500 font-medium">Pi</th>
                        <th className="text-right py-3 px-3 text-gray-500 font-medium">Backups</th>
                        <th className="text-right py-3 px-3 text-gray-500 font-medium">Total Size</th>
                        <th className="text-right py-3 px-3 text-gray-500 font-medium">Largest</th>
                        <th className="text-right py-3 px-3 text-gray-500 font-medium">% of Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {stats.storage.byPi.map(pi => {
                        const pct = stats.storage.totalBytes > 0
                          ? ((pi.total_bytes / stats.storage.totalBytes) * 100).toFixed(1)
                          : '0.0'
                        return (
                          <tr key={pi.id} className="border-b border-gray-800/50">
                            <td className="py-3 px-3 text-gray-200">{pi.name}</td>
                            <td className="py-3 px-3 text-right text-gray-300">{pi.backup_count}</td>
                            <td className="py-3 px-3 text-right text-gray-300">{formatBytes(pi.total_bytes)}</td>
                            <td className="py-3 px-3 text-right text-gray-300">{formatBytes(pi.largest_bytes)}</td>
                            <td className="py-3 px-3 text-right text-gray-300">{pct}%</td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : (
            <div className="card text-center py-12">
              <HardDrive className="w-12 h-12 text-gray-700 mx-auto mb-3" />
              <p className="text-gray-500">No storage data yet</p>
            </div>
          )}
        </div>
      )}

      {/* ── ACTIVITY LOG TAB ── */}
      {activeTab === 'activity' && (
        <div>
          <div className="card">
            <h3 className="text-sm font-semibold text-white mb-3">Activity Log</h3>
            <p className="text-gray-500 text-sm mb-4">
              View detailed logs for all backup activity. For more advanced filtering, go to the Logs page.
            </p>
            {stats?.recentActivity.length > 0 ? (
              <div className="divide-y divide-gray-800">
                {stats.recentActivity.map(backup => (
                  <div key={backup.id} className="py-3 flex items-start gap-3">
                    <div className="shrink-0 mt-0.5">{statusBadge(backup.status)}</div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm text-gray-300">
                        <span className="font-medium">{backup.pi_name}</span>
                        {' — '}{backup.filename}
                      </p>
                      <p className="text-xs text-gray-600 mt-0.5">
                        {formatBytes(backup.size_bytes)} &middot; {formatDate(backup.started_at)}
                        {backup.completed_at && ` → ${formatDate(backup.completed_at)}`}
                      </p>
                      {backup.error_message && (
                        <p className="text-xs text-red-400 mt-1">{backup.error_message}</p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-gray-500 text-sm text-center py-6">No activity recorded yet</p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}