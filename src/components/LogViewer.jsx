import { useState, useEffect } from 'react'
import { ScrollText, RefreshCw, Filter, Trash2 } from 'lucide-react'

const API = '/api'

function formatDate(dateStr) {
  if (!dateStr) return '-'
  const d = new Date(dateStr + 'Z')
  return d.toLocaleString()
}

const RANGES = [
  { value: '1d', label: '1 Day' },
  { value: '7d', label: '7 Days' },
  { value: '30d', label: '30 Days' },
  { value: '1y', label: '1 Year' },
]

export default function LogViewer({ pis }) {
  const [logs, setLogs] = useState([])
  const [loading, setLoading] = useState(true)
  const [filterPi, setFilterPi] = useState('')
  const [filterLevel, setFilterLevel] = useState('')
  const [range, setRange] = useState('7d')

  const fetchLogs = async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (range) params.set('range', range)
      if (filterPi) params.set('pi_id', filterPi)
      if (filterLevel) params.set('level', filterLevel)
      const res = await fetch(`${API}/logs?${params}`)
      if (res.ok) setLogs(await res.json())
    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { fetchLogs() }, [range, filterPi, filterLevel])

  const cleanupLogs = async () => {
    if (!confirm(`Purge all logs older than this range (${RANGES.find(r => r.value === range)?.label})?`)) return
    try {
      await fetch(`${API}/logs/cleanup?range=${range}`, { method: 'DELETE' })
      fetchLogs()
    } catch {}
  }

  const levelBadge = (level) => {
    switch (level) {
      case 'info':  return <span className="badge-info">info</span>
      case 'warn':  return <span className="badge-warning">warn</span>
      case 'error': return <span className="badge-danger">error</span>
      default:      return <span className="badge-info">{level}</span>
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-lg font-semibold text-white flex items-center gap-2">
          <ScrollText className="w-5 h-5 text-gray-500" />
          Logs
        </h2>
        <div className="flex items-center gap-2">
          <button onClick={cleanupLogs} className="btn-danger btn-sm">
            <Trash2 className="w-3.5 h-3.5" /> Purge Old
          </button>
          <button onClick={fetchLogs} className="btn-secondary btn-sm" disabled={loading}>
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="card mb-6">
        <div className="flex items-center gap-2 mb-3">
          <Filter className="w-4 h-4 text-gray-500" />
          <span className="text-sm text-gray-400 font-medium">Filters</span>
        </div>
        <div className="flex flex-wrap gap-3">
          {/* Time range */}
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-gray-500">Range:</span>
            {RANGES.map(r => (
              <button
                key={r.value}
                onClick={() => setRange(r.value)}
                className={`px-2.5 py-1 rounded text-xs font-medium transition-colors ${
                  range === r.value
                    ? 'bg-raspberry-600 text-white'
                    : 'bg-gray-800 text-gray-400 hover:text-white'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>

          {/* Pi filter */}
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

          {/* Level filter */}
          <select
            value={filterLevel}
            onChange={e => setFilterLevel(e.target.value)}
            className="input !w-auto text-xs"
          >
            <option value="">All Levels</option>
            <option value="info">Info</option>
            <option value="warn">Warn</option>
            <option value="error">Error</option>
          </select>
        </div>
      </div>

      {/* Log entries */}
      {loading ? (
        <div className="flex items-center justify-center py-12">
          <RefreshCw className="w-6 h-6 text-gray-600 animate-spin" />
        </div>
      ) : logs.length === 0 ? (
        <div className="card text-center py-12">
          <ScrollText className="w-12 h-12 text-gray-700 mx-auto mb-3" />
          <p className="text-gray-500">No logs found for this filter</p>
        </div>
      ) : (
        <div className="space-y-1">
          {logs.map(log => (
            <div key={log.id} className="flex items-start gap-3 py-2 px-3 rounded-lg hover:bg-gray-900/50 transition-colors">
              <div className="shrink-0 mt-0.5">
                {levelBadge(log.level)}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm text-gray-300 break-words">{log.message}</p>
                {log.pi_name && (
                  <p className="text-xs text-gray-600 mt-0.5">{log.pi_name}</p>
                )}
              </div>
              <div className="shrink-0 text-xs text-gray-600 whitespace-nowrap">
                {formatDate(log.created_at)}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}