import { useState, useEffect } from 'react'
import { Timer, Upload, Gauge } from 'lucide-react'

/**
 * Animated progress bar with color transitions.
 * Colors shift green → amber → red as progress completes.
 */
export function AnimatedProgress({ current, total, showLabel = true, size = 'md' }) {
  const [displayPct, setDisplayPct] = useState(0)
  const pct = total > 0 ? Math.min(100, Math.round((current / total) * 100)) : 0

  // Smooth animation
  useEffect(() => {
    const timer = setTimeout(() => setDisplayPct(pct), 50)
    return () => clearTimeout(timer)
  }, [pct])

  // Color transitions
  const barColor = pct < 30
    ? 'bg-gradient-to-r from-emerald-500 to-emerald-400'
    : pct < 60
    ? 'bg-gradient-to-r from-amber-500 to-amber-400'
    : pct < 90
    ? 'bg-gradient-to-r from-raspberry-500 to-raspberry-400'
    : 'bg-gradient-to-r from-raspberry-500 via-purple-500 to-emerald-400'

  const heights = {
    sm: 'h-1.5',
    md: 'h-2.5',
    lg: 'h-4',
  }

  return (
    <div className="w-full">
      {showLabel && (
        <div className="flex items-center justify-between text-xs mb-1.5">
          <span className="text-gray-400 font-medium">
            {current >= 1073741824
              ? `${(current / 1073741824).toFixed(1)} GB`
              : current >= 1048576
              ? `${(current / 1048576).toFixed(1)} MB`
              : `${(current / 1024).toFixed(1)} KB`
            } transferred
          </span>
          <span className="text-gray-500 tabular-nums">{pct}%</span>
        </div>
      )}
      <div className={`w-full ${heights[size] || heights.md} bg-gray-800/80 rounded-full overflow-hidden shadow-inner`}>
        <div
          className={`${heights[size] || heights.md} ${barColor} rounded-full transition-all duration-700 ease-out
            relative overflow-hidden`}
          style={{ width: `${displayPct}%` }}
        >
          {/* Shimmer effect */}
          <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent animate-shimmer" />
        </div>
      </div>
    </div>
  )
}

/**
 * Full backup progress card with stats.
 */
export function BackupProgressCard({ backup, sizeSoFar, lastKnownSize, elapsed }) {
  const estimatedTotal = lastKnownSize || sizeSoFar || 1

  const rate = elapsed > 5 && sizeSoFar > 0
    ? sizeSoFar / elapsed
    : 0

  const eta = rate > 0 && estimatedTotal > sizeSoFar
    ? Math.floor((estimatedTotal - sizeSoFar) / rate)
    : null

  const etaStr = eta !== null
    ? eta < 60 ? `${eta}s` : `${Math.floor(eta / 60)}m ${eta % 60}s`
    : 'Calculating...'

  const elapsedStr = elapsed < 60
    ? `${elapsed}s`
    : `${Math.floor(elapsed / 60)}m ${elapsed % 60}s`

  return (
    <div className="p-4 rounded-xl border bg-gradient-to-br from-amber-900/30 via-amber-950/20 to-raspberry-950/30 border-amber-800/50">
      {/* Header */}
      <div className="flex items-center gap-3 mb-4">
        <div className="relative">
          <div className="w-8 h-8 rounded-full bg-amber-500/20 flex items-center justify-center">
            <div className="w-3 h-3 rounded-full bg-amber-400 animate-pulse" />
          </div>
          <div className="absolute -top-1 -right-1 w-3 h-3">
            <div className="w-full h-full rounded-full bg-amber-400 animate-ping opacity-75" />
          </div>
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-semibold text-amber-200">Backup in progress</p>
          <p className="text-xs text-amber-400/80 font-mono truncate">{backup.filename}</p>
        </div>
        <span className="badge-warning shrink-0">
          <div className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse mr-1.5" />
          Running
        </span>
      </div>

      {/* Progress bar */}
      <AnimatedProgress current={sizeSoFar} total={estimatedTotal} />

      {/* Stats row */}
      <div className="grid grid-cols-3 gap-4 mt-4">
        <div className="text-center">
          <div className="flex items-center justify-center gap-1 text-amber-400 mb-0.5">
            <Timer className="w-3.5 h-3.5" />
          </div>
          <p className="text-xs text-amber-300/80">Elapsed</p>
          <p className="text-sm font-bold text-amber-200 tabular-nums">{elapsedStr}</p>
        </div>
        <div className="text-center">
          <div className="flex items-center justify-center gap-1 text-amber-400 mb-0.5">
            <Upload className="w-3.5 h-3.5" />
          </div>
          <p className="text-xs text-amber-300/80">Transferred</p>
          <p className="text-sm font-bold text-amber-200 tabular-nums">
            {sizeSoFar >= 1073741824
              ? `${(sizeSoFar / 1073741824).toFixed(1)} GB`
              : `${(sizeSoFar / 1048576).toFixed(1)} MB`}
          </p>
        </div>
        <div className="text-center">
          <div className="flex items-center justify-center gap-1 text-amber-400 mb-0.5">
            <Gauge className="w-3.5 h-3.5" />
          </div>
          <p className="text-xs text-amber-300/80">ETA</p>
          <p className="text-sm font-bold text-amber-200 tabular-nums">{etaStr}</p>
        </div>
      </div>

      {/* Transfer rate */}
      {rate > 0 && (
        <div className="mt-3 pt-3 border-t border-amber-800/30">
          <div className="flex items-center justify-between text-xs">
            <span className="text-amber-400/60">Transfer rate</span>
            <span className="text-amber-300 font-mono">
              {rate >= 1048576
                ? `${(rate / 1048576).toFixed(1)} MB/s`
                : `${(rate / 1024).toFixed(1)} KB/s`}
            </span>
          </div>
        </div>
      )}
    </div>
  )
}

/**
 * Mini progress indicator for dashboard cards.
 */
export function MiniProgress({ current, total }) {
  const pct = total > 0 ? Math.min(100, Math.round((current / total) * 100)) : 0

  const barColor = pct < 30 ? 'bg-emerald-500'
    : pct < 60 ? 'bg-amber-500'
    : pct < 90 ? 'bg-raspberry-500'
    : 'bg-emerald-400'

  return (
    <div className="w-full flex items-center gap-2">
      <div className="flex-1 h-1.5 bg-gray-800 rounded-full overflow-hidden">
        <div
          className={`h-full ${barColor} rounded-full transition-all duration-700 ease-out`}
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="text-xs text-gray-500 tabular-nums min-w-[2.5rem] text-right">{pct}%</span>
    </div>
  )
}