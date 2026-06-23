import { useState, useEffect, useCallback } from 'react'
import Dashboard from './components/Dashboard'
import PiDetail from './components/PiDetail'
import LogViewer from './components/LogViewer'
import Settings from './components/Settings'
import Reports from './components/Reports'
import { ToastProvider } from './components/Toast'

const API = '/api'

function App() {
  const [page, setPage] = useState('dashboard')
  const [selectedPiId, setSelectedPiId] = useState(null)
  const [pis, setPis] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const fetchPis = useCallback(async () => {
    try {
      const res = await fetch(`${API}/pis`)
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const data = await res.json()
      setPis(data)
      setError(null)
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { fetchPis() }, [fetchPis])

  const navigate = (page, piId) => {
    setPage(page)
    setSelectedPiId(piId || null)
  }

  const renderPage = () => {
    switch (page) {
      case 'dashboard':
        return <Dashboard pis={pis} loading={loading} error={error} onNavigate={navigate} onRefresh={fetchPis} />
      case 'pi-detail':
        return <PiDetail piId={selectedPiId} onBack={() => navigate('dashboard')} onRefresh={fetchPis} />
      case 'logs':
        return <LogViewer pis={pis} />
      case 'settings':
        return <Settings pis={pis} onRefresh={fetchPis} onNavigate={navigate} />
      case 'reports':
        return <Reports pis={pis} />
      default:
        return <Dashboard pis={pis} loading={loading} error={error} onNavigate={navigate} onRefresh={fetchPis} />
    }
  }

  return (
    <ToastProvider>
    <div className="min-h-screen flex flex-col">
      {/* Header */}
      <header className="bg-gray-900 border-b border-gray-800 px-6 py-4">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="text-2xl">🥧</span>
            <h1 className="text-xl font-bold text-white">Pi Backup Manager</h1>
          </div>
          <nav className="flex items-center gap-2">
            <button
              onClick={() => navigate('dashboard')}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                page === 'dashboard' ? 'bg-raspberry-600 text-white' : 'text-gray-400 hover:text-white hover:bg-gray-800'
              }`}
            >
              Dashboard
            </button>
            <button
              onClick={() => navigate('reports')}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                page === 'reports' ? 'bg-raspberry-600 text-white' : 'text-gray-400 hover:text-white hover:bg-gray-800'
              }`}
            >
              Reports
            </button>
            <button
              onClick={() => navigate('logs')}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                page === 'logs' ? 'bg-raspberry-600 text-white' : 'text-gray-400 hover:text-white hover:bg-gray-800'
              }`}
            >
              Logs
            </button>
            <button
              onClick={() => navigate('settings')}
              className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                page === 'settings' ? 'bg-raspberry-600 text-white' : 'text-gray-400 hover:text-white hover:bg-gray-800'
              }`}
            >
              Settings
            </button>
          </nav>
        </div>
      </header>

      {/* Main content */}
      <main className="flex-1 max-w-6xl mx-auto w-full px-6 py-8">
        {renderPage()}
      </main>

      {/* Footer */}
      <footer className="border-t border-gray-800 px-6 py-3 text-center text-xs text-gray-600">
        Pi Backup Manager v1.0.0
      </footer>
    </div>
    </ToastProvider>
  )
}

export default App