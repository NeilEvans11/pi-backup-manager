import { useState, useEffect, useCallback, createContext, useContext } from 'react'
import { X, CheckCircle, AlertCircle, AlertTriangle, Info, RefreshCw } from 'lucide-react'

const ToastContext = createContext()

let toastId = 0

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])

  const addToast = useCallback((message, { type = 'info', duration = 5000, action } = {}) => {
    const id = ++toastId
    setToasts(prev => [...prev, { id, message, type, duration, action }])
    if (duration > 0) {
      setTimeout(() => {
        setToasts(prev => prev.filter(t => t.id !== id))
      }, duration)
    }
    return id
  }, [])

  const removeToast = useCallback((id) => {
    setToasts(prev => prev.filter(t => t.id !== id))
  }, [])

  const toast = {
    success: (msg, opts) => addToast(msg, { ...opts, type: 'success' }),
    error: (msg, opts) => addToast(msg, { ...opts, type: 'error', duration: opts?.duration || 8000 }),
    warning: (msg, opts) => addToast(msg, { ...opts, type: 'warning' }),
    info: (msg, opts) => addToast(msg, { ...opts, type: 'info' }),
    progress: (msg, opts) => addToast(msg, { ...opts, type: 'progress', duration: opts?.duration || 0 }),
    dismiss: removeToast,
  }

  return (
    <ToastContext.Provider value={toast}>
      {children}
      {/* Toast container */}
      <div className="fixed top-4 right-4 z-[100] flex flex-col gap-2 max-w-sm w-full pointer-events-none">
        {toasts.map(t => (
          <ToastItem key={t.id} toast={t} onDismiss={removeToast} />
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast must be used within ToastProvider')
  return ctx
}

const ICONS = {
  success: CheckCircle,
  error: AlertCircle,
  warning: AlertTriangle,
  info: Info,
  progress: RefreshCw,
}

const COLORS = {
  success: {
    bg: 'bg-emerald-900/80 border-emerald-700',
    icon: 'text-emerald-400',
    text: 'text-emerald-100',
  },
  error: {
    bg: 'bg-red-900/80 border-red-700',
    icon: 'text-red-400',
    text: 'text-red-100',
  },
  warning: {
    bg: 'bg-amber-900/80 border-amber-700',
    icon: 'text-amber-400',
    text: 'text-amber-100',
  },
  info: {
    bg: 'bg-blue-900/80 border-blue-700',
    icon: 'text-blue-400',
    text: 'text-blue-100',
  },
  progress: {
    bg: 'bg-raspberry-900/80 border-raspberry-700',
    icon: 'text-raspberry-400',
    text: 'text-raspberry-100',
  },
}

function ToastItem({ toast, onDismiss }) {
  const Icon = ICONS[toast.type] || Info
  const colors = COLORS[toast.type] || COLORS.info

  return (
    <div
      className={`pointer-events-auto flex items-start gap-3 p-3 rounded-lg border backdrop-blur-md shadow-xl
        animate-slide-in ${colors.bg} ${colors.text}`}
    >
      {toast.type === 'progress' ? (
        <Icon className={`w-5 h-5 shrink-0 mt-0.5 ${colors.icon} animate-spin`} />
      ) : (
        <Icon className={`w-5 h-5 shrink-0 mt-0.5 ${colors.icon}`} />
      )}
      <p className="text-sm flex-1 min-w-0 break-words">{toast.message}</p>
      {toast.type !== 'progress' && (
        <button onClick={() => onDismiss(toast.id)} className={`shrink-0 ${colors.icon} hover:opacity-70 transition-opacity`}>
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  )
}